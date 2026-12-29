// Pages 用ビルドを一時配信し、ページ内の操作と表示を Chrome で確認する。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { preview } from 'vite';
import games from '../../src/data/portfolioData.json' with { type: 'json' };
import news from '../../src/data/whats_new.json' with { type: 'json' };
import { launchChrome } from './chrome.mjs';

function browserActions(send) {
  async function evaluate(fn, ...args) {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression: '(' + fn + ')(...' + JSON.stringify(args) + ')',
      awaitPromise: true,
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
  async function press(key, windowsVirtualKeyCode, { shift = false } = {}) {
    for (const type of ['keyDown', 'keyUp']) {
      // ボタンの Enter 操作には、キーの押下とともに改行文字を送る。
      const text = type === 'keyDown' && key === 'Enter' ? '\r' : undefined;
      await send('Input.dispatchKeyEvent', { type, key, text, code: key, windowsVirtualKeyCode, modifiers: shift ? 8 : 0 });
    }
  }

  async function checkHeader(mobile) {
    const expectFocus = async selector => {
      assert.ok(await evaluate(selector => document.activeElement.matches(selector), selector), '操作位置 ' + selector);
    };
    await press('Tab', 9);
    await expectFocus('.navbar-brand a[href="#home"]');
    assert.ok(await evaluate(() => {
      const brand = document.activeElement;
      const img = brand.querySelector('img');
      const ring = getComputedStyle(brand);
      return brand.ariaLabel?.includes('Cz_mirror') && brand.ariaLabel.includes('ホーム')
        && img.currentSrc === new URL('./assets/image/cz-mirror.svg', document.baseURI).href
        && img.naturalWidth === 180 && img.naturalHeight === 36
        && img.checkVisibility({ opacityProperty: true, visibilityProperty: true })
        && brand.offsetHeight >= 44 && ring.outlineStyle !== 'none' && parseFloat(ring.outlineWidth) >= 2;
    }), 'ロゴの読み込み・リンク名・操作領域・フォーカス枠');

    if (mobile) {
      await press('Tab', 9);
      await expectFocus('.navbar-burger[aria-expanded="false"]');
      await press('Enter', 13);
      await expectFocus('.navbar-burger[aria-expanded="true"]');
      assert.ok(await evaluate(() => document.querySelector('#navbarMenu').checkVisibility()));
      await press('Tab', 9);
      await expectFocus('#navbarMenu a[href="#home"]');
      await press('Escape', 27);
      await expectFocus('.navbar-burger[aria-expanded="false"]');
      assert.ok(await evaluate(() => !document.querySelector('#navbarMenu').checkVisibility()));
      await press('Tab', 9, { shift: true });
      await expectFocus('.navbar-brand a');
    }

    // 固定ヘッダーにフォーカスを残して本文をスクロールし、途中から先頭に戻る。
    await evaluate(() => document.querySelector('#about').scrollIntoView({ behavior: 'instant' }));
    assert.ok(await evaluate(() => scrollY > 0));
    await press('Enter', 13);
    assert.ok(await evaluate(() => location.hash === '#home' && scrollY <= 1), 'Enter で直ちに先頭へ戻る');
    await expectFocus('#home');
    await press('Tab', 9);
    await expectFocus('#home .hero-primary-action');
  }

  async function checkGallery({ title, root, images, items }, wasRequested) {
    await evaluate(root => document.querySelector(root).scrollIntoView({ block: 'center', behavior: 'instant' }), root);
    await until(title + ' のサムネイル', (root, count) => {
      const thumbs = document.querySelectorAll(root + ' .thumbnail-wrapper img.loaded');
      return thumbs.length === count && [...thumbs].every(img => img.naturalWidth > 0);
    }, root, images.length);
    const thumbnails = await evaluate(root =>
      [...document.querySelectorAll(root + ' .thumbnail-wrapper img')].map(img => img.getAttribute('src')), root);
    const thumbnailSrc = item => item.thumbnailSrc ?? item.src;
    assert.deepEqual(thumbnails, images.map(thumbnailSrc), title + ' の一覧に指定の画像を掲載順で表示する');
    // 2 枚だけの作品では、2 枚目の次は先頭に戻る。
    const [first, second, third = first] = images;
    // この操作試験の PC・スマホ幅はともに等倍で、候補があれば小さい方を使う。
    const previews = item => item.previewSrcSet?.split(/\s*,\s*/).map(entry => entry.split(' ')[0]) ?? [];
    const mainSrc = item => previews(item)[0] ?? item.src;
    const resources = items.flatMap(item => [item.src, ...previews(item)]);
    function expectTransfers(selected, expanded = []) {
      const expected = new Set([...selected.map(mainSrc), ...expanded.map(item => item.src)]);
      for (const item of images) if (!item.thumbnailSrc) expected.add(item.src);
      assert.deepEqual(new Set(resources.filter(wasRequested)), expected, title + ' の表示に必要な画像だけを取得する');
    }
    const expectImage = (selector, item, expected = item.src) => until(title + ' ' + selector, (selector, src, expected) => {
      const img = document.querySelector(selector);
      return img?.getAttribute('src') === src && img.currentSrc === new URL(expected, document.baseURI).href
        && img.naturalWidth > 0 && img.checkVisibility({ opacityProperty: true });
    }, root + ' ' + selector, item.src, expected);

    await expectImage('.main-media img', first, mainSrc(first));
    expectTransfers([first]);
    assert.ok(await evaluate(root => {
      const gallery = document.querySelector(root);
      const image = gallery.querySelector('.main-media').getBoundingClientRect();
      const zoom = gallery.querySelector('.gallery-zoom').getBoundingClientRect();
      return zoom.top >= image.bottom - 1 && zoom.height >= 44 && zoom.width >= 44 && zoom.right <= image.right + 1;
    }, root), title + ' の拡大ボタンがゲーム画面に重ならず、画像の下に収まる');
    await click(root + ' .thumbnails > :nth-child(2 of .thumbnail-wrapper:has(img)) button');
    await expectImage('.main-media img', second, mainSrc(second));
    expectTransfers([first, second]);
    await click(root + ' .gallery-zoom');
    await expectImage('dialog[open] img', second);
    expectTransfers([first, second], [second]);
    await press('ArrowLeft', 37);
    await expectImage('dialog[open] img', first);
    await press('ArrowRight', 39);
    await expectImage('dialog[open] img', second);
    await click(root + ' button[aria-label="次の画像"]');
    await expectImage('dialog[open] img', third);
    await press('Escape', 27);
    await until(title + ' の選択とフォーカスの復帰', (root, src) => {
      const gallery = document.querySelector(root);
      return !gallery.querySelector('dialog[open]') && document.activeElement === gallery.querySelector('.gallery-zoom')
        && gallery.querySelector('.thumbnail-wrapper:has([aria-pressed="true"]) img')?.getAttribute('src') === src;
    }, root, thumbnailSrc(third));
    await expectImage('.main-media img', third, mainSrc(third));
    // ボタンのほか、プレビューの中央を直接クリックしても同じ画像を開ける。
    await click(root + ' .main-media-container');
    await expectImage('dialog[open] img', third);
    await click(root + ' button[aria-label="閉じる"]');
    await until(title + ' の閉じるボタンからの復帰', root =>
      !document.querySelector(root + ' dialog[open]') && document.activeElement === document.querySelector(root + ' .gallery-zoom'), root);
  }
  async function checkSingleImage(game) {
    const section = '#' + (game.sectionId || 'game-' + game.id);
    const summary = section + ' summary';
    const compact = await evaluate(selector => document.querySelector(selector)?.classList.contains('other-game'), section);
    if (compact) {
      await click(summary);
      await until(game.title + ' の詳細', selector => !!document.querySelector(selector + ' details[open]'), section);
    }
    await evaluate(selector => document.querySelector(selector + ' .game-gallery')
      .scrollIntoView({ block: 'center', behavior: 'instant' }), section);
    await until(game.title + ' の作品画像', (selector, src) => {
      const img = document.querySelector(selector + ' .game-gallery img');
      return img?.getAttribute('src') === src && img.naturalWidth > 0 && img.checkVisibility({ opacityProperty: true });
    }, section, game.screenshots[0].src);
    assert.ok(await evaluate(selector => {
      const gallery = document.querySelector(selector + ' .game-gallery');
      return !gallery.querySelector('button, dialog, .thumbnails, .gallery-caption')
        && document.documentElement.scrollWidth <= innerWidth;
    }, section), game.title + ' の単一画像に不要な操作や横はみ出しがある');
    if (compact) {
      assert.ok(await evaluate(selector => {
        const card = document.querySelector(selector + ' .store-card');
        const bounds = card.getBoundingClientRect();
        const copy = card.querySelector('.game-overview').getBoundingClientRect();
        return copy.left >= bounds.left && copy.right <= bounds.right && card.scrollWidth <= card.clientWidth;
      }, section), game.title + ' の本文が詳細枠からはみ出しています');
      assert.equal(await evaluate(selector => document.querySelector(selector + ' .work-primary-link')?.getAttribute('href'),
        section), game.demoLinks[0].url, game.title + ' のプレイ先');
      await click(summary);
      await until(game.title + ' を閉じる', selector => !document.querySelector(selector + ' details[open]'), section);
    }
  }
  return { evaluate, until, click, press, expectSection, checkHeader, checkGallery, checkSingleImage };
}

test('公開用のポートフォリオ', { timeout: 120000 }, async t => {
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
  const { evaluate, until, click, press, expectSection, checkHeader, checkGallery, checkSingleImage } = browserActions(send);

  const galleries = games.map(game => ({
    title: game.title,
    root: '#' + (game.sectionId || 'game-' + game.id) + ' .game-gallery',
    items: game.screenshots ?? [],
    images: (game.screenshots ?? []).filter(item => item.type === 'image'),
  })).filter(gallery => gallery.images.length > 1);
  assert.ok(galleries.length > 0, '複数の静止画を掲載する作品がありません');
  const typegunner = games.find(game => game.id === 2);
  const media = typegunner.screenshots;
  const movie = new URL(media.find(item => item.type === 'video').src, url);
  const stills = media.filter(item => item.type === 'image');
  const typegunnerImages = new URL('./assets/image/portfolio/typegunner/', url);
  const firstPreview = new URL('practice.webp', typegunnerImages);
  const secondSources = ['intro-768.webp', 'intro-1281.webp', 'screenshot2.png'].map(file => new URL(file, typegunnerImages));
  const secondThumb = new URL(stills[1].thumbnailSrc, url);
  await send('Network.enable');

  async function trackRequests(t, pageUrl) {
    // 同じ画像の二重取得も検出できるよう、要求を順に残す。
    const paths = [];
    function record(request) {
      // 前の画面から遅れて届いた動画の分割要求を混ぜない。
      if (request.headers.referer === pageUrl) paths.push(new URL(request.url, url).pathname);
    }
    site.httpServer.prependListener('request', record);
    t.after(() => site.httpServer.off('request', record));
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    t.after(() => send('Network.setCacheDisabled', { cacheDisabled: false }));
    return paths;
  }

  for (const [width, height, mobile] of [[1360, 900, false], [390, 844, true]]) {
    // サブテストの登録時に次の画面幅で上書きしないよう、実行時に切り替える。
    async function setViewport() {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
      await send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: mobile ? 'reduce' : 'no-preference' }],
      });
    }

    await t.test(width + 'px でトップに表示する作品の背景だけを WebP で読み込む', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await setViewport();
      await navigate(() => send('Page.navigate', { url }));
      const backgrounds = await evaluate(async () => {
        // 検査のための画像読み込みと区別するため、ページが要求した URL を先に記録する。
        const requests = performance.getEntriesByType('resource').map(entry => entry.name)
          .filter(src => /\/(hero-(rayser|typegunner)\.webp|(RAYSER|TypeGunner)_Library_3840x1240\.png)$/.test(src));
        for (const src of requests) {
          const image = new Image();
          image.src = src;
          await image.decode();
        }
        return requests.map(src => new URL(src).pathname.split('/').pop());
      });
      // 動きを減らす設定のスマホでは、切り替えない 2 枚目の背景を取得しない。
      assert.deepEqual(backgrounds.sort(), mobile ? ['hero-rayser.webp'] : ['hero-rayser.webp', 'hero-typegunner.webp']);
    });

    await t.test(width + 'px でメニューから作品を選び、詳細から戻って再読み込みする', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await setViewport();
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

    await t.test(width + 'px でキーボードからヘッダーを操作し、ロゴからホームに戻る', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await setViewport();
      await navigate(() => send('Page.navigate', { url: url + '?header' }));
      assert.deepEqual(await evaluate(() => [innerWidth, matchMedia('(prefers-reduced-motion: reduce)').matches]),
        [width, mobile], '画面幅と動きを減らす設定');
      await checkHeader(mobile);
    });

    await t.test(width + 'px でフッターのロゴ、キャッチコピー、ライセンスを表示する', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await setViewport();
      await navigate(() => send('Page.navigate', { url: url + '?footer' }));
      await evaluate(() => document.querySelector('footer').scrollIntoView({ block: 'end', behavior: 'instant' }));
      await until('ヘッダーと同じロゴの読み込み', () => {
        const logo = document.querySelector('footer img');
        return logo?.naturalWidth > 0 && logo.currentSrc === document.querySelector('.navbar-brand img').currentSrc;
      });
      assert.ok(await evaluate(() => {
        const footer = document.querySelector('footer');
        const tagline = footer.querySelector('.footer-tagline');
        const license = footer.querySelector('a[href*="opensource.org"]');
        return tagline?.textContent === 'Create Beyond Yourself.' && license?.textContent === 'MIT'
          && [footer.querySelector('img'), tagline, license].every(item => {
            const rect = item.getBoundingClientRect();
            return item.checkVisibility({ opacityProperty: true, visibilityProperty: true })
              && rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight;
          });
      }), 'フッターの内容が画面内に収まる');
    });

    await t.test(width + 'px で選択と拡大に必要な画像だけ取得し、閉じても選択と操作位置を保つ', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await setViewport();
      const pageUrl = url + '?gallery=' + width;
      const requests = await trackRequests(t, pageUrl);
      await navigate(() => send('Page.navigate', { url: pageUrl + '#game-works' }));
      await until('ゲーム一覧の準備', () => !!document.querySelector('#game-2 .game-gallery'));
      const wasRequested = src => requests.includes(new URL(src, url).pathname);
      for (const gallery of galleries) await checkGallery(gallery, wasRequested);
    });

    await t.test(width + 'px でサムネイルの取得に失敗しても番号で軽量版を選べる', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await setViewport();
      const pageUrl = url + '?thumbnail=' + width;
      const requests = await trackRequests(t, pageUrl);
      await send('Network.setBlockedURLs', { urls: [secondThumb.href] });
      t.after(() => send('Network.setBlockedURLs', { urls: [] }));
      await navigate(() => send('Page.navigate', { url: pageUrl + '#game-2' }));
      await expectSection('#game-2', '#game-2 .card-title', '#game-2 .thumbnails');
      await until('画像番号とボタンの名前', alt => {
        const number = document.querySelector('#game-2 .thumbnail-number');
        return number?.textContent === '2' && number.checkVisibility()
          && number.closest('.thumbnail-wrapper').querySelector('button').ariaLabel === alt;
      }, stills[1].alt);
      assert.ok(secondSources.every(src => !requests.includes(src.pathname)), 'サムネイルの代わりにメイン画像を先読みしない');
      await click('#game-2 .thumbnail-wrapper:has(.thumbnail-number) button');
      await until('番号で選んだ軽量版', src => document.querySelector('#game-2 .main-media img.loaded')?.currentSrc === src,
        secondSources[0].href);
      assert.ok(secondSources.slice(1).every(src => !requests.includes(src.pathname)), '別サイズや元画像は取得しない');
    });

    await t.test(width + 'px で動画の取得時期と、画像・動画の読込失敗からの復帰を確認する', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await setViewport();
      const pageUrl = url + '?media=' + width;
      const requests = await trackRequests(t, pageUrl);
      // 動画は分割取得されるため、同一ファイルへの要求をまとめる。
      const movies = () => [...new Set(requests.filter(path => path.endsWith('.mp4')))];
      await navigate(() => send('Page.navigate', { url: pageUrl + '#game-2' }));
      // 画像の先読みはアンカー移動中にも始まるため、先に作品の位置が確定するのを待つ。
      await expectSection('#game-2', '#game-2 .card-title', '#game-2 .thumbnails');
      await until('初期画像とサムネイル', (first, second) => {
        const main = document.querySelector('#game-2 .main-media img.loaded');
        return main?.currentSrc === first && [...document.querySelectorAll('#game-2 .thumbnails img.loaded')]
          .some(img => img.src === second);
      }, firstPreview.href, secondThumb.href);
      assert.deepEqual(movies(), [], '静止画を見ている間は動画を要求しない');
      const videoButton = '#game-2 .thumbnails button[aria-label="TypeGunnerの動画を表示"]';
      await click(videoButton);
      await until('動画ボタンの選択', selector => document.querySelector(selector)?.ariaPressed === 'true', videoButton);
      await until('動画の読み込みと停止状態', src => {
        const video = document.querySelector('#game-2 video');
        return video?.currentSrc === src && video.readyState >= 1 && video.controls && video.paused && !video.autoplay;
      }, movie.href);
      assert.deepEqual(movies(), [movie.pathname]);

      // 一覧に読み込んだサムネイルは残し、メイン画像の取得だけを失敗させる。
      await send('Network.setBlockedURLs', { urls: secondSources.map(src => src.href) });
      t.after(() => send('Network.setBlockedURLs', { urls: [] }));
      await click('#game-2 .thumbnails > :nth-child(2 of .thumbnail-wrapper:has(img)) button');
      await until('画像エラーの表示', () =>
        !!document.querySelector('#game-2 .main-media [role="status"]')?.checkVisibility());
      assert.ok(await evaluate(() => !document.querySelector('#game-2 video')
        && !document.querySelector('#game-2 .gallery-zoom')?.checkVisibility()), '失敗した画像は拡大できない');
      await click('#game-2 .thumbnails > :nth-child(1 of .thumbnail-wrapper:has(img)) button');
      await until('別の画像と拡大ボタンの復帰', src => {
        const img = document.querySelector('#game-2 .main-media img');
        return img?.currentSrc === src && img.naturalWidth > 0 && document.querySelector('#game-2 .gallery-zoom')?.checkVisibility();
      }, firstPreview.href);
      await click('#game-2 .gallery-zoom');
      await click('#game-2 button[aria-label="次の画像"]');
      const expectImageError = () => until('拡大中の画像エラー', () =>
        !!document.querySelector('#game-2 dialog[open] [role="status"]')?.checkVisibility()
        && !!document.querySelector('#game-2 .main-media [role="status"]'));
      await expectImageError();
      await click('#game-2 button[aria-label="前の画像"]');
      await until('エラーから前の場面に戻り再び拡大できる', src =>
        document.querySelector('#game-2 dialog[open] img.loaded')?.getAttribute('src') === src
        && document.querySelector('#game-2 .gallery-scale').checkVisibility({ visibilityProperty: true }), stills[0].src);
      await click('#game-2 button[aria-label="次の画像"]');
      await expectImageError();
      await click('#game-2 button[aria-label="閉じる"]');
      await until('選択中のサムネイルへの復帰', () =>
        document.activeElement.matches('#game-2 .thumbnails [aria-pressed="true"]'));

      await send('Network.setBlockedURLs', { urls: [movie.href] });
      await click(videoButton);
      await until('動画エラーの表示', () =>
        !!document.querySelector('#game-2 .lazy-video-container [role="status"]')?.checkVisibility());
      await click('#game-2 .thumbnails > :nth-child(1 of .thumbnail-wrapper:has(img)) button');
      await until('動画エラーから静止画に戻る', src => {
        const gallery = document.querySelector('#game-2 .game-gallery');
        return !gallery.querySelector('video, [role="status"]') && gallery.querySelector('.main-media img.loaded')?.currentSrc === src
          && gallery.querySelector('.gallery-zoom')?.checkVisibility();
      }, firstPreview.href);
    });

    await t.test(width + 'px で単一画像の作品と折りたたみの詳細を確認する', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await navigate(() => send('Page.navigate', { url: url + '?covers#chikenrunv2' }));
      await expectSection('#chikenrunv2', '#chikenrunv2 .card-title', '#chikenrunv2 .game-gallery');
      const singles = games.filter(game => game.screenshots?.length === 1 && game.screenshots[0].type === 'image');
      assert.ok(singles.length > 0);
      for (const game of singles) await checkSingleImage(game);
    });

    await t.test(width + 'px で拡大表示に非対応でもサムネイルから画像を選べる', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await setViewport();
      // 初回描画の前に、ダイアログ自体がない環境と拡大用のメソッドだけがない環境を再現する。
      const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', {
        source: mobile ? 'delete window.HTMLDialogElement?.prototype.showModal' : 'delete window.HTMLDialogElement',
      });
      t.after(() => send('Page.removeScriptToEvaluateOnNewDocument', { identifier }));
      await navigate(() => send('Page.navigate', { url: url + '?no-dialog#game-works' }));
      await until('ゲーム一覧の準備', () => !!document.querySelector('#game-2 .game-gallery'));
      for (const { title, root, images } of galleries) {
        const [initial, target] = images;
        await evaluate(root => document.querySelector(root).scrollIntoView({ block: 'center', behavior: 'instant' }), root);
        // 各画像の遅延読み込みは独立しているので、メイン画像だけでは選ぶ順番が確定しない。
        await until(title + ' の初期画像とサムネイル', (root, src, count) => {
          const gallery = document.querySelector(root);
          return gallery.querySelector('.main-media img.loaded')?.getAttribute('src') === src
            && gallery.querySelectorAll('.thumbnail-wrapper img.loaded').length === count;
        }, root, initial.src, images.length);
        assert.ok(await evaluate(root => !document.querySelector(root).querySelector('.gallery-zoom, dialog'), root),
          title + ' に使用できない拡大操作が残っています');
        await click(root + ' .thumbnails > :nth-child(2 of .thumbnail-wrapper:has(img)) button');
        await until(title + ' の選択画像と説明', (root, target) => {
          const gallery = document.querySelector(root);
          const img = gallery.querySelector('.main-media img');
          const selected = gallery.querySelectorAll('.thumbnails button[aria-pressed="true"]');
          const caption = gallery.querySelector('.gallery-caption');
          return img?.getAttribute('src') === target.src && img.naturalWidth > 0 && img.checkVisibility({ opacityProperty: true })
            && selected.length === 1 && selected[0].ariaLabel === target.alt
            && !gallery.querySelector('.gallery-zoom, dialog')
            && caption?.checkVisibility() && caption.textContent.includes(target.alt);
        }, root, target);
      }
    });
  }

  for (const width of [1360, 320]) {
    await t.test(width + 'px で相談例から料金の詳細を開閉し、お問い合わせに進める', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: width === 320 });
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await navigate(() => send('Page.navigate', { url: url + '?consultation=' + width }));
      await until('相談案内の準備', () => !!document.querySelector('#consultation'));
      await click('#home a[href="#consultation"]');
      await expectSection('#consultation', '#consultation h2', '.consultation-examples dd');
      assert.ok(await evaluate(() => document.querySelector('#support-flow .consultation-steps li')
        ?.checkVisibility({ opacityProperty: true, visibilityProperty: true })), 'ご相談の流れの表示');

      await press('Tab', 9);
      await until('閉じた料金詳細にフォーカスが移る', () =>
        document.activeElement.matches('.pricing-details:not([open]) > summary:focus-visible')
        && document.activeElement.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
      await press('Enter', 13);
      await until('料金詳細の展開', () => document.querySelector('.pricing-details[open] .pricing-full-list')
        ?.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
      assert.ok(await evaluate(() => {
        const examples = [...document.querySelectorAll('.pricing-examples > div')];
        const rows = [...document.querySelectorAll('.pricing-full-list > div')];
        const visible = amount => amount?.checkVisibility({ opacityProperty: true, visibilityProperty: true })
          && amount.innerText.trim().length > 0;
        return examples.length > 0 && rows.length > examples.length
          && rows.every(row => visible(row.querySelector('.pricing-amount')))
          && examples.every(example => visible(example.querySelector('dd')) && rows.some(row =>
            row.querySelector('dt').innerText === example.querySelector('dt').innerText
            && row.querySelector('.pricing-amount').innerText === example.querySelector('dd').innerText));
      }), '費用の例と詳細で項目と金額が一致する');
      assert.ok(await evaluate(() => document.documentElement.scrollWidth <= innerWidth), '料金詳細が横にはみ出しています');
      // ページ全体は収まっても、拡大した文字が項目の枠から隣の金額へはみ出すことがある。
      assert.ok(await evaluate(() => {
        const root = document.documentElement;
        const original = root.style.fontSize;
        root.style.fontSize = '200%';
        try {
          const entries = document.querySelectorAll(
            '.consultation-steps li, .pricing-layout, .pricing-layout dt, .pricing-layout dd, #price-guide .consultation-footer'
          );
          const numbers = document.querySelectorAll('.consultation-steps li > span');
          return [...entries].every(entry => entry.scrollWidth <= entry.clientWidth + 1)
            && numbers.length > 0 && [...numbers].every(number => number.offsetWidth === number.offsetHeight);
        } finally {
          root.style.fontSize = original;
        }
      }), '文字を 2 倍にしても手順の番号は円形で、手順、料金、問い合わせが各欄に収まる');
      await press('Enter', 13);
      await until('料金詳細を閉じる', () => !document.querySelector('.pricing-details').open);
      await press('Tab', 9);
      assert.ok(await evaluate(() => document.activeElement.matches('.consultation-contact[href="#contact"]:focus-visible')),
        'お問い合わせにフォーカスが移る');
      await press('Enter', 13);
      await expectSection('#contact', '#contact h2', '#contact .contact-guide');
    });
  }

  // 本文幅 64rem の前後は、スクロールバーの幅に左右されない画面幅を選ぶ。
  for (const [width, sideBySide] of [[1360, true], [1200, true], [1152, false], [390, false], [320, false]]) {
    await t.test(width + 'px で外部フォームを読み込めなくても別の連絡先を選べる', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: width < 768 });
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await navigate(() => send('Page.navigate', { url: url + '?contact=' + width }));
      await until('相談案内の準備', () => !!document.querySelector('#consultation'));
      await click('#home a[href="#contact"]');
      await expectSection('#contact', '#contact h2', '#contact .contact-links');
      assert.ok(await evaluate(sideBySide => {
        const guide = document.querySelector('.contact-guide').getBoundingClientRect();
        const form = document.querySelector('#contact iframe').getBoundingClientRect();
        return form.width >= Math.min(document.documentElement.clientWidth, 320) && form.height > 0 && (sideBySide
          ? form.left >= guide.right && form.top < guide.bottom
          : form.top >= guide.bottom);
      }, sideBySide), 'フォームの幅を確保し、案内の' + (sideBySide ? '横' : '下') + 'に表示する');

      // テスト用の配信設定では iframe を遮断している。外部サイトを開かず操作位置を調べる。
      for (const name of ['X', 'Wantedly']) {
        await press('Tab', 9);
        assert.ok(await evaluate(name => {
          const link = document.activeElement;
          const rect = link.getBoundingClientRect();
          const ring = getComputedStyle(link);
          return link.matches('#contact a:focus-visible') && link.innerText.includes(name)
            && link.checkVisibility({ opacityProperty: true, visibilityProperty: true })
            && ring.outlineStyle !== 'none' && parseFloat(ring.outlineWidth) >= 2
            && rect.width >= 44 && rect.height >= 48
            && rect.top >= document.querySelector('.navbar').getBoundingClientRect().bottom && rect.bottom <= innerHeight
            && link.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
        }, name), name + ' の操作位置と押しやすさ');
      }

      assert.ok(await evaluate(() => {
        const root = document.documentElement;
        const original = root.style.fontSize;
        root.style.fontSize = '200%';
        try {
          const items = document.querySelectorAll('#contact, #contact .contact-layout, #contact .contact-guide, #contact h2, #contact a');
          return [...items].every(item => item.scrollWidth <= item.clientWidth + 1);
        } finally {
          root.style.fontSize = original;
        }
      }), '文字を 2 倍にしても案内とリンクが枠に収まる');
    });
  }

  await t.test('320px で TypeGunner のプレイ先から遊び方へキーボードで移動できる', async t => {
    t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 720, deviceScaleFactor: 1, mobile: true });
    await navigate(() => send('Page.navigate', { url: url + '?play-links#game-2' }));
    await expectSection('#game-2', '#game-2 .card-title', '#game-2 .game-platform');
    const links = await evaluate(() => {
      const actions = [...document.querySelectorAll('#game-2 .game-overview ul a')];
      actions[0].focus();
      return actions.map(link => {
        const rect = link.getBoundingClientRect();
        return [link.getAttribute('href'), rect.left >= 0 && rect.right <= innerWidth && rect.height >= 44];
      });
    });
    assert.deepEqual(links, [[typegunner.demoLinks[0].url, true], [typegunner.detailUrl, true]]);
    await press('Tab', 9);
    assert.ok(await evaluate(() => document.activeElement.matches('#game-2 .game-detail-link:focus-visible')
      && getComputedStyle(document.activeElement).outlineStyle !== 'none'), '作品紹介にフォーカス枠が見える');
    await navigate(() => press('Enter', 13));
    await until('作品紹介への移動', () => location.pathname === '/portfolio/games/typegunner/'
      && document.querySelector('#typegunner-modes')?.checkVisibility());
  });

  const fullSize = ['practice.webp', 'intro-1281.webp', 'street-1281.webp', 'boss-1280.webp'];
  for (const [width, density, mode, filenames] of [
    [390, 2, '通常', ['practice.webp', 'intro-768.webp', 'street-768.webp', 'boss-768.webp']],
    [390, 3, '通常', fullSize],
    [1360, 2, '通常', fullSize],
    [390, 2, 'WebP 非対応', ['screenshot1.png', 'screenshot2.png', 'screenshot3.png', 'screenshot4.png']],
  ]) {
    await t.test(`TypeGunner の 4 場面で選んだ画像だけを取得する（${width}px・${density} 倍・${mode}）`, async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: density, mobile: width < 768 });
      const pageUrl = url + '?typegunner=' + width + '-' + density + '-' + encodeURIComponent(mode);
      const requests = await trackRequests(t, pageUrl);
      if (mode === 'WebP 非対応') {
        await send('Emulation.setDisabledImageTypes', { imageTypes: ['webp'] });
        t.after(() => send('Emulation.setDisabledImageTypes', { imageTypes: [] }));
      }
      await navigate(() => send('Page.navigate', { url: pageUrl + '#game-2' }));
      await expectSection('#game-2', '#game-2 .card-title', '#game-2 .thumbnails');
      const expected = [];
      for (const [index, filename] of filenames.entries()) {
        if (index > 0) await click(`#game-2 .thumbnails button[aria-label="${stills[index].alt}"]`);
        await until(filename, src => document.querySelector('#game-2 .main-media img.loaded')?.currentSrc === src,
          typegunnerImages.href + filename);
        expected.push(typegunnerImages.pathname + filename);
        const frames = requests.filter(path => path.startsWith(typegunnerImages.pathname) && !path.includes('/thumb-'));
        assert.deepEqual(frames, expected, '選んだ場面の画像を 1 回だけ取得し、別サイズや動画を先読みしない');
      }
    });
  }

  for (const [width, density, mode, filename] of [
    [390, 2, '通常', 'preview-1-864.webp'],
    [1360, 2, '通常', 'preview-1-1440.webp'],
    [390, 3, '通常', 'preview-1-1440.webp'],
    [390, 2, 'IntersectionObserver なし', 'preview-1-864.webp'],
    [390, 2, 'WebP 非対応', 'screenshot1.png'],
    [390, 2, '軽量版の通信失敗', 'screenshot1.png'],
  ]) {
    await t.test('RAYSER のメイン画像は ' + width + 'px・' + density + ' 倍・' + mode + ' で ' + filename + ' を使う', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: density, mobile: width < 768 });
      const directory = new URL('./assets/image/portfolio/rayser/', url);
      const pageUrl = url + '?rayser=' + width + '-' + density + '-' + encodeURIComponent(mode);
      const requests = await trackRequests(t, pageUrl);
      if (mode === 'IntersectionObserver なし') {
        const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', {
          source: 'delete window.IntersectionObserver',
        });
        t.after(() => send('Page.removeScriptToEvaluateOnNewDocument', { identifier }));
      } else if (mode === 'WebP 非対応') {
        await send('Emulation.setDisabledImageTypes', { imageTypes: ['webp'] });
        t.after(() => send('Emulation.setDisabledImageTypes', { imageTypes: [] }));
      } else if (mode === '軽量版の通信失敗') {
        await send('Network.setBlockedURLs', { urls: [directory.href + 'preview-1-864.webp'] });
        t.after(() => send('Network.setBlockedURLs', { urls: [] }));
      }
      await navigate(() => send('Page.navigate', { url: pageUrl + '#rayser' }));
      await until('最初の場面の読み込み', () => document.querySelector('#rayser .main-media img.loaded')?.naturalWidth > 0);
      assert.equal(await evaluate(() => document.querySelector('#rayser .main-media img').currentSrc), directory.href + filename);
      const frames = requests.filter(path => path.startsWith(directory.pathname) && !path.includes('/thumb-'));
      assert.deepEqual(frames, [directory.pathname + filename], '別サイズや動画を同時に取得しない');
    });
  }

  // click() は操作前にスクロールするため、ボタンを押す前の位置と重なりを直接確認する。
  for (const [width, height, scale, side = 0, bottom = 0] of [
    [320, 568, 200], [568, 260, 200], [844, 390, 100], [844, 390, 200, 47, 21],
  ]) {
    await t.test(`${width}×${height} 文字 ${scale}% で画像と説明を見ながら拡大、移動、終了できる`, async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
      await send('Emulation.setSafeAreaInsetsOverride', { insets: { left: side, right: side, bottom } });
      t.after(() => send('Emulation.setSafeAreaInsetsOverride', { insets: {} }));
      await navigate(() => send('Page.navigate', { url: url + `?lightbox=${width}-${scale}#game-2` }));
      await until('ギャラリーの準備', () => !!document.querySelector('#game-2 .gallery-zoom'));
      await evaluate(() => document.querySelector('#game-2 .main-media').scrollIntoView({ block: 'center', behavior: 'instant' }));
      await until('最初の画像', () => !!document.querySelector('#game-2 .main-media img.loaded'));
      await evaluate(scale => { document.documentElement.style.fontSize = scale + '%'; }, scale);
      await click('#game-2 .gallery-zoom');
      await until('元画像の表示', () => !!document.querySelector('dialog[open] img.loaded'));
      const layout = await evaluate((side, bottom) => {
        const dialog = document.querySelector('dialog[open]');
        const caption = dialog.querySelector('p');
        const image = dialog.querySelector('img');
        const box = image.getBoundingClientRect();
        const buttons = [...dialog.querySelectorAll('button')];
        const controls = buttons.filter(button => {
          const r = button.getBoundingClientRect();
          return r.width >= 44 && r.height >= 44 && r.left >= side && r.right <= innerWidth - side
            && r.top >= 0 && r.bottom <= innerHeight - bottom
            && (r.right <= box.left || r.left >= box.right || r.bottom <= box.top || r.top >= box.bottom)
            && button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        });
        caption.scrollTop = caption.scrollHeight;
        const end = caption.lastElementChild.getBoundingClientRect().bottom;
        return {
          controls: controls.map(button => button.ariaLabel),
          fits: dialog.scrollWidth <= dialog.clientWidth && dialog.scrollHeight <= dialog.clientHeight
            && box.left >= side && box.right <= innerWidth - side && box.top >= 0 && box.bottom <= innerHeight - bottom,
          readable: caption.clientHeight > 0 && caption.scrollWidth <= caption.clientWidth
            && end <= caption.getBoundingClientRect().bottom + 1,
          imageWidth: Math.min(box.width, box.height * image.naturalWidth / image.naturalHeight),
        };
      }, side, bottom);
      assert.deepEqual(layout.controls, ['画像を2倍に拡大', '閉じる', '前の画像', '次の画像']);
      assert.ok(layout.fits && layout.readable, JSON.stringify(layout));
      if (width === 844 && scale === 100) assert.ok(layout.imageWidth >= 640, '横向きで画像を大きく表示');
      await click('dialog[open] .gallery-scale');
      const zoom = await evaluate(() => {
        const area = document.querySelector('dialog[open] .gallery-window');
        const rect = area.getBoundingClientRect();
        const image = area.querySelector('img').getBoundingClientRect();
        return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, start: area.scrollLeft,
          scaleX: image.width / area.clientWidth, scaleY: image.height / area.clientHeight };
      });
      assert.ok(Math.abs(zoom.scaleX - 2) < 0.02 && Math.abs(zoom.scaleY - 2) < 0.02, JSON.stringify(zoom));
      if (width === 320) {
        await send('Emulation.setTouchEmulationEnabled', { enabled: true });
        t.after(() => send('Emulation.setTouchEmulationEnabled', { enabled: false }));
        const touch = (type, dx) => send('Input.dispatchTouchEvent', {
          type, touchPoints: dx === undefined ? [] : [{ x: zoom.x - dx, y: zoom.y }],
        });
        await touch('touchStart', 0);
        for (const dx of [20, 40, 60, 80]) await touch('touchMove', dx);
        await touch('touchEnd');
        await until('指で画像内を移動しても同じ場面を表示', (start, src) => {
          const area = document.querySelector('dialog[open] .gallery-window');
          return area.scrollLeft > start && area.querySelector('img')?.getAttribute('src') === src;
        }, zoom.start, stills[0].src);
      }
      await click('dialog[open] [aria-label="前の画像"]');
      await until('最後の場面を全体表示し、説明は先頭に戻す', src => {
        const dialog = document.querySelector('dialog[open]');
        return dialog.querySelector('img.loaded')?.getAttribute('src') === src && dialog.querySelector('p').scrollTop === 0
          && dialog.querySelector('.gallery-scale').ariaLabel === '画像を2倍に拡大';
      }, stills.at(-1).src);
      await click('dialog[open] [aria-label="閉じる"]');
      await until('一覧の操作位置', () => document.activeElement.matches('#game-2 .gallery-zoom'));
    });
  }

  for (const { title, root, images } of galleries) {
    await t.test(title + ' の画像をドラッグとキーで見渡し、端の場面を行き来できる', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await send('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });
      const pageUrl = url + '?pan=' + encodeURIComponent(title);
      const requests = await trackRequests(t, pageUrl);
      await navigate(() => send('Page.navigate', { url: pageUrl + root.split(' ')[0] }));
      await until('画像の準備', root => !!document.querySelector(root + ' .main-media img.loaded'), root);
      await click(root + ' .gallery-zoom');
      const expectScene = async number => {
        await until('元画像と番号、説明の一致', (item, number) => {
          const dialog = document.querySelector('dialog[open]');
          return dialog.querySelector('img.loaded')?.getAttribute('src') === item.src
            && dialog.querySelector('.gallery-count b').textContent === String(number)
            && dialog.querySelector('p').textContent.includes(item.alt)
            && dialog.querySelector('.gallery-scale').ariaLabel === '画像を2倍に拡大';
        }, images[number - 1], number);
      };
      await expectScene(1);
      await click('dialog[open] .gallery-scale');
      const position = () => evaluate(() => {
        const area = document.querySelector('dialog[open] .gallery-window');
        return [area.scrollLeft, area.scrollTop];
      });
      const [left, top] = await position();
      const { x, y, centered } = await evaluate(() => {
        const area = document.querySelector('dialog[open] .gallery-window');
        const r = area.getBoundingClientRect();
        const centered = Math.abs(area.scrollWidth - area.clientWidth - 2 * area.scrollLeft) <= 2
          && Math.abs(area.scrollHeight - area.clientHeight - 2 * area.scrollTop) <= 2
          && Math.abs(area.scrollWidth - 2 * area.clientWidth) <= 2 && Math.abs(area.scrollHeight - 2 * area.clientHeight) <= 2;
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, centered };
      });
      assert.ok(centered && left > 0 && top > 0, '中央から見られる');
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x - 60, y: y + 40, button: 'left', buttons: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x - 60, y: y + 40, button: 'left' });
      assert.deepEqual(await position(), [left + 60, top - 40]);
      await press('ArrowLeft', 37);
      await until('画像にフォーカス中は画像内を移動', before => {
        const area = document.activeElement;
        return area.matches('.gallery-window') && area.scrollLeft < before;
      }, left + 60);
      await click('dialog[open] .gallery-scale');
      assert.deepEqual(await position(), [0, 0]);
      await expectScene(1);
      assert.equal(requests.filter(path => path === new URL(images[0].src, url).pathname).length, 1);
      await press('Enter', 13);
      await press('ArrowLeft', 37);
      await expectScene(images.length);
      assert.ok(await evaluate(() => document.activeElement.ariaLabel === '前の画像'));
      await press('ArrowRight', 39);
      await expectScene(1);
      assert.ok(!requests.some(path => path.endsWith('.mp4')));
      await click('dialog[open] .gallery-scale');
      await press('Escape', 27);
      await until('拡大ボタンに復帰', root => document.activeElement.matches(root + ' .gallery-zoom'), root);
      await click(root + ' .gallery-zoom');
      await expectScene(1);
      await press('Escape', 27);
    });
  }

  await t.test('RAYSER の拡大だけ失敗しても、すぐ開き直すと元画像を再取得できる', async t => {
    t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    const pageUrl = url + '?zoom-retry';
    const original = new URL('./assets/image/portfolio/rayser/screenshot1.png', url);
    const requests = await trackRequests(t, pageUrl);
    await send('Network.setBlockedURLs', { urls: [original.href] });
    t.after(() => send('Network.setBlockedURLs', { urls: [] }));
    await navigate(() => send('Page.navigate', { url: pageUrl + '#rayser' }));
    await until('メイン画像の読み込み', () => !!document.querySelector('#rayser .main-media img.loaded'));
    await click('#rayser .gallery-zoom');
    await until('拡大画面だけにエラーを表示', () => !!document.querySelector('#rayser dialog[open] [role="status"]')
      && !!document.querySelector('#rayser .main-media img.loaded'));
    assert.ok(await evaluate(() => !document.querySelector('#rayser dialog[open] .gallery-scale').checkVisibility({ visibilityProperty: true })),
      '読み込めない元画像は 2 倍にできない');
    await send('Network.setBlockedURLs', { urls: [] });
    // close イベントを待たず同じ場面を開き直す順序を再現する。
    await evaluate(() => {
      document.querySelector('#rayser dialog button[aria-label="閉じる"]').click();
      document.querySelector('#rayser .gallery-zoom').click();
    });
    await until('同じ場面を再取得して拡大', src =>
      document.querySelector('#rayser dialog[open] img.loaded')?.currentSrc === src, original.href);
    assert.ok(requests.includes(original.pathname));
    await press('Escape', 27);
  });

  await t.test('RAYSER で軽量版と元画像が読めない場面から別の場面を選び直せる', async t => {
    t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    const directory = new URL('./assets/image/portfolio/rayser/', url).href;
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    t.after(() => send('Network.setCacheDisabled', { cacheDisabled: false }));
    await send('Network.setBlockedURLs', { urls: [directory + 'preview-1-*.webp', directory + 'screenshot1.png'] });
    t.after(() => send('Network.setBlockedURLs', { urls: [] }));
    await navigate(() => send('Page.navigate', { url: url + '?rayser-error#rayser' }));
    await until('読込エラーと切り替えボタン', () =>
      document.querySelector('#rayser .main-media [role="status"]')?.checkVisibility()
      && document.querySelectorAll('#rayser .thumbnail-wrapper img.loaded').length === 4);
    assert.ok(await evaluate(() => !document.querySelector('#rayser .gallery-zoom')?.checkVisibility()));
    await click('#rayser .thumbnails > :nth-child(2 of .thumbnail-wrapper:has(img)) button');
    await until('次の場面の軽量版と拡大操作の復帰', src =>
      document.querySelector('#rayser .main-media img.loaded')?.currentSrc === src
      && document.querySelector('#rayser .gallery-zoom')?.checkVisibility(), directory + 'preview-2-864.webp');
  });

  for (const [width, height] of [[1360, 900], [390, 844], [320, 568]]) {
    await t.test(width + 'px で TypeGunner を直接開くとスクロールせずにプレイ先を選べる', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 });
      await navigate(() => send('Page.navigate', { url: new URL(typegunner.detailUrl, url).href }));
      const playUrl = typegunner.demoLinks[0].url;
      assert.ok(await evaluate(playUrl => {
        const link = Array.from(document.links).find(item => item.href === playUrl);
        if (!link?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
        const rect = link.getBoundingClientRect();
        return scrollY === 0 && rect.top >= 0 && rect.bottom <= innerHeight && rect.height >= 44
          && link.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
      }, playUrl), 'プレイボタンが最初の画面内に収まり、押せること');
      assert.ok(await evaluate(() => document.documentElement.scrollWidth <= innerWidth), '作品紹介の横はみ出し');
      const street = new URL('./assets/image/portfolio/typegunner/street-768.webp', url);
      assert.ok(await evaluate(expected => {
        const image = document.querySelector('.game-intro img');
        return image?.currentSrc === expected && image.naturalWidth > 0 && image.alt.trim()
          && image.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      }, street.href), '冒頭に市街戦の画像が表示されること');
      const modes = await evaluate(() => Array.from(document.querySelectorAll('article dt'))
        .filter(mode => mode.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
        .map(mode => mode.innerText));
      assert.equal(modes.length, 4);
      for (const name of ['ストーリー', '早撃ち', 'タイピング練習', 'スコアアタック']) {
        assert.ok(modes.some(mode => mode.includes(name)), name + 'の表示');
      }
      const rankedModes = await evaluate(() => Array.from(document.querySelectorAll('.game-modes > div'))
        .filter(mode => mode.querySelector('.game-ranking')?.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
        .map(mode => mode.querySelector('dt').innerText));
      assert.equal(rankedModes.length, 2);
      assert.match(rankedModes[0], /早撃ち/);
      assert.match(rankedModes[1], /スコアアタック/);
    });
  }

  for (const [density, street, practice] of [
    [2, 'street-768.webp', 'practice.webp'],
    [3, 'street-1281.webp', 'practice.webp'],
    [2, 'screenshot3.png', 'screenshot1.png'],
  ]) {
    await t.test('初回表示で 390px・画素密度 ' + density + ' 倍に合う ' + street + ' と練習画面だけを読み込む', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      // 一覧で読み込んだ PNG や別の画素密度で選んだ画像の再利用と、初回の取得を分ける。
      await send('Network.setCacheDisabled', { cacheDisabled: true });
      t.after(() => send('Network.setCacheDisabled', { cacheDisabled: false }));
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: density, mobile: true });
      if (street.endsWith('.png')) {
        await send('Emulation.setDisabledImageTypes', { imageTypes: ['webp'] });
        t.after(() => send('Emulation.setDisabledImageTypes', { imageTypes: [] }));
      }
      await navigate(() => send('Page.navigate', { url: new URL(typegunner.detailUrl, url).href }));
      await evaluate(() => document.querySelector('.game-making').scrollIntoView({ behavior: 'instant' }));
      await until('市街戦と練習画面の読み込み', () => ['.game-intro img', '.game-making img'].every(selector => {
        const image = document.querySelector(selector);
        return image?.complete && image.naturalWidth > 0;
      }));
      const directory = new URL('./assets/image/portfolio/typegunner/', url).href;
      assert.deepEqual(await evaluate(() => Array.from(document.querySelectorAll('article picture img'), img => img.currentSrc)),
        [directory + street, directory + practice], '表示に使う画像');
      const downloaded = await evaluate(directory => performance.getEntriesByType('resource')
        .filter(entry => entry.name.startsWith(directory)).map(entry => entry.name.slice(directory.length)), directory);
      assert.deepEqual(downloaded.sort(), [street, practice].sort(), '選択されなかった画像を余分に取得しないこと');
    });
  }

  await t.test('スマホで最新の更新を開き、4件目から過去の更新を読める', async t => {
    t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await navigate(() => send('Page.navigate', { url }));
    const visibleTitles = () => evaluate(() => Array.from(document.querySelectorAll('.whats-new-entry summary'))
      .filter(item => item.checkVisibility()).map(item => item.querySelector('span').textContent));
    await until('更新履歴の表示', () => Boolean(document.querySelector('.whats-new-entry')));
    assert.deepEqual(await visibleTitles(), news.slice(0, 3).map(item => item.title));
    await click('.whats-new-entry summary');
    assert.deepEqual(await evaluate(() => {
      const entry = document.querySelector('.whats-new-entry[open]');
      return [entry.querySelector('time').dateTime, entry.querySelector('p').innerText];
    }), [news[0].date, news[0].content]);
    await click('.whats-new-archive > summary');
    assert.deepEqual(await visibleTitles(), news.map(item => item.title));
  });

  await t.test('320px で場面説明の長さが変わってもサムネイルが上下に動かない', async t => {
    t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 720, deviceScaleFactor: 1, mobile: true });
    await navigate(() => send('Page.navigate', { url: url + '?narrow#game-2' }));
    for (const { title, root, items } of galleries) {
      await until(title + ' の画像選択', root => !!document.querySelector(root + ' .thumbnails'), root);
      // ページのスクロール量を除き、ギャラリー内での縦位置を比較する。
      const offset = () => evaluate(root => {
        const gallery = document.querySelector(root);
        return gallery.querySelector('.thumbnails').getBoundingClientRect().top - gallery.getBoundingClientRect().top;
      }, root);
      const initial = await offset();
      for (let i = 1; i <= items.length; i++) {
        const button = root + ' .thumbnail-wrapper:nth-child(' + i + ') button';
        await click(button);
        await until(title + ' 項目 ' + i + ' の選択', selector => document.querySelector(selector).ariaPressed === 'true', button);
        assert.ok(Math.abs(await offset() - initial) <= 1, title + ' 項目 ' + i + ' でサムネイルが動きました');
      }
    }
    assert.ok(await evaluate(() => document.documentElement.scrollWidth <= innerWidth), '320px で横にはみ出しています');
  });

  await t.test('1920px でヘッダーの両端が本文の幅にそろう', async t => {
    t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
    await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 900, deviceScaleFactor: 1, mobile: false });
    await navigate(() => send('Page.navigate', { url: url + '?wide-header' }));
    await until('ロゴと本文の表示', () => document.querySelector('.navbar-brand img')?.naturalWidth > 0
      && !!document.querySelector('.whats-new-section .title'));
    assert.ok(await evaluate(() => {
      const area = selector => document.querySelector(selector).getBoundingClientRect();
      const content = area('.whats-new-section .title');
      return Math.abs(area('.navbar-brand img').left - content.left) <= 1
        && Math.abs(area('#navbarMenu a[href="#contact"]').right - content.right) <= 1;
    }), 'ロゴの左端とお問い合わせの右端が更新履歴の幅にそろう');
  });

  await t.test('画面上部に切り欠きがあっても作品の先頭が隠れない', async t => {
    t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47 } });
    t.after(() => send('Emulation.setSafeAreaInsetsOverride', { insets: {} }));
    await navigate(() => send('Page.navigate', { url: url + '?inset#game-2' }));
    await expectSection('#game-2', '#game-2 .card-title', '#game-2 .game-overview');
    assert.ok(await evaluate(() => {
      const header = document.querySelector('.navbar').getBoundingClientRect();
      return document.querySelector('.navbar-brand').getBoundingClientRect().top >= 47
        && document.querySelector('#game-2').getBoundingClientRect().top >= header.bottom;
    }), 'ロゴは切り欠きの下、作品はヘッダーの下に表示する');
  });

  for (const width of [320, 390, 1360]) {
    await t.test(width + 'px で文字を 2 倍にしてもメニューの 5 項目を操作できる', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: width < 768 });
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await navigate(() => send('Page.navigate', { url: url + '?menu-zoom=' + width }));
      await until('作品の表示', () => !!document.querySelector('#game-2 .gallery-caption'));
      await evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      await click('.navbar-burger');
      const problems = await evaluate(() => {
        // スマホの innerWidth は、作品名などがはみ出すと実際の表示幅より広くなる。
        const root = document.documentElement;
        const button = document.querySelector('.navbar-burger');
        const links = [...document.querySelectorAll('#navbarMenu a')];
        const logo = document.querySelector('.navbar-brand img').getBoundingClientRect();
        const buttonRect = button.getBoundingClientRect();
        const failures = [];
        if (root.scrollWidth > root.clientWidth) {
          // 原因を区別できるよう、はみ出した末端の要素と寸法だけを記録する。
          const overflow = [...document.querySelectorAll('body *')].filter(el =>
            el.clientWidth && el.scrollWidth > el.clientWidth && el.getBoundingClientRect().left + el.scrollWidth > root.clientWidth);
          const sources = overflow.filter(el => !overflow.some(child => child !== el && el.contains(child)));
          failures.push(['ページの横幅', root.scrollWidth, root.clientWidth,
            sources.slice(0, 5).map(el => [el.tagName, el.classList[0], el.scrollWidth])]);
        }
        if (logo.right > buttonRect.left) failures.push(['ロゴの重なり', logo.right, buttonRect.left]);
        if (button.ariaExpanded !== 'true' || links.length !== 5) failures.push(['展開状態', button.ariaExpanded, links.length]);
        for (const [index, item] of [button, ...links].entries()) {
          const box = item.getBoundingClientRect();
          if (box.left < 0 || box.right > root.clientWidth || box.width < 44 || box.height < 44
            || item.scrollWidth > item.clientWidth + 1
            || !item.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))) {
            failures.push(['操作領域', index, box.left, box.right, box.height, item.scrollWidth, item.clientWidth]);
          }
        }
        return failures;
      });
      assert.deepEqual(problems, [], 'メニューとページの表示範囲');
      await click('.navbar-burger');
      assert.ok(await evaluate(() => !document.querySelector('#navbarMenu').checkVisibility()), '閉じるボタンで本文に戻る');
    });
  }

  for (const motion of ['no-preference', 'reduce']) {
    await t.test('390px のメニューからお問い合わせに移動し、戻る・進む・再読み込みで位置を保つ（' + motion + '）', async t => {
      t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: motion }] });
      await navigate(() => send('Page.navigate', { url: url + '?menu=' + motion }));
      assert.deepEqual(await evaluate(() => [innerWidth, matchMedia('(prefers-reduced-motion: reduce)').matches]),
        [390, motion === 'reduce'], '画面幅と動きを減らす設定');
      await until('制作実績の準備', () => !!document.querySelector('#game-2'));

      const expectPortfolio = () => expectSection('#portfolio', '.work-section-heading h2', '.work-section-heading p:last-child');
      const expectContact = () => expectSection('#contact', '#contact h2', '#contact .contact-guide');
      for (const [id, check] of [['portfolio', expectPortfolio], ['contact', expectContact]]) {
        await click('.navbar-burger');
        await click('#navbarMenu a[href="#' + id + '"]');
        await until('メニューが閉じて ' + id + ' にフォーカスが移ること', id => document.activeElement.id === id
          && document.querySelector('.navbar-burger').ariaExpanded === 'false'
          && !document.querySelector('#navbarMenu').checkVisibility(), id);
        await check();
      }

      // 同じページ内の履歴移動では load が発生せず、URL の変更後もスクロールが続く。
      await evaluate(() => history.back());
      await expectPortfolio();
      await evaluate(() => history.forward());
      await expectContact();
      await navigate(() => send('Page.reload'));
      await expectContact();
    });
  }

  await t.test('高さが限られた横向き画面でもメニューの末尾まで操作できる', async t => {
    t.after(() => assert.deepEqual(pageErrors.splice(0), [], 'ページの実行エラー'));
    await send('Emulation.setDeviceMetricsOverride', { width: 568, height: 260, deviceScaleFactor: 1, mobile: true });
    await navigate(() => send('Page.navigate', { url: url + '?landscape' }));
    await click('.navbar-burger');
    const items = await evaluate(() => document.querySelectorAll('#navbarMenu a').length);
    for (let i = 0; i < items; i++) await press('Tab', 9);
    await until('お問い合わせのリンク全体が画面内に入る', () => {
      const link = document.activeElement;
      const bounds = link.getBoundingClientRect();
      return link.matches('#navbarMenu a[href="#contact"]') && bounds.bottom <= innerHeight
        && bounds.top >= document.querySelector('.navbar-brand').getBoundingClientRect().bottom;
    });
    await press('Tab', 9);
    assert.ok(await evaluate(() => document.activeElement.matches('.hero-primary-action')
      && !document.querySelector('#navbarMenu').checkVisibility()), 'メニューを閉じて本文に進む');
  });
});
