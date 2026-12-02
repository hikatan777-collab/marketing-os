# ARCHITECTURE — 構成とデータ

> 構成・データ形式・同期・認証を変えたら、ここを更新します。最終更新：2026-12-02

## 1. 全体構成
```
[利用者のブラウザ（PC・スマホ）]
  index.html + css/app.css・calendar.css・strategy-map.css + js/*.js（ビルドなし、GitHub Pages から配信）
  ├ IndexedDB：アカウントごとの DB（marketing-os / marketing-os-u-<hash>）… 端末内のデータ
  ├ Service Worker（sw.js）：オフライン用キャッシュ、毎回更新確認
  ├ Google Identity Services（accounts.google.com/gsi/client）：Googleログインのトークン
  ├→ Firebase Auth（REST：signInWithIdp / securetoken）… Googleのトークンを Firebase のログインに交換
  ├→ Cloud Firestore（REST）… 組織の共有データ（東京、Spark プラン）
  ├→ Google Drive / Calendar / Tasks / Gmail API（REST）… 連携（利用者がオンにした場合）
  └→ Facebook Graph API（REST）… インスタ自動取得（未設定のため停止中）
```
- サーバーは持たない。GitHub Pages：https://hikatan777-collab.github.io/marketing-os/ （リポジトリ hikatan777-collab/marketing-os、main の / を公開、`.nojekyll`）
- ローカル：`start.bat` → `tools/serve.ps1`（PowerShell の静的サーバー、:8765。`/api/status` のみ）

## 2. ファイルの役割（js/）
| ファイル | 役割 |
|---|---|
| core.js | DOMヘルパー `M.h`、`U`（ユーティリティ）、`M.Store`（IndexedDB・状態・保存・バックアップ・tombstones・`updatedBy`）、ルーター、モーダル |
| content.js | 文言データ：ガイド、用語集、学習、12ステップ `M.FLOW`、記入例、かんたん入力の項目 |
| calc.js | 計算・判断ロジック（`M.Calc`） |
| schema.js | メニュー `M.NAV`（サイドバーに出すのは `M.NAV_MENU`＝6つの質問の順。旧12ステップのグループは hidden で残す）、選択肢 `M.OPT`、記録の定義 `M.ENTITIES`（`def()`）、事業の項目 |
| components.js | 部品 `M.UI`：フォーム（型：text/number/date/select/member/links/files/lines…）、記録の引き出し、根拠をたどる、用語の「?」。`UI.trackForm(form, anchor)` で独自のダイアログも「保存せずに閉じますか？」の確認に加わる。`UI.form` は `money: true` の項目をまとめて「お金の計算カード」（money.js）で表示する。内訳の表 `UI.linesInput` は `kinds`（行ごとの種類の選択）・`simple`（項目＋金額だけ）・`totalText`・`per`（`{ label, area }`：行ごとの「1件あたり／㎡あたり」、row.perArea）に対応。`UI.lineAmount(line, { area })`・`UI.linesTotal(lines, { area })` は第2引数があるときだけ perArea の行に面積を掛ける |
| money.js | お金の計算カード `UI.moneyCard(data, onChange, { fixed, certKeys })` と計算 `M.Money`（`joinLines`・`applyCostLines`・`fixedRows`・`applyFixedLines`・`calc`・`counter`、面積で計算の `isArea`・`areaPrice`・`applyArea`・`lineCtx`・`total`）。components.js の後に読み込む |
| charts.js | SVGグラフ `M.Charts`（line/bar/pie/scatter/funnel/heat/hbar/radar） |
| views-*.js | 各ページ（home・entity・analysis・strategy・design・operation・improve・system・mail・org・finance・bench） |
| google.js | Googleログイン共通（`M.Google`：スコープ、トークン、`authorize`、`api`） |
| auth.js | ログイン必須・ログイン画面・アカウント別DB・ログアウト・案内画面（`M.Auth`） |
| sync.js | Googleドライブ同期（個人利用）と、まとめ方 `M.Sync.merge`・`hash`、右上☁ボタン |
| cloud.js | 組織のデータ共有（`M.Cloud`：Firebase ログイン、Firestore、組織・メンバー、招待メール、招待制 `gate`） |
| gapps.js | Googleカレンダー・ToDo・Gmail（`M.GApps`） |
| views-org.js | `M.Team`（メンバー、担当者、チームの仕事、自分の今日の仕事、マーケティングマップの地図 `mapView`） |
| views-strategy-map.js | 戦略マップ（route `flow`）：`M.StrategyMap`（6つの質問・進み具合・ホームのカード）と `M.Tree`（目標ツリー：計算 `solve`、ひな形 `makeTemplate`、施策の追加 `addAction`、月ごとの目標 `targetOf`、並び順 `move`、KPI とのつながり `linkKpi`・`syncKpis`）、答えの書き戻し `M.StrategyMap.writeBack`。以前のマーケティングマップと12のステップは views-home.js の `M.flowLegacy()` を折りたたみの中に表示。css は css/strategy-map.css |
| views-finance.js | `M.Fin`（損益・資金繰り・損益分岐点・顧客商談） |
| views-bench.js | `M.Bench`（競合ベンチマーク） |
| instagram.js | `M.Instagram`（インスタ自動取得、`APP_ID` 未設定で非表示）。コールバックは ig-callback.html |
| app.js | 起動（ログイン→DB選択→読み込み→招待制→描画）、サイドバー、上部バー、スマホのメニュー操作、サービスワーカー登録 |
| tests.js | 自動テスト（tests.html から） |

