/* Marketing OS — お金の計算カード「1つ売れたら、いくら残る？」(business page and product form).
   One card for the price, the per-unit costs (原価 / 変動費 in one breakdown table), the monthly fixed costs,
   and live results (1つあたり残るお金・率・損益分岐点). It writes into the same keys as before:
   price / priceLines, cost / costLines (原価 lines), varCost / varLines (変動費 lines), fixedCost / fixedLines.
   Missing numbers stay null and are shown as "—" (never 0). */
'use strict';
(function (M) {
  const { h, U, UI } = M;
  const Money = M.Money = {};
  const num = (v) => U.num(v);
  const yen = (v) => (v == null ? '—' : U.yen(v));
  const ceil = (x) => Math.ceil(x - 1e-9); // 100.0000000001 (floating point) still counts as 100

  Money.KINDS = [['cost', '材料・仕入れ（原価）'], ['var', '送料・手数料など（変動費）']];
  const KIND_LABEL = { cost: '原価', var: '送料・手数料など' };

  const total = (lines) => UI.linesTotal(lines)?.total ?? null;
  const strip = (r) => { const o = Object.assign({}, r); delete o.kind; return o; };

  // rows of the one "1つ売れるごとにかかるお金" table. Old data: costLines all count as 原価.
  // A plain amount without priced lines (old data or typed as a single number) becomes one row, so nothing is lost on the first edit.
  Money.joinLines = (d) => {
    const cl = Array.isArray(d.costLines) ? d.costLines : [], vl = Array.isArray(d.varLines) ? d.varLines : [];
    const rows = [...cl.map(r => Object.assign({}, r, { kind: 'cost' })), ...vl.map(r => Object.assign({}, r, { kind: 'var' }))];
    if (total(cl) == null && num(d.cost) != null) rows.unshift({ name: '原価', qty: null, unit: '', unitPrice: num(d.cost), kind: 'cost' });
    if (total(vl) == null && num(d.varCost) != null) rows.push({ name: '送料・手数料など', qty: null, unit: '', unitPrice: num(d.varCost), kind: 'var' });
    return rows;
  };
  // the table → costLines/cost (原価 lines) and varLines/varCost (変動費 lines). A kind without priced lines → null (not 0)
  Money.applyCostLines = (d, rows) => {
    rows = Array.isArray(rows) ? rows : [];
    const c = rows.filter(r => r.kind !== 'var').map(strip), v = rows.filter(r => r.kind === 'var').map(strip);
    d.costLines = c.length ? c : null; d.varLines = v.length ? v : null;
    d.cost = total(c); d.varCost = total(v);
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
  // with 1件あたりの費用 = 原価 + 変動費. Every result is null when a needed number is missing.
  Money.calc = (d) => {
    const price = num(d.price), cost = num(d.cost), varCost = num(d.varCost), fixed = num(d.fixedCost), target = num(d.profitTarget);
    const m = M.Calc.bizMargin({ price, cost, varCost });
    const missing = [];
    if (price == null) missing.push('販売価格'); if (cost == null) missing.push('原価');
    const out = { price, cost, varCost, fixed, target, unit: m ? m.unit : null, pct: m ? m.pct : null, varMissing: varCost == null, missing,
      priceZero: price === 0, beUnits: null, beSales: null, targetUnits: null };
    if (m && fixed != null && m.unit > 0 && M.Fin?.breakeven) {
      const be = M.Fin.breakeven({ fixed, price, varCost: cost + (varCost ?? 0), targetProfit: target });
      if (be) { out.beUnits = ceil(be.beUnits); out.beSales = be.beSales; out.targetUnits = be.targetUnits != null ? ceil(be.targetUnits) : null; }
    }
    return out;
  };
  // "1セット" → "セット" (used as 「月に◯セット」). Unknown → 個
  Money.counter = (priceUnit) => {
    const m = String(priceUnit || '').trim().match(/^1\s*(個|件|セット|回|本|枚|台|名|人|食|箱|袋|点|着|冊|杯|組|コース|プラン|契約)$/);
    return m ? m[1] : '個';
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
    const price = numInput('price', '例：5,000', '販売価格（円）');
    let priceOpen = !U.isBlank(data.priceLines);
    const priceLinesBox = h('div.money-lines');
    const drawPrice = () => {
      priceLinesBox.innerHTML = '';
      priceLinesBox.append(toggle(priceOpen ? '内訳を閉じる' : '内訳で入れる（セット・オプションなど）', priceOpen, () => { priceOpen = !priceOpen; drawPrice(); }));
      if (priceOpen) priceLinesBox.append(h('p.small.muted.money-sub', '品目ごとに入れると、合計が販売価格に入ります。'),
        UI.linesInput(U.isBlank(data.priceLines) ? [{ name: '', qty: null, unit: '', unitPrice: null }] : data.priceLines, (v) => {
          data.priceLines = v;
          const t = UI.linesTotal(v);
          if (t) { data.price = t.total; price.el.value = t.total; }
          emit();
        }, { namePh: '品目（例：本体、オプション）' }));
    };
    drawPrice();

    // ---- ② 1つ売れるごとにかかるお金 ----
    const costBox = h('div');
    let costLinesMode = !U.isBlank(data.costLines) || !U.isBlank(data.varLines);
    const drawCost = () => {
      costBox.innerHTML = '';
      if (!costLinesMode) {
        const c = numInput('cost', '例：2,000', '原価（円）'), v = numInput('varCost', '例：500', '送料・手数料など（円）');
        costBox.append(h('div.form-grid.money-grid',
          field('材料・仕入れ（原価・円）', c.box, '1つ作る・仕入れるのにかかるお金'),
          field('送料・手数料など（変動費・円）', v.box, '送料・決済手数料・梱包材など。なければ空欄でOK')),
          toggle('内訳で入れる（品目ごとに）', false, () => { costLinesMode = true; drawCost(); }));
        return;
      }
      costBox.append(h('p.small.muted.money-sub', '品目ごとに「種類」を選ぶと、原価と送料・手数料などに自動で分けて合計します。'),
        UI.linesInput(Money.joinLines(data), (rows) => { Money.applyCostLines(data, rows); emit(); }, {
          kinds: Money.KINDS, namePh: '品目（例：材料A、送料）',
          totalText: (rows) => {
            const sum = (k) => total(rows.filter(r => (r.kind || 'cost') === k));
            return '原価 ' + yen(sum('cost')) + '／送料・手数料など ' + yen(sum('var'));
          },
        }));
    };
    drawCost();

    // ---- ③ 1つあたり残るお金 (live) ----
    const result = h('div.money-result', { 'aria-live': 'polite' });
    const bar = (r) => {
      const parts = [['cost', r.cost, '原価'], ['var', r.varCost, '送料・手数料など'], ['keep', Math.max(r.unit, 0), '残る利益']].filter(p => p[1] != null && p[1] > 0);
      const whole = Math.max(r.price, (r.cost || 0) + (r.varCost || 0));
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
        fixedBox.append(h('div.form-grid.money-grid', field('固定費（円/月）', f.box, '家賃・人件費・通信費など、売れても売れなくても毎月かかるお金')),
          toggle('内訳で入れる（家賃・人件費など）', false, () => { fixedLinesMode = true; drawFixed(); }));
        return;
      }
      fixedBox.append(UI.linesInput(Money.fixedRows(data), (rows) => { Money.applyFixedLines(data, rows); emit(); }, { simple: true, namePh: '項目（例：家賃、人件費）', amountHead: '金額（円/月）', totalLabel: '固定費の合計（月）' }));
    };
    if (opts.fixed) drawFixed();
    const beBox = h('div.money-be', { 'aria-live': 'polite' });
    const beTitle = h('span'); // follows the 販売単位: 「何セット売れば黒字？」

    // ---- 確度（未確定／仮設定／確定）: hidden until 「確度も記録する」 ----
    const CERT_LABEL = { price: '販売価格', cost: '原価', varCost: '送料・手数料など', fixedCost: '固定費' };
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
      result.innerHTML = '';
      if (r.unit == null) {
        result.append(h('div.money-big.unmeasured', '—'),
          h('div.small.muted', r.priceZero ? '販売価格が0円のため計算できません。' : '「' + r.missing.join('」と「') + '」を入れると計算されます。'));
      } else {
        result.append(...[ // (Element.append would print null as text)
          h('div.money-big' + (r.unit < 0 ? '.neg' : ''), U.yen(r.unit), h('small', '／' + (data.priceUnit || '1つ'))),
          h('div.money-rate', '販売価格の ', h('b', U.pct(r.pct, 1)), ' が残ります（粗利率）'),
          r.varMissing ? h('div.small.muted', '送料・手数料などが空欄のため、引かずに計算しています。') : null,
          r.unit < 0 ? h('div.sugg.bad.money-note', '1つ売るごとに赤字です。値段か費用を見直しましょう。') : null,
          bar(r)].filter(Boolean));
      }
      if (!opts.fixed) return;
      beBox.innerHTML = '';
      const cnt = Money.counter(data.priceUnit);
      beTitle.textContent = '何' + cnt + '売れば黒字？';
      if (r.unit == null) beBox.append(h('p.small.muted', '③が計算されると、何' + cnt + '売れば黒字になるかを表示します。'));
      else if (r.unit <= 0) beBox.append(h('p.small.muted', '1つあたり残るお金がマイナス（または0円）のため、売るほど赤字になります。'));
      else if (r.fixed == null) beBox.append(h('p.small.muted', '④の固定費を入れると、何' + cnt + '売れば黒字になるかが分かります。'));
      else if (r.fixed === 0) beBox.append(h('div.money-be-main', '固定費が0円のため、1' + cnt + '目から黒字です。'));
      else {
        beBox.append(h('div.money-be-main', '月に ', h('b.money-be-num', U.fmt(r.beUnits) + cnt), ' 売れば黒字', h('span.small.muted', '（損益分岐点）')),
          h('div.small.muted', '売上にすると 月 ' + U.yen(r.beSales) + ' が目安です。'));
        if (r.target != null && r.targetUnits != null) beBox.append(h('div.money-be-target', '目標利益 ' + U.yen(r.target) + ' に必要な数：', h('b', U.fmt(r.targetUnits) + cnt + '／月')));
      }
      beBox.append(h('div.small.money-links', h('a', { href: '#/breakeven' }, '損益分岐点を詳しく見る →')));
    };

    const card = h('div.money-card',
      h('div.money-head', h('div', h('h3', '1つ売れたら、いくら残る？'), h('p.small.muted.money-sub', '売る値段から、1つ売れるごとにかかるお金を引くと「1つあたり残るお金」が分かります。入れたそばから計算されます。')), certBtn),
      certPanel,
      step('1', '売る値段', null, h('div.form-grid.money-grid', field('販売単位', unitIn), field('販売価格（円）', price.box)), priceLinesBox),
      step('2', '1つ売れるごとにかかるお金', null, costBox),
      step('3', '1つあたり残るお金', null, result),
      opts.fixed ? step('4', '毎月かかるお金（固定費）', null, fixedBox) : null,
      opts.fixed ? step('5', beTitle, null, beBox) : null);
    card.refresh = refresh; // UI.form calls this when another field changes (e.g. 月間利益目標)
    refresh();
    return card;
  };
})(window.MOS);
