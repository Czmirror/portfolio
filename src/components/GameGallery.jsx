// GameSectionの作品ごとにメディアを選択します。動画の読み込みは選択後に限定します。
import React, { useLayoutEffect, useRef, useState } from 'react';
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

// 拡大時は画像の中央から開始します。指とキーには標準のスクロールを使い、マウスだけドラッグを補います。
function GalleryWindow({ magnified, src, description }) {
  const viewport = useRef(null);
  const drag = useRef(null);

  useLayoutEffect(() => {
    if (!magnified) return;
    const area = viewport.current;
    area.scrollLeft = (area.scrollWidth - area.clientWidth) / 2;
    area.scrollTop = (area.scrollHeight - area.clientHeight) / 2;
  }, [magnified]);

  function startDrag(event) {
    if (!magnified || event.pointerType !== 'mouse' || event.button !== 0) return;
    const area = event.currentTarget;
    drag.current = { x: area.scrollLeft + event.clientX, y: area.scrollTop + event.clientY };
    area.setPointerCapture(event.pointerId);
  }

  function pan(event) {
    const area = event.currentTarget;
    if (event.pointerType !== 'mouse' || !area.hasPointerCapture(event.pointerId)) return;
    area.scrollLeft = drag.current.x - event.clientX;
    area.scrollTop = drag.current.y - event.clientY;
  }

  return (
    <div className={magnified ? 'gallery-window is-magnified' : 'gallery-window'} ref={viewport}
      onPointerDown={startDrag} onPointerMove={pan} tabIndex={magnified ? 0 : undefined}
      role={magnified ? 'region' : undefined} aria-label={magnified ? '拡大画像内を矢印キーでスクロール' : undefined}>
      <LazyImage src={src} alt={description} draggable={false} />
    </div>
  );
}

// 掲載データの相対パスをそのまま使い、複数の静止画がある場合だけ拡大操作を提供します。
export default function GameGallery({ title, imageSrc, screenshots }) {
  const [selectedSrc, select] = useState(null);
  const [zoomKey, setZoomKey] = useState(0);
  const [magnified, setMagnified] = useState(false);
  const dialog = useRef(null);
  const closeButton = useRef(null);
  const captionArea = useRef(null);
  const { items, images, current, number, count, previous, next } = getGallery(screenshots, imageSrc, selectedSrc);
  const canZoom = next && typeof HTMLDialogElement !== 'undefined'
    && typeof HTMLDialogElement.prototype.showModal === 'function';
  const description = current.alt || `${title}のゲーム画面`;
  const scaleLabel = magnified ? '画像全体を表示' : '画像を2倍に拡大';
  const caption = current.type === 'video' ? 'ゲームプレイ動画' : (
    <>
      <span className="gallery-count"><b>{number}</b> / {count}</span>{' '}
      <span>{description}</span>
    </>
  );

  function openImage(event) {
    // ポインターで押してもボタンにフォーカスしないブラウザで、閉じた後の戻り先を確保します。
    event.currentTarget.focus({ preventScroll: true });
    setMagnified(false);
    dialog.current.showModal();
    closeButton.current.focus({ preventScroll: true });
    captionArea.current.scrollTop = 0;
    // 直前の close 通知より先に同じ画像を開き直しても、前の読込エラーを引き継ぎません。
    setZoomKey(key => key + 1);
  }

  function moveTo(item) {
    setMagnified(false);
    captionArea.current.scrollTop = 0;
    select(item.src);
  }

  function navigate(event) {
    // 画像内にフォーカスがある間だけ、左右キーも拡大部分のスクロールに使います。
    if (magnified && event.target.closest('.gallery-window')) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const backward = event.key === 'ArrowLeft';
    // 次の読み込み中は虫眼鏡が隠れるため、押した方向のボタンでキー操作を続けられるようにします。
    if (event.target.matches('.gallery-scale')) {
      const button = backward ? 'button:first-child' : 'button:last-child';
      event.currentTarget.querySelector('.gallery-controls ' + button).focus({ preventScroll: true });
    }
    moveTo(backward ? previous : next);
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
            <button type="button" className="gallery-scale" onClick={() => setMagnified(!magnified)}
              aria-label={scaleLabel} title={scaleLabel}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="10" cy="10" r="7" />
                <path d="m15 15 6 6M7 10h6" />
                {!magnified && <path d="M10 7v6" />}
              </svg>
            </button>
            <button type="button" ref={closeButton} onClick={() => dialog.current.close()} aria-label="閉じる">
              <svg width="20" height="20" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M4 4l12 12M16 4L4 16" />
              </svg>
            </button>
          </div>
          <div className="gallery-stage">
            {/* 閉じている間は元画像を取得せず、倍率を変えるときは同じ画像を使います。 */}
            {zoomKey > 0 && <GalleryWindow key={`${zoomKey}:${current.src}`} magnified={magnified}
              src={current.src} description={description} />}
          </div>
          <div className="gallery-controls">
            <button type="button" onClick={() => moveTo(previous)} aria-label="前の画像">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M13 3l-7 7 7 7" />
              </svg>
            </button>
            <p ref={captionArea} aria-live="polite" aria-atomic="true" tabIndex={0}>{caption}</p>
            <button type="button" onClick={() => moveTo(next)} aria-label="次の画像">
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