## 3. データモデル（端末内の state、`M.Store`）
```
state = {
  schemaVersion, currentBusinessId,
  businesses: [{ id, createdAt, updatedAt, updatedBy, data:{ name, mode, price, cost, varCost, fixedCost, salesTarget, ... } }],
  records:    [{ id, type, bizId, createdAt, updatedAt, createdBy, updatedBy, data:{...}, history:[{at, by, fields, before}], fav }],
  docs:       { [bizId]: { [key]: { ...シートの中身, _updatedAt, _updatedBy, _versions:[...] } } },
  activity:   [{ at, bizId, text, link }],          // 端末ごと（共有しない）
  tombstones: { [id]: deletedAt },                  // 削除の記録（同期で相手に削除を伝える）
  settings:   { theme, navAccordion, sync:{...}, gapps:{...}, cloud:{orgId, orgName, role, lastPull, lastPush, members:[...]}, igAccount, ... }  // 端末・アカウントごと（共有しない）
}
files（別ストア）：添付ファイルの Blob（キー＝fileId）
```
- お金の項目（事業の data と、商品 product の data。2026-12-02）：
  ```
  priceUnit, price, priceLines:[{name, qty, unit, unitPrice}],   // 販売価格と内訳（合計 → price）
  cost,    costLines:[…同じ形…],     // 原価と、種類「材料・仕入れ（原価）」の内訳行（合計 → cost）
  varCost, varLines:[…同じ形…],     // 変動費と、種類「送料・手数料など（変動費）」の内訳行（合計 → varCost）※新規
  laborCost, laborLines:[…同じ形…], // 人件費（作業・施工の手間・1件あたり）と、種類「人件費（作業・施工の手間）」の内訳行（合計 → laborCost）※2026-12-02 新規。使うまで項目自体を作らない（undefined）
  fixedCost, fixedLines:[{name, qty:null, unit:'', unitPrice}]   // 事業のみ。固定費（円/月）と内訳（金額は unitPrice）※新規
  price__c, cost__c, varCost__c, laborCost__c, fixedCost__c                    // 事業のみ。確度（未確定／仮設定／確定）
  priceMode: 'unit'|'area',   // 値段の決め方（なし＝'unit'「1ついくら」、'area'＝「面積で計算」）※2026-12-02 新規
  areaUnit,                   // 単価の単位（'㎡' 初期値／'坪'／'m'／'時間'／'kg'／'個'）
  unitRate, areaPerSale,      // 単価（円/単位）と1件あたりの面積（標準）。area のとき price ＝ unitRate × areaPerSale
  costLines / varLines / laborLines の行の perArea: true   // 「㎡あたり」の行（area のときだけ金額 × areaPerSale）
  ```
  面積で計算の項目は js/schema.js には無い（お金の計算カードだけが読み書きする。事業・商品のどちらも data に保存）。古いデータは priceMode なし＝1ついくらとして今までどおり動く（移行処理は不要）
  画面では原価・変動費・人件費の内訳を1つの表で入力し、行の `kind`（cost / var / labor）で costLines・varLines・laborLines に分けて保存する（保存する行には kind を書かない）。以前のデータ（costLines だけ、または内訳なしの金額だけ）はそのまま読める：costLines はすべて原価。内訳にしたとき、金額のある行がない方の金額は1行として表に入れるので、最初の編集で値は変わらない。データの移行処理は不要（新しい項目は空欄＝なし）。laborCost が undefined で laborLines もないデータは「人件費を使っていない」とみなし、計算は以前と同じで「人件費が空欄」の注記も出さない（`M.Calc.laborUsed`）。人件費の行をすべて消すと laborCost / laborLines は null（空欄＝注記あり）
