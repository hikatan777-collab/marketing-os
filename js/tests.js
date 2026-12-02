/* Marketing OS — automated unit + integration tests (open tests.html). Uses the separate "marketing-os-test" database. */
'use strict';
(async function (M) {
  const { U, Store: S, Calc: C } = M;
  const results = [];
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const near = (a, b, eps = 1e-6) => a != null && b != null && Math.abs(a - b) < eps;
  const t = async (group, name, fn) => {
    try { const r = await fn(); results.push({ group, name, ok: r !== false, detail: typeof r === 'string' ? r : '' }); }
    catch (e) { results.push({ group, name, ok: false, detail: e.message }); }
  };
  const assert = (cond, msg) => { if (!cond) throw new Error(msg || 'assertion failed'); };

  while (!S.ready) await sleep(50);
  await S.resetAll();

  // ---------- Unit: formulas (§12) ----------
  const row = { revenue: 1000000, cogs: 600000, orders: 200, impressions: 100000, clicks: 2000, adCost: 200000, leads: 100, meetings: 50, deals: 20, newCustomers: 20, otherCost: 40000, adRevenue: 500000, fixedCost: 100000, repeatCustomers: 30, activeCustomers: 120, churned: 6 };
  const agg = C.aggregate([{ data: row }]);
  await t('計算式', '売上＝販売件数×平均販売単価（平均単価の逆算）', () => near(C.metric('aov', agg), 5000));
  await t('計算式', '粗利益＝売上−売上原価', () => near(C.metric('grossProfit', agg), 400000));
  await t('計算式', '粗利率＝粗利益÷売上×100', () => near(C.metric('grossMargin', agg), 40));
  await t('計算式', 'CTR＝クリック÷表示×100', () => near(C.metric('ctr', agg), 2));
  await t('計算式', 'CPC＝広告費÷クリック', () => near(C.metric('cpc', agg), 100));
  await t('計算式', 'CPM＝広告費÷表示×1000', () => near(C.metric('cpm', agg), 2000));
  await t('計算式', 'CVR＝成果÷対象行動×100（成果=問い合わせ）', () => near(C.metric('cvr', agg), 5));
  await t('計算式', 'CPA＝広告費÷成果数', () => near(C.metric('cpa', agg), 2000));
  await t('計算式', 'CAC＝獲得費用÷新規顧客', () => near(C.metric('cac', agg), 12000));
  await t('計算式', 'ROAS＝広告経由売上÷広告費×100', () => near(C.metric('roas', agg), 250));
  await t('計算式', '成約率＝成約÷商談×100', () => near(C.metric('closeRate', agg), 40));
  await t('計算式', '営業利益＝粗利−固定費−広告費−その他獲得費用', () => near(C.metric('opProfit', agg), 400000 - 100000 - 200000 - 40000));
  await t('計算式', 'ROI（粗利ベース）', () => near(C.metric('roi', agg), (400000 - 240000) / 240000 * 100));
  await t('計算式', 'リピート率・解約率', () => near(C.metric('repeatRate', agg), 25) && near(C.metric('churnRate', agg), 5));
  await t('計算式', '達成率＝実績÷目標×100（低いほど良い指標は目標÷実績）', () => near(C.achievement(80, 100), 80) && near(C.achievement(50, 40, true), 80));

  // ---------- Unit: missing / zero / negative ----------
  await t('異常値', 'ゼロ除算は null（算出しない）', () => C.div(5, 0) === null && C.metric('ctr', C.aggregate([{ data: { clicks: 5, impressions: 0 } }])) === null);
  await t('異常値', '未入力を0として扱わない', () => C.metric('cvr', C.aggregate([{ data: { clicks: 100 } }])) === null && C.aggregate([{ data: {} }]).revenue === null);
  await t('異常値', '達成率：実績未入力は null', () => C.achievement(null, 100) === null && C.achievement('', 100) === null);
  await t('異常値', '比率は分子・分母が揃った行のみで計算（紹介経由の問い合わせをCVRに混ぜない）', () => near(C.metric('cvr', C.aggregate([{ data: { clicks: 1000, leads: 50 } }, { data: { leads: 30 } }])), 5));
  await t('異常値', '負数・100%超の警告', () => C.sanity('ctr', 120) && C.sanity('aov', -1) && C.sanity('ctr', 5) === null);
  await t('異常値', '数値の解釈（カンマ・円・全角記号）', () => U.num('1,200円') === 1200 && U.num('abc') === null && U.num('') === null);

  // ---------- Unit: simulator (§12) ----------
  await t('シミュレーター', '逆算：必要成約・問い合わせ・クリック・広告費', () => {
    const r = C.simulate({ salesTarget: 1000000, aov: 10000, grossMarginPct: 50, fixedCost: 200000, closeRate: 20, leadRate: 5, cpc: 100, adShare: 100 });
    assert(near(r.deals, 100) && near(r.leads, 500) && near(r.clicks, 10000) && near(r.adCost, 1000000), JSON.stringify(r));
    assert(near(r.opProfit, 500000 - 200000 - 1000000), 'opProfit');
  });
  await t('シミュレーター', '広告費はCPCとCPMで二重計上しない', () => { const r = C.simulate({ salesTarget: 1000000, aov: 10000, closeRate: 20, leadRate: 5, ctr: 1, cpc: 100, cpm: 500, adShare: 100 }); return r.adCostBasis === 'CPC基準' && near(r.adCost, 1000000) && near(r.adCostByCpm, 500000); });
  await t('シミュレーター', '広告経由と他チャネルを区別', () => { const r = C.simulate({ salesTarget: 1000000, aov: 10000, closeRate: 20, leadRate: 5, cpc: 100, adShare: 60 }); return near(r.adLeads, 300) && near(r.otherLeads, 200) && near(r.clicks, 6000); });
  await t('シミュレーター', '利益目標から必要売上を逆算', () => { const r = C.simulate({ profitTarget: 100000, aov: 10000, grossMarginPct: 50, fixedCost: 200000, closeRate: 20, leadRate: 5, cpc: 10, adShare: 100 }); return near(r.revenueForProfit, 300000 / (0.5 - 0.1)); });
  await t('シミュレーター', '入力不足時は計算せず案内', () => !!C.simulate({ aov: 1000 }).missing);

  // ---------- Unit: others ----------
  await t('その他', 'ABテスト有意差（z検定）', () => { const r = C.abTest(1000, 50, 1000, 70); return near(r.p, 0.0597, 0.001) && !r.significant; });
  await t('その他', '必要サンプル数（5%→+20%、α=.05, 検出力.8）', () => { const n = C.sampleSize(5, 20); return n > 8000 && n < 8300; });
  await t('その他', 'ICE＝3項目の平均（未評価はnull）', () => near(C.ice({ i: 8, c: 6, e: 10 }), 8) && C.ice({ i: 8 }) === null);
  await t('その他', 'VRIO判定', () => C.vrio({ v: 'yes', r: 'yes', i: 'yes', o: 'yes' }).label === '持続的な競争優位' && C.vrio({ v: 'no' }).label === '競争劣位');
  await t('その他', '粗利率（事業管理）', () => near(C.bizMargin({ price: 5000, cost: 3000, varCost: 500 }).pct, 30));
  await t('その他', 'CSVの引用符・カンマ・改行', () => { const p = U.parseCSV(U.toCSV([['a,b', 'x"y', '1\n2']])); return p[0][0] === 'a,b' && p[0][1] === 'x"y' && p[0][2] === '1\n2'; });
  await t('その他', 'CSV書き出しで内訳の表が読める文字になる', () => U.toCSV([[[{ name: '材料A', qty: 0.5, unit: 'kg', unitPrice: 1200 }, { name: '包装', unitPrice: 30 }]]]) === '材料A 0.5kg ×1200|包装 ×30');
  await t('その他', 'CSV書き出しで数式を無害化（数値はそのまま・取り込みで元に戻る）', () => {
    const s = U.toCSV([['=1+1', '-5', -5, '@x', '-1,200', '12%', '- メモ']]);
    const p = U.parseCSV(s)[0];
    return s.startsWith("'=1+1,-5,-5,'@x,") && p[0] === '=1+1' && p[1] === '-5' && p[3] === '@x' && p[4] === '-1,200' && p[6] === '- メモ';
  });

  // ---------- Unit: safety (2026-12-01 見直し) ----------
  const UIx = M.UI, CL = M.Cloud;
  await t('安全', '危険なリンク（javascript: など）はリンクにしない', () => UIx.safeUrl('javascript:alert(1)') === null && UIx.safeUrl('data:text/html,x') === null && UIx.safeUrl(null) === null && UIx.safeUrl(' https://x.com ') === 'https://x.com' && !!UIx.safeUrl('HTTP://a'));
  await t('安全', '添付はPNG・JPEG・GIF・WebP・PDFだけ画面で開く（SVG・HTMLは開かない）', () =>
    UIx.inlineType({ name: 'a.png', type: 'image/png' }) === 'image/png' && UIx.inlineType({ name: 'A.PDF', type: 'application/pdf' }) === 'application/pdf'
    && !UIx.inlineType({ name: 'a.svg', type: 'image/svg+xml' }) && !UIx.inlineType({ name: 'a.png', type: 'text/html' }) && !UIx.inlineType({ name: 'a.html', type: 'image/png' })
    && !UIx.isRasterImage({ name: 'a.svg', type: 'image/svg+xml' }) && UIx.isRasterImage({ name: 'a.jpg', type: 'image/jpeg' }));
  await t('安全', '入力画面は変えた項目だけを保存する', () => JSON.stringify(UIx.changedFields({ a: 1, b: [1, 2], c: '', d: { x: 1 } }, { a: 1, b: [1, 2], c: null, d: { x: 2 }, e: 'n' })) === JSON.stringify({ d: { x: 2 }, e: 'n' }));
  await t('同期', '「共有しない」を選んだデータは組織に送らない', () => {
    const st = { businesses: [{ id: 'b1', updatedAt: '2026-01-01' }, { id: 'b2', updatedAt: '2026-01-01' }], records: [{ id: 'r1', bizId: 'b1', updatedAt: '2026-01-01' }, { id: 'r2', bizId: 'b2', updatedAt: '2026-01-01' }, { id: 'r3', bizId: 'b2', updatedAt: '2026-01-01' }], docs: {}, tombstones: { g1: '2026-01-01', g2: '2026-01-01' } };
    const ids = CL.toItems(st, ['b1', 'r2', 'g1']).map(i => i.id).sort().join(',');
    const priv = CL.localIds(st);
    const all = CL.toItems(st).length;
    st.records.push({ id: 'r4', bizId: 'b2', updatedAt: '2026-02-01' }); // under a private business: stays private
    st.businesses.push({ id: 'b3', updatedAt: '2026-02-01' }); st.records.push({ id: 'r5', bizId: 'b3', updatedAt: '2026-02-01' }); // new business: shared
    const pend = CL.pending(CL.toItems(st, priv), '', {}).map(i => i.id).sort().join(',');
    return ids === 'b2,g2,r3' && all === 7 && pend === 'b3,r5';
  });
  await t('同期', '大きすぎるデータは古い版を減らして送る（収まらなければ送らない）', () => {
    const versions = Array.from({ length: 30 }, (_, i) => ({ v: i, text: 'あ'.repeat(20000) }));
    const it = { id: 'd', kind: 'doc', json: JSON.stringify({ bizId: 'b', key: 'swot', doc: { _versions: versions } }), updatedAt: 'x' };
    const fit = CL.fitItem(it);
    const big = { id: 'r', kind: 'rec', json: JSON.stringify({ note: 'x'.repeat(1000000) }), updatedAt: 'x' };
    const small = { id: 's', kind: 'rec', json: '{"a":1}', updatedAt: 'x' };
    const fv = fit && JSON.parse(fit.json).doc._versions;
    return fit && CL.byteSize(fit.json) <= 900000 && fv.length < 30 && fv[0].v === 0 && CL.fitItem(big) === null && CL.fitItem(small) === small;
  });
  await t('その他', '原価・販売価格の内訳（数量×単価の合計、数量空欄は1、単価なしは数えない）', () => {
    const L = [{ name: '材料A', qty: 0.5, unit: 'kg', unitPrice: 1200 }, { name: '包装材', qty: '', unit: '枚', unitPrice: 30 }, { name: '作業', qty: 0.5, unit: '時間', unitPrice: 2000 }, { name: 'メモだけ', qty: 3 }];
    const t1 = M.UI.linesTotal(L);
    return t1.total === 1630 && t1.count === 3 && M.UI.linesTotal([]) === null && M.UI.linesTotal(null) === null && M.UI.lineAmount({ qty: 'x', unitPrice: 100 }) === null;
  });
  // ---------- お金の計算カード (js/money.js) ----------
  {
    const Mo = M.Money;
    await t('お金の計算', '内訳の種類で原価と変動費に分けて合計する（古い原価の内訳はすべて原価）', () => {
      const d = { costLines: [{ name: '材料A', qty: 2, unitPrice: 500 }] };
      const rows = Mo.joinLines(d);
      assert(rows.length === 1 && rows[0].kind === 'cost', 'old costLines → 原価');
      rows.push({ name: '送料', unitPrice: 600, kind: 'var' }, { name: '決済手数料', qty: 1, unitPrice: 180, kind: 'var' }, { name: '包装材', unitPrice: 50, kind: 'cost' });
      Mo.applyCostLines(d, rows);
      return d.cost === 1050 && d.varCost === 780 && d.costLines.length === 2 && d.varLines.length === 2 && !('kind' in d.costLines[0]) && !('kind' in d.varLines[0]);
    });
    await t('お金の計算', '1つあたり残るお金と率（販売価格−原価−変動費）', () => {
      const r = Mo.calc({ price: 5000, cost: 3000, varCost: 500 });
      return r.unit === 1500 && near(r.pct, 30) && near(r.pct, C.bizMargin({ price: 5000, cost: 3000, varCost: 500 }).pct) && r.varMissing === false && r.missing.length === 0;
    });
    await t('お金の計算', '損益分岐点の数＝固定費÷1つあたり残るお金（切り上げ）、目標利益に必要な数', () => {
      const r = Mo.calc({ price: 5000, cost: 1500, varCost: 500, fixedCost: 300000, profitTarget: 300000 });
      const r2 = Mo.calc({ price: 5980, cost: 3200, varCost: 600, fixedCost: 450000 });
      const neg = Mo.calc({ price: 1000, cost: 900, varCost: 200, fixedCost: 1000 });
      return r.beUnits === 100 && r.targetUnits === 200 && r.beSales === 500000 && r2.beUnits === 207 && r2.targetUnits === null && neg.unit === -100 && neg.beUnits === null;
    });
    await t('お金の計算', '固定費の内訳の合計が固定費になる（内訳がなければ1つの金額を1行にする）', () => {
      const d = { fixedCost: 200000 };
      const seeded = Mo.fixedRows(d);
      Mo.applyFixedLines(d, [{ name: '家賃', unitPrice: 150000 }, { name: '人件費', unitPrice: 250000 }, { name: 'メモだけ' }]);
      const e = Mo.applyFixedLines({ fixedCost: 5 }, null);
      return seeded.length === 1 && seeded[0].unitPrice === 200000 && d.fixedCost === 400000 && d.fixedLines.length === 3 && e.fixedCost === null && e.fixedLines === null;
    });
    await t('お金の計算', '未入力は0にしない（null と「足りない数字」の案内）', () => {
      const a = Mo.calc({ price: 5000 }), b = Mo.calc({ price: 5000, cost: 3000 }), c = Mo.calc({});
      const d = Mo.applyCostLines({}, [{ name: '材料', kind: 'cost' }, { name: '送料', kind: 'var' }]);
      return a.unit === null && a.pct === null && a.missing.join() === '原価' && a.beUnits === null
        && b.unit === 2000 && b.varMissing === true && b.beUnits === null && c.missing.join() === '販売価格,原価'
        && d.cost === null && d.varCost === null && Mo.calc({ price: 0, cost: 1 }).priceZero === true;
    });
    await t('お金の計算', '古いデータ（内訳なしの原価・変動費の金額）もそのまま計算でき、内訳にしても金額が変わらない', () => {
      const old = { price: 5980, cost: 3200, varCost: 600, fixedCost: 450000 };
      const r = Mo.calc(old);
      const rows = Mo.joinLines(old);
      const d = Mo.applyCostLines(Object.assign({}, old), rows);
      const mixed = Mo.joinLines({ costLines: [{ name: '材料', unitPrice: 1000 }], cost: 1000, varCost: 300 });
      return r.unit === 2180 && r.beUnits === 207 && rows.length === 2 && d.cost === 3200 && d.varCost === 600
        && mixed.length === 2 && mixed[1].kind === 'var' && mixed[1].unitPrice === 300 && Mo.counter('1セット') === 'セット' && Mo.counter('') === '個';
    });
    // ---- 人件費（作業・施工の手間・1件あたり） ----
    await t('お金の計算', '内訳の種類「人件費」は laborLines／laborCost に分けて合計する（使っていなければ項目を作らない）', () => {
      const d = Mo.applyCostLines({}, [{ name: '材料', unitPrice: 3000, kind: 'cost' }, { name: '送料', unitPrice: 500, kind: 'var' }, { name: '作業', qty: 8, unit: '時間', unitPrice: 2500, kind: 'labor' }]);
      const back = Mo.joinLines(d), seeded = Mo.joinLines({ cost: 1000, varCost: 200, laborCost: 4000 });
      const none = Mo.applyCostLines({}, [{ name: '材料', unitPrice: 3000, kind: 'cost' }]);
      const cleared = Mo.applyCostLines(Object.assign({}, d), [{ name: '材料', unitPrice: 3000, kind: 'cost' }]);
      return d.cost === 3000 && d.varCost === 500 && d.laborCost === 20000 && d.laborLines.length === 1 && !('kind' in d.laborLines[0])
        && back.length === 3 && back[2].kind === 'labor' && seeded.map(r => r.kind).join() === 'cost,var,labor' && seeded[2].unitPrice === 4000
        && !('laborCost' in none) && !('laborLines' in none) && cleared.laborCost === null && cleared.laborLines === null;
    });
    await t('お金の計算', '1つあたり残るお金・粗利率に人件費も含める（空欄は0にせず「含まず」の注記）', () => {
      const r = Mo.calc({ price: 30000, cost: 3000, varCost: 500, laborCost: 20000 });
      const m = C.bizMargin({ price: 30000, cost: 3000, varCost: 500, laborCost: 20000 });
      const blank = Mo.calc({ price: 30000, cost: 3000, varCost: 500, laborCost: null });
      const noPrice = C.bizMargin({ price: 30000, cost: 3000, varCost: 500, laborLines: [{ name: '作業' }] });
      return r.unit === 6500 && near(r.pct, 6500 / 30000 * 100) && r.laborCost === 20000 && r.laborMissing === false && m.unit === 6500 && m.laborMissing === false
        && blank.unit === 26500 && blank.laborMissing === true && noPrice.unit === 26500 && noPrice.laborMissing === true;
    });
    await t('お金の計算', '面積で計算：人件費の「㎡あたり」の行は×1件あたりの面積（面積を変えると数え直す）', () => {
      const d = Mo.applyCostLines({ priceMode: 'area', unitRate: 5000, areaPerSale: 30 }, [
        { name: '材料', unitPrice: 1500, perArea: true, kind: 'cost' }, { name: '施工', unitPrice: 800, perArea: true, kind: 'labor' }, { name: '段取り', qty: 2, unitPrice: 2500, kind: 'labor' }]);
      const r = Mo.calc(d);
      d.areaPerSale = 40; Mo.applyArea(d);
      const typed = Mo.applyArea({ priceMode: 'area', unitRate: 5000, areaPerSale: 30, laborCost: 9000, costLines: [{ unitPrice: 100, perArea: true }] });
      return r.price === 150000 && d.cost === 60000 && r.laborCost === 29000 && r.unit === 76000 && near(r.perAreaUnit, 76000 / 30, 1e-9)
        && d.laborCost === 37000 && d.laborLines[0].perArea === true && typed.laborCost === 9000;
    });
    await t('お金の計算', '損益分岐点・目標利益の数に人件費も含める（損益分岐点ページの初期値も 原価＋変動費＋人件費）', async () => {
      const r = Mo.calc({ price: 30000, cost: 3000, varCost: 500, laborCost: 20000, fixedCost: 65000, profitTarget: 65000 });
      const b = S.createBiz({ name: '人件費の損益分岐テスト', fixedCost: 100000, price: 3000, cost: 500, varCost: 300, laborCost: 200 });
      location.hash = '#/breakeven'; await sleep(200);
      const be = /損益分岐点の売上[\s\S]*¥150,000/.test(document.getElementById('main').innerText);
      S.removeBiz(b.id);
      return r.beUnits === 10 && r.targetUnits === 20 && r.beSales === 300000 && be;
    });
    await t('お金の計算', '人件費を使っていない古いデータは今までと同じ結果（注記も出さない）', () => {
      const old = { price: 5980, cost: 3200, varCost: 600, fixedCost: 450000 };
      const r = Mo.calc(old), m = C.bizMargin(old);
      const d = Mo.applyCostLines(Object.assign({}, old), Mo.joinLines(old));
      const a = Mo.applyArea({ priceMode: 'area', unitRate: 5000, areaPerSale: 30, costLines: [{ unitPrice: 100, perArea: true }] });
      return r.unit === 2180 && r.beUnits === 207 && r.laborCost === null && r.laborMissing === false && m.unit === 2180 && m.laborMissing === false
        && !('laborCost' in d) && !('laborLines' in d) && !('laborCost' in a) && Mo.joinLines(old).length === 2;
    });
    await t('お金の計算', '事業管理のカードで人件費を入れると、残るお金・帯グラフ・黒字ラインに反映する', async () => {
      const b = S.createBiz({ name: '人件費カードテスト', price: 30000, cost: 3000, varCost: 500, fixedCost: 65000 });
      S.setCurrentBiz(b.id);
      location.hash = '#/business'; await sleep(200);
      const card = document.getElementById('main').querySelector('.money-card');
      const before = card ? card.innerText : '';
      const el = card && card.querySelector('input[aria-label="人件費（円）"]');
      if (el) { el.value = '20000'; el.dispatchEvent(new Event('input', { bubbles: true })); }
      const after = card ? card.innerText : '';
      const seg = !!(card && card.querySelector('.money-seg.seg-labor'));
      await sleep(500);
      const saved = S.businesses().find(x => x.id === b.id)?.data.laborCost;
      S.removeBiz(b.id);
      return !!el && /¥26,500/.test(before) && !/人件費が空欄/.test(before) && /¥6,500/.test(after) && /月に\s*10個/.test(after) && /人件費\s*¥20,000/.test(after) && seg && saved === 20000;
    });
    // ---- 面積で計算（1㎡あたりの単価 × 1件あたりの面積） ----
    await t('お金の計算', '面積で計算：販売価格＝単価×1件あたりの面積、販売単位は「1件（30㎡）」（自分で書いた単位はそのまま）', () => {
      const d = Mo.applyArea({ priceMode: 'area', unitRate: 3500, areaPerSale: 30 });
      const own = Mo.applyArea({ priceMode: 'area', areaUnit: '坪', unitRate: 10000, areaPerSale: 2.5, priceUnit: '1現場' });
      const re = Mo.applyArea({ priceMode: 'area', unitRate: 3500, areaPerSale: 40, priceUnit: '1件（30㎡）' });
      return d.price === 105000 && d.priceUnit === '1件（30㎡）' && Mo.areaPrice(d).price === 105000
        && own.price === 25000 && own.priceUnit === '1現場' && re.priceUnit === '1件（40㎡）' && near(Mo.areaPrice({ unitRate: 0.1, areaPerSale: 3 }).price, 0.3, 1e-9)
        && Mo.counter('1件（30㎡）') === '件' && Mo.counter('1現場') === '現場' && Mo.counter('1式', '件') === '件';
    });
    await t('お金の計算', '「㎡あたり」の行の金額＝数量（空欄は1）×単価×1件あたりの面積（面積が空欄なら null）', () => {
      const L = { qty: 2, unitPrice: 100, perArea: true };
      return M.UI.lineAmount(L, { area: 30 }) === 6000 && M.UI.lineAmount({ unitPrice: 120, perArea: true }, { area: 30 }) === 3600
        && M.UI.lineAmount(L, { area: null }) === null && M.UI.lineAmount({ unitPrice: 100 }, { area: 30 }) === 100;
    });
    await t('お金の計算', '「1件あたり」と「㎡あたり」が混ざった内訳の合計が原価・変動費に入る', () => {
      const tot = M.UI.linesTotal([{ unitPrice: 1000 }, { unitPrice: 120, perArea: true }, { qty: 2, unitPrice: 50, perArea: true }], { area: 30 });
      const d = Mo.applyCostLines({ priceMode: 'area', unitRate: 5000, areaPerSale: 30 }, [
        { name: '材料', unitPrice: 1500, perArea: true, kind: 'cost' }, { name: '養生', unitPrice: 5000, kind: 'cost' },
        { name: '交通費', unitPrice: 3000, kind: 'var' }, { name: '廃材処理', unitPrice: 100, perArea: true, kind: 'var' }]);
      return tot.total === 7600 && tot.count === 3 && d.cost === 50000 && d.varCost === 6000 && d.costLines[0].perArea === true && !('kind' in d.costLines[0]);
    });
    await t('お金の計算', '面積で計算：1㎡あたり残るお金＝1件あたり残るお金÷1件あたりの面積', () => {
      const r = Mo.calc({ priceMode: 'area', unitRate: 5000, areaPerSale: 30, cost: 60000, varCost: 15000 });
      return r.price === 150000 && r.unit === 75000 && r.perAreaUnit === 2500 && near(r.pct, 50) && r.areaMode === true && r.areaUnit === '㎡'
        && Mo.calc({ price: 5000, cost: 3000 }).perAreaUnit === null;
    });
    await t('お金の計算', '面積で計算：黒字ラインと目標利益を件数と㎡（件数×1件あたりの面積）で出す', () => {
      const r = Mo.calc({ priceMode: 'area', unitRate: 5000, areaPerSale: 30, cost: 60000, varCost: 15000, fixedCost: 600000, profitTarget: 300000 });
      const r2 = Mo.calc({ priceMode: 'area', unitRate: 5000, areaPerSale: 30, cost: 60000, varCost: 15000, fixedCost: 610000 });
      return r.beUnits === 8 && r.beArea === 240 && r.targetUnits === 12 && r.targetArea === 360 && r2.beUnits === 9 && r2.beArea === 270 && r2.targetArea === null;
    });
    await t('お金の計算', '面積で計算：単価・面積が空欄なら0にせず null と足りない項目を出す（入力済みの販売価格は消さない）', () => {
      const d = Mo.applyArea({ priceMode: 'area', unitRate: 5000, price: 80000 });
      const r = Mo.calc(d);
      const c = Mo.applyCostLines({ priceMode: 'area', unitRate: 5000 }, [{ name: '材料', unitPrice: 1500, perArea: true, kind: 'cost' }, { name: '養生', unitPrice: 5000, kind: 'cost' }]);
      const rc = Mo.calc(c);
      const none = Mo.calc({ priceMode: 'area' });
      return d.price === 80000 && r.price === null && r.unit === null && r.perAreaUnit === null && r.missing.join() === '1件あたりの面積,原価'
        && c.cost === null && rc.missing.join() === '1件あたりの面積' && none.missing.join() === '単価,1件あたりの面積,原価' && rc.beArea === null;
    });
    await t('お金の計算', '「1ついくら」では「㎡あたり」の印を無視する（数量×単価。古いデータもそのまま）', () => {
      const rows = [{ name: '材料', unitPrice: 1500, perArea: true, kind: 'cost' }, { name: '養生', unitPrice: 5000, kind: 'cost' }];
      const u = Mo.applyCostLines({ areaPerSale: 30 }, rows.map(r => Object.assign({}, r)));
      const back = Mo.applyCostLines({ priceMode: 'area', unitRate: 5000, areaPerSale: 30 }, rows.map(r => Object.assign({}, r)));
      const before = back.cost;
      back.priceMode = 'unit'; Mo.applyArea(back);
      const old = Mo.calc({ price: 5980, cost: 3200, varCost: 600, fixedCost: 450000 });
      return u.cost === 6500 && before === 50000 && back.cost === 6500 &&M.UI.linesTotal(rows).total === 6500 && old.unit === 2180 && old.areaMode === false && old.beArea === null;
    });
    await t('お金の計算', '事業管理のカードで「面積で計算」を選ぶと、販売価格・1㎡あたり・㎡の黒字ラインを表示する', async () => {
      const b = S.createBiz({ name: '面積テスト', cost: 60000, varCost: 15000, fixedCost: 600000 });
      S.setCurrentBiz(b.id);
      location.hash = '#/business'; await sleep(200);
      const card = document.getElementById('main').querySelector('.money-card');
      const btn = card && [...card.querySelectorAll('.money-mode button')].find(x => x.textContent === '面積で計算');
      if (btn) btn.click();
      const set = (label, v) => { const el = card.querySelector('input[aria-label="' + label + '"]'); if (el) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); } return !!el; };
      const ok1 = set('単価（円/㎡）', '5000');
      const mid = card ? card.innerText : '';
      const ok2 = set('1件あたりの面積（標準・㎡）', '30');
      const txt = card ? card.innerText : '';
      const perSel = card.querySelector('select.lines-per');
      await sleep(500);
      const saved = S.businesses().find(x => x.id === b.id)?.data || {};
      S.removeBiz(b.id);
      return !!btn && ok1 && ok2 && /1件あたりの面積/.test(mid) && /—/.test(mid) && /¥150,000/.test(txt) && /1㎡あたり\s*¥2,500/.test(txt)
        && /月に\s*8件/.test(txt) && /240㎡/.test(txt) && perSel === null
        && saved.priceMode === 'area' && saved.price === 150000 && saved.unitRate === 5000 && saved.areaPerSale === 30 && saved.priceUnit === '1件（30㎡）' && saved.areaUnit === '㎡';
    });
    await t('お金の計算', '事業管理にカードが表示され、入力するとすぐ計算し直す', async () => {
      const b = S.createBiz({ name: 'お金カードテスト', price: 5000, cost: 3000, varCost: 500, fixedCost: 150000, profitTarget: 150000 });
      S.setCurrentBiz(b.id);
      location.hash = '#/business'; await sleep(200);
      const main = document.getElementById('main');
      const card = main.querySelector('.money-card');
      const before = card ? card.innerText : '';
      const price = card && card.querySelector('input[aria-label="販売価格（円）"]');
      if (price) { price.value = '6000'; price.dispatchEvent(new Event('input', { bubbles: true })); }
      const after = card ? card.innerText : '';
      await sleep(500);
      const saved = S.businesses().find(x => x.id === b.id)?.data.price;
      const separate = [...main.querySelectorAll('label.fl')].some(l => /原価の内訳|変動費（円\/件）/.test(l.textContent));
      S.removeBiz(b.id);
      return !!card && /1つ売れたら、いくら残る？/.test(before) && /¥1,500/.test(before) && /月に\s*100個/.test(before) && /200個／月/.test(before)
        && /¥2,500/.test(after) && /60個/.test(after) && saved === 6000 && !separate;
    });
  }

  await t('カレンダー', 'タスクは予定日に表示（空欄なら期限の日、期限が別の日なら⏰も）', () => {
    const ev = M.taskEvents([{ id: 'a', data: { title: 'A', date: '2026-04-01', due: '2026-04-05', status: '未着手' } }, { id: 'b', data: { title: 'B', due: '2026-04-07', status: '完了' } }, { id: 'c', data: { title: 'C' } }]);
    const a = ev.filter(e => e.id === 'a').map(e => e.date).sort().join(), b = ev.filter(e => e.id === 'b');
    return a === '2026-04-01,2026-04-05' && b.length === 1 && b[0].date === '2026-04-07' && !ev.some(e => e.id === 'c');
  });
  await t('チーム', '担当者は登録した名前で表示（名前がなければメールの@より前）', () => {
    const cl = S.settings().cloud, saveEnabled = M.Cloud.enabled;
    S.state().settings.cloud = Object.assign({}, cl, { members: [{ email: 'a@example.com', role: 'member', name: '山田 太郎' }, { email: 'b@example.com', role: 'member', name: '' }] });
    M.Cloud.enabled = () => true;
    try { return M.Team.label('a@example.com') === '山田 太郎' && M.Team.label('b@example.com') === 'b'; }
    finally { M.Cloud.enabled = saveEnabled; S.state().settings.cloud = cl; }
  });
  await t('同期', '新しい組織はアプリから作れない（招待制）', async () => { try { await CL.createOrg('x'); return false; } catch (e) { return true; } });

  // ---------- Integration (§25) ----------
  let A, B, res, kpi, init, cand, iss, hyp, exp;
  await t('統合', '複数の事業を作成・切り替えできる', () => { A = S.createBiz({ name: 'テスト事業A' }); B = S.createBiz({ name: 'テスト事業B' }); S.setCurrentBiz(A.id); return S.currentBiz().id === A.id && S.businesses().length === 2; });
  await t('統合', 'リサーチを登録・編集・検索できる', () => {
    res = S.create('r-customer', { title: '顧客インタビュー1', facts: '献立を考えるのが面倒' });
    S.update(res.id, { interpretation: '時間より思考負担' });
    const hit = S.list('r-customer').filter(r => JSON.stringify(r.data).includes('献立'));
    return hit.length === 1 && S.get(res.id).data.interpretation === '時間より思考負担' && S.get(res.id).history.length === 1;
  });
  await t('統合', 'リサーチ情報を分析画面で引用できる', () => { const d = S.doc('swot', { S: {}, W: {}, O: {}, T: {} }); d.O.items = [{ id: 'x1', text: '献立負担のニーズ', kind: 'fact', cites: [res.id] }]; S.saveDoc('swot', d); return M.UI.docsCiting(res.id).some(c => c.key === 'swot'); });
  await t('統合', '分析から戦略を作成できる（根拠をたどれる）', () => { cand = S.create('strategyCandidate', { title: '献立不要の訴求', origin: 'SWOT分析', sourceDoc: 'swot', status: '採用' }); return M.UI.lineage(cand).textContent.includes('顧客インタビュー1'); });
  await t('統合', '戦略から施策を作成できる', () => { init = S.create('initiative', { title: '献立不要LP', relStrategy: [cand.id], status: '実行中' }); return S.backlinks(cand.id).some(r => r.id === init.id) && M.UI.lineage(init).textContent.includes('顧客インタビュー1'); });
  await t('統合', '施策にKPIを紐付けられる', () => { kpi = S.create('kpi', { title: 'CVR', metricKey: 'cvr', target: 5, unit: '%' }); S.update(init.id, { kpis: [kpi.id] }); return S.get(init.id).data.kpis[0] === kpi.id; });
  await t('統合', '実績を登録しKPIを自動計算できる', () => { S.create('actual', { period: '2026-10', channel: '広告', clicks: 1000, leads: 40 }); S.create('actual', { period: '2026-10', channel: '紹介', leads: 10 }); const a = C.aggregate(S.list('actual')); return near(C.metric('cvr', a), 4) && near(C.achievement(C.metric('cvr', a), 5), 80); });
  await t('統合', '実績をグラフで確認できる', () => { const el = M.Charts.line(['2026-10'], [{ name: 'CVR', values: [4] }]); return !!el.querySelector('svg circle'); });
  await t('統合', '課題から仮説を作成できる', () => { iss = S.create('issue', { title: 'CVRが目標未達', status: '未対応' }); hyp = S.create('hypothesis', { title: 'LPに価格がない', issue: [iss.id], status: '未検証' }); return S.backlinks(iss.id).some(r => r.id === hyp.id); });
  await t('統合', '仮説検証結果をナレッジに保存できる', () => { exp = S.create('experiment', { title: 'LP価格表示AB', hypothesis: [hyp.id], decision: '継続', learning: '価格表示でCVR改善' }); const k = S.create('knowledge', { title: '価格表示の学び', category: '成功事例', relInitiatives: [exp.id] }); return S.backlinks(exp.id).some(r => r.id === k.id); });
  await t('統合', '削除時に参照が解除される', () => { const tmp = S.create('r-market', { title: '一時' }); S.update(init.id, { relResearch: [tmp.id] }); S.remove(tmp.id); return !(S.get(init.id).data.relResearch || []).includes(tmp.id); });
  await t('統合', '事業間でデータが混在しない', () => { S.setCurrentBiz(B.id); const ok = S.list('r-customer').length === 0 && !S.listAll().some(r => JSON.stringify(r.data).includes('顧客インタビュー1')) && !S.hasDoc('swot'); S.setCurrentBiz(A.id); return ok && S.list('r-customer').length === 1; });
  await t('統合', '再読み込み後もデータが保持される（IndexedDBから再ロード）', async () => { const n = S.state().records.length; await S.flush(); await S.load(); return S.state().records.length === n && S.get(res.id)?.data.facts === '献立を考えるのが面倒'; });
  await t('統合', 'バックアップ→全削除→復元で元に戻る', async () => { const n = S.state().records.length; const json = await S.exportJSON(true); await S.resetAll(); const mid = S.state().records.length; await S.importJSON(json); return mid === 0 && S.state().records.length === n && !json.includes('sk-ant'); });
  // ---------- Sync (PC ⇄ phone through Google Drive): merge rules ----------
  {
    const Y = M.Sync;
    const rec = (id, upd, data = {}, bizId = 'b1') => ({ id, type: 'idea', bizId, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: upd, data, history: [] });
    const biz = (id, upd, name) => ({ id, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: upd, data: { name } });
    const pc = { businesses: [biz('b1', '2026-02-01', 'PC名')], records: [rec('r1', '2026-03-01', { title: 'PCで新しく編集' }), rec('r2', '2026-01-05', { title: 'PCだけ' }), rec('r4', '2026-01-01', { title: '参照元', links: ['r3'] })], docs: { b1: { swot: { a: 1, _updatedAt: '2026-01-01' } } }, activity: [{ at: '2026-01-02', bizId: 'b1', text: 'x' }], tombstones: {} };
    const phone = { businesses: [biz('b1', '2026-02-02', 'スマホ名')], records: [rec('r1', '2026-02-01', { title: '古い' }), rec('r3', '2026-01-06', { title: 'スマホで削除予定' })], docs: { b1: { swot: { a: 2, _updatedAt: '2026-04-01' } } }, activity: [{ at: '2026-01-02', bizId: 'b1', text: 'x' }, { at: '2026-01-03', bizId: 'b1', text: 'y' }], tombstones: { r3: '2026-05-01' } };
    const m = Y.merge(pc, phone);
    await t('同期', '同じデータは新しく保存した方が残り、片方だけのデータは両方に残る', () => {
      assert(m.records.find(r => r.id === 'r1').data.title === 'PCで新しく編集', 'r1');
      assert(m.records.some(r => r.id === 'r2'), 'r2 lost');
      assert(m.businesses[0].data.name === 'スマホ名', 'biz newer');
      assert(m.docs.b1.swot.a === 2, 'doc newer');
      assert(m.activity.length === 2, 'activity dedupe ' + m.activity.length);
    });
    await t('同期', '削除はもう一方の端末にも反映され、参照も外れる', () => {
      assert(!m.records.some(r => r.id === 'r3'), 'r3 should be deleted');
      assert(m.records.find(r => r.id === 'r4').data.links.length === 0, 'reference not cleaned');
      const m2 = Y.merge(m, { businesses: [], records: [], docs: {}, activity: [], tombstones: { b1: '2026-06-01' } });
      assert(!m2.businesses.length && !m2.records.length && !m2.docs.b1, 'biz deletion should remove its records/docs');
    });
    await t('同期', 'どちらの端末で合わせても同じ結果になる（同期が往復し続けない）', () => Y.hash(Y.merge(pc, phone)) === Y.hash(Y.merge(phone, pc)) && Y.hash(Y.merge(m, m)) === Y.hash(m));
    await t('同期', '削除・事業削除の記録が残る', () => {
      const b = S.createBiz({ name: '同期テスト' }); const r = S.create('idea', { title: 'del' });
      S.remove(r.id); assert(S.state().tombstones[r.id], 'record tombstone');
      const r2 = S.create('idea', { title: 'del2' }); S.removeBiz(b.id);
      return !!(S.state().tombstones[b.id] && S.state().tombstones[r2.id]);
    });
    await t('同期', '接続していない状態では同期しない（設定が必要な場合は「準備中」と表示）', () => {
      assert(!Y.enabled(), 'should be off');
      const card = Y.settingsCard();
      return Y.configured() ? /接続して同期/.test(card.textContent) : /準備中/.test(card.textContent);
    });
  }

  // ---------- Google apps link (calendar / ToDo / Gmail): the parts that work without Google ----------
  {
    const X = M.GApps;
    await t('Google連動', 'カレンダー・タスク・Gmail がメニューの「⑥ 誰がいつやる」にある', () => {
      const g = M.NAV_MENU.find(x => x.group === 'DO');
      return !!g && g.q === 6 && ['calendar', 'tasks', 'mail'].every(r => g.items.some(([k]) => k === r)) && ['calendar', 'tasks', 'mail'].every(r => M.navGroupOf(r) === g);
    });
    const b = S.createBiz({ name: 'G連動テスト' });
    const ini = S.create('initiative', { title: '春キャンペーン', start: '2026-03-01', end: '2026-03-31', due: '2026-03-25' });
    const tk = S.create('task', { title: 'バナー作成', due: '2026-03-10', status: '完了', note: 'サイズ3種' });
    S.create('task', { title: '日付なし' });
    S.create('content', { title: '告知投稿', publishDate: 'not-a-date' });
    await t('Google連動', 'Googleカレンダーに書き込む予定：施策の期間・期限、タスク（予定日・空欄なら期限の日。日付なし・不正な日付は除外）', () => {
      const ev = X.desiredEvents().filter(e => e.recId === ini.id || e.recId === tk.id);
      const period = ev.find(e => e.key === ini.id + ':period'), due = ev.find(e => e.key === ini.id + ':due');
      assert(period && period.from === '2026-03-01' && period.to === '2026-03-31' && period.fields.join() === 'start,end', 'period ' + JSON.stringify(period));
      assert(due && due.from === '2026-03-25', 'due');
      const task = ev.find(e => e.key === tk.id + ':task');
      assert(task && task.from === '2026-03-10' && task.fields.join() === 'date' && /✓タスク：バナー作成/.test(task.title), 'task ' + JSON.stringify(task));
      assert(!X.desiredEvents().some(e => /日付なし/.test(e.title)), 'task without date');
      return !X.desiredEvents().some(e => /告知投稿/.test(e.title));
    });
    await t('Google連動', 'Google ToDo に送る内容（期限・完了・アプリのIDの目印）', () => {
      const body = X.taskBody(S.get(tk.id));
      return body.title === 'バナー作成' && body.due === '2026-03-10T00:00:00.000Z' && body.status === 'completed' && /サイズ3種/.test(body.notes) && body.notes.endsWith('mos:' + tk.id);
    });
    await t('Google連動', '毎日の予定メールの本文（期限切れ・今日・明日のタスク）', () => {
      const today = new Date(); const ds = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      S.create('task', { title: '今日やること', due: ds(today), status: '未着手' });
      S.create('task', { title: '遅れている作業', due: '2020-01-01', status: '進行中' });
      const txt = X.digestText(['10:00 打ち合わせ']);
      return /今日が期限のタスク（1件）[\s\S]*今日やること/.test(txt) && /期限切れのタスク[\s\S]*遅れている作業/.test(txt) && /10:00 打ち合わせ/.test(txt) && !/バナー作成/.test(txt);
    });
    await t('Google連動', '連動していないときは、Gmailページに「Googleと連動する」案内を出す（エラーにしない）', async () => {
      assert(!X.enabled(), 'should be off');
      location.hash = '#/mail'; await sleep(250);
      const txt = document.getElementById('main').innerText;
      return /Googleと連動する/.test(txt) && !/エラーが発生/.test(txt);
    });
    S.removeBiz(b.id);
  }

  // ---------- Google login (js/auth.js) ----------
  {
    const A = M.Auth, G = M.Google;
    await t('ログイン', 'アカウントごとにデータの保存場所が分かれる（最初の人は今までのデータ、大文字小文字は区別しない）', () =>
      A.dbNameFor('Owner@example.com', 'owner@example.com') === 'marketing-os' &&
      A.dbNameFor('friend@example.com', 'owner@example.com') !== 'marketing-os' &&
      A.dbNameFor('friend@example.com', 'owner@example.com') === A.dbNameFor('FRIEND@example.com', 'owner@example.com') &&
      A.dbNameFor('a@example.com', 'owner@example.com') !== A.dbNameFor('b@example.com', 'owner@example.com'));
    await t('ログイン', 'テスト画面ではログイン画面を出さない（テスト専用DBのため）', () => A.required() === false);
    await t('ログイン', '別のアカウントのGoogleトークンは使わない（連動が2つのアカウントで混ざらない）', () => {
      const keep = { u: localStorage.getItem('mos-user'), t: localStorage.getItem('mos-google-token') };
      try {
        localStorage.setItem('mos-user', JSON.stringify({ email: 'me@example.com' }));
        localStorage.setItem('mos-google-token', JSON.stringify({ token: 'x', exp: Date.now() + 3600e3, scopes: G.SCOPES.id, email: 'other@example.com' }));
        G.clear(); localStorage.setItem('mos-google-token', JSON.stringify({ token: 'x', exp: Date.now() + 3600e3, scopes: G.SCOPES.id, email: 'other@example.com' }));
        const refused = G.token(G.SCOPES.id) === null;
        localStorage.setItem('mos-google-token', JSON.stringify({ token: 'y', exp: Date.now() + 3600e3, scopes: G.SCOPES.id, email: 'ME@example.com' }));
        return refused && G.token(G.SCOPES.id) === 'y';
      } finally {
        G.clear();
        keep.u == null ? localStorage.removeItem('mos-user') : localStorage.setItem('mos-user', keep.u);
        if (keep.t != null) localStorage.setItem('mos-google-token', keep.t);
      }
    });
  }

  // ---------- Team sharing (js/cloud.js): the parts that work without the server ----------
  {
    const Cl = M.Cloud, Y = M.Sync;
    const st = {
      businesses: [{ id: 'b1', createdAt: '2026-01-01', updatedAt: '2026-02-01', data: { name: '事業' } }],
      records: [{ id: 'r1', type: 'task', bizId: 'b1', createdAt: '2026-01-01', updatedAt: '2026-03-01', updatedBy: 'a@example.com', data: { title: 'タスク' }, history: [] }],
      docs: { b1: { swot: { S: { items: [] }, _updatedAt: '2026-03-02' }, empty: { _versions: [] } } },
      activity: [], tombstones: { gone1: '2026-03-03' },
    };
    await t('チーム共有', '共有データへの変換と復元で内容が変わらない（未保存の空シートは送らない）', () => {
      const items = Cl.toItems(st);
      assert(!items.some(i => /empty/.test(i.id)), 'empty doc must not be sent');
      assert(items.find(i => i.id === 'gone1').kind === 'del', 'tombstone');
      return Y.hash(Y.merge(Cl.fromItems(items), {})) === Y.hash(Y.merge(Object.assign({}, st, { docs: { b1: { swot: st.docs.b1.swot } } }), {}));
    });
    await t('チーム共有', '送るのは前回の送信より後に変わった分だけ（他のメンバーから届いた分は送り返さない）', () => {
      const items = Cl.toItems(st);
      const p = Cl.pending(items, '2026-02-15', { r1: '2026-03-01' });
      return p.map(i => i.id).sort().join() === ['doc__b1__swot', 'gone1'].join();
    });
    await t('チーム共有', 'データベース用の値の変換（文字・数値・真偽・日時）', () => {
      const o = { s: '日本語', n: 3, f: 1.5, b: true, z: null, t: { ts: '2026-12-01T00:00:00Z' } };
      const back = Cl.dec(Cl.enc(o));
      return back.s === '日本語' && back.n === 3 && back.f === 1.5 && back.b === true && back.z === null && back.t === '2026-12-01T00:00:00Z';
    });
    await t('チーム共有', '添付ファイルを分割して保存し、元どおりにつなげられる', () => {
      const b64 = btoa('x'.repeat(5000));
      const parts = Cl.splitB64(b64, 1000);
      return parts.length === Math.ceil(b64.length / 1000) && parts.join('') === b64 && parts.slice(0, -1).every(p => p.length % 4 === 0);
    });
    await t('チーム共有', '組織に入っていないときは共有しない', () => !Cl.enabled());
    await t('チーム共有', '招待メール：宛先・アプリのURL・ログインするメールアドレス・はじめ方が入る', () => {
      const m = Cl.inviteText('new.member@example.com');
      return m.to === 'new.member@example.com' && /招待/.test(m.subject) && m.text.includes(Cl.appUrl()) && m.text.includes('new.member@example.com') && /Googleでログイン/.test(m.text);
    });
    await t('チーム共有', '招待制：テスト画面以外では、組織のメンバーでないと中に入れない（入口の確認がある）', () => typeof Cl.gate === 'function' && typeof M.Auth.showMessage === 'function');
  }

  // ---------- Team (js/views-org.js) ----------
  {
    const Tm = M.Team;
    await t('チーム', 'メニュー：ダッシュボード／戦略マップが上、その下に6つの質問（①〜⑥）の順、専門的な分析は奥。全ページがちょうど1回ずつ載っている', () => {
      const g = M.NAV_MENU.map(x => x.group);
      const order = ['WORKSPACE', 'MAP', 'GOAL', 'WHO', 'WHAT', 'HOW', 'MEASURE', 'DO'];
      const all = M.NAV_MENU.flatMap(x => x.items.map(([r]) => r));
      const legacyOk = M.NAV.filter(x => x.hidden).every(x => x.items.every(([r]) => M.ROUTE_LABEL[r]));
      return order.every((k, i) => g[i] === k) && M.NAV_MENU.filter(x => x.q).map(x => x.q).join() === '1,2,3,4,5,6' &&
        g.indexOf('MORE_RESEARCH') > g.indexOf('KNOWLEDGE') && g[g.length - 1] === 'SYSTEM' &&
        M.NAV[0].items.some(([r]) => r === 'team') && M.NAV_MENU.find(x => x.group === 'MAP').items[0][0] === 'flow' &&
        all.length === new Set(all).size && all.length === Object.keys(M.ROUTE_LABEL).length && legacyOk;
    });
    await t('チーム', '担当者は「メンバー」から選ぶ項目になっている（タスク・施策）', () =>
      M.ENTITIES.task.fields.find(f => f.key === 'owner').type === 'member' && M.ENTITIES.initiative.fields.find(f => f.key === 'owner').type === 'member');
    await t('チーム', '以前の手入力の担当者名もそのまま表示される', () => Tm.keyOf('山田') === '山田' && Tm.label('山田') === '山田' && Tm.label('') === '—');
    await t('チーム', '担当中の仕事の集計（完了は含めず、期限切れ・今日・今週を数える）', () => {
      const b = S.createBiz({ name: 'チーム集計' });
      const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
      S.create('task', { title: 'a', due: d(-2), status: '進行中' }); S.create('task', { title: 'b', due: d(0), status: '未着手' });
      S.create('task', { title: 'c', due: d(3), status: '未着手' }); S.create('task', { title: 'd', due: d(1), status: '完了' });
      S.create('initiative', { title: 'e', due: d(5), status: '実行中' }); S.create('initiative', { title: 'f', status: '中止' });
      const s = Tm.summarize(Tm.work('biz'));
      S.removeBiz(b.id);
      return s.tasks === 3 && s.inits === 1 && s.overdue === 1 && s.today === 1 && s.week === 2;
    });
    await t('チーム', 'チームページ・体系図が表示できる', async () => {
      location.hash = '#/team'; await sleep(200); const a = document.getElementById('main').innerText;
      location.hash = '#/flow'; await sleep(200); const b = document.getElementById('main').innerText;
      return /チームの仕事/.test(a) && /未割り当て/.test(a) && /マーケティングマップ/.test(b) && document.querySelectorAll('.map-col').length === 8 && !/エラーが発生/.test(a + b);
    });
  }

  await t('チーム', 'メニュー名が戦略マップの6つの質問と同じ（① 目標〜⑥ 誰がいつやる）＋ビジネス用語（検証・改善／ナレッジ／リサーチ／分析・戦略）', () => ['GOAL:① 目標', 'WHO:② 誰に（お客様）', 'WHAT:③ 何を（商品・強み）', 'HOW:④ どうやって（施策）', 'MEASURE:⑤ 何で測る（数字）', 'DO:⑥ 誰がいつやる（実行）', 'IMPROVEMENT:検証・改善', 'KNOWLEDGE:ナレッジ', 'MORE_RESEARCH:リサーチ', 'MORE_ANALYSIS:分析・戦略', 'WORKSPACE:ダッシュボード', 'MAP:戦略マップ', 'SYSTEM:設定'].every(s => { const [g, jp] = s.split(':'); return M.navTitle(M.NAV_MENU.find(x => x.group === g)) === jp; }) && M.navTitle(M.NAV_MENU.find(x => x.group === 'WHO'), true) === '② 誰に');

  // ---------- Money & customers (js/views-finance.js) ----------
  {
    const F = M.Fin;
    await t('お金と顧客', 'メニューの「① 目標」に損益計画と実績／資金繰り／損益分岐点、「② 誰に」に顧客・商談がある', () =>
      ['pl', 'cashflow', 'breakeven'].every(r => M.navGroupOf(r)?.group === 'GOAL') && M.navGroupOf('customers')?.group === 'WHO');
    await t('お金と顧客', '損益：営業利益＝売上−原価−広告費−経費、実績未入力なら実績データから自動（入力があれば優先）', () => {
      const r = F.plRow({ salesPlan: 1000000, cogsPlan: 400000, adPlan: 100000, sgaPlan: 200000, salesAct: 900000 }, { sales: 800000, cogs: 350000, ad: 50000, sga: 200000 });
      return r.plan.op === 300000 && r.plan.gross === 600000 && r.act.sales === 900000 && !r.autoFlags.sales && r.autoFlags.cogs && r.act.op === 900000 - 350000 - 50000 - 200000;
    });
    await t('お金と顧客', '損益：売上が空欄の月は利益を計算しない（0扱いにしない）', () => { const r = F.plRow({ cogsPlan: 100 }, {}); return r.plan.op === null && r.act.op === null; });
    await t('お金と顧客', '損益：実績データ（データ分析）を月ごとに合計（広告費＋その他獲得費用、未入力は無視）', () => {
      const a = F.actualsByMonth([{ data: { period: '2026-10', revenue: 100, cogs: 40, adCost: 10, otherCost: 5 } }, { data: { period: '2026-10', revenue: 50 } }, { data: { period: 'bad' } }]);
      return a['2026-10'].sales === 150 && a['2026-10'].cogs === 40 && a['2026-10'].ad === 15 && a['2026-10'].sga === null && Object.keys(a).length === 1;
    });
    await t('お金と顧客', '資金繰り：毎月のくり返し・終わりの月・開始残高から月末残高を計算', () => {
      const fc = F.cashForecast([
        { data: { kind: '出金', amount: 100000, date: '2026-01-25', repeat: '毎月', until: '2026-03' } },
        { data: { kind: '入金', amount: 50000, date: '2026-02-10', repeat: 'なし' } },
        { data: { kind: '出金', amount: 999, date: '2025-12-01', repeat: 'なし' } }], { opening: 300000, start: '2026-01', months: 4 });
      return fc.map(x => x.close).join() === [200000, 150000, 50000, 50000].join() && fc[1].in === 50000 && fc[3].out === 0;
    });
    await t('お金と顧客', '損益分岐点：固定費÷1件の儲け、目標利益に必要な数、価格が変動費以下なら計算しない', () => {
      const r = F.breakeven({ fixed: 300000, price: 5000, varCost: 2000, units: 120, targetProfit: 300000 });
      return r.beUnits === 100 && r.beSales === 500000 && r.targetUnits === 200 && Math.round(r.safety) === 17 && r.curProfit === 60000 && F.breakeven({ fixed: 1, price: 100, varCost: 100 }) === null;
    });
    await t('お金と顧客', '顧客：商談中の件数・見込み金額・成約率・LTVの目安', () => {
      const c = (stage, value, extra = {}) => ({ data: Object.assign({ stage, value }, extra) });
      const s = F.dealStats([c('商談中', 100000, { probability: 20 }), c('問い合わせ', 50000), c('成約', 80000, { totalSales: 200000, purchases: 3 }), c('失注', 30000), c('リピート', null, { totalSales: 100000, purchases: 1 })]);
      return s.open === 2 && s.pipeline === 150000 && s.weighted === 20000 + 25000 && Math.round(s.winRate) === 67 && s.ltv === 150000 && s.repeatRate === 50;
    });
    await t('お金と顧客', '4つのページが表示できる', async () => {
      const b = S.createBiz({ name: 'お金テスト', fixedCost: 100000, price: 3000, varCost: 1000 });
      let ok = true;
      for (const p of ['customers', 'pl', 'cashflow', 'breakeven']) { location.hash = '#/' + p; await sleep(200); const tx = document.getElementById('main').innerText; if (/エラーが発生/.test(tx) || !tx.includes(M.ROUTE_LABEL[p])) ok = false; }
      const be = /損益分岐点の売上[\s\S]*¥150,000/.test(document.getElementById('main').innerText);
      S.removeBiz(b.id); return ok && be;
    });
  }

  // ---------- Competitor benchmark (js/views-bench.js) ----------
  {
    const Bn = M.Bench;
    const tg = (id, kind) => ({ id, type: 'bench', data: { name: id, kind } });
    const sn = (t, date, d) => ({ data: Object.assign({ target: [t], date }, d) });
    const targets = [tg('own', '自社'), tg('a', '競合'), tg('b', '競合')];
    const snaps = [
      sn('own', '2026-10-01', { gRating: 4.0, gReviews: 50, igFollowers: 1000, igAvgLikes: 30, igAvgComments: 2 }),
      sn('own', '2026-11-01', { gRating: 4.1, gReviews: 60, igFollowers: 1100, igAvgLikes: 33, igAvgComments: 0 }),
      sn('a', '2026-11-01', { gRating: 4.5, gReviews: 200, igFollowers: 900 }),
      sn('b', '2026-11-03', { gRating: 4.3, gReviews: 100, igFollowers: 1300 }),
    ];
    await t('競合ベンチマーク', '最新と前回の記録、エンゲージメント率（(いいね＋コメント)÷フォロワー）', () => {
      const lt = Bn.latest(snaps);
      return lt.own.last.gReviews === 60 && lt.own.prev.gReviews === 50 && lt.own.count === 2 && Math.abs(lt.own.last.igEng - 3) < 1e-9 && lt.a.prev === null && lt.a.last.igEng === null;
    });
    await t('競合ベンチマーク', '一部の項目だけ記録した日があっても、ほかの項目は前の記録を使う', () => {
      const lt = Bn.latest([...snaps, sn('own', '2026-12-01', { gReviews: 70 })]);
      return lt.own.last.gReviews === 70 && lt.own.prev.gReviews === 60 && lt.own.last.igFollowers === 1100 && lt.own.last.gRating === 4.1 && lt.own.count === 3;
    });
    await t('競合ベンチマーク', '自社と競合平均の差・順位（空欄は比較に入れない）', () => {
      const c = Object.fromEntries(Bn.compare(targets, snaps).map(m => [m.key, m]));
      return c.gReviews.avg === 150 && Math.round(c.gReviews.gapPct) === -60 && c.gReviews.rank === 3 && c.gReviews.best.name === 'a' &&
        c.igFollowers.avg === 1100 && c.igFollowers.rank === 2 && c.igPosts.own === null && c.igPosts.avg === null;
    });
    await t('競合ベンチマーク', '改善のポイント：評価は0.2以上、その他は平均より10%以上低いものだけ（差が大きい順）', () => {
      const g = Bn.gaps(Bn.compare(targets, snaps)).map(m => m.key);
      return g[0] === 'gReviews' && g.includes('gRating') && !g.includes('igFollowers');
    });
    await t('競合ベンチマーク', 'インスタ自動取得：直近の投稿からいいね・コメントの平均を出す（非公開の数は除く）', () => {
      const s = M.Instagram.summarize({ followers_count: 1200, media_count: 80, media: { data: [{ like_count: 10, comments_count: 1 }, { like_count: 20, comments_count: 3 }, { comments_count: 2 }] } });
      const empty = M.Instagram.summarize({});
      return s.igFollowers === 1200 && s.igPosts === 80 && s.igAvgLikes === 15 && s.igAvgComments === 2 && empty.igAvgLikes === null && empty.igFollowers === null;
    });
    await t('競合ベンチマーク', '月1回の記録のお知らせ（対象があり、前回から30日以上たったとき）', () => {
      const b = S.createBiz({ name: 'お知らせテスト' });
      const none = Bn.reminder('2026-12-01');
      const tg = S.create('bench', { name: '自社', kind: '自社' });
      const noRec = Bn.reminder('2026-12-01');
      S.create('benchsnap', { target: [tg.id], date: '2026-11-20', gReviews: 1 });
      const recent = Bn.reminder('2026-12-01');
      const old = Bn.reminder('2027-01-05');
      S.removeBiz(b.id);
      return none === null && noRec && noRec.last === '' && recent === null && old && old.last === '2026-11-20';
    });
    await t('競合ベンチマーク', 'メニュー（③ 何を）にあり、ページが表示できる', async () => {
      assert(M.navGroupOf('benchmark')?.group === 'WHAT', 'menu');
      const b = S.createBiz({ name: 'ベンチテスト' });
      location.hash = '#/benchmark'; await sleep(200); const a = document.getElementById('main').innerText;
      const own = S.create('bench', { name: '自社店', kind: '自社', igUsername: 'own_shop' }); const cp = S.create('bench', { name: '競合店', kind: '競合' });
      S.create('benchsnap', { target: [own.id], date: '2026-11-01', gReviews: 10, gRating: 3.8 }); S.create('benchsnap', { target: [cp.id], date: '2026-11-01', gReviews: 40, gRating: 4.4 });
      M.render(); await sleep(200); const b2 = document.getElementById('main').innerText;
      S.removeBiz(b.id);
      return /はじめ方/.test(a) && /自社と競合の比較/.test(b2) && /改善のポイント/.test(b2) && /口コミ件数が競合より低い/.test(b2) && !/エラーが発生/.test(a + b2);
    });
  }

  // ---------- Strategy map & goal tree (js/views-strategy-map.js) ----------
  {
    const Tr = M.Tree, SMp = M.StrategyMap;
    const nd = (id, parentId, unit, target, op = null, kind = 'kpi') => ({ id, parentId, unit, target, op, kind });
    await t('戦略マップ', '目標ツリー：掛け算で、空欄の子を逆算（売上÷客単価＝客数）', () => {
      const r = Tr.solve([nd('s', null, '円', 1000000, 'mul', 'goal'), nd('c', 's', '人', null), nd('p', 's', '円', 5000)]);
      return near(r.values.c, 200) && r.computed.has('c') && !r.computed.has('s') && !Object.keys(r.mismatches).length;
    });
    await t('戦略マップ', '目標ツリー：足し算で、空欄の子を逆算（客数−新規＝リピート）', () => {
      const r = Tr.solve([nd('c', null, '人', 200, 'sum'), nd('n', 'c', '人', 120), nd('r', 'c', '人', '')]);
      return near(r.values.r, 80) && r.computed.has('r');
    });
    await t('戦略マップ', '目標ツリー：何段でもつながって計算され、空欄が2つ以上なら計算しない（0にしない）', () => {
      const r = Tr.solve([nd('s', null, '円', 1000000, 'mul', 'goal'), nd('c', 's', '人', null, 'sum'), nd('p', 's', '円', null), nd('n', 'c', '人', 150), nd('r', 'c', '人', 50)]);
      const r2 = Tr.solve([nd('s', null, '円', 1000000, 'mul', 'goal'), nd('c', 's', '人', null), nd('p', 's', '円', null)]);
      return near(r.values.c, 200) && near(r.values.p, 5000) && r.computed.has('p') && r2.values.c === null && r2.values.p === null && r2.computed.size === 0;
    });
    await t('戦略マップ', '目標ツリー：全部入力済みで合わないときは警告し、入力した数字は変えない', () => {
      const r = Tr.solve([nd('s', null, '円', 1000000, 'mul', 'goal'), nd('c', 's', '人', 100), nd('p', 's', '円', 5000)]);
      return r.values.s === 1000000 && near(r.mismatches.s, 500000) && r.computed.size === 0;
    });
    await t('戦略マップ', '目標ツリー：％の単位は割合として掛け算（成約率20％ → 商談数を逆算）、0で割らない', () => {
      const r = Tr.solve([nd('s', null, '円', 1000000, 'mul', 'goal'), nd('d', 's', '件', null), nd('k', 's', '%', 20), nd('u', 's', '円', 50000)]);
      const r2 = Tr.solve([nd('s', null, '円', null, 'mul', 'goal'), nd('d', 's', '件', 100), nd('k', 's', '%', 20), nd('u', 's', '円', 50000)]);
      const r3 = Tr.solve([nd('s', null, '円', 1000, 'mul', 'goal'), nd('d', 's', '件', null), nd('k', 's', '%', 0)]);
      return near(r.values.d, 100) && near(r2.values.s, 1000000) && r3.values.d === null;
    });
    await t('戦略マップ', '目標ツリー：ひな形（店舗・EC＝客数×客単価、客数＝新規＋リピート）から客数を自動計算', () => {
      const ns = Tr.makeTemplate('shop', { target: 2400000, price: 6000 });
      const root = ns.find(n => !n.parentId), cust = ns.find(n => n.label === '客数');
      const r = Tr.solve(ns);
      const b = Tr.makeTemplate('btob', { target: 1000000, price: 50000, rate: 20 });
      return ns.length === 5 && root.op === 'mul' && root.kind === 'goal' && cust.op === 'sum' && near(r.values[cust.id], 400) && r.computed.has(cust.id)
        && near(Tr.solve(b).values[b.find(n => n.label === '商談数').id], 100) && Tr.makeTemplate('member', {}).length === 5;
    });
    await t('戦略マップ', '戦略マップのページ：6つのカード・進み具合・次にやること・目標ツリー・施策のつながり', async () => {
      const b = S.createBiz({ name: '戦略マップテスト', salesTarget: 1200000, price: 4000, cost: 1500 });
      location.hash = '#/flow'; await sleep(200);
      const m = document.getElementById('main');
      const a = m.innerText;
      assert(m.querySelectorAll('.sm-card').length === 6, 'cards ' + m.querySelectorAll('.sm-card').length);
      assert(/6つのうち/.test(a) && /次にやること/.test(a) && /目標ツリーを作る/.test(a) && /戦略マップ/.test(a), 'texts');
      assert(/価格 ¥4,000/.test(a) && /途中/.test(a), 'price from the business is shown in card 3');
      const tr = Tr.create('shop', { target: 1200000, price: 4000 });
      const leaf = tr.nodes.find(n => n.label === '新規のお客様');
      const init = Tr.addAction(Tr.get(), leaf.id, { title: 'チラシを配る', owner: '山田', due: '2026-12-20' });
      M.render(); await sleep(200);
      const a2 = m.innerText;
      assert(S.get(init.id)?.data.title === 'チラシを配る' && Tr.get().nodes.some(n => n.kind === 'action' && n.initiativeId === init.id), 'initiative + node');
      assert(m.querySelectorAll('.gt-chart .gt-node').length === 5 && /自動計算/.test(a2) && /300人/.test(a2) && /チラシを配る/.test(a2), 'tree ' + m.querySelectorAll('.gt-chart .gt-node').length);
      const p = SMp.progress();
      assert(p.steps[0].status === 'done' && p.steps[3].status === 'done' && p.steps[5].status === 'done' && p.steps[4].status === 'partial', 'statuses ' + p.steps.map(s => s.status).join());
      S.remove(init.id); M.render(); await sleep(200);
      const a3 = m.innerText;
      location.hash = '#/home'; await sleep(200);
      const home = m.innerText;
      S.removeBiz(b.id);
      return /（削除された施策）/.test(a3) && /6つのうち/.test(home) && /今月の売上目標/.test(home) && !/エラーが発生|undefined|NaN|\bnull\b/.test(a + a2 + a3 + home);
    });
  }

  // ---------- Goal tree stage 2: monthly targets, order, KPI link, write-back ----------
  {
    const Tr = M.Tree, SMp = M.StrategyMap;
    await t('戦略マップ', '目標ツリー：月ごとの目標（その月だけの目標が優先、無い月は基本の目標。月ごとに計算）', () => {
      const ns = [{ id: 's', parentId: null, kind: 'goal', unit: '円', target: 1000000, targets: { '2026-12': 1500000 }, op: 'mul' }, { id: 'c', parentId: 's', kind: 'kpi', unit: '人', target: null }, { id: 'p', parentId: 's', kind: 'kpi', unit: '円', target: 5000 }];
      const dec = Tr.solve(ns, n => Tr.targetOf(n, '2026-12')), nov = Tr.solve(ns, n => Tr.targetOf(n, '2026-11'));
      const x = { target: 100 };
      Tr.setTarget(x, '2026-12', 150, 'month'); const a = Tr.targetOf(x, '2026-12') === 150 && Tr.targetOf(x, '2026-11') === 100;
      Tr.setTarget(x, '2026-12', 120, 'base'); const b = x.target === 120 && Tr.targetOf(x, '2026-12') === 120 && !x.targets;
      Tr.setTarget(x, '2027-01', null, 'month'); const c = Tr.targetOf(x, '2027-01') === null && Tr.targetOf(x, '2027-02') === 120;
      return near(dec.values.c, 300) && near(nov.values.c, 200) && a && b && c && Tr.targetOf({ target: 7 }, '2026-12') === 7
        && Tr.normMonth('2026/1') === '2026-01' && Tr.normMonth('2026年11月') === '2026-11' && Tr.normMonth('2026Q4') === null && /^\d{4}-\d{2}$/.test(Tr.thisMonth());
    });
    await t('戦略マップ', '目標ツリー：並び順（order が無い数字は今の順のまま、左へ・右へで入れ替え）', () => {
      const all = [{ id: 'r' }, { id: 'a', parentId: 'r' }, { id: 'b', parentId: 'r' }, { id: 'c', parentId: 'r' }];
      const kids = all.slice(1);
      const s1 = Tr.sortSiblings(kids, all).map(n => n.id).join('');
      const s2 = Tr.sortSiblings([Object.assign({}, kids[0], { order: 2 }), Object.assign({}, kids[1], { order: 0 }), Object.assign({}, kids[2], { order: 1 })]).map(n => n.id).join('');
      return s1 === 'abc' && s2 === 'bca';
    });
    await t('戦略マップ', '目標ツリー：子のない一番上の目標は「自動計算」にも「合わない」にもならない', () => {
      const r = Tr.solve([{ id: 's', parentId: null, kind: 'goal', unit: '円', target: 800000, op: 'mul' }, { id: 'x', parentId: 's', kind: 'action' }]);
      const r2 = Tr.solve([{ id: 's', parentId: null, kind: 'goal', unit: '円', target: null, op: 'mul' }]);
      return r.values.s === 800000 && !r.computed.size && !Object.keys(r.mismatches).length && r2.values.s === null && !r2.computed.size;
    });
    await t('戦略マップ', '目標ツリー：KPIとつなぐと目標がKPIに入り、その月のKPIの実績を読む。並べ替え・つながりを外しても両方残る', async () => {
      const b = S.createBiz({ name: '目標ツリー段階2テスト' });
      const month = Tr.thisMonth();
      const tr = Tr.create('shop', { target: 1000000, price: 5000 });
      const cust = tr.nodes.find(n => n.label === '客数'), price = tr.nodes.find(n => n.label === '客単価'), root = Tr.root(tr);
      // existing KPI with an actual for this month
      const k = S.create('kpi', { title: '客数（KPI）', level: 'KPI', actual: 180, period: month.replace('-', '/') });
      const k1 = Tr.linkKpi(Tr.get(), cust.id, k.id);
      const tgt1 = U.num(S.get(k.id).data.target); // 1,000,000 ÷ 5,000 = 200 (calculated) → written into the KPI
      const c = Tr.compute(Tr.get(), month);
      const actOk = c.av.values[cust.id] === 180 && c.kpiAuto.has(cust.id) && Tr.compute(Tr.get(), M.Fin.addMonths(month, -1)).av.values[cust.id] == null;
      // the target is edited in the tree → the KPI follows
      const tt = Tr.get(); Tr.setTarget(Tr.node(tt, price.id), month, 4000, 'base'); Tr.save(tt);
      const tgt2 = U.num(S.get(k.id).data.target);
      // create a KPI from a number
      const k2 = Tr.linkKpi(Tr.get(), price.id, null);
      const k2ok = k2 && k2.data.title === '客単価' && k2.data.unit === '円' && U.num(S.get(k2.id).data.target) === 4000 && Tr.linkedNodes(k2.id).length === 1;
      // order
      const before = Tr.numKids(Tr.get(), root.id).map(n => n.label).join();
      const moved = Tr.move(Tr.get(), price.id, -1) && !Tr.move(Tr.get(), price.id, -1);
      const after = Tr.numKids(Tr.get(), root.id).map(n => n.label).join();
      // the KPI page shows the chip
      location.hash = '#/kpi'; await sleep(200);
      const kp = document.getElementById('main').innerText;
      // unlink: both stay
      Tr.unlinkKpi(Tr.get(), cust.id);
      const kept = !!S.get(k.id) && !!Tr.node(Tr.get(), cust.id) && !Tr.node(Tr.get(), cust.id).kpiId && Tr.compute(Tr.get(), month).av.values[cust.id] == null;
      location.hash = '#/flow'; await sleep(200);
      const fl = document.getElementById('main').innerText;
      S.removeBiz(b.id);
      assert(k1 && k1.id === k.id && tgt1 === 200, 'target written ' + tgt1);
      assert(actOk, 'actual from KPI');
      assert(tgt2 === 250, 'target follows ' + tgt2);
      assert(k2ok, 'KPI created from the node');
      assert(before === '客数,客単価' && moved && after === '客単価,客数', 'order ' + before + ' → ' + after);
      assert(/目標ツリーの「客数」/.test(kp) && /目標ツリーの「客単価」/.test(kp), 'chip on KPI page');
      return kept && /◀/.test(fl) && !/エラーが発生|undefined|NaN/.test(kp + fl);
    });
    await t('戦略マップ', '②③の答えをペルソナ・商品へ保存：入力済みの項目は書き換えず、空欄だけ入れる', () => {
      const b = S.createBiz({ name: '書き戻しテスト' });
      const p = S.create('persona', { title: '共働きの佐藤さん', pains: '献立を考えるのがしんどい' });
      const r = SMp.writeBack('persona', p.id, { basic: '30代・共働き', pains: '時間がない', info: 'インスタ' });
      const d = S.get(p.id).data;
      const r2 = SMp.writeBack('persona', null, { title: '新しいお客様', pains: '忙しい', info: '' });
      const pr = S.create('product', { title: '夕食キット', concept: '' });
      const r3 = SMp.writeBack('product', pr.id, { concept: '15分で作れる' });
      const r4 = SMp.writeBack('product', null, { title: '', concept: 'x' });
      const concept = S.get(pr.id).data.concept;
      S.removeBiz(b.id);
      return d.pains === '献立を考えるのがしんどい' && d.basic === '30代・共働き' && d.info === 'インスタ'
        && r.written.join() === 'basic,info' && r.skipped.join() === 'pains' && /悩み/.test(r.message) && /変えていない/.test(r.message)
        && r2.created && r2.rec.data.title === '新しいお客様' && r2.rec.data.info === undefined
        && concept === '15分で作れる' && r3.written.join() === 'concept' && r4 === null;
    });
  }

  await t('統合', 'AI機能が完全に削除されている',() => !M.AI && !M.ROUTE_LABEL.ai && !document.getElementById('aipanel'));
  await t('統合', '全ページが描画エラーなく表示される', async () => {
    const bad = [];
    for (const r of Object.keys(M.ROUTE_LABEL)) { location.hash = '#/' + r; await sleep(60); const tx = document.getElementById('main').innerText; if (tx.includes('表示中にエラー') || /\bundefined\b|NaN/.test(tx)) bad.push(r); }
    location.hash = '#/home';
    return bad.length ? (() => { throw new Error('エラーのページ: ' + bad.join(', ')); })() : true;
  });
  await t('統合', '次のアクション提案に理由とリンクがある', () => { const s = M.suggestions(); return s.length > 0 && s.every(x => x.why && x.link); });

  await S.resetAll();

  // ---------- Report ----------
  const rep = document.getElementById('test-report');
  const pass = results.filter(r => r.ok).length;
  rep.innerHTML = '';
  const h = M.h;
  rep.append(h('h1', 'Marketing OS 自動テスト'), h('p', h('b', { class: pass === results.length ? 'pass' : 'fail' }, pass + ' / ' + results.length + ' 件 成功'), '　（実行 ' + U.dt(U.now()) + '・テスト専用DB・終了後にテストデータを削除済み）'),
    h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '分類'), h('th', 'テスト'), h('th', '結果'), h('th', '詳細'))),
      h('tbody', results.map(r => h('tr', h('td', r.group), h('td', r.name), h('td', { class: r.ok ? 'pass' : 'fail' }, r.ok ? '✓ 成功' : '✗ 失敗'), h('td.small', r.detail)))))),
    h('p.small.muted', 'スマートフォン表示は手動で確認してください（ブラウザの開発者ツールで幅375pxなど）。'));
  window.__TEST_RESULTS__ = { pass, total: results.length, results };
})(window.MOS);
