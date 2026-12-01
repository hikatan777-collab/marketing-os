/* Marketing OS — generic entity list + research pages */
'use strict';
(function (M) {
  const { h, U, Store: S, UI } = M;
  const listState = {};

  // Generic list. opts: {views:['table','gallery','cards'], toolbar:[], defaults:{}, extraActions(r)=>[], columns:[], rowFilter}
  M.EntityList = (type, opts = {}) => {
    const def = M.ENTITIES[type];
    const st = listState[type] = listState[type] || { q: '', tag: '', status: '', imp: '', sort: 'updatedAt', dir: -1, view: (opts.views || ['table'])[0] };
    const wrap = h('div');
    const statusField = def.fields.find(f => ['status', 'progress'].includes(f.key));
    const impField = def.fields.find(f => f.key === 'importance' || f.key === 'priority');
    const tagField = def.fields.find(f => f.type === 'tags');
    const open = (r, preset) => UI.recordDrawer(type, r ? r.id : null, preset || opts.defaults || {}, { extraActions: opts.extraActions ? opts.extraActions(r) : [] });

    const q = h('input', { type: 'search', placeholder: 'キーワード検索', value: st.q, style: { maxWidth: '240px' } });
    q.addEventListener('input', U.debounce(() => { st.q = q.value; draw(); }, 200));
    const mkSel = (field, key, label) => { if (!field) return null; const s = h('select', { style: { width: 'auto' } }, h('option', { value: '' }, label + '：すべて'), field.options.map(o => h('option', { value: o, selected: st[key] === o }, o))); s.addEventListener('change', () => { st[key] = s.value; draw(); }); return s; };
    const allRows = () => S.list(type).filter(opts.rowFilter || (() => true));
    const tags = [...new Set(allRows().flatMap(r => r.data[tagField?.key] || []))];
    const tagSel = tagField && tags.length ? (() => { const s = h('select', { style: { width: 'auto' } }, h('option', { value: '' }, 'タグ：すべて'), tags.map(t => h('option', { value: t, selected: st.tag === t }, t))); s.addEventListener('change', () => { st.tag = s.value; draw(); }); return s; })() : null;
    const viewBtns = (opts.views || ['table']).length > 1 ? h('div.row', { style: { gap: '2px' } }, opts.views.map(v => h('button.btn.sm' + (st.view === v ? '.primary' : ''), { on: { click: () => { st.view = v; M.render(); } } }, { table: '表', gallery: 'ギャラリー', cards: 'カード', kanban: 'カンバン', calendar: 'カレンダー' }[v]))) : null;

    // filters are remembered while moving between pages: show clearly when some are on, and offer to clear them
    const filterOn = () => !!(st.q.trim() || st.status || st.imp || st.tag || st.fav);
    const clearFilters = () => { Object.assign(st, { q: '', status: '', imp: '', tag: '', fav: false }); M.render(); };
    const filterMark = h('button.btn.sm', { type: 'button', title: '押すと絞り込みを解除します', style: { borderColor: 'var(--warn)', color: 'var(--warn)' }, on: { click: clearFilters } }, '絞り込み中 ✕');
    const toolbar = h('div.row.list-toolbar',
      h('button.btn.primary', { on: { click: () => open(null) } }, '＋ ' + def.label + 'を登録'),
      q, mkSel(statusField, 'status', statusField?.label || ''), mkSel(impField, 'imp', impField?.label || ''), tagSel,
      h('button.btn' + (st.fav ? '.primary' : ''), { 'aria-pressed': String(!!st.fav), title: 'お気に入りのみ表示', on: { click: () => { st.fav = !st.fav; M.render(); } } }, st.fav ? '★ お気に入り' : '☆ お気に入り'),
      filterMark,
      h('span.spacer', { style: { flex: 1 } }), viewBtns, ...(opts.toolbar || []), ...UI.csvButtons(type, allRows()));
    const body = h('div');
    wrap.append(toolbar, body);

    const filtered = () => {
      const kw = st.q.trim().toLowerCase();
      let rows = allRows().filter(r =>
        (!kw || JSON.stringify(r.data).toLowerCase().includes(kw)) && (!st.fav || r.fav) &&
        (!st.status || r.data[statusField?.key] === st.status) &&
        (!st.imp || r.data[impField?.key] === st.imp) &&
        (!st.tag || (r.data[tagField?.key] || []).includes(st.tag)));
      const sk = st.sort;
      const fd = def.fields.find(f => f.key === sk);
      const val = (r) => { if (sk === 'updatedAt' || sk === 'createdAt') return r[sk]; const v = r.data[sk]; if (fd?.type === 'number' || fd?.type === 'rating') return U.num(v); if (fd?.type === 'ice') return M.Calc.ice(v); if (Array.isArray(v)) return v.length; return v == null ? '' : String(v); };
      rows.sort((a, b) => { const va = val(a), vb = val(b); if (va == null && vb == null) return 0; if (va == null) return 1; if (vb == null) return -1; return (va > vb ? 1 : va < vb ? -1 : 0) * st.dir; });
      return rows;
    };

    const draw = () => {
      body.innerHTML = '';
      const rows = filtered();
      const on = filterOn(), total = allRows().length;
      filterMark.style.display = on ? '' : 'none';
      if (!total) { body.appendChild(h('div.card', UI.empty(opts.emptyText || def.label + 'はまだ登録されていません。', '＋ 最初の' + def.label + 'を登録', () => open(null)))); return; }
      if (!rows.length) { body.appendChild(h('div.card', on ? UI.empty('絞り込みの条件に一致する項目がありません（登録済みの' + def.label + 'は全部で ' + total + ' 件あります）。', '絞り込みを解除', clearFilters) : UI.empty('条件に一致する項目がありません。'))); return; }
      body.appendChild(h('div.small.muted.list-count', rows.length + '件' + (on ? '（全 ' + total + ' 件のうち・絞り込み中）' : '')));
      if (st.view === 'gallery') body.appendChild(gallery(rows));
      else if (st.view === 'cards') body.appendChild(cards(rows));
      else if (opts.renderView && opts.renderView[st.view]) body.appendChild(opts.renderView[st.view](rows, open));
      else body.appendChild(table(rows));
    };
    const cols = opts.columns || def.list;
    // list table: white table with a header row; on phones (760px or less) each row becomes a card (css: .list-tbl)
    const colLabel = (c, fd) => fd ? fd.label : (c === 'updatedAt' ? '更新日' : c === 'createdAt' ? '登録日' : c);
    const table = (rows) => h('div.table-wrap.list-wrap', h('table.tbl.list-tbl',
      h('thead', h('tr', cols.map(c => {
        const fd = def.fields.find(f => f.key === c);
        const sorted = st.sort === c;
        return h('th.sortable' + (fd?.type === 'number' ? '.num' : ''), { 'aria-sort': sorted ? (st.dir > 0 ? 'ascending' : 'descending') : null, on: { click: () => { if (st.sort === c) st.dir *= -1; else { st.sort = c; st.dir = fd?.type === 'number' ? -1 : 1; } draw(); } } },
          colLabel(c, fd), h('span.sort-mark' + (sorted ? '.on' : ''), { 'aria-hidden': 'true' }, sorted ? (st.dir > 0 ? '▲' : '▼') : '↕'));
      }))),
      h('tbody', rows.map(r => h('tr.clickable', { tabindex: 0, on: { click: () => open(r), keydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(r); } } }, cols.map((c, ci) => {
        const fd = def.fields.find(f => f.key === c);
        const raw = c === 'updatedAt' || c === 'createdAt' ? r[c] : r.data[c];
        const blank = U.isBlank(raw) || (fd?.type === 'ice' && M.Calc.ice(raw) == null);
        const cls = (ci === 0 ? '.cell-title' : '') + (fd?.type === 'number' ? '.num' : '') + (blank && ci > 0 ? '.cell-empty' : '');
        const attrs = { 'data-label': colLabel(c, fd) };
        if (c === 'updatedAt' || c === 'createdAt') return h('td.cell-date' + cls, attrs, UI.dateCell(r[c]));
        if (ci === 0) return h('td' + cls, attrs, r.fav ? h('span.fav-mark', { title: 'お気に入り', 'aria-label': 'お気に入り' }, '★ ') : null, UI.cell(fd, r.data[c], r));
        return h('td' + cls, attrs, UI.cell(fd, r.data[c], r));
      }))))));
    const gallery = (rows) => h('div.gallery', rows.map(r => {
      const img = (r.data.attachments || []).find(a => UI.isRasterImage(a)); // no SVG (could carry script)
      const thumb = h('div.thumb', img ? '読み込み中…' : '画像なし');
      if (img) S.fileURL(img.fileId).then(u => { thumb.innerHTML = ''; if (u) thumb.appendChild(h('img', { src: u, alt: '' })); });
      return h('div.gcard', { on: { click: () => open(r) } }, thumb, h('div.body',
        h('b', U.truncate(S.titleOf(r), 40)),
        (opts.galleryLines || []).map(k => r.data[k] ? h('div.small.muted', U.truncate(r.data[k], 60)) : null)));
    }));
    const cards = (rows) => h('div.grid.g3', rows.map(r => h('div.card.tight.rec-card', { tabindex: 0, on: { click: () => open(r), keydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(r); } } },
      h('b.rec-card-title', S.titleOf(r)), (opts.cardLines || def.list.slice(1, 4)).map(k => { const fd = def.fields.find(f => f.key === k); return !U.isBlank(r.data[k]) ? h('div.small', h('span.muted', (fd?.label || k) + '：'), UI.cell(fd, r.data[k], r)) : null; }))));
    draw();
    // open via URL
    const p = M.parseHash().params;
    if (p.open && S.get(p.open)?.type === type) setTimeout(() => { UI.openRecord(p.open); history.replaceState(null, '', '#/' + M.parseHash().name); }, 0);
    if (p.new === '1') setTimeout(() => { open(null); history.replaceState(null, '', '#/' + M.parseHash().name); }, 0);
    return wrap;
  };

  // page wrapper with optional tabs
  M.page = (route, title, sub, content, tabs) => {
    const el = h('div', UI.pageHead(title, sub), UI.guide(route));
    if (!tabs) { el.appendChild(content); return el; }
    const st = M.page._tab[route] = M.page._tab[route] || tabs[0][0];
    const bar = h('div.tabs', tabs.map(([k, l]) => h('button.tab' + (st === k ? '.active' : ''), { on: { click: () => { M.page._tab[route] = k; M.render(); } } }, l)));
    el.append(bar, (tabs.find(t => t[0] === st) || tabs[0])[2]());
    return el;
  };
  M.page._tab = {};

  const countBy = (rows, key) => { const m = {}; rows.forEach(r => (Array.isArray(r.data[key]) ? r.data[key] : [r.data[key]]).filter(Boolean).forEach(v => { (m[v] = m[v] || []).push(r); })); return Object.entries(m).sort((a, b) => b[1].length - a[1].length); };

  // ---------- Research overview ----------
  M.route('research', () => {
    const types = M.RESEARCH_TYPES;
    const all = types.flatMap(t => S.list(t));
    const q = h('input', { type: 'search', placeholder: 'すべてのリサーチを横断検索（タイトル・事実・発言など）' });
    const res = h('div');
    q.addEventListener('input', U.debounce(() => {
      res.innerHTML = ''; const kw = q.value.trim().toLowerCase(); if (!kw) return;
      const hits = all.filter(r => JSON.stringify(r.data).toLowerCase().includes(kw));
      res.appendChild(hits.length ? h('div.list', hits.slice(0, 50).map(r => h('div.list-item', h('div.grow', UI.recordLink(r.id), r.data.facts ? h('div.small.muted', U.truncate(r.data.facts, 100)) : null)))) : h('p.muted', '該当なし'));
    }, 200));
    const verified = all.filter(r => r.data.verify === '確認済み').length;
    const done = all.filter(r => r.data.progress === '完了').length;
    const withFacts = all.filter(r => !U.isBlank(r.data.facts) || !U.isBlank(r.data.numbers) || !U.isBlank(r.data.voices)).length;
    const hypoOnly = all.filter(r => U.isBlank(r.data.facts) && !U.isBlank(r.data.hypothesis)).length;
    const lowRel = all.filter(r => (r.data.reliability || '').startsWith('C')).length;
    return h('div', UI.pageHead('リサーチ概要', '8つの領域の調査状況。不足している領域から優先的に調査しましょう。'), UI.guide('research'),
      h('div.grid.g4', UI.stat('リサーチ総数', all.length + '件'), UI.stat('調査完了', done + '件', all.length ? '完了率 ' + U.pct(done / all.length * 100, 0) : null, { progress: all.length ? done / all.length * 100 : 0 }),
        UI.stat('確認済み', verified + '件', '検証状態が「確認済み」'), UI.stat('事実の記録あり', withFacts + '件', hypoOnly ? '⚠ 事実なし・仮説のみ ' + hypoOnly + '件' : '事実・数値・発言のいずれかあり')),
      h('div.card', { style: { marginTop: '16px' } }, h('h2', '領域別の進捗'),
        h('div.grid.g2', { style: { marginBottom: '12px' } },
          h('div', h('h3', '件数（うち完了）'), M.Charts.hbar(types.map(t => { const rs = S.list(t); return { label: M.ROUTE_LABEL[t].replace('リサーチ', ''), value: rs.length, note: '（' + rs.filter(r => r.data.progress === '完了').length + '）', color: rs.length ? null : '#CBD5E1' }; }), { fmt: v => v + '件' })),
          h('div', h('h3', '確認・検証状態'), M.Charts.pie(['確認済み', '未確認', '要再確認'].map(v => ({ label: v, value: all.filter(r => (r.data.verify || '未確認') === v).length })), { empty: 'リサーチを登録すると表示されます' }))),
        h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '領域'), h('th.num', '件数'), h('th.num', '完了'), h('th.num', '確認済み'), h('th.num', '重要度：高'), h('th', '状態'), h('th', ''))),
          h('tbody', types.map(t => {
            const rs = S.list(t); const d = rs.filter(r => r.data.progress === '完了').length;
            return h('tr', h('td', h('a', { href: '#/' + t }, M.ROUTE_LABEL[t])), h('td.num', rs.length), h('td.num', d), h('td.num', rs.filter(r => r.data.verify === '確認済み').length), h('td.num', rs.filter(r => r.data.importance === '高').length),
              h('td', UI.statusBadge(rs.length === 0 ? '未着手' : d === rs.length ? '完了' : '調査中')),
              h('td', h('a.btn.sm', { href: '#/' + t + '?new=1' }, '＋ 追加')));
          })))),
        lowRel ? h('div.sugg', { style: { marginTop: '10px' } }, '信頼性C（未確認・推測）の情報が ' + lowRel + ' 件あります。', h('div.why', '戦略の根拠に使う前に、一次情報や公的データで裏付けを取りましょう。')) : null),
      h('div.card', { style: { marginTop: '16px' } }, h('h2', '横断検索'), q, h('div', { style: { marginTop: '8px' } }, res)),
      h('div.card', { style: { marginTop: '16px' } }, h('h2', '最近更新したリサーチ'),
        all.length ? h('div.list', [...all].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 10).map(r => h('div.list-item', h('div.grow', UI.recordLink(r.id)), h('span.small.muted', U.dt(r.updatedAt))))) : UI.empty('まだリサーチがありません。まず顧客リサーチか市場リサーチから始めるのがおすすめです。', '顧客リサーチを始める', () => M.go('#/r-customer?new=1'))));
  });

  // ---------- Research pages ----------
  const toContent = (r, extra) => ({ label: 'コンテンツ企画に転用', run: (rec) => { const d = rec.data; UI.recordDrawer('content', null, Object.assign({ title: '【企画】' + S.titleOf(rec), hook: d.hook || '', axis: d.appealAxis || d.message || '', copy: d.copy || '', cta: d.cta || '', offer: d.offer || '', reference: [rec.id], status: '企画' }, extra || {})); } });

  M.route('r-market', () => M.page('r-market', '市場リサーチ', '市場規模・成長性・トレンド・規制などを記録し、市場の魅力度を評価します。', null, [
    ['list', '一覧', () => M.EntityList('r-market')],
    ['attr', '市場の魅力度・事業機会', () => {
      const rs = S.list('r-market');
      if (!rs.length) return h('div.card', UI.empty('市場リサーチを登録すると、ここに魅力度と機会・リスクが整理されます。'));
      const rated = rs.filter(r => r.data.attractiveness);
      return h('div.grid.g2',
        (() => {
          const withTam = rs.filter(r => ['tam', 'sam', 'som'].some(k => U.num(r.data[k]) != null));
          const withSize = rs.filter(r => U.num(r.data.marketSize) != null);
          return h('div.card.span2', h('h2', '市場の大きさ'), h('div.grid.g2',
            h('div', h('h3', 'TAM → SAM → SOM（狙える市場の絞り込み）'), withTam.length ? withTam.slice(0, 3).map(r => h('div', { style: { marginBottom: '10px' } }, h('div.small', UI.recordLink(r.id)),
              M.Charts.hbar([['TAM（最大）', 'tam'], ['SAM（提供可能）', 'sam'], ['SOM（獲得可能）', 'som']].map(([l, k], i) => ({ label: l, value: U.num(r.data[k]), color: M.Charts.PALETTE[i] })), { fmt: v => U.yen(v) })))
              : h('p.small.muted', 'リサーチに TAM・SAM・SOM を入力すると表示されます。')),
            h('div', h('h3', '市場規模と成長率'), withSize.length ? M.Charts.hbar(withSize.map(r => ({ label: S.titleOf(r), value: U.num(r.data.marketSize), note: r.data.growth != null ? '成長率 ' + U.pct(U.num(r.data.growth)) : '' })), { fmt: v => U.yen(v) }) : h('p.small.muted', '「市場規模」を入力すると表示されます。'))));
        })(),
        h('div.card.span2', h('h2', '市場データ'), h('div.table-wrap', h('table.tbl', h('thead', h('tr', ['調査', '市場規模', '成長率', 'TAM', 'SAM', 'SOM', '成熟度', '魅力度', '計算方法・出典'].map(x => h('th', x)))),
          h('tbody', rs.map(r => h('tr', h('td', UI.recordLink(r.id)), ['marketSize', 'growth', 'tam', 'sam', 'som'].map(k => h('td.num', r.data[k] == null ? h('span.muted', '—') : k === 'growth' ? U.pct(U.num(r.data[k])) : U.yen(U.num(r.data[k])))), h('td', r.data.maturity || '—'), h('td', UI.cell({ type: 'rating' }, r.data.attractiveness)),
            h('td.small', (r.data.calcMethod ? U.truncate(r.data.calcMethod, 40) : h('span', { style: { color: 'var(--warn)' } }, '計算方法未記入')), r.data.source ? h('div.muted', r.data.source) : null))))))),
        h('div.card', h('h2', '市場の機会'), rs.filter(r => r.data.opportunity).map(r => h('div.list-item', h('div.grow', h('div', r.data.opportunity), h('div.cite', UI.recordLink(r.id))))), rs.some(r => r.data.opportunity) ? null : h('p.muted', '未記入')),
        h('div.card', h('h2', '市場のリスク'), rs.filter(r => r.data.risk).map(r => h('div.list-item', h('div.grow', h('div', r.data.risk), h('div.cite', UI.recordLink(r.id))))), rs.some(r => r.data.risk) ? null : h('p.muted', '未記入')),
        h('div.card.span2', h('h2', '総合評価'), rated.length ? h('p', '魅力度の平均：', h('b', (rated.reduce((a, r) => a + r.data.attractiveness, 0) / rated.length).toFixed(1) + ' / 5'), h('span.muted.small', '（' + rated.length + '件の評価）')) : h('p.muted', '各リサーチに「市場魅力度」を付けると平均が表示されます。'),
          h('p.small.muted', '機会・リスクは PEST分析 / 5フォース分析 / SWOT分析 で引用できます。'), h('a.btn', { href: '#/pest' }, 'PEST分析へ')));
    }],
  ]));

  M.route('r-customer', () => M.page('r-customer', '顧客リサーチ', '顧客の属性・ニーズ・購入動機・障壁・生の声を記録します。インタビュー記録にも対応しています。', null, [
    ['list', '一覧', () => M.EntityList('r-customer', { views: ['table', 'cards'], cardLines: ['attr', 'needs', 'pains', 'motive'] })],
    ['common', '共通するニーズ・不満', () => {
      const rs = S.list('r-customer');
      const tagStats = countBy(rs, 'needTags');
      const section = (key, label) => { const items = rs.filter(r => r.data[key]); return h('div.card', h('h3', label + '（' + items.length + '件）'), items.length ? h('div.list', items.map(r => h('div.list-item', h('div.grow', h('div', { style: { whiteSpace: 'pre-wrap' } }, U.truncate(r.data[key], 200)), h('div.cite', UI.recordLink(r.id)))))) : h('p.muted.small', '未記入')); };
      return h('div',
        h('div.card', h('h2', '回答分類タグの集計'), h('p.small.muted', '各リサーチの「回答分類」に付けたタグを集計します。複数の顧客に共通するものほど重要なニーズ・不満の可能性があります（件数が少ない場合は仮説として扱ってください）。'),
          tagStats.length ? h('div.grid.g2', h('div', M.Charts.bar(tagStats.slice(0, 12).map(x => x[0]), [{ name: '件数', values: tagStats.slice(0, 12).map(x => x[1].length) }])),
            h('div.list', tagStats.map(([t, list]) => h('div.list-item', h('span.tag', t), h('b', list.length + '人'), h('div.grow.small', list.slice(0, 4).map(r => h('span', UI.recordLink(r.id), ' ')))))))
            : UI.empty('タグがまだありません。顧客リサーチの「回答分類」にタグを付けてください（例：時間がない、価格が高い）。')),
        h('div.grid.g2', { style: { marginTop: '16px' } }, section('pains', 'ペイン（悩み・不満）'), section('motive', '購入動機'), section('barrier', '購入障壁'), section('criteria', '選定基準'), section('notBuy', '購入しない理由'), section('voices', '顧客の生の声')),
        h('div.row', { style: { marginTop: '12px' } }, h('a.btn.primary', { href: '#/needs' }, '顧客ニーズ分析へ'), h('a.btn', { href: '#/persona' }, 'ペルソナ設計へ')));
    }],
    ['interview', 'インタビュー設計', () => {
      const d = S.doc('interviewGuide', { questions: '' });
      const save = U.debounce(() => S.saveDoc('interviewGuide', d, { quiet: true }), 400);
      if (!d.questions) d.questions = M.INTERVIEW_TEMPLATE;
      return h('div.grid.g2', h('div.card', h('h2', 'インタビュー質問リスト'), h('p.small.muted', '事前に質問を用意し、回答は各顧客リサーチの「回答記録」に原文で残します。誘導質問（「〜は便利だと思いませんか？」）は避け、過去の具体的な行動を聞きます。'),
        UI.boundText(d, 'questions', null, save, { rows: 18 }),
        h('button.btn', { on: { click: () => UI.recordDrawer('r-customer', null, { title: 'インタビュー：' + U.today(), method: 'インタビュー', date: U.today(), interviewQ: d.questions }) } }, 'この質問で新しいインタビュー記録を作成')),
        h('div.card', h('h2', '良い質問のコツ'), h('ul', ['「なぜ」より「いつ・どこで・何を・どうやって」を聞く（具体的な行動）', '最後に購入/利用したときの状況を順に話してもらう', '比較した他の選択肢と、選ばなかった理由を聞く', '「理想は？」ではなく「今どうしているか」を聞く', '発言は要約せず、原文で記録する（事実）', '解釈は別欄に書く'].map(t => h('li', t)))));
    }],
  ]));
  M.INTERVIEW_TEMPLATE = `【導入】
1. 普段のお仕事・生活について教えてください
【課題】
2. 〇〇に関して、最近困ったことはありますか？それはいつ、どんな状況でしたか？
3. その時、どうやって解決しましたか？
【検討・購入】
4. 解決方法を探すとき、どこで情報を集めましたか？
5. 他に比較した選択肢はありましたか？最終的に決めた理由は？
6. 購入を迷った点・不安だった点は何ですか？
7. いくらまでなら払ってもよいと思いましたか？
【利用・評価】
8. 実際に使ってみて、期待と違った点はありますか？
9. 人に勧めるとしたら、何と言って勧めますか？`;

  M.route('r-competitor', () => M.page('r-competitor', '競合リサーチ', '競合ごとにプロフィールを作り、比較マトリクス・価格比較で違いを把握します。', null, [
    ['list', '競合一覧', () => M.EntityList('r-competitor', { views: ['table', 'cards'], cardLines: ['brand', 'price', 'target', 'usp'] })],
    ['matrix', '比較マトリクス', () => competitorMatrix()],
    ['price', '価格比較', () => {
      const rs = S.list('r-competitor');
      const own = S.currentBiz()?.data.price;
      const items = rs.map(r => ({ l: S.titleOf(r), v: U.num(r.data.price) })).concat(own != null ? [{ l: '自社', v: U.num(own) }] : []);
      const known = items.filter(i => i.v != null);
      return h('div.card', h('h2', '価格比較'), known.length ? M.Charts.bar(known.map(i => i.l), [{ name: '販売価格', values: known.map(i => i.v) }]) : UI.empty('競合の「販売価格」を入力すると比較グラフが表示されます。'),
        items.some(i => i.v == null) ? h('p.small.muted', '価格未入力：' + items.filter(i => i.v == null).map(i => i.l).join('、')) : null,
        known.length > 1 ? h('p.small', '最安 ' + U.yen(Math.min(...known.map(i => i.v))) + '　最高 ' + U.yen(Math.max(...known.map(i => i.v))) + '　平均 ' + U.yen(known.reduce((a, i) => a + i.v, 0) / known.length)) : null);
    }],
    ['history', '更新履歴', () => {
      const rs = S.list('r-competitor');
      const events = rs.flatMap(r => (r.history || []).map(hh => ({ r, hh }))).sort((a, b) => b.hh.at.localeCompare(a.hh.at));
      const def = M.ENTITIES['r-competitor'];
      return h('div.card', h('h2', '競合ごとの更新履歴'), events.length ? h('div.list', events.slice(0, 100).map(({ r, hh }) => h('div.list-item', h('div.grow', h('div', UI.recordLink(r.id), h('span.small.muted', '　' + U.dt(hh.at))), h('div.small', hh.fields.map(k => def.fields.find(f => f.key === k)?.label || k).join('、') + ' を更新'),
        h('div.small.muted', Object.entries(hh.before).filter(([, v]) => typeof v !== 'object').map(([k, v]) => (def.fields.find(f => f.key === k)?.label || k) + ' 旧: ' + U.truncate(v ?? '空欄', 50)).join(' / ')))))) : h('p.muted', 'まだ更新履歴はありません。競合情報を編集すると変更前の値が記録されます。'));
    }],
  ]));

  function competitorMatrix() {
    const rs = S.list('r-competitor');
    const doc = S.doc('competitorCompare', { items: [{ id: 'price', label: '販売価格', field: 'price' }, { id: 'target', label: 'ターゲット', field: 'target' }, { id: 'usp', label: 'USP', field: 'usp' }, { id: 'appeal', label: '訴求軸', field: 'appeal' }, { id: 'channels', label: '集客チャネル', field: 'channels' }, { id: 'guarantee', label: '保証', field: 'guarantee' }, { id: 'strengths', label: '強み', field: 'strengths' }, { id: 'weaknesses', label: '弱み', field: 'weaknesses' }], values: {}, own: {} });
    const save = () => S.saveDoc('competitorCompare', doc, { quiet: true });
    if (!rs.length) return h('div.card', UI.empty('競合を登録すると比較マトリクスが作れます。'));
    const cellInput = (get, set) => { const t = h('textarea', { value: get() || '', rows: 2, style: { minHeight: '40px', fontSize: '12.5px' } }); t.addEventListener('input', U.debounce(() => set(t.value), 300)); return t; };
    const table = h('div.table-wrap', h('table.tbl',
      h('thead', h('tr', h('th', '比較項目'), h('th', { style: { background: 'var(--primary-weak)' } }, '自社'), rs.map(r => h('th', UI.recordLink(r.id))), h('th', ''))),
      h('tbody', doc.items.map((it, i) => h('tr',
        h('th', { style: { minWidth: '120px' } }, it.label, it.field ? h('div.small.muted', '競合情報と連動') : h('div.small.muted', '独自項目')),
        h('td', { style: { minWidth: '160px', background: 'var(--primary-weak)' } }, cellInput(() => doc.own[it.id] ?? (it.field === 'price' ? S.currentBiz()?.data.price : ''), v => { doc.own[it.id] = v; save(); })),
        rs.map(r => h('td', { style: { minWidth: '160px' } }, cellInput(() => it.field ? r.data[it.field] : doc.values[r.id]?.[it.id], v => {
          if (it.field) S.update(r.id, { [it.field]: it.field === 'price' ? (U.num(v) ?? v) : v }, { quiet: true });
          else { doc.values[r.id] = doc.values[r.id] || {}; doc.values[r.id][it.id] = v; save(); }
        }))),
        h('td', UI.delBtn(it.label, () => { const k = doc.items.indexOf(it); if (k >= 0) doc.items.splice(k, 1); save(); M.render(); })))))));
    return h('div.card', h('div.card-head', h('h2', '競合比較マトリクス'), h('div.row',
      h('button.btn', { on: { click: async () => { const l = await M.prompt('比較項目を追加', '項目名（例：納期、サポート体制）'); if (l) { doc.items.push({ id: U.uid('ci_'), label: l }); save(); M.render(); } } } }, '＋ 比較項目を追加'),
      h('a.btn', { href: '#/positioning' }, 'ポジショニングマップへ'))),
      h('p.small.muted', '「競合情報と連動」の項目は競合プロフィールと同じデータです。ここで編集すると各競合の情報にも反映されます。'), table);
  }

  M.route('r-company', () => M.page('r-company', '自社リサーチ', '自社の経営資源・強み・弱み・課題を客観的に記録します。3C・SWOT・VRIO分析で引用できます。', M.EntityList('r-company')));

  M.route('r-sns', () => M.page('r-sns', 'SNS・コンテンツリサーチ', '反応の良い投稿を記録し、成功パターンを分析してコンテンツ企画に転用します。', null, [
    ['list', '投稿一覧', () => M.EntityList('r-sns', { columns: ['title', 'platform', 'account', 'views', 'likes', 'saves', 'appealAxis', 'postDate'], extraActions: () => [toContent()] })],
    ['accounts', 'アカウント一覧', () => {
      const rs = S.list('r-sns');
      const acc = countBy(rs, 'account');
      return h('div.card', h('h2', 'アカウント一覧'), acc.length ? h('div.table-wrap', h('table.tbl', h('thead', h('tr', ['アカウント', '媒体', 'フォロワー数（最新）', '登録投稿数', '平均再生数'].map(x => h('th', x)))),
        h('tbody', acc.map(([a, list]) => { const latest = [...list].sort((x, y) => (y.data.fetchedAt || '').localeCompare(x.data.fetchedAt || ''))[0]; const v = list.map(r => U.num(r.data.views)).filter(x => x != null);
          return h('tr', h('td', a), h('td', latest.data.platform || '—'), h('td.num', U.fmt(U.num(latest.data.followers))), h('td.num', list.length), h('td.num', v.length ? U.fmt(v.reduce((p, c) => p + c, 0) / v.length) : h('span.muted', '未取得')));
        })))) : UI.empty('投稿に「アカウント名」を入れるとアカウント別に集計されます。'));
    }],
    ['pattern', '成功パターン分析', () => {
      const rs = S.list('r-sns');
      const st = M.page._snsDim = M.page._snsDim || 'appealAxis';
      const sel = h('select', { style: { width: 'auto' } }, [['appealAxis', '訴求軸'], ['format', 'コンテンツ形式'], ['platform', '媒体'], ['target', 'ターゲット'], ['cta', 'CTA']].map(([k, l]) => h('option', { value: k, selected: st === k }, l + '別')));
      sel.addEventListener('change', () => { M.page._snsDim = sel.value; M.render(); });
      const groups = countBy(rs, st);
      const avg = (list, k) => { const v = list.map(r => U.num(r.data[k])).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
      const eng = (r) => { const v = U.num(r.data.views); const e = C.sumKnown(r.data.likes, r.data.comments, r.data.saves, r.data.shares); return v && e != null ? e / v * 100 : null; };
      const C = M.Calc;
      return h('div.card', h('div.card-head', h('h2', '成功パターン分析'), sel),
        h('p.small.muted', '公開されていない指標は「未取得」として平均から除外しています。エンゲージメント率 =（いいね+コメント+保存+シェア）÷ 再生数。少数の投稿から結論を出さず、仮説として扱ってください。'),
        groups.length ? h('div', M.Charts.bar(groups.map(g => g[0]), [{ name: '平均再生数', values: groups.map(g => avg(g[1], 'views')) }]),
          h('div.table-wrap', h('table.tbl', h('thead', h('tr', ['分類', '投稿数', '平均再生数', '平均いいね', '平均保存', '平均エンゲージメント率', '代表投稿'].map(x => h('th', x)))),
            h('tbody', groups.map(([g, list]) => { const er = list.map(eng).filter(x => x != null); return h('tr', h('td', g), h('td.num', list.length), h('td.num', U.fmt(avg(list, 'views'), { empty: '未取得' })), h('td.num', U.fmt(avg(list, 'likes'), { empty: '未取得' })), h('td.num', U.fmt(avg(list, 'saves'), { empty: '未取得' })), h('td.num', er.length ? U.pct(er.reduce((a, b) => a + b, 0) / er.length, 2) : '未取得'),
              h('td', UI.recordLink([...list].sort((a, b) => (U.num(b.data.views) || 0) - (U.num(a.data.views) || 0))[0].id))); }))))) : UI.empty('投稿を登録し「' + sel.selectedOptions[0].text.replace('別', '') + '」を入力すると集計されます。'),
        h('h3', { style: { marginTop: '16px' } }, '反応が得られた理由の仮説'), h('div.list', rs.filter(r => r.data.whyWorked).slice(0, 20).map(r => h('div.list-item', h('div.grow', r.data.whyWorked, h('div.cite', UI.recordLink(r.id))), h('button.btn.sm', { on: { click: () => toContent().run(r) } }, '企画に転用')))));
    }],
  ]));

  M.route('r-ad', () => M.page('r-ad', '広告リサーチ', '競合の広告クリエイティブ・訴求・LPを記録し、ギャラリーで比較します。', M.EntityList('r-ad', { views: ['gallery', 'table'], galleryLines: ['advertiser', 'copy', 'offer'], extraActions: () => [toContent()] })));

  M.route('r-review', () => M.page('r-review', '口コミリサーチ', '口コミから満足要因・不満要因・購入理由を抽出します。引用は必要最小限にしてください。', null, [
    ['list', '一覧', () => M.EntityList('r-review')],
    ['factors', '満足・不満要因の集計', () => {
      const rs = S.list('r-review');
      const sat = countBy(rs, 'satisfiers'), dis = countBy(rs, 'dissatisfiers'), prod = countBy(rs, 'targetProduct');
      const blk = (title, data, color) => h('div.card', h('h2', title), data.length ? M.Charts.bar(data.slice(0, 10).map(x => x[0]), [{ name: '件数', values: data.slice(0, 10).map(x => x[1].length), color }]) : h('p.muted', 'タグ未入力'));
      const rated = rs.map(r => U.num(r.data.rating)).filter(v => v != null);
      return h('div', h('div.grid.g2', blk('満足要因', sat, '#258579'), blk('不満要因', dis, '#DC2626')),
        h('div.card', { style: { marginTop: '16px' } }, h('h2', '評価点の分布'), rated.length ? M.Charts.hbar([5, 4, 3, 2, 1].map(n => ({ label: '★' + n, value: rated.filter(v => Math.round(v) === n).length, color: n >= 4 ? '#258579' : n <= 2 ? '#DC2626' : '#D97706' })), { fmt: v => v + '件' }) : h('p.muted.small', '口コミに「評価点」を入力すると表示されます。')),
        h('div.card', { style: { marginTop: '16px' } }, h('h2', '対象別の平均評価'), prod.length ? h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '対象'), h('th.num', '件数'), h('th.num', '平均評価'), h('th', '主な不満'))),
          h('tbody', prod.map(([p, list]) => { const v = list.map(r => U.num(r.data.rating)).filter(x => x != null); const d = countBy(list, 'dissatisfiers'); return h('tr', h('td', p), h('td.num', list.length), h('td.num', v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(2) : '—'), h('td', d.slice(0, 3).map(x => h('span.tag', x[0] + '(' + x[1].length + ')')))); })))) : h('p.muted', '対象企業・商品を入力すると集計されます。'),
          h('p.small.muted', '各口コミの「満足要因」「不満要因」にタグを付けると集計されます。')),
        h('div.card', { style: { marginTop: '16px' } }, h('h2', '改善機会'), h('div.list', rs.filter(r => r.data.opportunity).map(r => h('div.list-item', h('div.grow', r.data.opportunity, h('div.cite', UI.recordLink(r.id))))))));
    }],
  ]));

  M.route('r-search', () => M.page('r-search', '検索リサーチ', '検索キーワードから顧客の顕在ニーズと購買フェーズを把握します。', null, [
    ['list', '一覧', () => M.EntityList('r-search')],
    ['phase', '購買フェーズ別', () => {
      const rs = S.list('r-search');
      const g = countBy(rs, 'phase');
      return h('div.card', h('h2', '購買フェーズ別の検索ボリューム'), g.length ? h('div', M.Charts.bar(g.map(x => x[0]), [{ name: '検索ボリューム合計', values: g.map(x => M.Calc.sumKnown(...x[1].map(r => r.data.volume))) }]),
        g.map(([p, list]) => h('div', { style: { marginTop: '10px' } }, h('h3', p + '（' + list.length + '語）'), h('div', list.map(r => h('span.chip', { style: { marginRight: '4px' } }, r.data.keyword || S.titleOf(r), h('span.muted.small', '　' + (r.data.volume != null ? U.fmt(U.num(r.data.volume)) : '未取得'))))))))
        : UI.empty('キーワードに「顧客の購買フェーズ」を設定すると集計されます。'), h('p.small.muted', '検索ボリュームは取得元・取得日によって値が異なります。各キーワードに取得元と取得日を記録してください。'));
    }],
  ]));
})(window.MOS);
