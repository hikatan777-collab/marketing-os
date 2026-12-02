/* Marketing OS — marketing design pages */
'use strict';
(function (M) {
  const { h, U, Store: S, UI } = M;
  const C = M.Calc;

  // ---------- 4P / 4C ----------
  M.route('p4c', () => M.framework('p4c', '4P・4C設計', '企業視点（4P）と顧客視点（4C）の両面からマーケティングミックスを設計します。', {},
    (doc, save) => {
      const P = [['product', 'Product：製品', 'value', 'Customer Value：顧客価値', '何を提供するか ⇔ 顧客にとっての価値は？'], ['price', 'Price：価格', 'cost', 'Cost：顧客の負担', 'いくらで売るか ⇔ 顧客が払う金額・時間・手間は？'], ['place', 'Place：流通', 'convenience', 'Convenience：利便性', 'どこで売るか ⇔ 顧客にとって買いやすいか？'], ['promotion', 'Promotion：販促', 'communication', 'Communication：対話', 'どう知らせるか ⇔ 顧客と双方向の関係を築けるか？']];
      return h('div', h('div.row', { style: { marginBottom: '10px' } }, h('a.btn.sm', { href: '#/product' }, '商品設計'), h('a.btn.sm', { href: '#/pricing' }, '価格設計'), h('a.btn.sm', { href: '#/channel' }, 'チャネル設計'), h('a.btn.sm', { href: '#/appeal' }, '訴求設計')),
        h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '企業視点（4P）'), h('th', '顧客視点（4C）'))),
          h('tbody', P.map(([a, al, b, bl, hint]) => h('tr', h('td', { style: { width: '50%' } }, UI.boundText(doc, a, al, save, { rows: 4 })), h('td', UI.boundText(doc, b, bl, save, { rows: 4, help: hint })))))) ),
        h('div.card', { style: { marginTop: '14px' } }, UI.boundText(doc, 'consistency', '一貫性チェック（4Pと4Cのズレ・ターゲットとの整合）', save, { kind: 'interp' })));
    }, 'その他'));

  // ---------- Product ----------
  M.route('product', () => M.page('product', '商品設計', '商品のコンセプト・機能・ベネフィット・保証を設計します。価格・原価も登録すると価格設計と連動します。',
    M.EntityList('product', { views: ['cards', 'table'], cardLines: ['concept', 'benefits', 'price', 'guarantee'] })));

  // ---------- Pricing ----------
  M.route('pricing', () => {
    const prods = S.list('product');
    const st = M.page._pricing = M.page._pricing || {};
    if (!prods.length) return M.page('pricing', '価格設計', '原価・競合価格・支払意思額から価格を決め、利益を自動計算します。', h('div.card', UI.empty('先に商品を登録してください（価格・原価を入力）。', '＋ 商品を登録', () => UI.recordDrawer('product', null))));
    if (!st.id || !S.get(st.id)) st.id = prods[0].id;
    const p = S.get(st.id); const d = p.data;
    const sel = h('select', { style: { width: 'auto' } }, prods.map(x => h('option', { value: x.id, selected: x.id === st.id }, S.titleOf(x))));
    sel.addEventListener('change', () => { st.id = sel.value; st.sim = null; M.render(); });
    // 人件費（作業の手間・1件あたり）も1件ごとの費用。空欄は0にせず除外（使っていない古いデータは今までどおり）
    const price = U.num(d.price), cost = U.num(d.cost), vc = U.num(d.varCost), lc = U.num(d.laborCost);
    const perUnit = (vc ?? 0) + (lc ?? 0); // 変動費 + 人件費 (blank ones left out)
    const notIn = [vc == null ? '変動費' : null, lc == null && M.Calc.laborUsed(d) ? '人件費' : null].filter(Boolean);
    if (st.sim == null) st.sim = price;
    const fixed = U.num(S.currentBiz()?.data.fixedCost);
    const out = h('div');
    const calc = () => {
      out.innerHTML = '';
      const sp = U.num(st.sim);
      if (sp == null || cost == null) { out.appendChild(h('div.sugg', '販売価格と原価を入力すると利益が計算されます。', h('div', h('button.btn.sm', { on: { click: () => UI.openRecord(p.id) } }, '商品情報を編集')))); return; }
      const unit = sp - cost - perUnit;
      const margin = sp ? unit / sp * 100 : null;
      const baseUnit = price != null ? price - cost - perUnit : null;
      const volRatio = baseUnit && unit > 0 ? baseUnit / unit : null;
      out.appendChild(h('div',
        h('div.grid.g4', UI.stat('1件あたり粗利益', U.yen(unit), notIn.length ? notIn.join('・') + 'は未入力（0として計算せず除外）' : '価格 − 原価 − 変動費' + (lc != null ? ' − 人件費' : '')), UI.stat('粗利率', margin == null ? null : U.pct(margin)),
          UI.stat('損益分岐販売数（月）', fixed != null && unit > 0 ? U.fmt(Math.ceil(fixed / unit)) + ' 件' : null, fixed == null ? '事業管理で固定費を入力' : '固定費 ÷ 1件あたり粗利'),
          UI.stat('現行価格と同じ粗利に必要な販売数', volRatio ? '×' + volRatio.toFixed(2) : null, price != null ? '現行価格 ' + U.yen(price) + ' 比' : '')),
        unit <= 0 ? h('div.sugg.bad', '販売するほど赤字になる価格です。') : null,
        h('div.card', { style: { marginTop: '14px' } }, h('h3', '価格の位置づけ'), (() => {
          const pts = [[lc != null ? '原価+変動費+人件費' : '原価+変動費', cost + perUnit], ['シミュレーション価格', sp], ['現行価格', price], ['競合価格', U.num(d.compPrice)], ['支払意思額', U.num(d.wtp)]].filter(x => x[1] != null);
          const comp = S.list('r-competitor').filter(r => U.num(r.data.price) != null).map(r => [S.titleOf(r), U.num(r.data.price)]);
          const all = [...pts, ...comp];
          return M.Charts.bar(all.map(x => x[0]), [{ name: '円', values: all.map(x => x[1]) }]);
        })(),
          U.num(d.wtp) != null && sp > U.num(d.wtp) ? h('div.sugg', '支払意思額を上回っています。価値の伝え方（RTB）か価格を見直しましょう。') : null)));
    };
    const range = h('input', { type: 'range', min: Math.max(0, Math.floor((cost || 0) * 0.8)), max: Math.ceil(Math.max(price || 0, U.num(d.wtp) || 0, U.num(d.compPrice) || 0, (cost || 0) * 3, 1000) * 1.5), step: 10, value: st.sim ?? 0, style: { width: '100%' } });
    const num = h('input', { type: 'text', value: st.sim ?? '', style: { width: '140px' } });
    range.addEventListener('input', () => { st.sim = Number(range.value); num.value = st.sim; calc(); });
    num.addEventListener('input', () => { st.sim = U.num(num.value); if (st.sim != null) range.value = st.sim; calc(); });
    calc();
    return h('div', UI.pageHead('価格設計', '販売価格を動かすと利益が自動計算されます。'), UI.guide('pricing'),
      h('div.card', h('div.row', h('label.fl', '商品'), sel, h('button.btn.sm', { on: { click: () => UI.openRecord(p.id) } }, '商品情報を編集')),
        h('div.kv', { style: { marginTop: '10px' } }, ['price:現行価格', 'cost:原価', 'varCost:変動費', ...(M.Calc.laborUsed(d) ? ['laborCost:人件費'] : []), 'compPrice:競合価格', 'wtp:支払意思額'].map(s => { const [k, l] = s.split(':'); return [h('dt', l), h('dd', d[k] != null ? U.yen(U.num(d[k])) : h('span.muted', '未入力'))]; }).flat(),
          h('dt', '割引'), h('dd', d.discount || '—'), h('dt', '支払方法'), h('dd', d.payment || '—'), h('dt', '価格設定根拠'), h('dd', d.priceRationale || h('span', { style: { color: 'var(--warn)' } }, '未記入（根拠を残しましょう）')))),
      h('div.card', { style: { marginTop: '14px' } }, h('h2', '価格シミュレーション'), h('div.row', { style: { flexWrap: 'nowrap' } }, range, num, h('span', '円')),
        h('div.row', { style: { marginTop: '6px' } }, h('button.btn.sm', { on: { click: async () => { if (await M.confirm('販売価格を ' + U.yen(st.sim) + ' に更新しますか？')) { S.update(p.id, { price: st.sim }); M.toast('更新しました'); M.render(); } } } }, 'この価格を商品の販売価格に設定'))),
      h('div', { style: { marginTop: '14px' } }, out));
  });

  // ---------- Channel ----------
  M.route('channel', () => M.page('channel', 'チャネル設計', 'チャネルごとの役割・購買フェーズ・予算・KPIを設計します。', h('div',
    M.EntityList('channel'),
    (() => { const rs = S.list('channel'); if (!rs.length) return null; const ph = M.OPT.phase;
      return h('div.card', { style: { marginTop: '14px' } }, h('h2', '購買フェーズ × チャネル'), h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', 'チャネル'), ph.map(p => h('th', p)))),
        h('tbody', rs.map(r => h('tr', h('td', UI.recordLink(r.id)), ph.map(p => h('td', { style: { textAlign: 'center' } }, (r.data.phase || []).includes(p) ? '●' : ''))))))),
        h('p.small.muted', '空白のフェーズは、顧客との接点が設計されていない段階です。'));
    })())));

  // ---------- Customer Journey ----------
  const JROWS = [['action', '顧客の行動'], ['thought', '顧客の思考'], ['emotion', '顧客の感情'], ['desire', '顧客の欲求'], ['anxiety', '顧客の不安'], ['touch', 'タッチポイント'], ['barrier', '購入障壁'], ['measure', '対応施策'], ['metric', '評価指標']];
  M.route('journey', () => {
    const doc = S.doc('journey', { stages: M.OPT.phase.map(n => ({ id: U.uid('st_'), name: n, cells: {} })), personaId: null });
    const save = U.debounce(() => S.saveDoc('journey', doc, { quiet: true }), 400);
    const personas = S.list('persona');
    const ps = h('select', { style: { width: 'auto' } }, h('option', { value: '' }, '対象ペルソナ：未選択'), personas.map(p => h('option', { value: p.id, selected: doc.personaId === p.id }, S.titleOf(p))));
    ps.addEventListener('change', () => { doc.personaId = ps.value || null; save(); });
    const emo = ['😣', '😟', '😐', '🙂', '😄'];
    const table = h('table',
      h('thead', h('tr', h('th.rowh', 'ステージ'), doc.stages.map((st, i) => {
        const nm = h('input', { type: 'text', value: st.name, style: { fontWeight: 600, border: 0, background: 'transparent', color: 'inherit' } }); nm.addEventListener('input', () => { st.name = nm.value; save(); });
        return h('th', h('div.row', { style: { flexWrap: 'nowrap' } }, nm,
          h('button.btn.sm.ghost', { title: '左へ', on: { click: () => { if (i > 0) { [doc.stages[i - 1], doc.stages[i]] = [doc.stages[i], doc.stages[i - 1]]; save(); M.render(); } } } }, '◀'),
          h('button.btn.sm.ghost', { title: '右へ', on: { click: () => { if (i < doc.stages.length - 1) { [doc.stages[i + 1], doc.stages[i]] = [doc.stages[i], doc.stages[i + 1]]; save(); M.render(); } } } }, '▶'),
          UI.delBtn(() => st.name, () => { const k = doc.stages.indexOf(st); if (k >= 0) doc.stages.splice(k, 1); S.saveDoc('journey', doc); M.render(); }, { note: 'このステージに書いた内容もすべて消えます。' })));
      }))),
      h('tbody',
        h('tr', h('th.rowh', '感情の起伏'), doc.stages.map(st => { const s = h('select', { style: { width: 'auto' } }, h('option', { value: '' }, '—'), emo.map((e, i) => h('option', { value: i + 1, selected: U.num(st.mood) === i + 1 }, e + ' ' + (i + 1)))); s.addEventListener('change', () => { st.mood = s.value ? Number(s.value) : null; save(); }); return h('td', s); })),
        JROWS.map(([k, l]) => h('tr', h('th.rowh', l), doc.stages.map(st => { const ta = h('textarea', { value: st.cells[k] || '', rows: 3 }); ta.addEventListener('input', () => { st.cells[k] = ta.value; save(); }); return h('td', ta); }))),
        h('tr', h('th.rowh', '紐付く施策'), doc.stages.map(st => h('td', S.list('initiative').filter(i => i.data.phase === st.name).map(i => h('div.small', UI.recordLink(i.id))))))));
    const moods = doc.stages.map(s => U.num(s.mood));
    return h('div', UI.pageHead('カスタマージャーニー', '横軸にステージ、縦軸に観点。ステージは追加・削除・並び替えできます。', [ps,
      h('button.btn', { on: { click: async () => { const n = await M.prompt('ステージを追加', 'ステージ名'); if (n) { doc.stages.push({ id: U.uid('st_'), name: n, cells: {} }); S.saveDoc('journey', doc); M.render(); } } } }, '＋ ステージ追加'),
      h('button.btn', { on: { click: () => window.print() } }, '印刷')]), UI.guide('journey'),
      moods.some(m => m != null) ? h('div.card', { style: { marginBottom: '14px' } }, h('h3', '感情曲線'), M.Charts.line(doc.stages.map(s => s.name), [{ name: '感情', values: moods }], { height: 160 })) : null,
      h('div.journey.card', { style: { padding: 0 } }, table),
      h('p.small.muted', '施策管理で施策の「購買フェーズ」をステージ名と同じにすると、「紐付く施策」に表示されます。'));
  });

  // ---------- Funnel ----------
  M.route('funnel', () => {
    const doc = S.doc('funnel', { stages: [{ name: '認知（表示）', target: null, actual: null, measure: '' }, { name: '興味（クリック）', target: null, actual: null }, { name: '検討（問い合わせ）', target: null, actual: null }, { name: '商談', target: null, actual: null }, { name: '購入（成約）', target: null, actual: null }] });
    const save = () => S.saveDoc('funnel', doc, { quiet: true });
    const chartBox = h('div');
    const tableBox = h('div');
    const fill = () => {
      // pull from latest actuals
      const acts = S.list('actual'); if (!acts.length) return M.toast('データ分析に実績データがありません');
      const last = [...new Set(acts.map(a => a.data.period))].sort().pop();
      const agg = C.aggregate(acts.filter(a => a.data.period === last));
      const keys = ['impressions', 'clicks', 'leads', 'meetings', 'deals'];
      doc.stages.forEach((s, i) => { if (keys[i] && agg[keys[i]] != null) s.actual = agg[keys[i]]; });
      save(); M.toast(last + ' の実績を反映しました'); M.render();
    };
    const draw = () => {
      chartBox.innerHTML = ''; chartBox.appendChild(M.Charts.funnel(doc.stages.map(s => ({ name: s.name, value: U.num(s.actual), target: U.num(s.target) }))));
      tableBox.innerHTML = '';
      let worst = null;
      const rows = doc.stages.map((s, i) => {
        const prev = doc.stages[i - 1];
        const conv = i ? C.pct(s.actual, prev.actual) : null; const tconv = i ? C.pct(s.target, prev.target) : null;
        const gap = conv != null && tconv != null ? conv - tconv : null;
        if (gap != null && (worst == null || gap < worst.gap)) worst = { gap, name: s.name };
        const ni = (k, ph) => { const e = h('input.cell', { type: 'text', value: s[k] ?? '', placeholder: ph }); e.addEventListener('change', () => { s[k] = k === 'name' || k === 'measure' ? e.value : U.num(e.value); save(); draw(); }); return e; };
        return h('tr', h('td', ni('name')), h('td', ni('target', '目標人数')), h('td', ni('actual', '実績人数')),
          h('td.num', conv == null ? '—' : U.pct(conv)), h('td.num', conv == null ? '—' : U.pct(100 - conv)), h('td.num', tconv == null ? '—' : U.pct(tconv)),
          h('td.num', gap == null ? '—' : h('span', { style: { color: gap < 0 ? 'var(--bad)' : 'var(--ok)' } }, (gap > 0 ? '+' : '') + gap.toFixed(1) + 'pt')),
          h('td', ni('measure', '対応施策')), h('td', UI.delBtn(() => s.name || 'このステージ', () => { const k = doc.stages.indexOf(s); if (k >= 0) doc.stages.splice(k, 1); save(); M.render(); })));
      });
      tableBox.appendChild(h('div', h('div.table-wrap', h('table.tbl', h('thead', h('tr', ['ステージ', '目標人数', '実績人数', '転換率', '離脱率', '目標転換率', '目標との差', '対応施策', ''].map(x => h('th', x)))), h('tbody', rows))),
        worst && worst.gap < 0 ? h('div.sugg.bad', { style: { marginTop: '10px' } }, 'ボトルネック候補：「' + worst.name + '」の転換率が目標を ' + Math.abs(worst.gap).toFixed(1) + 'pt 下回っています。',
          h('div.why', 'これは数値上の事実です。原因は別途、仮説として検証してください。'),
          h('button.btn.sm', { on: { click: () => UI.recordDrawer('issue', null, { title: '「' + worst.name + '」の転換率が目標未達', current: '転換率が目標を ' + Math.abs(worst.gap).toFixed(1) + 'pt 下回る', evidence: 'マーケティングファネル（' + U.today() + '時点）', foundAt: U.today(), status: '未対応', importance: '高' }) } }, '課題として登録')) : null));
    };
    draw();
    return h('div', UI.pageHead('マーケティングファネル', 'ステージは業種に合わせて変更できます。', [
      h('button.btn', { on: { click: () => { doc.stages.push({ name: '新しいステージ', target: null, actual: null }); save(); M.render(); } } }, '＋ ステージ追加'),
      h('button.btn', { on: { click: fill } }, '⇩ 最新月の実績を反映')]), UI.guide('funnel'),
      h('div.card', chartBox), h('div', { style: { marginTop: '14px' } }, tableBox));
  });

  // ---------- Appeal / Content ----------
  M.route('appeal', () => M.page('appeal', '訴求設計', 'ターゲットの悩みに対する訴求軸・コピー・RTB・オファー・CTAを設計します。',
    M.EntityList('appeal', { views: ['cards', 'table'], cardLines: ['axis', 'copy', 'pain', 'cta'], extraActions: () => [{ label: 'コンテンツ企画を作成', run: (r) => UI.recordDrawer('content', null, Object.assign({}, r.data, { title: '【企画】' + S.titleOf(r), appealRef: [r.id], status: '企画', attachments: [] })) }] })));

  M.route('content', () => M.page('content', 'コンテンツ企画', '訴求をコンテンツに落とし込み、制作進捗と検証結果を管理します。', h('div',
    h('div.sugg.info', 'SNSリサーチ・広告リサーチの詳細画面にある「コンテンツ企画に転用」から、参考情報を引き継いで企画を作成できます。'),
    M.EntityList('content', { views: ['kanban', 'table'], renderView: { kanban: (rows, open) => M.kanban(rows, 'status', M.ENTITIES.content.fields.find(f => f.key === 'status').options, r => [r.data.medium, r.data.publishDate].filter(Boolean).join('・'), open) } }))));
})(window.MOS);
