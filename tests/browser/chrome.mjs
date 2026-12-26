// テスト専用の Chrome と子プロセスのパイプで通信し、デバッグ用ポートは開かない。
import { spawn } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { cpus, tmpdir } from 'node:os';
import { join } from 'node:path';

export async function launchChrome(t) {
  const profile = await mkdtemp(join(tmpdir(), 'portfolio-chrome-'));
  const binary = process.env.CHROME_BIN || (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : 'google-chrome');
  const args = [
    '--headless', '--no-first-run', '--disable-default-apps', '--disable-background-networking',
    '--user-data-dir=' + profile, '--remote-debugging-pipe', 'about:blank',
  ];
  // Apple Silicon 上で Node が Rosetta を使う場合も、Chrome はネイティブで実行する。
  const rosetta = process.platform === 'darwin' && process.arch === 'x64' && cpus()[0]?.model.startsWith('Apple');
  const child = spawn(rosetta ? '/usr/bin/arch' : binary, rosetta ? ['-arm64', binary, ...args] : args,
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const closed = new Promise(resolve => child.once('close', resolve));
  t.after(async () => {
    // 補助プロセスも含めて正常終了させる。操作用のパイプ以外はテスト実行元から継承しない。
    const fallback = setTimeout(() => child.kill(), 5000);
    if (child.stdio[3]?.writable) {
      child.stdio[3].write(JSON.stringify({ id: 0, method: 'Browser.close' }) + '\0');
    }
    await closed;
    clearTimeout(fallback);
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  });
  await once(child, 'spawn');

  // Chrome は応答と通知を NUL で区切って返す。ページのエラー通知には要求番号がない。
  const pending = new Map();
  const pageErrors = [];
  const page = new EventEmitter();
  let buffer = '';
  let id = 0;
  child.stdio[4].setEncoding('utf8').on('data', chunk => {
    const messages = (buffer + chunk).split('\0');
    buffer = messages.pop();
    for (const message of messages) {
      const { id, result, error, method, params } = JSON.parse(message);
      if (method === 'Page.loadEventFired') page.emit('load');
      // エラー本文や引数には利用者のデータが含まれ得るため、CI には種類と位置だけを残す。
      if (method === 'Runtime.exceptionThrown') {
        pageErrors.push('未処理の例外 (行 ' + (params.exceptionDetails.lineNumber + 1) + ')');
      }
      if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
        const frame = params.stackTrace?.callFrames[0];
        pageErrors.push(frame ? 'console.error (行 ' + (frame.lineNumber + 1) + ')' : 'console.error');
      }
      const request = pending.get(id);
      if (!request) continue;
      pending.delete(id);
      if (error) request.reject(new Error(request.method + ': ' + error.message));
      else request.resolve(result);
    }
  });
  function failPending(error) {
    for (const { reject } of pending.values()) reject(error);
    pending.clear();
  }
  child.stdio[3].on('error', failPending);
  child.stdio[4].on('error', failPending);
  child.once('exit', code => failPending(new Error('Chrome が終了しました: ' + code)));
  function send(method, params = {}, sessionId) {
    if (!child.stdio[3].writable) throw new Error('Chrome と通信できません');
    const request = Promise.withResolvers();
    pending.set(++id, { ...request, method });
    child.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    return request.promise;
  }
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const command = (method, params) => send(method, params, sessionId);
  await command('Runtime.enable');
  await command('Page.enable');

  // 操作前に待ち受ける。遷移中の古い文書を評価すると Chrome が要求を破棄する。
  async function navigate(action) {
    const loaded = once(page, 'load', { signal: AbortSignal.timeout(15000) });
    await Promise.all([loaded, action()]);
  }
  return { send: command, pageErrors, navigate };
}
