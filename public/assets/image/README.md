# ポートフォリオの画像

## 作品の配信用 WebP

2026-12-28 に、サイト運営者の依頼で本リポジトリの公開済み作品画像から書き出した。既存の PNG はそのまま残し、同じサイトで配信する。画像の追加取得や生成は行っていない。素材ごとの制作時のツール、最初の入手日、第三者の商用利用・改変・再配布の条件とクレジット要否は未確認。

| 既存の画像と参照コミット | 配信用の画像 | 寸法 | バイト数の変化 |
| --- | --- | --- | --- |
| RAYSER_Library_3840x1240.png（6ce9e60） | backgrounds/hero-rayser.webp | 3840 × 1240 | 1,605,909 → 248,070 |
| TypeGunner_Library_3840x1240.png（7384a16） | backgrounds/hero-typegunner.webp | 3840 × 1240 | 4,070,799 → 425,668 |
| portfolio/typegunner/screenshot3.png（7384a16） | portfolio/typegunner/street-768.webp | 1281 × 718 → 768 × 431 | 1,371,518 → 63,678 |
| 同上 | portfolio/typegunner/street-1281.webp | 1281 × 718 | 1,371,518 → 142,190 |
| portfolio/typegunner/screenshot1.png（7384a16） | portfolio/typegunner/practice.webp | 1280 × 720 | 208,041 → 100,562 |

このディレクトリで cwebp 1.2.2 を使用。既存の色管理と XMP 情報を引き継ぎ、練習画面は可逆圧縮した。通常のビルドでの変換は不要。

```sh
cwebp -metadata all -m 6 -sharp_yuv -q 88 RAYSER_Library_3840x1240.png -o backgrounds/hero-rayser.webp
cwebp -metadata all -m 6 -sharp_yuv -q 88 TypeGunner_Library_3840x1240.png -o backgrounds/hero-typegunner.webp
cwebp -metadata all -m 6 -sharp_yuv -q 90 -resize 768 0 portfolio/typegunner/screenshot3.png -o portfolio/typegunner/street-768.webp
cwebp -metadata all -m 6 -sharp_yuv -q 90 portfolio/typegunner/screenshot3.png -o portfolio/typegunner/street-1281.webp
cwebp -metadata all -z 9 portfolio/typegunner/screenshot1.png -o portfolio/typegunner/practice.webp
```

### トップページのギャラリー

2026-12-28 に同じ条件で、掲載中のスクリーンショットから幅 320px のサムネイルを作った。作品ごとの `portfolio/` 配下のフォルダで、`screenshotN.png` に対して `thumb-N.webp` を使う。拡大時には元の PNG を使う。

| フォルダと番号 | 元画像の参照コミット | 元の寸法 | サムネイルの寸法 | サムネイルの合計バイト数 |
| --- | --- | --- | --- | --- |
| rayser の 1、2、5、7 | 1、2 は 6ce9e60、5、7 は 11def58 | 1920 × 1080 | 320 × 180 | 83,994 |
| typegunner の 1、2、3、4 | 7384a16 | 1、4 は 1280 × 720、2、3 は 1281 × 718 | 320 × 180 | 49,626 |

このディレクトリで cwebp 1.2.2 を使って書き出す。XMP を引き継ぎ、縦のサイズは自動計算する。

```sh
for src in portfolio/rayser/screenshot[1257].png portfolio/typegunner/screenshot[1234].png; do
  number=${src##*screenshot}
  cwebp -quiet -metadata all -m 6 -sharp_yuv -q 86 -resize 320 0 "$src" -o "${src%/*}/thumb-${number%.png}.webp"
done
```

### RAYSER のメイン画像

2026-12-28 に上表と同じ RAYSER の PNG 4 枚から、通常表示用の WebP を 2 サイズずつ書き出した。幅 864px の 4 枚は合計 456,170 バイト、幅 1440px の 4 枚は合計 917,596 バイト。元画像は拡大時、WebP 非対応時、軽量版を取得できなかったときに使う。

`portfolio/rayser/` で cwebp 1.2.2 を使い、XMP を引き継いでいる。ビルド時の変換は不要。

```sh
for number in 1 2 5 7; do
  for width in 864 1440; do
    cwebp -quiet -metadata all -m 6 -sharp_yuv -q 90 -resize "$width" 0 "screenshot$number.png" -o "preview-$number-$width.webp"
  done
done
```

### TypeGunner のメイン画像

練習画面（1 枚目）は上記の可逆圧縮の `practice.webp`、市街戦（3 枚目）は同じく `street-768.webp` と `street-1281.webp` を作品紹介ページと共用する。2026-12-28 に残る 2 場面を同じ条件で書き出した。

| 元の PNG（7384a16） | 幅 768px の画像 | 原寸の画像 |
| --- | --- | --- |
| screenshot2.png（1281 × 718） | intro-768.webp（55,844 バイト） | intro-1281.webp（148,374 バイト） |
| screenshot4.png（1280 × 720） | boss-768.webp（81,344 バイト） | boss-1280.webp（182,222 バイト） |

`portfolio/typegunner/` で cwebp 1.2.2 を使い、XMP を引き継ぐ。

```sh
for number in 2 4; do
    if [ "$number" = 2 ]; then name=intro; width=1281; else name=boss; width=1280; fi
    cwebp -quiet -metadata all -m 6 -sharp_yuv -q 90 -resize 768 0 "screenshot$number.png" -o "$name-768.webp"
    cwebp -quiet -metadata all -m 6 -sharp_yuv -q 90 "screenshot$number.png" -o "$name-$width.webp"
done
```

## Cz_mirror のロゴとファビコン

2026-12-28 にサイト運営者から提供されたロゴデザインを基に、OpenAI Codex で SVG の図形を記述した。提供された見本は会話の添付資料に残し、公開ファイルには含めていない。運営者が選んだ 01 案と丸形マークをこのサイトで使用する。第三者の素材やフォントは使用していない。

### cz-mirror.svg

ヘッダーとフッターで共用する 180 × 36px の横組み。濃紺の背景用に「C」と「z」、鏡を表す斜線を明るい配色にし、名前の下線をサイトのアクセント色に合わせた。キャッチコピーはフッターの HTML に置いている。

### favicon.svg と favicon.ico

`public/favicon.svg` は、見本の丸形マークを基に、タブの大きさでも識別できるように斜線と字形の太さを調整した。ルートの `public/favicon.ico` は同じ SVG から書き出した互換用ファイル。プロジェクトのルートで次のコマンドを使う。通常のビルドでは書き出し直す必要はない。

```sh
# rsvg-convert 2.60.0 と ImageMagick 7.1.1-47 を使用
mkdir -p .harness/reports
rsvg-convert -w 16 -h 16 public/favicon.svg -o .harness/reports/cz-16.png
rsvg-convert -w 32 -h 32 public/favicon.svg -o .harness/reports/cz-32.png
rsvg-convert -w 48 -h 48 public/favicon.svg -o .harness/reports/cz-48.png
magick .harness/reports/cz-16.png .harness/reports/cz-32.png .harness/reports/cz-48.png public/favicon.ico
```

### 利用条件

[OpenAI 利用規約](https://openai.com/policies/terms-of-use/)と[サービス契約第 4.1 項](https://openai.com/policies/services-agreement/)では、適用法の範囲で OpenAI との間の出力の権利を利用者または契約者に帰属させている。サイトと公開リポジトリへの掲載用に作成した。ロゴ画面でのクレジット表示の指定は確認されなかった。第三者向けの商用利用・改変・再配布の許諾はこの記録では定めない。
