/* Marketing OS — 戦略マップ (strategy map: 6 connected questions) and 目標ツリー (goal tree with automatic calculation).
   Route: 'flow' (menu 「戦略マップ」). Data: per-business docs 'strategyMap' and 'goalTree' (synced like every other doc).
   The pure calculation M.Tree.solve is tested in js/tests.js. */
'use strict';
(function (M) {
  const { h, U, Store: S, UI } = M;
  const Tr = M.Tree = {};
  const SM = M.StrategyMap = {};
  const C = M.Calc;

  // ======================= Goal tree: pure parts =======================
  Tr.UNITS = ['円', '人', '件', '%', '回', '個', '時間'];
  Tr.COUNT_UNITS = ['人', '件', '回', '個'];
  Tr.OPS = { mul: '掛け算', sum: '足し算' };
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const factor = (v, unit) => (unit === '%' ? v / 100 : v); // a % value takes part in a product as a ratio (30 → 0.30)
  const unfactor = (x, unit) => (unit === '%' ? x * 100 : x);

  // nodes: [{ id, parentId, kind, unit, op, ... }]; valueOf(node) → number | null (the entered value).
  // For every node with op 'mul' / 'sum' and children: when exactly one of {node, children} is missing, it is calculated.
  // Repeats until nothing changes. Entered values are never changed; when all are entered and they do not agree,
  // the node is listed in mismatches (expected = what the children give). Missing stays null (never 0). No division by 0.
  Tr.solve = (nodes, valueOf = (n) => n.target) => {
    const list = (nodes || []).filter(n => n && n.kind !== 'action');
    const values = {}, computed = new Set(), negative = new Set(), mismatches = {};
    list.forEach(n => { const v = U.num(valueOf(n)); values[n.id] = isNum(v) ? v : null; });
    const kidsOf = {};
    list.forEach(n => { if (n.parentId) (kidsOf[n.parentId] = kidsOf[n.parentId] || []).push(n); });
    const groups = list.filter(p => (p.op === 'mul' || p.op === 'sum') && (kidsOf[p.id] || []).length);
    const combine = (p, kids) => p.op === 'sum'
      ? kids.reduce((a, k) => a + values[k.id], 0)
      : unfactor(kids.reduce((a, k) => a * factor(values[k.id], k.unit), 1), p.unit);
    let changed = true, guard = 0;
    while (changed && guard++ < list.length + 2) {
      changed = false;
      for (const p of groups) {
        const kids = kidsOf[p.id];
        const unknown = [p, ...kids].filter(x => values[x.id] == null);
        if (unknown.length !== 1) continue;
        const u = unknown[0];
        let v = null;
        if (u === p) v = combine(p, kids);
        else {
          const others = kids.filter(k => k !== u);
          if (p.op === 'sum') v = values[p.id] - others.reduce((a, k) => a + values[k.id], 0);
          else {
            const prod = others.reduce((a, k) => a * factor(values[k.id], k.unit), 1);
            if (prod === 0) continue; // never divide by zero
            v = unfactor(factor(values[p.id], p.unit) / prod, u.unit);
          }
        }
        if (!isNum(v)) continue;
        values[u.id] = v; computed.add(u.id); if (v < 0) negative.add(u.id); changed = true;
      }
    }
    for (const p of groups) {
      const kids = kidsOf[p.id];
      if (values[p.id] == null || kids.some(k => values[k.id] == null)) continue;
      const exp = combine(p, kids), val = values[p.id];
      if (Math.abs(exp - val) > Math.max(1e-9, Math.abs(val) * 0.001)) mismatches[p.id] = exp;
    }
    return { values, computed, negative, mismatches };
  };

  // templates (one click by default). opts: { target, price, rate }
  Tr.TEMPLATES = {
    shop: { label: '店舗・EC', formula: '売上 ＝ 客数 × 客単価', priceQ: '1人あたりの購入金額（客単価）は？', priceHelp: '1回の買い物で使われる金額の平均です。事業管理の販売価格が入っていれば、最初から入っています。' },
    btob: { label: 'BtoB（法人向け）', formula: '売上 ＝ 商談数 × 成約率 × 1件の単価', priceQ: '1件あたりの成約金額は？', priceHelp: '1つの契約で入る金額の平均です。', rateQ: '商談のうち何％が契約になりますか？（成約率・分かれば）' },
    member: { label: '会員・定期購入', formula: '売上 ＝ 会員数 × 月額', priceQ: '1人あたりの月額は？', priceHelp: '会員1人が1か月に払う金額です。' },
  };
  Tr.makeTemplate = (key, o = {}) => {
    const id = () => U.uid('n_');
    const num = (v) => { const n = U.num(v); return isNum(n) ? n : null; };
    const root = { id: id(), parentId: null, kind: 'goal', label: '売上', unit: '円', target: num(o.target), op: 'mul', actualAuto: 'sales' };
    const kpi = (parent, label, unit, target, op = null) => ({ id: id(), parentId: parent.id, kind: 'kpi', label, unit, target: num(target), op });
    if (key === 'btob') {
      return [root, kpi(root, '商談数', '件'), kpi(root, '成約率', '%', o.rate), kpi(root, '1件の単価', '円', o.price)];
    }
    if (key === 'member') {
      const a = kpi(root, '会員数', '人', null, 'sum');
      return [root, a, kpi(root, '月額', '円', o.price), kpi(a, '続けている会員', '人'), kpi(a, '新しい会員', '人')];
    }
    const a = kpi(root, '客数', '人', null, 'sum');
    return [root, a, kpi(root, '客単価', '円', o.price), kpi(a, '新規のお客様', '人'), kpi(a, 'リピートのお客様', '人')];
  };

  // ======================= Goal tree: data =======================
  Tr.get = () => (S.hasDoc('goalTree') && (S.doc('goalTree').nodes || []).length ? S.doc('goalTree') : null);
  Tr.save = (t) => S.saveDoc('goalTree', t);
  Tr.create = (key, opts) => {
    const t = S.hasDoc('goalTree') ? S.doc('goalTree') : { _versions: [] };
    t.nodes = Tr.makeTemplate(key, opts); t.template = key;
    Tr.save(t); S.log('目標ツリーを作成しました', '#/flow');
    return t;
  };
  Tr.root = (t) => (t?.nodes || []).find(n => !n.parentId) || null;
  Tr.node = (t, id) => (t?.nodes || []).find(n => n.id === id) || null;
  Tr.kids = (t, id) => (t?.nodes || []).filter(n => n.parentId === id);
  Tr.numKids = (t, id) => Tr.kids(t, id).filter(n => n.kind !== 'action');
  Tr.removeNode = (t, id) => {
    const gone = new Set([id]); let grew = true;
    while (grew) { grew = false; t.nodes.forEach(n => { if (n.parentId && gone.has(n.parentId) && !gone.has(n.id)) { gone.add(n.id); grew = true; } }); }
    t.nodes = t.nodes.filter(n => !gone.has(n.id));
    Tr.save(t);
  };
  // an action (施策) under a goal / KPI node: creates the initiative record and the node that points to it
  Tr.addAction = (t, parentId, o) => {
    const p = Tr.node(t, parentId);
    const rec = S.create('initiative', { title: o.title, owner: o.owner || null, due: o.due || null, status: '未着手', purpose: p ? '目標ツリーの「' + p.label + '」を伸ばすため' : null });
    t.nodes.push({ id: U.uid('n_'), parentId, kind: 'action', label: o.title, initiativeId: rec.id });
    Tr.save(t);
    return rec;
  };
  // actual sales of a month: typed in 損益計画と実績, otherwise the 実績データ (same rule as the P&L page)
  Tr.autoSales = (month) => {
    if (!M.Fin) return null;
    const pl = S.list('plmonth').find(r => r.data.month === month);
    const auto = M.Fin.actualsByMonth(S.list('actual'))[month] || {};
    return M.Fin.plRow(pl?.data || {}, auto).act.sales;
  };
  // targets and actuals of every node (actuals: typed for the month, the root's sales automatically)
  Tr.compute = (t, month) => {
    const nodes = t?.nodes || [];
    const auto = new Set();
    const actualOf = (n) => {
      const typed = U.num(n.actuals?.[month]); if (typed != null) return typed;
      if (n.actualAuto === 'sales') { const v = Tr.autoSales(month); if (v != null) { auto.add(n.id); return v; } }
      return null;
    };
    return { tv: Tr.solve(nodes, n => n.target), av: Tr.solve(nodes, actualOf), auto };
  };
  Tr.fmt = (v, unit) => {
    if (v == null || !isFinite(v)) return '—';
    if (unit === '円') return U.yen(Math.round(v));
    if (unit === '%') return U.pct(v, 1);
    // counts of people / deals / times / pieces: a calculated 401.3 means "402 are needed" (rounded up for display only)
    if (Tr.COUNT_UNITS.includes(unit)) return U.fmt(Math.ceil(v - 1e-9), { digits: 0 }) + unit;
    return U.fmt(v,{ digits: Math.abs(v) >= 100 || Number.isInteger(v) ? 0 : 1 }) + (unit || '');
  };
  Tr.rate = (actual, target) => C.achievement(actual, target);
  const rateTone = (a) => (a == null ? '' : a >= 100 ? 'ok' : a >= 70 ? 'warn' : 'bad');

  // ======================= month shown in the tree =======================
  const st = () => (M.page._gt = M.page._gt || { month: U.today().slice(0, 7), closed: {} });
  const monthLabel = (ym) => { const [y, m] = String(ym).split('-'); return y + '年' + Number(m) + '月'; };
  const addMonths = (ym, n) => (M.Fin ? M.Fin.addMonths(ym, n) : ym);

  // ======================= small dialog helper (unsaved input is checked on close) =======================
  const formDialog = ({ title, intro, fields, data, saveLabel = '保存', onSave, extra }) => {
    const form = UI.form(fields, data || {});
    let m;
    const save = () => {
      const d = form.get();
      const err = UI.validate(fields, d); if (err) { M.toast(err); return false; }
      if (onSave(d) === false) return false;
      form.markClean(); m.close(); return true;
    };
    m = M.modal({
      kind: 'dialog', title, body: h('div', intro || null, form.el),
      foot: [h('div.row', extra ? extra(save) : null), h('div.row', h('button.btn', { type: 'button', on: { click: () => m.close() } }, 'キャンセル'), h('button.btn.primary', { type: 'button', on: { click: save } }, saveLabel))],
    });
    UI.trackForm(form, m.el);
    return { m, form };
  };
  // after the page has been drawn again (saving re-renders it ~120ms later)
  const scrollToTree = () => setTimeout(() => document.getElementById('gt-section')?.scrollIntoView({ block: 'start' }), 300);

  // ======================= Goal tree: dialogs =======================
  SM.openWizard = () => {
    const biz = S.currentBiz(); if (!biz) return M.toast('先に事業を登録してください');
    const d = biz.data;
    let key = 'shop', typed = false, done = false;
    const target = h('input', { type: 'text', inputmode: 'decimal', value: d.salesTarget ?? '', placeholder: '例：1,000,000' });
    const price = h('input', { type: 'text', inputmode: 'decimal', value: d.price ?? '', placeholder: '例：5,000' });
    const rate = h('input', { type: 'text', inputmode: 'decimal', placeholder: '例：20（分からなければ空欄）' });
    [target, price, rate].forEach(i => i.addEventListener('input', () => { typed = true; }));
    const priceLabel = h('label.fl'), priceHelp = h('div.help'), rateBox = h('div.field', h('label.fl', Tr.TEMPLATES.btob.rateQ), rate, h('div.help', '分かると、必要な商談数が自動で計算されます。'));
    const formula = h('div.small.muted');
    const tplBtns = h('div.row.gt-tpl');
    const draw = () => {
      const tp = Tr.TEMPLATES[key];
      priceLabel.textContent = tp.priceQ; priceHelp.textContent = tp.priceHelp + ' 下の数字（客数など）の計算に使われます。';
      rateBox.style.display = key === 'btob' ? '' : 'none';
      formula.textContent = 'できあがる形：' + tp.formula;
      tplBtns.innerHTML = '';
      Object.entries(Tr.TEMPLATES).forEach(([k, v]) => tplBtns.appendChild(h('button.btn.sm' + (k === key ? '.primary' : ''), { type: 'button', 'aria-pressed': String(k === key), on: { click: () => { key = k; draw(); } } }, v.label)));
    };
    draw();
    const create = () => {
      const tv = U.num(target.value);
      if (target.value.trim() && tv == null) return M.toast('売上目標を数字で入力してください');
      Tr.create(key, { target: tv, price: U.num(price.value), rate: U.num(rate.value) });
      done = true; m.close();
      M.toast(tv != null ? '目標ツリーを作りました。必要な数字を自動で計算しました' : '目標ツリーを作りました。売上目標を入れると自動で計算されます');
      scrollToTree();
    };
    const m = M.modal({
      kind: 'dialog', title: '目標ツリーを作る（1分）',
      body: h('div',
        h('p.small', { style: { marginTop: 0 } }, '2つの数字を入れるだけで、目標を達成するのに必要な数字（客数など）を自動で計算します。あとから自由に直せます。'),
        h('div.field', h('label.fl', 'お店・事業の形'), tplBtns, formula),
        h('div.field', h('label.fl', '今月いくら売りたいですか？（1か月の売上目標・円）'), target, h('div.help', 'ツリーの一番上の目標になります。事業管理の「月間売上目標」が入っていれば、最初から入っています。')),
        h('div.field', priceLabel, price, priceHelp),
        rateBox),
      foot: [h('span'), h('div.row', h('button.btn', { type: 'button', on: { click: () => m.close() } }, 'キャンセル'), h('button.btn.primary', { type: 'button', on: { click: create } }, '作成する'))],
    });
    UI.trackForm({ dirty: () => typed && !done }, m.el);
    setTimeout(() => target.focus(), 30);
  };

  SM.editNode = (id) => {
    const t = Tr.get(); const n = Tr.node(t, id); if (!n) return;
    if (n.kind === 'action') return n.initiativeId && S.get(n.initiativeId) ? UI.openRecord(n.initiativeId) : null;
    const month = st().month;
    const { tv } = Tr.compute(t, month);
    const units = Tr.UNITS.includes(n.unit) || !n.unit ? Tr.UNITS : [n.unit, ...Tr.UNITS];
    const autoSales = n.actualAuto === 'sales' ? Tr.autoSales(month) : null;
    const fields = [
      { key: 'label', label: '名前', type: 'text', required: true, placeholder: '例：客数' },
      { key: 'unit', label: '単位', type: 'select', options: units },
      { key: 'target', label: '目標（1か月）', type: 'number', placeholder: '空欄なら自動計算',
        help: n.target == null && tv.values[n.id] != null ? '空欄のままなら自動計算：' + Tr.fmt(tv.values[n.id], n.unit) : 'つながっている数字のうち1つだけ空欄なら、その数字が自動で計算されます。' },
      { key: 'actual', label: monthLabel(month) + 'の実績', type: 'number', placeholder: '分かれば入力',
        help: autoSales != null ? '空欄のままなら実績データから自動：' + Tr.fmt(autoSales, n.unit) : n.actualAuto === 'sales' ? '空欄なら、データ分析・損益計画の実績（売上）が入ると自動で表示されます。' : '入れると、目標に対する達成の色が付きます。' },
      { key: 'op', label: '下の数字とのつながり', type: 'select', options: ['mul', 'sum'], labels: { mul: '掛け算（例：客数 × 客単価）', sum: '足し算（例：新規 ＋ リピート）' },
        help: '「—」はつながりなし（自動計算しません）。' + (Tr.numKids(t, n.id).length ? '' : '下に数字を追加すると使われます。') },
    ];
    const data = { label: n.label, unit: n.unit || '', target: n.target, actual: U.num(n.actuals?.[month]), op: n.op || null };
    const apply = (d) => {
      const tt = Tr.get(); const x = Tr.node(tt, id); if (!x) { M.toast('この数字は削除されています'); return false; }
      const tg = U.num(d.target), ac = U.num(d.actual);
      if (!U.isBlank(d.target) && tg == null) { M.toast('目標は数字で入力してください'); return false; }
      if (!U.isBlank(d.actual) && ac == null) { M.toast('実績は数字で入力してください'); return false; }
      x.label = String(d.label).trim(); x.unit = d.unit || ''; x.target = tg; x.op = d.op || null;
      x.actuals = Object.assign({}, x.actuals); if (ac == null) delete x.actuals[month]; else x.actuals[month] = ac;
      Tr.save(tt);
    };
    const isRoot = !n.parentId;
    const { m } = formDialog({
      title: (isRoot ? '目標' : '数字') + '：' + n.label,
      intro: tv.mismatches[n.id] != null ? h('div.sugg', '下の数字の' + (n.op === 'sum' ? '合計' : '掛け算') + 'と合いません：' + Tr.fmt(tv.mismatches[n.id], n.unit) + '（入力した数字はそのままです）') : null,
      fields, data, onSave: apply,
      extra: (save) => [
        h('button.btn.sm', { type: 'button', on: { click: () => { if (save()) SM.openAddChild(id); } } }, '＋ 下に数字を追加'),
        h('button.btn.sm', { type: 'button', on: { click: () => { if (save()) SM.openAddAction(id); } } }, '＋ 施策を追加'),
        UI.delBtn(isRoot ? '目標ツリー全体' : n.label, () => { const tt = Tr.get(); if (isRoot) { tt.nodes = []; Tr.save(tt); } else Tr.removeNode(tt, id); m.close(); M.toast('削除しました'); },
          { cls: '.danger', note: isRoot ? 'ツリーのすべての数字と施策のつながりが消えます（施策の記録そのものは施策管理に残ります）。' : '下につながる数字・施策も一緒にツリーから外れます（施策の記録そのものは施策管理に残ります）。' })],
    });
  };

  SM.openAddChild = (parentId) => {
    const t = Tr.get(); const p = Tr.node(t, parentId); if (!p) return;
    formDialog({
      title: '「' + p.label + '」の下に数字を追加',
      intro: h('p.small', { style: { marginTop: 0 } }, '「' + p.label + '」を分けた数字を追加します。例：売上 → 客数 × 客単価、客数 → 新規 ＋ リピート'),
      fields: [
        { key: 'label', label: '名前', type: 'text', required: true, placeholder: '例：新規のお客様' },
        { key: 'unit', label: '単位', type: 'select', options: Tr.UNITS },
        { key: 'target', label: '目標（1か月）', type: 'number', placeholder: '空欄なら自動計算', help: '分からなければ空欄でかまいません。ほかの数字から自動で計算されます。' },
      ],
      data: { unit: p.unit === '円' ? '人' : p.unit },
      saveLabel: '追加する',
      onSave: (d) => {
        const tt = Tr.get(); const pp = Tr.node(tt, parentId); if (!pp) return false;
        const tg = U.num(d.target);
        if (!U.isBlank(d.target) && tg == null) { M.toast('目標は数字で入力してください'); return false; }
        const unit = d.unit || '';
        tt.nodes.push({ id: U.uid('n_'), parentId, kind: 'kpi', label: String(d.label).trim(), unit, target: tg, op: null });
        if (!pp.op) { pp.op = unit === pp.unit ? 'sum' : 'mul'; M.toast('「' + pp.label + '」＝下の数字の' + Tr.OPS[pp.op] + 'にしました（数字を押すと変えられます）', 4000); }
        Tr.save(tt);
      },
    });
  };

  SM.openAddAction = (parentId) => {
    const t = Tr.get(); if (!t) return SM.openWizard();
    const opts = t.nodes.filter(n => n.kind !== 'action');
    const def = Tr.node(t, parentId) && Tr.node(t, parentId).kind !== 'action' ? parentId : SM.defaultActionParent(t);
    formDialog({
      title: '施策を追加',
      intro: h('p.small', { style: { marginTop: 0 } }, '目標の数字を伸ばすための打ち手です。「施策管理」にも登録され、担当者と期限はカレンダー・チームの仕事に出ます。'),
      fields: [
        { key: 'title', label: '施策名', type: 'text', required: true, placeholder: '例：インスタで週3回、調理15分の動画を投稿', help: '何をするかを短く書きます。' },
        { key: 'parentId', label: 'どの数字を伸ばす施策ですか？', type: 'select', options: opts.map(n => n.id), labels: Object.fromEntries(opts.map(n => [n.id, n.label])), required: true },
        { key: 'owner', label: '担当者', type: 'member', help: '誰がやるか（⑥ 誰がいつやる）に使われます。' },
        { key: 'due', label: '期限', type: 'date', help: 'いつまでにやるか。カレンダーに表示されます。' },
      ],
      data: { parentId: def, owner: M.Team?.me() || null },
      saveLabel: '追加する',
      onSave: (d) => { const tt = Tr.get(); if (!tt || !Tr.node(tt, d.parentId)) return false; Tr.addAction(tt, d.parentId, { title: String(d.title).trim(), owner: d.owner, due: d.due }); M.toast('施策を追加しました'); },
    });
  };
  SM.defaultActionParent = (t) => {
    const nums = (t?.nodes || []).filter(n => n.kind !== 'action');
    const leaf = nums.find(n => n.parentId && !Tr.numKids(t, n.id).length);
    return (leaf || nums[0] || {}).id || null;
  };
  SM.addTask = (init) => UI.recordDrawer('task', null, { title: '', initiative: [init.id], owner: init.data.owner || M.Team?.me() || null, date: U.today(), status: '未着手' });

  // ======================= Strategy map: answers =======================
  const mapDoc = () => (S.hasDoc('strategyMap') ? S.doc('strategyMap') : { _versions: [] });
  const pick = (saved, cands) => {
    if (!U.isBlank(saved)) return { v: String(saved), src: null };
    for (const [v, src] of cands) if (!U.isBlank(v)) return { v: String(v), src };
    return { v: '', src: null };
  };
  SM.who = () => {
    const sv = mapDoc().who || {};
    const p = S.list('persona').find(x => x.data.title) || null;
    const sg = S.list('segment').find(x => x.data.decision === 'メインターゲット') || null;
    const pSrc = p ? 'ペルソナ「' + U.truncate(p.data.title, 16) + '」から' : null, sSrc = sg ? 'メインターゲットから' : null;
    return {
      customer: pick(sv.customer, [[p && (p.data.basic ? p.data.title + '（' + U.truncate(p.data.basic, 40) + '）' : p.data.title), pSrc], [sg?.data.title, sSrc]]),
      pain: pick(sv.pain, [[p?.data.pains, pSrc], [sg?.data.needs, sSrc]]),
      where: pick(sv.where, [[p?.data.info, pSrc]]),
    };
  };
  SM.what = () => {
    const sv = mapDoc().what || {};
    const biz = S.currentBiz()?.data || {};
    const chosen = sv.productId ? S.get(sv.productId) : null;
    const prod = chosen || (sv.product ? null : S.list('product').find(x => x.data.title) || null);
    const usp = S.hasDoc('usp') ? S.doc('usp').usp : null;
    const product = chosen ? { v: chosen.data.title, src: null } : pick(sv.product, [[prod?.data.title, '商品設計から'], [biz.offerings, '事業管理から']]);
    const reason = pick(sv.reason, [[usp, 'USP・差別化から'], [prod?.data.concept, '商品設計から']]);
    // price / cost: the product record when it has a price, otherwise the business
    const src = prod && U.num(prod.data.price) != null ? prod : null;
    const d = src ? src.data : biz;
    const price = U.num(d.price), cost = U.num(d.cost), varCost = U.num(d.varCost);
    const margin = C.bizMargin({ price, cost, varCost });
    // productId: the chosen product, or the registered product the answer was filled from
    const productId = chosen?.id || (product.src && prod && product.v === prod.data.title ? prod.id : null);
    return { product, reason, price, cost, margin, priceFrom: src ? { id: src.id, label: '商品「' + U.truncate(src.data.title, 16) + '」' } : { href: '#/business', label: '事業管理' }, productId };
  };

  SM.openWho = () => {
    if (!S.currentBiz()) return M.toast('先に事業を登録してください');
    const w = SM.who();
    const fromData = [w.customer, w.pain, w.where].find(x => x.src);
    formDialog({
      title: '② 誰に（お客様は誰か）',
      intro: fromData ? h('div.sugg.info', 'すでに入力されている情報（' + fromData.src.replace(/から$/, '') + '）から入れました。違っていれば直してください。') : h('p.small', { style: { marginTop: 0 } }, '分かる範囲で短く書けば大丈夫です。'),
      fields: [
        { key: 'customer', label: '主なお客様は？', type: 'text', placeholder: '例：30代の共働き夫婦（子ども1人）', help: '→ 施策の「対象顧客」や、広告・投稿の言葉選びに使われます。' },
        { key: 'pain', label: 'お客様の悩み・困りごとは？', type: 'textarea', placeholder: '例：平日の夕食の献立を考えるのがしんどい', help: '→ ③の「選ばれる理由」と、伝える内容の中心になります。' },
        { key: 'where', label: 'どこで知って、どこで買いますか？（きっかけ・場所）', type: 'text', placeholder: '例：インスタで知って、公式サイトで注文', help: '→ ④の「届け方・施策」を選ぶときの手がかりになります。' },
      ],
      data: { customer: w.customer.v, pain: w.pain.v, where: w.where.v },
      onSave: (d) => { const doc = mapDoc(); doc.who = { customer: (d.customer || '').trim(), pain: (d.pain || '').trim(), where: (d.where || '').trim() }; S.saveDoc('strategyMap', doc); M.toast('保存しました'); },
    });
  };
  SM.openWhat = () => {
    if (!S.currentBiz()) return M.toast('先に事業を登録してください');
    const w = SM.what();
    const prods = S.list('product').filter(x => x.data.title);
    const priceBox = h('div.sm-price',
      h('div.sm-price-row', h('span', '販売価格'), h('b', w.price == null ? '—' : U.yen(w.price))),
      h('div.sm-price-row', h('span', '原価'), h('b', w.cost == null ? '—' : U.yen(w.cost))),
      h('div.sm-price-row', h('span', '1件あたりの粗利'), h('b', w.margin ? U.yen(w.margin.unit) + '（' + U.pct(w.margin.pct, 0) + '）' : '—')),
      h('div.small.muted', w.price == null ? '価格と原価はまだ入力されていません。' : w.priceFrom.label + 'の金額を自動で表示しています（' + (w.margin?.varMissing === false ? '送料などの変動費も引いています' : '変動費は含みません') + '）。'),
      w.priceFrom.id ? h('button.btn.sm', { type: 'button', on: { click: () => UI.openRecord(w.priceFrom.id) } }, '価格と原価を直す →') : h('a.btn.sm', { href: '#/business', on: { click: () => document.querySelectorAll('.modal-back').forEach(x => x.remove()) } }, '価格と原価を入力する（事業管理）→'));
    const fields = [
      prods.length ? { key: 'productId', label: '商品・サービス（登録済みから選ぶ）', type: 'select', options: prods.map(p => p.id), labels: Object.fromEntries(prods.map(p => [p.id, p.data.title])), help: '→ 価格・原価をこの商品から自動で使います。' } : null,
      { key: 'product', label: prods.length ? '一覧にない場合は、商品・サービスを書く' : '何を売りますか？（商品・サービス）', type: 'text', placeholder: '例：下ごしらえ済みの夕食キット（2人前×3食）', help: '→ 施策や伝える内容の主役になります。' },
      { key: 'reason', label: '選ばれる理由は？（ほかとの違い）', type: 'textarea', placeholder: '例：15分で作れる。大手よりも手間がかからず、国産の食材だけ', help: '→ 広告・チラシ・投稿で一番伝える言葉になります。' },
    ].filter(Boolean);
    formDialog({
      title: '③ 何を（選ばれる理由と価格）',
      intro: h('div', w.product.src || w.reason.src ? h('div.sugg.info', 'すでに入力されている情報から入れました。違っていれば直してください。') : null),
      fields, data: { productId: w.productId, product: w.productId ? '' : w.product.v, reason: w.reason.v },
      onSave: (d) => {
        const doc = mapDoc();
        doc.what = { productId: d.productId || null, product: d.productId ? '' : (d.product || '').trim(), reason: (d.reason || '').trim() };
        S.saveDoc('strategyMap', doc); M.toast('保存しました');
      },
    }).form.el.appendChild(h('div.field', h('label.fl', '価格と原価（自動）'), priceBox, h('div.help', '→ 粗利が分かると、広告にいくらまで使えるかの目安になります。')));
  };

  // ======================= Strategy map: the 6 steps =======================
  const STATUS = { todo: ['未入力', ''], partial: ['途中', 'warn'], done: ['完了', 'ok'] };
  const countStatus = (n, total) => (n >= total ? 'done' : n > 0 ? 'partial' : 'todo');
  SM.steps = () => {
    const biz = S.currentBiz();
    const t = biz ? Tr.get() : null;
    const month = st().month;
    const root = Tr.root(t);
    const { tv, av } = t ? Tr.compute(t, month) : { tv: { values: {} }, av: { values: {} } };
    const kpis = (t?.nodes || []).filter(n => n.kind !== 'action' && n.parentId);
    const actions = (t?.nodes || []).filter(n => n.kind === 'action');
    const inits = actions.map(n => S.get(n.initiativeId)).filter(Boolean);
    const who = biz ? SM.who() : null, what = biz ? SM.what() : null;
    const steps = [];
    // 1 目標
    {
      const tg = root ? tv.values[root.id] : null, ac = root ? av.values[root.id] : null, rate = Tr.rate(ac, tg);
      steps.push({ n: 1, title: '目標', q: 'いくら売りたいか', status: !t ? 'todo' : tg == null ? 'partial' : 'done',
        lines: !t ? [] : [root.label + 'の目標（1か月）：' + Tr.fmt(tg, root.unit), monthLabel(month) + 'の実績：' + Tr.fmt(ac, root.unit) + (rate != null ? '（達成率 ' + U.pct(rate, 0) + '）' : '')],
        why: '目標が決まると、必要なお客様の数や施策の量が自動で計算されます。',
        act: () => (t ? SM.editNode(root.id) : SM.openWizard()) });
    }
    // 2 誰に
    {
      const a = who ? [who.customer, who.pain, who.where] : [];
      steps.push({ n: 2, title: '誰に', q: 'お客様は誰か', status: countStatus(a.filter(x => x.v).length, 3),
        lines: who ? [who.customer.v && 'お客様：' + who.customer.v, who.pain.v && '悩み：' + who.pain.v, who.where.v && 'きっかけ・場所：' + who.where.v].filter(Boolean) : [],
        src: a.find(x => x.src)?.src,
        why: '誰に売るかが決まると、言葉選びや売る場所がぶれなくなります。', act: SM.openWho });
    }
    // 3 何を
    {
      const n = what ? [what.product.v, what.reason.v, what.price != null].filter(Boolean).length : 0;
      steps.push({ n: 3, title: '何を', q: '選ばれる理由と価格', status: countStatus(n, 3),
        lines: what ? [what.product.v && '商品：' + what.product.v, what.reason.v && '選ばれる理由：' + what.reason.v,
          what.price != null ? '価格 ' + U.yen(what.price) + (what.margin ? '・粗利 ' + U.yen(what.margin.unit) + '（' + U.pct(what.margin.pct, 0) + '）' : '・原価 —') : null].filter(Boolean) : [],
        src: [what?.product, what?.reason].find(x => x && x.src)?.src,
        why: '選ばれる理由と1件の儲け（粗利）が分かると、値段や広告費を決められます。', act: SM.openWhat });
    }
    // 4 どうやって
    {
      const running = inits.filter(r => ['準備中', '実行中', '検証中'].includes(r.data.status)).length;
      steps.push({ n: 4, title: 'どうやって', q: '届け方・施策', status: actions.length ? 'done' : 'todo',
        lines: actions.length ? ['施策 ' + actions.length + '件' + (running ? '（進行中 ' + running + '件）' : ''), inits.slice(0, 2).map(r => U.truncate(r.data.title, 24)).join('、')].filter(Boolean) : [],
        why: '目標の数字を動かすための、具体的な打ち手を決めます。',
        act: () => (t ? SM.openAddAction(SM.defaultActionParent(t)) : SM.openWizard()) });
    }
    // 5 何で測る
    {
      const withT = kpis.filter(k => tv.values[k.id] != null);
      steps.push({ n: 5, title: '何で測る', q: '目標につながる数字', status: !kpis.length ? 'todo' : withT.length === kpis.length ? 'done' : 'partial',
        lines: kpis.length ? ['目標につながる数字 ' + kpis.length + 'つ（目標あり ' + withT.length + 'つ）', kpis.slice(0, 3).map(k => k.label + ' ' + Tr.fmt(tv.values[k.id], k.unit)).join('・')] : [],
        why: '施策がうまくいっているかを、毎月の数字で確かめられるようにします。',
        act: () => {
          if (!t) return SM.openWizard();
          if (!kpis.length) return SM.openAddChild(root.id);
          const miss = kpis.find(k => tv.values[k.id] == null);
          return miss ? SM.editNode(miss.id) : scrollToTree();
        } });
    }
    // 6 誰がいつやる
    {
      const ready = inits.filter(r => r.data.owner && r.data.due);
      steps.push({ n: 6, title: '誰がいつやる', q: '担当者と予定日', status: !inits.length ? 'todo' : ready.length === inits.length ? 'done' : 'partial',
        lines: inits.length ? ['担当者と期限が決まった施策 ' + ready.length + ' / ' + inits.length + '件'] : [],
        why: '担当者と期限が決まって、はじめて施策が動き出します。',
        act: () => {
          const miss = inits.find(r => !(r.data.owner && r.data.due));
          if (miss) return UI.openRecord(miss.id);
          return t ? (inits.length ? scrollToTree() : SM.openAddAction(SM.defaultActionParent(t))) : SM.openWizard();
        } });
    }
    return steps;
  };
  SM.progress = () => { const s = SM.steps(); return { steps: s, done: s.filter(x => x.status === 'done').length, next: s.find(x => x.status !== 'done') || null }; };

  // ======================= rendering: map =======================
  const stepCard = (s, isNext) => h('div.sm-card.st-' + s.status + (isNext ? '.is-next' : ''),
    h('div.sm-card-head', h('span.sm-num', { 'aria-hidden': 'true' }, s.status === 'done' ? '✓' : s.n),
      h('div.sm-titles', h('div.sm-title', s.title), h('div.sm-q', s.q)),
      UI.badge(STATUS[s.status][0], STATUS[s.status][1])),
    h('div.sm-lines', s.lines.length ? s.lines.map(l => h('div.sm-line', U.truncate(l, 70))) : h('div.sm-line.muted', 'まだ答えていません')),
    s.src && s.status !== 'todo' ? h('div.sm-src', '※ ' + s.src + '自動で表示（保存すると確定）') : null,
    h('div.sm-card-foot', h('button.btn.sm' + (isNext ? '.primary' : ''), { type: 'button', on: { click: s.act } }, s.status === 'todo' ? '答える' : '直す')));
  SM.mapView = () => {
    const { steps, done, next } = SM.progress();
    const grid = h('div.sm-grid');
    steps.forEach((s, i) => {
      grid.appendChild(stepCard(s, next === s));
      if (i < steps.length - 1) grid.appendChild(h('div.sm-arrow' + (i === 2 ? '.sm-arrow-wrap' : ''), { 'aria-hidden': 'true' }, i === 2 ? '↓' : '→'));
    });
    return h('div.sm-map',
      h('div.card.sm-top',
        h('div.sm-progress',
          h('div.sm-progress-text', '6つのうち ', h('b', done), ' つ完了'),
          h('div.progress', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 6, 'aria-valuenow': done }, h('div', { style: { width: done / 6 * 100 + '%' } }))),
        next ? h('div.sm-next',
          h('div.sm-next-label', '次にやること'),
          h('div.sm-next-title', next.n + ' ' + next.title + '（' + next.q + '）' + (next.status === 'partial' ? 'の続き' : '')),
          h('div.sm-next-why', next.why),
          h('button.btn.primary.sm-next-btn', { type: 'button', on: { click: next.act } }, next.status === 'todo' ? '答える →' : '続きを答える →'))
          : h('div.sm-next.is-done', h('div.sm-next-label', '6つすべて答えました'), h('div.sm-next-why', '毎月、実績を入れて目標ツリーの色（緑・黄・赤）を確かめましょう。下がっている数字には施策を足します。'),
            h('button.btn.primary.sm-next-btn', { type: 'button', on: { click: steps[0].act } }, '今月の実績を入れる →'))),
      grid);
  };

  // ======================= rendering: tree =======================
  const valEl = (v, n, res, auto) => {
    if (v == null) return h('span.gt-v.muted', '—');
    const isAuto = auto && auto.has(n.id), isCalc = res.computed.has(n.id);
    return h('span.gt-v' + (isCalc || isAuto ? '.is-auto' : '') + (res.negative.has(n.id) ? '.is-neg' : ''), Tr.fmt(v, n.unit),
      isAuto ? h('span.gt-auto', '実績データから自動') : isCalc ? h('span.gt-auto', '自動計算') : null);
  };
  const nodeBox = (t, n, c) => {
    const tg = c.tv.values[n.id], ac = c.av.values[n.id], rate = Tr.rate(ac, tg), tone = rateTone(rate);
    const open = () => SM.editNode(n.id);
    return h('div.gt-node.k-' + n.kind, { role: 'button', tabindex: 0, title: '押すと編集', on: { click: open, keydown: (e) => { if (e.key === 'Enter') open(); } } },
      h('div.gt-label', n.label || '（名前なし）'),
      h('div.gt-line', h('span.gt-k', '目標'), valEl(tg, n, c.tv)),
      h('div.gt-line', h('span.gt-k', '実績'), valEl(ac, n, c.av, c.auto)),
      h('div.gt-rate', h('div.progress', h('div', { style: { width: rate == null ? '0' : Math.max(0, Math.min(100, rate)) + '%', background: UI.rateColor(rate) || 'transparent' } })),
        rate == null ? h('span.badge', '—') : UI.badge(U.pct(rate, 0), tone)),
      c.tv.mismatches[n.id] != null ? h('div.gt-warn', '⚠ 下の数字の' + (n.op === 'sum' ? '合計' : '掛け算') + 'と合いません：' + Tr.fmt(c.tv.mismatches[n.id], n.unit)) : null,
      c.tv.negative.has(n.id) ? h('div.gt-warn', '⚠ マイナスになりました。ほかの数字を見直してください') : null);
  };
  const actionCard = (t, n) => {
    const r = n.initiativeId ? S.get(n.initiativeId) : null;
    if (!r) return h('div.gt-act.is-gone', h('div.gt-act-title.muted', '（削除された施策）'),
      UI.delBtn('この施策のつながり', () => { const tt = Tr.get(); if (tt) Tr.removeNode(tt, n.id); }, { label: 'ツリーから外す', note: '施策はすでに削除されています。ツリーに残っている印だけを外します。' }));
    const tasks = S.list('task').filter(x => (x.data.initiative || []).includes(r.id));
    const openN = tasks.filter(x => x.data.status !== '完了').length;
    const open = () => UI.openRecord(r.id);
    return h('div.gt-act', { role: 'button', tabindex: 0, title: '押すと施策を開く', on: { click: open, keydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(); } } },
      h('div.gt-act-title', U.truncate(r.data.title || n.label, 40)),
      h('div.gt-act-meta', UI.statusBadge(r.data.status), UI.person(r.data.owner)),
      h('div.gt-act-meta', h('span.small', '期限 ', UI.dateCell(r.data.due, { due: true, rec: r })), h('span.small.muted', 'タスク ' + tasks.length + '件' + (tasks.length ? '（未完了 ' + openN + '）' : ''))),
      h('button.btn.sm.ghost.gt-addtask', { type: 'button', on: { click: (e) => { e.stopPropagation(); SM.addTask(r); } } }, '＋ タスクを追加'));
  };
  const opLabel = (t, n) => {
    const kids = Tr.numKids(t, n.id); if (!kids.length) return null;
    if (!n.op) return h('div.gt-op.is-none', 'つながりなし');
    return h('div.gt-op', '＝ ' + kids.map(k => k.label).join(n.op === 'mul' ? ' × ' : ' ＋ '));
  };
  const actionsOf = (t, n) => {
    const acts = Tr.kids(t, n.id).filter(k => k.kind === 'action');
    const leaf = !Tr.numKids(t, n.id).length;
    if (!acts.length && !leaf) return null;
    return h('div.gt-acts', acts.map(a => actionCard(t, a)),
      h('button.btn.sm.ghost.gt-addact', { type: 'button', on: { click: (e) => { e.stopPropagation(); SM.openAddAction(n.id); } } }, '＋ 施策を追加'));
  };
  // PC: org-chart (nested lists with connector lines)
  const chartLi = (t, n, c) => {
    const kids = Tr.numKids(t, n.id);
    return h('li', h('div.gt-cell', nodeBox(t, n, c), actionsOf(t, n), opLabel(t, n)),
      kids.length ? h('ul', kids.map(k => chartLi(t, k, c))) : null);
  };
  // phone: indented list, each level can be folded
  const listItem = (t, n, c) => {
    const kids = Tr.numKids(t, n.id);
    const s = st();
    const li = h('div.gt-li' + (s.closed[n.id] ? '.is-closed' : ''));
    const tog = kids.length ? h('button.btn.sm.ghost.gt-tog', { type: 'button', 'aria-expanded': String(!s.closed[n.id]), 'aria-label': '下の数字を開く・閉じる',
      on: { click: () => { s.closed[n.id] = !s.closed[n.id]; li.classList.toggle('is-closed', !!s.closed[n.id]); tog.setAttribute('aria-expanded', String(!s.closed[n.id])); } } }, '▼') : h('span.gt-tog-sp');
    li.append(h('div.gt-li-row', tog, h('div.gt-li-main', nodeBox(t, n, c), opLabel(t, n), actionsOf(t, n))));
    if (kids.length) li.append(h('div.gt-li-kids', kids.map(k => listItem(t, k, c))));
    return li;
  };
  SM.treeView = () => {
    const biz = S.currentBiz();
    const t = biz ? Tr.get() : null;
    const s = st();
    if (!t) return h('div.card.gt-card#gt-section',
      h('div.card-head', h('h2', '目標ツリー')),
      h('div.gt-empty',
        h('p', { style: { marginTop: 0 } }, '売上目標を「客数 × 客単価」のように分けて、目標を達成するのに必要な数字を自動で計算します。'),
        h('div.gt-empty-ex', h('span.gt-chip.k-goal', '売上 ¥1,000,000'), ' ＝ ', h('span.gt-chip.k-kpi', '客数 200人'), ' × ', h('span.gt-chip.k-kpi', '客単価 ¥5,000')),
        h('p.small.muted', '入れるのは「月の売上目標」と「客単価」の2つだけ。客数は自動で出ます。'),
        biz ? h('button.btn.primary', { type: 'button', on: { click: SM.openWizard } }, '目標ツリーを作る（1分）') : h('a.btn', { href: '#/home' }, '先に事業を登録する')));
    const root = Tr.root(t);
    const c = Tr.compute(t, s.month);
    const thisM = U.today().slice(0, 7);
    const monthNav = h('div.row.gt-month',
      h('button.btn.sm', { type: 'button', 'aria-label': '前の月', on: { click: () => { s.month = addMonths(s.month, -1); M.render(); } } }, '‹'),
      h('b', monthLabel(s.month)),
      h('button.btn.sm', { type: 'button', 'aria-label': '次の月', on: { click: () => { s.month = addMonths(s.month, 1); M.render(); } } }, '›'),
      s.month !== thisM ? h('button.btn.sm.ghost', { type: 'button', on: { click: () => { s.month = thisM; M.render(); } } }, '今月に戻る') : null);
    return h('div.card.gt-card#gt-section',
      h('div.card-head', h('h2', '目標ツリー'), monthNav),
      h('p.small.muted', { style: { marginTop: 0 } }, '数字を押すと、目標・実績・つながり方を直せます。1つだけ空欄の数字は自動で計算されます（「自動計算」の表示）。目標は毎月同じ、実績は月ごとに入れます。'),
      root ? h('div.gt-chart', h('div.gt-scroll', h('div.gt-tree', h('ul', chartLi(t, root, c))))) : null,
      root ? h('div.gt-list', listItem(t, root, c)) : null,
      h('div.legend.gt-legend',
        h('span', h('i', { style: { background: 'var(--gt-goal)' } }), '目標'), h('span', h('i', { style: { background: 'var(--gt-kpi)' } }), '目標につながる数字'), h('span', h('i', { style: { background: 'var(--gt-action)' } }), '施策'),
        h('span', h('i', { style: { background: 'var(--ok)' } }), '達成 100%以上'), h('span', h('i', { style: { background: 'var(--warn)' } }), '70〜99%'), h('span', h('i', { style: { background: 'var(--bad)' } }), '70%未満'), h('span', h('i', { style: { background: 'var(--border-strong)' } }), '実績なし（—）')));
  };

  // ======================= Home card =======================
  SM.homeCard = () => {
    if (!S.currentBiz()) return null;
    const { done, next } = SM.progress();
    const t = Tr.get(), root = Tr.root(t), month = U.today().slice(0, 7);
    const c = t ? Tr.compute(t, month) : null;
    const tg = root ? c.tv.values[root.id] : null, ac = root ? c.av.values[root.id] : null, rate = Tr.rate(ac, tg);
    return h('div.card.sm-home',
      h('div.card-head', h('h2', '🗺 戦略マップ'), h('a.small', { href: '#/flow' }, '戦略マップを開く →')),
      h('div.sm-home-body',
        h('div.sm-home-prog', h('div', '6つのうち ', h('b', done), ' つ完了'), h('div.progress', h('div', { style: { width: done / 6 * 100 + '%' } }))),
        h('div.sm-home-goal', h('div.small.muted', '今月の' + (root ? root.label : '売上') + '目標'),
          h('div', h('b', Tr.fmt(tg, root?.unit || '円')), h('span.small.muted', '　実績 ' + Tr.fmt(ac, root?.unit || '円')), ' ', rate == null ? null : UI.badge(U.pct(rate, 0), rateTone(rate)))),
        next ? h('a.btn.primary.sm-wrap-btn', { href: '#/flow?do=' + next.n }, '次にやること：' + next.n + ' ' + next.title + '（' + next.q + '）')
          : h('a.btn.sm-wrap-btn', { href: '#/flow' }, '6つすべて完了。目標ツリーを見る')));
  };

  // ======================= Page =======================
  M.route('flow', () => {
    const biz = S.currentBiz();
    const { params } = M.parseHash();
    if (params.do || params.more) {
      setTimeout(() => {
        history.replaceState(null, '', '#/flow');
        if (params.more) { const d = document.getElementById('sm-more'); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } }
        const s = params.do ? SM.steps().find(x => String(x.n) === String(params.do)) : null;
        if (s && biz) s.act();
      }, 0);
    }
    return h('div',
      UI.pageHead('戦略マップ', '6つの質問に答えると、目標から施策・担当者まで1本の線でつながります。数字は分かるものだけ入れれば、残りは自動で計算されます。'),
      UI.guide('flow'),
      biz ? null : h('div.sugg', '事業を登録すると、戦略マップと目標ツリーが使えるようになります。', h('a', { href: '#/home' }, ' 事業を作成する →')),
      SM.mapView(),
      SM.treeView(),
      h('details.card.sm-more#sm-more', params.more ? { open: true } : {},
        h('summary', h('b', '詳しく分析する（専門的な分析ページ）'), h('span.small.muted', '　マーケティングマップ・12のステップ')),
        h('div.sm-more-body', M.flowLegacy ? M.flowLegacy() : null)));
  });
})(window.MOS);
