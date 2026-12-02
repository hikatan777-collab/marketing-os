/* Marketing OS — money & customers: P&L plan vs actual, cash-flow forecast, break-even, customers & deals */
'use strict';
(function (M) {
  const { h, U, Store: S, UI } = M;
  const F = M.Fin = {};
  const num = (v) => U.num(v);
  const sumKnown = (...xs) => { const v = xs.map(num).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
  const sub = (a, ...bs) => (num(a) == null ? null : num(a) - bs.reduce((s, b) => s + (num(b) || 0), 0));
  F.addMonths = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  F.thisMonth = () => U.today().slice(0, 7);
  const yen = (v) => (v == null ? '—' : U.yen(v));

  // ================= P&L =================
  // actual numbers already entered in データ分析 (実績データ), per month
  F.actualsByMonth = (acts) => {
    const out = {};
    for (const a of acts) {
      const m = String(a.data.period || '').slice(0, 7); if (!/^\d{4}-\d{2}$/.test(m)) continue;
      const o = out[m] = out[m] || { sales: [], cogs: [], ad: [], sga: [] };
      o.sales.push(a.data.revenue); o.cogs.push(a.data.cogs); o.ad.push(a.data.adCost, a.data.otherCost); o.sga.push(a.data.fixedCost);
    }
    return Object.fromEntries(Object.entries(out).map(([m, o]) => [m, { sales: sumKnown(...o.sales), cogs: sumKnown(...o.cogs), ad: sumKnown(...o.ad), sga: sumKnown(...o.sga) }]));
  };
  // one month: plan / actual (typed actual first, otherwise from 実績データ), gross & operating profit
  F.plRow = (d = {}, auto = {}) => {
    const pick = (typed, a) => (num(typed) != null ? { v: num(typed), auto: false } : { v: a ?? null, auto: a != null });
    const sa = pick(d.salesAct, auto.sales), ca = pick(d.cogsAct, auto.cogs), aa = pick(d.adAct, auto.ad), ga = pick(d.sgaAct, auto.sga);
    const plan = { sales: num(d.salesPlan), cogs: num(d.cogsPlan), ad: num(d.adPlan), sga: num(d.sgaPlan) };
    const act = { sales: sa.v, cogs: ca.v, ad: aa.v, sga: ga.v };
    const gp = (o) => (o.sales == null ? null : o.sales - (o.cogs || 0));
    const op = (o) => (o.sales == null ? null : o.sales - (o.cogs || 0) - (o.ad || 0) - (o.sga || 0));
    plan.gross = gp(plan); plan.op = op(plan); act.gross = gp(act); act.op = op(act);
    return { plan, act, autoFlags: { sales: sa.auto, cogs: ca.auto, ad: aa.auto, sga: ga.auto } };
  };

  M.route('pl', () => {
    const fin = S.doc('finSettings', {});
    const fy = fin.fyStart || (U.today().slice(0, 4) + '-01');
    const months = Array.from({ length: 12 }, (_, i) => F.addMonths(fy, i));
    const recs = S.list('plmonth'); const byMonth = Object.fromEntries(recs.map(r => [r.data.month, r]));
    const auto = F.actualsByMonth(S.list('actual'));
    const rowsData = () => months.map(m => F.plRow(byMonth[m]?.data, auto[m]));
    const upsert = (m, key, v) => {
      const r = byMonth[m];
      if (r) S.update(r.id, { [key]: v }, { quiet: true });
      else byMonth[m] = S.create('plmonth', { month: m, [key]: v }, { silent: true });
    };
    const fySel = h('select', { style: { width: 'auto' } }, Array.from({ length: 24 }, (_, i) => F.addMonths(U.today().slice(0, 4) + '-01', i - 12)).map(m => h('option', { value: m, selected: m === fy }, m.replace('-', '年') + '月から')));
    fySel.addEventListener('change', () => { fin.fyStart = fySel.value; S.saveDoc('finSettings', fin); M.render(); });

    const COLS = [['sales', '売上'], ['cogs', '原価'], ['ad', '広告・販促'], ['sga', 'その他経費']];
    const totalsEl = h('div.grid.g4'), chartBox = h('div');
    const computedCells = [];
    const draw = () => {
      const rows = rowsData(); const now = F.thisMonth();
      const sumOf = (k, which, upTo) => sumKnown(...rows.map((r, i) => (!upTo || months[i] <= upTo ? r[which][k] : null)));
      totalsEl.innerHTML = '';
      const actOp = sumOf('op', 'act'), actSales = sumOf('sales', 'act');
      // compare with the plan of the months that already have actual sales
      const withAct = rows.map((r, i) => i).filter(i => rows[i].act.sales != null);
      const planSalesSame = sumKnown(...withAct.map(i => rows[i].plan.sales)), planOpSame = sumKnown(...withAct.map(i => rows[i].plan.op));
      totalsEl.append(
        UI.stat('売上 実績（累計）', yen(actSales), '同じ月の計画 ' + yen(planSalesSame)),
        UI.stat('売上 達成率', planSalesSame && actSales != null ? U.pct(actSales / planSalesSame * 100, 0) : null, '実績のある ' + withAct.length + 'か月で比較'),
        UI.stat('営業利益 実績（累計）', yen(actOp), '同じ月の計画 ' + yen(planOpSame)),
        UI.stat('年間計画', yen(sumOf('sales', 'plan')), '営業利益 ' + yen(sumOf('op', 'plan'))));
      computedCells.forEach(([el, i, which, k]) => { const v = rows[i][which][k]; el.textContent = yen(v); el.style.color = v != null && v < 0 ? 'var(--bad)' : ''; });
      chartBox.innerHTML = '';
      const lbl = months.map(m => Number(m.slice(5)) + '月');
      chartBox.append(
        h('div.card', { style: { marginTop: '14px' } }, h('h3', '売上（計画と実績）'), M.Charts.bar(lbl, [{ name: '計画', values: rows.map(r => r.plan.sales), color: '#CBD5E1' }, { name: '実績', values: rows.map(r => r.act.sales) }], { legend: true })),
        h('div.card', { style: { marginTop: '14px' } }, h('h3', '営業利益（計画と実績）'), M.Charts.line(lbl, [{ name: '計画', values: rows.map(r => r.plan.op), dashed: true, color: '#94A3B8' }, { name: '実績', values: rows.map(r => r.act.op) }])));
    };
    const cellInput = (m, key, val, isAuto) => {
      const el = h('input.cell', { type: 'text', inputmode: 'numeric', value: val == null ? '' : String(val), placeholder: isAuto ? '自動' : '', title: isAuto ? '実績データ（データ分析）から自動で入っています。入力すると上書きします' : '', style: { width: '96px', textAlign: 'right', fontStyle: isAuto ? 'italic' : '', color: isAuto ? 'var(--text-3)' : '' } });
      el.addEventListener('change', () => { const v = U.num(el.value); upsert(m, key, v); el.style.fontStyle = ''; el.style.color = ''; draw(); });
      return el;
    };
    const rows0 = rowsData();
    const table = h('table.tbl.pl-table',
      h('thead', h('tr', h('th', '月'), COLS.map(([, l]) => [h('th.num', l + '（計画）'), h('th.num', l + '（実績）')]), h('th.num', '営業利益（計画）'), h('th.num', '営業利益（実績）'))),
      h('tbody', months.map((m, i) => {
        const d = byMonth[m]?.data || {}; const r = rows0[i];
        const opP = h('td.num'), opA = h('td.num');
        computedCells.push([opP, i, 'plan', 'op'], [opA, i, 'act', 'op']);
        return h('tr' + (m === F.thisMonth() ? '.cur-month' : ''), h('td', m.replace('-', '/')),
          COLS.map(([k]) => [h('td.num', cellInput(m, k + 'Plan', num(d[k + 'Plan']), false)), h('td.num', cellInput(m, k + 'Act', r.autoFlags[k] ? r.act[k] : num(d[k + 'Act']), r.autoFlags[k]))]),
          opP, opA);
      })));
    draw();

    const importCsv = async () => {
      const file = await U.pickFile('.csv,text/csv'); if (!file) return;
      const buf = await file.arrayBuffer();
      let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { text = new TextDecoder('shift_jis').decode(buf); }
      const rows = U.parseCSV(text); if (rows.length < 2) return M.toast('データが見つかりませんでした');
      const head = rows[0].map(x => x.trim());
      const col = (re) => head.findIndex(x => re.test(x));
      const cm = col(/月|期間|年月/), cs = col(/売上(?!原価)|売上高/), cc = col(/原価/), ca = col(/広告|販促/), cg = col(/経費|販管|固定費/);
      if (cm < 0 || cs < 0) return M.toast('「月」と「売上」の列が必要です（テンプレートをご利用ください）', 5000);
      let n = 0;
      for (const r of rows.slice(1)) {
        const raw = String(r[cm] || '').replace(/[年/.]/g, '-').replace(/月/, '');
        const mm = raw.match(/(\d{4})-(\d{1,2})/); if (!mm) continue;
        const m = mm[1] + '-' + mm[2].padStart(2, '0');
        const patch = { salesAct: U.num(r[cs]) }; if (cc >= 0) patch.cogsAct = U.num(r[cc]); if (ca >= 0) patch.adAct = U.num(r[ca]); if (cg >= 0) patch.sgaAct = U.num(r[cg]);
        const ex = S.list('plmonth').find(x => x.data.month === m);
        if (ex) S.update(ex.id, patch); else S.create('plmonth', Object.assign({ month: m }, patch), { silent: true });
        n++;
      }
      M.toast(n + 'か月分の実績を取り込みました'); M.render();
    };
    const template = () => U.download('損益実績テンプレート.csv', '﻿' + U.toCSV([['月', '売上', '売上原価', '広告・販促費', 'その他の経費'], [F.thisMonth(), '', '', '', '']]), 'text/csv');

    return M.page('pl', '損益計画と実績', '月ごとの売上・費用・利益の計画を立て、実績と比べます。実績が未入力の月は「データ分析」の実績データから自動で入ります（斜体の数字）。', h('div',
      h('div.row', { style: { marginBottom: '10px' } }, h('span.small', '期間：'), fySel, h('span.spacer'),
        h('button.btn.sm', { on: { click: importCsv } }, '会計ソフトのCSVを取り込む'), h('button.btn.sm.ghost', { on: { click: template } }, 'CSVテンプレート')),
      totalsEl,
      h('div.card', { style: { marginTop: '14px' } }, h('h3', '月別の計画と実績（入力すると自動で保存）'), h('div.table-wrap', table),
        h('p.small.muted', '営業利益＝売上−原価−広告・販促費−その他の経費。会計ソフト（freee・マネーフォワードなど）の月次推移をCSVで書き出し、列名を「月・売上・売上原価・広告・販促費・その他の経費」にすると取り込めます（Shift_JISも可）。')),
      chartBox));
  });

  // ================= Cash flow =================
  // expand repeating items and add up per month; opening balance carried over
  F.cashForecast = (items, { opening = 0, start, months = 12, plRows = null } = {}) => {
    const list = Array.from({ length: months }, (_, i) => F.addMonths(start, i));
    const inM = Object.fromEntries(list.map(m => [m, 0])), outM = Object.fromEntries(list.map(m => [m, 0]));
    for (const it of items) {
      const d = it.data || it; const amt = num(d.amount); if (amt == null || !d.date) continue;
      const m0 = String(d.date).slice(0, 7);
      const ms = d.repeat === '毎月' ? list.filter(m => m >= m0 && (!d.until || m <= d.until)) : [m0];
      ms.forEach(m => { if (m in inM) (d.kind === '入金' ? inM : outM)[m] += amt; });
    }
    if (plRows) list.forEach(m => { const r = plRows[m]; if (!r) return; if (r.sales != null) inM[m] += r.sales; outM[m] += (r.cogs || 0) + (r.ad || 0) + (r.sga || 0); });
    let bal = num(opening) || 0;
    return list.map(m => { const net = inM[m] - outM[m]; bal += net; return { month: m, in: inM[m], out: outM[m], net, close: bal }; });
  };
  M.route('cashflow', () => {
    const cs = S.doc('cashSettings', {});
    const start = cs.start || F.thisMonth();
    const items = S.list('cashitem');
    let plRows = null;
    if (cs.usePL) { const auto = F.actualsByMonth(S.list('actual')); plRows = Object.fromEntries(S.list('plmonth').map(r => [r.data.month, F.plRow(r.data, auto[r.data.month]).plan])); }
    const fc = F.cashForecast(items, { opening: cs.opening, start, months: 12, plRows });
    const safety = num(cs.safety);
    const danger = fc.filter(x => x.close < 0), low = safety != null ? fc.filter(x => x.close >= 0 && x.close < safety) : [];
    const field = (label, key, type = 'text', ph = '') => { const el = h('input', { type, value: cs[key] ?? '', placeholder: ph }); el.addEventListener('change', () => { cs[key] = type === 'month' ? el.value : U.num(el.value); S.saveDoc('cashSettings', cs); M.render(); }); return h('div.field', h('label.fl', label), el); };
    const usePL = h('input', { type: 'checkbox', checked: !!cs.usePL }); usePL.addEventListener('change', () => { cs.usePL = usePL.checked; S.saveDoc('cashSettings', cs); M.render(); });
    const lbl = fc.map(x => Number(x.month.slice(5)) + '月');
    return M.page('cashflow', '資金繰り', '入金・支払いの予定から、この先12か月の預金残高を見通します。残高が足りなくなりそうな月を早めに見つけます。', h('div',
      h('div.card', h('div.form-grid', field('開始月の月初の預金残高（円）', 'opening', 'text', '例：3000000'), field('見通しの開始月', 'start', 'month'), field('最低限残したい残高（円）', 'safety', 'text', '例：1000000')),
        h('label.row.small', usePL, '損益計画（計画の売上・費用）も入出金として含める（同じ月に入金・支払いがある前提の概算）')),
      danger.length ? h('div.sugg.bad', { style: { marginTop: '12px' } }, h('b', '残高がマイナスになる月があります：'), danger.map(x => ' ' + x.month.replace('-', '/') + '（' + U.yen(x.close) + '）').join('、'), h('div.why', '入金を早める・支払いを遅らせる・借入などの対策を、その月より前に検討してください。'))
        : low.length ? h('div.sugg', { style: { marginTop: '12px' } }, h('b', '最低限残したい残高を下回る月：'), low.map(x => ' ' + x.month.replace('-', '/')).join('、'))
          : h('div.sugg.info', { style: { marginTop: '12px' } }, '12か月先まで、残高が不足する月はありません。'),
      h('div.card', { style: { marginTop: '14px' } }, h('h3', '月末の預金残高の見通し'),
        M.Charts.line(lbl, [{ name: '月末残高', values: fc.map(x => x.close) }, ...(safety != null ? [{ name: '最低限残したい残高', values: fc.map(() => safety), dashed: true, color: '#DC2626' }] : [])])),
      h('div.card', { style: { marginTop: '14px' } }, h('h3', '月別の入金・支払い'),
        h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '月'), h('th.num', '入金'), h('th.num', '支払い'), h('th.num', '差引'), h('th.num', '月末残高'))),
          h('tbody', fc.map(x => h('tr', h('td', x.month.replace('-', '/')), h('td.num', U.yen(x.in)), h('td.num', U.yen(x.out)), h('td.num', { style: { color: x.net < 0 ? 'var(--bad)' : '' } }, U.yen(x.net)), h('td.num', { style: { fontWeight: 700, color: x.close < 0 ? 'var(--bad)' : safety != null && x.close < safety ? 'var(--warn)' : '' } }, U.yen(x.close)))))))),
      h('div', { style: { marginTop: '14px' } }, h('h2', '入出金の予定'), M.EntityList('cashitem', { columns: ['date', 'title', 'kind', 'category', 'amount', 'repeat', 'until', 'status'], defaults: { kind: '出金', repeat: 'なし', status: '予定', date: U.today() } }))));
  });

  // ================= Break-even =================
  F.breakeven = ({ fixed, price, varCost, units, targetProfit }) => {
    fixed = num(fixed); price = num(price); varCost = num(varCost) || 0; units = num(units); targetProfit = num(targetProfit);
    if (fixed == null || price == null || price <= varCost) return null;
    const cm = price - varCost, ratio = cm / price;
    const beUnits = fixed / cm, beSales = beUnits * price;
    const curSales = units != null ? units * price : null;
    return { cm, ratio: ratio * 100, beUnits, beSales, curSales, curProfit: units != null ? units * cm - fixed : null,
      safety: curSales ? (curSales - beSales) / curSales * 100 : null,
      targetUnits: targetProfit != null ? (fixed + targetProfit) / cm : null };
  };
  M.route('breakeven', () => {
    const biz = S.currentBiz().data;
    const doc = S.doc('breakeven', {});
    const val = (k, dflt) => (doc[k] != null && doc[k] !== '' ? doc[k] : dflt);
    // 1件あたりの費用の初期値 = 原価 + 変動費 + 人件費（事業管理の「お金の計算」と同じ。すべて空欄なら空欄）
    const inputs = { fixed: val('fixed', biz.fixedCost), price: val('price', biz.price), varCost: val('varCost', sumKnown(biz.cost, biz.varCost, biz.laborCost)), units: val('units', null), targetProfit: val('targetProfit', biz.profitTarget) };
    const r = F.breakeven(inputs);
    const field = (label, k, help) => { const el = h('input', { type: 'text', inputmode: 'numeric', value: inputs[k] ?? '' }); el.addEventListener('change', () => { doc[k] = U.num(el.value); S.saveDoc('breakeven', doc); M.render(); }); return h('div.field', h('label.fl', label), el, help ? h('div.help', help) : null); };
    let chart = null;
    if (r) {
      const maxU = Math.max(r.beUnits * 2, (num(inputs.units) || 0) * 1.2, 10); const steps = 10;
      const xs = Array.from({ length: steps + 1 }, (_, i) => Math.round(maxU * i / steps));
      chart = M.Charts.line(xs.map(x => x + '件'), [{ name: '売上', values: xs.map(x => x * num(inputs.price)) }, { name: '費用（固定費＋変動費）', values: xs.map(x => num(inputs.fixed) + x * (num(inputs.varCost) || 0)), color: '#DC2626' }]);
    }
    return M.page('breakeven', '損益分岐点', '利益がゼロになる（赤字と黒字の境目の）売上・販売数を計算します。初期値は事業管理の数字です。', h('div',
      h('div.card', h('div.form-grid', field('固定費（円/月）', 'fixed', '売れても売れなくてもかかる費用：家賃・毎月決まった給料（固定給）など'), field('販売価格（円/件）', 'price'), field('変動費（円/件）', 'varCost', '1件売れるごとにかかる費用：原価・送料・決済手数料・作業の人件費など（初期値は事業管理の原価＋送料・手数料など＋人件費）'), field('今の販売数（件/月）', 'units', '空欄でもOK'), field('目標利益（円/月）', 'targetProfit'))),
      r ? h('div', { style: { marginTop: '14px' } },
        h('div.grid.g4', UI.stat('損益分岐点の売上', U.yen(r.beSales), '月あたり'), UI.stat('損益分岐点の販売数', U.fmt(Math.ceil(r.beUnits)) + '件', '月あたり'), UI.stat('1件あたりの儲け（限界利益）', U.yen(r.cm), '限界利益率 ' + U.pct(r.ratio, 1)),
          UI.stat(r.targetUnits != null ? '目標利益に必要な販売数' : '安全余裕率', r.targetUnits != null ? U.fmt(Math.ceil(r.targetUnits)) + '件' : (r.safety != null ? U.pct(r.safety, 1) : null), r.safety != null ? '安全余裕率 ' + U.pct(r.safety, 1) + '（プラスなら黒字）' : '今の販売数を入れると表示')),
        r.curProfit != null ? h('div.sugg' + (r.curProfit >= 0 ? '.info' : '.bad'), { style: { marginTop: '12px' } }, '今の販売数（' + U.fmt(num(inputs.units)) + '件）での利益：', h('b', U.yen(r.curProfit)), r.curProfit < 0 ? '　あと ' + U.fmt(Math.ceil(r.beUnits - num(inputs.units))) + '件で黒字になります。' : '') : null,
        h('div.card', { style: { marginTop: '14px' } }, h('h3', '売上と費用のグラフ（交わる点が損益分岐点）'), chart))
        : h('div.sugg', { style: { marginTop: '14px' } }, '固定費と販売価格を入力してください（販売価格は変動費より大きい必要があります）。')));
  });

  // ================= Customers & deals =================
  const OPEN = ['見込み', '問い合わせ', '商談中', '見積・提案'], WON = ['成約', 'リピート'];
  F.dealStats = (cs) => {
    const open = cs.filter(c => OPEN.includes(c.data.stage || '見込み'));
    const won = cs.filter(c => WON.includes(c.data.stage)), lost = cs.filter(c => c.data.stage === '失注');
    const pipeline = sumKnown(...open.map(c => c.data.value)) || 0;
    const weighted = open.reduce((a, c) => a + (num(c.data.value) || 0) * ((num(c.data.probability) ?? 50) / 100), 0);
    const buyers = cs.filter(c => num(c.data.totalSales) != null);
    return {
      open: open.length, won: won.length, lost: lost.length, pipeline, weighted,
      winRate: won.length + lost.length ? won.length / (won.length + lost.length) * 100 : null,
      avgDeal: won.length ? sumKnown(...won.map(c => c.data.value)) / won.filter(c => num(c.data.value) != null).length || null : null,
      ltv: buyers.length ? sumKnown(...buyers.map(c => c.data.totalSales)) / buyers.length : null,
      repeatRate: buyers.length ? buyers.filter(c => (num(c.data.purchases) || 0) >= 2).length / buyers.length * 100 : null,
    };
  };
  // how many customers reached each stage (or went further); lost deals are left out
  F.reached = (cs) => {
    const order = M.OPT.dealStage.filter(x => x !== '失注');
    const idx = cs.filter(c => c.data.stage !== '失注').map(c => order.indexOf(c.data.stage || '見込み'));
    return order.map((st, i) => [st, idx.filter(k => k >= i).length]);
  };
  M.route('customers', () => {
    const cs = S.list('customer'); const s = F.dealStats(cs); const t = U.today();
    const due = cs.filter(c => c.data.nextDate && c.data.nextDate <= t && !['成約', '失注'].includes(c.data.stage));
    const stages = M.OPT.dealStage;
    const extra = (r) => [
      { label: 'タスクにする', run: (x) => UI.recordDrawer('task', null, { title: '【' + S.titleOf(x) + '】' + (x.data.nextAction || '対応'), due: x.data.nextDate || '', owner: x.data.owner || M.Team?.me(), status: '未着手' }) },
      ...(M.GApps?.enabled() ? [{ label: '✉ Gmailで下書き', run: (x) => M.GApps.composeDialog({ to: x.data.email || '', subject: '', text: (x.data.contactName || S.titleOf(x)) + ' 様\n\n' }) }] : []),
    ];
    return M.page('customers', '顧客・商談', '見込み客から成約・リピートまでを管理します。段階ごとの件数・見込み金額・成約率が自動で出ます。', h('div',
      due.length ? h('div.sugg', '今日までに対応が必要な顧客が ' + due.length + '件あります：', due.slice(0, 5).map(c => h('span', ' ', UI.recordLink(c.id)))) : null,
      h('div.grid.g4', UI.stat('商談中の件数', s.open + '件', '見込み金額 ' + U.yen(s.pipeline)), UI.stat('確度を考えた見込み', U.yen(Math.round(s.weighted)), '確度が空欄の商談は50%で計算'),
        UI.stat('成約率', s.winRate == null ? null : U.pct(s.winRate, 0), '成約 ' + s.won + '件／失注 ' + s.lost + '件'), UI.stat('1人あたり累計購入額（LTVの目安）', s.ltv == null ? null : U.yen(Math.round(s.ltv)), s.repeatRate == null ? '' : 'リピート率 ' + U.pct(s.repeatRate, 0))),
      cs.length ? h('div.card', { style: { marginTop: '14px' } }, h('h3', 'どこまで進んだか（その段階まで進んだ件数・失注を除く）'),
        M.Charts.funnel(F.reached(cs).map(([name, value]) => ({ name, value }))), h('p.small.muted', '矢印の％＝前の段階から次の段階へ進んだ割合。低いところが改善のポイントです。')) : null,
      h('div', { style: { marginTop: '14px' } }, M.EntityList('customer', {
        views: ['kanban', 'table'], defaults: { stage: '見込み', owner: M.Team?.me() || undefined, firstDate: U.today() },
        columns: ['name', 'stage', 'owner', 'value', 'probability', 'nextAction', 'nextDate', 'source'], extraActions: extra,
        renderView: { kanban: (rs, open) => M.kanban(rs, 'stage', stages, r => [r.data.owner ? M.Team?.label(r.data.owner) : null, num(r.data.value) != null ? U.yen(num(r.data.value)) : null, r.data.nextDate ? '次：' + r.data.nextDate.slice(5) + ' ' + (r.data.nextAction || '') : null].filter(Boolean).map(x => h('span', x)), open) },
      }))));
  });
})(window.MOS);
