// 公開用 HTML と React の初期表示を照合する。ブラウザのスクロール動作は対象外。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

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

function links(html, base) {
  return Array.from(html.matchAll(/<a\b[^>]*?\shref\s*=\s*(["'])(.*?)\1/gi),
    match => new URL(match[2], base));
}

function ids(html) {
  return Array.from(html.matchAll(/<[a-z][^>]*?\sid\s*=\s*(["'])(.*?)\1/gi), match => match[2]);
}

function requireLinks(html, base, targets) {
  const urls = links(html, base).map(url => url.href);
  for (const target of targets) {
    assert.ok(urls.includes(new URL(target, base).href), base.pathname + ' にリンクがありません: ' + target);
  }
}

const top = readPage('index.html');
const typegunner = readPage('games/typegunner/index.html');
const sections = await renderSections();

test('トップのメニューに主要な5項目がある', () => {
  const menu = top.match(/<div\b[^>]*\sid=["']navbarMenu["'][^>]*>[\s\S]*?<\/nav>/i);
  assert.ok(menu, 'ナビゲーションメニューがありません');
  requireLinks(menu[0], home, ['#home', '#about', '#consultation', '#portfolio', '#contact']);
});

test('制作実績の案内から Web 作品とゲームを選べる', () => {
  const categories = sections.match(/<nav\b[^>]*\bwork-directory\b[^>]*>[\s\S]*?<\/nav>/i);
  assert.ok(categories, '作品カテゴリの案内がありません');
  requireLinks(categories[0], home, ['#web-works', '#game-works']);
});

test('TypeGunner の作品欄と詳細ページを往復できる', () => {
  const card = sections.match(/<section\b[^>]*\sid=["']game-2["'][^>]*>[\s\S]*?<\/section>/i);
  assert.ok(card, 'TypeGunner の作品欄がありません');
  requireLinks(card[0], home, [detail.href]);
  requireLinks(typegunner, detail, [home.href + '#game-2']);
});

test('React の表示領域とトップへの各リンクの移動先がそれぞれ1つある', () => {
  const staticIds = ids(top);
  const targets = staticIds.concat(ids(sections));
  for (const id of ['whats_new', 'portfolio_area']) {
    assert.ok(staticIds.includes(id), '表示領域 #' + id + ' が HTML にありません');
    assert.equal(targets.filter(value => value === id).length, 1, '表示領域 #' + id);
  }
  for (const url of [...links(top + sections, home), ...links(typegunner, detail)]) {
    if (url.origin !== home.origin || url.pathname !== home.pathname || !url.hash) continue;
    const id = decodeURIComponent(url.hash.slice(1));
    assert.equal(targets.filter(value => value === id).length, 1, 'リンク先 ' + url.hash);
  }
});
