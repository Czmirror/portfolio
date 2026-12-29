// src/index.jsから読み込まれ、相談案内と制作実績を静的データから表示します。
import React, { useEffect, useRef } from 'react';
import GameSection from './GameSection';
import WorkDirectory from './WorkDirectory';
import WorkLink from './WorkLink';
import portfolioData from '../data/portfolioData.json';
import { webWorks } from '../data/webWorks.mjs';

// ガイドと詳細欄で同じアンカーを使い、すでに公開したIDは維持します。
const games = portfolioData.map(game => ({ ...game, sectionId: game.sectionId || `game-${game.id}` }));
const featuredGameIds = [1, 2, 7];
const featuredGames = featuredGameIds.map(id => games.find(game => game.id === id));
const otherGames = games.filter(game => !featuredGameIds.includes(game.id));
// 掲載許可を確認するまで、コラボレーション欄は描画しません。
const collaboration = { visible: false, title: '犯罪者隔離世界', sectionId: 'collaboration' };

const consultationItems = [
    {
        title: 'フォーム・小規模サイト',
        description: '申込フォームや、小規模なWebサイトを用意したい。',
        illustration: (
            <>
                <rect x="5" y="10" width="48" height="38" rx="4" />
                <path d="M5 20h48M12 15h.5m5 0h.5M14 28h14m-14 7h10" />
                <path className="example-highlight" d="m34 32 23 9-10 3 7 10-5 3-7-10-5 8Z" />
            </>
        ),
    },
    {
        title: 'LINEでの連絡・受付',
        description: 'LINEで参加者を募集したり、案内を送りやすくしたい。',
        illustration: (
            <>
                <path d="M12 9h26a7 7 0 0 1 7 7v15a7 7 0 0 1-7 7H20l-10 8v-8a7 7 0 0 1-5-7V16a7 7 0 0 1 7-7Z" />
                <path d="M14 19h21m-21 8h10" />
                <path className="example-highlight" d="M35 26h18a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6v7l-9-7h-9a6 6 0 0 1-6-6V32a6 6 0 0 1 6-6Z" />
                <path d="m38 38 4 4 8-8" />
            </>
        ),
    },
    {
        title: '集計・手作業の整理',
        description: '紙やExcelで行っている集計を簡単にしたい。',
        illustration: (
            <>
                <rect x="6" y="8" width="39" height="44" rx="4" />
                <path d="M6 18h39M16 18v34M6 28h30M6 38h15" />
                <path className="example-highlight" d="M27 55V39h7v16zm12 0V30h7v25zm12 0V21h7v34z" />
            </>
        ),
    },
];

const supportFlow = [
    { title: '相談する', description: '困っていることや実現したいことをお聞かせください。' },
    { title: '方法・費用を確認', description: '進め方、対応範囲と概算費用をご案内します。' },
    { title: '制作・引き渡し', description: '合意した範囲で制作・設定し、動作を確認してお渡しします。' },
];

const priceGuides = [
    {
        item: '調査・提案',
        price: '5,000円〜',
        scope: 'サービス選定、簡単な構成案、作業範囲の整理',
    },
    {
        item: '小規模な設定・修正',
        price: '10,000円〜',
        featured: true,
        scope: 'フォーム設定、軽微なページ修正、既存サービスの設定',
    },
    {
        item: '試作品の制作',
        price: '50,000円〜',
        featured: true,
        scope: '動作確認を目的とした小規模なWeb試作',
    },
    {
        item: 'Webシステム開発',
        price: '個別見積もり',
        scope: '要件、認証、管理画面、外部連携などを確認',
    },
    {
        item: '継続的な保守・改善',
        price: '個別見積もり',
        scope: '月ごとの作業上限と対応範囲を決定',
    },
];

