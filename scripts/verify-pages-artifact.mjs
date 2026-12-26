// 公開前に、今回のアップロードを GitHub の実行別一覧で確認します。
// 一覧への反映だけを待ち、公開やアップロードは繰り返しません。
import { setTimeout as sleep } from 'node:timers/promises';

// 一時的な反映遅延には計 30 秒まで待ち、欠落を見逃さないようにします。
const delaysMs = [0, 2000, 4000, 8000, 16000];

/** GitHub Actions の実行情報を照合します。取得に失敗した場合や、上限まで確認できない場合は例外を返します。 */
export async function verifyPagesArtifact(env, request = fetch, wait = sleep) {
  const { GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: run, GITHUB_RUN_ATTEMPT: attempt,
    ARTIFACT_NAME: name, ARTIFACT_ID: id, GITHUB_TOKEN: token } = env;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !token ||
      ![run, attempt, id].every(value => /^[1-9]\d*$/.test(value)) ||
      name !== `github-pages-${run}-${attempt}`) {
    throw new Error('公開ファイルの照合に必要な実行情報が不正です。');
  }

  const url = `https://api.github.com/repos/${repo}/actions/runs/${run}/artifacts?name=${name}`;
  for (const delay of delaysMs) {
    if (delay) await wait(delay);
    const response = await request(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`公開ファイルの一覧取得に失敗しました (HTTP ${response.status})。`);

    // JSON の解析例外に応答の一部が含まれるため、ログには固定文だけを残します。
    const body = await response.json().catch(() => null);
    const { total_count: count, artifacts } = body ?? {};
    if (count === 0 && Array.isArray(artifacts) && artifacts.length === 0) continue;

    const item = artifacts?.[0];
    if (count !== 1 || !Array.isArray(artifacts) || artifacts.length !== 1 ||
        item?.name !== name || !Number.isSafeInteger(item.id) || String(item.id) !== id ||
        item.expired !== false || !Number.isSafeInteger(item.size_in_bytes) || item.size_in_bytes <= 0) {
      throw new Error('公開ファイルが一意でないか、アップロード結果と一致しません。');
    }
    return;
  }
  throw new Error(`公開ファイルを ${delaysMs.length} 回照会しましたが、一覧に反映されませんでした。`);
}

if (import.meta.main) {
  await verifyPagesArtifact(process.env);
  console.log('アップロードした公開ファイルを確認しました。');
}
