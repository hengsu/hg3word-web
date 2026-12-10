# HG3ワード Web版（ブラウザ移植の改造バージョン）

これは、原稿執筆環境 **HG3ワード**（本家：[hortense667/HG3Word](https://github.com/hortense667/HG3Word)、© Satoshi Endo / HG3BJ Lab.）を、Chrome 拡張機能ではなく通常の Web ページとしてブラウザで使えるように移植した、**改造バージョン**です。主に iPad の Safari での利用を想定しています。

## 利用条件

- 利用条件・ライセンスは、すべて**本家に従います**。本フォルダーに同梱の `LICENSE`（本家の利用許諾）に基づき、改変と無償の再配布が可能です。本体・改造版の有料配布には、著作権者の事前許可が必要です
- もとにした本家のバージョンは **v0.41.0** です

## 使ってみる

- 本体（エディター）： https://hengsu.github.io/hg3word-web/
- スマホ版 mini： https://hengsu.github.io/hg3word-web/mini/
- どちらも iPad / iPhone の Safari で開き、「ホーム画面に追加」すると便利です

## 本家との差異

詳しい差異は **[README-WEB.md](README-WEB.md)** に書いてあります。要点だけ挙げると：

- Chrome 拡張専用 API の受け皿（`writer/web-shim.js`）を追加し、保存先をブラウザー内（IndexedDB / localStorage）に置き換えています
- Web版の仕様として、本家の `evolve.js`（自己進化機能）は読み込みません
- フォルダーへの直接保存、note／CMS への直接投稿は、Web版では使えません。AI は Gemini API への直接接続で校正・書き直し・質問が使えます（要 APIキー、README-WEB.md 参照）
- スマホ版 mini は本家のものをそのまま収録しています

## 注意

- 下書きは、その端末・そのブラウザーの中にだけ保存されます。端末間の同期はありません。大切な原稿は「書き出し」でファイルに残してください
