# CLAUDE.md — 定番帳（Teiban）

このリポジトリで作業する Claude 向けの指示です。作業前に必ず読んでください。

## プロダクト概要

- **名前**: 定番帳（ていばんちょう）／ロゴ表記 **Teiban**
- **一言**: 家でいつも作る料理だけを登録し、iPhone・iPad で調理中に手を止めずに確認できる、自分専用のレシピ帳。
- **ユーザー**: Tom と家族（個人利用）。料理中は手が汚れている・画面から離れている前提。
- **一番の価値**: 画面に触らなくていいこと（特大文字の調理モード、画面スリープ防止、音声操作）。

詳細は `docs/` を参照:

| ファイル | 内容 |
|---|---|
| `docs/01_企画概要.md` | 企画提案の要点（スライドのリンクあり） |
| `docs/02_要件定義_MVP.md` | MVP の機能要件と受け入れ条件 |
| `docs/03_デザインガイド.md` | 色・文字・ロゴ・画面構成 |
| `docs/04_データ仕様.md` | レシピ JSON の形式と分量換算ルール |
| `docs/05_技術方針.md` | PWA 構成、iOS の注意点、公開方法 |
| `docs/06_バックログ.md` | 実装順のチケット一覧（ここから着手） |
| `docs/07_実機確認チェックリスト.md` | iPhone・iPad 実機での受け入れ確認（T9） |

## 技術スタック（決定事項）

- **ビルド不要の素の HTML / CSS / JavaScript（ES Modules）による PWA**。フレームワーク・npm 依存は入れない（必要になったら相談）。
- 公開: **GitHub Pages**（`app/` を公開ルートにする）。
- データ: MVP は `app/data/recipes.json` を正とする（iPhone・iPad で同じデータを見るため。サーバーなし）。
- オフライン: Service Worker（`app/sw.js`）でアプリ本体とレシピをキャッシュ。

## フォルダ構成

```
teiban/
├── CLAUDE.md            ← このファイル
├── README.md
├── docs/                ← 設計資料（仕様が変わったらここも更新）
├── design/              ← ロゴ原本など
├── tools/               ← 補助スクリプト（make_splash.py＝iOS 起動画面の生成、nutrition.py＝栄養の計算）
└── app/                 ← 公開されるアプリ本体（GitHub Pages のルート）
    ├── index.html
    ├── manifest.webmanifest
    ├── sw.js
    ├── css/  tokens.css（デザイントークン）, app.css
    ├── js/   app.js（入口）
    ├── data/ recipes.json
    └── icons/  （splash/ に iOS の起動画面）
```

## 開発ルール

- **ローカル確認**: `cd app && python3 -m http.server 8000` → http://localhost:8000 。iPhone 実機は同じ Wi-Fi で `http://<MacのIP>:8000`（ただし Service Worker・Wake Lock は https か localhost のみ動作。実機確認は GitHub Pages 上で）。
- **色・文字サイズは `css/tokens.css` の変数だけを使う**。直書きの色コードを増やさない。
- 調理中に読む文字は最小 20px、調理モードの手順本文は 32px 以上。タップ領域は 48px 以上。
- UI 文言は日本語。コード・コメント・コミットメッセージは日本語でよい。
- レシピデータを変えたら `app/sw.js` の `CACHE_VERSION` を上げる（古いキャッシュが残るため）。
- 1 チケット＝1 まとまりで作業し、終わったら `docs/06_バックログ.md` のチェックを更新する。
- 仕様を変えたら該当する `docs/` も更新する。
- iOS Safari 依存の機能（Wake Lock、音声認識）は**対応していない環境でも壊れないように**機能検出して実装する。

## やらないこと（MVP 範囲外）

ユーザー登録・ログイン、サーバー／データベース、レシピの外部取り込み、家族共有。必要になったら `docs/06_バックログ.md` の STEP 2/3 を参照。
