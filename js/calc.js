/* Marketing OS — calculation engine. Rule: missing values are NEVER treated as zero. */
'use strict';
(function (M) {
  const U = M.U;
  const C = M.Calc = {};
  const n = U.num;

  // safe ops: return null when any operand missing or division by zero
  C.div = (a, b) => { a = n(a); b = n(b); if (a == null || b == null || b === 0) return null; return a / b; };
  C.mul = (...xs) => { let r = 1; for (const x of xs) { const v = n(x); if (v == null) return null; r *= v; } return r; };
  C.sub = (a, b) => { a = n(a); b = n(b); return (a == null || b == null) ? null : a - b; };
  C.add = (...xs) => { let r = 0; for (const x of xs) { const v = n(x); if (v == null) return null; r += v; } return r; };
  // sum where missing treated as missing only if all missing
  C.sumKnown = (...xs) => { const vals = xs.map(n).filter(v => v != null); return vals.length ? vals.reduce((a, b) => a + b, 0) : null; };
  C.pct = (a, b) => { const r = C.div(a, b); return r == null ? null : r * 100; };
  // Paired sums: for ratio metrics on an aggregated row, sum numerator/denominator only over
  // source rows where BOTH are known (e.g. referral rows with leads but no clicks are excluded from CVR).
  C.pair = (r, a, b) => {
    if (!r || !r._rows) return [n(r?.[a]), n(r?.[b])];
    const rows = r._rows.filter(x => n(x[a]) != null && n(x[b]) != null);
    if (!rows.length) return [null, null];
    return [rows.reduce((s, x) => s + n(x[a]), 0), rows.reduce((s, x) => s + n(x[b]), 0)];
  };
  C.pdiv = (r, a, b) => { const [x, y] = C.pair(r, a, b); return C.div(x, y); };
  C.ppct = (r, a, b) => { const [x, y] = C.pair(r, a, b); return C.pct(x, y); };

  // conversion definition (成果) — per business
  C.convKey = () => (M.Store.currentBiz()?.data.convKey) || 'leads';
  C.CONV_OPTIONS = { leads: '問い合わせ', deals: '成約', orders: '販売件数', newCustomers: '新規顧客' };

  // Metric definitions computed from an aggregated actuals row
  const D = M.METRIC_DEFS = {
    revenue: { label: '売上', unit: '円', formula: '販売件数 × 平均販売単価（実績は売上を直接入力）', f: r => n(r.revenue) },
    grossProfit: { label: '粗利益', unit: '円', formula: '売上 − 売上原価', f: r => C.sub(r.revenue, r.cogs) },
    grossMargin: { label: '粗利率', unit: '%', formula: '粗利益 ÷ 売上 × 100', f: r => C.pct(C.sub(r.revenue, r.cogs), r.revenue) },
    opProfit: { label: '営業利益', unit: '円', formula: '粗利益 − 固定費 − 広告費 − その他獲得費用（未入力の費用があれば算出しない）', f: r => { const g = C.sub(r.revenue, r.cogs); return g == null ? null : C.sub(C.sub(C.sub(g, r.fixedCost), r.adCost), n(r.otherCost) ?? 0); } },
    adCost: { label: '広告費', unit: '円', formula: '入力値', f: r => n(r.adCost), lower: true },
    impressions: { label: 'インプレッション', unit: '回', formula: '入力値', f: r => n(r.impressions) },
    reach: { label: 'リーチ', unit: '人', formula: '入力値', f: r => n(r.reach) },
    clicks: { label: 'クリック数', unit: '回', formula: '入力値', f: r => n(r.clicks) },
    orders: { label: '販売件数', unit: '件', formula: '入力値', f: r => n(r.orders) },
    newCustomers: { label: '新規顧客数', unit: '人', formula: '入力値', f: r => n(r.newCustomers) },
    cpm: { label: 'CPM', unit: '円', formula: '広告費 ÷ 表示回数 × 1000', f: r => { const v = C.pdiv(r, 'adCost', 'impressions'); return v == null ? null : v * 1000; }, lower: true },
    ctr: { label: 'CTR', unit: '%', formula: 'クリック数 ÷ 表示回数 × 100', f: r => C.ppct(r, 'clicks', 'impressions') },
    cpc: { label: 'CPC', unit: '円', formula: '広告費 ÷ クリック数', f: r => C.pdiv(r, 'adCost', 'clicks'), lower: true },
    cvr: { label: 'CVR', unit: '%', formula: '成果数 ÷ クリック数 × 100（成果の定義はKPI管理で変更。クリックのある行のみで計算）', f: r => C.ppct(r, C.convKey(), 'clicks') },
    cpa: { label: 'CPA', unit: '円', formula: '広告費 ÷ 成果数（広告費のある行のみで計算）', f: r => C.pdiv(r, 'adCost', C.convKey()), lower: true },
    cac: { label: 'CAC', unit: '円', formula: '（広告費 + その他獲得費用）÷ 新規顧客数（全チャネル）', f: r => C.div(C.sumKnown(r.adCost, r.otherCost), r.newCustomers), lower: true },
    roas: { label: 'ROAS', unit: '%', formula: '広告経由売上 ÷ 広告費 × 100', f: r => C.ppct(r, 'adRevenue', 'adCost') },
    roi: { label: 'ROI（マーケティング・粗利ベース）', unit: '%', formula: '（粗利益 − 獲得費用）÷ 獲得費用 × 100　※獲得費用＝広告費＋その他獲得費用', f: r => { const cost = C.sumKnown(r.adCost, r.otherCost); const g = C.sub(r.revenue, r.cogs); return C.pct(C.sub(g, cost), cost); } },
    ltv: { label: 'LTV（粗利ベース）', unit: '円', formula: '平均購入単価 × 粗利率 × 平均購入回数（KPI設定で入力）', f: r => { const aov = C.div(r.revenue, r.orders); const gm = C.div(C.sub(r.revenue, r.cogs), r.revenue); const pc = n(M.Store.doc('kpiSettings').purchaseCount); return C.mul(aov, gm, pc); } },
    leads: { label: '問い合わせ数', unit: '件', formula: '入力値', f: r => n(r.leads) },
    meetings: { label: '商談数', unit: '件', formula: '入力値', f: r => n(r.meetings) },
    deals: { label: '成約数', unit: '件', formula: '入力値', f: r => n(r.deals) },
    closeRate: { label: '成約率', unit: '%', formula: '成約数 ÷ 商談数 × 100', f: r => C.ppct(r, 'deals', 'meetings') },
    aov: { label: '平均購入単価', unit: '円', formula: '売上 ÷ 販売件数', f: r => C.pdiv(r, 'revenue', 'orders') },
    repeatRate: { label: 'リピート率', unit: '%', formula: 'リピート顧客数 ÷ 期首顧客数 × 100', f: r => C.pct(r.repeatCustomers, r.activeCustomers) },
    churnRate: { label: '解約率', unit: '%', formula: '解約数 ÷ 期首顧客数 × 100', f: r => C.pct(r.churned, r.activeCustomers), lower: true },
  };
  const NUM_KEYS = () => M.ACTUAL_FIELDS.slice(4).map(x => x[0]);

  // aggregate actual rows (sum; field stays null if no row has a value)
  C.aggregate = (rows) => {
    const out = {};
    NUM_KEYS().forEach(k => { out[k] = C.sumKnown(...rows.map(r => r.data ? r.data[k] : r[k])); });
    Object.defineProperty(out, '_rows', { value: rows.map(r => r.data || r), enumerable: false });
    return out;
  };
  C.metric = (key, row) => { const d = D[key]; if (!d) return null; try { const v = d.f(row); return (v == null || !isFinite(v)) ? null : v; } catch (e) { return null; } };
  C.fmtMetric = (key, v) => {
    const u = D[key]?.unit;
    if (v == null) return '未計測';
    if (u === '円') return U.yen(v);
    if (u === '%') return U.pct(v);
    return U.fmt(v) + (u ? ' ' + u : '');
  };

  // achievement rate
  C.achievement = (actual, target, lowerBetter = false) => {
    actual = n(actual); target = n(target);
    if (actual == null || target == null) return null;
    if (lowerBetter) { if (actual === 0) return null; return target / actual * 100; }
    if (target === 0) return null;
    return actual / target * 100;
  };

  // anomaly flags for an input value
  C.sanity = (key, v) => {
    v = n(v); if (v == null) return null;
    if (v < 0) return '負の値です';
    if (['ctr', 'cvr', 'closeRate', 'leadRate', 'meetingRate', 'grossMarginPct', 'adShare'].includes(key) && v > 100) return '100%を超えています';
    return null;
  };

  // Business gross margin = price − cost − varCost − laborCost (人件費・1件あたり).
  // A blank varCost / laborCost is left out (not 0) and flagged. laborMissing only when 人件費 was ever used
  // (laborCost key present or laborLines exist), so old data without 人件費 computes and reads exactly as before.
  C.laborUsed = (d) => d.laborCost !== undefined || (Array.isArray(d.laborLines) && d.laborLines.length > 0);
  C.bizMargin = (d) => {
    const price = n(d.price); if (price == null || price === 0) return null;
    const cost = n(d.cost); if (cost == null) return null;
    const vc = n(d.varCost) ?? null, lc = n(d.laborCost) ?? null;
    const unit = price - cost - (vc ?? 0) - (lc ?? 0);
    return { pct: unit / price * 100, unit, varMissing: vc == null, laborCost: lc, laborMissing: lc == null && C.laborUsed(d) };
  };

  // ICE
  C.ice = (ice) => { if (!ice) return null; const vals = ['i', 'c', 'e'].map(k => n(ice[k])); if (vals.some(v => v == null)) return null; return (vals[0] + vals[1] + vals[2]) / 3; };

  // ---------- KPI reverse simulator ----------
  // inputs: salesTarget, profitTarget, aov, grossMarginPct, fixedCost, closeRate, meetingRate, leadRate, ctr, cpc, cpm, adBudget, adShare, otherAcqCost
  C.simulate = (p) => {
    const g = (k) => n(p[k]);
    const out = { notes: [], warnings: [] };
    const aov = g('aov'), m = g('grossMarginPct') != null ? g('grossMarginPct') / 100 : null;
    const close = g('closeRate') != null ? g('closeRate') / 100 : null;
    const mtg = g('meetingRate') != null ? g('meetingRate') / 100 : null; // 商談化率 (空欄なら商談ステップを使わない)
    const lead = g('leadRate') != null ? g('leadRate') / 100 : null;    // 問い合わせ率 = 問い合わせ/クリック
    const ctr = g('ctr') != null ? g('ctr') / 100 : null;
    const share = g('adShare') != null ? g('adShare') / 100 : 1;
    const other = g('otherAcqCost') ?? 0;
    const fixed = g('fixedCost');
    for (const k of ['closeRate', 'meetingRate', 'leadRate', 'ctr', 'grossMarginPct', 'adShare']) { const w = C.sanity(k, p[k]); if (w) out.warnings.push(k + ': ' + w); }
    ['salesTarget', 'profitTarget', 'aov', 'fixedCost', 'cpc', 'cpm', 'adBudget', 'otherAcqCost'].forEach(k => { if (g(k) != null && g(k) < 0) out.warnings.push(k + ': 負の値です'); });

    // ad cost per deal (k) — only through the ad funnel
    const leadsPerDeal = close != null ? (1 / close) * (mtg != null ? 1 / mtg : 1) : null;
    let costPerAdDeal = null;
    if (leadsPerDeal != null && lead) {
      const clicksPerDeal = leadsPerDeal / lead;
      if (g('cpc') != null) costPerAdDeal = clicksPerDeal * g('cpc');
      else if (ctr && g('cpm') != null) costPerAdDeal = clicksPerDeal / ctr * g('cpm') / 1000;
    }
    // revenue target: explicit sales target, or derived from profit target
    let R = g('salesTarget');
    if (g('profitTarget') != null && m != null && aov && fixed != null) {
      const kRev = costPerAdDeal != null ? costPerAdDeal * share / aov : null; // ad cost per 1 yen revenue
      if (kRev != null) {
        const denom = m - kRev;
        if (denom <= 0) out.warnings.push('粗利率よりも売上あたり広告費の比率が高く、広告で売上を増やすほど赤字になります。利益目標は広告集客だけでは達成できません。');
        else { out.revenueForProfit = (g('profitTarget') + fixed + other) / denom; }
      }
    }
    if (R == null && out.revenueForProfit != null) { R = out.revenueForProfit; out.notes.push('売上目標が空欄のため、利益目標から必要売上を逆算しました。'); }
    if (R == null) { out.missing = '売上目標（または利益目標＋固定費＋率）を入力してください'; return out; }
    if (!aov) { out.missing = '平均購入単価を入力してください'; return out; }

    out.revenue = R;
    out.deals = R / aov;
    if (close) {
      out.meetings = mtg != null ? out.deals / close : null;
      out.leads = mtg != null ? out.meetings / mtg : out.deals / close;
      if (mtg == null) out.notes.push('商談化率が空欄のため、問い合わせ → 成約 を成約率で直接換算しました。');
    } else out.notes.push('成約率が空欄のため、商談・問い合わせ数は算出できません。');
    if (out.leads != null) {
      out.adLeads = out.leads * share;
      out.otherLeads = out.leads - out.adLeads;
      if (lead) {
        out.clicks = out.adLeads / lead;
        if (ctr) out.impressions = out.clicks / ctr;
        // ad cost — computed ONCE (CPC preferred; CPM only if CPC empty) to avoid double counting
        if (g('cpc') != null) { out.adCost = out.clicks * g('cpc'); out.adCostBasis = 'CPC基準'; if (g('cpm') != null && out.impressions != null) out.adCostByCpm = out.impressions * g('cpm') / 1000; }
        else if (g('cpm') != null && out.impressions != null) { out.adCost = out.impressions * g('cpm') / 1000; out.adCostBasis = 'CPM基準'; }
      }
    }
    if (m != null) out.grossProfit = R * m;
    const acq = out.adCost != null ? out.adCost + other : null;
    if (acq != null && out.deals) out.cac = acq / out.deals;
    if (out.adCost != null && out.adLeads != null && out.deals) out.cpaDeal = out.adCost / (out.deals * share);
    if (out.grossProfit != null && fixed != null && acq != null) out.opProfit = out.grossProfit - fixed - acq;
    if (g('adBudget') != null && out.adCost != null) {
      out.budgetGap = g('adBudget') - out.adCost;
      if (out.budgetGap < 0) out.warnings.push('想定広告費が広告予算を ' + U.yen(-out.budgetGap) + ' 超過しています。');
    }
    if (g('profitTarget') != null && out.opProfit != null && out.opProfit < g('profitTarget')) out.warnings.push('想定営業利益が利益目標を下回っています（差 ' + U.yen(g('profitTarget') - out.opProfit) + '）。');
    if (g('capacity') != null && out.deals > g('capacity')) out.warnings.push('必要成約数が供給能力（' + U.fmt(g('capacity')) + '件/月）を超えています。');
    return out;
  };

  // ---------- AB test ----------
  const normCdf = (z) => { // Abramowitz-Stegun
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const d = 0.3989423 * Math.exp(-z * z / 2);
    let p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return z > 0 ? 1 - p : p;
  };
  C.abTest = (nA, cA, nB, cB) => {
    nA = n(nA); cA = n(cA); nB = n(nB); cB = n(cB);
    if ([nA, cA, nB, cB].some(v => v == null)) return null;
    if (nA <= 0 || nB <= 0 || cA < 0 || cB < 0 || cA > nA || cB > nB) return { error: '母数と成果数の値が不正です（成果数は母数以下、母数は1以上）' };
    const pA = cA / nA, pB = cB / nB;
    const pool = (cA + cB) / (nA + nB);
    const se = Math.sqrt(pool * (1 - pool) * (1 / nA + 1 / nB));
    const z = se === 0 ? 0 : (pB - pA) / se;
    const p = 2 * (1 - normCdf(Math.abs(z)));
    const lift = pA === 0 ? null : (pB - pA) / pA * 100;
    const small = Math.min(cA, cB, nA - cA, nB - cB) < 5;
    return { pA: pA * 100, pB: pB * 100, lift, z, p, significant: p < 0.05, small };
  };
  // required sample size per group (alpha .05 two-sided, power .8)
  C.sampleSize = (baseRatePct, mdeRelPct) => {
    const p1 = n(baseRatePct) / 100, rel = n(mdeRelPct) / 100;
    if (!p1 || !rel || p1 <= 0 || p1 >= 1) return null;
    const p2 = p1 * (1 + rel); if (p2 >= 1) return null;
    const za = 1.959964, zb = 0.841621, pb = (p1 + p2) / 2;
    const num = Math.pow(za * Math.sqrt(2 * pb * (1 - pb)) + zb * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2)), 2);
    return Math.ceil(num / Math.pow(p2 - p1, 2));
  };

  // VRIO verdict
  C.vrio = (v) => {
    if (v.v !== 'yes') return { label: '競争劣位', cls: 'bad' };
    if (v.r !== 'yes') return { label: '競争均衡', cls: '' };
    if (v.i !== 'yes') return { label: '一時的な競争優位', cls: 'info' };
    if (v.o !== 'yes') return { label: '未活用の競争優位', cls: 'warn' };
    return { label: '持続的な競争優位', cls: 'ok' };
  };
})(window.MOS);
