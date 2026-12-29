// 公開用 HTML と React の初期表示を照合する。ブラウザのスクロール動作は対象外。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import games from '../src/data/portfolioData.json' with { type: 'json' };

const home = new URL('https://czmirror.github.io/portfolio/');
const detail = new URL('games/typegunner/', home);

function readPage(path) {
  return readFileSync(new URL('../dist/' + path, import.meta.url), 'utf8')
    .replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
}

// 本番と同じ JSX 設定を使い、HTTP・WebSocket の待ち受けやファイル監視は行わない。
async function renderSections() {
  const vite = await createServer({
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const { default: Whatsnew } = await vite.ssrLoadModule('/src/components/Whatsnew.jsx');
    const { default: Portfolio } = await vite.ssrLoadModule('/src/components/Portfolio.jsx');
    return renderToStaticMarkup(createElement(Whatsnew)) + renderToStaticMarkup(createElement(Portfolio));
  } finally {
    await vite.close();
  }
}

// HTML では引用符の省略が可能。data-id や他の属性の値に含まれる文字列とは区別する。
function attribute(tag, name) {
  const attributes = tag.matchAll(/\s+([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g);
  for (const [, key, doubleQuoted, singleQuoted, unquoted] of attributes) {
    if (key.toLowerCase() === name) return doubleQuoted ?? singleQuoted ?? unquoted;
  }
}

function links(html, base) {
  const result = [];
  for (const [, tag, content] of html.matchAll(/(<a\s[^>]*>)([\s\S]*?)<\/a>/gi)) {
    const href = attribute(tag, 'href');
    if (href === undefined) continue;
    result.push({ tag, label: content.replace(/<[^>]+>/g, '').trim(), url: new URL(href, base) });
  }
  return result;
}

function ids(html) {
  return Array.from(html.matchAll(/<[a-z][^>]*>/gi), ([tag]) => attribute(tag, 'id')).filter(Boolean);
}

function requireLinks(html, base, targets) {
  const anchors = links(html, base);
  for (const [label, target] of Object.entries(targets)) {
    const matches = anchors.filter(link => link.label === label);
    assert.equal(matches.length, 1, base.pathname + ' のリンク「' + label + '」');
    assert.equal(matches[0].url.href, new URL(target, base).href, '「' + label + '」の移動先');
  }
}

const top = readPage('index.html');
const typegunner = readPage('games/typegunner/index.html');
const typegunnerData = games.find(game => game.title === 'TypeGunner');
const sections = await renderSections();

test('スマホのメニューボタンが主要な5項目のある表示領域を指す', () => {
  const menu = top.match(/<nav\b[^>]*\bnavbar\b[^>]*>[\s\S]*?<\/nav>/i);
  assert.ok(menu, 'ナビゲーションメニューがありません');
  const button = menu[0].match(/<button\b[^>]*\bnavbar-burger\b[^>]*>/i);
  const panel = menu[0].match(/<div\b[^>]*\bnavbar-menu\b[^>]*>/i);
  assert.ok(button && panel, 'メニューボタンか表示領域がありません');
  const id = attribute(panel[0], 'id');
  assert.ok(id, 'メニューの表示領域に ID がありません');
  assert.equal(attribute(button[0], 'data-target'), id, 'メニューボタンの操作対象');
  assert.equal(attribute(button[0], 'aria-controls'), id, '読み上げ用の操作対象');
  assert.equal(ids(top + sections).filter(value => value === id).length, 1, 'メニューの表示領域 #' + id);
  requireLinks(menu[0].slice(panel.index), home, {
    'ホーム': '#home',
    '自己紹介': '#about',
    '相談できること': '#consultation',
    '制作実績': '#portfolio',
    'お問い合わせ': '#contact',
  });
});

test('お問い合わせ欄に公開用の Google フォームと別の連絡先がある', () => {
  const contact = top.match(/<section\b[^>]*\sid=["']contact["'][^>]*>[\s\S]*?<\/section>/i);
  assert.ok(contact, 'お問い合わせ欄がありません');
  const frames = contact[0].match(/<iframe\b[^>]*>/gi) ?? [];
  assert.equal(frames.length, 1, 'お問い合わせフォームの数');
  assert.equal(attribute(frames[0], 'src'),
    'https://docs.google.com/forms/d/e/1FAIpQLSftdSsrkjqLkJ-itM8G9kUd8GJ26-VxOkv1nnKDEnqqBU7T-A/viewform?embedded=true',
    'お問い合わせフォームの埋め込み先');
  assert.match(attribute(frames[0], 'title') ?? '', /お問い合わせ/, 'フォームの読み上げ名');

  // フォームの読み込みが失敗しても使えるよう、iframe の外にあるリンクを調べる。
  const alternatives = links(contact[0].replace(/<iframe\b[\s\S]*?<\/iframe>/gi, ''), home);
  for (const [name, href] of [
    ['X', 'https://x.com/Cz_mirror'],
    ['Wantedly', 'https://www.wantedly.com/id/Cz_mirror'],
  ]) {
    const link = alternatives.find(({ url }) => url.href === href);
    assert.ok(link?.label.includes(name), name + ' の連絡先と表示名');
    assert.equal(attribute(link.tag, 'target'), '_blank', name + ' の開き方');
    const rel = (attribute(link.tag, 'rel') ?? '').split(/\s+/);
    assert.ok(rel.includes('noopener') && rel.includes('noreferrer'), name + ' の外部リンク保護');
  }
});

test('制作実績の案内から Web 作品とゲームを選べる', () => {
  const categories = sections.match(/<nav\b[^>]*\bwork-directory\b[^>]*>[\s\S]*?<\/nav>/i);
  assert.ok(categories, '作品カテゴリの案内がありません');
  requireLinks(categories[0], home, { 'Web作品': '#web-works', 'ゲーム': '#game-works' });
});

test('TypeGunner の作品欄と詳細ページを往復できる', () => {
  const card = sections.match(/<section\b[^>]*\sid=["']game-2["'][^>]*>[\s\S]*?<\/section>/i);
  assert.ok(card, 'TypeGunner の作品欄がありません');
  requireLinks(card[0], home, { 'TypeGunnerの遊び方と制作の背景': detail.href });
  requireLinks(typegunner, detail, { 'ゲーム制作実績に戻る': home.href + '#game-2' });
});

test('TypeGunner の静的な本文に作品欄と同じプレイ先と計測用の作品 ID がある', () => {
  const main = typegunner.match(/(<main\b[^>]*>)([\s\S]*?)<\/main>/i);
  assert.ok(main, 'TypeGunner の本文がありません');
  assert.equal(attribute(main[1], 'data-analytics-work'), 'game-' + typegunnerData.id, '計測用の作品 ID');
  const playUrl = typegunnerData.demoLinks[0].url;
  assert.ok(links(main[2], detail).some(({ label, url }) => label && url.href === playUrl),
    '本文にプレイ先へのリンクがありません');
});

test('TypeGunner の検索・共有用 URL と共有画像が公開先を指す', () => {
  const head = typegunner.match(/<head\b[^>]*>[\s\S]*?<\/head>/i);
  assert.ok(head, 'TypeGunner の head がありません');
  const canonical = (head[0].match(/<link\b[^>]*>/gi) ?? [])
    .filter(tag => attribute(tag, 'rel') === 'canonical');
  const meta = head[0].match(/<meta\b[^>]*>/gi) ?? [];
  const og = property => meta
    .filter(tag => attribute(tag, 'property') === property)
    .map(tag => attribute(tag, 'content'));
  assert.deepEqual(canonical.map(tag => attribute(tag, 'href')), [detail.href], 'canonical');
  assert.deepEqual(og('og:url'), [detail.href], 'og:url');
  assert.deepEqual(og('og:image'), [new URL(typegunnerData.imageSrc, home).href], 'og:image');
});

test('React の表示領域とトップへの各リンクの移動先がそれぞれ1つある', () => {
  const staticIds = ids(top);
  const targets = staticIds.concat(ids(sections));
  for (const id of ['whats_new', 'portfolio_area']) {
    assert.ok(staticIds.includes(id), '表示領域 #' + id + ' が HTML にありません');
    assert.equal(targets.filter(value => value === id).length, 1, '表示領域 #' + id);
  }
  for (const { url } of [...links(top + sections, home), ...links(typegunner, detail)]) {
    if (url.origin !== home.origin || url.pathname !== home.pathname || !url.hash) continue;
    const id = decodeURIComponent(url.hash.slice(1));
    assert.equal(targets.filter(value => value === id).length, 1, 'リンク先 ' + url.hash);
  }
});
