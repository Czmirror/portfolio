// GameGalleryの選択と前後移動を検証し、掲載中のメディアのパス切れも検出します。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { getGallery } from '../src/gameGallery.mjs';

const first = { type: 'image', src: 'first.png' };
const last = { type: 'image', src: 'last.png' };
const video = { type: 'video', src: 'movie.mp4' };
const items = [video, first, { type: 'video', src: 'other.mp4' }, last];

test('未選択時や一覧外の指定では先頭の静止画を表示する', () => {
  for (const src of [null, 'unknown']) {
    const view = getGallery(items, 'fallback.png', src);
    assert.equal(view.current, first);
    assert.equal(view.number, 1);
    assert.equal(view.count, 2);
  }
});

test('静止画の前後移動は動画を飛ばして両端で循環する', () => {
  const middle = { type: 'image', src: 'middle.png' };
  const media = [video, first, middle, last];
  const start = getGallery(media, null, first.src);
  const end = getGallery(media, null, last.src);
  assert.equal(start.previous, last);
  assert.equal(start.next, middle);
  assert.equal(end.previous, middle);
  assert.equal(end.next, first);
  assert.equal(end.number, 3);
});

test('サムネイルの代替番号は動画を除いて振り、選択には元画像のパスを使う', () => {
  const target = { ...last, thumbnailSrc: 'thumb.webp' };
  const media = [video, first, items[2], target];
  const view = getGallery(media, null, target.src);
  assert.deepEqual(view.images, [first, target]);
  assert.equal(view.number, 2);
  assert.equal(view.current, target);
  assert.equal(getGallery(media, null, target.thumbnailSrc).current, first);
});

test('動画の選択時と画像が1枚のときは拡大用の移動先を作らない', () => {
  const selected = getGallery(items, null, video.src);
  assert.equal(selected.current, video);
  for (const view of [selected, getGallery([first, video]), getGallery([video])]) {
    assert.equal(view.next, null);
    assert.equal(view.previous, null);
  }
});

test('スクリーンショットが空または未設定でも作品画像が表示対象になる', () => {
  for (const screenshots of [[], undefined]) {
    const view = getGallery(screenshots, 'fallback.png');
    assert.deepEqual(view.current, { type: 'image', src: 'fallback.png' });
    assert.equal(view.items.length, 1);
  }
});

test('公開用の素材が存在し、複数の画像には区別できる説明がある', () => {
  const games = JSON.parse(readFileSync(new URL('../src/data/portfolioData.json', import.meta.url), 'utf8'));
  for (const game of games) {
    const { items, count } = getGallery(game.screenshots, game.imageSrc);
    assert.equal(new Set(items.map(item => item.src)).size, items.length, game.title);
    const labels = new Set();
    for (const item of items) {
      assert.match(item.src, /^\.\/assets\/image\/portfolio\//);
      assert.ok(statSync(new URL('../public/' + item.src, import.meta.url)).isFile(), item.src);
      if (count > 1 && item.type === 'image') {
        assert.ok(item.alt?.trim(), item.src);
        labels.add(item.alt.trim());
      }
    }
    if (count > 1) assert.equal(labels.size, count, game.title);
  }
});
