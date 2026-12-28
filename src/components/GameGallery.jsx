// GameSectionの作品ごとにメディアを選択します。動画の読み込みは選択後に限定します。
import React, { useRef, useState } from 'react';
import { LazyImage, LazyVideo } from '../hooks/useLazyLoad.jsx';
import { getGallery } from '../gameGallery.mjs';

// styles.css の左右の余白と、幅 960px・1200px で変わる代表作の画像列に合わせます。
const previewSizes = '(min-width: 1200px) min(47.52vw, 42.12rem), (min-width: 960px) 44vw, min(88vw, 100vw - 3rem)';

// 一覧の読み込みに失敗しても、元画像を選ぶボタンと読み上げ名は残します。
function GalleryThumbnail({ item, title, number, selected, select }) {
  return (
    <div className="thumbnail-wrapper">
      {item.type === 'image' && (
        <LazyImage src={item.thumbnailSrc ?? item.src} alt=""
          errorFallback={<span className="thumbnail-number" aria-hidden="true">{number}</span>} />
      )}
      <button type="button" aria-pressed={selected}
        aria-label={item.type === 'video' ? `${title}の動画を表示` : item.alt || `${title}の画像 ${number}`}
        onClick={() => select(item.src)}>
        {item.type === 'video' && (
          <>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <path d="M10 7.5v9l7-4.5z" />
            </svg>
            動画
          </>
        )}
      </button>
    </div>
  );
}

// 掲載データの相対パスをそのまま使い、複数の静止画がある場合だけ拡大操作を提供します。
export default function GameGallery({ title, imageSrc, screenshots }) {
  const [selectedSrc, select] = useState(null);
  const [zoomKey, setZoomKey] = useState(0);
  const dialog = useRef(null);
  const { items, images, current, number, count, previous, next } = getGallery(screenshots, imageSrc, selectedSrc);
  const canZoom = next && typeof HTMLDialogElement !== 'undefined'
    && typeof HTMLDialogElement.prototype.showModal === 'function';
  const description = current.alt || `${title}のゲーム画面`;
  const caption = current.type === 'video' ? 'ゲームプレイ動画' : (
    <>
      <span className="gallery-count"><b>{number}</b> / {count}</span>{' '}
      <span>{description}</span>
    </>
  );

  function openImage(event) {
    // ポインターで押してもボタンにフォーカスしないブラウザで、閉じた後の戻り先を確保します。
    event.currentTarget.focus({ preventScroll: true });
    dialog.current.showModal();
    // 直前の close 通知より先に同じ画像を開き直しても、前の読込エラーを引き継ぎません。
    setZoomKey(key => key + 1);
  }

  function navigate(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    select(event.key === 'ArrowLeft' ? previous.src : next.src);
  }

  // 拡大中に移動した先の画像が壊れている場合は、拡大ボタンの代わりに選択中のサムネイルに戻します。
  function restoreSelection(event) {
    if (event.currentTarget.open) return;
    setZoomKey(0);
    const gallery = event.currentTarget.closest('.game-gallery');
    if (gallery.querySelector('.main-media [role="status"]')) {
      gallery.querySelector('button[aria-pressed="true"]')?.focus();
    }
  }

  return (
    <div className="game-gallery">
      <div className={items.length > 1 ? 'main-media-container gallery-preview' : 'main-media-container'}>
        {current.type === 'video' ? (
          <LazyVideo key={current.src} src={current.src} controls playsInline disablePictureInPicture
            preload="metadata" aria-label={`${title}の動画`} className="main-media" />
        ) : (
          <LazyImage key={current.src} src={current.src} alt={description} className="main-media"
            webpSrcSet={current.previewSrcSet} sizes={previewSizes} />
        )}
        {items.length > 1 && (
          <div className="gallery-info">
            <p className="gallery-caption">{caption}</p>
            {canZoom && (
              <button type="button" className="gallery-zoom" aria-haspopup="dialog"
                aria-label={`${title}の画像を拡大`} onClick={openImage}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M14 4h6v6m0-6-7 7M10 20H4v-6m0 6 7-7" />
                </svg>
                拡大
              </button>
            )}
          </div>
        )}
      </div>
      {items.length > 1 && (
        <div className="thumbnails" role="group" aria-label={`${title}の画像と動画`}>
          {items.map(item => (
            <GalleryThumbnail key={item.src} item={item} title={title} number={images.indexOf(item) + 1}
              selected={item === current} select={select} />
          ))}
        </div>
      )}
      {canZoom && (
        <dialog className="gallery-dialog" ref={dialog} aria-label={`${title}の拡大画像`} onKeyDown={navigate} onClose={restoreSelection}>
          <div className="gallery-toolbar">
            <strong>{title}</strong>
            <button type="button" onClick={() => dialog.current.close()} aria-label="閉じる">
              <svg width="20" height="20" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M4 4l12 12M16 4L4 16" />
              </svg>
            </button>
          </div>
          {/* IntersectionObserver がない場合も、閉じている間に原寸画像を取得しません。 */}
          {zoomKey > 0 && <LazyImage key={`${zoomKey}:${current.src}`} src={current.src} alt={description} />}
          <div className="gallery-controls">
            <button type="button" onClick={() => select(previous.src)} aria-label="前の画像">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M13 3l-7 7 7 7" />
              </svg>
            </button>
            <p aria-live="polite" aria-atomic="true">{caption}</p>
            <button type="button" onClick={() => select(next.src)} aria-label="次の画像">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M7 3l7 7-7 7" />
              </svg>
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}
