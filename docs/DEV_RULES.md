# DEV_RULES — 開発のルールと手順

> 実装・テスト・公開のときに必ず守るルールです。手順を変えたらここを更新します。

## 1. 開発環境（Windows・この PC）
- Node / npm / Python は**ない**。入れる場合は必ず利用者に確認する。素の JS（ビルドなし）で作る
- Git：`C:\Program Files\Git\cmd\git.exe`（PowerShell の PATH に無いことがあるのでフルパスで呼ぶ）。GitHub への push は Git Credential Manager の保存済み認証で非対話で動く（`$env:GIT_TERMINAL_PROMPT='0'` を付ける）
- PowerShell 5.1：**`.ps1` は UTF-8（BOM付き）で保存**。BOMなしだと日本語で壊れる
- **`.bat` は英数字のみ・CRLF**（日本語を入れると cmd が誤動作）
- ファイルの書き換えは Edit/Write ツールで。PowerShell で書くときは `New-Object Text.UTF8Encoding($false)`（BOMなし）で JS/HTML/MD を書く。`Add-Content -Encoding utf8` で CSS に追記したときは途中に BOM が入っていないか確認する
- ローカル確認用サーバー：`.claude/launch.json` の「marketing-os」（**ポート 8766**、`tools/serve.ps1`）。8765 は利用者の `start.bat` 用なので使わない

## 2. コードの構成と書き方
- 全体は1つの名前空間 `window.MOS`（各ファイルで `M`）。各ファイルは `(function (M) { ... })(window.MOS);` の形、`'use strict'`
- DOM は `M.h('tag.class#id', {attrs, on:{click}}, ...children)` で作る。`innerHTML` に利用者の入力を入れない
- 主なヘルパー：`U.*`（数値・日付・CSV）、`S`＝`M.Store`（データ）、`UI.*`（部品）、`M.Charts.*`（グラフ）、`M.page(route, title, sub, content)`、`M.EntityList(type, opts)`、`M.modal`、`M.confirm(msg, ok, danger, cancelLabel)`、`M.prompt`、`M.toast`
- データ変更は必ず Store の関数経由：`S.create / S.update / S.remove / S.createBiz / S.updateBiz / S.removeBiz / S.saveDoc`（`updatedAt`・`updatedBy`・削除の記録 tombstones が自動で付く。直接 state を書き換えない。どうしても直接変えるときは `updatedAt` を更新する）
- 入力中の自動保存は `{ quiet: true }` で、画面の描き直しをしない（入力中にフォーカスが外れないように）
- 計算は「未入力＝null」「ゼロ除算しない」を守る（docs/MARKETING_LOGIC.md）
- コメントは英語でも日本語でもよいが、画面の文言は日本語（docs/DESIGN_RULES.md）

## 3. 追加・変更のチェックリスト
### 新しいページ（route）を追加するとき
1. `js/schema.js` の `M.NAV` に `[route, 表示名]` を追加（グループの選び方は docs/SPEC.md）
2. `M.route('route', () => M.page(...))` を実装（適切な views-*.js、または新ファイル）
3. `js/content.js` の `M.GUIDES` にガイド（WHY/WHAT/HOW/EVIDENCE/OUTPUT/NEXT）を追加
4. 事業が不要なページなら `js/app.js` の `NEEDS_BIZ` に追加
5. マーケティング工程なら `M.FLOW`/`FLOW_PAGES`（content.js）とマーケティングマップ（views-org.js の `PHASES`。戦略マップのページの「詳しく分析する」の中）を確認
### 新しい記録の種類（entity）を追加するとき
- `js/schema.js` の `def(type, { label, route, titleField, fields, list })`。かんたん入力の項目は content.js の `M.BASIC_FIELDS`、記入例は `M.EXAMPLES`
### 新しい JS ファイルを追加するとき
- `index.html` と `tests.html` の `<script>` に追加（読み込み順に注意：core → content → calc → schema → components → charts → views-* → google → auth → sync → cloud → gapps → views-mail → views-org → views-finance → views-bench → instagram → views-strategy-map → app。CSS は app → calendar → strategy-map）
- `sw.js` の `APP_FILES` に追加し、**`CACHE` の版（marketing-os-vN）を上げる**
### データの形を変えるとき
- 古いデータを読めるように移行処理（`core.js` の `migrate` 等）を書く。チーム共有（Firestore の items）とドライブ同期の両方で壊れないか確認

