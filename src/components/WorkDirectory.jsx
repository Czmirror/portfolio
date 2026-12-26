// Portfolioから読み込み、Web作品とゲームの紹介へ移動するページ内リンクを表示します。
import React from 'react';

/** 内容を切り替えず、2つの紹介先へ移動するタブ風の案内です。 */
const WorkDirectory = () => (
    <nav className="work-directory" aria-label="制作実績のカテゴリ">
        <a href="#web-works">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="4" width="20" height="16" rx="2.5" />
                <path d="M2 9h20M6 6.5h.1M9 6.5h.1M10 13l-2 2 2 2m4-4 2 2-2 2" />
            </svg>
            Web作品
        </a>
        <a href="#game-works">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M8 6h8c3 0 4.4 1.8 5.1 5l1 5.1c.6 3.5-2.4 4.5-4.2 2.4L15.5 16h-7l-2.4 2.5c-1.8 2.1-4.8 1.1-4.2-2.4l1-5.1C3.6 7.8 5 6 8 6Z" />
                <path d="M6 11.5h4m-2-2v4m7-1h.1m2.4-2.5h.1" />
            </svg>
            ゲーム
        </a>
    </nav>
);

export default WorkDirectory;