const Portfolio = () => {
    const portfolioRef = useRef(null);

    useEffect(() => {
        const isReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!portfolioRef.current || isReducedMotion || !('IntersectionObserver' in window)) {
            return undefined;
        }

        const observer = new IntersectionObserver(
            (entries, observerInstance) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('visible');
                        observerInstance.unobserve(entry.target);
                    }
                });
            },
            { threshold: 0.1 }
        );

        const slideElements = portfolioRef.current.querySelectorAll('.slide-in');
        slideElements.forEach(el => observer.observe(el));

        return () => {
            slideElements.forEach(el => observer.unobserve(el));
        };
    }, []);

    return (
        <div ref={portfolioRef}>
            <section id="consultation" className="section slide-in store-section">
                <div className="container consultation-layout">
                    <p className="section-label" aria-hidden="true">Services</p>
                    <h2 className="title consultation-title">Webのご相談</h2>
                    <p>Webまわりの小さな困りごとから、制作・改善までご相談いただけます。</p>
                    <div className="consultation-columns">
                        <div>
                            <h3>相談例</h3>
                            <dl className="consultation-examples">
                                {consultationItems.map(({ title, description, illustration }) => (
                                    <div key={title}>
                                        <dt>
                                            <svg className="example-art" aria-hidden="true" viewBox="0 0 64 64"
                                                 fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                                {illustration}
                                            </svg>
                                            {title}
                                        </dt>
                                        <dd>{description}</dd>
                                    </div>
                                ))}
                            </dl>
                        </div>
                        <div id="support-flow">
                            <h3>ご相談の流れ</h3>
                            <ol className="consultation-steps">
                                {supportFlow.map(({ title, description }, index) => (
                                    <li key={title}>
                                        <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                                        <div>
                                            <h4>{title}</h4>
                                            <p>{description}</p>
                                        </div>
                                    </li>
                                ))}
                            </ol>
                        </div>
                    </div>
                    <div className="consultation-footer">
                        <div>
                            <p>既存サービスの活用も含めて提案します。</p>
                            <p className="consultation-scope">継続保守・追加修正・緊急対応は別途ご相談となります。</p>
                        </div>
                    </div>
                </div>
            </section>

            <section id="price-guide" className="section slide-in store-section">
                <div className="container pricing-layout">
                    <div className="pricing-columns">
                        <header className="pricing-intro">
                            <p className="section-label" aria-hidden="true">Pricing</p>
                            <h2 className="title">料金の目安</h2>
                            <p className="pricing-free">初回相談は無料</p>
                            <p className="pricing-duration">
                                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
                                     stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
                                    <circle cx="12" cy="12" r="9" />
                                    <path d="M12 6v6l4 2" />
                                </svg>
                                30分程度
                            </p>
                        </header>
                        <div>
                            <h3 className="pricing-examples-title">費用の例</h3>
                            <dl className="pricing-examples">
                                {priceGuides.filter((guide) => guide.featured).map(({ item, price }) => (
                                    <div key={item}>
                                        <dt>{item}</dt>
                                        <dd>{price}</dd>
                                    </div>
                                ))}
                            </dl>
                            <p>ご依頼の内容に応じてお見積もりします。</p>
                            <details className="pricing-details">
                                <summary>料金の詳細を見る</summary>
                                <dl className="pricing-full-list">
                                    {priceGuides.map(({ item, price, scope }) => (
                                        <div key={item}>
                                            <dt>{item}</dt>
                                            <dd className="pricing-amount">{price}</dd>
                                            <dd className="pricing-scope">{scope}</dd>
                                        </div>
                                    ))}
                                </dl>
                                <p className="pricing-conditions">
                                    サーバー、ドメイン、外部サービスなどの利用料は含みません。仕様追加や納品後の修正、継続的な運用対応は別途ご相談となります。即日・緊急対応は原則として行っていません。
                                </p>
                            </details>
                        </div>
                    </div>
                    <div className="consultation-footer">
                        <p>内容と費用に合意してから制作に進みます。</p>
                        <a className="consultation-contact" href="#contact">
                            お問い合わせ
                            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
                                 stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 3v17m-7-7 7 7 7-7" />
                            </svg>
                        </a>
                    </div>
                </div>
            </section>

            <section id="portfolio" className="section slide-in store-section">
                <div className="container">
                    <header className="work-section-heading">
                        <p className="section-label" aria-hidden="true">Works</p>
                        <h2 className="title store-title">制作実績</h2>
                        <p>個人制作として公開しているWebツールやブラウザで遊べるゲームです。</p>
                    </header>
                    <WorkDirectory />
                    <div id="web-works" className="web-work-list" aria-label="Web制作物・ツール">
                        {webWorks.map((work, index) => (
                            <article id={`work-${work.analyticsId}`} className="web-work-card" key={work.title} data-analytics-work={work.analyticsId}>
                                <div className="web-work-layout">
                                    <figure className="web-work-media">
                                        <img src={work.imageSrc} alt={work.imageAlt} loading="lazy" width="1280" height="720" />
                                    </figure>
                                    <div className="web-work-overview">
                                        <p className="web-work-category">
                                            <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                                            Web作品
                                        </p>
                                        <h3 className="web-work-title">{work.title}</h3>
                                        <p className="web-work-summary">{work.summary}</p>
                                        <p className="web-work-caption">{work.caption}</p>
                                        <WorkLink link={work.links[0]} />
                                        <details className="web-work-details">
                                            <summary>制作の詳細</summary>
                                            <dl className="case-format">
                                                <div><dt>概要</dt><dd>{work.overview}</dd></div>
                                                <div><dt>主な機能</dt><dd>{work.features}</dd></div>
                                                <div><dt>工夫したこと</dt><dd>{work.notes}</dd></div>
                                                <div>
                                                    <dt>使用技術</dt>
                                                    <dd>
                                                        <div className="tags">
                                                            {work.technologies.map((technology) => (
                                                                <span className="tag is-info" key={technology}>#{technology}</span>
                                                            ))}
                                                        </div>
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt>関連リンク</dt>
                                                    <dd>
                                                        <ul>
                                                            {work.links.map((link) => (
                                                                <li key={link.url}>
                                                                    <a href={link.url} className="store-link" target="_blank" rel="noopener noreferrer">{link.text}</a>
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    </dd>
                                                </div>
                                            </dl>
                                        </details>
                                    </div>
                                </div>
                            </article>
                        ))}
                    </div>
                    <h3 id="game-works" className="title store-title game-works-title">ゲーム制作実績</h3>
                </div>
            </section>

            {featuredGames.map((game, index) => (
                <GameSection key={game.id} {...game} analyticsId={`game-${game.id}`} number={index + 1} />
            ))}

            <section className="section other-games" aria-labelledby="other-games-title">
                <div className="container">
                    <h3 id="other-games-title" className="title">その他のゲーム作品</h3>
                    {otherGames.map(game => (
                        <GameSection key={game.id} {...game} analyticsId={`game-${game.id}`} compact />
                    ))}
                </div>
            </section>

            {collaboration.visible && <section id={collaboration.sectionId} className="section slide-in store-section">
                <div className="container">
                    <h2 className="title store-title">コラボレーション</h2>
                    <article className="store-card collaboration-card">
                        <p className="showcase-label">共同制作への参加</p>
                        <h3 className="title is-4 card-title">{collaboration.title}</h3>
                        <p className="about-content is-size-7">
                            ミニゲームを含むアドベンチャーゲームに、実装担当として参加しました。
                        </p>
                        <dl className="case-format">
                            <div>
                                <dt>担当したこと</dt>
                                <dd>第一話のミニゲーム「ロボットシューティング」の実装</dd>
                            </div>
                            <div>
                                <dt>作品について</dt>
                                <dd>
                                    <a href="https://azami0828gamecreat.wixsite.com/hankaku-hp" className="store-link" target="_blank" rel="noopener noreferrer">
                                        作品公式サイトへ
                                    </a>
                                </dd>
                            </div>
                        </dl>
                    </article>
                </div>
            </section>}
        </div>
    );
};

export default Portfolio;