## 4. テスト
- `http://localhost:8766/tests.html` を開くと自動テストが走る（テスト専用DB `marketing-os-test`。本物のデータに触れない。ログイン画面・招待制は出ない）
- **公開前に全件成功を確認**（2026-12-02 時点 134件）。新機能には `js/tests.js` にテストを追加する
- 画面の確認：PC幅とスマホ幅（375px）で表示・横スクロールなし・コンソールエラーなし
- 本物の組織データ（Firestore）を使う確認は最小限にし、確認用データは必ず消す。サンプル事業を本物の組織で読み込まない（共有されてしまう）

## 5. 公開（GitHub Pages）
1. テスト全件成功・画面確認
2. **個人情報チェック**：コミット前に `git diff --cached` に `@gmail.com` などのメールアドレスが無いことを確認（リポジトリは公開）
   - PC 共通の自動チェック（`C:\Users\hikat\.git-hooks\pre-commit`）が、APIキー・秘密鍵・トークン・メールアドレスを含むコミットを止める。問題ない行は行末に `secret-scan:allow` と書くと対象外
3. `git add -A` → `git commit -m "日本語の要約"` → `git push`（push は毎回利用者の確認が出る設定）
4. **タグ（復元の目印）**：`git tag -a v年.月.日 -m "公開：内容"` → `git push origin <タグ名>`（同じ日の2回目以降は `-2` を付ける）
5. `https://hikatan777-collab.github.io/marketing-os/...` が更新されたか確認（1〜2分）
6. 利用者の端末は、アプリを開き直すと新しい版に切り替わる（サービスワーカーが毎回更新確認、切り替え時に1回自動で読み込み直す）
- 手順は PC 共通のスキル `/release` にまとめてある
- **不具合で戻したいとき**：`git revert <記録のID>`（打ち消しの記録を足す。安全）。どの公開版かは `git log --oneline --decorate` のタグで確認。`git reset --hard`・強制 push は利用者の承認を得たときだけ
- リポジトリは **公開のまま**（無料プランでは非公開リポジトリから GitHub Pages を出せないため。D-20）

## 6. 外部サービスの操作
- Google Cloud（プロジェクト marketing-os-sync）・Firebase コンソール・Meta などの設定変更は、アプリ内ブラウザで行える。**規約への同意・本人確認（電話番号・カード）・ログイン・課金に関わる操作は利用者に頼む**
- 公開・本番化・メール送信など外に出る操作は、利用者の承認を得てから
- Firestore のルールを変えたら、`firestore.rules` を更新し、Firebase コンソールのルール画面にも同じ内容を公開する
- 組織メンバーの追加は、アプリの「設定 → チーム（組織）でデータを共有」で行える（招待制・本番化済みのため Google Cloud のテストユーザー登録は不要）

## 7. 資料の更新ルール（このリポジトリの約束）
作業が終わったら、内容に応じて次を更新してから公開する：
| 何をしたか | 更新する資料 |
|---|---|
| 機能を追加・変更・削除 | docs/SPEC.md、docs/PROGRESS.md |
| 計算式・判断ロジック | docs/MARKETING_LOGIC.md |
| 方針・やり方を決めた（利用者の指示含む） | docs/DECISIONS.md（決定を1件追加） |
| 見た目・言葉づかいのルール | docs/DESIGN_RULES.md |
| 構成・データ形式・同期・認証 | docs/ARCHITECTURE.md |
| 開発手順・環境 | docs/DEV_RULES.md |
| 公開・運用・外部サービス設定 | docs/OPERATIONS.md |
| 利用者向けの概要 | README.md、これまでの開発内容.md |
