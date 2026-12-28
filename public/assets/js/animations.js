// index.htmlの読み込み後、ページ内リンク、表示アニメーション、モバイルナビゲーションを初期化します。
document.addEventListener('DOMContentLoaded', function () {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.documentElement.classList.add('js');
    if (!prefersReducedMotion) {
        document.documentElement.classList.add('motion-ok');
    }

    const slideInElements = document.querySelectorAll('.slide-in');
    const navbarBurgers = document.querySelectorAll('.navbar-burger');

    function checkSlideIn() {
        if (prefersReducedMotion) {
            slideInElements.forEach(element => element.classList.add('visible'));
            return;
        }

        slideInElements.forEach(element => {
            // offsetTopは親要素基準なので使わず、入れ子も同じ画面座標で判定します。
            // 復元位置より上の要素も表示し、リロード後に透明なまま残さないようにします。
            if (element.getBoundingClientRect().top < window.innerHeight) {
                element.classList.add('visible');
            }
        });
    }

    window.addEventListener('scroll', checkSlideIn, { passive: true });
    window.addEventListener('resize', checkSlideIn);
    window.addEventListener('load', checkSlideIn);
    window.addEventListener('pageshow', checkSlideIn);
    checkSlideIn(); // 初期表示時にもチェックを行う

    let navigationFrame = null;

    function stopNavigationScroll() {
        if (navigationFrame !== null) {
            window.cancelAnimationFrame(navigationFrame);
            navigationFrame = null;
        }
    }

    function scrollToSection(target) {
        const start = window.scrollY;
        const margin = parseFloat(window.getComputedStyle(target).scrollMarginTop) || 0;
        const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
        const destination = Math.max(0, Math.min(maxScroll, start + target.getBoundingClientRect().top - margin));
        const distance = destination - start;
        const duration = Math.min(1000, Math.max(700, Math.abs(distance) * 0.18));
        const startTime = window.performance.now();

        function step(now) {
            const progress = Math.max(0, Math.min(1, (now - startTime) / duration));
            const eased = progress * progress * (3 - 2 * progress);
            window.scrollTo({ top: start + distance * eased, behavior: 'instant' });

            if (progress < 1) {
                navigationFrame = window.requestAnimationFrame(step);
                return;
            }

            navigationFrame = null;
            target.focus({ preventScroll: true });
        }

        navigationFrame = window.requestAnimationFrame(step);
    }

    // 読み手の操作が入ったら、進行中のナビゲーションスクロールを止めます。
    for (const eventName of ['wheel', 'touchstart', 'keydown', 'popstate']) {
        window.addEventListener(eventName, stopNavigationScroll, { passive: true });
    }

    function setMenuOpen(burger, open) {
        const panel = document.getElementById(burger.dataset.target);
        if (!panel) return;
        burger.classList.toggle('is-active', open);
        panel.classList.toggle('is-active', open);
        burger.setAttribute('aria-expanded', String(open));
    }

    navbarBurgers.forEach(burger => {
        const navbar = burger.closest('.navbar');
        const isOpen = () => burger.getAttribute('aria-expanded') === 'true';
        burger.addEventListener('click', () => {
            stopNavigationScroll();
            setMenuOpen(burger, !isOpen());
        });
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && isOpen()) {
                setMenuOpen(burger, false);
                burger.focus();
            }
        });
        // Tab で本文に進んだときに、開いたメニューで移動先を隠さない。
        document.addEventListener('focusin', event => {
            if (isOpen() && !navbar.contains(event.target)) setMenuOpen(burger, false);
        });
        window.matchMedia('(min-width: 1024px)').addEventListener('change', () => setMenuOpen(burger, false));
    });

    document.querySelectorAll('.navbar a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', event => {
            if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
                return;
            }
            const hash = anchor.getAttribute('href');
            const target = document.getElementById(hash.slice(1));
            if (!target) {
                return;
            }

            stopNavigationScroll();
            target.classList.add('visible');
            target.querySelectorAll('.slide-in').forEach(element => element.classList.add('visible'));

            navbarBurgers.forEach(burger => setMenuOpen(burger, false));

            if (!target.hasAttribute('tabindex')) {
                target.setAttribute('tabindex', '-1');
            }
            if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                target.focus({ preventScroll: true });
                return;
            }

            event.preventDefault();
            if (window.location.hash !== hash) {
                window.history.pushState(null, '', hash);
            }
            // キーボードなどでの起動は次のキーで移動が中断されないよう、表示と操作位置を一緒に移す。
            if (event.detail === 0) {
                target.scrollIntoView({ behavior: 'instant' });
                target.focus({ preventScroll: true });
                return;
            }
            scrollToSection(target);
        });
    });
});
