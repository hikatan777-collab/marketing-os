# DATABASE — データベース設計

## 1. 方針
- 指示書§18の33テーブルを**論理モデル**として定義し、現行実装ではブラウザの IndexedDB に格納しています。
- すべてのデータは固有ID・事業ID（bizId）・作成日時・更新日時を持ちます。
- 将来 SQLite / PostgreSQL（Prisma）へ移行する際は、本書の論理モデルをそのままテーブル化できる構造にしています。

## 2. 物理格納（現行）
IndexedDB「marketing-os」（テストは「marketing-os-test」）

| ストア | キー | 内容 |
|---|---|---|
| kv | `state` | `{ schemaVersion, currentBusinessId, businesses[], records[], docs{}, activity[], settings{} }` |
| files | `file_xxx` | 添付ファイルの Blob |

### 共通レコード形式（records[]）
```
{ id, type, bizId, createdAt, updatedAt, fav?, data: { ...項目 }, history: [{ at, fields[], before{} }] }
```
- `type` がテーブル名に相当します（下表）。
- 外部キーは `data` 内の **ID配列**（例：`relStrategy: ["str_xxx"]`）。
- 被参照（逆方向の関連）は検索時に逆引きして算出します。

### シート形式（docs[bizId][key]）
1事業に1枚の構造化データ（SWOT、ジャーニー等）。`_updatedAt` と `_versions[]`（最大30版、更新履歴）を持ちます。

## 3. 論理モデルと実装の対応
| 指示書のテーブル | 実装 | 主な項目 / 外部キー |
|---|---|---|
| Users | `settings.userName`（ローカル単一ユーザー） | 認証は未実装（PROGRESS.md） |
| Businesses | `businesses[]` | name, mode, 収益構造, 目標, `<項目>__c`（未確定/仮設定/確定）, isSample |
| Products | type=`product` | price, cost, varCost, evidence→Research |
| Research | type=`r-market` `r-customer` `r-competitor` `r-company` `r-sns` `r-ad` `r-review` `r-search` | 共通：facts / numbers / voices / interpretation / hypothesis, reliability, importance, progress, verify, relAnalysis, relStrategy→Strategies, relInitiatives→Campaigns, relResearch→Research, attachments→Attachments |
| Evidence | レコードの紐付け配列＋シート内項目の `cites[]` | 引用元（Research ID）を保持 |
| Competitors | type=`r-competitor` ＋ doc `competitorCompare`（自由比較項目） | history で競合ごとの更新履歴 |
| CustomerInterviews | type=`r-customer`（method=インタビュー, interviewQ, interviewA, needTags）＋ doc `interviewGuide` | |
| Segments | type=`segment` | decision, evidence→Research |
| Personas | type=`persona` | segment→Segments, evidence→Research |
| Analyses | docs：`pest` `fiveforces` `threec` `swot` `crossswot` `vrio` `needs` `insight` | items[{text, kind, cites[], score}], result, issues, implications, moreResearch, _versions |
| Strategies | type=`strategyCandidate` ＋ docs `targeting` `positioning` `vpc` `usp` `summary` | sourceDoc→Analyses, evidence→Research, status |
| BrandStrategies | doc `brand` | |
| Journeys / JourneyStages | doc `journey`（stages[{id, name, mood, cells{}}], personaId） | |
| Funnels / FunnelStages | doc `funnel`（stages[{name, target, actual, measure}]） | |
| Channels | type=`channel` | relInitiatives→Campaigns |
| Contents | type=`appeal`, `content` | persona→Personas, appealRef→appeal, reference→Research |
| Campaigns | type=`initiative`（施策） | relResearch, relAnalysis, relStrategy, relIssues→Issues, relHypo→Hypotheses, kpis→KPIs, ice{i,c,e,…Why} |
| Tasks | type=`task` | initiative→Campaigns |
| KPIs | type=`kpi` | metricKey（標準指標との連動）, relInitiatives→Campaigns |
| KPITargets | `kpi.target / assumed` ＋ doc `simulator`（3シナリオ） | |
| Metrics | type=`actual`（実績行：期間×チャネル×セグメント×商品） | 数値項目は未入力=null |
| Budgets | type=`budget` | initiative→Campaigns, inCAC |
| Issues | type=`issue` | kpis→KPIs, relInitiatives→Campaigns |
| Hypotheses | type=`hypothesis` | issue→Issues, evidence→Research |
| Experiments | type=`experiment` | hypothesis→Hypotheses, initiative→Campaigns, ab{nA,cA,nB,cB,…}, decision |
| Knowledge | type=`knowledge`, `idea`, `improvement` | relInitiatives→Campaigns/Experiments |
| Learning | `content.js`（カリキュラム）＋ `settings.learnDone / learnQuiz` | |
| AIHistory | なし（AI機能は削除） | |
| Attachments | files ストア ＋ レコード内メタデータ `{fileId, name, type, size, addedAt}` | |
| Tags | 各レコードの `tags` / `needTags` / `satisfiers` / `dissatisfiers` 配列 | |
| ActivityLogs | `activity[]` | {at, bizId, text, link} |

## 4. 最重要データ連携（相互参照）
```
Research ─cites/evidence→ Analyses ─sourceDoc→ Strategies ─relStrategy→ Campaigns ─kpis→ KPIs
   ↑                                                                      │
   └──────────────── 根拠をたどる（逆方向にさかのぼり表示）──────────────────┘
Metrics → (悪化検出) → Issues → Hypotheses → Experiments → Knowledge / Improvements
```
- レコード詳細の「根拠をたどる」タブ：紐付けを最大5階層さかのぼり、施策 → 戦略 → 分析 → 引用リサーチまで表示
- 「関連・被参照」タブ：このレコードを参照しているレコードと、引用している分析シート

## 5. 整合性・削除・履歴
- **事業の分離**：すべての取得関数が `bizId` で絞り込み
- **レコード削除**：確認画面で被参照の一覧を表示 → 削除後、全レコードの紐付け配列から当該IDを除去。添付ファイルも削除
- **事業削除**：その事業のレコード・シート・活動履歴・添付をすべて削除（確認画面あり）
- **変更履歴**：レコードは変更項目と変更前の値（最大40件）、シートは明示的な版保存（最大30版、復元可）

## 6. 将来のSQL移行時のインデックス案
| テーブル | インデックス |
|---|---|
| 全テーブル | (bizId), (bizId, updatedAt) |
| Research | (bizId, category), (bizId, importance), (bizId, verify) |
| Campaigns | (bizId, status), (bizId, due) |
| Metrics | (bizId, period), (bizId, period, channel) |
| 関連テーブル（多対多） | 例：CampaignStrategy(campaignId, strategyId) に複合主キー＋逆方向インデックス |

## 7. バックアップ形式
`{ app, exportedAt, state, files: { fileId: { type, name, data(base64) } } }`