- 記録の種類（type）：r-market, r-customer, r-competitor, r-company, r-sns, r-ad, r-review, r-search, segment, persona, strategyCandidate, product, channel, appeal, content, kpi, initiative, task, budget, issue, hypothesis, experiment, improvement, knowledge, idea, term, actual, bench, benchsnap, plmonth, cashitem, customer
- 主な文書（docs のキー）：pest, fiveforces, threec, swot, crossswot, vrio, needs, insight, vpc, usp, positioning, brand, summary, p4c, pricing, journey, funnel, simulator, kpiSettings, targeting, competitorCompare, cohort, finSettings, cashSettings, breakeven, strategyMap, goalTree 等
- 戦略マップの答え（文書 `strategyMap`、事業ごと）：
  ```
  { who:  { customer, pain, where, personaId },      // ② 誰に（文字）。personaId＝書き戻したペルソナ persona の記録ID（任意）
    what: { productId, product, reason } }           // ③ 何を（productId＝商品 product の記録ID。選んだとき・書き戻したときは product は空）
  ```
  書き戻し（`M.StrategyMap.writeBack`）は記録の空欄の項目だけを埋める（入力済みは書き換えない）
  保存していない質問は、ペルソナ・セグメント・商品・USP・事業管理から表示時に補う（文書には書かない）。価格・原価は保存せず、商品または事業管理から毎回読む
- 目標ツリー（文書 `goalTree`、事業ごと）：
  ```
  { template: 'shop'|'btob'|'member',
    nodes: [{ id, parentId (一番上は null), kind: 'goal'|'kpi'|'action', label, unit ('円'|'人'|'件'|'%'|'回'|'個'|'時間' など),
              target (基本の目標＝毎月の目標・数値 or null), targets: { 'YYYY-MM': 数値 or null } (この月だけの目標・任意),
              op: 'mul'|'sum'|null (下の数字のつながり方), order (同じ親の中の並び順・任意),
              actuals: { 'YYYY-MM': 数値 } (月ごとの実績・手入力), actualAuto: 'sales' (一番上の売上：実績を自動で読む),
              kpiId (つないだ KPI kpi の記録ID・任意),
              initiativeId (kind 'action' のとき：施策 initiative の記録ID) }] }
  ```
  - 計算した値（自動計算）は保存しない（表示のたびに `M.Tree.solve` で求める）
  - その月の目標 ＝ `targets['YYYY-MM']` があればそれ（null は「この月は自動計算」）、なければ `target`（`M.Tree.targetOf`）。月は端末の日付で数える
  - 並び順：`order` があればその順、なければ nodes の順（`M.Tree.sortSiblings`）。「左へ・右へ」で同じ親の数字すべてに order を付け直す
  - KPI とのつながり：ツリーを保存するたびに（`M.Tree.save` → `syncKpis`）今月の目標を KPI の目標値 `target` に書く（値が変わるときだけ）。実績は表示のたびに KPI から読む（保存しない）。計算は docs/MARKETING_LOGIC.md 7
  - 施策の担当者・期限・状態は施策の記録（initiative）が正。ツリーは ID でつなぐだけ。タスクは task の `initiative`（links）で施策につながる
  - 文書全体が1つの単位で同期される（新しく保存した方が残る）。ツリーをすべて消すと nodes が空の文書になる（「まだ作っていない」と同じ表示）
- 記録どうしのつながりは ID の配列（`links` 型）。被参照は計算で求める
- 担当者 `owner` はメンバーのメールアドレス（小文字）か、以前の手入力の名前
- タスクの Google ToDo 対応付け：`data.gTaskIds = { [自分のメール]: googleTaskId }`（人ごと）

## 4. まとめ方（同期の共通ルール：`M.Sync.merge`）
- 事業・記録は ID ごとに `updatedAt` が新しい方、文書はキーごとに `_updatedAt` が新しい方
- tombstones にある ID は消す。消えた記録を参照している `links` からも外す。事業が消えたらその記録・文書も消す
- 結果は作成順に並べ直す（どちらの端末でまとめても同じ結果＝同期が往復し続けない）

