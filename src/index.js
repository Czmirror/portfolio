// トップページの更新履歴と制作実績を、それぞれの表示領域に描画します。
import React from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import Whatsnew from './components/Whatsnew';
import Portfolio from './components/Portfolio';

function renderSection(id, Component) {
    const container = document.getElementById(id);
    if (container) {
        createRoot(container).render(
            React.createElement(React.StrictMode, null, React.createElement(Component))
        );
    }
}

function renderSections() {
    renderSection('whats_new', Whatsnew);
    renderSection('portfolio_area', Portfolio);
}

// 作品への直リンクでは、ブラウザが移動先を探す前に、上にある更新履歴も含めて配置を確定します。
if (window.location.hash) {
    flushSync(renderSections);
} else {
    renderSections();
}
