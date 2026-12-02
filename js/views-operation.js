/* Marketing OS — operation: KPI, simulator, data analysis, initiatives, tasks, calendar, budget */
'use strict';
(function (M) {
  const { h, U, Store: S, UI } = M;
  const C = M.Calc;

  // ---------- Kanban helper ----------
  M.kanban = (rows, field, columns, metaFn, open) => {
    const board = h('div.kanban');
    columns.forEach(col => {
      const items = rows.filter(r => (r.data[field] || columns[0]) === col);
      const c = h('div.kcol', h('div.kcol-head', h('span', col), h('span', items.length)));
      c.addEventListener('dragover', e => { e.preventDefault(); c.classList.add('drag-over'); });
      c.addEventListener('dragleave', () => c.classList.remove('drag-over'));
      c.addEventListener('drop', e => { e.preventDefault(); c.classList.remove('drag-over'); const id = e.dataTransfer.getData('text/plain'); if (id && S.get(id)) { S.update(id, { [field]: col }); S.log('「' + S.titleOf(S.get(id)) + '」を ' + col + ' に移動'); M.render(); } });
      items.forEach(r => {
        const card = h('div.kcard', { draggable: 'true', on: { click: () => open(r) } }, h('div', S.titleOf(r)), h('div.meta', metaFn(r)));
        card.addEventListener('dragstart', e => e.dataTransfer.setData('text/plain', r.id));
        c.appendChild(card);
      });
      board.appendChild(c);
    });
    return h('div', h('p.small.muted', 'カードをドラッグして状態を変更できます。'), board);
  };

  // ---------- Calendar helper ----------
  // events: [{ date | from + to, label, id (record) | url (Google), color, kind }]
  // kind = the colored dot on phones: init 施策 / task タスク / done 完了 / due 期限 / pub 公開日 / exp 検証 / goal 目標期限 / g Google
  const KIND_BY_COLOR = { 'var(--warn-weak)': 'due', 'var(--ok-weak)': 'pub', 'var(--bad-weak)': 'exp', 'var(--surface-2)': 'task' };
  const kindOf = (e) => e.kind || (e.url && !e.id ? 'g' : KIND_BY_COLOR[e.color] || 'init');
  // today in this device's time zone (U.today() is the UTC date, which is yesterday in Japan before 9 am)
  const localDay = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  // tasks on the calendar: on their 予定日 (older tasks without one: on their 期限), plus ⏰ on the 期限 when it is another day
  M.taskEvents = (rows) => rows.flatMap(r => {
    const d = r.data || {}, done = d.status === '完了', day = d.date || d.due, t = S.titleOf(r);
    return [
      day ? { date: day, label: (done ? '✓' : '□') + t, id: r.id, color: done ? 'var(--ok-weak)' : 'var(--surface-2)', kind: done ? 'done' : 'task' } : null,
      d.date && d.due && d.due !== d.date && !done ? { date: d.due, label: '⏰タスク期限：' + t, id: r.id, color: 'var(--warn-weak)', kind: 'due' } : null,
    ].filter(Boolean);
  });
  M.calendarView = (events, stKey) => {
    const st = M.page[stKey] = M.page[stKey] || (() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; })();
    const first = new Date(st.y, st.m, 1); const start = new Date(first); start.setDate(1 - first.getDay());
    const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
    const key = localDay;
    const today = key(new Date());
    const nav = (delta) => { st.m += delta; if (st.m < 0) { st.m = 11; st.y--; } if (st.m > 11) { st.m = 0; st.y++; } M.render(); };
    const openEv = (e) => { if (e.id) UI.openRecord(e.id); else if (UI.safeUrl(e.url)) window.open(UI.safeUrl(e.url), '_blank', 'noopener'); };
    const WD = ['日', '月', '火', '水', '木', '金', '土'];
    const evOn = (k) => events.filter(e => e.date === k || (e.from && e.to && e.from <= k && k <= e.to));
    // phones (760px or less): a small month grid with colored dots; tapping a day lists that day's plans below it
    const phone = window.matchMedia && window.matchMedia('(max-width: 760px)').matches;
    if (window.matchMedia && !M._calMql) { M._calMql = window.matchMedia('(max-width: 760px)'); M._calMql.addEventListener?.('change', () => { if (document.querySelector('.cal-view')) M.render(); }); }
    let body;
    if (phone) {
      const mFirst = key(first), mLast = key(new Date(st.y, st.m + 1, 0));
      const inMonth = (k) => !!k && k >= mFirst && k <= mLast;
      // selected day: kept while it is in this month; otherwise today (if shown), the first day with plans, or the 1st
      if (!inMonth(st.sel)) {
        const firstWith = days.map(key).find(k => inMonth(k) && evOn(k).length);
        st.sel = inMonth(today) ? today : (firstWith || mFirst);
      }
      const weeks = Math.ceil((first.getDay() + new Date(st.y, st.m + 1, 0).getDate()) / 7);
      const md = (x) => Number(x.slice(5, 7)) + '/' + Number(x.slice(8, 10));
      body = h('div.cal-m');
      const draw = (focus) => {
        body.innerHTML = '';
        const grid = h('div.cal-m-grid',
          WD.map((w, i) => h('div.cal-m-wd' + (i === 0 ? '.sun' : i === 6 ? '.sat' : ''), w)),
          days.slice(0, weeks * 7).map(d => {
            const k = key(d);
            if (d.getMonth() !== st.m) return h('div.cal-m-day.out', { 'aria-hidden': 'true' }, h('span.cal-m-num', d.getDate()));
            const ev = evOn(k); const kinds = [...new Set(ev.map(kindOf))];
            const cls = (k === today ? '.today' : '') + (k === st.sel ? '.sel' : '') + (d.getDay() === 0 ? '.sun' : d.getDay() === 6 ? '.sat' : '');
            return h('button.cal-m-day' + cls, { type: 'button', 'aria-pressed': String(k === st.sel), 'aria-label': (d.getMonth() + 1) + '月' + d.getDate() + '日' + (k === today ? '（今日）' : '') + (ev.length ? '　予定' + ev.length + '件' : '　予定なし'), on: { click: () => { st.sel = k; draw(true); } } },
              h('span.cal-m-num', d.getDate()),
              h('span.cal-m-dots', kinds.slice(0, 3).map(kd => h('i.cal-dot.k-' + kd)), kinds.length > 3 ? h('b.cal-m-more', '+') : null));
          }));
        const sd = new Date(st.sel + 'T00:00:00'); const list = evOn(st.sel);
        const dayList = h('div.cal-m-list', { 'aria-live': 'polite' },
          h('h3.cal-m-head' + (st.sel === today ? '.today' : ''), (sd.getMonth() + 1) + '月' + sd.getDate() + '日（' + WD[sd.getDay()] + '）' + (st.sel === today ? '　今日' : '') + '　' + list.length + '件'),
          list.length ? list.map(e => {
            const clickable = !!(e.id || UI.safeUrl(e.url));
            const range = !e.date && e.from !== e.to ? md(e.from) + '〜' + md(e.to) : '';
            return h(clickable ? 'button.cal-m-ev' : 'div.cal-m-ev', { type: clickable ? 'button' : null, title: e.label, style: { background: e.color || 'var(--primary-weak)' }, on: clickable ? { click: () => openEv(e) } : null },
              h('i.cal-dot.k-' + kindOf(e), { 'aria-hidden': 'true' }),
              h('span.cal-m-label', e.label, range ? h('span.small.muted', '　' + range) : null),
              e.url && !e.id && clickable ? h('span.small.muted.cal-m-go', 'Googleで開く') : null);
          }) : h('p.small.muted', 'この日の予定はありません。'));
        body.append(grid, dayList);
        if (focus) body.querySelector('.cal-m-day.sel')?.focus({ preventScroll: true });
      };
      draw();
    } else {
      body = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0,1fr))', gap: '2px' } },
        WD.map(d => h('div.small.muted', { style: { textAlign: 'center', padding: '4px' } }, d)),
        days.map(d => {
          const k = key(d); const ev = events.filter(e => e.date === k || (e.from && e.to && e.from <= k && k <= e.to));
          return h('div', { style: { minHeight: '92px', background: d.getMonth() === st.m ? 'var(--surface)' : 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '4px', padding: '3px', overflow: 'hidden', outline: k === today ? '2px solid var(--primary)' : null } },
            h('div.small' + (d.getMonth() === st.m ? '' : '.muted'), d.getDate()),
            ev.slice(0, 4).map(e => h('div', { title: e.label, style: { fontSize: '11px', background: e.color || 'var(--primary-weak)', color: 'var(--text)', borderRadius: '3px', padding: '0 4px', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', cursor: 'pointer' }, on: { click: () => openEv(e) } }, e.label)),
            ev.length > 4 ? h('div.small.muted', '他' + (ev.length - 4) + '件') : null);
        }));
    }
    const nb = phone ? { minHeight: '44px', minWidth: '44px' } : null; // finger-sized on phones
    return h('div.card.cal-view', h('div.card-head', h('div.row', h('button.btn.sm', { 'aria-label': '前の月', style: nb, on: { click: () => nav(-1) } }, '◀'), h('h2', { style: { margin: 0 } }, st.y + '年' + (st.m + 1) + '月'), h('button.btn.sm', { 'aria-label': '次の月', style: nb, on: { click: () => nav(1) } }, '▶'), h('button.btn.sm', { style: nb, on: { click: () => { const d = new Date(); st.y = d.getFullYear(); st.m = d.getMonth(); M.render(); } } }, '今月'))), body);
  };

  // ---------- KPI ----------
  M.route('kpi', () => {
    const biz = S.currentBiz();
    const ks = S.doc('kpiSettings', { purchaseCount: null });
    const kpis = S.list('kpi');
    const acts = S.list('actual');
    const periods = [...new Set(acts.map(a => a.data.period).filter(Boolean))].sort();
    const st = M.page._kpi = M.page._kpi || { period: periods[periods.length - 1] || '' };
    const conv = h('select', { style: { width: 'auto' } }, Object.entries(C.CONV_OPTIONS).map(([k, l]) => h('option', { value: k, selected: C.convKey() === k }, l)));
    conv.addEventListener('change', () => { S.updateBiz(biz.id, { convKey: conv.value }); M.toast('成果の定義を変更しました'); M.render(); });
    const pc = h('input', { type: 'text', value: ks.purchaseCount ?? '', placeholder: '例：3.2', style: { width: '100px' } });
    pc.addEventListener('change', () => { ks.purchaseCount = U.num(pc.value); S.saveDoc('kpiSettings', ks); M.render(); });
    const psel = h('select', { style: { width: 'auto' } }, h('option', { value: '' }, '—'), periods.map(p => h('option', { value: p, selected: st.period === p }, p)));
    psel.addEventListener('change', () => { st.period = psel.value; M.render(); });
    const agg = st.period ? C.aggregate(acts.filter(a => a.data.period === st.period)) : null;
    const prevP = periods[periods.indexOf(st.period) - 1];
    const prevAgg = prevP ? C.aggregate(acts.filter(a => a.data.period === prevP)) : null;

    const addStd = () => {
      const box = h('div.picker-list');
      const cbs = Object.entries(M.METRIC_DEFS).map(([k, d]) => { const cb = h('input', { type: 'checkbox', value: k, disabled: kpis.some(x => x.data.metricKey === k) }); box.appendChild(h('label', cb, h('div', h('div', d.label + (kpis.some(x => x.data.metricKey === k) ? '（登録済み）' : '')), h('div.small.muted', d.formula)))); return cb; });
      const m = M.modal({ kind: 'dialog', title: '標準指標から追加', body: box, foot: [h('span'), h('button.btn.primary', { on: { click: () => { let n = 0; cbs.filter(c => c.checked).forEach(c => { const d = M.METRIC_DEFS[c.value]; S.create('kpi', { title: d.label, level: c.value === 'revenue' || c.value === 'opProfit' ? 'KGI' : 'KPI', metricKey: c.value, formula: d.formula, unit: d.unit, direction: d.lower ? '低いほど良い' : '高いほど良い', source: '実績データ' }, { silent: true }); n++; }); S.log('KPIを' + n + '件追加', '#/kpi'); m.close(); M.render(); } } }, '追加')] });
    };
    const rows = kpis.map(k => {
      const d = k.data; const lower = d.direction === '低いほど良い';
      const auto = d.metricKey && M.METRIC_DEFS[d.metricKey] && agg ? C.metric(d.metricKey, agg) : null;
      const autoPrev = d.metricKey && M.METRIC_DEFS[d.metricKey] && prevAgg ? C.metric(d.metricKey, prevAgg) : null;
      const actual = U.num(d.actual) ?? auto;
      const prev = U.num(d.prev) ?? autoPrev;
      const ach = C.achievement(actual, d.target, lower);
      const chg = prev != null && actual != null && prev !== 0 ? (actual - prev) / Math.abs(prev) * 100 : null;
      const fm = (v) => v == null ? h('span.muted', '未計測') : (d.unit === '円' ? U.yen(v) : d.unit === '%' ? U.pct(v) : U.fmt(v) + (d.unit ? ' ' + d.unit : ''));
      // linked from the goal tree (目標ツリー): its target follows the tree's target of this month
      const treeNodes = M.Tree ? M.Tree.linkedNodes(k.id) : [];
      return h('tr.clickable', { on: { click: () => UI.openRecord(k.id) } },
        h('td', h('b', d.title), d.level ? ' ' : null, d.level ? UI.badge(d.level, d.level === 'KGI' ? 'info' : '') : null, h('div.small.muted', d.formula || d.meaning || ''),
          treeNodes.map(n => h('div', h('a.gt-kpi-chip', { href: '#/flow', title: '目標値は目標ツリーの今月の目標と同じになります（ツリーの側で直します）', on: { click: (e) => e.stopPropagation() } }, '🗺 目標ツリーの「' + n.label + '」')))),
        h('td.num', fm(U.num(d.target))), h('td.num', fm(U.num(d.assumed))),
        h('td.num', fm(actual), U.num(d.actual) == null && auto != null ? h('div.small.muted', '実績データから算出') : null),
        h('td', ach == null ? h('span.muted', '—') : h('div', h('b', { style: { color: UI.rateColor(ach) } }, U.pct(ach, 0)), h('div.progress', h('div', { style: { width: Math.min(100, ach) + '%' } })))),
        h('td.num', chg == null ? '—' : h('span', { style: { color: (lower ? chg <= 0 : chg >= 0) ? 'var(--ok)' : 'var(--bad)' } }, (chg > 0 ? '+' : '') + chg.toFixed(1) + '%')),
        h('td.small', d.source || '—', d.period ? h('div.muted', d.period) : null),
        h('td', UI.cell({ type: 'links' }, d.relInitiatives)));
    });
    return h('div', UI.pageHead('KGI・KPI管理', '目標値・想定値・実績値を管理し、達成率を確認します。未入力の実績は「未計測」として扱い、0とはみなしません。', [h('button.btn.primary', { on: { click: () => UI.recordDrawer('kpi', null, { level: 'KPI' }) } }, '＋ 独自KPIを追加'), h('button.btn', { on: { click: addStd } }, '標準指標から追加')]), UI.guide('kpi'),
      h('div.card', h('div.row', h('span.small', '成果（CV）の定義：'), conv, h('span.small', '　LTV用 平均購入回数：'), pc, h('span.small', '　実績データの対象期間：'), psel, prevP ? h('span.small.muted', '（前期比較：' + prevP + '）') : null)),
      kpis.some(k => U.num(k.data.target) != null) ? h('div.card', { style: { marginTop: '14px' } }, h('h2', '達成率のグラフ' + (st.period ? '（' + st.period + '）' : '')),
        M.Charts.hbar(kpis.filter(k => U.num(k.data.target) != null).map(k => {
          const auto = k.data.metricKey && M.METRIC_DEFS[k.data.metricKey] && agg ? C.metric(k.data.metricKey, agg) : null;
          const a = C.achievement(U.num(k.data.actual) ?? auto, k.data.target, k.data.direction === '低いほど良い');
          return { label: (k.data.level === 'KGI' ? '【KGI】' : '') + k.data.title, value: a, color: UI.rateColor(a) };
        }), { max: 150, fmt: v => U.pct(v, 0), ref: 100, refLabel: '目標（100%）。緑＝達成、橙＝70〜99%、赤＝70%未満' })) : null,
      h('div.card', { style: { marginTop: '14px', padding: 0 } }, kpis.length ? h('div.table-wrap', { style: { border: 0 } }, h('table.tbl', h('thead', h('tr', ['指標', '目標値', '想定値', '実績値', '達成率', '前期比', '取得元・期間', '関連施策'].map(x => h('th', x)))), h('tbody', rows)))
        : UI.empty('KPIがまだありません。「標準指標から追加」で売上・CVR・CPAなどを一括登録できます。', '標準指標から追加', addStd)),
      h('div.card', { style: { marginTop: '14px' } }, h('h2', '計算式と定義'), h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '指標'), h('th', '計算式'), h('th', '単位'))), h('tbody', Object.values(M.METRIC_DEFS).map(d => h('tr', h('td', d.label), h('td.small', d.formula), h('td', d.unit)))))),
        h('p.small.muted', 'ROI・LTVなど複数の定義がある指標は、上記の定義で計算しています。ゼロ除算・未入力の場合は算出しません。')));
  });

  // ---------- Simulator ----------
  const RATE_FIELDS = [['closeRate', '成約率（%）', '成約数 ÷ 商談数'], ['meetingRate', '商談化率（%）', '商談数 ÷ 問い合わせ数（商談がない業態は空欄）'], ['leadRate', '問い合わせ率（%）', '問い合わせ ÷ クリック（広告経由）'], ['ctr', 'CTR（%）', ''], ['cpc', 'CPC（円）', '入力するとCPC基準で広告費を算出'], ['cpm', 'CPM（円）', 'CPC空欄時のみ広告費算出に使用'], ['adShare', '広告経由比率（%）', '顧客獲得のうち広告経由の割合。残りは他チャネル']];
  const BASE_FIELDS = [['salesTarget', '売上目標（円/月）'], ['profitTarget', '利益目標（円/月）'], ['aov', '平均購入単価（円）'], ['grossMarginPct', '粗利率（%）'], ['fixedCost', '固定費（円/月・広告費を除く）'], ['otherAcqCost', 'その他獲得費用（円/月）'], ['adBudget', '広告予算（円/月）'], ['capacity', '供給能力（件/月）']];
  M.route('simulator', () => {
    const biz = S.currentBiz()?.data || {};
    const bm = C.bizMargin(biz);
    const doc = S.doc('simulator', { base: { salesTarget: U.num(biz.salesTarget), profitTarget: U.num(biz.profitTarget), aov: U.num(biz.price), grossMarginPct: bm ? Math.round(bm.pct * 10) / 10 : null, fixedCost: U.num(biz.fixedCost), adBudget: U.num(biz.mktBudget), capacity: U.num(biz.capacity), otherAcqCost: null }, scen: { bull: {}, base: { adShare: 100 }, bear: {} }, sources: '' });
    const save = U.debounce(() => S.saveDoc('simulator', doc, { quiet: true }), 300);
    const out = h('div');
    const SC = [['bull', '強気'], ['base', '標準'], ['bear', '弱気']];
    const compute = () => {
      out.innerHTML = '';
      const res = SC.map(([k]) => C.simulate(Object.assign({}, doc.base, doc.scen[k])));
      const rowsDef = [['revenueForProfit', '利益目標達成に必要な売上', 'yen'], ['revenue', '想定売上', 'yen'], ['deals', '必要成約数', 'cnt'], ['meetings', '必要商談数', 'cnt'], ['leads', '必要問い合わせ数（全チャネル）', 'cnt'], ['adLeads', '　うち広告経由', 'cnt'], ['otherLeads', '　うち他チャネル', 'cnt'], ['clicks', '必要クリック数', 'cnt'], ['impressions', '必要インプレッション', 'cnt'], ['adCost', '想定広告費', 'yen'], ['adCostByCpm', '　参考：CPM基準の広告費', 'yen'], ['cac', '想定CAC（獲得費用÷成約）', 'yen'], ['grossProfit', '想定粗利益', 'yen'], ['opProfit', '想定営業利益', 'yen'], ['budgetGap', '広告予算との差（＋は余剰）', 'yen']];
      const fmt = (v, t) => v == null ? h('span.muted', '—') : t === 'yen' ? U.yen(v) : U.fmt(Math.ceil(v));
      out.append(h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '出力'), SC.map(([, l]) => h('th.num', l)))),
        h('tbody', rowsDef.map(([k, l, t]) => h('tr', h('td', l), res.map(r => h('td.num', k === 'opProfit' && r[k] != null ? h('b', { style: { color: r[k] < 0 ? 'var(--bad)' : 'var(--ok)' } }, fmt(r[k], t)) : fmt(r[k], t)))))))),
        h('div.grid.g3', { style: { marginTop: '10px' } }, res.map((r, i) => h('div', h('b.small', SC[i][1] + 'シナリオ'),
          r.missing ? h('div.sugg', r.missing) : null, r.warnings.map(w => h('div.sugg.bad', w)), r.notes.map(n => h('div.sugg.info', n)), r.adCostBasis ? h('div.small.muted', '広告費は' + r.adCostBasis + 'で1回だけ計上（二重計上なし）') : null))));
      const b = res[1];
      out.append(h('div.grid.g2', { style: { marginTop: '14px' } },
        h('div', h('h3', 'シナリオ別の比較（円）'), M.Charts.bar(['想定売上', '想定広告費', '想定粗利益', '想定営業利益'], SC.map(([, l], i) => ({ name: l, values: [res[i].revenue, res[i].adCost, res[i].grossProfit, res[i].opProfit].map(v => v == null ? null : Math.round(v)) })), { legend: true })),
        h('div', h('h3', '標準シナリオで必要な人数の流れ'), M.Charts.funnel([['表示', b.impressions], ['クリック', b.clicks], ['問い合わせ（広告）', b.adLeads], ['問い合わせ（全体）', b.leads], ['商談', b.meetings], ['成約', b.deals]].filter(x => x[1] != null).map(([n, v]) => ({ name: n, value: Math.ceil(v) })), { empty: '率を入力すると表示されます' }))));
      out._res = res;
    };
    const numIn = (obj, k, warnKey) => { const e = h('input', { type: 'text', inputmode: 'decimal', value: obj[k] ?? '', placeholder: '未入力' }); e.addEventListener('input', () => { obj[k] = U.num(e.value); save(); compute(); }); return e; };
    const genScen = () => { const b = doc.scen.base; const mul = (v, f) => v == null ? null : Math.round(v * f * 100) / 100; doc.scen.bull = { closeRate: mul(b.closeRate, 1.2), meetingRate: mul(b.meetingRate, 1.1), leadRate: mul(b.leadRate, 1.2), ctr: mul(b.ctr, 1.2), cpc: mul(b.cpc, 0.85), cpm: mul(b.cpm, 0.85), adShare: b.adShare }; doc.scen.bear = { closeRate: mul(b.closeRate, 0.8), meetingRate: mul(b.meetingRate, 0.9), leadRate: mul(b.leadRate, 0.8), ctr: mul(b.ctr, 0.8), cpc: mul(b.cpc, 1.2), cpm: mul(b.cpm, 1.2), adShare: b.adShare }; S.saveDoc('simulator', doc); M.render(); };
    const toKpi = async () => {
      const r = C.simulate(Object.assign({}, doc.base, doc.scen.base)); if (r.missing) return M.toast(r.missing);
      if (!await M.confirm('標準シナリオの必要数を、KPI管理の目標値として登録・更新しますか？')) return;
      const map = [['revenue', r.revenue], ['deals', r.deals], ['meetings', r.meetings], ['leads', r.leads], ['adCost', r.adCost], ['impressions', r.impressions]];
      map.forEach(([mk, v]) => { if (v == null) return; const ex = S.list('kpi').find(k => k.data.metricKey === mk); const d = M.METRIC_DEFS[mk]; const val = Math.ceil(v); if (ex) S.update(ex.id, { target: val }); else S.create('kpi', { title: d.label, metricKey: mk, level: mk === 'revenue' ? 'KGI' : 'KPI', target: val, formula: d.formula, unit: d.unit, direction: d.lower ? '低いほど良い' : '高いほど良い', source: '実績データ' }, { silent: true }); });
      S.log('シミュレーター（標準）からKPI目標を設定', '#/kpi'); M.toast('KPIに登録しました'); M.go('#/kpi');
    };
    compute();
    return h('div', UI.pageHead('KPI逆算シミュレーター', '目標から必要な成約数・問い合わせ数・クリック数・広告費を逆算します。', [h('button.btn', { on: { click: genScen } }, '標準から強気・弱気を自動生成'), h('button.btn.primary', { on: { click: toKpi } }, '標準シナリオをKPI目標に登録')]), UI.guide('simulator'),
      h('div.grid.g2',
        h('div.card', h('h2', '共通の前提'), h('p.small.muted', '事業管理の値を初期値にしています。'), h('div.form-grid', BASE_FIELDS.map(([k, l]) => h('div.field', h('label.fl', l), numIn(doc.base, k))))),
        h('div.card', h('h2', 'シナリオ別の率・単価'), h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '項目'), SC.map(([, l]) => h('th', l)))),
          h('tbody', RATE_FIELDS.map(([k, l, hint]) => h('tr', h('td', l, hint ? h('div.small.muted', hint) : null), SC.map(([s]) => h('td', { style: { minWidth: '80px' } }, numIn(doc.scen[s], k)))))))),
          UI.boundText(doc, 'sources', '率・単価の根拠（過去実績・業界平均の出典）', save, { rows: 2 }))),
      h('div.card', { style: { marginTop: '14px' } }, h('h2', '逆算結果'), out));
  });

  // ---------- Data analysis ----------
  const AF = () => M.ACTUAL_FIELDS;
  M.route('data', () => {
    const acts = S.list('actual');
    const periods = [...new Set(acts.map(a => a.data.period).filter(Boolean))].sort();
    const byPeriod = periods.map(p => C.aggregate(acts.filter(a => a.data.period === p)));
    const tabs = [
      ['input', 'データ入力', () => dataInput(acts)],
      ['ts', '時系列', () => timeSeries(periods, byPeriod)],
      ['target', '目標実績', () => targetVsActual(periods, byPeriod)],
      ['funnel', 'ファネル', () => funnelAnalysis(periods, byPeriod)],
      ['dim', 'チャネル・セグメント・商品別', () => dimension(acts, periods)],
      ['roi', '広告・費用対効果', () => adRoi(periods, byPeriod)],
      ['content', 'コンテンツ分析', () => contentAnalysis()],
      ['scatter', '散布図', () => scatter(periods, byPeriod)],
      ['cohort', 'コホート', () => cohort()],
      ['bottleneck', 'ボトルネック・課題候補', () => bottleneck(periods, byPeriod)],
    ];
    return M.page('data', 'データ分析', '月次の実績データから事実を読み取り、課題候補を見つけます。相関関係は因果関係と断定しません。', null, tabs);
  });

  const needData = (fields, how) => h('div.card', h('h3', '分析に必要なデータが不足しています'), h('p', '必要なデータ：', fields.map(f => h('span.tag', f))), h('p.small', '取得方法：' + how), h('button.btn', { on: { click: () => { M.page._tab.data = 'input'; M.render(); } } }, 'データ入力へ'));

  function dataInput(acts) {
    const fields = AF();
    const rows = [...acts].sort((a, b) => (b.data.period || '').localeCompare(a.data.period || '') || (a.data.channel || '').localeCompare(b.data.channel || ''));
    const visible = M.page._dataCols = M.page._dataCols || ['period', 'channel', 'impressions', 'clicks', 'adCost', 'leads', 'meetings', 'deals', 'newCustomers', 'orders', 'revenue', 'adRevenue', 'cogs'];
    const colSel = h('details', h('summary.small', '表示する列を選択'), h('div.chips', fields.map(([k, l]) => { const cb = h('input', { type: 'checkbox', checked: visible.includes(k) }); cb.addEventListener('change', () => { if (cb.checked) visible.push(k); else visible.splice(visible.indexOf(k), 1); M.render(); }); return h('label.chip', { style: { paddingRight: '8px' } }, cb, l); })));
    const cols = fields.filter(([k]) => visible.includes(k));
    const template = () => U.download('実績データテンプレート.csv', '﻿' + U.toCSV([fields.map(f => f[1]), [new Date().toISOString().slice(0, 7), 'Instagram広告', '', '', 120000, 4500, 85000, 50000, 0, 60, 0, 0, 18, 18, 18, 540000, 380000, 270000, '', '', '', '']]), 'text/csv');
    const imp = async () => {
      const file = await U.pickFile('.csv,text/csv'); if (!file) return;
      const grid = U.parseCSV(await U.readText(file)); if (grid.length < 2) return M.toast('データ行がありません');
      const head = grid[0].map(s => s.trim());
      const idx = head.map(hd => fields.findIndex(([k, l]) => l === hd || k === hd));
      if (!idx.some(i => i >= 0)) return M.toast('見出しが一致しません。テンプレートを使ってください。');
      let bad = 0;
      const parsed = [];
      grid.slice(1).forEach(r => { const d = {}; r.forEach((v, i) => { const fi = idx[i]; if (fi < 0 || v === '') return; const k = fields[fi][0]; if (fi < 4) d[k] = v.trim(); else { const x = U.num(v); if (x == null) bad++; else d[k] = x; } }); if (d.period) { d.period = d.period.replace(/\//g, '-').slice(0, 7); parsed.push(d); } });
      if (!parsed.length) return M.toast('取り込める行がありません（「期間」が空欄の行は取り込みません）');
      // the same CSV imported twice would double every number: rows with the same 期間・チャネル・セグメント・商品 are "the same row"
      const dimKey = (d) => ['period', 'channel', 'segment', 'productName'].map(k => String(d[k] ?? '').trim()).join('|');
      const existing = {}; S.list('actual').forEach(a => (existing[dimKey(a.data)] = existing[dimKey(a.data)] || []).push(a));
      const hits = parsed.filter(d => existing[dimKey(d)]).length;
      let mode = 'add';
      if (hits) {
        mode = await UI.choose('同じ期間・チャネルの実績があります',
          '取り込むCSVの ' + parsed.length + ' 行のうち ' + hits + ' 行は、すでに登録されている行と「期間・チャネル・セグメント・商品」が同じです。\n\n' +
          '・上書きする：登録済みの行をCSVの内容に置き換えます（同じCSVをもう一度取り込んだときはこちら）\n' +
          '・追加する：登録済みの行を残したまま追加します（同じ月の数字が二重に数えられることがあります）\n' +
          '・中止：何も取り込みません',
          [['cancel', '中止'], ['add', '追加する'], ['over', '上書きする', 'primary']]);
        if (mode !== 'add' && mode !== 'over') return M.toast('インポートを中止しました');
      }
      let n = 0, replaced = 0;
      parsed.forEach(d => {
        const same = mode === 'over' ? existing[dimKey(d)] : null;
        if (same && same.length) {
          // replace the whole row (blank in the CSV = 未計測), then drop any other rows with the same key
          const [keep, ...rest] = same.splice(0);
          S.update(keep.id, Object.fromEntries(fields.map(([k]) => [k, d[k] ?? null])), { quiet: true });
          rest.forEach(x => S.remove(x.id)); replaced++;
        } else S.create('actual', d, { silent: true });
        n++;
      });
      S.log('実績データを' + n + '行インポート' + (replaced ? '（うち' + replaced + '行は上書き）' : ''), '#/data');
      M.toast(n + '行をインポートしました' + (replaced ? '（' + replaced + '行は上書き）' : '') + (bad ? '（数値として読めない値 ' + bad + ' 件は未入力扱い）' : '')); M.render();
    };
    const exp = () => U.download('実績データ_' + U.today() + '.csv', '﻿' + U.toCSV([fields.map(f => f[1]), ...rows.map(r => fields.map(([k]) => r.data[k]))]), 'text/csv');
    const addRow = () => { const last = rows[0]?.data.period; S.create('actual', { period: last || new Date().toISOString().slice(0, 7), channel: '' }, { silent: true }); M.render(); };
    return h('div',
      h('div.row', { style: { marginBottom: '10px' } }, h('button.btn.primary', { on: { click: addRow } }, '＋ 行を追加'), h('button.btn', { on: { click: imp } }, 'CSVインポート'), h('button.btn', { on: { click: exp } }, 'CSVエクスポート'), h('button.btn', { on: { click: template } }, 'テンプレートCSV'), h('span.small.muted', '将来的なAPI連携は「外部連携」を参照')),
      h('div.sugg.info', '1行＝「期間 × チャネル（× セグメント × 商品）」の実績です。チャネル別に分けて入力すると、チャネル別分析ができます。空欄は「未計測」として扱われ、0とは区別されます。'),
      colSel,
      rows.length ? h('div.table-wrap', { style: { marginTop: '8px', maxHeight: '60vh' } }, h('table.tbl', h('thead', h('tr', cols.map(([, l]) => h('th', l)), h('th', ''))),
        h('tbody', rows.map(r => h('tr', cols.map(([k], ci) => {
          const isNum = fields.findIndex(f => f[0] === k) >= 4;
          const e = h('input.cell', { type: k === 'period' ? 'month' : 'text', value: r.data[k] ?? '', style: { minWidth: isNum ? '90px' : '120px', textAlign: isNum ? 'right' : 'left' } });
          e.addEventListener('change', () => { let v = e.value.trim(); if (isNum) { v = v === '' ? null : U.num(v); if (v == null && e.value.trim() !== '') { M.toast('数値として認識できません'); return; } if (v != null && v < 0) M.toast('負の値が入力されました。意図した値か確認してください'); } S.update(r.id, { [k]: v === '' ? null : v }, { track: false, quiet: true }); });
          return h('td', { style: { padding: '3px' } }, e);
        }), h('td', UI.delBtn(() => [S.get(r.id)?.data.period, S.get(r.id)?.data.channel].filter(Boolean).join(' ') + ' の実績行', () => { S.remove(r.id); M.render(); }, { skip: () => fields.slice(1).every(([k]) => U.isBlank(S.get(r.id)?.data[k])) }))))))) :h('div.card', UI.empty('実績データがありません。行を追加するか、CSVでインポートしてください。', '＋ 行を追加', addRow)));
  }

  const series = (byPeriod, key) => byPeriod.map(a => C.metric(key, a));
  function metricPicker(stKey, def) {
    const cur = M.page[stKey] = M.page[stKey] || def;
    const box = h('div.chips', Object.entries(M.METRIC_DEFS).map(([k, d]) => { const cb = h('input', { type: 'checkbox', checked: cur.includes(k) }); cb.addEventListener('change', () => { if (cb.checked) cur.push(k); else cur.splice(cur.indexOf(k), 1); M.render(); }); return h('label.chip', { style: { paddingRight: '8px' } }, cb, d.label); }));
    return [cur, h('details', h('summary.small', '表示する指標を選択'), box)];
  }
  function timeSeries(periods, byPeriod) {
    if (!periods.length) return needData(['期間', '売上などの実績'], '会計ソフト・広告管理画面・CRMから月次で集計し、データ入力またはCSVで取り込みます。');
    const [sel, picker] = metricPicker('_tsSel', ['revenue', 'grossProfit']);
    const groups = {}; sel.forEach(k => { const u = M.METRIC_DEFS[k].unit; (groups[u] = groups[u] || []).push(k); });
    return h('div', h('div.card', picker),
      Object.entries(groups).map(([u, ks]) => h('div.card', { style: { marginTop: '14px' } }, h('h3', '単位：' + u), M.Charts.line(periods, ks.map(k => ({ name: M.METRIC_DEFS[k].label, values: series(byPeriod, k) }))))),
      h('div.card', { style: { marginTop: '14px' } }, h('h3', '比較テーブル'), h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '指標'), periods.map(p => h('th.num', p)))),
        h('tbody', Object.keys(M.METRIC_DEFS).map(k => h('tr', h('td', M.METRIC_DEFS[k].label), byPeriod.map(a => { const v = C.metric(k, a); return h('td.num', v == null ? h('span.muted', '—') : C.fmtMetric(k, v)); }))))))));
  }
  function targetVsActual(periods, byPeriod) {
    const kpis = S.list('kpi').filter(k => k.data.metricKey && M.METRIC_DEFS[k.data.metricKey] && U.num(k.data.target) != null);
    if (!kpis.length) return h('div.card', UI.empty('目標値と標準指標が設定されたKPIがありません。KPI管理で目標値を設定してください。', 'KPI管理へ', () => M.go('#/kpi')));
    if (!periods.length) return needData(['月次実績'], 'データ入力で実績を登録してください。');
    return h('div.grid.g2', kpis.map(k => {
      const vals = series(byPeriod, k.data.metricKey);
      return h('div.card', h('h3', k.data.title + '（目標 ' + C.fmtMetric(k.data.metricKey, U.num(k.data.target)) + '）'),
        M.Charts.bar(periods, [{ name: '実績', values: vals }, { name: '目標', values: periods.map(() => U.num(k.data.target)), color: '#CBD5E1' }], { legend: true }),
        h('div.small', '最新達成率：', (() => { const a = C.achievement(vals[vals.length - 1], k.data.target, k.data.direction === '低いほど良い'); return a == null ? '未計測' : U.pct(a, 0); })()));
    }));
  }
  function funnelAnalysis(periods, byPeriod) {
    if (!periods.length) return needData(['表示回数', 'クリック数', '問い合わせ数', '商談数', '成約数'], '広告管理画面・アクセス解析・CRMから月次で集計します。');
    const p = M.page._fp = M.page._fp && periods.includes(M.page._fp) ? M.page._fp : periods[periods.length - 1];
    const sel = h('select', { style: { width: 'auto' } }, periods.map(x => h('option', { value: x, selected: x === p }, x))); sel.addEventListener('change', () => { M.page._fp = sel.value; M.render(); });
    const a = byPeriod[periods.indexOf(p)];
    const st = [['表示', 'impressions'], ['クリック', 'clicks'], ['問い合わせ', 'leads'], ['商談', 'meetings'], ['成約', 'deals']];
    const fdoc = S.hasDoc('funnel') ? S.doc('funnel') : null;
    return h('div.card', h('div.card-head', h('h2', 'ファネル分析'), sel), M.Charts.funnel(st.map(([n, k], i) => ({ name: n, value: a[k], target: fdoc?.stages?.[i] ? U.num(fdoc.stages[i].target) : null }))),
      h('p.small.muted', '目標は「マーケティングファネル」ページの目標人数を使用しています。'));
  }
  function dimension(acts, periods) {
    const dim = M.page._dim = M.page._dim || 'channel';
    const met = M.page._dimMet = M.page._dimMet || 'revenue';
    const dsel = h('select', { style: { width: 'auto' } }, [['channel', 'チャネル別'], ['segment', '顧客セグメント別'], ['productName', '商品別']].map(([k, l]) => h('option', { value: k, selected: dim === k }, l))); dsel.addEventListener('change', () => { M.page._dim = dsel.value; M.render(); });
    const msel = h('select', { style: { width: 'auto' } }, Object.entries(M.METRIC_DEFS).map(([k, d]) => h('option', { value: k, selected: met === k }, d.label))); msel.addEventListener('change', () => { M.page._dimMet = msel.value; M.render(); });
    const vals = [...new Set(acts.map(a => a.data[dim]).filter(Boolean))];
    if (!vals.length) return h('div', h('div.row', dsel, msel), needData([{ channel: 'チャネル', segment: '顧客セグメント', productName: '商品' }[dim] + '列'], '実績データの各行に分類を入力してください（例：チャネル＝Instagram広告）。'));
    const total = vals.map(v => ({ label: v, agg: C.aggregate(acts.filter(a => a.data[dim] === v)) }));
    const m = (agg) => C.metric(met, agg);
    return h('div', h('div.card', h('div.row', dsel, msel, h('span.small.muted', '全期間合計で比較'))),
      h('div.grid.g2', { style: { marginTop: '14px' } }, h('div.card', h('h3', M.METRIC_DEFS[met].label), M.Charts.bar(vals, [{ name: M.METRIC_DEFS[met].label, values: total.map(t => m(t.agg)) }])),
        h('div.card', h('h3', '構成比'), M.METRIC_DEFS[met].unit === '%' ? h('p.muted', '率の指標は構成比を表示しません') : M.Charts.pie(total.map(t => ({ label: t.label, value: m(t.agg) || 0 }))))),
      h('div.card', { style: { marginTop: '14px' } }, h('h3', '月別ヒートマップ'), M.Charts.heat(periods, vals.map(v => ({ label: v, cells: periods.map(p => m(C.aggregate(acts.filter(a => a.data[dim] === v && a.data.period === p)))) })), { fmt: (x) => C.fmtMetric(met, x) })),
      h('div.card', { style: { marginTop: '14px' } }, h('h3', '比較テーブル'), h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', ''), ['revenue', 'adCost', 'clicks', 'leads', 'deals', 'cvr', 'cpa', 'cac', 'roas'].map(k => h('th.num', M.METRIC_DEFS[k].label)))),
        h('tbody', total.map(t => h('tr', h('td', t.label), ['revenue', 'adCost', 'clicks', 'leads', 'deals', 'cvr', 'cpa', 'cac', 'roas'].map(k => h('td.num', C.fmtMetric(k, C.metric(k, t.agg)))))))))));
  }
  function adRoi(periods, byPeriod) {
    if (!periods.length || byPeriod.every(a => a.adCost == null)) return needData(['広告費', '表示回数', 'クリック数', '成果数', '広告経由売上'], '各広告媒体の管理画面からレポートをCSVで出力し、テンプレートの列に合わせて取り込みます。');
    return h('div.grid.g2',
      h('div.card', h('h3', 'CPA・CPC・CAC（円）'), M.Charts.line(periods, ['cpa', 'cpc', 'cac'].map(k => ({ name: M.METRIC_DEFS[k].label, values: series(byPeriod, k) })))),
      h('div.card', h('h3', 'CTR・CVR（%）'), M.Charts.line(periods, ['ctr', 'cvr'].map(k => ({ name: M.METRIC_DEFS[k].label, values: series(byPeriod, k) })))),
      h('div.card', h('h3', 'ROAS・ROI（%）'), M.Charts.line(periods, ['roas', 'roi'].map(k => ({ name: M.METRIC_DEFS[k].label, values: series(byPeriod, k) })))),
      h('div.card', h('h3', '広告費と売上'), M.Charts.bar(periods, [{ name: '広告費', values: series(byPeriod, 'adCost') }, { name: '広告経由売上', values: byPeriod.map(a => a.adRevenue) }], { legend: true })));
  }
  function contentAnalysis() {
    const cs = S.list('content'); const sns = S.list('r-sns');
    const byMedium = {}; cs.forEach(c => { const k = c.data.medium || '未設定'; byMedium[k] = byMedium[k] || { total: 0, pub: 0, withResult: 0 }; byMedium[k].total++; if (c.data.status === '公開済み') byMedium[k].pub++; if (c.data.result) byMedium[k].withResult++; });
    return h('div.grid.g2',
      h('div.card', h('h3', '自社コンテンツ（媒体別）'), cs.length ? h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '媒体'), h('th.num', '企画数'), h('th.num', '公開済み'), h('th.num', '結果記録あり'))), h('tbody', Object.entries(byMedium).map(([k, v]) => h('tr', h('td', k), h('td.num', v.total), h('td.num', v.pub), h('td.num', v.withResult)))))) : UI.empty('コンテンツ企画がありません。'),
        cs.some(c => c.data.status === '公開済み' && !c.data.result) ? h('div.sugg', { style: { marginTop: '8px' } }, '公開済みで検証結果が未記録のコンテンツが ' + cs.filter(c => c.data.status === '公開済み' && !c.data.result).length + ' 件あります。') : null),
      h('div.card', h('h3', '参考：SNSリサーチの再生数上位'), sns.length ? h('div.list', [...sns].filter(r => U.num(r.data.views) != null).sort((a, b) => U.num(b.data.views) - U.num(a.data.views)).slice(0, 10).map(r => h('div.list-item', h('div.grow', UI.recordLink(r.id), h('div.small.muted', [r.data.platform, r.data.appealAxis, r.data.format].filter(Boolean).join('・'))), h('b', U.fmt(U.num(r.data.views)))))) : h('p.muted', 'SNSリサーチがありません'), h('a.small', { href: '#/r-sns' }, '成功パターン分析へ →')));
  }
  function scatter(periods, byPeriod) {
    if (periods.length < 2) return needData(['2期間以上の実績'], '月次実績を2か月分以上入力してください。');
    const x = M.page._sx = M.page._sx || 'adCost', y = M.page._sy = M.page._sy || 'revenue';
    const mk = (cur, key) => { const s = h('select', { style: { width: 'auto' } }, Object.entries(M.METRIC_DEFS).map(([k, d]) => h('option', { value: k, selected: cur === k }, d.label))); s.addEventListener('change', () => { M.page[key] = s.value; M.render(); }); return s; };
    return h('div.card', h('div.row', 'X軸', mk(x, '_sx'), 'Y軸', mk(y, '_sy')), M.Charts.scatter(periods.map((p, i) => ({ x: C.metric(x, byPeriod[i]), y: C.metric(y, byPeriod[i]), label: p })), { xLabel: M.METRIC_DEFS[x].label, yLabel: M.METRIC_DEFS[y].label }));
  }
  function cohort() {
    const doc = S.doc('cohort', { rows: [], months: 6 });
    const save = () => S.saveDoc('cohort', doc, { quiet: true });
    const N = doc.months;
    const table = h('table.tbl', h('thead', h('tr', h('th', '獲得月'), h('th', '獲得顧客数'), Array.from({ length: N }, (_, i) => h('th', (i + 1) + 'か月後 継続数')), h('th', ''))),
      h('tbody', doc.rows.map((r, ri) => h('tr', h('td', (() => { const e = h('input.cell', { type: 'month', value: r.cohort || '' }); e.addEventListener('change', () => { r.cohort = e.value; save(); }); return e; })()),
        ['size', ...Array.from({ length: N }, (_, i) => 'm' + (i + 1))].map(k => h('td', (() => { const e = h('input.cell', { type: 'text', value: r[k] ?? '', style: { width: '80px' } }); e.addEventListener('change', () => { r[k] = U.num(e.value); save(); M.render(); }); return e; })())),
        h('td', UI.delBtn(() => (r.cohort || '獲得月未入力') + ' のコホート', () => { const k = doc.rows.indexOf(r); if (k >= 0) doc.rows.splice(k, 1); save(); M.render(); }, { skip: () => Object.values(r).every(U.isBlank) }))))));
    const valid = doc.rows.filter(r => r.cohort && U.num(r.size));
    return h('div', h('div.sugg.info', 'コホート分析には顧客単位の購入・継続データが必要です。CRMや決済システムから「獲得月ごとの顧客数」と「各月時点の継続顧客数」を集計して入力してください。'),
      h('div.card', h('div.table-wrap', table), h('button.btn', { style: { marginTop: '8px' }, on: { click: () => { doc.rows.push({}); save(); M.render(); } } }, '＋ コホートを追加')),
      valid.length ? h('div.card', { style: { marginTop: '14px' } }, h('h3', '継続率ヒートマップ（%）'), M.Charts.heat(Array.from({ length: N }, (_, i) => (i + 1) + 'か月後'), valid.map(r => ({ label: r.cohort, cells: Array.from({ length: N }, (_, i) => C.pct(r['m' + (i + 1)], r.size)) })), { fmt: v => U.pct(v, 0) })) : null);
  }
  function bottleneck(periods, byPeriod) {
    if (periods.length < 2) return needData(['2期間以上の月次実績'], '前期との比較で悪化した指標を検出します。');
    const last = byPeriod[byPeriod.length - 1], prev = byPeriod[byPeriod.length - 2];
    const found = [];
    Object.entries(M.METRIC_DEFS).forEach(([k, d]) => {
      const a = C.metric(k, last), b = C.metric(k, prev); if (a == null || b == null || b === 0) return;
      const chg = (a - b) / Math.abs(b) * 100; const worse = d.lower ? chg > 10 : chg < -10;
      if (worse && !['adCost', 'impressions', 'reach'].includes(k)) found.push({ k, d, a, b, chg });
    });
    found.sort((x, y) => Math.abs(y.chg) - Math.abs(x.chg));
    const st = [['表示→クリック', 'ctr'], ['クリック→問い合わせ', null], ['問い合わせ→商談', null], ['商談→成約', 'closeRate']];
    const convs = [['表示→クリック', 'clicks', 'impressions'], ['クリック→問い合わせ', 'leads', 'clicks'], ['問い合わせ→商談', 'meetings', 'leads'], ['商談→成約', 'deals', 'meetings']].map(([n, a, b]) => ({ n, now: C.ppct(last, a, b), before: C.ppct(prev, a, b) }));
    return h('div',
      h('div.card', h('h2', '前期（' + periods[periods.length - 2] + '）→ 今期（' + periods[periods.length - 1] + '）で悪化した指標'),
        found.length ? h('div', found.map(f => h('div.sugg.bad', h('b', f.d.label), '：' + C.fmtMetric(f.k, f.b) + ' → ' + C.fmtMetric(f.k, f.a) + '（' + (f.chg > 0 ? '+' : '') + f.chg.toFixed(1) + '%）',
          h('div.why', '数値の変化は事実ですが、原因は未確定です。仮説を立てて検証してください。'),
          h('button.btn.sm', { on: { click: () => UI.recordDrawer('issue', null, { title: f.d.label + 'の悪化', current: periods[periods.length - 1] + '：' + C.fmtMetric(f.k, f.a), ideal: '前期水準 ' + C.fmtMetric(f.k, f.b) + ' 以上', gap: (f.chg > 0 ? '+' : '') + f.chg.toFixed(1) + '%', evidence: 'データ分析（実績データ ' + periods.slice(-2).join(' / ') + '）', foundAt: U.today(), status: '未対応', importance: Math.abs(f.chg) > 25 ? '高' : '中' }) } }, '課題として登録')))) : h('p', '10%以上悪化した指標はありません。')),
      h('div.card', { style: { marginTop: '14px' } }, h('h2', '段階別の転換率'), h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '段階'), h('th.num', '前期'), h('th.num', '今期'), h('th.num', '差'))),
        h('tbody', convs.map(c => h('tr', h('td', c.n), h('td.num', c.before == null ? '—' : U.pct(c.before, 2)), h('td.num', c.now == null ? '—' : U.pct(c.now, 2)), h('td.num', c.now != null && c.before != null ? h('span', { style: { color: c.now < c.before ? 'var(--bad)' : 'var(--ok)' } }, (c.now - c.before > 0 ? '+' : '') + (c.now - c.before).toFixed(2) + 'pt') : '—')))))),
        (() => { const w = convs.filter(c => c.now != null && c.before != null).sort((a, b) => (a.now - a.before) / (a.before || 1) - (b.now - b.before) / (b.before || 1))[0]; return w && w.now < w.before ? h('p.small', '最も悪化した段階：', h('b', w.n), '　→ この段階に関わる施策・訴求・導線を優先的に確認しましょう。') : null; })()));
  }

  // ---------- Initiatives ----------
  M.route('initiatives', () => {
    const rows = S.list('initiative');
    const iceRank = [...rows].filter(r => M.Calc.ice(r.data.ice) != null && !['完了', '中止'].includes(r.data.status)).sort((a, b) => M.Calc.ice(b.data.ice) - M.Calc.ice(a.data.ice)).slice(0, 5);
    const noBasis = rows.filter(r => U.isBlank(r.data.rationale) && U.isBlank(r.data.relResearch) && U.isBlank(r.data.relStrategy) && U.isBlank(r.data.relIssues));
    const events = rows.flatMap(r => [r.data.start && r.data.end ? { from: r.data.start, to: r.data.end, label: S.titleOf(r), id: r.id, kind: 'init' } : null, r.data.due ? { date: r.data.due, label: '⏰' + S.titleOf(r), id: r.id, color: 'var(--warn-weak)', kind: 'due' } : null].filter(Boolean));
    return M.page('initiatives', '施策管理', '施策の根拠・関連情報・KPI・ICEスコアを管理します。', h('div',
      rows.length ? h('div.grid.g2', { style: { marginBottom: '14px' } },
        h('div.card', h('h3', 'ICEスコア上位（未完了・優先順位の目安）'), iceRank.length ? M.Charts.hbar(iceRank.map(r => ({ label: S.titleOf(r), value: M.Calc.ice(r.data.ice) })), { max: 10, fmt: v => v.toFixed(1) }) : h('p.small.muted', '施策の詳細でICE（影響・確信度・容易さ）を評価すると表示されます。')),
        h('div.card', h('h3', 'ステータス別の件数'), M.Charts.pie(M.OPT.initStatus.map(s => ({ label: s, value: rows.filter(r => (r.data.status || 'アイデア') === s).length }))))) : null,
      noBasis.length ? h('div.sugg', '根拠や関連情報が紐付いていない施策が ' + noBasis.length + ' 件あります：', noBasis.slice(0, 5).map(r => h('span', ' ', UI.recordLink(r.id))), h('div.why', '「なぜこの施策をやるのか」を後から振り返れるよう、根拠・関連戦略・関連課題を紐付けましょう。')) : null,
      M.EntityList('initiative', { views: ['kanban', 'table', 'calendar'], columns: ['title', 'category', 'status', 'priority', 'ice', 'budget', 'owner', 'due'],
        renderView: { kanban: (rs, open) => M.kanban(rs, 'status', M.OPT.initStatus, r => [r.data.category, M.Calc.ice(r.data.ice) != null ? 'ICE ' + M.Calc.ice(r.data.ice).toFixed(1) : null, (r.data.owner ? M.Team.label(r.data.owner) : null), r.data.due ? '〆' + r.data.due : null].filter(Boolean).map(t => h('span', t)), open), calendar: () => M.calendarView(events, '_initCal') },
        extraActions: () => [{ label: 'タスクを追加', run: (r) => UI.recordDrawer('task', null, { initiative: [r.id], status: '未着手', date: localDay() }) }, { label: '検証を作成', run: (r) => UI.recordDrawer('experiment', null, { title: S.titleOf(r) + ' の検証', initiative: [r.id], hypothesis: r.data.relHypo || [] }) }, ...(M.GApps?.enabled() ? [M.GApps.draftAction('initiative')] : [])] })));
  });

  // ---------- Tasks ----------
  M.route('tasks', () => {
    const rows = S.list('task');
    const overdue = rows.filter(r => r.data.due && r.data.due < U.today() && r.data.status !== '完了');
    return M.page('tasks', 'タスク管理', '施策を日々の作業に分解して進捗を管理します。', h('div',
      M.GApps ? M.GApps.bar(' ToDo（タスク）') : null,
      overdue.length ? h('div.sugg.bad', '期限切れのタスクが ' + overdue.length + ' 件あります：', overdue.slice(0, 5).map(r => h('span', ' ', UI.recordLink(r.id)))) : null,
      rows.length ? h('div.card', { style: { marginBottom: '14px' } }, h('h3', '進み具合'), M.Charts.hbar(M.OPT.taskStatus.map(s => ({ label: s, value: rows.filter(r => (r.data.status || '未着手') === s).length, color: s === '完了' ? 'var(--ok)' : null })), { fmt: v => v + '件' })) : null,
      // a new task gets today as its 予定日 (shown on the calendar and in Google Calendar)
      M.EntityList('task', { views: ['kanban', 'table', 'calendar'], defaults: Object.assign({ date: localDay() }, M.Team?.me() ? { owner: M.Team.me(), status: '未着手' } : {}), extraActions: () => (M.GApps?.enabled() ? [M.GApps.draftAction('task')] : []),
        renderView: { kanban: (rs, open) => M.kanban(rs, 'status', M.OPT.taskStatus, r => [(r.data.owner ? M.Team.label(r.data.owner) : null), r.data.date ? '予定' + r.data.date : null, r.data.due ? '〆' + r.data.due : null, r.data.priority ? '優先度' + r.data.priority : null].filter(Boolean).map(t => h('span', t)), open),
          calendar: (rs) => h('div', M.calendarView(M.taskEvents(rs), '_taskCal'), h('p.small.muted', '予定日の日に表示します（予定日が空欄のタスクは期限の日。期限が別の日なら⏰も表示）。')) } })));
  });

  // ---------- Calendar ----------
  M.route('calendar', () => {
    const ev = [
      ...S.list('initiative').flatMap(r => [r.data.start && r.data.end ? { from: r.data.start, to: r.data.end, label: '施策：' + S.titleOf(r), id: r.id, kind: 'init' } : (r.data.start ? { date: r.data.start, label: '施策開始：' + S.titleOf(r), id: r.id, kind: 'init' } : null), r.data.due ? { date: r.data.due, label: '⏰施策期限：' + S.titleOf(r), id: r.id, color: 'var(--warn-weak)', kind: 'due' } : null]),
      ...M.taskEvents(S.list('task')),
      ...S.list('content').map(r => r.data.publishDate ? { date: r.data.publishDate, label: '📣' + S.titleOf(r), id: r.id, color: 'var(--ok-weak)', kind: 'pub' } : null),
      ...S.list('experiment').map(r => r.data.start ? { from: r.data.start, to: r.data.end || r.data.start, label: '🧪' + S.titleOf(r), id: r.id, color: 'var(--bad-weak)', kind: 'exp' } : null),
    ].filter(Boolean);
    const dl = S.currentBiz()?.data.deadline; if (dl) ev.push({ date: dl, label: '🎯目標達成期限', color: 'var(--bad-weak)', kind: 'goal' });
    // your Google Calendar events (read only), for the month on screen
    const cs = M.page._cal || (() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; })();
    const showG = M.GApps?.ready() && S.settings().calShowGoogle !== false;
    if (showG) ev.push(...M.GApps.monthEvents(cs.y, cs.m));
    const gToggle = M.GApps?.ready() ? h('label.row.small', { style: { gap: '6px' } }, (() => { const c = h('input', { type: 'checkbox', checked: showG }); c.addEventListener('change', () => { S.setSetting('calShowGoogle', c.checked); M.render(); }); return c; })(), 'Googleカレンダーの予定も表示') : null;
    return M.page('calendar', 'カレンダー', '施策・タスク・コンテンツ公開日・検証期間をまとめて表示します。', h('div', M.GApps ? M.GApps.bar('カレンダー・ToDo') : null, M.calendarView(ev, '_cal'),
      // swatch colors come from css/calendar.css (pale on PC = the label colors, strong dots on phones)
      h('div.legend.cal-legend', h('span', h('i.k-init'), '施策期間'), h('span', h('i.k-task'), 'タスク（予定日）'), h('span', h('i.k-due'), '期限'), h('span', h('i.k-pub'), '公開日・完了'), h('span', h('i.k-exp'), '検証・目標期限'), showG ? h('span', h('i.k-g'), 'G＝Googleカレンダーの予定（押すとGoogleで開く）') : null),
      gToggle));
  });

  // ---------- Budget ----------
  M.route('budget', () => {
    const rows = S.list('budget');
    const months = [...new Set(rows.map(r => r.data.month).filter(Boolean))].sort();
    const sum = (rs, k) => C.sumKnown(...rs.map(r => r.data[k]));
    const monthly = U.num(S.currentBiz()?.data.mktBudget);
    const cats = [...new Set(rows.map(r => r.data.category || '未分類'))];
    // double count check: same month+channel+category+title
    const keyOf = r => [r.data.month, r.data.channelName, r.data.category, r.data.title].join('|');
    const dup = rows.filter((r, i) => rows.findIndex(x => keyOf(x) === keyOf(r)) !== i);
    return M.page('budget', '予算管理', '費目ごとの予定額と実績額を管理します。実績が未確定の項目は消化率の計算から除外します。', h('div',
      h('div.grid.g4', UI.stat('予定額 合計', U.yen(sum(rows, 'planned'))), UI.stat('実績額 合計', sum(rows, 'actual') == null ? null : U.yen(sum(rows, 'actual')), rows.filter(r => r.data.actual == null).length + '件が未確定'),
        UI.stat('消化率（実績確定分）', (() => { const rs = rows.filter(r => U.num(r.data.actual) != null && U.num(r.data.planned)); const p = sum(rs, 'planned'); return p ? U.pct(sum(rs, 'actual') / p * 100, 0) : null; })()),
        UI.stat('月間マーケ予算（事業設定）', monthly == null ? null : U.yen(monthly), months.length && monthly != null ? '月平均予定 ' + U.yen((sum(rows, 'planned') || 0) / months.length) : null)),
      dup.length ? h('div.sugg.bad', { style: { marginTop: '10px' } }, '同じ月・チャネル・区分・費目の項目が重複しています（二重計上の可能性）：', dup.map(r => h('span', ' ', UI.recordLink(r.id)))) : null,
      months.length ? h('div.card', { style: { marginTop: '14px' } }, h('h3', '月別 予定と実績'), M.Charts.bar(months, [{ name: '予定', values: months.map(m => sum(rows.filter(r => r.data.month === m), 'planned')), color: '#CBD5E1' }, { name: '実績', values: months.map(m => sum(rows.filter(r => r.data.month === m), 'actual')) }], { legend: true })) : null,
      rows.length ? h('div.card', { style: { marginTop: '14px' } }, h('h3', '区分別の構成（予定額）'), M.Charts.pie(cats.map(c => ({ label: c, value: sum(rows.filter(r => (r.data.category || '未分類') === c), 'planned') || 0 })))) : null,
      cats.length ? h('div.card', { style: { marginTop: '14px' } }, h('h3', '区分別'), h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '区分'), h('th.num', '予定'), h('th.num', '実績'), h('th.num', 'CAC算入'))), h('tbody', cats.map(c => { const rs = rows.filter(r => (r.data.category || '未分類') === c); return h('tr', h('td', c), h('td.num', U.yen(sum(rs, 'planned'))), h('td.num', U.yen(sum(rs, 'actual'))), h('td.num', U.yen(sum(rs.filter(r => r.data.inCAC), 'actual')))); }))))) : null,
      h('div', { style: { marginTop: '14px' } }, M.EntityList('budget', { columns: ['title', 'category', 'channelName', 'month', 'planned', 'actual', 'inCAC'] }))));
  });
})(window.MOS);
