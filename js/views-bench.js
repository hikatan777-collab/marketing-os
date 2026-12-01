/* Marketing OS — competitor benchmark: your shop vs competitors on Google Maps (rating, reviews) and Instagram
   (followers, posts, likes, comments). Numbers are recorded over time (by hand for now; can be automated later),
   compared with the competitors' average, and big gaps become issues / initiatives in one tap. */
'use strict';
(function (M) {
  const { h, U, Store: S, UI } = M;
  const B = M.Bench = {};
  const num = (v) => U.num(v);
  // metrics: key, label, source, decimals (+ engagement rate computed from Instagram numbers)
  B.METRICS = [...M.BENCH_METRICS, ['igEng', 'インスタのエンゲージメント率（%）', 'ig', 2]];
  B.withEng = (d = {}) => {
    const f = num(d.igFollowers), l = num(d.igAvgLikes), c = num(d.igAvgComments);
    return Object.assign({}, d, { igEng: f && (l != null || c != null) ? ((l || 0) + (c || 0)) / f * 100 : null });
  };
  const targetOf = (s) => (s.data.target || [])[0];
  // latest and previous record of each target
  // per metric: the newest value that was entered, and the one before it (a day where only some numbers were
  // recorded does not hide the others)
  B.latest = (snaps) => {
    const by = {};
    [...snaps].sort((a, b) => (a.data.date || '') < (b.data.date || '') ? -1 : 1).forEach(s => { const t = targetOf(s); if (!t) return; (by[t] = by[t] || []).push(s); });
    return Object.fromEntries(Object.entries(by).map(([t, list]) => {
      const last = {}, prev = {};
      for (const s of list) M.BENCH_METRICS.forEach(([k]) => { const v = num(s.data[k]); if (v != null) { if (k in last) prev[k] = last[k]; last[k] = v; } });
      return [t, { last: B.withEng(last), prev: Object.keys(prev).length ? B.withEng(prev) : null, date: list[list.length - 1].data.date, count: list.length }];
    }));
  };
  // own vs competitors per metric (latest numbers)
  B.compare = (targets, snaps) => {
    const lt = B.latest(snaps);
    const own = targets.filter(t => t.data.kind === '自社'), comp = targets.filter(t => t.data.kind !== '自社');
    return B.METRICS.map(([key, label, src, dec]) => {
      const ownV = own.map(t => lt[t.id]?.last[key]).find(v => v != null) ?? null;
      const vals = comp.map(t => ({ id: t.id, name: S.titleOf(t), v: lt[t.id]?.last[key] ?? null })).filter(x => x.v != null);
      const avg = vals.length ? vals.reduce((a, x) => a + x.v, 0) / vals.length : null;
      const best = vals.length ? vals.reduce((a, x) => (x.v > a.v ? x : a)) : null;
      const gapPct = ownV != null && avg ? (ownV - avg) / avg * 100 : null;
      const rank = ownV != null ? vals.filter(x => x.v > ownV).length + 1 : null;
      return { key, label, src, dec, own: ownV, avg, best, gapPct, rank, of: vals.length + 1 };
    });
  };
  // where we are clearly behind (rating: 0.2 stars or more; others: 10% or more below the average)
  B.gaps = (cmp) => cmp.filter(m => m.own != null && m.avg != null && (m.key === 'gRating' ? m.avg - m.own >= 0.2 : m.gapPct != null && m.gapPct <= -10))
    .sort((a, b) => (a.gapPct ?? 0) - (b.gapPct ?? 0));
  // monthly reminder: competitors are registered but nothing was recorded in the last 30 days
  B.reminder = (today = U.today()) => {
    if (!S.currentBiz() || !S.list('bench').length) return null;
    const last = S.list('benchsnap').map(s => s.data.date || '').sort().pop() || '';
    const limit = new Date(new Date(today).getTime() - 30 * 864e5).toISOString().slice(0, 10);
    return !last || last < limit ? { last } : null;
  };
  const fmt = (v, dec) => (v == null ? '—' : U.fmt(v, { digits: dec, fixed: dec > 0 }));
  const igUrl = (u) => 'https://www.instagram.com/' + encodeURIComponent(String(u).replace(/^@/, '').trim()) + '/';
  // "📍 マップ" button: the registered URL only if it is an http(s) address (never "javascript:..."); not registered
  // -> a Google Maps search by name; anything else is shown as plain text
  const mapsLink = (t, label) => {
    const raw = String(t.data.mapsUrl || '').trim();
    const url = raw ? UI.safeUrl(raw) : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(S.titleOf(t));
    return url ? h('a.btn.sm', { href: url, target: '_blank', rel: 'noopener' }, label)
      : h('span.small.muted', { title: 'GoogleマップのURLは https:// から始まる形で登録してください' }, label + '（URLの形式が正しくありません）');
  };
  const ADVICE = {
    gRating: '低い評価の口コミへの返信、来店後のフォロー、不満の原因（待ち時間・接客など）の改善',
    gReviews: '来店・購入後に口コミをお願いする（QRコード、レシート、LINE・メール）',
    igFollowers: '投稿の頻度と一貫性、プロフィールの見直し、リール・コラボ・キャンペーンで新しい人に届ける',
    igPosts: '投稿の予定を決めて頻度を上げる（コンテンツ企画で計画）',
    igAvgLikes: '反応の良い競合の投稿テーマ・形式（リール、カルーセル）を参考に、内容を改善',
    igAvgComments: '問いかけ・アンケート・プレゼント企画で、コメントしたくなる投稿にする',
    igEng: 'フォロワーに合った内容か見直す。反応の良い投稿の型を増やす',
  };

  // bulk entry: one row per target
  const bulkDialog = (targets) => {
    const date = h('input', { type: 'date', value: U.today() });
    const lt = B.latest(S.list('benchsnap'));
    // the previous numbers are shown in each box: type only what changed (empty boxes keep using the previous number)
    const rows = targets.map(t => {
      const prev = lt[t.id];
      return { t, prev, inputs: M.BENCH_METRICS.map(([k, l, , dec]) => h('input.cell', { type: 'text', inputmode: 'decimal', placeholder: prev?.last[k] != null ? fmt(prev.last[k], dec) : l.replace(/^(Googleの|インスタの)/, ''), style: { width: '92px', textAlign: 'right' } })) };
    });
    const m = M.modal({
      title: '数値をまとめて記録', wide: true,
      body: h('div', h('div.field', h('label.fl', '記録した日'), date),
        h('p.small.muted', '「📍マップ」「📷インスタ」で各社のページを別のタブで開き、見ながら入力します。うすい数字は前回の記録です。変わった項目だけ入力すれば大丈夫です（空欄の項目は、比較のときに前回の数字を使います。0とは扱いません）。平均いいね・コメント数は、直近9件くらいの投稿の平均の目安で十分です。'),
        h('div.table-wrap', h('table.tbl.bench-bulk', h('thead', h('tr', h('th', '対象'), M.BENCH_METRICS.map(([, l]) => h('th.num', l)))),
          h('tbody', rows.map(r => h('tr', h('td', h('b', S.titleOf(r.t)), ' ', UI.badge(r.t.data.kind || '競合', r.t.data.kind === '自社' ? 'info' : ''),
            h('div.row', { style: { gap: '4px', marginTop: '4px' } }, mapsLink(r.t, '📍マップ'), r.t.data.igUsername ? h('a.btn.sm', { href: igUrl(r.t.data.igUsername), target: '_blank', rel: 'noopener' }, '📷インスタ') : null),
            r.prev ? h('div.small.muted', '前回：' + r.prev.date) : h('div.small.muted', '記録なし')),
            r.inputs.map(i => h('td.num', i)))))))),
      foot: [h('span'), h('div.row', h('button.btn', { on: { click: () => m.close() } }, 'キャンセル'), h('button.btn.primary', { on: { click: () => {
        let n = 0;
        rows.forEach(r => {
          const d = { target: [r.t.id], date: date.value || U.today() };
          M.BENCH_METRICS.forEach(([k], i) => { const v = U.num(r.inputs[i].value); if (v != null) d[k] = v; });
          if (Object.keys(d).length > 2) { S.create('benchsnap', d, { silent: true }); n++; }
        });
        m.close(); M.toast(n ? n + '件の数字を記録しました' : '入力された数字がありません'); M.render();
      } } }, '記録する'))],
    });
  };

  M.route('benchmark', () => {
    const st = M.page._bench = M.page._bench || { metric: 'gReviews' };
    const targets = S.list('bench').sort((a, b) => (a.data.kind === '自社' ? -1 : 0) - (b.data.kind === '自社' ? -1 : 0));
    const snaps = S.list('benchsnap');
    const lt = B.latest(snaps); const cmp = B.compare(targets, snaps); const gaps = B.gaps(cmp);
    const hasOwn = targets.some(t => t.data.kind === '自社');
    const addTarget = (kind) => UI.recordDrawer('bench', null, { kind });
    const actions = [h('button.btn.primary', { on: { click: () => targets.length ? bulkDialog(targets) : M.toast('先に自社と競合を登録してください') } }, '📝 数値をまとめて記録'),
      M.Instagram?.configured() && targets.length ? h('button.btn', { title: '登録した「インスタグラムのユーザー名」の数字を自動で記録します', on: { click: () => M.Instagram.run() } }, '📷 インスタから自動取得') : null,
      h('button.btn', { on: { click: () => addTarget(hasOwn ? '競合' : '自社') } }, '＋ ' + (hasOwn ? '競合' : '自社') + 'を登録')];

    if (!targets.length) return M.page('benchmark', '競合ベンチマーク', 'Googleマップの評価・口コミと、インスタグラムの数字を競合と比べ、差が大きいところから改善します。', h('div',
      h('div.card', h('h3', 'はじめ方（3ステップ）'), h('ol',
        h('li', '「自社」を登録します（店舗名、GoogleマップのURL、インスタのユーザー名）。'),
        h('li', '比べたい競合を2〜5件登録します。'),
        h('li', '月に1回「数値をまとめて記録」で、評価・口コミ件数・フォロワー数などを入れます。')),
        h('div.row', h('button.btn.primary', { on: { click: () => addTarget('自社') } }, '＋ 自社を登録'), h('button.btn', { on: { click: () => addTarget('競合') } }, '＋ 競合を登録')),
        h('p.small.muted', { style: { marginTop: '8px' } }, '今は手入力です。のちほどGoogleマップ・インスタグラムからの自動取得も追加できます。'))));

    const delta = (cur, prev, dec) => { if (cur == null || prev == null) return null; const d = cur - prev; if (!d) return h('span.small.muted', ' ±0'); return h('span.small', { style: { color: d > 0 ? 'var(--ok)' : 'var(--bad)' } }, ' ' + (d > 0 ? '+' : '') + U.fmt(d, { digits: dec })); };
    const card = (t) => {
      const x = lt[t.id]; const own = t.data.kind === '自社';
      return h('div.card.bench-card' + (own ? '.own' : ''),
        h('div.row', { style: { justifyContent: 'space-between' } }, h('div', h('b', { style: { cursor: 'pointer' }, on: { click: () => UI.openRecord(t.id) } }, S.titleOf(t)), ' ', UI.badge(own ? '自社' : '競合', own ? 'info' : '')),
          h('div.row', { style: { gap: '4px' } }, mapsLink(t, '📍 マップ'), t.data.igUsername ? h('a.btn.sm', { href: igUrl(t.data.igUsername), target: '_blank', rel: 'noopener' }, '📷 インスタ') : null)),
        x ? h('div.bench-nums', B.METRICS.filter(([k]) => x.last[k] != null).map(([k, l, , dec]) => h('div', h('span.small.muted', l.replace(/^(Googleの|インスタの)/, (m0) => (m0 === 'Googleの' ? 'G ' : 'IG '))), h('b', fmt(x.last[k], dec)), delta(x.last[k], x.prev?.[k], dec))),
          h('div.small.muted', { style: { gridColumn: '1 / -1' } }, '記録：' + x.date + '（' + x.count + '回）'))
          : h('p.small.muted', 'まだ数字の記録がありません。'));
    };
    const cmpTable = h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '指標'), h('th.num', '自社'), h('th.num', '競合平均'), h('th.num', '競合トップ'), h('th.num', '差（平均比）'), h('th.num', '順位'))),
      h('tbody', cmp.filter(m => m.own != null || m.avg != null).map(m => h('tr', h('td', m.label), h('td.num', h('b', fmt(m.own, m.dec))), h('td.num', fmt(m.avg, m.dec)),
        h('td.num', m.best ? fmt(m.best.v, m.dec) + '（' + m.best.name + '）' : '—'),
        h('td.num', { style: { color: m.gapPct == null ? '' : m.gapPct < -10 ? 'var(--bad)' : m.gapPct > 10 ? 'var(--ok)' : '' } }, m.gapPct == null ? '—' : (m.gapPct > 0 ? '+' : '') + U.fmt(m.gapPct, { digits: 0 }) + '%'),
        h('td.num', m.rank ? m.rank + ' / ' + m.of + '位' : '—'))))));

    // trend chart for one metric: one line per target
    const dates = [...new Set(snaps.map(s => s.data.date).filter(Boolean))].sort();
    const series = targets.map(t => {
      const list = snaps.filter(s => targetOf(s) === t.id);
      return { name: S.titleOf(t) + (t.data.kind === '自社' ? '（自社）' : ''), color: t.data.kind === '自社' ? '#276FD6' : null, values: dates.map(d => { const s = list.find(x => x.data.date === d); return s ? B.withEng(s.data)[st.metric] ?? null : null; }) };
    }).filter(se => se.values.some(v => v != null));
    const chips = h('div.row', { style: { gap: '4px', marginBottom: '8px' } }, B.METRICS.map(([k, l]) => h('button.btn.sm' + (st.metric === k ? '.primary' : ''), { on: { click: () => { st.metric = k; M.render(); } } }, l.replace(/^(Googleの|インスタの)/, ''))));

    const gapCards = gaps.map(g => {
      const title = g.label + 'が競合より低い（自社 ' + fmt(g.own, g.dec) + ' ／ 競合平均 ' + fmt(g.avg, g.dec) + '）';
      return h('div.sugg.bad', h('b', title), h('div.why', '改善のヒント：' + ADVICE[g.key]),
        h('div.row', { style: { marginTop: '6px', gap: '6px' } },
          h('button.btn.sm', { on: { click: () => UI.recordDrawer('issue', null, { title: g.label + 'が競合より低い', current: '自社 ' + fmt(g.own, g.dec), ideal: '競合平均 ' + fmt(g.avg, g.dec) + '以上（トップ：' + (g.best ? fmt(g.best.v, g.dec) + ' ' + g.best.name : '—') + '）', gap: g.gapPct != null ? U.fmt(g.gapPct, { digits: 0 }) + '%' : '', evidence: '競合ベンチマーク（' + U.today() + '）', foundAt: U.today(), importance: '中', status: '未対応' }) } }, '課題にする'),
          h('button.btn.sm.primary', { on: { click: () => UI.recordDrawer('initiative', null, { title: '【' + g.label + '】' + ADVICE[g.key].split('（')[0].split('、')[0], category: g.src === 'ig' ? 'SNS' : '集客', status: 'アイデア', purpose: g.label + 'を競合平均（' + fmt(g.avg, g.dec) + '）以上にする', rationale: '競合ベンチマーク：自社 ' + fmt(g.own, g.dec) + ' ／ 競合平均 ' + fmt(g.avg, g.dec), owner: M.Team?.me() || undefined }) } }, '改善施策を作る')));
    });

    return M.page('benchmark', '競合ベンチマーク', 'Googleマップの評価・口コミと、インスタグラムの数字を競合と比べ、差が大きいところから改善します。', h('div',
      h('div.row', { style: { marginBottom: '12px' } }, actions),
      !hasOwn ? h('div.sugg', '自社が登録されていません。比べるために「自社」を登録してください。', h('button.btn.sm', { style: { marginLeft: '8px' }, on: { click: () => addTarget('自社') } }, '＋ 自社を登録')) : null,
      h('div.bench-grid', targets.map(card)),
      snaps.length ? h('div.card', { style: { marginTop: '14px' } }, h('h3', '自社と競合の比較（最新の記録）'), cmpTable) : null,
      snaps.length && hasOwn ? h('div', { style: { marginTop: '14px' } }, h('h2', '改善のポイント（競合より明らかに低いところ）'),
        gaps.length ? gapCards : h('div.sugg.info', '競合平均より大きく下回っている指標はありません。今の取り組みを続けましょう。')) : null,
      dates.length ? h('div.card', { style: { marginTop: '14px' } }, h('h3', '推移'), chips, series.length ? M.Charts.line(dates.map(d => d.slice(5)), series) : h('p.small.muted', 'この指標の記録はまだありません。')) : null,
      h('details', { style: { marginTop: '14px' } }, h('summary', '記録の一覧（編集・削除）'),
        h('div', { style: { marginTop: '8px' } }, M.EntityList('benchsnap', { columns: ['date', 'target', ...M.BENCH_METRICS.map(([k]) => k)], defaults: { date: U.today() } }))),
      h('details', { style: { marginTop: '8px' } }, h('summary', 'ベンチマーク対象の一覧（編集・削除）'),
        h('div', { style: { marginTop: '8px' } }, M.EntityList('bench', { columns: ['name', 'kind', 'igUsername', 'mapsUrl'], defaults: { kind: '競合' } })))));
  });
})(window.MOS);
