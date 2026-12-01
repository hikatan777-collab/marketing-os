/* Marketing OS — working as a team: members, the 担当者 (assignee) picker, the team page (who has what),
   "my work" on Home, and the marketing map (体系図) */
'use strict';
(function (M) {
  const { h, U, Store: S, UI } = M;
  const T = M.Team = {};
  const low = (s) => String(s || '').trim().toLowerCase();
  const DONE_TASK = ['完了'], CLOSED_INIT = ['完了', '中止', '保留'];

  // ---------- members ----------
  // organization members (cached by js/cloud.js), or just me when working alone
  T.members = () => {
    const me = M.Auth?.current();
    const list = (M.Cloud?.enabled() && S.settings().cloud?.members) || [];
    const out = list.map(m => ({ email: low(m.email), role: m.role, name: m.name || '' }));
    if (me && !out.some(m => m.email === low(me.email))) out.unshift({ email: low(me.email), role: 'admin', name: me.name || '' });
    return out.map(m => (me && m.email === low(me.email) ? Object.assign(m, { name: m.name || me.name || '' }) : m));
  };
  T.me = () => low(M.Auth?.current()?.email);
  // the registered name (member document field `name`; for me, the Google profile name when none); otherwise the part before @
  T.nameOf = (email) => { const m = T.members().find(x => x.email === low(email)); return String((m && m.name) || '').trim() || String(email || '').split('@')[0]; };
  // my entry in the organization's member list (null when working alone or the list is not loaded yet)
  T.myMember = () => { const me = T.me(); const list = (M.Cloud?.enabled() && S.settings().cloud?.members) || []; return (me && list.find(m => low(m.email) === me)) || null; };
  // team mode and my name is not registered in the organization yet
  T.needsName = () => { const m = T.myMember(); return !!m && !String(m.name || '').trim(); };
  T.nameNotice = () => T.needsName() && M.Cloud?.editName
    ? h('div.sugg.info', 'あなたの名前を登録してください。担当者を選ぶときやチームの画面で、メールアドレスの代わりに表示されます。', ' ', h('button.btn.sm', { on: { click: () => M.Cloud.editName(T.me()) } }, '✎ 名前を登録'))
    : null;
  // who may change whose name: everyone their own, admins anyone's
  T.canEditName = (email) => !!M.Cloud?.enabled() && !!M.Cloud.editName && (low(email) === T.me() || S.settings().cloud?.role === 'admin');
  // the value stored in 担当者: an e-mail (picked from members) or older free text
  T.keyOf = (owner) => {
    const v = low(owner); if (!v) return '';
    const ms = T.members();
    const m = ms.find(x => x.email === v || low(x.name) === v || x.email.split('@')[0] === v);
    return m ? m.email : String(owner).trim();
  };
  T.label = (owner) => { const k = T.keyOf(owner); return !k ? '—' : k.includes('@') ? T.nameOf(k) + (k === T.me() ? '（自分）' : '') : k; };
  T.isMine = (r) => { const me = T.me(); return !!me && T.keyOf(r.data?.owner) === me; };

  T.memberInput = (value, set) => {
    const ms = T.members(); const key = T.keyOf(value);
    const sel = h('select',
      h('option', { value: '' }, '—（未設定）'),
      // shown by name (the value stays the e-mail, so saved data does not change); the e-mail only while no name is registered
      ms.map(m => h('option', { value: m.email, selected: key === m.email }, T.nameOf(m.email) + (m.email === T.me() ? '（自分）' : '') + (String(m.name || '').trim() ? '' : '　' + m.email))),
      key && !ms.some(m => m.email === key) ? h('option', { value: String(value), selected: true }, T.label(value) + '（メンバー外）') : null,
      h('option', { value: '__other' }, '✎ 名前を入力…'));
    sel.addEventListener('change', async () => {
      if (sel.value !== '__other') return set(sel.value || null);
      const n = await M.prompt('担当者', 'メンバー以外の担当者名（外注先など）');
      if (n) { sel.insertBefore(h('option', { value: n, selected: true }, n + '（メンバー外）'), sel.lastChild); set(n); } else sel.value = key || '';
    });
    return sel;
  };

  // ---------- work items ----------
  const today = () => U.today();
  const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const bizName = (id) => S.businesses().find(b => b.id === id)?.data.name || '';
  // open tasks / active initiatives, across all businesses (or the current one)
  T.work = (scope = 'all') => {
    const ids = new Set(S.businesses().map(b => b.id));
    return S.state().records.filter(r => ids.has(r.bizId) && (scope === 'all' || r.bizId === S.currentBizId()) &&
      ((r.type === 'task' && !DONE_TASK.includes(r.data.status)) || (r.type === 'initiative' && !CLOSED_INIT.includes(r.data.status)) ||
        (r.type === 'customer' && r.data.nextDate && !['成約', '失注'].includes(r.data.stage))));
  };
  const dueOf = (r) => (r.type === 'customer' ? r.data.nextDate : r.data.due) || '';
  const sortByDue = (a, b) => (dueOf(a) || '9999') < (dueOf(b) || '9999') ? -1 : (dueOf(a) || '9999') > (dueOf(b) || '9999') ? 1 : 0;
  T.summarize = (items) => {
    const t = today(), w = addDays(7);
    return {
      tasks: items.filter(r => r.type === 'task').length,
      inits: items.filter(r => r.type === 'initiative').length,
      customers: items.filter(r => r.type === 'customer').length,
      overdue: items.filter(r => dueOf(r) && dueOf(r) < t).length,
      today: items.filter(r => dueOf(r) === t).length,
      week: items.filter(r => dueOf(r) > t && dueOf(r) <= w).length,
    };
  };
  const itemRow = (r) => {
    const d = dueOf(r), t = today();
    const tone = d && d < t ? 'bad' : d === t ? 'warn' : '';
    return h('div.list-item',
      h('div.grow', h('div', UI.badge(r.type === 'task' ? 'タスク' : r.type === 'customer' ? '顧客対応' : '施策', r.type === 'initiative' ? 'info' : r.type === 'customer' ? 'warn' : ''), ' ', UI.recordLink(r.id)),
        h('div.small.muted', [S.businesses().length > 1 ? bizName(r.bizId) : null, r.type === 'customer' ? (r.data.nextAction || r.data.stage) : r.data.status].filter(Boolean).join('・'))),
      d ? UI.badge(d < t ? '期限切れ ' + d.slice(5) : d === t ? '今日' : '〆' + d.slice(5), tone) : h('span.small.muted', '期限なし'));
  };

  // ---------- Home: my work ----------
  T.myWorkCard = () => {
    const me = T.me(); if (!me) return null;
    const mine = T.work('all').filter(T.isMine).sort(sortByDue);
    const s = T.summarize(mine);
    const urgent = mine.filter(r => dueOf(r) && dueOf(r) <= addDays(7));
    const unassigned = T.work('all').filter(r => r.type === 'task' && !T.keyOf(r.data.owner)).length;
    return h('div.card.mywork', { style: { marginBottom: '14px' } },
      h('div.card-head', h('h2', { style: { margin: 0 } }, '👤 自分の今日の仕事'), h('a.small', { href: '#/team' }, 'チーム全体を見る →')),
      h('div.row', { style: { gap: '6px', margin: '8px 0' } },
        UI.badge('期限切れ ' + s.overdue, s.overdue ? 'bad' : ''), UI.badge('今日 ' + s.today, s.today ? 'warn' : ''), UI.badge('今週 ' + s.week, s.week ? 'info' : ''),
        h('span.small.muted', '担当中：タスク ' + s.tasks + '件・施策 ' + s.inits + '件')),
      urgent.length ? h('div.list', urgent.slice(0, 8).map(itemRow)) : h('p.small.muted', mine.length ? '今週が期限の仕事はありません。' : 'あなたが担当の仕事はまだありません。タスクや施策の「担当者」で自分を選ぶと、ここに表示されます。'),
      urgent.length > 8 ? h('a.small', { href: '#/team' }, 'ほか ' + (urgent.length - 8) + '件 →') : null,
      unassigned ? h('p.small', { style: { marginTop: '8px' } }, '担当者が決まっていないタスクが ' + unassigned + '件あります。', h('a', { href: '#/team' }, ' 割り当てる →')) : null,
      (() => { const r = M.Bench?.reminder(); return r ? h('div.sugg.info', { style: { marginTop: '8px', marginBottom: 0 } }, '📊 競合ベンチマークを記録しましょう（' + (r.last ? '前回：' + r.last + '、1か月以上たちました' : 'まだ記録がありません') + '）', h('a', { href: '#/benchmark', style: { marginLeft: '6px' } }, '記録する →')) : null; })());
  };

  // ---------- Team page ----------
  M.route('team', () => {
    const st = M.page._team = M.page._team || { scope: 'all', open: null };
    const items = T.work(st.scope);
    const ms = T.members();
    // shown by name; the e-mail only while the person has no registered name
    const groups = ms.map(m => ({ key: m.email, member: true, label: T.nameOf(m.email) + (m.email === T.me() ? '（自分）' : ''), sub: String(m.name || '').trim() ? '' : m.email, role: m.role, items: items.filter(r => T.keyOf(r.data.owner) === m.email) }));
    const others = {};
    items.forEach(r => { const k = T.keyOf(r.data.owner); if (k && !ms.some(m => m.email === k)) (others[k] = others[k] || []).push(r); });
    Object.entries(others).forEach(([k, list]) => groups.push({ key: k, label: T.label(k), sub: 'メンバー外', items: list }));
    groups.push({ key: '', label: '未割り当て', sub: '担当者が決まっていない', items: items.filter(r => !T.keyOf(r.data.owner)) });
    groups.forEach(g => { g.items.sort(sortByDue); g.s = T.summarize(g.items); });

    const scopeBtn = (v, l) => h('button.btn.sm' + (st.scope === v ? '.primary' : ''), { on: { click: () => { st.scope = v; M.render(); } } }, l);
    const chart = M.Charts.hbar(groups.filter(g => g.items.length || g.key).map(g => ({ label: g.label, value: g.items.length, color: g.s.overdue ? '#DC2626' : null })), { fmt: v => v + '件' });
    const card = (g) => {
      const open = st.open === g.key;
      return h('div.card.team-card' + (g.s.overdue ? '.has-overdue' : ''),
        h('div.row', { style: { justifyContent: 'space-between', gap: '8px' } },
          h('div', h('b', g.label), ' ', g.role ? UI.badge(g.role === 'admin' ? '管理者' : 'メンバー', g.role === 'admin' ? 'info' : '') : null,
            g.member && T.canEditName(g.key) ? h('button.btn.sm.ghost', { title: g.key === T.me() ? 'あなたの名前を登録・変更' : 'この人の名前を登録・変更', on: { click: () => M.Cloud.editName(g.key) } }, '✎ 名前') : null,
            g.sub ? h('div.small.muted', g.sub) : null),
          h('div.team-num', h('b', g.items.length), h('span.small', '件'))),
        h('div.row', { style: { gap: '6px', marginTop: '8px' } },
          UI.badge('期限切れ ' + g.s.overdue, g.s.overdue ? 'bad' : ''), UI.badge('今日 ' + g.s.today, g.s.today ? 'warn' : ''), UI.badge('今週 ' + g.s.week, g.s.week ? 'info' : ''),
          h('span.small.muted', 'タスク ' + g.s.tasks + '・施策 ' + g.s.inits)),
        g.items.length ? h('div', { style: { marginTop: '8px' } },
          h('div.list', (open ? g.items : g.items.slice(0, 4)).map(itemRow)),
          g.items.length > 4 ? h('button.btn.sm.ghost', { on: { click: () => { st.open = open ? null : g.key; M.render(); } } }, open ? '閉じる' : 'すべて表示（' + g.items.length + '件）') : null)
          : h('p.small.muted', { style: { marginTop: '8px' } }, '担当中の仕事はありません。'));
    };
    const solo = !M.Cloud?.enabled();
    return h('div', UI.pageHead('チームの仕事', 'メンバーごとの担当タスク・施策と期限です。完了・中止・保留のものは含みません。', [scopeBtn('all', 'すべての事業'), S.currentBiz() ? scopeBtn('biz', '選択中の事業だけ') : null]),
      solo ? h('div.sugg.info', '今はあなた1人で使っています。「設定 → チーム（組織）でデータを共有」で組織を作るかメンバーに加わると、全員の仕事がここに並びます。') : T.nameNotice(),
      h('div.grid.g4', UI.stat('担当中の仕事', items.length + '件'), UI.stat('期限切れ', T.summarize(items).overdue + '件'), UI.stat('今週が期限', T.summarize(items).week + T.summarize(items).today + '件'), UI.stat('未割り当て', groups[groups.length - 1].items.length + '件')),
      h('div.card', { style: { marginTop: '14px' } }, h('h3', '仕事量（担当中の件数）'), chart, h('p.small.muted', '赤いバー＝期限切れの仕事がある人。多い人から少ない人へ割り当て直すときの目安にしてください。')),
      h('div.team-grid', { style: { marginTop: '14px' } }, groups.filter(g => g.items.length || g.key).map(card)));
  });

  // ---------- Marketing map (体系図) ----------
  const PHASES = [
    { t: '事業・目標設定', icon: '🎯', st: [0], pages: ['business'] },
    { group: 'RESEARCH', st: [1] }, { group: 'ANALYSIS', st: [2] }, { group: 'STRATEGY', st: [3] }, { group: 'DESIGN', st: [4] },
    { group: 'OPERATION', st: [5, 6, 7], extra: ['tasks', 'calendar', 'customers', 'pl', 'cashflow', 'breakeven'] }, { group: 'IMPROVEMENT', st: [8, 9, 10] }, { group: 'KNOWLEDGE', st: [11] },
  ];
  const countFor = (route) => {
    if (!S.currentBiz()) return 0;
    return Object.entries(M.ENTITIES || {}).filter(([t, d]) => (d.route || t) === route).reduce((a, [t]) => a + S.list(t).length, 0);
  };
  T.mapView = (ps) => {
    const st = ps?.st || [];
    const cols = PHASES.map((p, i) => {
      const g = p.group ? M.NAV.find(x => x.group === p.group) : null;
      const pages = g ? [...g.items.map(([r]) => r), ...(p.extra || [])] : p.pages;
      const done = S.currentBiz() && p.st.every(k => st[k]);
      const cur = S.currentBiz() && p.st.includes(ps.cur);
      return h('div.map-col' + (done ? '.done' : '') + (cur ? '.cur' : ''),
        h('div.map-head', h('span.map-num', i + 1), h('span', (g ? g.icon + ' ' + g.jp : p.icon + ' ' + p.t)), done ? h('span.map-check', '✓') : cur ? h('span.map-now', '今ここ') : null),
        h('div.map-nodes', pages.filter(r => M.ROUTE_LABEL[r]).map(r => {
          const n = countFor(r); const filled = S.currentBiz() && (n > 0 || S.hasDoc(r));
          return h('a.map-node' + (filled ? '.filled' : ''), { href: '#/' + r }, h('span', M.ROUTE_LABEL[r]), n ? h('span.map-cnt', n) : filled ? h('span.map-cnt', '✓') : null);
        })));
    });
    return h('div.card.map-card',
      h('div.map-grid', cols.map((c, i) => [c, i < cols.length - 1 ? h('div.map-arrow', { 'aria-hidden': 'true' }, '→') : null])),
      h('div.map-cycle', '↺ 検証・改善で分かったことを「リサーチ」に戻して、次のサイクルへ'),
      h('div.legend', h('span', h('i', { style: { background: 'var(--primary)' } }), '入力済みのページ（数字＝登録件数）'), h('span', h('i', { style: { background: 'var(--accent)' } }), '今の工程'), h('span', h('i', { style: { background: 'var(--ok)' } }), '完了の目安を満たした工程')));
  };
})(window.MOS);
