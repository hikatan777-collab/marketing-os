# Marketing OS

「マーケティングを、感覚ではなく仕組みで回す」ための、会社（組織）向けのマーケティング管理アプリです。
リサーチ → 分析 → 戦略 → 設計 → 実行 → 検証・改善 → ナレッジ の流れと、顧客・お金・チームの仕事を一元管理します。

- **アプリのURL**：https://hikatan777-collab.github.io/marketing-os/ （PC・スマホのブラウザ。ホーム画面にインストール可、オフライン対応）
- **使い方の概要**：[これまでの開発内容.md](これまでの開発内容.md)
- **開発を引き継ぐ人・Claude へ**：まず [CLAUDE.md](CLAUDE.md) を読んでください

## はじめ方
1. URL を開いて「Googleでログイン」
2. 招待制です。組織の管理者から招待されたGoogleアカウントで使えます（招待されていないと中に入れません）
3. 管理者は「設定 → チーム（組織）でデータを共有」で、メンバーの追加と招待メールの送信ができます

## データについて
- 組織のデータは Firebase（Google の Cloud Firestore・東京）に保存され、組織のメンバーだけが読み書きできます
- 端末内（ブラウザの IndexedDB）にも保存され、オフラインでも使えます
- AI機能はありません（2026-11-30 に削除）。データを外部に送るのは、上の組織の共有と、各自がオンにした Google 連携（ドライブ・カレンダー・ToDo・Gmail）だけです
- 「設定 → バックアップを保存」で全データを JSON に書き出せます

## PC でローカルに動かす（開発・確認用）
`start.bat` をダブルクリックすると、ローカルサーバー（http://localhost:8765/）が起動します。
自動テストは `http://localhost:8765/tests.html`（テスト専用のデータベースを使い、通常のデータには触れません）。

## 資料
| 資料 | 内容 |
|---|---|
| [CLAUDE.md](CLAUDE.md) | 開発を引き継ぐためのルール（読む順番・更新する資料） |
| [docs/PROGRESS.md](docs/PROGRESS.md) | 現在の状態と作業の履歴 |
| [docs/DECISIONS.md](docs/DECISIONS.md) | 決定事項 |
| [docs/SPEC.md](docs/SPEC.md) | アプリの仕様 |
| [docs/PRINCIPLES.md](docs/PRINCIPLES.md) | 設計思想 |
| [docs/DESIGN_RULES.md](docs/DESIGN_RULES.md) | デザインのルール |
| [docs/DEV_RULES.md](docs/DEV_RULES.md) | 開発のルールと手順 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 構成とデータ |
| [docs/MARKETING_LOGIC.md](docs/MARKETING_LOGIC.md) | 計算式と判断ロジック |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | 公開と運用の手順 |

## キーボード操作
Ctrl+K 全体検索 ／ Esc ダイアログを閉じる
