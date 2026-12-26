// Pages 用ビルドを一時配信し、制作実績への移動と再読み込みを Chrome で確認する。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { preview } from 'vite';
import { launchChrome } from './chrome.mjs';

function browserActions(send) {
  async function evaluate(fn, ...args) {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression: '(' + fn + ')(...' + JSON.stringify(args) + ')',
      returnByValue: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  }

  async function until(description, condition, ...args) {
    const deadline = Date.now() + 15000;
    do {
      if (await evaluate(condition, ...args)) return;
      await delay(100);
    } while (Date.now() < deadline);
    const current = await evaluate(() => location.pathname + location.hash + ' (scrollY=' + scrollY + ')');
    assert.fail(description + ' を確認できませんでした。現在地 ' + current);
  }

  async function click(selector) {
    const position = await evaluate(selector => {
      const item = document.querySelector(selector);
      if (!item) return null;
      // Web作品へ移動した直後は、カテゴリのリンクが固定ヘッダーの背後にある。
      if (!item.closest('.navbar')) {
        item.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
      const { x, y, width, height } = item.getBoundingClientRect();
      if (!width || !height || !item.contains(document.elementFromPoint(x + width / 2, y + height / 2))) return null;
      return { x: x + width / 2, y: y + height / 2 };
    }, selector);
    assert.ok(position, '操作できません: ' + selector);
    for (const type of ['mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', { type, ...position, button: 'left', clickCount: 1 });
    }
  }

  // DOM に残っていても親要素が透明な場合や固定ヘッダーの裏にある場合は失敗させる。
  async function expectSection(hash, heading, body) {
    await until(hash + ' の見出しと本文の表示', (hash, heading, body) => {
      const el = document.querySelector(heading);
      const nav = document.querySelector('.navbar');
      const visibility = { opacityProperty: true, visibilityProperty: true };
      if (location.hash !== hash || !nav || !el?.checkVisibility(visibility)
        || !document.querySelector(body)?.checkVisibility(visibility)) return false;
      const rect = el.getBoundingClientRect();
      const target = document.querySelector(hash);
      if (!target) return false;
      const offset = parseFloat(getComputedStyle(target).scrollMarginTop);
      return Math.abs(target.getBoundingClientRect().top - offset) <= 1
        && rect.top >= nav.getBoundingClientRect().bottom - 1 && rect.bottom <= innerHeight;
    }, hash, heading, body);
    assert.ok(await evaluate(() => document.documentElement.scrollWidth <= innerWidth), hash + ' が横にはみ出しています');
  }
  return { evaluate, until, click, expectSection };
}

test('公開用の制作実績', { timeout: 120000 }, async t => {
  const site = await preview({
    configFile: false, base: '/portfolio/',
    preview: {
      host: '127.0.0.1', port: 0, open: false,
      // 本番の CSS は読み込む。外部の動画、音源、フォームや計測はテストしない。
      headers: { 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; frame-src 'none'" },
    },
  });
  t.after(() => new Promise(resolve => site.httpServer.close(resolve)));
  const url = 'http://127.0.0.1:' + site.httpServer.address().port + '/portfolio/';
  const { send, pageErrors, navigate } = await launchChrome(t);
  const { evaluate, until, click, expectSection } = browserActions(send);

  for (const [width, height, mobile] of [[1360, 900, false], [390, 844, true]]) {
    await t.test(width + 'px でメニューから作品を選び、詳細から戻って再読み込みする', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
      await send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: mobile ? 'reduce' : 'no-preference' }],
      });
      await navigate(() => send('Page.navigate', { url }));
      await until('制作実績と固定メニューの準備', url => location.href === url
        && document.querySelector('#game-2') && getComputedStyle(document.querySelector('.navbar')).position === 'fixed', url);
      if (mobile) await click('.navbar-burger');
      await click('#navbarMenu a[href="#portfolio"]');
      if (mobile) {
        await until('メニューが閉じること', () => document.querySelector('.navbar-burger').ariaExpanded === 'false'
          && !document.querySelector('#navbarMenu').checkVisibility());
      } else {
        await until('スクロール後のフォーカス', () => document.activeElement.id === 'portfolio');
      }
      await expectSection('#portfolio', '.work-section-heading h2', '.work-section-heading p:last-child');
      await click('.work-directory a[href="#web-works"]');
      await expectSection('#web-works', '.web-work-title', '.web-work-summary');
      await until('先頭の作品画像', () => document.querySelector('.web-work-media img')?.naturalWidth > 0);
      await click('.web-work-details summary');
      await until('制作の詳細の展開', () => document.querySelector('.web-work-details[open] dl')
        ?.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
      assert.ok(await evaluate(() => document.documentElement.scrollWidth <= innerWidth), '制作の詳細が横にはみ出しています');
      await click('.web-work-details summary');
      await until('制作の詳細を閉じた状態', () => !document.querySelector('.web-work-details').open);
      await click('.work-directory a[href="#game-works"]');
      await expectSection('#game-works', '#game-works', '.featured-games-label');
      await navigate(() => click('#game-2 a[href="./games/typegunner/"]'));
      await until('TypeGunner の詳細', () => location.pathname === '/portfolio/games/typegunner/'
        && document.querySelector('main h1')?.textContent === 'TypeGunner');
      await navigate(() => click('main nav a[href="../../#game-2"]'));
      const expectTypeGunner = () => expectSection('#game-2', '#game-2 .card-title', '#game-2 .game-overview .about-content');
      await expectTypeGunner();
      const previous = await evaluate(() => performance.timeOrigin);
      await navigate(() => send('Page.reload'));
      assert.notEqual(await evaluate(() => performance.timeOrigin), previous, '再読み込み後の新しいページ');
      await expectTypeGunner();
    });
  }
});
