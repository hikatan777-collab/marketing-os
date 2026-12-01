/* Marketing OS — lightweight SVG charts (no external deps) */
'use strict';
(function (M) {
  const { h, U } = M;
  const NS = 'http://www.w3.org/2000/svg';
  const Ch = M.Charts = {};
  Ch.PALETTE = ['#5279B5', '#D9822B', '#258579', '#8A63C9', '#DC2626', '#2B9FB8', '#B8950A', '#64748B'];
  const s = (tag, attrs = {}, ...kids) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v); kids.flat().forEach(k => k != null && el.appendChild(typeof k === 'string' ? document.createTextNode(k) : k)); return el; };
  const niceMax = (v) => { if (!(v > 0)) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; };
  const short = (v) => { if (v == null) return ''; const a = Math.abs(v); if (a >= 1e8) return (v / 1e8).toFixed(1).replace(/\.0$/, '') + '億'; if (a >= 1e4) return (v / 1e4).toFixed(1).replace(/\.0$/, '') + '万'; return U.fmt(v); };
  const legend = (series) => h('div.legend', series.map((se, i) => h('span', h('i', { style: { background: se.color || Ch.PALETTE[i % 8] } }), se.name)));
  const noData = (msg) => h('div.empty', msg || '表示できるデータがありません');

  // series: [{name, values:[number|null], color, dashed}], labels: []
  Ch.line = (labels, series, opts = {}) => {
    const W = 640, H = opts.height || 240, pl = 52, pr = 12, pt = 12, pb = 28;
    const all = series.flatMap(x => x.values).filter(v => v != null);
    if (!all.length) return noData(opts.empty);
    const max = niceMax(Math.max(...all, 0)), min = Math.min(0, ...all);
    const x = (i) => pl + (labels.length <= 1 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (labels.length - 1));
    const y = (v) => pt + (H - pt - pb) * (1 - (v - min) / (max - min || 1));
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': opts.title || '折れ線グラフ' });
    for (let k = 0; k <= 4; k++) { const v = min + (max - min) * k / 4; svg.append(s('line', { x1: pl, x2: W - pr, y1: y(v), y2: y(v), class: 'grid-line' }), s('text', { x: pl - 6, y: y(v) + 4, 'text-anchor': 'end' }, short(v))); }
    const step = Math.ceil(labels.length / 10);
    labels.forEach((l, i) => { if (i % step === 0) svg.append(s('text', { x: x(i), y: H - 8, 'text-anchor': 'middle' }, String(l))); });
    series.forEach((se, si) => {
      const col = se.color || Ch.PALETTE[si % 8];
      let d = '', pen = false;
      se.values.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i) + ' ' + y(v) + ' '; pen = true; });
      svg.append(s('path', { d, fill: 'none', stroke: col, 'stroke-width': 2, 'stroke-dasharray': se.dashed ? '5 4' : null }));
      se.values.forEach((v, i) => { if (v != null) { const c = s('circle', { cx: x(i), cy: y(v), r: 3, fill: col }); c.append(s('title', {}, `${se.name} ${labels[i]}: ${U.fmt(v)}`)); svg.append(c); } });
    });
    return h('div', svg, legend(series));
  };

  Ch.bar = (labels, series, opts = {}) => {
    const W = 640, H = opts.height || 240, pl = 52, pr = 12, pt = 12, pb = 40;
    const all = series.flatMap(x => x.values).filter(v => v != null);
    if (!all.length) return noData(opts.empty);
    const max = niceMax(Math.max(...all, 0)), min = Math.min(0, ...all);
    const y = (v) => pt + (H - pt - pb) * (1 - (v - min) / (max - min || 1));
    const gw = (W - pl - pr) / labels.length, bw = Math.min(28, (gw - 8) / series.length);
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': opts.title || '棒グラフ' });
    for (let k = 0; k <= 4; k++) { const v = min + (max - min) * k / 4; svg.append(s('line', { x1: pl, x2: W - pr, y1: y(v), y2: y(v), class: 'grid-line' }), s('text', { x: pl - 6, y: y(v) + 4, 'text-anchor': 'end' }, short(v))); }
    labels.forEach((l, i) => {
      const gx = pl + i * gw + (gw - bw * series.length) / 2;
      series.forEach((se, si) => {
        const v = se.values[i]; if (v == null) return;
        const r = s('rect', { x: gx + si * bw, y: Math.min(y(v), y(0)), width: bw - 2, height: Math.abs(y(0) - y(v)), rx: 2, fill: se.color || Ch.PALETTE[si % 8] });
        r.append(s('title', {}, `${se.name} ${l}: ${U.fmt(v)}`)); svg.append(r);
      });
      svg.append(s('text', { x: pl + i * gw + gw / 2, y: H - 22, 'text-anchor': 'middle' }, U.truncate(String(l), 8)));
    });
    return h('div', svg, series.length > 1 || opts.legend ? legend(series) : null);
  };

  Ch.pie = (items, opts = {}) => {
    items = items.filter(i => i.value > 0);
    const total = items.reduce((a, b) => a + b.value, 0);
    if (!total) return noData(opts.empty);
    const R = 80, r0 = 46, cx = 100, cy = 100;
    const svg = s('svg', { viewBox: '0 0 200 200', class: 'chart', style: 'max-width:220px', role: 'img', 'aria-label': opts.title || '円グラフ' });
    let a0 = -Math.PI / 2;
    items.forEach((it, i) => {
      const a1 = a0 + it.value / total * Math.PI * 2;
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const p = (a, rr) => `${cx + rr * Math.cos(a)} ${cy + rr * Math.sin(a)}`;
      const d = items.length === 1 ? `M${cx - R} ${cy} A${R} ${R} 0 1 1 ${cx + R} ${cy} A${R} ${R} 0 1 1 ${cx - R} ${cy} M${cx - r0} ${cy} A${r0} ${r0} 0 1 0 ${cx + r0} ${cy} A${r0} ${r0} 0 1 0 ${cx - r0} ${cy}` :
        `M${p(a0, R)} A${R} ${R} 0 ${large} 1 ${p(a1, R)} L${p(a1, r0)} A${r0} ${r0} 0 ${large} 0 ${p(a0, r0)} Z`;
      const path = s('path', { d, fill: Ch.PALETTE[i % 8], stroke: 'var(--surface)', 'stroke-width': 2, 'fill-rule': 'evenodd' });
      path.append(s('title', {}, `${it.label}: ${U.fmt(it.value)}（${(it.value / total * 100).toFixed(1)}%）`)); svg.append(path); a0 = a1;
    });
    return h('div.row', { style: { alignItems: 'center', gap: '16px' } }, svg,
      h('div.col', { style: { gap: '2px' } }, items.map((it, i) => h('div.small', h('i', { style: { display: 'inline-block', width: '10px', height: '10px', background: Ch.PALETTE[i % 8], marginRight: '6px', borderRadius: '2px' } }), `${it.label}：${U.fmt(it.value)}（${(it.value / total * 100).toFixed(1)}%）`))));
  };

  // points: [{x,y,label}]
  Ch.scatter = (points, opts = {}) => {
    points = points.filter(p => p.x != null && p.y != null);
    if (points.length < 2) return noData(opts.empty || '散布図には2件以上のデータが必要です');
    const W = 640, H = 260, pl = 52, pr = 16, pt = 12, pb = 34;
    const mx = niceMax(Math.max(...points.map(p => p.x))), my = niceMax(Math.max(...points.map(p => p.y)));
    const x = v => pl + (W - pl - pr) * v / mx, y = v => pt + (H - pt - pb) * (1 - v / my);
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' });
    for (let k = 0; k <= 4; k++) { svg.append(s('line', { x1: pl, x2: W - pr, y1: y(my * k / 4), y2: y(my * k / 4), class: 'grid-line' }), s('text', { x: pl - 6, y: y(my * k / 4) + 4, 'text-anchor': 'end' }, short(my * k / 4)), s('text', { x: x(mx * k / 4), y: H - 18, 'text-anchor': 'middle' }, short(mx * k / 4))); }
    svg.append(s('text', { x: W / 2, y: H - 3, 'text-anchor': 'middle' }, opts.xLabel || 'X'), s('text', { x: 12, y: pt + 8 }, opts.yLabel || 'Y'));
    points.forEach(p => { const c = s('circle', { cx: x(p.x), cy: y(p.y), r: 5, fill: Ch.PALETTE[0], 'fill-opacity': .7 }); c.append(s('title', {}, `${p.label || ''} (${U.fmt(p.x)}, ${U.fmt(p.y)})`)); svg.append(c); });
    // correlation coefficient
    const n = points.length, ax = points.reduce((a, p) => a + p.x, 0) / n, ay = points.reduce((a, p) => a + p.y, 0) / n;
    const cov = points.reduce((a, p) => a + (p.x - ax) * (p.y - ay), 0), vx = points.reduce((a, p) => a + (p.x - ax) ** 2, 0), vy = points.reduce((a, p) => a + (p.y - ay) ** 2, 0);
    const r = vx && vy ? cov / Math.sqrt(vx * vy) : null;
    return h('div', svg, h('div.small.muted', '相関係数 r = ' + (r == null ? '—' : r.toFixed(2)) + '　※相関関係は因果関係を意味しません。他の要因（季節・施策の重なり等）を確認してください。'));
  };

  // stages: [{name, value, target}]
  Ch.funnel = (stages, opts = {}) => {
    const vals = stages.map(st => st.value).filter(v => v != null);
    const tvals = stages.map(st => st.target).filter(v => v != null);
    const max = Math.max(...vals, ...tvals, 0);
    if (!max) return noData(opts.empty || 'ステージの人数を入力するとファネルが表示されます');
    return h('div.col', { style: { gap: '4px' } }, stages.map((st, i) => {
      const w = st.value != null ? Math.max(2, st.value / max * 100) : 0;
      const tw = st.target != null ? st.target / max * 100 : null;
      const prev = i > 0 ? stages[i - 1].value : null;
      const conv = prev && st.value != null ? st.value / prev * 100 : null;
      return h('div', { style: { display: 'grid', gridTemplateColumns: '110px 1fr 120px', gap: '8px', alignItems: 'center' } },
        h('div.small', { style: { textAlign: 'right' } }, st.name),
        h('div', { style: { position: 'relative', height: '24px', background: 'var(--surface-2)', borderRadius: '4px' } },
          h('div', { style: { width: w + '%', height: '100%', background: Ch.PALETTE[0], borderRadius: '4px', margin: '0 auto', opacity: .85 } }),
          tw != null ? h('div', { title: '目標', style: { position: 'absolute', top: '-2px', bottom: '-2px', left: tw + '%', borderLeft: '2px dashed var(--warn)' } }) : null),
        h('div.small', st.value == null ? h('span.muted', '未計測') : U.fmt(st.value), conv != null ? h('span.muted', '　→' + U.pct(conv)) : null));
    }), h('div.small.muted', '青：実績　橙の破線：目標'));
  };

  // horizontal bars (good for long Japanese labels). items: [{label, value, color, note}]; opts: {max, fmt, ref(=reference line value), refLabel}
  Ch.hbar = (items, opts = {}) => {
    const known = items.filter(i => i.value != null);
    if (!known.length) return noData(opts.empty);
    const max = opts.max || Math.max(...known.map(i => i.value), opts.ref || 0) || 1;
    const fmt = opts.fmt || ((v) => U.fmt(v));
    return h('div.hbar', items.map((it, i) => h('div.hbar-row', { title: it.label + '：' + (it.value == null ? '未計測' : fmt(it.value)) },
      h('div.hbar-label', it.label),
      h('div.hbar-track',
        it.value != null ? h('div.hbar-fill', { style: { width: Math.max(1, Math.min(100, it.value / max * 100)) + '%', background: it.color || opts.color || Ch.PALETTE[0] } }) : null,
        opts.ref != null ? h('div.hbar-ref', { style: { left: Math.min(100, opts.ref / max * 100) + '%' }, title: opts.refLabel || '' }) : null),
      h('div.hbar-val', it.value == null ? h('span.muted', '未計測') : fmt(it.value), it.note ? h('span.muted', ' ' + it.note) : null))),
      opts.ref != null && opts.refLabel ? h('div.small.muted', { style: { marginTop: '4px' } }, '縦の点線：' + opts.refLabel) : null);
  };

  // radar chart. axes: [label], series: [{name, values:[0..max]}]
  Ch.radar = (axes, series, opts = {}) => {
    const max = opts.max || 5, N = axes.length;
    if (N < 3 || !series.some(se => se.values.some(v => v != null))) return noData(opts.empty || '評価を入力するとレーダーチャートが表示されます');
    const W = 360, H = 300, cx = W / 2, cy = 150, R = 105;
    const pt = (i, v) => { const a = -Math.PI / 2 + i * 2 * Math.PI / N; return [cx + R * (v / max) * Math.cos(a), cy + R * (v / max) * Math.sin(a)]; };
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', style: 'max-width:420px', role: 'img', 'aria-label': opts.title || 'レーダーチャート' });
    for (let k = 1; k <= max; k++) svg.append(s('polygon', { points: axes.map((_, i) => pt(i, k).join(',')).join(' '), fill: 'none', class: 'grid-line', stroke: 'var(--border)' }));
    axes.forEach((a, i) => { const [x, y] = pt(i, max); const [lx, ly] = pt(i, max * 1.17); svg.append(s('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: 'var(--border)' }), s('text', { x: lx, y: ly + 4, 'text-anchor': Math.abs(lx - cx) < 10 ? 'middle' : lx > cx ? 'start' : 'end' }, U.truncate(a, 9))); });
    series.forEach((se, si) => {
      const col = se.color || Ch.PALETTE[si % 8];
      const pts = axes.map((_, i) => pt(i, se.values[i] ?? 0).join(',')).join(' ');
      const poly = s('polygon', { points: pts, fill: col, 'fill-opacity': .15, stroke: col, 'stroke-width': 2 });
      poly.append(s('title', {}, se.name + '：' + axes.map((a, i) => a + ' ' + (se.values[i] ?? '未評価')).join(' / ')));
      svg.append(poly);
    });
    return h('div', svg, legend(series), series.some(se => se.values.some(v => v == null)) ? h('div.small.muted', '未評価の軸は0として描画しています（計算には含めていません）。') : null);
  };

  // heatmap table: rows [{label, cells:[v]}], cols []
  Ch.heat = (cols, rows, opts = {}) => {
    const all = rows.flatMap(r => r.cells).filter(v => v != null);
    if (!all.length) return noData(opts.empty);
    const mx = Math.max(...all), mn = Math.min(...all);
    const bg = (v) => v == null ? 'transparent' : `color-mix(in srgb, var(--primary) ${Math.round(10 + 70 * (v - mn) / (mx - mn || 1))}%, transparent)`;
    return h('div.table-wrap', h('table.tbl.heat', h('thead', h('tr', h('th', opts.corner || ''), cols.map(c => h('th', c)))),
      h('tbody', rows.map(r => h('tr', h('th', r.label), r.cells.map(v => h('td', { style: { background: bg(v) } }, v == null ? '—' : (opts.fmt ? opts.fmt(v) : U.fmt(v)))))))));
  };
})(window.MOS);
