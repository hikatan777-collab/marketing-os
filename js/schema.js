/* Marketing OS — data model: navigation + entity schemas */
'use strict';
(function (M) {
  // ---------- Navigation ----------
  // Page names: route key -> label. Route keys never change (addresses, bookmarks and tests depend on them).
  const PAGE = {
    home: 'ホーム', team: 'チームの仕事', business: '事業管理', calendar: 'カレンダー', tasks: 'タスク管理', mail: 'Gmail', flow: '戦略マップ',
    customers: '顧客・商談', pl: '損益計画と実績', cashflow: '資金繰り', breakeven: '損益分岐点',
    research: 'リサーチ概要', 'r-market': '市場リサーチ', 'r-customer': '顧客リサーチ', 'r-competitor': '競合リサーチ', benchmark: '競合ベンチマーク', 'r-company': '自社リサーチ', 'r-sns': 'SNSリサーチ', 'r-ad': '広告リサーチ', 'r-review': '口コミリサーチ', 'r-search': '検索リサーチ',
    analysis: '分析概要', pest: 'PEST分析', fiveforces: '5フォース分析', threec: '3C分析', swot: 'SWOT分析', crossswot: 'クロスSWOT分析', vrio: 'VRIO分析', needs: '顧客ニーズ分析', insight: 'インサイト分析',
    strategy: '戦略概要', stp: 'STP戦略', persona: 'ペルソナ設計', vpc: 'バリュープロポジション', usp: 'USP・差別化', positioning: 'ポジショニング', brand: 'ブランド戦略', summary: '戦略サマリー',
    p4c: '4P・4C設計', product: '商品設計', pricing: '価格設計', channel: 'チャネル設計', journey: 'カスタマージャーニー', funnel: 'マーケティングファネル', appeal: '訴求設計', content: 'コンテンツ企画',
    kpi: 'KGI・KPI管理', simulator: '数値シミュレーター', data: 'データ分析', initiatives: '施策管理', budget: '予算管理',
    issues: '課題管理', hypotheses: '仮説管理', experiments: '仮説検証', improvements: '改善履歴',
    knowledge: 'ナレッジベース', learn: '学習ガイド', glossary: '用語集', ideas: 'アイデア管理',
    integrations: '外部連携', settings: '設定',
  };
  const grp = (o, routes) => Object.assign(o, { items: routes.map(r => [r, PAGE[r]]) });
  // Sidebar menu, ordered by the 6 questions of the strategy map (D-26, D-27), so each page shows which question it answers.
  //   q = question number (drawn as a circle, like the strategy map cards); ask = the question itself
  //   direct = one page, shown as a plain link instead of an open/close group; section / divider = a heading / line above
  //   hidden = not in the sidebar: the old 12-step groups, kept only for the old 体系図 (views-org.js finds them by key)
  M.NAV = [
    grp({ group: 'WORKSPACE', jp: 'ダッシュボード', icon: '🏠' }, ['home', 'team']),
    grp({ group: 'MAP', jp: '戦略マップ', icon: '🗺', direct: true }, ['flow']), // route key stays 'flow'
    grp({ group: 'GOAL', section: '戦略マップの6つの質問', q: 1, jp: '目標', ask: 'いくら売りたいか' }, ['business', 'pl', 'breakeven', 'cashflow']),
    grp({ group: 'WHO', q: 2, jp: '誰に（お客様）', ask: 'お客様は誰か' }, ['persona', 'stp', 'r-customer', 'needs', 'customers']),
    grp({ group: 'WHAT', q: 3, jp: '何を（商品・強み）', ask: '選ばれる理由と価格' }, ['product', 'pricing', 'usp', 'positioning', 'brand', 'threec', 'r-competitor', 'benchmark']),
    grp({ group: 'HOW', q: 4, jp: 'どうやって（施策）', ask: '届け方・施策' }, ['initiatives', 'channel', 'appeal', 'content', 'journey', 'funnel', 'budget']),
    grp({ group: 'MEASURE', q: 5, jp: '何で測る（数字）', ask: '目標につながる数字' }, ['kpi', 'simulator', 'data']),
    grp({ group: 'DO', q: 6, jp: '誰がいつやる（実行）', ask: '担当者と予定日' }, ['tasks', 'calendar', 'mail']),
    grp({ group: 'IMPROVEMENT', section: '改善と蓄積', jp: '検証・改善', icon: '🔧' }, ['issues', 'hypotheses', 'experiments', 'improvements']),
    grp({ group: 'KNOWLEDGE', jp: 'ナレッジ', icon: '📚' }, ['knowledge', 'learn', 'glossary', 'ideas']),
    grp({ group: 'MORE_RESEARCH', section: '詳しく分析する（専門的な分析）', jp: 'リサーチ', icon: '🔎' }, ['research', 'r-market', 'r-company', 'r-sns', 'r-ad', 'r-review', 'r-search']),
    grp({ group: 'MORE_ANALYSIS', jp: '分析・戦略', icon: '🧩' }, ['analysis', 'pest', 'fiveforces', 'swot', 'crossswot', 'vrio', 'insight', 'strategy', 'vpc', 'p4c', 'summary']),
    grp({ group: 'SYSTEM', divider: true, jp: '設定', icon: '⚙️' }, ['integrations', 'settings']),
    // old 12-step groups (not shown in the sidebar)
    grp({ group: 'RESEARCH', hidden: true, jp: 'リサーチ', icon: '🔎' }, ['research', 'r-market', 'r-customer', 'r-competitor', 'benchmark', 'r-company', 'r-sns', 'r-ad', 'r-review', 'r-search']),
    grp({ group: 'ANALYSIS', hidden: true, jp: '分析', icon: '🧩' }, ['analysis', 'pest', 'fiveforces', 'threec', 'swot', 'crossswot', 'vrio', 'needs', 'insight']),
    grp({ group: 'STRATEGY', hidden: true, jp: '戦略', icon: '🧭' }, ['strategy', 'stp', 'persona', 'vpc', 'usp', 'positioning', 'brand', 'summary']),
    grp({ group: 'DESIGN', hidden: true, jp: 'マーケティング設計', icon: '🛠' }, ['p4c', 'product', 'pricing', 'channel', 'journey', 'funnel', 'appeal', 'content']),
    grp({ group: 'OPERATION', hidden: true, jp: '実行・KPI', icon: '🚀' }, ['kpi', 'simulator', 'data', 'initiatives', 'budget']),
  ];
  M.NAV_MENU = M.NAV.filter(g => !g.hidden); // what the sidebar shows: every page exactly once
  const CIRCLED = ['', '①', '②', '③', '④', '⑤', '⑥'];
  // "② 誰に（お客様）" (full) or "② 誰に" (short, as on the strategy map card)
  M.navTitle = (g, short) => (g.q ? CIRCLED[g.q] + ' ' : '') + (short ? String(g.jp).replace(/（.*）$/, '') : g.jp);
  M.navGroupOf = (route) => M.NAV_MENU.find(g => g.items.some(([r]) => r === route)) || null;
  M.ROUTE_LABEL = {};
  M.NAV_MENU.forEach(g => g.items.forEach(([r, l]) => { M.ROUTE_LABEL[r] = l; }));
  M.DOC_LABELS = Object.assign({}, M.ROUTE_LABEL);

  // ---------- Field helpers ----------
  const f = (key, label, type = 'text', extra = {}) => Object.assign({ key, label, type }, extra);
  const T = (key, label, extra) => f(key, label, 'textarea', extra);
  const sel = (key, label, options, extra) => f(key, label, 'select', Object.assign({ options }, extra));
  const links = (key, label, targets, extra) => f(key, label, 'links', Object.assign({ targets }, extra));

  M.OPT = {
    importance: ['高', '中', '低'],
    progress: ['未着手', '調査中', '完了'],
    verify: ['未確認', '確認済み', '要再確認'],
    reliability: ['A：一次情報・公的データ', 'B：信頼できる二次情報', 'C：未確認・推測'],
    certainty: ['未確定', '仮設定', '確定'],
    initStatus: ['アイデア', '未着手', '準備中', '実行中', '検証中', '完了', '保留', '中止'],
    taskStatus: ['未着手', '進行中', 'レビュー', '完了', '保留'],
    phase: ['認知', '興味', '情報収集', '比較検討', '購入', '利用', '継続', '推奨'],
    decision: ['継続', '改善して再検証', '中止', 'データ不足で保留'],
    issueStatus: ['未対応', '原因調査中', '対策中', '解決', '保留'],
    hypoStatus: ['未検証', '検証準備中', '検証中', '支持された', '棄却された', '保留'],
    level: ['高', '中', '低'],
  };
  const O = M.OPT;

  const ANALYSIS_PAGES = ['PEST分析', '5フォース分析', '3C分析', 'SWOT分析', 'クロスSWOT分析', 'VRIO分析', '顧客ニーズ分析', 'インサイト分析'];
  const ATTACH = f('attachments', '添付資料（画像・PDF・スクリーンショット）', 'files', { group: '添付', full: true });
  const TAGS = f('tags', 'タグ', 'tags', { help: 'カンマ区切りまたはEnterで追加' });

  // Research common fields
  const researchCommon = (extraTop = [], extraBody = []) => [
    f('title', 'タイトル', 'text', { required: true, group: '基本', full: true }),
    T('purpose', '調査目的', { group: '基本', help: 'この調査で何を判断したいか' }),
    f('subject', '調査対象', 'text', { group: '基本' }),
    f('date', '調査日', 'date', { group: '基本' }),
    f('source', '情報取得元', 'text', { group: '基本', help: '例：総務省統計、顧客インタビュー、公式サイト' }),
    f('url', '出典URL', 'url', { group: '基本' }),
    Object.assign({}, TAGS, { group: '基本' }),
    ...extraTop,
    T('facts', '確認できた事実', { group: '事実・解釈・仮説', kind: 'fact', full: true, help: '出典で確認できる客観的事実のみ' }),
    T('numbers', '数値データ', { group: '事実・解釈・仮説', kind: 'fact', full: true }),
    T('voices', '顧客や情報提供者の発言（原文）', { group: '事実・解釈・仮説', kind: 'fact', full: true }),
    T('interpretation', '解釈・気づき', { group: '事実・解釈・仮説', kind: 'interp', full: true, help: '事実から読み取れること' }),
    T('hypothesis', '仮説', { group: '事実・解釈・仮説', kind: 'hypo', full: true, help: '未検証の推測。検証方法とセットで' }),
    ...extraBody,
    sel('reliability', '信頼性評価', O.reliability, { group: '評価' }),
    sel('importance', '重要度', O.importance, { group: '評価' }),
    sel('progress', '調査進捗', O.progress, { group: '評価' }),
    sel('verify', '確認・検証状態', O.verify, { group: '評価' }),
    f('relAnalysis', '関連分析', 'multiselect', { group: '紐付け', options: ANALYSIS_PAGES }),
    links('relStrategy', '関連戦略', ['strategyCandidate', 'segment', 'persona'], { group: '紐付け' }),
    links('relInitiatives', '関連施策', ['initiative'], { group: '紐付け' }),
    links('relResearch', '関連リサーチ', ['r-market', 'r-customer', 'r-competitor', 'r-company', 'r-sns', 'r-ad', 'r-review', 'r-search'], { group: '紐付け' }),
    ATTACH,
  ];
  const RESEARCH_LIST = ['title', 'subject', 'importance', 'progress', 'verify', 'date'];

  // ---------- Entities ----------
  const E = M.ENTITIES = {};
  const def = (type, o) => { E[type] = Object.assign({ type, route: type, titleField: 'title', list: ['title'], searchable: true }, o); };

  def('r-market', {
    label: '市場リサーチ', research: true,
    fields: researchCommon([], [
      f('marketSize', '市場規模（円）', 'number', { group: '市場データ' }),
      f('growth', '市場成長率（%/年）', 'number', { group: '市場データ' }),
      f('potential', '潜在顧客数', 'number', { group: '市場データ' }),
      f('tam', 'TAM（円）', 'number', { group: '市場データ' }), f('sam', 'SAM（円）', 'number', { group: '市場データ' }), f('som', 'SOM（円）', 'number', { group: '市場データ' }),
      T('calcMethod', '推定値の計算方法', { group: '市場データ', full: true, help: '例：対象人口 × 購入率 × 年間購入額' }),
      T('demand', '需要', { group: '市場の特性' }), sel('maturity', '市場の成熟度', ['導入期', '成長期', '成熟期', '衰退期'], { group: '市場の特性' }),
      T('seasonality', '季節性', { group: '市場の特性' }), T('regional', '地域性', { group: '市場の特性' }),
      T('trends', '市場トレンド', { group: '市場の特性' }), T('behavior', '消費行動の変化', { group: '市場の特性' }),
      T('barriers', '参入障壁', { group: '市場の特性' }), T('regulation', '法律・規制', { group: '市場の特性' }),
      T('substitutes', '代替商品', { group: '市場の特性' }),
      T('opportunity', '市場の機会', { group: '機会とリスク', kind: 'interp' }), T('risk', '市場のリスク', { group: '機会とリスク', kind: 'interp' }),
      f('attractiveness', '市場魅力度（1〜5）', 'rating', { group: '機会とリスク' }),
    ]),
    list: ['title', 'marketSize', 'growth', 'attractiveness', 'importance', 'verify'],
  });
  def('r-customer', {
    label: '顧客リサーチ', research: true,
    fields: researchCommon([sel('method', '調査方法', ['インタビュー', 'アンケート', '行動観察', '問い合わせ・商談記録', 'SNS・口コミ', 'その他'], { group: '基本' })], [
      f('attr', '顧客属性', 'text', { group: '顧客プロフィール' }), f('age', '年齢', 'text', { group: '顧客プロフィール' }),
      f('job', '職業', 'text', { group: '顧客プロフィール' }), f('income', '所得', 'text', { group: '顧客プロフィール' }),
      f('area', '居住地域', 'text', { group: '顧客プロフィール' }), T('lifestyle', 'ライフスタイル', { group: '顧客プロフィール' }),
      T('values', '価値観', { group: '顧客プロフィール' }),
      T('needs', 'ニーズ', { group: 'ニーズと購買行動' }), T('wants', 'ウォンツ', { group: 'ニーズと購買行動' }),
      T('pains', 'ペイン', { group: 'ニーズと購買行動' }), T('gains', 'ゲイン', { group: 'ニーズと購買行動' }),
      T('motive', '購入動機', { group: 'ニーズと購買行動' }), T('trigger', '購入のきっかけ', { group: 'ニーズと購買行動' }),
      T('barrier', '購入障壁', { group: 'ニーズと購買行動' }), T('notBuy', '購入しない理由', { group: 'ニーズと購買行動' }),
      T('criteria', '商品の選定基準', { group: 'ニーズと購買行動' }), f('wtp', '支払意思額（円）', 'number', { group: 'ニーズと購買行動' }),
      T('infoSource', '情報収集方法', { group: 'ニーズと購買行動' }), f('decider', '意思決定者', 'text', { group: 'ニーズと購買行動' }),
      T('alternatives', '現在利用している代替手段', { group: 'ニーズと購買行動' }),
      T('interviewQ', 'インタビュー質問', { group: 'インタビュー', full: true, help: '1行に1問' }),
      T('interviewA', '回答記録', { group: 'インタビュー', full: true, kind: 'fact' }),
      f('needTags', '回答分類（ニーズ・不満のタグ）', 'tags', { group: 'インタビュー', full: true, help: '複数の顧客で共通するニーズ・不満を集計するためのタグ（例：時間がない、価格が高い）' }),
    ]),
    list: ['title', 'method', 'attr', 'needTags', 'importance', 'verify'],
  });
  def('r-competitor', {
    label: '競合', research: true, titleField: 'title',
    fields: researchCommon([f('brand', '企業名・ブランド名', 'text', { group: '基本' }), f('website', 'Webサイト', 'url', { group: '基本' }), f('snsAccounts', 'SNSアカウント', 'text', { group: '基本' })], [
      T('products', '商品・サービス', { group: '提供内容' }), f('price', '販売価格（円）', 'number', { group: '提供内容' }),
      T('priceNote', '価格の補足', { group: '提供内容' }),
      T('target', 'ターゲット', { group: '提供内容' }), T('value', '提供価値', { group: '提供内容' }),
      T('usp', 'USP', { group: '提供内容' }), T('appeal', '訴求軸', { group: '提供内容' }),
      T('quality', '品質', { group: '提供内容' }), T('guarantee', '保証', { group: '提供内容' }),
      T('channels', '集客チャネル', { group: '集客・販売' }), T('ads', '広告内容', { group: '集客・販売' }),
      T('funnel', '販売導線', { group: '集客・販売' }), T('reviews', '口コミ・評価', { group: '集客・販売' }),
      T('strengths', '強み', { group: '評価' }), T('weaknesses', '弱み', { group: '評価' }),
      T('complaints', '顧客の不満', { group: '評価' }), T('applicable', '自社に応用できる内容', { group: '評価', kind: 'interp' }),
    ]),
    list: ['title', 'brand', 'price', 'target', 'importance', 'updatedAt'],
  });
  def('r-company', {
    label: '自社リサーチ', research: true,
    fields: researchCommon([], [
      ...['tech:技術', 'people:人材', 'money:資金', 'brandPower:ブランド力', 'productPower:商品力', 'priceComp:価格競争力', 'csat:顧客満足度', 'track:実績', 'salesCap:販売能力', 'prodCap:生産能力', 'unique:独自資源'].map(s => { const [k, l] = s.split(':'); return T(k, l, { group: '経営資源' }); }),
      T('strengths', '強み', { group: '評価' }), T('weaknesses', '弱み', { group: '評価' }),
      T('issues', '現在の課題', { group: '評価' }), T('dataOwned', '保有するデータ', { group: '評価' }),
      T('improvable', '改善可能な領域', { group: '評価' }),
    ]),
    list: RESEARCH_LIST,
  });
  def('r-sns', {
    label: 'SNS・コンテンツ', research: true,
    fields: researchCommon([
      sel('platform', 'SNS媒体', ['Instagram', 'TikTok', 'YouTube', 'X', 'Facebook', 'LINE', 'note', 'ブログ', 'その他'], { group: '基本' }),
      f('account', 'アカウント名', 'text', { group: '基本' }), f('followers', 'フォロワー数', 'number', { group: '基本' }),
      f('postDate', '投稿日', 'date', { group: '基本' }), f('fetchedAt', 'データ取得日', 'date', { group: '基本', help: '指標は取得日時点の値' }),
    ], [
      ...['views:再生数', 'likes:いいね数', 'comments:コメント数', 'saves:保存数', 'shares:シェア数'].map(s => { const [k, l] = s.split(':'); return f(k, l, 'number', { group: '指標（公開されていない場合は空欄＝未取得）' }); }),
      sel('format', 'コンテンツ形式', ['リール/ショート動画', '長尺動画', 'カルーセル', '画像', 'テキスト', 'ライブ', 'ストーリーズ', 'その他'], { group: '内容' }),
      f('duration', '動画の長さ（秒）', 'number', { group: '内容' }),
      T('hook', 'フック', { group: '内容' }), T('structure', '構成', { group: '内容' }),
      f('appealAxis', '訴求軸', 'text', { group: '内容' }), f('target', 'ターゲット', 'text', { group: '内容' }), f('cta', 'CTA', 'text', { group: '内容' }),
      T('whyWorked', '反応が得られた理由の仮説', { group: '分析', kind: 'hypo' }), T('apply', '自社への応用案', { group: '分析', kind: 'interp' }),
    ]),
    list: ['title', 'platform', 'account', 'views', 'likes', 'appealAxis', 'postDate'],
  });
  def('r-ad', {
    label: '広告', research: true,
    fields: researchCommon([
      f('advertiser', '広告主', 'text', { group: '基本' }),
      sel('medium', '広告媒体', ['Meta（Facebook/Instagram）', 'Google検索', 'Googleディスプレイ', 'YouTube', 'TikTok', 'X', 'LINE', 'Yahoo!', 'オフライン', 'その他'], { group: '基本' }),
      f('adUrl', '広告URL', 'url', { group: '基本' }),
    ], [
      f('copy', 'キャッチコピー', 'text', { group: 'クリエイティブ', full: true }), T('hook', 'フック', { group: 'クリエイティブ' }),
      T('message', '訴求内容', { group: 'クリエイティブ' }), T('offer', 'オファー', { group: 'クリエイティブ' }), f('cta', 'CTA', 'text', { group: 'クリエイティブ' }),
      T('targetHypo', 'ターゲット仮説', { group: 'クリエイティブ', kind: 'hypo' }),
      f('lpUrl', '遷移先', 'url', { group: 'LP' }), T('lpStructure', 'LPの構成', { group: 'LP' }),
      f('runFrom', '掲載開始（確認日）', 'date', { group: '掲載期間' }), f('runTo', '掲載終了（確認日）', 'date', { group: '掲載期間' }),
      T('findings', '発見したこと', { group: '分析', kind: 'interp' }), T('apply', '自社への応用案', { group: '分析', kind: 'interp' }),
    ]),
    list: ['title', 'advertiser', 'medium', 'copy', 'runFrom'],
  });
  def('r-review', {
    label: '口コミ', research: true,
    fields: researchCommon([f('targetProduct', '対象企業・商品', 'text', { group: '基本' }), f('rating', '評価点', 'number', { group: '基本' }), f('postDate', '投稿日', 'date', { group: '基本' })], [
      T('quote', '口コミ原文（必要最小限の引用）', { group: '口コミ', full: true, kind: 'fact' }),
      T('positive', 'ポジティブな内容', { group: '口コミ' }), T('negative', 'ネガティブな内容', { group: '口コミ' }),
      f('satisfiers', '満足要因（タグ）', 'tags', { group: '分類' }), f('dissatisfiers', '不満要因（タグ）', 'tags', { group: '分類' }),
      T('buyReason', '購入理由', { group: '分類' }), T('needsFound', '顧客ニーズ', { group: '分類', kind: 'interp' }),
      T('opportunity', '改善機会', { group: '分類', kind: 'interp' }),
    ]),
    list: ['title', 'targetProduct', 'rating', 'satisfiers', 'dissatisfiers', 'postDate'],
  });
  def('r-search', {
    label: '検索キーワード', research: true,
    fields: researchCommon([], [
      f('keyword', '検索キーワード', 'text', { group: 'キーワード', full: true }),
      f('volume', '検索ボリューム（月間）', 'number', { group: 'キーワード' }),
      f('volumeSource', 'ボリュームの取得元', 'text', { group: 'キーワード' }), f('fetchedAt', '取得日', 'date', { group: 'キーワード' }),
      sel('intent', '検索意図', ['情報収集（Know）', '比較検討（Compare）', '購入（Buy）', '指名（Go）', 'その他'], { group: 'キーワード' }),
      T('related', '関連キーワード', { group: 'キーワード' }), T('trend', 'トレンド', { group: 'キーワード' }),
      sel('competition', '競合性', O.level, { group: 'キーワード' }),
      sel('phase', '顧客の購買フェーズ', O.phase, { group: 'キーワード' }),
      T('needsHypo', '想定されるニーズ', { group: '活用', kind: 'hypo' }), T('contentIdea', 'コンテンツ企画案', { group: '活用' }),
    ]),
    list: ['title', 'keyword', 'volume', 'intent', 'phase', 'competition'],
  });

  // Strategy
  def('segment', {
    label: 'セグメント', route: 'stp',
    fields: [
      f('title', 'セグメント名', 'text', { required: true, full: true }),
      T('geo', '地理的属性'), T('demo', '人口統計的属性'), T('psycho', '心理的属性'), T('behavior', '行動的属性'),
      T('needs', 'ニーズ'), T('purpose', '購入目的'),
      f('size', '推定規模（人・社）', 'number'), T('note', 'メモ'),
      sel('decision', '判断', ['メインターゲット', 'サブターゲット', '非ターゲット', '検討中']),
      links('evidence', '根拠リサーチ', ['r-market', 'r-customer', 'r-competitor', 'r-search', 'r-review'], { full: true }),
    ],
    list: ['title', 'size', 'decision'],
  });
  def('persona', {
    label: 'ペルソナ',
    fields: [
      f('title', 'ペルソナ名（呼び名）', 'text', { required: true }),
      links('segment', '対応セグメント', ['segment']),
      T('basic', '基本属性', { help: '年齢・性別・職業・家族構成・年収など' }), T('life', '生活環境'),
      T('values', '価値観'), T('pains', '悩み'), T('desires', '欲求'), T('future', '理想の未来'),
      T('motive', '購入動機'), T('barrier', '購入障壁'), T('info', '情報収集方法'), T('decision', '意思決定条件'),
      T('quote', '象徴的な一言', { full: true }),
      links('evidence', '根拠となる顧客リサーチ', ['r-customer', 'r-review', 'r-sns'], { full: true }),
      ATTACH,
    ],
    list: ['title', 'basic', 'pains'],
  });
  def('strategyCandidate', {
    label: '戦略候補', route: 'strategy',
    fields: [
      f('title', '戦略候補', 'text', { required: true, full: true }),
      sel('origin', '由来', ['クロスSWOT', 'SWOT', '3C分析', 'PEST分析', '5フォース分析', 'VRIO分析', '顧客ニーズ分析', 'インサイト分析', 'その他']),
      sel('status', '状態', ['検討中', '採用', '保留', '不採用']),
      T('detail', '内容', { full: true }), T('rationale', '根拠', { full: true }),
      T('assumptions', '未検証の前提', { full: true, kind: 'hypo' }),
      links('evidence', '根拠リサーチ', ['r-market', 'r-customer', 'r-competitor', 'r-company', 'r-sns', 'r-ad', 'r-review', 'r-search'], { full: true }),
    ],
    list: ['title', 'origin', 'status', 'createdAt'],
  });

  // Design
  def('product', {
    label: '商品',
    fields: [
      f('title', '商品名', 'text', { required: true }), f('concept', '商品コンセプト', 'text'),
      T('functions', '商品機能'), T('quality', '品質'), T('features', '特徴'), T('benefits', 'ベネフィット'),
      T('addedValue', '付加価値'), T('guarantee', '保証'), T('lineup', '商品ラインナップ'), T('improve', '商品の改善案'),
      // money:true → shown together as the お金の計算 card (js/money.js UI.moneyCard)
      f('priceUnit', '販売単位', 'text', { group: '価格・原価', money: true, placeholder: '例：1個、1セット、1回、1ヶ月' }),
      f('price', '販売価格（1販売単位あたり・円・税抜）', 'number', { group: '価格・原価', money: true, help: '下の「販売価格の内訳」を入れると、合計が自動で入ります' }),
      f('priceLines', '販売価格の内訳（品目・数量・単位・単価）', 'lines', { group: '価格・原価', money: true, target: 'price', namePh: '品目（例：本体、オプション）', help: 'セット商品やオプションなど、価格が複数の品目からなるときに使います' }),
      f('cost', '原価（1販売単位あたり・円）', 'number', { group: '価格・原価', money: true, help: '下の「原価の内訳」を入れると、合計が自動で入ります' }),
      f('costLines', '原価の内訳（品目・数量・単位・単価）', 'lines', { group: '価格・原価', money: true, target: 'cost', namePh: '品目（例：材料A、包装材、作業）', help: '例：材料A 0.5kg × 1,200円、包装材 1枚 × 30円、作業 0.5時間 × 2,000円' }),
      f('varCost', '変動費（円/個：送料・決済手数料等）', 'number', { group: '価格・原価', money: true }),
      f('varLines', '変動費の内訳（送料・手数料など）', 'lines', { group: '価格・原価', money: true, target: 'varCost' }),
      f('laborCost', '人件費（作業・施工の手間・円/個）', 'number', { group: '価格・原価', money: true }),
      f('laborLines', '人件費の内訳（作業・時間・時給）', 'lines', { group: '価格・原価', money: true, target: 'laborCost', namePh: '品目（例：作業、施工）', help: '例：作業 2人×4時間＝8時間 × 時給2,500円' }),
      f('compPrice', '競合価格（円）', 'number', { group: '価格・原価' }), f('wtp', '支払意思額（円）', 'number', { group: '価格・原価' }),
      T('discount', '割引', { group: '価格・原価' }), T('payment', '支払方法', { group: '価格・原価' }),
      T('priceRationale', '価格設定根拠', { group: '価格・原価', full: true }),
      links('evidence', '根拠リサーチ', ['r-customer', 'r-review', 'r-competitor'], { full: true }),
      ATTACH,
    ],
    list: ['title', 'concept', 'price', 'cost'],
  });
  def('channel', {
    label: 'チャネル',
    fields: [
      f('title', 'チャネル名', 'text', { required: true }), f('targetCustomer', '対象顧客', 'text'),
      T('role', 'チャネルの役割'), f('phase', '購買フェーズ', 'multiselect', { options: O.phase }),
      T('message', '訴求内容'), T('ops', '運用方法'), f('budget', '月間予算（円）', 'number'),
      T('kpi', '目標KPI'), T('reason', '選定理由', { full: true }),
      links('relInitiatives', '関連施策', ['initiative'], { full: true }),
    ],
    list: ['title', 'phase', 'budget', 'kpi'],
  });
  const appealFields = [
    f('title', 'タイトル', 'text', { required: true, full: true }),
    links('persona', 'ターゲット（ペルソナ）', ['persona', 'segment']),
    T('pain', '顧客の悩み'), f('axis', '訴求軸', 'text'), T('hook', 'フック'), f('copy', 'キャッチコピー', 'text', { full: true }),
    T('benefit', 'ベネフィット'), T('rtb', 'RTB（信じる根拠）'), T('offer', 'オファー'), f('cta', 'CTA', 'text'),
  ];
  def('appeal', { label: '訴求', fields: [...appealFields, links('evidence', '根拠（インサイト・リサーチ）', ['r-customer', 'r-review', 'r-ad', 'r-sns'], { full: true })], list: ['title', 'axis', 'copy'] });
  def('content', {
    label: 'コンテンツ企画',
    fields: [
      ...appealFields,
      links('appealRef', '元にした訴求', ['appeal']),
      sel('medium', '媒体', ['Instagram', 'TikTok', 'YouTube', 'X', 'ブログ/SEO', 'LP', 'メール', 'LINE', '広告', 'その他']),
      links('reference', '参考コンテンツ', ['r-sns', 'r-ad', 'r-search']),
      sel('status', '制作進捗', ['企画', '制作中', 'レビュー', '公開済み', '中止']),
      f('publishDate', '公開日', 'date'), T('structure', '構成案', { full: true }),
      T('result', '検証結果', { full: true }),
      ATTACH,
    ],
    list: ['title', 'medium', 'status', 'publishDate'],
  });

  // Operation
  def('kpi', {
    label: '指標', titleField: 'title',
    fields: [
      f('title', '指標名', 'text', { required: true }),
      sel('level', '区分', ['KGI', 'KPI']),
      sel('metricKey', '標準指標（自動計算と連動）', ['（独自指標）', ...Object.keys(M.METRIC_DEFS || {})]),
      T('meaning', '指標の意味'), f('formula', '計算式', 'text'),
      f('unit', '単位', 'text', { help: '円、件、% など' }),
      sel('direction', '良い方向', ['高いほど良い', '低いほど良い']),
      f('target', '目標値', 'number'), f('assumed', '想定値', 'number'), f('actual', '実績値', 'number', { help: '空欄＝未計測（0とは扱いません）' }),
      f('prev', '前期実績', 'number'), f('source', '取得元', 'text'), f('period', '集計期間', 'text', { help: '例：2026-11、2026Q4' }),
      links('relInitiatives', '関連施策', ['initiative'], { full: true }),
    ],
    list: ['title', 'level', 'target', 'actual', 'period'],
  });
  def('initiative', {
    label: '施策', route: 'initiatives',
    fields: [
      f('title', '施策名', 'text', { required: true, full: true, group: '基本' }),
      sel('category', '施策カテゴリー', ['集客', '広告', 'コンテンツ', 'SNS', 'SEO', 'CRM・リピート', '商品改善', '価格', 'セールス', 'ブランド', 'その他'], { group: '基本' }),
      sel('status', 'ステータス', O.initStatus, { group: '基本' }),
      sel('priority', '優先度', O.importance, { group: '基本' }),
      T('purpose', '目的', { group: '目的と根拠' }), T('rationale', '根拠', { group: '目的と根拠' }),
      links('relResearch', '関連リサーチ', ['r-market', 'r-customer', 'r-competitor', 'r-company', 'r-sns', 'r-ad', 'r-review', 'r-search'], { group: '目的と根拠' }),
      f('relAnalysis', '関連分析', 'multiselect', { group: '目的と根拠', options: ANALYSIS_PAGES }),
      links('relStrategy', '関連戦略', ['strategyCandidate', 'segment', 'persona', 'appeal'], { group: '目的と根拠' }),
      links('relIssues', '関連課題', ['issue'], { group: '目的と根拠' }), links('relHypo', '関連仮説', ['hypothesis'], { group: '目的と根拠' }),
      f('targetCustomer', '対象顧客', 'text', { group: '設計' }), sel('phase', '購買フェーズ', O.phase, { group: '設計' }),
      links('kpis', '評価KPI', ['kpi'], { group: '設計' }), T('expected', '期待効果', { group: '設計' }),
      f('budget', '予算（円）', 'number', { group: '設計' }), f('effort', '工数（人日）', 'number', { group: '設計' }),
      f('owner', '担当者', 'member', { group: '設計' }),
      f('start', '開始日', 'date', { group: 'スケジュール' }), f('end', '終了日', 'date', { group: 'スケジュール' }), f('due', '期限', 'date', { group: 'スケジュール' }),
      f('ice', 'ICEスコア', 'ice', { group: '優先順位（ICE）', full: true }),
      T('result', '結果', { group: '振り返り' }), T('review', '振り返り', { group: '振り返り' }),
      ATTACH,
    ],
    list: ['title', 'category', 'status', 'ice', 'owner', 'due'],
  });
  def('task', {
    label: 'タスク', route: 'tasks',
    fields: [
      f('title', 'タスク名', 'text', { required: true, full: true }),
      links('initiative', '関連施策', ['initiative']), sel('status', '状態', O.taskStatus),
      f('owner', '担当者', 'member'),
      f('date', '予定日', 'date', { help: 'カレンダーに表示する日（新しく登録すると今日の日付が入ります。空欄なら期限の日に表示）' }),
      f('due', '期限', 'date'), sel('priority', '優先度', O.importance), T('note', 'メモ', { full: true }),
    ],
    list: ['title', 'status', 'owner', 'date', 'due', 'priority'],
  });
  def('budget', {
    label: '予算項目', route: 'budget',
    fields: [
      f('title', '費目', 'text', { required: true }),
      sel('category', '費用区分', ['広告費', '制作費', 'ツール費', '人件費', '外注費', 'イベント費', 'その他']),
      f('channelName', 'チャネル', 'text'), f('month', '対象月', 'month'),
      f('planned', '予定額（円）', 'number'), f('actual', '実績額（円）', 'number', { help: '空欄＝未確定' }),
      f('inCAC', '顧客獲得費用（CAC）に含める', 'check'),
      links('initiative', '関連施策', ['initiative']), T('note', 'メモ', { full: true }),
    ],
    list: ['title', 'category', 'month', 'planned', 'actual'],
  });

  // Improvement
  def('issue', {
    label: '課題', route: 'issues',
    fields: [
      f('title', '課題名', 'text', { required: true, full: true }),
      T('detail', '課題の内容', { full: true }),
      T('current', '現状', { kind: 'fact' }), T('ideal', '理想'), T('gap', 'GAP'),
      f('foundAt', '発見した日', 'date'), T('evidence', '根拠データ', { kind: 'fact' }),
      T('causes', '原因候補', { kind: 'hypo' }), T('scope', '影響範囲'),
      sel('importance', '重要度', O.importance), sel('urgency', '緊急度', O.importance),
      links('kpis', '関連KPI', ['kpi']), links('relInitiatives', '関連施策', ['initiative']),
      sel('status', 'ステータス', O.issueStatus),
    ],
    list: ['title', 'importance', 'urgency', 'status', 'foundAt'],
  });
  def('hypothesis', {
    label: '仮説', route: 'hypotheses',
    fields: [
      f('title', '仮説名', 'text', { required: true, full: true }),
      links('issue', '関連課題', ['issue']),
      T('facts', '確認できた事実', { kind: 'fact' }), T('cause', '原因の仮説', { kind: 'hypo' }),
      T('basis', '仮説の根拠'), f('confidence', '確信度（1〜5）', 'rating'),
      T('method', '検証方法'), T('needed', '検証に必要な情報'),
      sel('status', '検証状況', O.hypoStatus),
      links('evidence', '根拠リサーチ', ['r-market', 'r-customer', 'r-competitor', 'r-company', 'r-sns', 'r-ad', 'r-review', 'r-search'], { full: true }),
    ],
    list: ['title', 'confidence', 'status', 'updatedAt'],
  });
  def('experiment', {
    label: '検証', route: 'experiments',
    fields: [
      f('title', '検証名', 'text', { required: true, full: true, group: '設計' }),
      T('purpose', '検証目的', { group: '設計' }), links('hypothesis', '検証する仮説', ['hypothesis'], { group: '設計' }),
      links('initiative', '実施施策', ['initiative'], { group: '設計' }),
      T('conditions', '検証条件', { group: '設計' }), T('control', '比較対象', { group: '設計' }),
      f('start', '開始日', 'date', { group: '設計' }), f('end', '終了日', 'date', { group: '設計' }),
      f('requiredN', '必要サンプル数', 'number', { group: '設計', help: '右のABテスト計算機で目安を算出できます' }),
      T('criteria', '成功の判断基準（実施前に決める）', { group: '設計', full: true }),
      f('before', '実施前の数値', 'number', { group: '結果' }), f('after', '実施後の数値', 'number', { group: '結果' }),
      f('sampleN', 'サンプル数', 'number', { group: '結果' }),
      f('ab', 'ABテスト', 'ab', { group: 'ABテスト', full: true }),
      T('result', '検証結果', { group: '結果', kind: 'fact' }), T('learning', '学び', { group: '結果', kind: 'interp' }),
      T('next', '次のアクション', { group: '結果' }), sel('decision', '検証後の判断', O.decision, { group: '結果' }),
    ],
    list: ['title', 'start', 'end', 'decision'],
  });
  def('improvement', {
    label: '改善', route: 'improvements',
    fields: [
      f('title', '改善内容', 'text', { required: true, full: true }), f('date', '実施日', 'date'),
      T('reason', '理由'), T('before', '変更前'), T('after', '変更後'), T('result', '結果'),
      sel('decision', '判断', O.decision),
      links('experiment', '元になった検証', ['experiment']), links('relInitiatives', '関連施策', ['initiative']),
    ],
    list: ['title', 'date', 'decision'],
  });

  // Knowledge
  def('knowledge', {
    label: 'ナレッジ',
    fields: [
      f('title', 'タイトル', 'text', { required: true, full: true }),
      sel('category', 'カテゴリー', ['成功事例', '失敗事例', '顧客インサイト', '市場に関する発見', '競合に関する発見', '戦略ノウハウ', '施策ノウハウ', 'マーケティング理論', 'アイデア']),
      TAGS, T('body', '内容', { full: true }), f('source', '出典', 'text'),
      T('conditions', '適用条件', { help: 'どんな条件で有効か' }), T('cautions', '注意点'),
      links('relInitiatives', '関連施策', ['initiative', 'experiment']),
    ],
    list: ['title', 'category', 'tags', 'updatedAt'],
  });
  def('idea', {
    label: 'アイデア', route: 'ideas',
    fields: [
      f('title', 'アイデア', 'text', { required: true, full: true }), TAGS,
      T('detail', '詳細', { full: true }), T('trigger', 'きっかけ'), T('expected', '期待効果'),
      sel('status', '状態', ['新規', '検討中', '施策化済み', '見送り']),
      links('source', '関連情報', ['r-market', 'r-customer', 'r-competitor', 'r-sns', 'r-ad', 'r-review', 'r-search', 'knowledge']),
    ],
    list: ['title', 'status', 'tags', 'createdAt'],
  });
  def('term', {
    label: '独自用語', route: 'glossary',
    fields: [f('title', '用語', 'text', { required: true }), T('body', '意味', { full: true })],
    list: ['title', 'body'],
  });

  // Data (actuals rows)
  M.ACTUAL_FIELDS = [
    ['period', '期間(YYYY-MM)'], ['channel', 'チャネル'], ['segment', '顧客セグメント'], ['productName', '商品'],
    ['impressions', '表示回数'], ['reach', 'リーチ'], ['clicks', 'クリック数'], ['adCost', '広告費'], ['otherCost', 'その他獲得費用'],
    ['leads', '問い合わせ数'], ['meetings', '商談数'], ['deals', '成約数'], ['newCustomers', '新規顧客数'],
    ['orders', '販売件数'], ['revenue', '売上'], ['adRevenue', '広告経由売上'], ['cogs', '売上原価'], ['fixedCost', '固定費'],
    ['repeatCustomers', 'リピート顧客数'], ['activeCustomers', '期首顧客数'], ['churned', '解約数'],
  ];
  def('actual', { label: '実績データ', route: 'data', titleField: 'period', searchable: false, fields: M.ACTUAL_FIELDS.map(([k, l], i) => f(k, l, i < 4 ? (i === 0 ? 'month' : 'text') : 'number')), list: ['period', 'channel', 'revenue'] });

  // ---------- Competitor benchmark (Google Maps / Instagram numbers over time) ----------
  def('bench', {
    label: 'ベンチマーク対象', route: 'benchmark', titleField: 'name',
    fields: [
      f('name', '名前（店舗名・会社名）', 'text', { required: true, full: true }),
      sel('kind', '区分', ['自社', '競合'], { required: true }),
      f('mapsUrl', 'GoogleマップのURL', 'url', { help: 'Googleマップで店舗を開き「共有」→「リンクをコピー」で取得' }),
      f('igUsername', 'インスタグラムのユーザー名', 'text', { help: '@のあとの英数字（例：shop_tokyo）' }),
      f('website', 'ウェブサイト', 'url'),
      links('competitorRef', '競合リサーチ', ['r-competitor']),
      T('note', 'メモ（強み・特徴など）', { full: true }),
    ],
    list: ['name', 'kind', 'igUsername'],
  });
  M.BENCH_METRICS = [
    ['gRating', 'Googleの評価（★）', 'google', 1], ['gReviews', 'Googleの口コミ件数', 'google', 0],
    ['igFollowers', 'インスタのフォロワー数', 'ig', 0], ['igPosts', 'インスタの投稿数', 'ig', 0],
    ['igAvgLikes', 'インスタの平均いいね数', 'ig', 0], ['igAvgComments', 'インスタの平均コメント数', 'ig', 0],
  ];
  def('benchsnap', {
    label: 'ベンチマークの記録', route: 'benchmark', titleField: 'date', searchable: false,
    fields: [
      links('target', '対象', ['bench'], { required: true }),
      f('date', '記録した日', 'date', { required: true }),
      ...M.BENCH_METRICS.map(([k, l]) => f(k, l, 'number')),
      T('note', 'メモ（キャンペーン中など）', { full: true }),
    ],
    list: ['date', 'target', 'gRating', 'gReviews', 'igFollowers'],
  });

  // ---------- Money & customers ----------
  O.dealStage = ['見込み', '問い合わせ', '商談中', '見積・提案', '成約', 'リピート', '失注'];
  def('plmonth', {
    label: '損益（月）', route: 'pl', titleField: 'month', searchable: false,
    fields: [
      f('month', '対象月', 'month', { required: true }),
      f('salesPlan', '売上（計画）', 'number', { group: '計画' }), f('cogsPlan', '売上原価（計画）', 'number', { group: '計画' }),
      f('adPlan', '広告・販促費（計画）', 'number', { group: '計画' }), f('sgaPlan', 'その他の経費（計画）', 'number', { group: '計画', help: '人件費・家賃・ツール代など' }),
      f('salesAct', '売上（実績）', 'number', { group: '実績' }), f('cogsAct', '売上原価（実績）', 'number', { group: '実績' }),
      f('adAct', '広告・販促費（実績）', 'number', { group: '実績' }), f('sgaAct', 'その他の経費（実績）', 'number', { group: '実績' }),
      T('note', 'メモ', { full: true }),
    ],
    list: ['month', 'salesPlan', 'salesAct'],
  });
  def('cashitem', {
    label: '入出金の予定', route: 'cashflow',
    fields: [
      f('title', '内容', 'text', { required: true, full: true }),
      sel('kind', '区分', ['入金', '出金'], { required: true }),
      f('date', '日付（予定日）', 'date', { required: true }), f('amount', '金額（円）', 'number', { required: true }),
      sel('repeat', 'くり返し', ['なし', '毎月']), f('until', 'くり返しの終わり（月）', 'month', { help: '空欄なら12か月先まで' }),
      sel('status', '状態', ['予定', '確定']),
      sel('category', '分類', ['売上の入金', '借入・出資', 'その他の入金', '仕入・原価', '人件費', '家賃', '広告費', '税金・社会保険', '借入の返済', 'その他の支払']),
      T('note', 'メモ', { full: true }),
    ],
    list: ['date', 'title', 'kind', 'amount', 'repeat', 'status'],
  });
  def('customer', {
    label: '顧客・商談', route: 'customers', titleField: 'name',
    fields: [
      f('name', '顧客名（会社名・氏名）', 'text', { required: true, group: '基本', full: true }),
      f('contactName', '先方の担当者', 'text', { group: '基本' }), f('email', 'メール', 'text', { group: '基本' }), f('phone', '電話', 'text', { group: '基本' }),
      sel('stage', '段階', O.dealStage, { group: '商談' }), f('owner', '担当（自社）', 'member', { group: '商談' }),
      sel('source', 'きっかけ（流入経路）', ['検索', 'SNS', '広告', '紹介', '問い合わせフォーム', 'メール', '展示会・イベント', '店舗', 'その他'], { group: '商談' }),
      f('value', '見込み金額（円）', 'number', { group: '商談' }), f('probability', '受注確度（%）', 'number', { group: '商談' }),
      f('nextAction', '次にやること', 'text', { group: '次の対応' }), f('nextDate', '次の対応日', 'date', { group: '次の対応' }),
      f('firstDate', '最初の接点', 'date', { group: '履歴' }), f('wonDate', '成約日', 'date', { group: '履歴' }),
      f('lastPurchase', '最終購入日', 'date', { group: '履歴' }), f('purchases', '購入回数', 'number', { group: '履歴' }), f('totalSales', '累計購入額（円）', 'number', { group: '履歴' }),
      sel('lostReason', '失注理由', ['価格', 'タイミング', '競合に決定', 'ニーズ不一致', '連絡がとれない', 'その他'], { group: '履歴' }),
      Object.assign({}, TAGS, { group: '基本' }), T('note', 'メモ', { full: true, group: '基本' }), ATTACH,
    ],
    list: ['name', 'stage', 'owner', 'value', 'nextDate'],
  });

  // Business
  M.BUSINESS_FIELDS = [
    f('name', '事業名', 'text', { required: true, group: '基本情報' }),
    T('summary', '事業概要', { group: '基本情報', full: true }),
    f('industry', '業種', 'text', { group: '基本情報', certainty: true }),
    sel('model', 'ビジネスモデル', ['BtoC物販', 'BtoCサービス', 'BtoB', 'サブスクリプション', 'EC', '店舗', 'D2C', 'マッチング/プラットフォーム', 'コンサル/受託', 'その他'], { group: '基本情報', certainty: true }),
    T('offerings', '商品・サービス', { group: '基本情報', certainty: true }),
    sel('phase', '事業フェーズ', ['構想', '立ち上げ準備', 'テスト販売', '成長期', '安定期', '再構築'], { group: '基本情報' }),
    sel('mode', '運用モード', ['build', 'operate'], { group: '基本情報', labels: { build: '戦略構築モード（実績なし・新規）', operate: '運用改善モード（運営中）' } }),
    f('area', '販売エリア', 'text', { group: '基本情報', certainty: true }),
    // money:true → shown together as the お金の計算 card (js/money.js UI.moneyCard), not as separate fields
    f('priceUnit', '販売単位', 'text', { group: '収益構造', money: true, placeholder: '例：1件、1個、1回、1ヶ月' }),
    f('price', '販売価格（平均単価・1販売単位あたり・円）', 'number', { group: '収益構造', money: true, certainty: true, help: '下の「販売価格の内訳」を入れると、合計が自動で入ります' }),
    f('priceLines', '販売価格の内訳（品目・数量・単位・単価）', 'lines', { group: '収益構造', money: true, target: 'price', namePh: '品目（例：本体、オプション）' }),
    f('cost', '原価（1販売単位あたり・円）', 'number', { group: '収益構造', money: true, certainty: true, help: '下の「原価の内訳」を入れると、合計が自動で入ります' }),
    f('costLines', '原価の内訳（品目・数量・単位・単価）', 'lines', { group: '収益構造', money: true, target: 'cost', namePh: '品目（例：材料A、包装材、作業）', help: '例：材料A 0.5kg × 1,200円、包装材 1枚 × 30円、作業 0.5時間 × 2,000円' }),
    f('varCost', '変動費（円/件）', 'number', { group: '収益構造', money: true, certainty: true }),
    f('varLines', '変動費の内訳（送料・手数料など）', 'lines', { group: '収益構造', money: true, target: 'varCost' }),
    f('laborCost', '人件費（作業・施工の手間・円/件）', 'number', { group: '収益構造', money: true, certainty: true }),
    f('laborLines', '人件費の内訳（作業・時間・時給）', 'lines', { group: '収益構造', money: true, target: 'laborCost', namePh: '品目（例：作業、施工）', help: '例：作業 2人×4時間＝8時間 × 時給2,500円' }),
    f('fixedCost', '固定費（円/月）', 'number', { group: '収益構造', money: true, certainty: true }),
    f('fixedLines', '固定費の内訳（項目・金額/月）', 'lines', { group: '収益構造', money: true, target: 'fixedCost' }),
    f('grossMargin', '粗利率（自動計算）', 'computed', { group: '収益構造', money: true, compute: 'bizMargin' }),
    T('resources', '経営資源', { group: '経営資源', certainty: true }),
    f('staff', '人員', 'text', { group: '経営資源', certainty: true }),
    f('capacity', '供給能力（件/月）', 'number', { group: '経営資源', certainty: true }),
    f('salesTarget', '月間売上目標（円）', 'number', { group: '目標', certainty: true }),
    f('profitTarget', '月間利益目標（円）', 'number', { group: '目標', certainty: true }),
    f('mktBudget', 'マーケティング予算（円/月）', 'number', { group: '目標', certainty: true }),
    f('deadline', '目標達成期限', 'date', { group: '目標', certainty: true }),
    T('constraints', '制約条件', { group: '目標', full: true, certainty: true }),
    T('memo', 'メモ', { group: '目標', full: true }),
  ];

  // Doc-based route registry (singleton analysis/strategy docs)
  M.RESEARCH_TYPES = ['r-market', 'r-customer', 'r-competitor', 'r-company', 'r-sns', 'r-ad', 'r-review', 'r-search'];
})(window.MOS);
