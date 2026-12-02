# HG3ワード Web版（iPad向け試作）

本フォルダーは、HG3ワード（© 2026 Satoshi Endo, HG3BJ Lab.）を、Chrome拡張ではなく通常のWebページとして iPad Safari 等で使えるよう改変した**改変版の試作**です。もとにした本家のバージョンは **0.37.10**（manifest.json の version）です。原ソフトの利用許諾（同梱の `LICENSE`）に基づき、改変と無償再配布が可能です。本体や改変版の有料配布には著作権者の事前許可が必要です。

なお、この改変作業は Meta の AI アシスタント「Muse」を使用して行いました。

## 改変点（改変の明示）

オリジナルからの変更は次の2点のみで、本体の編集機能には手を入れていません。

1. `writer/web-shim.js`（新規追加）: Chrome拡張専用APIの受け皿
   - `chrome.storage.local` → localStorage、`chrome.storage.session` → メモリ
   - ポケット／共有クリップボード → IndexedDB（元の `worker.js` と同じDB名・構造）
   - 原稿の多重オープン防止ロック → localStorage（別タブ検出は15秒のハートビート方式）
   - note連携・AI接続プログラム → 「Web版では使えない」旨を画面に返す
   - `showDirectoryPicker` 等の File System Access API → Safari未対応のため、理由を伝えるエラーを返す
2. `writer/write.html`: 先頭に viewport メタ追加と `web-shim.js` の読み込み追加、タイトルに「（Web版）」を付記
3. `index.html`（新規追加）: ルートから `writer/write.html` への転送

## GitHub Pages への置き方

1. GitHub で新しいリポジトリを作り、本フォルダーの中身をそのままアップロードします（`writer` フォルダーごと）。
2. リポジトリの Settings → Pages で、公開元を対象ブランチのルート（`/`）に設定します。
3. 公開されたURL（`https://<ユーザー名>.github.io/<リポジトリ名>/`）を iPad の Safari で開くと、自動でエディターに転送されます。ホーム画面に追加すると便利です。

## 使い方と注意

- 下書きは**その端末・そのブラウザーの中**（IndexedDB）に自動保存されます。GitHub への保存や端末間の同期はありません。Safari のサイトデータを消すと下書きも消えます。
- 大切な原稿は「書き出し」（Word／Markdown／テキスト／投稿セットZIP）でファイルApp等に残してください。
- 使えない機能: フォルダーへの直接保存、原稿タイムマシンのフォルダー検索、note／ASCII CMSへの直接投稿、PC側プログラムを使うAI校正・資料検索、音声入力（代わりに iPad キーボードの音声入力が使えます）。
- 外部エディター連携は、ファイルのダウンロード→取り込み直しで代替してください。

## 状態

2026-12-02 に動作検証済みです。クラウドブラウザーでの新規作成・本文入力・自動保存・再読み込み後の復元に加え、iPad 実機（Safari）でも新規作成・編集・下書き保存・書き出しまでエラーなく動作することを確認しました。写真の挿入やポケット等の細部は、使いながら確認していく段階です。

なお、GitHub への push がテキストファイルのみのため、アイコン画像（icon-*.png、Web版の動作には不要）とガイド動画（writer/quickstart.mp4）はリポジトリに含まれていません。動画が必要な場合は、GitHub の Web 画面から writer フォルダーへアップロードしてください。
