// Portfolioから渡された作品情報を表示します。メディアの相対URLはデータの値をそのまま使用します。
import React from 'react';
import GameGallery from './GameGallery';
import WorkLink from './WorkLink';
import { LazyIframe } from '../hooks/useLazyIframe.jsx';

const GameSection = ({
                         analyticsId,
                         sectionId,
                         title,
                         about,
                         platform,
                         demoLinks,
                         detailUrl,
                         detailLabel = '作品紹介ページ',
                         youtubeEmbed,
                         soundcloudEmbed,
                         soundcloudTitle,
                         soundcloudTrackUrl,
                         musicNote,
                         imageSrc,
                         screenshots,
                         story,
                         characters,
                         compact = false,
                         number,
                         shortSummary,
                     }) => {
    const primaryDemo = demoLinks?.[0];
    const subheading = compact ? "title is-4 card-subtitle extra-margin" : "is-sr-only";

    const gameDetails = (
        <div className={compact ? "store-card card" : "featured-game-content"}>
            <div className={compact ? "other-game-layout" : "featured-game-layout"}>
                {!compact && (
                    <header>
                        <p className="featured-games-label">
                            <span aria-hidden="true">{String(number).padStart(2, '0')}</span>
                            代表作
                        </p>
                        <h3 className="card-title">{title}</h3>
                    </header>
                )}
                {/* 左カラム：メインメディアとサムネイル */}
                <div className={compact ? "other-game-media" : "featured-game-media"}>
                    <GameGallery title={title} imageSrc={imageSrc} screenshots={screenshots} />
                </div>
                {/* 右カラム：ゲーム概要 */}
                <div>
                    <div className="game-overview">
                        <h4 className={compact ? "title is-4 card-subtitle mt0" : "is-sr-only"}>作品概要</h4>
                        <p className="about-content" dangerouslySetInnerHTML={{ __html: about }}></p>
                        {platform && (
                            <>
                                <h4 className={subheading}>対応プラットフォーム</h4>
                                <p className="about-content game-platform" dangerouslySetInnerHTML={{ __html: platform }}></p>
                            </>
                        )}
                        {demoLinks && demoLinks.length > 0 && (
                            <>
                                <h4 className={subheading}>デモ・関連リンク</h4>
                                <ul className={detailUrl ? 'game-actions' : undefined}>
                                    {demoLinks.map((link, index) => (
                                        <li key={link.url}>
                                            {index === 0 ? (
                                                <WorkLink link={link} title={title} />
                                            ) : (
                                                <a href={link.url} className="store-link" target="_blank" rel="noopener noreferrer">
                                                    {link.text}
                                                </a>
                                            )}
                                        </li>
                                    ))}
                                    {detailUrl && (
                                        <li>
                                            <a href={detailUrl} className="store-link game-detail-link">
                                                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"
                                                     fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round">
                                                    <path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14" />
                                                </svg>
                                                <span><span className="is-sr-only">{title}の</span>{detailLabel}</span>
                                            </a>
                                        </li>
                                    )}
                                </ul>
                            </>
                        )}
                        {story && (
                            <>
                                <h4 className="title is-4 card-subtitle extra-margin">ストーリー</h4>
                                <p className="about-content" dangerouslySetInnerHTML={{ __html: story }}></p>
                            </>
                        )}
                        {characters && (
                            <>
                                <h4 className="title is-4 card-subtitle extra-margin">キャラクター</h4>
                                <p className="about-content" dangerouslySetInnerHTML={{ __html: characters }}></p>
                            </>
                        )}
                    </div>
                </div>
            </div>
            {/* YouTube 動画埋め込み */}
            {youtubeEmbed && (
                <div className="columns is-marginless">
                    <div className="column">
                        <h4 className="title is-4 card-subtitle extra-margin">ゲームプレイ動画</h4>
                        <div className="video-container">
                            <LazyIframe
                                src={youtubeEmbed}
                                width="100%"
                                height="615"
                                frameBorder="0"
                                allowFullScreen
                                title={`${title} ゲームプレイ動画`}
                            />
                        </div>
                    </div>
                </div>
            )}
            {musicNote && (
                <div className={compact ? "columns is-marginless" : undefined}>
                    <div className={compact ? "column" : undefined}>
                        <div id={`${sectionId}-music`} className="music-panel">
                            {compact && <p className="showcase-label">ゲームと音楽</p>}
                            <h4 className="title is-4 card-subtitle">
                                {!compact && (
                                    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                                        <path d="M9 18V5l12-2v13M9 9l12-2" />
                                        <ellipse cx="6" cy="18" rx="3" ry="2.5" />
                                        <ellipse cx="18" cy="16" rx="3" ry="2.5" />
                                    </svg>
                                )}
                                BGMについて
                            </h4>
                            <p className={compact ? "about-content is-size-7 mb-4" : "about-content"}>{musicNote}</p>
                            {soundcloudEmbed && (
                                <>
                                    <p className="has-text-weight-semibold mb-3">{soundcloudTitle}</p>
                                    <iframe
                                        className="music-player"
                                        src={soundcloudEmbed}
                                        width="100%"
                                        height="166"
                                        frameBorder="0"
                                        loading="lazy"
                                        allow="autoplay"
                                        title={`${soundcloudTitle} — SoundCloud試聴プレイヤー`}
                                    />
                                    <p className="is-size-7 mt-3">
                                        <a href={soundcloudTrackUrl} className="store-link" target="_blank" rel="noopener noreferrer">
                                            SoundCloudで聴く
                                        </a>
                                    </p>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );

    if (compact) {
        return (
            <article id={sectionId} className="other-game" data-analytics-work={analyticsId}>
                <img className="other-game-cover" src={imageSrc} loading="lazy" width="112" height="112" alt="" />
                <div className="other-game-copy">
                    <h4>{title}</h4>
                    <p>{shortSummary}</p>
                </div>
                {primaryDemo && (
                    <a className="other-game-play" href={primaryDemo.url} target="_blank" rel="noopener noreferrer"
                       aria-label={`${title}を遊ぶ`}>
                        遊ぶ
                        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M5 19 19 5M6 5h13v13" />
                        </svg>
                    </a>
                )}
                <details>
                    <summary><span><span className="is-sr-only">{title}の</span>作品詳細</span></summary>
                    {gameDetails}
                </details>
            </article>
        );
    }

    return (
        <section id={sectionId} className="section portfolio slide-in featured-game" data-analytics-work={analyticsId}>
            <div className="container">{gameDetails}</div>
        </section>
    );
};

export default GameSection;
