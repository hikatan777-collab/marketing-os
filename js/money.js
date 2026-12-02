/* Marketing OS — お金の計算カード「1つ売れたら、いくら残る？」(business page and product form).
   One card for the price, the per-unit costs (原価 / 変動費 in one breakdown table), the monthly fixed costs,
   and live results (1つあたり残るお金・率・損益分岐点). It writes into the same keys as before:
   price / priceLines, cost / costLines (原価 lines), varCost / varLines (変動費 lines), laborCost / laborLines
   (人件費 lines: 作業・施工の手間, per 1件), fixedCost / fixedLines.
   Missing numbers stay null and are shown as "—" (never 0). laborCost stays undefined until 人件費 is used,
   so old data computes and reads exactly as before. */
'use strict';
(function (M) {
  const { h, U, UI } = M;
  const Money = M.Money = {};
  const num = (v) => U.num(v);
  const yen = (v) => (v == null ? '—' : U.yen(v));
  const ceil = (x) => Math.ceil(x - 1e-9); // 100.0000000001 (floating point) still counts as 100

  Money.KINDS = [['cost', '材料・仕入れ（原価）'], ['var', '送料・手数料など（変動費）'], ['labor', '人件費（作業・施工の手間）']];
  Money.LABOR_EXAMPLE = '例：作業 2人×4時間＝8時間 × 時給2,500円';

  const arr = (v) => (Array.isArray(v) ? v : []);
  const r6 = (x) => Math.round(x * 1e6) / 1e6; // 3500 × 30.1 without floating-point noise

  // ---- 「面積で計算」(priceMode 'area'): 販売価格 = 単価 (unitRate 円/areaUnit) × 1件あたりの面積 (areaPerSale).
  // Cost lines with perArea: true are 「㎡あたり」 (amount × areaPerSale). In 「1ついくら」 mode perArea is ignored.
  Money.AREA_UNITS = ['㎡', '坪', 'm', '時間', 'kg', '個'];
  Money.isArea = (d) => d?.priceMode === 'area';
  Money.areaUnit = (d) => d?.areaUnit || '㎡';
  Money.qtyWord = (unit) => (unit === '㎡' || unit === '坪' ? '面積' : unit === 'm' ? '長さ' : '量'); // 1件あたりの面積／長さ／量
  Money.areaLabel = (d) => '1件あたりの' + Money.qtyWord(Money.areaUnit(d));
  Money.areaPrice = (d) => {
    const rate = num(d.unitRate), area = num(d.areaPerSale), missing = [];
    if (rate == null) missing.push('単価'); if (area == null) missing.push(Money.areaLabel(d));
    return { rate, area, missing, price: missing.length ? null : r6(rate * area) };
  };
  // { area } for UI.lineAmount/linesTotal in area mode, undefined otherwise (perArea ignored)
  Money.lineCtx = (d) => (Money.isArea(d) ? { area: num(d.areaPerSale) } : undefined);
  const needsArea = (lines, ctx) => !!ctx && ctx.area == null && arr(lines).some(l => l && l.perArea && num(l.unitPrice) != null);
  // total of lines. A 「㎡あたり」 line with a price while the area is blank → null (the cost is unknown, not smaller)
  const total = (lines, ctx) => (needsArea(lines, ctx) ? null : (UI.linesTotal(lines, ctx)?.total ?? null));
  Money.total = total;
  // 販売単位 that the card fills in by itself (「1件（30㎡）」). Anything else the user typed is kept.
  Money.isAutoUnit = (u) => U.isBlank(u) || /^1件（[^）]*）$/.test(String(u).trim());
  Money.autoUnit = (d) => { const a = num(d.areaPerSale); return a == null ? null : '1件（' + U.fmt(a) + Money.areaUnit(d) + '）'; };
  // after 単価・面積・単位・mode change: fill price and 販売単位 (area mode, only when both inputs are there),
  // and recount cost/varCost/laborCost when some line is 「㎡あたり」 (laborCost only when there are 人件費 lines)
  Money.applyArea = (d) => {
    if (Money.isArea(d)) {
      const p = Money.areaPrice(d);
      if (p.price != null) d.price = p.price;
      const au = Money.autoUnit(d);
      if (au && Money.isAutoUnit(d.priceUnit)) d.priceUnit = au;
    }
    if ([...arr(d.costLines), ...arr(d.varLines), ...arr(d.laborLines)].some(l => l && l.perArea)) {
      const ctx = Money.lineCtx(d);
      d.cost = total(d.costLines, ctx); d.varCost = total(d.varLines, ctx);
      if (arr(d.laborLines).length) d.laborCost = total(d.laborLines, ctx);
    }
    return d;
  };

  const strip = (r) => { const o = Object.assign({}, r); delete o.kind; return o; };

  // rows of the one "1つ売れるごとにかかるお金" table. Old data: costLines all count as 原価.
  // A plain amount without priced lines (old data or typed as a single number) becomes one row, so nothing is lost on the first edit.
  Money.joinLines = (d) => {
    const cl = arr(d.costLines), vl = arr(d.varLines), ll = arr(d.laborLines);
    const rows = [...cl.map(r => Object.assign({}, r, { kind: 'cost' })), ...vl.map(r => Object.assign({}, r, { kind: 'var' })), ...ll.map(r => Object.assign({}, r, { kind: 'labor' }))];
    // (counted without the area: a 「㎡あたり」 line with a price counts as priced even while the area is blank)
    if (total(cl) == null && num(d.cost) != null) rows.unshift({ name: '原価', qty: null, unit: '', unitPrice: num(d.cost), kind: 'cost' });
    if (total(vl) == null && num(d.varCost) != null) rows.splice(rows.length - ll.length, 0, { name: '送料・手数料など', qty: null, unit: '', unitPrice: num(d.varCost), kind: 'var' });
    if (total(ll) == null && num(d.laborCost) != null) rows.push({ name: '人件費', qty: null, unit: '', unitPrice: num(d.laborCost), kind: 'labor' });
    return rows;
  };
  // the table → costLines/cost (原価 lines), varLines/varCost (変動費 lines) and laborLines/laborCost (人件費 lines).
  // A kind without priced lines → null (not 0). 人件費 that was never used stays undefined (no 「未入力」 note for old data).
  Money.applyCostLines = (d, rows) => {
    rows = Array.isArray(rows) ? rows : [];
    const of = (k) => rows.filter(r => (r.kind === 'var' || r.kind === 'labor' ? r.kind : 'cost') === k).map(strip);
    const c = of('cost'), v = of('var'), l = of('labor');
    d.costLines = c.length ? c : null; d.varLines = v.length ? v : null;
    const ctx = Money.lineCtx(d);
    d.cost = total(c, ctx); d.varCost = total(v, ctx);
    if (l.length || d.laborLines != null) d.laborLines = l.length ? l : null;
    if (l.length || d.laborCost !== undefined) d.laborCost = total(l, ctx);
    return d;
  };
  Money.fixedRows = (d) => {
    const fl = Array.isArray(d.fixedLines) ? d.fixedLines.map(r => Object.assign({}, r)) : [];
    if (total(fl) == null && num(d.fixedCost) != null) fl.unshift({ name: '固定費', qty: null, unit: '', unitPrice: num(d.fixedCost) });
    return fl;
  };
  Money.applyFixedLines = (d, rows) => {
    rows = Array.isArray(rows) && rows.length ? rows.map(strip) : null;
    d.fixedLines = rows; d.fixedCost = total(rows);
    return d;
  };

  // results. unit/pct follow M.Calc.bizMargin (送料などが空欄なら引かずに注記), break-even follows M.Fin.breakeven
  // with 1件あたりの費用 = 原価 + 変動費 + 人件費. Every result is null when a needed number is missing.
  // Area mode: price = 単価 × 1件あたりの面積 (not the stored price), plus perAreaUnit (1㎡あたり残るお金 = unit ÷ 面積)
  // and beArea / targetArea (= 件数（切り上げ）× 1件あたりの面積).
  Money.calc = (d) => {
    const area = Money.isArea(d), ap = area ? Money.areaPrice(d) : null;
    const price = area ? ap.price : num(d.price), cost = num(d.cost), varCost = num(d.varCost), laborCost = num(d.laborCost), fixed = num(d.fixedCost), target = num(d.profitTarget);
    const m = M.Calc.bizMargin({ price, cost, varCost, laborCost: d.laborCost, laborLines: d.laborLines });
    const missing = [];
    if (price == null) { if (area) missing.push(...ap.missing); else missing.push('販売価格'); }
    // a cost that is unknown only because the area is blank is already covered by 「1件あたりの面積」
    if (cost == null && !(area && ap.area == null && needsArea(d.costLines, Money.lineCtx(d)))) missing.push('原価');
    const out = { price, cost, varCost, laborCost, fixed, target, unit: m ? m.unit : null, pct: m ? m.pct : null, varMissing: varCost == null,
      laborMissing: laborCost == null && M.Calc.laborUsed(d), missing,
      priceZero: price === 0, beUnits: null, beSales: null, targetUnits: null,
      areaMode: area, areaUnit: area ? Money.areaUnit(d) : null, area: area ? ap.area : null, rate: area ? ap.rate : null,
      perAreaUnit: null, beArea: null, targetArea: null };
    if (area && m && ap.area > 0) out.perAreaUnit = m.unit / ap.area;
    if (m && fixed != null && m.unit > 0 && M.Fin?.breakeven) {
      const be = M.Fin.breakeven({ fixed, price, varCost: cost + (varCost ?? 0) + (laborCost ?? 0), targetProfit: target });
      if (be) { out.beUnits = ceil(be.beUnits); out.beSales = be.beSales; out.targetUnits = be.targetUnits != null ? ceil(be.targetUnits) : null; }
      if (area && ap.area != null) {
        if (out.beUnits != null) out.beArea = r6(out.beUnits * ap.area);
        if (out.targetUnits != null) out.targetArea = r6(out.targetUnits * ap.area);
      }
    }
    return out;
  };
  // "1セット" → "セット" (used as 「月に◯セット」). "1件（30㎡）" → "件". Unknown → 個 (area mode: 件)
  Money.counter = (priceUnit, fallback = '個') => {
    const m = String(priceUnit || '').trim().replace(/\s*[（(][^）)]*[）)]$/, '').match(/^1\s*(個|件|セット|回|本|枚|台|名|人|食|箱|袋|点|着|冊|杯|組|コース|プラン|契約|現場)$/);
    return m ? m[1] : fallback;
  };

  let certOpen = false; // 「確度も記録する」 stays as chosen while the app is open

  // UI.moneyCard(data, onChange, opts): edits `data` in place and calls onChange(data) on every keystroke.
  // opts: { fixed: show ④⑤ (monthly fixed costs and break-even), certKeys: keys that get 未確定/仮設定/確定 (data[key + '__c']) }
  UI.moneyCard = (data, onChange, opts = {}) => {
    const emit = () => { refresh(); onChange && onChange(data); };
    const certKeys = opts.certKeys || [];
    const numInput = (key, ph, aria, after) => {
      const el = h('input', { type: 'text', inputmode: 'decimal', value: data[key] ?? '', placeholder: ph, 'aria-label': aria });
      const warn = h('div.help.money-warn');
      el.addEventListener('input', () => {
        const raw = el.value.trim();
        const v = raw === '' ? null : U.num(raw);
        warn.textContent = raw !== '' && v == null ? '数値として認識できません' : (v != null && v < 0 ? '負の値です。意図した値か確認してください' : '');
        data[key] = raw === '' ? null : (v == null ? raw : v);
        after && after(); emit();
      });
      return { el, box: h('div', el, warn) };
    };
    const field = (label, input, help) => h('div.field', h('label.fl', label), input, help ? h('div.help', help) : null);
    const toggle = (label, open, onClick) => h('button.btn.sm.ghost.money-toggle', { type: 'button', 'aria-expanded': String(!!open), on: { click: onClick } }, (open ? '▲ ' : '▼ ') + label);
    const step = (n, title, sub, ...body) => h('section.money-step', h('div.money-step-title', h('span.money-num', { 'aria-hidden': 'true' }, n), title instanceof Node ? title : h('span', title)), sub ? h('p.small.muted.money-sub', sub) : null, ...body);

    // ---- ① 売る値段 ----
    const unitIn = h('input', { type: 'text', value: data.priceUnit || '', placeholder: '例：1個、1セット、1回、1ヶ月', 'aria-label': '販売単位' });
    unitIn.addEventListener('input', () => { data.priceUnit = unitIn.value; emit(); });
    let price = null; // the 販売価格 input (「1ついくら」 only)
    let priceOpen = !U.isBlank(data.priceLines);
    const priceLinesBox = h('div.money-lines');
    const drawPrice = () => {
      priceLinesBox.innerHTML = '';
      priceLinesBox.append(toggle(priceOpen ? '内訳を閉じる' : '内訳で入れる（セット・オプションなど）', priceOpen, () => { priceOpen = !priceOpen; drawPrice(); }));
      if (priceOpen) priceLinesBox.append(h('p.small.muted.money-sub', '品目ごとに入れると、合計が販売価格に入ります。'),
        UI.linesInput(U.isBlank(data.priceLines) ? [{ name: '', qty: null, unit: '', unitPrice: null }] : data.priceLines, (v) => {
          data.priceLines = v;
          const t = UI.linesTotal(v);
          if (t) { data.price = t.total; if (price) price.el.value = t.total; }
          emit();
        }, { namePh: '品目（例：本体、オプション）' }));
    };

    // 値段の決め方：「1ついくら」(the price is typed) ／「面積で計算」(単価 × 1件あたりの面積)
    const modeBox = h('div.tabs.money-mode', { role: 'radiogroup', 'aria-label': '値段の決め方' });
    const autoPrice = h('div.money-auto', { 'aria-live': 'polite' });
    const priceBody = h('div');
    const afterArea = () => { Money.applyArea(data); unitIn.value = data.priceUnit || ''; drawCost(); };
    const drawMode = () => {
      modeBox.innerHTML = '';
      [['unit', '1ついくら'], ['area', '面積で計算']].forEach(([v, l]) => {
        const on = (Money.isArea(data) ? 'area' : 'unit') === v;
        modeBox.append(h('button.tab' + (on ? '.active' : ''), { type: 'button', role: 'radio', 'aria-checked': String(on), on: { click: () => {
          if (on) return;
          data.priceMode = v;
          if (v === 'area' && !data.areaUnit) data.areaUnit = '㎡';
          afterArea(); drawMode(); drawPriceBody(); emit();
        } } }, l));
      });
    };
    const drawPriceBody = () => {
      priceBody.innerHTML = '';
      if (!Money.isArea(data)) {
        unitIn.placeholder = '例：1個、1セット、1回、1ヶ月';
        price = numInput('price', '例：5,000', '販売価格（円）');
        priceBody.append(h('div.form-grid.money-grid', field('販売単位', unitIn), field('販売価格（円）', price.box)), priceLinesBox);
        drawPrice();
        return;
      }
      price = null;
      const u = Money.areaUnit(data), qty = Money.areaLabel(data) + '（標準・' + u + '）';
      const sel = h('select', { 'aria-label': '単価の単位' }, Money.AREA_UNITS.map(x => h('option', { value: x, selected: x === u }, x)));
      sel.addEventListener('change', () => { data.areaUnit = sel.value; afterArea(); drawPriceBody(); emit(); priceBody.querySelector('select')?.focus(); });
      const rate = numInput('unitRate', '例：3,500', '単価（円/' + u + '）', afterArea);
      const area = numInput('areaPerSale', '例：30', qty, afterArea);
      unitIn.placeholder = '例：1件（30' + u + '）';
      priceBody.append(h('div.form-grid.money-grid',
        field('単価の単位', sel),
        field('単価（円/' + u + '）', rate.box, '1' + u + 'あたりの値段'),
        field(qty, area.box, 'よくある1件の大きさ。だいたいでOK'),
        field('販売単位', unitIn, '「1件（30' + u + '）」のように自動で入ります。書き換えてもOK'),
        field('販売価格（自動計算・円）', autoPrice, '単価 × ' + Money.areaLabel(data))));
    };

    // ---- ② 1つ売れるごとにかかるお金 ----
    const costBox = h('div');
    let costLinesMode = !U.isBlank(data.costLines) || !U.isBlank(data.varLines) || !U.isBlank(data.laborLines);
    // 人件費 = 1件ごとの作業・施工の手間。毎月決まった給料は固定費（product form has no ④, so name the business page）
    const fixedPayNote = '毎月決まった給料（固定給）は' + (opts.fixed ? ' ④ 固定費へ' : '事業管理の固定費へ');
    const drawCost = () => {
      costBox.innerHTML = '';
      const area = Money.isArea(data), u = Money.areaUnit(data);
      if (!costLinesMode) {
        const c = numInput('cost', '例：2,000', '原価（円）'), v = numInput('varCost', '例：500', '送料・手数料など（円）'), l = numInput('laborCost', '例：20,000', '人件費（円）');
        const per = area ? '1件あたり・' : '';
        costBox.append(...[h('div.form-grid.money-grid',
          field('材料・仕入れ（原価・' + per + '円）', c.box, '1つ作る・仕入れるのにかかるお金'),
          field('送料・手数料など（変動費・' + per + '円）', v.box, '送料・決済手数料・梱包材など。なければ空欄でOK'),
          field('人件費（作業・施工の手間・' + per + '円）', l.box, Money.LABOR_EXAMPLE + '＝20,000円。なければ空欄でOK。' + fixedPayNote)),
          area ? h('p.small.muted.money-sub', u + 'ごとにかかる費用は「内訳で入れる」で、行ごとに「' + u + 'あたり」を選べます。') : null,
          toggle('内訳で入れる（品目ごとに）', false, () => { costLinesMode = true; drawCost(); })].filter(Boolean));
        return;
      }
      const ctx = Money.lineCtx(data);
      costBox.append(h('p.small.muted.money-sub', '品目ごとに「種類」を選ぶと、原価・送料・手数料など・人件費に自動で分けて合計します。'
          + (area ? '「' + u + 'あたり」の行は、数量×単価×' + Money.areaLabel(data) + '（' + (ctx.area == null ? '未入力' : U.fmt(ctx.area) + u) + '）で計算します。' : '')),
        h('p.small.muted.money-sub', '人件費は、数量に時間、単価に時給を入れます（' + Money.LABOR_EXAMPLE + '）。' + fixedPayNote + '。'),
        UI.linesInput(Money.joinLines(data), (rows) => { Money.applyCostLines(data, rows); emit(); }, {
          kinds: Money.KINDS, namePh: '品目（例：材料A、送料、作業）',
          per: area ? { label: u + 'あたり', area: ctx.area } : null,
          totalText: (rows) => {
            const part = (k) => rows.filter(r => (r.kind || 'cost') === k);
            const wait = area && (needsArea(part('cost'), ctx) || needsArea(part('var'), ctx) || needsArea(part('labor'), ctx));
            // 人件費 appears once it is used (a 人件費 row, or the key was ever set)
            const labor = part('labor').length || data.laborCost !== undefined ? '／人件費 ' + yen(total(part('labor'), ctx)) : '';
            return '原価 ' + yen(total(part('cost'), ctx)) + '／送料・手数料など ' + yen(total(part('var'), ctx)) + labor + (wait ? '（' + Money.areaLabel(data) + 'を入れると計算されます）' : '');
          },
        }));
    };
    drawCost();
    drawMode(); drawPriceBody();

    // ---- ③ 1つあたり残るお金 (live) ----
    const result = h('div.money-result', { 'aria-live': 'polite' });
    const bar = (r) => {
      const parts = [['cost', r.cost, '原価'], ['var', r.varCost, '送料・手数料など'], ['labor', r.laborCost, '人件費'], ['keep', Math.max(r.unit, 0), '残る利益']].filter(p => p[1] != null && p[1] > 0);
      const whole = Math.max(r.price, (r.cost || 0) + (r.varCost || 0) + (r.laborCost || 0));
      if (!whole || !parts.length) return null;
      const pct = (v) => U.pct(v / r.price * 100, 0);
      return h('div',
        h('div.money-bar', { role: 'img', 'aria-label': '販売価格の内わけ：' + parts.map(p => p[2] + ' ' + U.yen(p[1])).join('、') },
          parts.map(p => h('span.money-seg.seg-' + p[0], { style: { width: (p[1] / whole * 100) + '%' } }))),
        h('div.money-legend', parts.map(p => h('span.money-key', h('i.money-dot.seg-' + p[0], { 'aria-hidden': 'true' }), p[2] + ' ', h('b', U.yen(p[1])), h('span.muted', '（' + pct(p[1]) + '）')))));
    };

    // ---- ④ 毎月かかるお金（固定費） ----
    const fixedBox = h('div');
    let fixedLinesMode = !U.isBlank(data.fixedLines);
    const drawFixed = () => {
      fixedBox.innerHTML = '';
      if (!fixedLinesMode) {
        const f = numInput('fixedCost', '例：300,000', '固定費（円/月）');
        fixedBox.append(h('div.form-grid.money-grid', field('固定費（円/月）', f.box, '家賃・毎月決まった給料（固定給）・通信費など、売れても売れなくても毎月かかるお金')),
          toggle('内訳で入れる（家賃・固定給など）', false, () => { fixedLinesMode = true; drawFixed(); }));
        return;
      }
      fixedBox.append(UI.linesInput(Money.fixedRows(data), (rows) => { Money.applyFixedLines(data, rows); emit(); }, { simple: true, namePh: '項目（例：家賃、固定給）', amountHead: '金額（円/月）', totalLabel: '固定費の合計（月）' }));
    };
    if (opts.fixed) drawFixed();
    const beBox = h('div.money-be', { 'aria-live': 'polite' });
    const beTitle = h('span'); // follows the 販売単位: 「何セット売れば黒字？」

    // ---- 確度（未確定／仮設定／確定）: hidden until 「確度も記録する」 ----
    const CERT_LABEL = { price: '販売価格', cost: '原価', varCost: '送料・手数料など', laborCost: '人件費', fixedCost: '固定費' };
    const certPanel = h('div.money-cert');
    const drawCert = () => {
      certPanel.innerHTML = '';
      certPanel.style.display = certOpen ? '' : 'none';
      if (!certOpen) return;
      certPanel.append(h('p.small.muted.money-sub', '未確定：まだ決まっていない／仮設定：とりあえずの値／確定：決定済み'),
        h('div.money-cert-grid', certKeys.map(k => {
          const s = h('select.cert', { 'aria-label': (CERT_LABEL[k] || k) + 'の確度' }, M.OPT.certainty.map(o => h('option', { value: o, selected: (data[k + '__c'] || '未確定') === o }, o)));
          s.addEventListener('change', () => { data[k + '__c'] = s.value; emit(); });
          return h('label.money-cert-item', h('span.small', CERT_LABEL[k] || k), s);
        })));
    };
    const certBtn = certKeys.length ? h('button.btn.sm.ghost', { type: 'button', on: { click: () => { certOpen = !certOpen; certBtn.setAttribute('aria-pressed', String(certOpen)); certBtn.textContent = certOpen ? '確度を隠す' : '確度も記録する'; drawCert(); } } }) : null;
    if (certBtn) { certBtn.setAttribute('aria-pressed', String(certOpen)); certBtn.textContent = certOpen ? '確度を隠す' : '確度も記録する'; }
    drawCert();

    const refresh = () => {
      const r = Money.calc(data);
      if (r.areaMode) {
        autoPrice.innerHTML = '';
        autoPrice.append(r.price != null
          ? h('div', h('b.money-auto-val', U.yen(r.price)), h('span.small.muted', '＝ ' + U.yen(r.rate) + ' × ' + U.fmt(r.area) + r.areaUnit))
          : h('div', h('b.money-auto-val.unmeasured', '—'), h('span.small.muted', '「' + Money.areaPrice(data).missing.join('」と「') + '」を入れると自動で入ります')));
      }
      result.innerHTML = '';
      if (r.unit == null) {
        result.append(h('div.money-big.unmeasured', '—'),
          h('div.small.muted', r.priceZero ? '販売価格が0円のため計算できません。' : '「' + r.missing.join('」と「') + '」を入れると計算されます。'));
      } else {
        result.append(...[ // (Element.append would print null as text)
          h('div.money-big' + (r.unit < 0 ? '.neg' : ''), U.yen(r.unit), h('small', '／' + (data.priceUnit || (r.areaMode ? '1件' : '1つ')))),
          r.perAreaUnit != null ? h('div.money-rate', '1' + r.areaUnit + 'あたり ', h('b', U.yen(r.perAreaUnit)), ' 残ります') : null,
          h('div.money-rate', '販売価格の ', h('b', U.pct(r.pct, 1)), ' が残ります（粗利率）'),
          r.varMissing || r.laborMissing ? h('div.small.muted', [r.varMissing ? '送料・手数料など' : null, r.laborMissing ? '人件費' : null].filter(Boolean).join('と') + 'が空欄のため、引かずに計算しています。') : null,
          r.unit < 0 ? h('div.sugg.bad.money-note', '1つ売るごとに赤字です。値段か費用を見直しましょう。') : null,
          bar(r)].filter(Boolean));
      }
      if (!opts.fixed) return;
      beBox.innerHTML = '';
      const cnt = Money.counter(data.priceUnit, r.areaMode ? '件' : '個');
      const au = r.areaUnit; // 「月に◯㎡（◯件×◯㎡）」 in area mode
      beTitle.textContent = '何' + cnt + '売れば黒字？';
      if (r.unit == null) beBox.append(h('p.small.muted', '③が計算されると、何' + cnt + '売れば黒字になるかを表示します。'));
      else if (r.unit <= 0) beBox.append(h('p.small.muted', '1つあたり残るお金がマイナス（または0円）のため、売るほど赤字になります。'));
      else if (r.fixed == null) beBox.append(h('p.small.muted', '④の固定費を入れると、何' + cnt + '売れば黒字になるかが分かります。'));
      else if (r.fixed === 0) beBox.append(h('div.money-be-main', '固定費が0円のため、1' + cnt + '目から黒字です。'));
      else {
        beBox.append(...[h('div.money-be-main', '月に ', h('b.money-be-num', U.fmt(r.beUnits) + cnt), ' 売れば黒字', h('span.small.muted', '（損益分岐点）')),
          r.beArea != null ? h('div.money-be-area', au + 'にすると 月に ', h('b', U.fmt(r.beArea) + au), h('span.small.muted', '（' + U.fmt(r.beUnits) + cnt + '×' + U.fmt(r.area) + au + '）')) : null,
          h('div.small.muted', '売上にすると 月 ' + U.yen(r.beSales) + ' が目安です。')].filter(Boolean));
        if (r.target != null && r.targetUnits != null) beBox.append(h('div.money-be-target', '目標利益 ' + U.yen(r.target) + ' に必要な数：', h('b', U.fmt(r.targetUnits) + cnt + '／月'),
          r.targetArea != null ? h('span', '（月に ', h('b', U.fmt(r.targetArea) + au), '＝' + U.fmt(r.targetUnits) + cnt + '×' + U.fmt(r.area) + au + '）') : null));
      }
      beBox.append(h('div.small.money-links', h('a', { href: '#/breakeven' }, '損益分岐点を詳しく見る →')));
    };

    const card = h('div.money-card',
      h('div.money-head', h('div', h('h3', '1つ売れたら、いくら残る？'), h('p.small.muted.money-sub', '売る値段から、1つ売れるごとにかかるお金を引くと「1つあたり残るお金」が分かります。入れたそばから計算されます。')), certBtn),
      certPanel,
      step('1', '売る値段', null, modeBox, priceBody),
      step('2', '1つ売れるごとにかかるお金', null, costBox),
      step('3', '1つあたり残るお金', null, result),
      opts.fixed ? step('4', '毎月かかるお金（固定費）', null, fixedBox) : null,
      opts.fixed ? step('5', beTitle, null, beBox) : null);
    card.refresh = refresh; // UI.form calls this when another field changes (e.g. 月間利益目標)
    refresh();
    return card;
  };
})(window.MOS);
