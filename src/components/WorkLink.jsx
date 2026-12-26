// Web作品とゲームの公開先を開くリンク。共通の文言でも作品名を読み上げられるようにします。
import React from 'react';

const WorkLink = ({ link, title }) => (
    <a href={link.url} className="work-primary-link" target="_blank" rel="noopener noreferrer">
        {title && <span className="is-sr-only">{title}を</span>}
        {link.text}
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 19 19 5M6 5h13v13" />
        </svg>
    </a>
);

export default WorkLink;
