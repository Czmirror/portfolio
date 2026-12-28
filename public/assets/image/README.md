# Cz_mirror のロゴとファビコン

2026-12-28 にサイト運営者から提供されたロゴデザインを基に、OpenAI Codex で SVG の図形を記述した。提供された見本は会話の添付資料に残し、公開ファイルには含めていない。運営者が選んだ 01 案と丸形マークをこのサイトで使用する。第三者の素材やフォントは使用していない。

## cz-mirror.svg

ヘッダーとフッターで共用する 180 × 36px の横組み。濃紺の背景用に「C」と「z」、鏡を表す斜線を明るい配色にし、名前の下線をサイトのアクセント色に合わせた。キャッチコピーはフッターの HTML に置いている。

## favicon.svg と favicon.ico

`public/favicon.svg` は、見本の丸形マークを基に、タブの大きさでも識別できるように斜線と字形の太さを調整した。ルートの `public/favicon.ico` は同じ SVG から書き出した互換用ファイル。プロジェクトのルートで次のコマンドを使う。通常のビルドでは書き出し直す必要はない。

```sh
# rsvg-convert 2.60.0 と ImageMagick 7.1.1-47 を使用
mkdir -p .harness/reports
rsvg-convert -w 16 -h 16 public/favicon.svg -o .harness/reports/cz-16.png
rsvg-convert -w 32 -h 32 public/favicon.svg -o .harness/reports/cz-32.png
rsvg-convert -w 48 -h 48 public/favicon.svg -o .harness/reports/cz-48.png
magick .harness/reports/cz-16.png .harness/reports/cz-32.png .harness/reports/cz-48.png public/favicon.ico
```

## 利用条件

[OpenAI 利用規約](https://openai.com/policies/terms-of-use/)と[サービス契約第 4.1 項](https://openai.com/policies/services-agreement/)では、適用法の範囲で OpenAI との間の出力の権利を利用者または契約者に帰属させている。サイトと公開リポジトリへの掲載用に作成した。ロゴ画面でのクレジット表示の指定は確認されなかった。第三者向けの商用利用・改変・再配布の許諾はこの記録では定めない。
