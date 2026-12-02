/* Marketing OS — home dashboard, next-action engine, business management */
'use strict';
(function (M) {
  const { h, U, Store: S, UI } = M;
  const C = M.Calc;

  // ---------- Workflow phases ----------
  M.PHASES = [
    ['事業・目標設定', 'business', () => { const d = S.currentBiz()?.data || {}; return !!(d.name && d.price != null && d.salesTarget != null); }],
    ['リサーチ', 'research', () => M.RESEARCH_TYPES.filter(t => S.list(t).length).length >= 3],
    ['分析', 'analysis', () => ['pest', 'fiveforces', 'threec', 'swot', 'vrio', 'needs', 'insight'].some(k => S.hasDoc(k) && M.countFrameworkItems(S.doc(k)) >= 3)],
    ['戦略設計', 'summary', () => !!(S.hasDoc('summary') && S.doc('summary').target)],
    ['施策設計', 'p4c', () => S.list('product').length > 0 || S.list('appeal').length > 0 || S.list('channel').length > 0],
    ['数値・KPI設計', 'kpi', () => S.list('kpi').some(k => k.data.target != null)],
    ['実行管理', 'initiatives', () => S.list('initiative').some(i => ['実行中', '検証中', '完了'].includes(i.data.status))],
    ['データ分析', 'data', () => S.list('actual').length > 0],
    ['課題発見', 'issues', () => S.list('issue').length > 0],
    ['仮説検証', 'experiments', () => S.list('experiment').length > 0],
    ['改善', 'improvements', () => S.list('improvement').length > 0],
    ['ナレッジ蓄積', 'knowledge', () => S.list('knowledge').length > 0],
  ];
  M.phaseStatus = () => { const st = M.PHASES.map(p => p[2]()); const cur = st.findIndex(x => !x); return { st, cur: cur === -1 ? M.PHASES.length - 1 : cur }; };

  // ---------- Next action engine ----------
  M.suggestions = () => {
    const biz = S.currentBiz(); if (!biz) return [];
    const d = biz.data, mode = d.mode || 'build', out = [];
    const add = (pri, level, text, why, link, linkLabel, related) => out.push({ pri, level, text, why, link, linkLabel, related });
    const cust = S.list('r-customer'), comp = S.list('r-competitor'), segs = S.list('segment'), inits = S.list('initiative'), kpis = S.list('kpi'), acts = S.list('actual');
    const allRes = M.RESEARCH_TYPES.flatMap(t => S.list(t));

    if (d.price == null || d.cost == null) add(9, 'warn', '販売価格・原価が未入力です。', '利益計算・価格設計・KPI逆算の前提になります。', '#/business', '事業管理へ');
    const certFields = M.BUSINESS_FIELDS.filter(f => f.certainty && !U.isBlank(d[f.key]));
    const unconf = certFields.filter(f => (d[f.key + '__c'] || '未確定') === '未確定');
    if (certFields.length && unconf.length / certFields.length > 0.6) add(3, 'info', '事業情報の多くが「未確定」です（' + unconf.length + '項目）。', '前提が固まっていないと、戦略や数値計画の根拠が弱くなります。仮設定でも状態を更新しましょう。', '#/business', '事業管理へ');
    if (!cust.length) add(10, 'warn', '顧客リサーチがまだありません。', '誰が・なぜ買うのかが分からないと、すべての戦略が推測になります。まず3〜5人の顧客（候補）に話を聞きましょう。', '#/r-customer?new=1', '顧客リサーチを始める');
    else if (!cust.some(r => r.data.motive)) add(8, 'warn', '顧客の購入動機に関する情報が不足しています。', '顧客リサーチ ' + cust.length + '件のうち「購入動機」の記入がありません。訴求設計の根拠になります。', '#/r-customer', '顧客リサーチへ');
    if (!comp.length && allRes.length >= 2) add(7, 'warn', '競合リサーチがまだありません。', '顧客は必ず他の選択肢と比較します。主要な競合を3社登録しましょう。', '#/r-competitor?new=1', '競合を登録');
    const noPrice = comp.filter(r => r.data.price == null);
    if (comp.length && noPrice.length) add(6, 'info', '競合の価格帯を追加調査しましょう（' + noPrice.length + '社が未入力）。', '価格設計とポジショニングの判断材料になります。', '#/r-competitor', '競合リサーチへ', noPrice.map(r => r.id));
    const hypoOnly = allRes.filter(r => U.isBlank(r.data.facts) && U.isBlank(r.data.numbers) && U.isBlank(r.data.voices) && !U.isBlank(r.data.hypothesis));
    if (hypoOnly.length) add(5, 'info', '事実の記録がなく仮説だけのリサーチが ' + hypoOnly.length + ' 件あります。', '仮説を戦略の根拠にする前に、事実（出典・数値・発言）で裏付けを取りましょう。', '#/research', 'リサーチ概要へ', hypoOnly.map(r => r.id));
    if (allRes.length >= 5 && !(S.hasDoc('swot') && M.countFrameworkItems(S.doc('swot')))) add(6, 'info', 'リサーチが ' + allRes.length + ' 件たまりました。SWOT分析で整理しましょう。', '事実を構造化することで、戦略の方向性が見えてきます。', '#/swot', 'SWOT分析へ');
    const mains = segs.filter(s => s.data.decision === 'メインターゲット');
    const tg = S.hasDoc('targeting') ? S.doc('targeting') : null;
    if (mains.length && !(tg && tg.decisionNote) && !mains.some(s => (s.data.evidence || []).length)) add(7, 'warn', 'ターゲットの選定根拠を明確にしましょう。', 'メインターゲットが決まっていますが、根拠リサーチや選定理由が記録されていません。', '#/stp', 'STP戦略へ');
    if (segs.length && !mains.length) add(5, 'info', 'セグメントはありますが、メインターゲットが決まっていません。', 'ターゲット評価マトリクスで比較し、判断を記録しましょう。', '#/stp', 'STP戦略へ');
    const adopted = S.list('strategyCandidate').filter(c => c.data.status === '採用');
    const hasSummary = S.hasDoc('summary') && S.doc('summary').target;
    if ((adopted.length || hasSummary) && !inits.some(i => (i.data.relStrategy || []).length)) add(8, 'warn', '戦略に対応する施策が登録されていません。', '戦略を実行に移すため、施策を作成し「関連戦略」を紐付けましょう。', '#/initiatives?new=1', '施策を作成');
    kpis.forEach(k => {
      const lower = k.data.direction === '低いほど良い';
      let actual = U.num(k.data.actual);
      if (actual == null && k.data.metricKey && acts.length) { const last = [...new Set(acts.map(a => a.data.period))].sort().pop(); actual = C.metric(k.data.metricKey, C.aggregate(acts.filter(a => a.data.period === last))); }
      const ach = C.achievement(actual, k.data.target, lower);
      if (ach != null && ach < 80) add(9, 'bad', k.data.title + 'が目標を下回っています（達成率 ' + U.pct(ach, 0) + '）。', '目標との差を課題として登録し、原因の仮説を立てましょう。', '#/kpi', 'KPI管理へ', [k.id]);
    });
    const exps = S.list('experiment').filter(e => !e.data.decision);
    const lacking = exps.filter(e => e.data.sampleN == null && !(e.data.ab && e.data.ab.nA != null) && e.data.after == null);
    if (lacking.length) add(6, 'info', '検証に必要なデータが不足しています（' + lacking.length + '件）。', '実施後の数値・サンプル数を記録すると、判断ができるようになります。', '#/experiments', '仮説検証へ', lacking.map(r => r.id));
    const hyps = S.list('hypothesis').filter(x => ['未検証', '検証準備中', undefined, null, ''].includes(x.data.status));
    const hypNoExp = hyps.filter(x => !S.list('experiment').some(e => (e.data.hypothesis || []).includes(x.id)));
    if (hypNoExp.length) add(5, 'info', '検証計画のない仮説が ' + hypNoExp.length + ' 件あります。', '仮説は検証して初めて学びになります。', '#/hypotheses', '仮説管理へ', hypNoExp.map(r => r.id));
    const issuesNoHyp = S.list('issue').filter(i => i.data.status !== '解決' && !S.list('hypothesis').some(x => (x.data.issue || []).includes(i.id)));
    if (issuesNoHyp.length) add(6, 'info', '原因の仮説が立っていない課題が ' + issuesNoHyp.length + ' 件あります。', '課題 → 仮説 → 検証 の流れで解決に向かいます。', '#/issues', '課題管理へ', issuesNoHyp.map(r => r.id));
    const overdue = S.list('task').filter(r => r.data.due && r.data.due < U.today() && r.data.status !== '完了');
    if (overdue.length) add(8, 'bad', '期限切れのタスクが ' + overdue.length + ' 件あります。', '期限を見直すか、完了にしましょう。', '#/tasks', 'タスク管理へ', overdue.map(r => r.id));
    if (mode === 'operate' && !acts.length) add(10, 'warn', '実績データが入力されていません。', '運用改善モードでは、実績データが分析・課題発見の出発点です。', '#/data', 'データ分析へ');
    if (!kpis.length && (mode === 'operate' || hasSummary)) add(7, 'info', 'KPIが設定されていません。', '目標から逆算してKPIを設定すると、進捗を数値で管理できます。', '#/simulator', 'シミュレーターへ');
    const pubNoRes = S.list('content').filter(c => c.data.status === '公開済み' && !c.data.result);
    if (pubNoRes.length) add(4, 'info', '公開済みで結果が未記録のコンテンツが ' + pubNoRes.length + ' 件あります。', '結果を記録して、次の企画の根拠にしましょう。', '#/content', 'コンテンツ企画へ', pubNoRes.map(r => r.id));
    const doneExpNoKnow = S.list('experiment').filter(e => e.data.decision && !S.list('knowledge').some(k => (k.data.relInitiatives || []).includes(e.id)));
    if (doneExpNoKnow.length) add(4, 'info', '判断済みの検証がナレッジ化されていません（' + doneExpNoKnow.length + '件）。', '成功も失敗も、次の意思決定の資産になります。', '#/experiments', '仮説検証へ', doneExpNoKnow.map(r => r.id));
    // mode weighting
    out.forEach(s => { if (mode === 'operate' && /KPI|実績|課題|仮説|検証|期限/.test(s.text)) s.pri += 2; if (mode === 'build' && /リサーチ|顧客|競合|ターゲット|SWOT|戦略/.test(s.text)) s.pri += 2; });
    return out.sort((a, b) => b.pri - a.pri);
  };

  const suggCard = (s) => h('div.sugg' + (s.level === 'bad' ? '.bad' : s.level === 'info' ? '.info' : ''),
    h('div', h('b', s.text)), h('div.why', '理由：' + s.why),
    s.related?.length ? h('div.small', '関連：', s.related.slice(0, 4).map(id => h('span', UI.recordLink(id), ' '))) : null,
    h('a.small', { href: s.link }, s.linkLabel + ' →'));

  // ---------- Onboarding ----------
  function onboarding() {
    const name = h('input', { type: 'text', placeholder: '例：オンライン英会話スクール' });
    const mode = h('select', h('option', { value: 'build' }, '戦略構築モード（新規事業・実績なし）'), h('option', { value: 'operate' }, '運用改善モード（すでに運営中）'));
    const team = !!M.Cloud?.enabled?.();
    let busy = false;
    const createBtn = h('button.btn.primary', { type: 'button' }, '事業を作成して始める');
    const create = () => {
      if (busy) return; // a double click must not make two businesses
      if (!name.value.trim()) return M.toast('事業名を入力してください');
      busy = true; createBtn.disabled = true; createBtn.textContent = '作成しています…';
      try { S.createBiz({ name: name.value.trim(), mode: mode.value }); M.go('#/business'); }
      catch (e) { busy = false; createBtn.disabled = false; createBtn.textContent = '事業を作成して始める'; M.toast(e.message || '作成できませんでした'); }
    };
    createBtn.addEventListener('click', create);
    return h('div', { style: { maxWidth: '720px', margin: '40px auto' } },
      h('div.card', h('h1', 'Marketing OS へようこそ'), h('p.sub', 'マーケティングを、感覚ではなく仕組みで回す。'),
        h('p', 'リサーチ → 分析 → 戦略 → 施策 → 数値 → 実行 → 検証 → 改善 → ナレッジ の流れで、根拠のあるマーケティングを組み立てます。まず事業を1つ登録しましょう。'),
        h('div.field', h('label.fl', '事業名'), name), h('div.field', h('label.fl', '運用モード'), mode, h('div.help', 'あとから変更できます。事業ごとに選べます。')),
        // in a team the sample business would be shared with every member, so it is offered only when working alone
        h('div.row', createBtn, team ? null : h('button.btn', { on: { click: () => M.loadSample() } }, 'サンプル事業で試す'))),
      h('div.card', { style: { marginTop: '16px' } }, h('h3', 'データの保存について'), team
        ? h('p.small', '登録したデータは組織のメンバー全員で共有されます。あわせてこの端末にも保存されるため、電波が届かない所でも見たり入力したりでき、つながったときに自動で反映されます。')
        : h('p.small', 'データはこの端末のブラウザ内に保存されます。「設定」でGoogleドライブとの同期を接続した場合は、あなた自身のGoogleドライブにも保存され、PCとスマホでデータがそろいます。ブラウザのデータを削除すると消えるため、同期を使わない場合は「設定」から定期的にバックアップ（JSON）を保存してください。')));
  }

  // ---------- Home ----------
  M.route('home', () => {
    const biz = S.currentBiz(); if (!biz) return onboarding();
    const d = biz.data, mode = d.mode || 'build';
    const { st, cur } = M.phaseStatus();
    const acts = S.list('actual');
    const periods = [...new Set(acts.map(a => a.data.period).filter(Boolean))].sort();
    const lastP = periods[periods.length - 1];
    const agg = lastP ? C.aggregate(acts.filter(a => a.data.period === lastP)) : null;
    const rev = agg ? C.metric('revenue', agg) : null, prof = agg ? C.metric('opProfit', agg) : null, gp = agg ? C.metric('grossProfit', agg) : null;
    const kpis = S.list('kpi');
    const achOf = (k) => { let a = U.num(k.data.actual); if (a == null && k.data.metricKey && agg) a = C.metric(k.data.metricKey, agg); return C.achievement(a, k.data.target, k.data.direction === '低いほど良い'); };
    const avg = (arr) => { const v = arr.filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const kgiAch = avg(kpis.filter(k => k.data.level === 'KGI').map(achOf)), kpiAch = avg(kpis.filter(k => k.data.level !== 'KGI').map(achOf));
    const salesAch = C.achievement(rev, d.salesTarget);
    const buildSteps = M.PHASES.slice(0, 6); const buildDone = st.slice(0, 6).filter(Boolean).length;
    const sugg = M.suggestions();
    const issues = S.list('issue').filter(i => i.data.status !== '解決').sort((a, b) => (['高', '中', '低'].indexOf(a.data.importance) + ['高', '中', '低'].indexOf(a.data.urgency)) - (['高', '中', '低'].indexOf(b.data.importance) + ['高', '中', '低'].indexOf(b.data.urgency)));
    const inits = S.list('initiative').filter(i => ['準備中', '実行中', '検証中'].includes(i.data.status));
    const hyps = S.list('hypothesis').filter(x => ['未検証', '検証準備中', '検証中', undefined, null, ''].includes(x.data.status));
    const allRes = M.RESEARCH_TYPES.map(t => [t, S.list(t)]);

    // top row: big number tiles (counts of registered items; money/rates are "—" when not measured, never 0)
    const today = U.today();
    const tasks = S.list('task'), openTasks = tasks.filter(t => t.data.status !== '完了');
    const dueToday = openTasks.filter(t => t.data.due === today);
    const overdue = [...openTasks, ...S.list('initiative').filter(i => !['完了', '中止', '保留'].includes(i.data.status))].filter(r => r.data.due && r.data.due < today);
    const tiles = h('div.kpi-row',
      UI.kpiTile({ label: '今日が期限のタスク', icon: '📅', value: dueToday.length, unit: '件', tone: 'blue', href: '#/tasks', linkLabel: 'タスク管理へ',
        sub: tasks.length ? '未完了のタスク 全' + openTasks.length + '件' : 'タスクはまだ登録されていません' }),
      UI.kpiTile({ label: '期限切れ', icon: '⏰', value: overdue.length, unit: '件', tone: overdue.length ? 'red' : 'green', href: '#/tasks', linkLabel: 'タスク管理へ',
        sub: overdue.length ? 'タスク・施策の期限を見直しましょう' : '期限切れはありません' }),
      UI.kpiTile({ label: '進行中の施策', icon: '🚀', value: inits.length, unit: '件', tone: 'blue', href: '#/initiatives', linkLabel: '施策管理へ', sub: '準備中・実行中・検証中' }),
      UI.kpiTile({ label: '月間売上' + (lastP ? '（' + lastP + '）' : ''), icon: '💴', value: rev == null ? null : U.yen(rev), tone: 'green', href: '#/data', linkLabel: 'データ分析へ', progress: salesAch,
        sub: rev == null ? '実績が未計測です' : d.salesTarget != null ? '目標 ' + U.yen(U.num(d.salesTarget)) + (salesAch != null ? '・達成率 ' + U.pct(salesAch, 0) : '') : '目標未設定' }));
    const numbers = h('div.kpi-row.kpi-row-3',
      UI.kpiTile({ label: '月間利益（営業利益）', value: prof == null ? (gp == null ? null : '粗利 ' + U.yen(gp)) : U.yen(prof), href: '#/data', linkLabel: 'データ分析へ',
        sub: prof == null && gp == null ? '未計測' : prof == null ? '固定費・広告費が未入力のため粗利を表示' : (d.profitTarget != null ? '目標 ' + U.yen(U.num(d.profitTarget)) : '目標未設定') }),
      UI.kpiTile({ label: 'KGI達成率', value: kgiAch == null ? null : U.pct(kgiAch, 0), progress: kgiAch, href: '#/kpi', linkLabel: 'KGI・KPI管理へ', sub: kpis.some(k => k.data.level === 'KGI') ? (kgiAch == null ? '未計測' : 'KGIの平均') : 'KGI未設定' }),
      UI.kpiTile({ label: 'KPI達成率', value: kpiAch == null ? null : U.pct(kpiAch, 0), progress: kpiAch, href: '#/kpi', linkLabel: 'KGI・KPI管理へ', sub: kpis.length ? (kpiAch == null ? '未計測' : 'KPIの平均（計測済みのみ）') : 'KPI未設定' }));
    const progress = h('div.card', h('div.card-head', h('h2', '戦略構築の進捗'), h('span.small.muted', buildDone + ' / ' + buildSteps.length)),
      h('div.progress', { style: { marginBottom: '10px' } }, h('div', { style: { width: buildDone / buildSteps.length * 100 + '%' } })),
      h('div.grid.g3', buildSteps.map(([l, r], i) => h('a.small', { href: '#/' + r }, st[i] ? '✅ ' : '⬜ ', l))),
      h('div.divider'), h('h3', 'リサーチの進捗（件数）'),
      M.Charts.hbar(allRes.map(([t, rs]) => ({ label: M.ROUTE_LABEL[t].replace('リサーチ', ''), value: rs.length, note: rs.length ? '（完了' + rs.filter(r => r.data.progress === '完了').length + '）' : '', color: rs.length ? null : '#CBD5E1' })), { fmt: v => v + '件' }));
    const trendCard = periods.length ? h('div.card', h('div.card-head', h('h2', '売上・利益の推移'), h('a.small', { href: '#/data' }, 'データ分析へ')),
      M.Charts.line(periods.slice(-12), [
        { name: '売上', values: periods.slice(-12).map(p => C.metric('revenue', C.aggregate(acts.filter(a => a.data.period === p)))) },
        { name: '営業利益', values: periods.slice(-12).map(p => C.metric('opProfit', C.aggregate(acts.filter(a => a.data.period === p)))) },
        ...(d.salesTarget != null ? [{ name: '売上目標', values: periods.slice(-12).map(() => U.num(d.salesTarget)), dashed: true, color: '#94A3B8' }] : [])], { height: 200 }))
      : h('div.card', h('h2', '売上・利益の推移'), h('p.muted.small', '実績が未計測です。データ分析で月次の実績を入力すると、ここにグラフが表示されます（架空の数字は表示しません）。'), h('a.btn.sm', { href: '#/data' }, '実績を入力する'));
    const kpiWithTarget = kpis.filter(k => U.num(k.data.target) != null);
    const kpiCard = h('div.card', h('div.card-head', h('h2', 'KPIの達成率'), h('a.small', { href: '#/kpi' }, 'KPI管理へ')),
      kpiWithTarget.length ? M.Charts.hbar(kpiWithTarget.map(k => { const a = achOf(k); return { label: (k.data.level === 'KGI' ? '【KGI】' : '') + k.data.title, value: a, color: UI.rateColor(a) }; }), { max: 150, fmt: v => U.pct(v, 0), ref: 100, refLabel: '目標（100%）' })
        : h('p.muted.small', '目標値のあるKPIがまだありません。'));
    const nextCard = h('div.card', h('div.card-head', h('h2', '次に取り組むべきこと'), h('span.small.muted', '登録情報から自動判定')),
      sugg.length ? h('div', sugg.slice(0, 6).map(suggCard), sugg.length > 6 ? h('details', h('summary.small', '他 ' + (sugg.length - 6) + ' 件'), sugg.slice(6).map(suggCard)) : null) : h('p.muted', '現時点で緊急の提案はありません。ワークフローの次の工程に進みましょう。'));
    const issuesCard = h('div.card', h('div.card-head', h('h2', '今週の重要課題'), h('a.small', { href: '#/issues' }, 'すべて')), issues.length ? h('div.list', issues.slice(0, 5).map(i => h('div.list-item', h('div.grow', UI.recordLink(i.id)), UI.statusBadge(i.data.importance), UI.statusBadge(i.data.status)))) : h('p.muted.small', '未解決の課題はありません。'));
    const initCard = h('div.card', h('div.card-head', h('h2', '進行中の施策'), h('a.small', { href: '#/initiatives' }, 'すべて')), inits.length ? h('div.list', inits.slice(0, 6).map(i => h('div.list-item', h('div.grow', UI.recordLink(i.id), i.data.owner || i.data.due ? h('div.small.row.item-meta', i.data.owner ? UI.person(i.data.owner) : null, i.data.due ? h('span', '期限 ', UI.dateCell(i.data.due, { due: true, rec: i })) : null) : null), UI.statusBadge(i.data.status)))) : h('p.muted.small', '進行中の施策はありません。'));
    const hypCard = h('div.card', h('div.card-head', h('h2', '未検証の仮説'), h('a.small', { href: '#/hypotheses' }, 'すべて')), hyps.length ? h('div.list', hyps.slice(0, 5).map(x => h('div.list-item', h('div.grow', UI.recordLink(x.id)), x.data.confidence ? h('span.small', '確信度' + x.data.confidence) : null))) : h('p.muted.small', '未検証の仮説はありません。'));
    const actCard = h('div.card', h('h2', '直近の活動履歴'), S.activity(8).length ? h('div.list', S.activity(8).map(a => h('div.list-item', h('span.small.muted', { style: { width: '120px', flexShrink: 0 } }, U.dt(a.at)), h('div.grow.small', a.link ? h('a', { href: a.link }, a.text) : a.text)))) : h('p.muted.small', 'まだ活動がありません。'));

    const modeSel = h('select', { style: { width: 'auto' } }, h('option', { value: 'build', selected: mode === 'build' }, '戦略構築モード'), h('option', { value: 'operate', selected: mode === 'operate' }, '運用改善モード'));
    modeSel.addEventListener('change', () => { S.updateBiz(biz.id, { mode: modeSel.value }); S.log('運用モードを「' + modeSel.selectedOptions[0].text + '」に変更'); M.render(); });
    const phaseBar = h('div.card', h('div.card-head', h('h2', '現在のマーケティングフェーズ：' + M.PHASES[cur][0]), h('div.row', h('span.small.muted', '運用モード'), modeSel)),
      h('div.stepper', M.PHASES.map(([l, r], i) => h('a.step' + (i === cur ? '.current' : st[i] ? '.done' : ''), { href: '#/' + r, title: st[i] ? '完了' : '未完了' }, l))),
      h('p.small.muted', { style: { marginTop: '6px', marginBottom: 0 } }, '順番は強制されません。必要に応じて前の工程に戻れます。　', h('a', { href: '#/flow?more=1' }, '進め方の全体図を見る →')));

    const body = mode === 'build'
      ? [phaseBar, h('div.grid.g2', { style: { marginTop: '16px' } }, nextCard, progress), h('div.grid.g3', { style: { marginTop: '16px' } }, hypCard, initCard, issuesCard), h('div', { style: { marginTop: '16px' } }, numbers), h('div.grid.g2', { style: { marginTop: '16px' } }, trendCard, kpiCard), h('div', { style: { marginTop: '16px' } }, actCard)]
      : [phaseBar, h('div', { style: { marginTop: '16px' } }, numbers), h('div.grid.g2', { style: { marginTop: '16px' } }, trendCard, kpiCard), h('div.grid.g2', { style: { marginTop: '16px' } }, nextCard, issuesCard), h('div.grid.g3', { style: { marginTop: '16px' } }, initCard, hypCard, actCard), h('div', { style: { marginTop: '16px' } }, progress)];
    return h('div', UI.pageHead(d.name || '事業', (mode === 'build' ? '戦略構築モード：調査・分析・戦略の進捗を優先表示' : '運用改善モード：実績・KPI・課題を優先表示') + (lastP ? '　｜ 実績データ最新：' + lastP : '　｜ 実績データ：未計測')),
      d.isSample ? h('div.sugg.info', '🧪 これはサンプル事業です。数値はすべて架空の入力例で、実在のデータではありません。', h('div', h('a', { href: '#/business' }, '不要になったら事業管理から削除できます →'))) : null,
      tiles, M.StrategyMap ? M.StrategyMap.homeCard() : null, UI.guide('home'), M.Team ? M.Team.myWorkCard() : null, ...body);
  });

  // ---------- Marketing flow (order of work) ----------
  // since 2026-12-02 the "flow" route shows the strategy map (js/views-strategy-map.js); this older map and
  // the 12 steps stay available there, inside the collapsed "詳しく分析する" section
  M.flowLegacy = () => {
    const biz = S.currentBiz();
    const ps = biz ? M.phaseStatus() : { st: [], cur: 0 };
    const mode = biz?.data.mode || 'build';
    const focus = mode === 'operate' ? [7, 8, 9, 10, 11] : [0, 1, 2, 3, 4, 5];
    const card = (s, i) => {
      const done = ps.st[i], cur = biz && ps.cur === i;
      return h('div.flow-card' + (done ? '.done' : '') + (cur ? '.cur' : ''),
        h('div.row', { style: { justifyContent: 'space-between', flexWrap: 'nowrap' } },
          h('span.flow-num', s.n), cur ? UI.badge('今ここ', 'info') : done ? UI.badge('✓ 完了の目安', 'ok') : (focus.includes(i) ? UI.badge(mode === 'operate' ? '運用改善で重点' : '戦略構築で重点') : null)),
        h('h3', { style: { margin: '8px 0 4px' } }, s.icon + ' ' + s.title),
        h('p.small', { style: { margin: '0 0 6px', color: 'var(--text-2)' } }, s.desc),
        h('div.small', h('b', 'できあがるもの：'), s.out),
        h('div.row', { style: { marginTop: '8px', gap: '4px' } }, s.pages.filter(p => M.ROUTE_LABEL[p]).map((p, k) => h('a.btn.sm' + (k === 0 && cur ? '.primary' : ''), { href: '#/' + p }, M.ROUTE_LABEL[p]))));
    };
    const rows = [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11]];
    const titles = ['戦略フェーズ（目標設定〜戦略策定）', '実行フェーズ（設計〜実行）', '改善フェーズ（分析〜ナレッジ化）'];
    return h('div', h('h2', 'マーケティングマップ'), h('p.small.muted', 'マーケティング全体の地図です。押すとそのページに移ります。左から右へ進め、最後まで行ったら最初に戻って繰り返します。'),
      M.Team ? M.Team.mapView(ps) : null,
      h('h2', { style: { marginTop: '24px' } }, '12のステップ（詳しい進め方）'),
      biz ? h('div.sugg.info', '現在：', h('b', 'STEP ' + M.FLOW[ps.cur].n + '「' + M.FLOW[ps.cur].title + '」'), '　（' + ps.st.filter(Boolean).length + ' / 12 ステップが完了の目安を満たしています）',
        h('div', h('a', { href: '#/' + M.FLOW[ps.cur].pages[0] }, 'このステップを始める →'))) : h('div.sugg', '事業を登録すると、進み具合が表示されます。', h('a', { href: '#/home' }, ' 事業を作成する →')),
      rows.map((r, ri) => h('div', { style: { marginTop: '18px' } },
        h('h2', { style: { marginBottom: '8px' } }, (ri + 1) + '. ' + titles[ri]),
        h('div.flow-row', r.map((i, k) => [card(M.FLOW[i], i), k < r.length - 1 ? h('div.flow-arrow', { 'aria-hidden': 'true' }, '→') : null])),
        ri < rows.length - 1 ? h('div.flow-down', { 'aria-hidden': 'true' }, '↓') : h('div.flow-down', '↺ STEP 1 に戻って、次のサイクルへ'))),
      h('div.card', { style: { marginTop: '18px' } }, h('h2', '運用モードとの関係'),
        h('p', h('b', '戦略構築モード（新規・実績なし）：'), 'STEP 1〜6 を中心に。調べて、狙いを決めて、数値の仮説を立て、小さくテスト販売します。'),
        h('p', h('b', '運用改善モード（すでに運営中）：'), 'STEP 8〜12 を中心に。実績から課題を見つけ、仮説を検証して改善します。戦略がぶれてきたら STEP 2〜4 に戻ります。'),
        biz ? h('a.btn', { href: '#/home' }, '運用モードはホームで変更できます') : null));
  };

  // ---------- Business management ----------
  M.route('business', () => {
    const list = S.businesses();
    const biz = S.currentBiz();
    if (!biz) return onboarding();
    const form = UI.form(M.BUSINESS_FIELDS, biz.data, { type: 'business', certainty: true, onChange: U.debounce((data) => { S.updateBiz(biz.id, data, { quiet: true }); }, 400) });
    const counts = (id) => S.state().records.filter(r => r.bizId === id).length;
    return h('div', UI.pageHead('事業管理', '事業ごとにリサーチ・分析・戦略・施策・数値を分けて管理します。各項目は「未確定 / 仮設定 / 確定」を区別できます。', [
      h('button.btn.primary', { on: { click: async () => { const n = await M.prompt('新しい事業', '事業名'); if (n) { S.createBiz({ name: n }); M.render(); } } } }, '＋ 事業を追加')]), UI.guide('business'),
      h('div.card', { style: { marginBottom: '14px' } }, h('h2', '事業一覧'), h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '事業名'), h('th', 'モード'), h('th', 'フェーズ'), h('th.num', '登録データ'), h('th', '更新日'), h('th', ''))),
        h('tbody', list.map(b => h('tr', h('td', b.id === biz.id ? h('b', b.data.name + '（選択中）') : b.data.name, b.data.isSample ? h('span', ' ', UI.badge('サンプル', 'warn')) : null), h('td', b.data.mode === 'operate' ? '運用改善' : '戦略構築'), h('td', b.data.phase || '—'), h('td.num', counts(b.id)), h('td.small.muted', U.date(b.updatedAt)),
          h('td', h('div.row', b.id !== biz.id ? h('button.btn.sm', { on: { click: () => { S.setCurrentBiz(b.id); M.render(); } } }, '切り替え') : null,
            h('button.btn.sm.danger', { on: { click: async () => { if (await M.confirm('事業「' + b.data.name + '」と、その事業のすべてのデータ（' + counts(b.id) + '件・添付ファイル含む）を完全に削除します。\nこの操作は取り消せません。事前に設定からバックアップを取ることをおすすめします。', '完全に削除', true)) { S.removeBiz(b.id); M.toast('削除しました'); M.render(); } } } }, '削除'))))))))),
      h('div.card', h('div.card-head', h('h2', '事業情報：' + (biz.data.name || '')), h('span.small.muted', '入力内容は自動保存されます')), form.el));
  });

  // ---------- Sample data ----------
  M.loadSample = async () => {
    const b = S.createBiz({ name: '【サンプル】時短ミールキット宅配', isSample: true, mode: 'operate', summary: '共働き家庭向けに、下処理済みで15分で作れる国産食材のミールキットを定期宅配する。', industry: '食品EC', industry__c: '確定', model: 'サブスクリプション', model__c: '確定', offerings: '2人前×3食セット（週1回配送）', phase: 'テスト販売', area: '首都圏', price: 5980, price__c: '確定', cost: 3200, cost__c: '仮設定', varCost: 600, varCost__c: '仮設定', fixedCost: 450000, fixedCost__c: '仮設定', capacity: 400, salesTarget: 2400000, salesTarget__c: '仮設定', profitTarget: 300000, mktBudget: 300000, staff: '3名（代表・調理監修・CS）', resources: '提携農家5軒、セントラルキッチン（週500食まで）', constraints: '冷蔵配送の対応エリアが首都圏のみ' });
    const c1 = S.create('r-customer', { title: '30代共働き女性 Aさんインタビュー', method: 'インタビュー', date: '2026-10-12', source: '顧客インタビュー', attr: '共働き・子ども1人（4歳）', age: '34', job: '会社員（時短勤務）', facts: '平日は19時帰宅、夕食準備は30分以内にしたい。週3回は惣菜を購入している。', voices: '「手抜きだと思われたくないけど、毎日ちゃんと作るのは無理」「献立を考えるのが一番しんどい」', interpretation: '調理時間より「献立を考える負担」と「罪悪感」が大きい', hypothesis: '献立を考えなくてよいこと＋手作り感の訴求が刺さる', needs: '平日の夕食を短時間で済ませたい', pains: '献立を考える負担、惣菜への罪悪感', motive: '家族にちゃんとしたものを食べさせたい', barrier: '価格が惣菜より高い、食材が余らないか不安', wtp: 6000, needTags: ['献立が面倒', '罪悪感', '時間がない'], reliability: 'A：一次情報・公的データ', importance: '高', progress: '完了', verify: '確認済み' });
    S.create('r-customer', { title: '40代共働き男性 Bさんインタビュー', method: 'インタビュー', date: '2026-10-15', facts: '料理は週末のみ。平日は妻が担当。', voices: '「平日に自分も作れるなら分担したい」「レシピ通りなら作れる」', interpretation: '料理に不慣れな夫も作れる手軽さが家事分担のきっかけになる', needTags: ['時間がない', '家事分担'], motive: '家事を分担したい', importance: '中', progress: '完了', verify: '確認済み' });
    const k1 = S.create('r-competitor', { title: '大手ミールキットX社', brand: 'X社', price: 4980, target: '30〜40代ファミリー', usp: 'メニュー数が豊富（毎週20種類）', channels: 'Instagram広告、テレビCM', strengths: '知名度、メニュー数', weaknesses: '調理時間が30分以上のメニューが多い', complaints: '「思ったより手間がかかる」という口コミが多い', importance: '高', progress: '調査中', facts: '公式サイト掲載の調理時間は20〜40分' });
    S.create('r-competitor', { title: '冷凍宅配弁当Y社', brand: 'Y社', target: '単身・シニア', usp: 'レンジで5分', strengths: '手間ゼロ', weaknesses: '手作り感がない', importance: '中' });
    S.create('r-market', { title: 'ミールキット市場規模', source: '業界レポート（例）', facts: '国内ミールキット市場は拡大傾向（出典の数値を記録してください）', calcMethod: '共働き世帯数 × 利用率 × 年間購入額 で推定', maturity: '成長期', opportunity: '共働き世帯の増加と時短ニーズ', risk: '大手の価格競争', attractiveness: 4, importance: '高', reliability: 'B：信頼できる二次情報' });
    S.saveDoc('swot', { S: { items: [{ id: 'it1', text: '下処理済みで15分調理（実測）', kind: 'fact', cites: [] }, { id: 'it2', text: '提携農家の国産食材', kind: 'fact', cites: [] }] }, W: { items: [{ id: 'it3', text: '知名度が低い', kind: 'fact', cites: [] }, { id: 'it4', text: 'メニュー数が少ない（週6種）', kind: 'fact', cites: [] }] }, O: { items: [{ id: 'it5', text: '「献立を考える負担」を訴える声が多い', kind: 'fact', cites: [c1.id] }] }, T: { items: [{ id: 'it6', text: '大手X社の値下げ', kind: 'hypo', cites: [k1.id] }] } });
    const seg = S.create('segment', { title: '平日時短を最優先する共働き子育て世帯', demo: '30〜40代、共働き、未就学児あり', needs: '献立と調理の負担を減らしたい', decision: 'メインターゲット', evidence: [c1.id] });
    S.create('persona', { title: '時短ママ 佐藤さん', segment: [seg.id], basic: '34歳・会社員（時短勤務）・夫と4歳の娘', pains: '献立を考えるのがしんどい、惣菜に罪悪感', desires: '平日でも家族と手作りの夕食を囲みたい', quote: '手抜きだと思われたくないけど、毎日は無理', evidence: [c1.id] });
    S.saveDoc('usp', { usp: '献立いらず、下処理済みで15分。手作りの夕食が平日でも。', benefit: '献立を考える時間と罪悪感から解放される', rtb: '全メニュー調理時間15分以内（社内実測）、国産食材100%' });
    S.create('product', { title: '時短3食セット', concept: '献立いらず・15分で手作り', price: 5980, cost: 3200, varCost: 600, compPrice: 4980, wtp: 6000, benefits: '献立を考えなくてよい、15分で完成' });
    ['2026-07', '2026-08', '2026-09', '2026-10'].forEach((p, i) => {
      S.create('actual', { period: p, channel: 'Instagram広告', impressions: 180000 + i * 20000, clicks: 3600 + i * 300 - (i === 3 ? 800 : 0), adCost: 90000 + i * 10000, leads: 180 + i * 20 - (i === 3 ? 70 : 0), deals: 60 + i * 8 - (i === 3 ? 25 : 0), newCustomers: 60 + i * 8 - (i === 3 ? 25 : 0), orders: 200 + i * 40, revenue: (200 + i * 40) * 5980, adRevenue: (60 + i * 8) * 5980, cogs: (200 + i * 40) * 3800, fixedCost: 450000 }, { silent: true });
      S.create('actual', { period: p, channel: '紹介・口コミ', leads: 30 + i * 5, deals: 15 + i * 3, newCustomers: 15 + i * 3 }, { silent: true });
    });
    S.create('kpi', { title: '売上', level: 'KGI', metricKey: 'revenue', unit: '円', target: 2400000, direction: '高いほど良い', source: '実績データ', formula: M.METRIC_DEFS.revenue.formula });
    S.create('kpi', { title: 'CVR', level: 'KPI', metricKey: 'cvr', unit: '%', target: 5, direction: '高いほど良い', source: '実績データ', formula: M.METRIC_DEFS.cvr.formula });
    S.create('kpi', { title: 'CPA', level: 'KPI', metricKey: 'cpa', unit: '円', target: 600, direction: '低いほど良い', source: '実績データ', formula: M.METRIC_DEFS.cpa.formula });
    const iss = S.create('issue', { title: '10月にInstagram広告の問い合わせ率が低下', current: 'クリック→問い合わせ率が 前月比で低下', evidence: 'データ分析（2026-09 / 2026-10）', importance: '高', urgency: '高', status: '原因調査中', foundAt: '2026-11-05' });
    S.create('hypothesis', { title: 'LPの価格表示位置が分かりにくい', issue: [iss.id], cause: '10月のLP改修で価格がファーストビューから消えた', confidence: 3, method: '価格表示ありのLPとABテスト', status: '未検証' });
    S.create('initiative', { title: 'LPファーストビューに価格と「15分」を表示', category: '広告', status: '実行中', priority: '高', relIssues: [iss.id], relStrategy: [seg.id], ice: { i: 8, c: 6, e: 9 }, owner: '代表', start: '2026-11-10', end: '2026-11-30', due: '2026-11-30', phase: '比較検討' });
    S.create('task', { title: 'LP修正案のデザイン作成', status: '進行中', owner: '代表', due: '2026-11-20', priority: '高' });
    S.log('サンプル事業を読み込みました', '#/home');
    await S.flush(); M.toast('サンプル事業を作成しました'); M.go('#/home');
  };
})(window.MOS);
