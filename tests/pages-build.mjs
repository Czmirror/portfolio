// 公開用ビルド後の HTML、背景とゲームの参照先を、通信せず dist 内で検査します。
// 通常の単体テストとは別に、GITHUB_PAGES=1 のビルド直後に実行します。
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import games from '../src/data/portfolioData.json' with { type: 'json' };
import { webWorks } from '../src/data/webWorks.mjs';

const site = new URL('https://czmirror.github.io/portfolio/');
const dist = new URL('../dist/', import.meta.url);
const pages = ['index.html', 'games/typegunner/index.html'];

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

for (const page of pages) {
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

test('トップと TypeGunner が同じ SVG と ICO のファビコンを参照する', () => {
  const expected = ['favicon.ico', 'favicon.svg'].map(name => new URL(name, dist).href);
  for (const page of pages) {
    const base = new URL(page, site);
    const html = readFileSync(checkFile(page), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    const icons = [];
    for (const [link] of html.matchAll(/<link\b[^>]*>/gi)) {
      if (!/\srel=["']icon["']/i.test(link)) continue;
      const href = link.match(/\shref=["']([^"']+)["']/i)?.[1];
      icons.push(checkFile(href, base).href);
    }
    assert.deepEqual(icons.sort(), expected, page);
  }
});

test('Web 作品の紹介画像', () => {
  for (const work of webWorks) checkFile(work.imageSrc);
});

test('RAYSER と TypeGunner のギャラリー画像に、元の PNG より軽い WebP サムネイルがある', () => {
  for (const [title, numbers] of [
    ['RAYSER', [1, 2, 5, 7]],
    ['TypeGunner', [1, 2, 3, 4]],
  ]) {
    const game = games.find(item => item.title === title);
    const images = game?.screenshots?.filter(item => item.type === 'image');
    assert.equal(images?.length, numbers.length, title);
    const directory = './assets/image/portfolio/' + title.toLowerCase() + '/';
    for (const number of numbers) {
      const src = directory + 'screenshot' + number + '.png';
      const image = images.find(item => item.src === src);
      assert.equal(image?.thumbnailSrc, directory + 'thumb-' + number + '.webp', src);
      const pngBytes = statSync(checkFile(src)).size;
      const thumbnailBytes = statSync(checkFile(image.thumbnailSrc)).size;
      assert.ok(thumbnailBytes < pngBytes, image.thumbnailSrc + ' が元画像以上の容量です');
    }
  }
});

function checkGalleryPreviews(title, directory, scenes) {
  const game = games.find(item => item.title === title);
  for (const [number, files] of scenes) {
    const src = `${directory}screenshot${number}.png`;
    const image = game?.screenshots?.find(item => item.type === 'image' && item.src === src);
    const candidates = image?.previewSrcSet?.trim().split(/\s*,\s*/);
    const expected = files.map(file => directory + file);
    assert.deepEqual(candidates, expected, src);
    const pngBytes = statSync(checkFile(src)).size;
    for (const candidate of candidates) {
      const [url] = candidate.split(/\s+/);
      assert.ok(statSync(checkFile(url)).size < pngBytes, url + ' が ' + src + ' 以上の容量です');
    }
  }
}

test('RAYSER の各メイン画像に、元の PNG より軽い 2 サイズの WebP 候補がある', () => {
  checkGalleryPreviews('RAYSER', './assets/image/portfolio/rayser/', [1, 2, 5, 7].map(number => [
    number, [864, 1440].map(width => `preview-${number}-${width}.webp ${width}w`),
  ]));
});

test('TypeGunner の全場面に、元の PNG より軽い WebP があり、練習と市街戦は作品紹介と共用する', () => {
  checkGalleryPreviews('TypeGunner', './assets/image/portfolio/typegunner/', [
    [1, ['practice.webp 1280w']],
    [2, ['intro-768.webp 768w', 'intro-1281.webp 1281w']],
    [3, ['street-768.webp 768w', 'street-1281.webp 1281w']],
    [4, ['boss-768.webp 768w', 'boss-1280.webp 1280w']],
  ]);
});

test('TypeGunner の各 picture が元の PNG と、それより軽い WebP 候補を参照する', () => {
  const html = readFileSync(checkFile('games/typegunner/index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const images = '/portfolio/assets/image/portfolio/typegunner/';
  const sections = html.match(/<(header|section)\b[^>]*>[\s\S]*?<\/\1>/g);
  for (const [name, png, candidates] of [
    ['game-intro', 'screenshot3.png', ['street-768.webp 768w', 'street-1281.webp 1281w']],
    ['game-making', 'screenshot1.png', ['practice.webp']],
  ]) {
    const section = sections?.find(block => block.includes('class="' + name + '"'));
    const picture = section?.match(/<picture\b[^>]*>\s*(<source\b[^>]*>)\s*(<img\b[^>]*>)\s*<\/picture>/);
    assert.ok(picture, name + ' に source と img を含む picture がありません');
    const [, source, img] = picture;
    assert.equal(img.match(/\ssrc="([^"]+)"/)?.[1], images + png, name);
    assert.match(source, /\stype="image\/webp"/, name);
    if (candidates.length > 1) assert.match(source, /\ssizes="[^"]+"/, name);
    const srcset = source.match(/\ssrcset="([^"]+)"/)?.[1].trim().split(/\s*,\s*/);
    assert.deepEqual(srcset, candidates.map(candidate => images + candidate), name);
    const pngBytes = statSync(checkFile(images + png)).size;
    for (const candidate of srcset) {
      const [url] = candidate.split(/\s+/);
      assert.ok(statSync(checkFile(url)).size < pngBytes, url + ' が ' + png + ' 以上の容量です');
    }
  }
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
