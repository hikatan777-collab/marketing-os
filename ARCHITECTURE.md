# ARCHITECTURE — システム構成

## 全体像

```
ブラウザ（index.html + js/*.js）
  ├─ 画面描画：ハッシュルーティング（#/route）→ 各 views-*.js
  ├─ データ：Store（js/core.js）→ IndexedDB「marketing-os」
  │     kv ストア：state（事業・レコード・シート・活動履歴・設定）
  │     files ストア：添付ファイル（Blob）
  └─ 外部への送信なし（AI機能は削除）
              │
ローカルサーバー（tools/serve.ps1, http://localhost:8765, localhostのみ）
  ├─ 静的ファイル配信（. で始まるファイルは配信しない）
  └─ /api/status：起動済みかどうかの確認用（2回目の start.bat がブラウザを開くだけにする）
```

## 技術選定と、指示書の第一候補から変更した理由

指示書§21の第一候補は Next.js / React / TypeScript / Tailwind / shadcn/ui / Prisma / SQLite です。一方で§21には「既存プロジェクトがある場合は構成を確認し、適切な技術を継承する」とあり、本プロジェクトには先行して実装したアプリがあります。

| 観点 | 判断 |
|---|---|
| 実行環境 | 開発PCに Node.js / npm / Python / git が未インストール。Next.js 等はビルドも実行もできない |
| 継承 | 既存アプリは全60画面・全機能が動作済み。作り直すと大きな手戻りになる |
| 要件の充足 | 永続化（IndexedDB）、ローカルサーバー（PowerShell）、テスト（tests.html）で主要要件を満たせる |
| 利用のしやすさ | インストール不要。start.bat のダブルクリックで起動 |

**結論**：Vanilla JavaScript（外部ライブラリなし）＋ IndexedDB ＋ PowerShell ローカルサーバー。

**この構成でできないこと**（PROGRESS.md に未対応として記録）
- TypeScript の型チェックとビルド（ビルド工程が存在しないため）
- shadcn/ui・Recharts・React Flow の利用（同等の部品を自作：カード・タブ・ドロワー・SVGグラフ）
- 複数ユーザーの認証・認可（現状は1台のPCでの個人利用が前提）

**将来の移行方針**：Node.js を導入できる環境になったら、Next.js + Prisma + SQLite へ移行できます。
- `js/calc.js`（計算）、`js/schema.js`（項目定義）、`js/content.js`（教育コンテンツ）はUI非依存のため、ほぼそのまま TypeScript に移植可能
- データは JSON バックアップ形式で書き出し → DATABASE.md の論理モデルに沿って取り込み

## ファイル構成

| パス | 役割 |
|---|---|
| index.html | アプリ本体（スクリプト読み込み順が依存関係） |
| start.bat | ローカルサーバーを起動しブラウザを開く（英数字のみで記述：日本語を含むとコマンドプロンプトが誤動作するため） |
| tools/serve.ps1 | 静的配信（UTF-8 BOM付きで保存すること：Windows PowerShell 5.1 対策） |
| css/app.css | デザイントークン・全スタイル |
| js/core.js | DOMヘルパー、Store（IndexedDB）、ルーター、モーダル・トースト |
| js/content.js | ページガイド、用語集、学習カリキュラム（理解度チェック含む） |
| js/calc.js | 指標定義・計算エンジン・シミュレーター・ABテスト・VRIO |
| js/schema.js | ナビゲーションとエンティティ（項目）定義 |
| js/components.js | フォーム、紐付けピッカー、添付、ICE/AB入力、レコードドロワー、根拠の系譜、引用リスト |
| js/charts.js | SVGグラフ（折れ線・棒・円・散布図・ファネル・ヒートマップ） |
| js/views-*.js | 各画面（home / entity / analysis / strategy / design / operation / improve / system） |
| js/app.js | サイドバー、トップバー（検索・用語・通知・プロフィール）、描画ループ、起動 |
| tests.html, js/tests.js | 自動テスト（テスト専用DB「marketing-os-test」を使用） |

## 主要な設計パターン
- **スキーマ駆動UI**：`ENTITIES[type].fields` から一覧・フォーム・CSVを共通生成。項目追加は schema.js の1行で全機能に反映
- **シート（docs）**：SWOT・ジャーニー等の1事業1枚の構造化データ。`_versions` に版を保存（更新履歴）
- **イベント**：`data` イベントで再描画。入力中の画面は `quiet` 保存でフォーカスを失わない
- **計算の原則**：未入力は null（0にしない）、ゼロ除算は null、比率は分子・分母がそろった行だけで集計

## セキュリティ
- 外部送信：なし。旧版でブラウザに保存されたAI関連の設定は起動時に消去
- サーバー：localhost のみで待受、/api/status は Origin と X-MOS ヘッダーを検査
- 外部リンク：http/https のみリンク化し `rel="noopener noreferrer"` を付与
- 表示：DOMはテキストノードで生成（innerHTMLにユーザー入力を入れない）
- 添付：IndexedDB内に保存、1ファイル25MBまで、外部送信しない
