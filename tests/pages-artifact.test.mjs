// GitHub の応答と待ち時間を置き換え、反映の遅れと公開を止めるべき異常を区別します。
import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyPagesArtifact } from '../scripts/verify-pages-artifact.mjs';

const env = {
  GITHUB_REPOSITORY: 'example/site', GITHUB_RUN_ID: '47', GITHUB_RUN_ATTEMPT: '2',
  ARTIFACT_NAME: 'github-pages-47-2', ARTIFACT_ID: '123', GITHUB_TOKEN: 'dummy',
};
const artifact = { id: 123, name: 'github-pages-47-2', expired: false, size_in_bytes: 99 };
const list = (...artifacts) => ({ total_count: artifacts.length, artifacts });
const noWait = () => assert.fail('再照会は不要です');

test('すぐに一致', async () => {
  await verifyPagesArtifact(env, async (url, options) => {
    assert.equal(url, 'https://api.github.com/repos/example/site/actions/runs/47/artifacts?name=github-pages-47-2');
    assert.equal(options.redirect, 'error');
    return Response.json(list(artifact));
  }, noWait);
});

test('最後の照会で一致', async () => {
  const waits = [];
  let calls = 0;
  await verifyPagesArtifact(env, async () => Response.json(++calls === 5 ? list(artifact) : list()),
    ms => waits.push(ms));
  assert.deepEqual(waits, [2000, 4000, 8000, 16000]);
});

test('一覧が空のまま', async () => {
  let calls = 0;
  await assert.rejects(verifyPagesArtifact(env, async () => {
    calls++;
    return Response.json(list());
  }, () => {}), /反映されません/);
  assert.equal(calls, 5);
});

test('不正な一覧', async () => {
  for (const body of [
    {}, { total_count: 0, artifacts: null }, list(artifact, artifact),
    list({ ...artifact, name: 'github-pages-47-1' }), list({ ...artifact, id: 124 }),
    list({ ...artifact, expired: true }), list({ ...artifact, size_in_bytes: 0 }),
  ]) {
    await assert.rejects(verifyPagesArtifact(env, async () => Response.json(body), noWait), /一致しません/);
  }
});

test('照会失敗', async () => {
  const denied = async () => new Response('非公開の応答', { status: 403 });
  await assert.rejects(verifyPagesArtifact(env, denied, noWait), /HTTP 403/);
  await assert.rejects(verifyPagesArtifact(env, async () => new Response('非公開の応答'), noWait), /一致しません/);
  await assert.rejects(verifyPagesArtifact(env, async () => { throw new Error('timeout'); }, noWait), /timeout/);
});

test('実行情報が不足または前回の試行なら通信しない', async () => {
  for (const change of [{ ARTIFACT_ID: '' }, { GITHUB_RUN_ATTEMPT: '3' }, { GITHUB_TOKEN: '' }]) {
    await assert.rejects(verifyPagesArtifact({ ...env, ...change }, assert.fail), /実行情報/);
  }
});
