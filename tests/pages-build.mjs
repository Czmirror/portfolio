// 公開用ビルド後の HTML、背景とゲームの参照先を、通信せず dist 内で検査します。
// 通常の単体テストとは別に、GITHUB_PAGES=1 のビルド直後に実行します。
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import games from '../src/data/portfolioData.json' with { type: 'json' };
import { webWorks } from '../src/data/webWorks.mjs';

const site = new URL('https://czmirror.github.io/portfolio/');
const dist = new URL('../dist/', import.meta.url);

function checkFile(reference, base = site) {
  assert.ok(typeof reference === 'string' && reference.trim());
  const url = new URL(reference, base);
  assert.ok(url.origin === site.origin && url.pathname.startsWith(site.pathname), reference);
  const relative = url.pathname.slice(site.pathname.length);
  const file = new URL(url.pathname.endsWith('/') ? relative + 'index.html' : relative, dist);
  assert.ok(file.href.startsWith(dist.href), reference);
  const stat = statSync(file, { throwIfNoEntry: false });
  assert.ok(stat?.isFile() && stat.size > 0, `公開ファイルがないか空です: ${reference}`);
  return file;
}

for (const page of ['index.html', 'games/typegunner/index.html']) {
  test(`${page} の公開用スクリプトとローカル素材`, () => {
    const html = readFileSync(checkFile(page), 'utf8');
    const base = new URL(page, site);
    assert.match(html, /<script type="module"[^>]+src="\/portfolio\/assets\//);
    assert.match(html, /href="\/portfolio\/assets\/css\/styles\.css"/);
    if (page === 'index.html') assert.match(html, /src="\/portfolio\/assets\/js\/animations\.js[?"]/);
    for (const [, reference] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (!reference.startsWith('#') && new URL(reference, base).origin === site.origin) {
        checkFile(reference, base);
      }
    }
  });
}

test('Web 作品の紹介画像', () => {
  for (const work of webWorks) checkFile(work.imageSrc);
});

test('背景画像と各ゲームの画像・動画・詳細ページ', () => {
  const styles = new URL('assets/css/styles.css', site);
  const css = readFileSync(checkFile(styles.href), 'utf8');
  for (const [, reference] of css.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) {
    if (new URL(reference, styles).origin === site.origin) checkFile(reference, styles);
  }
  for (const game of games) {
    checkFile(game.imageSrc);
    for (const media of game.screenshots ?? []) checkFile(media.src);
    if (game.detailUrl) checkFile(game.detailUrl);
  }
});
