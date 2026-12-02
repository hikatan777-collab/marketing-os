# CLAUDE.md — Marketing OS の開発を引き継ぐためのルール

このリポジトリは、会社向けのマーケティング管理アプリ「Marketing OS」です（素の JavaScript・ビルドなし、GitHub Pages で公開、Firebase で組織のデータを共有）。
**利用者とのやりとりは日本語**で、専門用語を避け、分かりやすく説明してください。

## 1. 作業を始める前に必ず読む（この順番）
1. **docs/PROGRESS.md の「現在の状態」** … 今どこまでできていて、何が止まっているか
2. **docs/DECISIONS.md** … 利用者が決めたこと。**利用者の新しい指示なしに覆さない**（例：AIは入れない、LINE連携はしない、メニュー名はビジネス用語、招待制）
3. **docs/SPEC.md** … 今のアプリの仕様（何がどこにあるか）
4. 作業の内容に応じて：
   | 作業 | 読む資料 |
   |---|---|
   | 機能の追加・変更 | docs/PRINCIPLES.md（設計思想）、docs/ARCHITECTURE.md（構成とデータ）、docs/DEV_RULES.md（手順・チェックリスト） |
   | 見た目・文言 | docs/DESIGN_RULES.md |
   | 計算・数字の判断 | docs/MARKETING_LOGIC.md |
   | 公開・Google/Firebase/Meta の設定 | docs/OPERATIONS.md、docs/DEV_RULES.md の「公開」「外部サービスの操作」 |
- 資料とコードが食い違うときは**コードが事実**。資料を直し、どちらに合わせるか迷う場合は利用者に確認する
- docs/archive/ は初期の古い資料（AI機能があった頃など）。今の仕様の根拠にしない

## 2. 絶対に守ること
- **個人情報・秘密を公開リポジトリに入れない**：メンバーのメールアドレス、パスワード、アクセストークン、秘密鍵。コミット前に `git diff --cached` でメールアドレスが無いことを確認する
- **AI機能を入れない**（D-04）。外部にデータを送る新しい機能は、利用者の合意を取ってから
- **未入力を0と扱わない・未実装を実装済みに見せない**（D-02, D-03）
- **既存データを壊さない**：データ形式を変えるときは移行処理を書く。本物の組織データ（Firestore）での確認は最小限にし、確認用データは必ず消す。本物の組織でサンプル事業を読み込まない
- **公開前に自動テストを全件成功させる**（`http://localhost:8766/tests.html`、2026-12-02 時点 134件）。新機能にはテストを足す
- **規約への同意・本人確認・課金・公開/本番化・メール送信**は、利用者の承認（または利用者自身の操作）が必要
- 環境の注意（詳細は docs/DEV_RULES.md）：Node なし／Git は `C:\Program Files\Git\cmd\git.exe`／`.ps1` は UTF-8 BOM付き／`.bat` は英数字のみ／確認用サーバーはポート 8766（8765 は利用者用）

## 3. 作業が終わったら必ず更新する資料
| 何をしたか | 更新する資料 |
|---|---|
| 機能の追加・変更・削除 | **docs/SPEC.md** と **docs/PROGRESS.md**（「現在の状態」の書き換え＋履歴に新しい回を上に追加） |
| 利用者が方針を決めた・指示した | **docs/DECISIONS.md**（D-番号を追加。古い決定は消さずに「→ D-xx で変更」） |
| 計算式・判断ロジック | docs/MARKETING_LOGIC.md |
| 見た目・言葉づかい | docs/DESIGN_RULES.md |
| 構成・データ形式・同期・認証・Firestore ルール | docs/ARCHITECTURE.md（ルールは firestore.rules と Firebase コンソールにも反映） |
| 開発手順・環境・テスト件数 | docs/DEV_RULES.md、この CLAUDE.md のテスト件数 |
| 公開手順・外部サービスの設定 | docs/OPERATIONS.md |
| 利用者向けの概要 | README.md、これまでの開発内容.md |
- 資料の更新もコードと同じコミットに含め、`git push` とタグ付けまで行う（公開手順は docs/DEV_RULES.md の5、スキル `/release`）
- PC 共通のルール・スキル・機密チェックは `C:\Users\hikat\.claude\` と Git の共通設定にある（D-21）。このリポジトリ固有のことだけをここに書く
- 作業の途中で区切る場合は、docs/PROGRESS.md の「やりかけの作業」に、次に何をするかを書いておく

## 4. 資料の一覧
| ファイル | 内容 |
|---|---|
| docs/PROGRESS.md | 現在の状態と、これまでの作業の履歴 |
| docs/DECISIONS.md | 決定事項（D-01〜） |
| docs/SPEC.md | アプリの仕様（メニュー、ページ、機能、未実装） |
| docs/PRINCIPLES.md | 設計思想（判断に迷ったときの原則） |
| docs/DESIGN_RULES.md | 色・文字・部品・言葉づかい・スマホのルール |
| docs/DEV_RULES.md | 開発環境、コードの書き方、追加時のチェックリスト、テスト、公開、資料の更新ルール |
| docs/ARCHITECTURE.md | 構成、ファイルの役割、データモデル、同期・Firestore・認証 |
| docs/MARKETING_LOGIC.md | 計算式と判断ロジック |
| docs/OPERATIONS.md | 公開・スマホへのインストール・同期・Google 連携・ログインとメンバー追加の運用手順 |
| README.md / これまでの開発内容.md | 利用者向けの概要 |
| docs/archive/ | 初期の古い資料（参考のみ） |