## 5. 組織のデータ共有（Firestore）
```
users/{email}                     { orgId }                   本人か、その組織の管理者が書ける
orgs/{orgId}                      { name, createdBy, createdAt } メンバーが読める、管理者が更新
orgs/{orgId}/members/{email}      { role: admin|member, email, name, addedBy, addedAt }
orgs/{orgId}/items/{itemId}       { kind: biz|rec|doc|del, json, updatedAt, updatedBy, deleted, syncAt(サーバー時刻) }
orgs/{orgId}/files/{fileId_n}     { n, total, name, type, data(bytes) }   添付ファイルの分割（約700KBずつ、10MBまで）
```
- ルール：firestore.rules（Firebase コンソールにも同じものを公開）。メンバーだけ読み書き、メンバー管理は管理者のみ（自分自身は変更・削除不可）。**新しい組織はアプリから作れない**（招待制、2026-12-01〜）。`users/{email}` は本人か、その人がメンバーになっている組織の管理者だけが書ける（別組織の人の乗っ取り不可）。items は kind/json/updatedAt が文字列・json 1MB 未満
- 受け取り：`syncAt ≥ lastPull − 5秒` を runQuery（300件ずつ、並び順は syncAt → 文書名、続きは startAt カーソル。1回の送信の200件は同じ syncAt なので、時刻だけで区切ると取りこぼす）
- 送信：`updatedAt > lastPush` かつ、他の人から届いたばかりでないもの（`seen`）を commit（200件・約8MBずつ、`syncAt` は REQUEST_TIME）。1件が約900KBを超えると古い版・履歴を減らし、それでも大きければその1件だけ送らずに知らせる
- メンバーの名前：`orgs/{org}/members/{email}.name`（40文字まで）。本人は自分の name だけを変更でき（ルールで name 以外の変更を禁止）、管理者は全員分を変更できる。`C.setName` は updateMask で name だけを書く。一覧は `settings.cloud.members` に保存して `M.Team.label` で表示
- タスクの予定日：記録 `task` の `date`（予定日）。Google カレンダーには `<id>:task` の終日予定として書き込み（チームでは担当が自分のものだけ）、Google 側の移動は `date` に反映
- 自動同期：保存のあと、**共有データの中身（ハッシュ）が前回の同期から変わったときだけ**同期する（設定の保存では同期しない。以前は同期→保存→同期の繰り返しが起きていた）。ほかに20秒ごと・画面に戻ったとき・オンラインに戻ったとき
- 「共有しない」で参加した端末は、その時点の ID を `cloud.privateIds` に記録し、それらと、その事業に属する記録は送らない
- 「すべて削除」・バックアップの復元のあとは `lastPull`/`lastPush` を空にして組織のデータを最初から受け取り直す（復元してもこの端末の組織設定はバックアップのもので上書きしない）
- 接続エラーの扱い：403／メンバー登録なし → 「招待されていません」、通信エラー・5xx・429 → 「通信できませんでした（もう一度試す）」。長く使えるログイン情報を消すのは 400/401 のときだけ
- タイミング：保存の2秒後、画面に戻ったとき、オンライン復帰、表示中は20秒ごと。メンバー一覧は5分ごと
- 組織から外された（403 かつ所属が見つからない）→ `settings.cloud` を消して再読み込み → 招待制の画面

## 6. ログインと認証
- Googleログイン：GIS のトークン（約1時間、`mos-google-token`、ログイン中のアカウントと一致するものだけ使う）。ログイン時は `select_account`、それ以外は `login_hint` でアカウントを固定
- スコープ：id（openid, userinfo.email, userinfo.profile）／drive.file／カレンダー（calendar.app.created, calendar.calendarlist.readonly, calendar.events.readonly）／tasks／gmail.readonly・gmail.compose
- Firebase ログイン：Googleのトークン → signInWithIdp → idToken＋refreshToken（`mos-fb-auth`、長く保てる）
- 招待制：起動時、`settings.cloud.orgId` が無ければ users/{email} → orgs → members を確認。無ければ「招待されていません」
- Google の OAuth 同意画面：**本番**（2026-12-01）。審査は受けていない（機密スコープの利用は「未確認のアプリ」表示・100人まで）

## 7. オフラインと更新（sw.js）
- ネット優先・キャッシュ予備（`fetch(..., {cache:'no-cache'})`）。APP_FILES をインストール時に `cache:'reload'` で保存
- 新しい版を検知すると `skipWaiting` → `controllerchange` で1回だけ自動再読み込み（app.js）
- ファイルを増減したら `CACHE` の版を上げる（2026-12-02 に v17：css/strategy-map.css・js/views-strategy-map.js を追加）
