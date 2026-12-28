// 作品の掲載順から、GameGalleryが表示するメディアと拡大時の移動先を決めます。
// 選択は作品内の相対パスで照合し、一覧にない値は読み込みに使いません。
export function getGallery(screenshots, imageSrc, selectedSrc) {
  const items = screenshots?.length ? screenshots : [{ type: 'image', src: imageSrc }];
  const images = items.filter(item => item.type === 'image');
  const current = items.find(item => item.src === selectedSrc) ?? images[0] ?? items[0];
  const index = images.indexOf(current);
  const canBrowse = index >= 0 && images.length > 1;

  return {
    items,
    images,
    current,
    number: index + 1,
    count: images.length,
    previous: canBrowse ? images[(index + images.length - 1) % images.length] : null,
    next: canBrowse ? images[(index + 1) % images.length] : null,
  };
}
