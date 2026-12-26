// Portfolioから渡された作品情報を表示します。メディアの相対URLはデータの値をそのまま使用します。
import React from 'react';
import GameGallery from './GameGallery';
import { LazyIframe } from '../hooks/useLazyIframe.jsx';

const GameSection = ({
                         analyticsId,
                         sectionId,
                         title,
                         about,
                         platform,
                         demoLinks,
                         detailUrl,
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
                         shortSummary,
                     }) => {
    const primaryDemo = demoLinks?.[0];

    const gameDetails = (
        <div className="store-card card">
            {!compact && <h3 className="title is-3 has-text-centered card-title">{title}</h3>}
            <div className="columns">
                {/* 左カラム：メインメディアとサムネイル */}
                <div className="column is-half">
                    <GameGallery title={title} imageSrc={imageSrc} screenshots={screenshots} />
                </div>
                {/* 右カラム：ゲーム概要 */}
                <div className="column is-half">
                    <div className="game-overview">
                        <h4 className="title is-4 card-subtitle mt0">作品概要</h4>
                        <p className="about-content" dangerouslySetInnerHTML={{ __html: about }}></p>
                        {platform && (
                            <>
                                <h4 className="title is-4 card-subtitle extra-margin">対応プラットフォーム</h4>
                                <p className="about-content game-platform" dangerouslySetInnerHTML={{ __html: platform }}></p>
                            </>
                        )}
                        {demoLinks && demoLinks.length > 0 && (
                            <>
                                <h4 className="title is-4 card-subtitle extra-margin">デモ・関連リンク</h4>
                                <ul>
                                    {demoLinks.map((link, index) => (
                                        <li key={link.url}>
                                            <a href={link.url} className={index === 0 ? "store-link game-play-link" : "store-link"} target="_blank" rel="noopener noreferrer">{index === 0 ? `無料で遊ぶ：${link.text}` : link.text}</a>
                                        </li>
                                    ))}
                                    {detailUrl && (
                                        <li><a href={detailUrl} className="store-link">{title}の作品紹介ページ</a></li>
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
                <div className="columns is-marginless">
                    <div className="column">
                        <div id={`${sectionId}-music`} className="music-panel">
                            <p className="showcase-label">ゲームと音楽</p>
                            <h4 className="title is-4 card-subtitle">BGMについて</h4>
                            <p className="about-content is-size-7 mb-4">{musicNote}</p>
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
                <div className="other-game-row">
                    <div>
                        <h4>{title}</h4>
                        <p>{shortSummary}</p>
                    </div>
                    {primaryDemo && (
                        <a className="store-link" href={primaryDemo.url} target="_blank" rel="noopener noreferrer"
                           aria-label={`${title}を遊ぶ`}>遊ぶ</a>
                    )}
                </div>
                <details>
                    <summary>{title}の詳細</summary>
                    {gameDetails}
                </details>
            </article>
        );
    }

    return (
        <section id={sectionId} className="section portfolio slide-in store-section" data-analytics-work={analyticsId}>
            <div className="container">{gameDetails}</div>
        </section>
    );
};

export default GameSection;
