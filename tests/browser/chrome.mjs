// テスト専用の Chrome と子プロセスのパイプで通信し、デバッグ用ポートは開かない。
import { spawn } from 'node:child_process';
import { once } from 'node:events';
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
    { stdio: ['ignore', 'ignore', 'inherit', 'pipe', 'pipe'] });
  const closed = new Promise(resolve => child.once('close', resolve));
  t.after(async () => {
    if (child.exitCode === null) child.kill();
    await closed;
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  });
  await once(child, 'spawn');

  // Chrome は応答と通知を NUL で区切って返す。分割受信しても要求番号で対応付ける。
  const pending = new Map();
  let buffer = '';
  let id = 0;
  child.stdio[4].setEncoding('utf8').on('data', chunk => {
    const messages = (buffer + chunk).split('\0');
    buffer = messages.pop();
    for (const message of messages) {
      const { id, result, error } = JSON.parse(message);
      const request = pending.get(id);
      if (!request) continue;
      pending.delete(id);
      if (error) request.reject(new Error(error.message));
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
    pending.set(++id, request);
    child.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    return request.promise;
  }
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  return (method, params) => send(method, params, sessionId);
}
