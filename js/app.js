/* Marketing OS — app shell: sidebar, topbar, render loop, boot */
'use strict';
(function (M) {
  const { h, U, Store: S, UI } = M;

  M.applyTheme = () => {
    const t = S.settings().theme || 'light';
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    document.body.classList.toggle('nav-collapsed', !!S.settings().navCollapsed);
  };

  const ROUTE_TYPE = { persona: 'persona', product: 'product', channel: 'channel', appeal: 'appeal', content: 'content', kpi: 'kpi', initiatives: 'initiative', tasks: 'task', budget: 'budget', issues: 'issue', hypotheses: 'hypothesis', experiments: 'experiment', improvements: 'improvement', knowledge: 'knowledge', ideas: 'idea' };
  M.RESEARCH_TYPES.forEach(t => { ROUTE_TYPE[t] = t; });
  const countFor = (route) => { if (!ROUTE_TYPE[route] || !S.currentBizId()) return null; return S.list(ROUTE_TYPE[route]).length || null; };

  // Sidebar: grouped by the 6 questions of the strategy map (M.NAV_MENU). Accordion = only one group open at a time (less to scan).
  M._navOpen = undefined;
  function renderSidebar() {
    const el = document.getElementById('sidebar');
    const cur = M.parseHash().name;
    const accordion = S.settings().navAccordion !== false;
    const curGroup = (M.navGroupOf(cur) || {}).group;
    if (M._navRoute !== cur) { M._navRoute = cur; if (curGroup) M._navOpen = curGroup; }
    const closed = S.settings().navClosed || {};
    const isOpen = (g) => accordion ? M._navOpen === g.group : !closed[g.group];
    el.innerHTML = '';
    el.appendChild(h('div.brand', h('div.logo', 'M'), h('div', 'Marketing OS', h('small', '感覚ではなく仕組みで回す'))));
    const favs = S.currentBizId() ? S.listAll().filter(r => r.fav) : [];
    if (favs.length) el.appendChild(h('div.nav-group', h('div.nav-group-head', h('span', '★ お気に入り')), h('div.nav-items', favs.slice(0, 8).map(r => h('a.nav-item', { href: 'javascript:void 0', on: { click: () => UI.openRecord(r.id) } }, h('span', U.truncate(S.titleOf(r), 18)))))));
    const st = S.currentBiz() && M.phaseStatus ? M.phaseStatus().st : [];
    const GROUP_PHASES = { IMPROVEMENT: [8, 9, 10], KNOWLEDGE: [11] }; // old 12-step checks that still fit a menu group
    let qDone = [];
    try { if (S.currentBiz() && M.StrategyMap?.progress) qDone = M.StrategyMap.progress().steps.map(s => s.status === 'done'); } catch (e) { qDone = []; }
    M.NAV_MENU.forEach(g => {
      if (g.section) el.appendChild(h('div.nav-section', g.section));
      else if (g.divider) el.appendChild(h('div.nav-section', { 'aria-hidden': 'true' }));
      if (g.direct) { // a single page (戦略マップ): a plain link at the top level
        const [r, l] = g.items[0];
        el.appendChild(h('div.nav-group' + (cur === r ? '.current' : ''), h('a.nav-group-head', { href: '#/' + r, 'aria-current': cur === r ? 'page' : null, on: { click: () => el.classList.remove('open') } },
          h('span.ng-title', h('span.ng-icon', g.icon || ''), h('span', l)))));
        return;
      }
      const open = isOpen(g);
      const done = g.q ? qDone[g.q - 1] : GROUP_PHASES[g.group] && st.length && GROUP_PHASES[g.group].every(i => st[i]);
      const grp = h('div.nav-group' + (open ? '' : '.closed') + (g.group === curGroup ? '.current' : ''));
      grp.appendChild(h('button.nav-group-head', { 'aria-expanded': String(open), title: g.q ? '戦略マップの質問 ' + M.navTitle(g, true) + '「' + g.ask + '」に答えるページ' : '', on: { click: () => {
        if (accordion) { M._navOpen = open ? null : g.group; renderSidebar(); }
        else { closed[g.group] = !closed[g.group]; S.setSetting('navClosed', closed); grp.classList.toggle('closed'); }
      } } },
        h('span.ng-title', g.q ? h('span.ng-step', g.q) : h('span.ng-icon', g.icon || ''), h('span', g.jp)),
        h('span.row', { style: { gap: '4px' } }, done ? h('span.ng-done', { title: g.q ? '戦略マップのこの質問は完了しています' : 'この工程は完了の目安を満たしています' }, '✓') : null, open ? null : h('span.ng-count', g.items.length), h('span.chev', '▾'))));
      grp.appendChild(h('div.nav-items', g.items.map(([r, l]) => { const c = countFor(r); return h('a.nav-item' + (cur === r ? '.active' : ''), { href: '#/' + r, 'aria-current': cur === r ? 'page' : null, on: { click: () => el.classList.remove('open') } }, h('span', l), c ? h('span.cnt', c) : null); })));
      el.appendChild(grp);
    });
    el.appendChild(h('div.nav-foot', h('button.btn.sm.ghost', { on: { click: () => { S.setSetting('navAccordion', !accordion); M._navOpen = curGroup; renderSidebar(); } } }, accordion ? 'すべてのメニューを開く' : '選択中のメニューだけ開く')));
  }

  // Pages that answer one of the strategy map's 6 questions: "② 誰に「お客様は誰か」に答えるページ ← 戦略マップへ" (top)
  // and ← previous question / next question → (bottom). Other pages keep the 12-step guide below.
  function questionBar(name, where) {
    const g = M.navGroupOf(name); if (!g || !g.q) return null;
    if (where === 'top') return h('a.flow-crumb', { href: '#/flow', title: '戦略マップを開く' }, h('span.fc-step', { style: { whiteSpace: 'nowrap', flexShrink: '0' } }, M.navTitle(g, true)), h('span', '「' + g.ask + '」に答えるページ　', h('span.muted', '← 戦略マップへ')));
    if (!S.currentBiz()) return null;
    const qs = M.NAV_MENU.filter(x => x.q), prev = qs.find(x => x.q === g.q - 1), next = qs.find(x => x.q === g.q + 1);
    return h('div.flow-next.no-print',
      prev ? h('a.btn', { href: '#/' + prev.items[0][0] }, '← ' + M.navTitle(prev)) : h('span'),
      h('a.small', { href: '#/flow' }, '戦略マップを見る'),
      next ? h('a.btn.primary', { href: '#/' + next.items[0][0] }, '次は ' + M.navTitle(next) + ' →') : h('a.btn.primary', { href: '#/flow' }, '戦略マップに戻る →'));
  }

  // "where am I in the marketing flow" bar (top) and next-step navigation (bottom)
  function flowBar(name, where) {
    const qb = questionBar(name, where); if (qb || M.navGroupOf(name)?.q) return qb;
    const i = M.FLOW_OF[name]; if (i == null || !S.currentBiz()) return null;
    const s = M.FLOW[i], prev = M.FLOW[i - 1], next = M.FLOW[i + 1];
    if (where === 'top') return h('a.flow-crumb', { href: '#/flow?more=1', title: 'マーケティングの進め方を見る' }, h('span.fc-step', 'STEP ' + s.n + ' / 12'), s.icon + ' ' + s.title);
    return h('div.flow-next.no-print',
      prev ? h('a.btn', { href: '#/' + prev.pages[0] }, '← STEP ' + prev.n + ' ' + prev.title) : h('span'),
      h('a.small', { href: '#/flow?more=1' }, '進め方の全体を見る'),
      next ? h('a.btn.primary', { href: '#/' + next.pages[0] }, '次は STEP ' + next.n + '：' + next.title + ' →') : h('a.btn.primary', { href: '#/' + M.FLOW[0].pages[0] }, '最初に戻って次のサイクルへ →'));
  }

  // notifications = high-priority suggestions (bad/warn) for the current business
  M.notifications = () => S.currentBiz() ? M.suggestions().filter(s => s.level !== 'info') : [];

  function renderTopbar() {
    const el = document.getElementById('topbar');
    el.innerHTML = '';
    const bizs = S.businesses();
    const sel = h('select', { style: { width: 'auto', maxWidth: '260px' }, 'aria-label': '事業切り替え' },
      bizs.length ? bizs.map(b => h('option', { value: b.id, selected: b.id === S.currentBizId() }, (b.data.isSample ? '🧪 ' : '') + (b.data.name || '名称未設定'))) : h('option', { value: '' }, '事業が未登録'),
      h('option', { value: '__new' }, '＋ 新しい事業を追加…'));
    sel.addEventListener('change', async () => {
      if (sel.value === '__new') { const n = await M.prompt('新しい事業', '事業名'); if (n) S.createBiz({ name: n }); M.render(); return; }
      S.setCurrentBiz(sel.value); M.toast('「' + S.currentBiz().data.name + '」に切り替えました');
    });
    const search = h('input', { type: 'search', placeholder: '全体検索（Ctrl+K）', style: { maxWidth: '240px' }, id: 'global-search', 'aria-label': '全体検索' });
    search.addEventListener('keydown', (e) => { if (e.key === 'Enter' && search.value.trim()) globalSearch(search.value.trim()); });
    const status = h('span.small.muted', { id: 'save-status', role: 'status' });
    const mode = S.currentBiz()?.data.mode;
    const notes = M.notifications();
    const bell = h('button.btn.ghost.icon-btn', { title: '通知', 'aria-label': '通知 ' + notes.length + '件', on: { click: () => showNotifications(notes) } }, '🔔', notes.length ? h('span.dot', notes.length) : null);
    const acct = M.Auth?.current();
    const user = (M.Cloud?.enabled() && M.Team?.myMember?.()?.name) || S.settings().userName || acct?.name || '';
    const prof = h('button.btn.ghost.icon-btn', { title: acct ? 'アカウント：' + acct.email : 'プロフィール', on: { click: async () => {
      if (acct) return M.modal({ kind: 'dialog', title: 'アカウント', body: M.Auth.accountBody() });
      const n = await M.prompt('プロフィール', '表示名（このPC内のみ）', user); if (n !== null) { S.setSetting('userName', n); M.render(); }
    } } }, acct?.picture ? h('img.avatar', { src: acct.picture, alt: '', referrerpolicy: 'no-referrer' }) : h('span.avatar', (user || acct?.email || 'U').slice(0, 1)));
    el.append(...[
      h('button.btn.ghost.icon-btn.menu-btn', { 'aria-label': 'メニュー', on: { click: () => document.getElementById('sidebar').classList.toggle('open') } }, '☰'),
      h('button.btn.ghost.icon-btn.collapse-btn', { title: 'サイドバーの開閉', 'aria-label': 'サイドバーの開閉', on: { click: () => { S.setSetting('navCollapsed', !S.settings().navCollapsed); M.applyTheme(); } } }, '⇤'),
      sel, mode ? h('span.topbar-mode', UI.badge(mode === 'operate' ? '運用改善モード' : '戦略構築モード', 'info')) : null,
      h('span.spacer'), search, status, M.Sync?.topbarButton(),
      // on phones only the 📖 icon shows (css: .topbar .gl-label), so the bar takes less room
      h('button.btn.sm.gl-btn', { title: '用語をすぐに調べる', 'aria-label': '用語集', on: { click: () => glossaryQuick() } }, '📖', h('span.gl-label', ' 用語')),
      bell, prof].filter(Boolean));
    updateSaveStatus();
  }
  function showNotifications(notes) {
    M.modal({ kind: 'dialog', title: '通知（' + notes.length + '件）', body: notes.length ? h('div', notes.map(s => h('div.sugg' + (s.level === 'bad' ? '.bad' : ''), h('b', s.text), h('div.why', s.why), h('a.small', { href: s.link, on: { click: () => document.querySelector('.modal-back')?.remove() } }, s.linkLabel + ' →')))) : h('p.muted', '対応が必要な通知はありません。') });
  }
  function glossaryQuick() {
    const q = h('input', { type: 'search', placeholder: '例：CVR、インサイト、LTV' });
    const out = h('div', { style: { marginTop: '8px' } });
    const draw = () => { const kw = q.value.trim().toLowerCase(); const all = [...M.GLOSSARY, ...S.list('term').map(r => [r.data.title, r.data.body])]; const hits = all.filter(([t, d]) => !kw || (t + d).toLowerCase().includes(kw)); out.innerHTML = ''; out.append(...hits.slice(0, 30).map(([t, d]) => h('p.small', h('b', t), '：' + d))); if (!hits.length) out.append(h('p.muted', '見つかりません')); };
    q.addEventListener('input', draw); draw();
    M.modal({ kind: 'dialog', title: '用語集', body: h('div', q, out) }); setTimeout(() => q.focus(), 30);
  }
  function updateSaveStatus() {
    const el = document.getElementById('save-status'); if (!el) return;
    const s = S.saveStatus();
    el.textContent = s === 'saving' || s === 'pending' ? '保存中…' : s === 'error' ? '⚠ 保存エラー' : '✓ 保存済み';
    el.style.color = s === 'error' ? 'var(--bad)' : '';
    el.classList.toggle('err', s === 'error'); // phones hide the label except when saving failed
  }

  function globalSearch(q) {
    const kw = q.toLowerCase();
    const hits = S.listAll().filter(r => r.type !== 'actual' && JSON.stringify(r.data).toLowerCase().includes(kw));
    const pages = Object.entries(M.ROUTE_LABEL).filter(([, l]) => l.toLowerCase().includes(kw));
    const terms = M.GLOSSARY.filter(([t, d]) => (t + d).toLowerCase().includes(kw));
    const close = () => document.querySelector('.modal-back')?.remove();
    M.modal({ kind: 'dialog', title: '「' + q + '」の検索結果', body: h('div',
      pages.length ? h('div', h('h3', 'ページ'), pages.map(([r, l]) => h('div', h('a', { href: '#/' + r, on: { click: close } }, l)))) : null,
      h('h3', { style: { marginTop: '10px' } }, '登録データ（' + hits.length + '件）'),
      hits.length ? h('div.list', hits.slice(0, 60).map(r => h('div.list-item', UI.recordLink(r.id)))) : h('p.muted', '該当なし'),
      terms.length ? h('div', h('h3', { style: { marginTop: '10px' } }, '用語集'), terms.map(([t, d]) => h('p.small', h('b', t), '：' + d))) : null) });
  }

  // Save button for pages you type into directly (analysis sheets, business settings, …). They also save automatically;
  // the button makes it explicit: commit the field being typed in, write to the device now, and send to the organization.
  const EDITABLE = 'textarea, input:not([type=search]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=hidden]), [contenteditable="true"]';
  function renderSaveBar(view) {
    document.getElementById('save-bar')?.remove();
    if (!view || !view.querySelector(EDITABLE)) return;
    const label = h('span.save-bar-state');
    const btn = h('button.btn.primary.save-bar-btn', { type: 'button', on: { click: async () => {
      const a = document.activeElement; if (a && a.matches?.(EDITABLE)) { a.dispatchEvent(new Event('change', { bubbles: true })); a.blur(); }
      btn.disabled = true;
      try {
        await S.flush();
        if (M.Cloud?.enabled()) await M.Cloud.sync();
        M.toast(S.saveStatus() === 'error' ? '保存できませんでした。もう一度押してください' : (M.Cloud?.enabled() ? '保存しました（組織にも送りました）' : '保存しました'));
      } catch (e) { M.toast('保存できませんでした：' + (e.message || e), 5000); }
      finally { btn.disabled = false; showState(); }
    } } }, '💾 保存');
    const showState = () => { const s = S.saveStatus(); label.textContent = s === 'saving' || s === 'pending' ? '保存中…' : s === 'error' ? '⚠ 保存エラー' : '✓ 自動保存済み'; label.classList.toggle('err', s === 'error'); };
    showState();
    document.body.appendChild(h('div.save-bar.no-print', { id: 'save-bar' }, label, btn));
  }
  M.on('save-status', () => { const l = document.querySelector('#save-bar .save-bar-state'); if (!l) return; const s = S.saveStatus(); l.textContent = s === 'saving' || s === 'pending' ? '保存中…' : s === 'error' ? '⚠ 保存エラー' : '✓ 自動保存済み'; l.classList.toggle('err', s === 'error'); });

  const NEEDS_BIZ = (name) => !['home', 'flow', 'team', 'settings', 'learn', 'glossary', 'integrations'].includes(name);
  M.render = () => {
    if (!S.ready) return;
    const { name } = M.parseHash();
    const main = document.getElementById('main');
    const scroll = M._lastRoute === name ? window.scrollY : 0;
    renderSidebar(); renderTopbar();
    main.innerHTML = '';
    let view;
    try {
      if (NEEDS_BIZ(name) && !S.currentBiz() && name !== 'business') view = h('div.card', UI.empty('先に事業を登録してください。', 'ホームで事業を作成', () => M.go('#/home')));
      else if (M.routes[name]) view = M.routes[name]();
      else view = h('div.card', UI.empty('ページが見つかりません。', 'ホームへ', () => M.go('#/home')));
    } catch (e) {
      console.error(e);
      view = h('div.card', h('h2', '表示中にエラーが発生しました'), // tests.js looks for this heading

        h('p', '入力済みのデータは保存されています。ページを再読み込みするか、別のページを開いてからもう一度お試しください。'),
        h('div.row', h('button.btn.primary', { on: { click: () => location.reload() } }, '再読み込み'), h('a.btn', { href: '#/home' }, 'ホームへ')),
        h('p.small.muted', { style: { marginTop: '10px' } }, '何度も起きる場合は、設定からバックアップを保存し、下の「詳しい情報」を管理者に伝えてください。'),
        h('details.small', h('summary', '詳しい情報（管理者向け）'), h('pre.small', { style: { whiteSpace: 'pre-wrap' } }, String(e && e.stack || e))));
    }
    const top = flowBar(name, 'top'), bottom = flowBar(name, 'bottom');
    // accounts that logged in before team sharing existed: one Google sign-in to check for an organization
    if (M.Cloud && M.Auth?.current() && !M.Cloud.signedIn() && !M._cloudNoticeHidden && !window.MOS_DB_NAME) {
      const box = h('div.sugg.info.no-print', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
        h('span', { style: { flex: '1 1 220px' } }, 'チーム（組織）でのデータ共有を確認するため、Googleにもう一度ログインしてください。'),
        h('button.btn.sm.primary', { on: { click: () => M.Cloud.connectTap().then(() => { if (M.Cloud.signedIn()) { M._cloudNoticeHidden = true; M.render(); } }) } }, 'Googleにログイン'),
        h('button.btn.sm.ghost', { on: { click: () => { M._cloudNoticeHidden = true; box.remove(); } } }, 'あとで'));
      main.appendChild(box);
    }
    if (top) main.appendChild(top);
    main.appendChild(view);
    if (bottom) main.appendChild(bottom);
    renderSaveBar(view);
    document.title = (M.ROUTE_LABEL[name] ? M.ROUTE_LABEL[name] + ' | ' : '') + 'Marketing OS';
    window.scrollTo(0, scroll);
    M._lastRoute = name;
  };

  const softRender = U.debounce(() => { if (!document.querySelector('.modal-back')) M.render(); else renderSidebar(); }, 120);
  M.on('data', softRender);
  M.on('biz-changed', () => { M._lastRoute = null; M.render(); });
  M.on('save-status', updateSaveStatus);
  new MutationObserver(() => { if (!document.querySelector('.modal-back') && M._dirtyWhileModal) { M._dirtyWhileModal = false; M.render(); } }).observe(document.getElementById('modal-root'), { childList: true });
  M.on('data', () => { if (document.querySelector('.modal-back')) M._dirtyWhileModal = true; });

  // Phone menu: swipe it to the left to close (it follows the finger); tapping the dimmed area also closes it
  (function navGestures() {
    const sb = document.getElementById('sidebar');
    const back = h('div.nav-backdrop'); document.body.appendChild(back);
    const syncBack = () => back.classList.toggle('show', sb.classList.contains('open'));
    new MutationObserver(syncBack).observe(sb, { attributes: true, attributeFilter: ['class'] });
    back.addEventListener('click', () => sb.classList.remove('open'));
    let x0 = null, y0 = 0, dx = 0, t0 = 0, horiz = null;
    const start = (e) => { if (!sb.classList.contains('open') || e.touches.length !== 1) return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; t0 = Date.now(); horiz = null; };
    const move = (e) => {
      if (x0 == null) return;
      const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
      if (horiz == null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) horiz = Math.abs(mx) > Math.abs(my);
      if (!horiz) return; // vertical = normal menu scrolling
      dx = Math.min(0, mx);
      sb.style.transition = 'none'; sb.style.transform = 'translateX(' + dx + 'px)';
      back.style.opacity = String(Math.max(0, 1 + dx / sb.offsetWidth));
      if (e.cancelable) e.preventDefault();
    };
    const end = () => {
      if (x0 == null) return;
      x0 = null;
      const close = horiz && (dx < -sb.offsetWidth / 3 || (dx < -30 && Date.now() - t0 < 300)); // dragged a third, or a quick flick
      sb.style.transition = ''; sb.style.transform = ''; back.style.opacity = '';
      if (close) sb.classList.remove('open');
    };
    [sb, back].forEach(el => {
      el.addEventListener('touchstart', start, { passive: true });
      el.addEventListener('touchmove', move, { passive: false });
      el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
    });

    // open: swipe right from the left edge of the screen (the menu follows the finger)
    const phone = () => window.matchMedia('(max-width: 760px)').matches;
    let ex = null, ey = 0, edx = 0, et0 = 0, ehoriz = null;
    document.addEventListener('touchstart', (e) => {
      if (!phone() || sb.classList.contains('open') || e.touches.length !== 1 || document.querySelector('.modal-back')) return;
      if (e.touches[0].clientX > 48) return; // only near the left edge (Android keeps the very edge for its own "back" gesture)
      ex = e.touches[0].clientX; ey = e.touches[0].clientY; edx = 0; et0 = Date.now(); ehoriz = null;
    }, { passive: true });
    document.addEventListener('touchmove', (e) => {
      if (ex == null) return;
      const mx = e.touches[0].clientX - ex, my = e.touches[0].clientY - ey;
      if (ehoriz == null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) ehoriz = mx > Math.abs(my);
      if (!ehoriz) { if (ehoriz === false) ex = null; return; }
      edx = Math.max(0, Math.min(sb.offsetWidth, mx));
      sb.style.transition = 'none'; sb.style.transform = 'translateX(' + (edx - sb.offsetWidth) + 'px)';
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    const edgeEnd = () => {
      if (ex == null) return; ex = null;
      const open = ehoriz && (edx > sb.offsetWidth / 3 || (edx > 30 && Date.now() - et0 < 300));
      sb.style.transition = ''; sb.style.transform = '';
      if (open) sb.classList.add('open');
    };
    document.addEventListener('touchend', edgeEnd); document.addEventListener('touchcancel', edgeEnd);

    // a round menu button stays at the top-left after scrolling down (the top bar scrolls away on phones)
    const fab = h('button.nav-fab', { type: 'button', 'aria-label': 'メニューを開く', on: { click: () => sb.classList.toggle('open') } }, '☰');
    document.body.appendChild(fab);
    const showFab = () => fab.classList.toggle('show', phone() && window.scrollY > 70 && !sb.classList.contains('open'));
    window.addEventListener('scroll', showFab, { passive: true }); window.addEventListener('resize', showFab);
    new MutationObserver(showFab).observe(sb, { attributes: true, attributeFilter: ['class'] });
  })();

  // Moving to another page closes open dialogs. If an edit form in one has unsaved input, ask first;
  // "入力に戻る" puts the previous address back with replaceState (this does not fire hashchange, so no loop).
  let shownHash = location.hash, hashAsking = false;
  window.addEventListener('hashchange', async () => {
    if (hashAsking) return;
    const backs = [...document.querySelectorAll('.modal-back')];
    if (backs.length && M.formDirty && backs.some(b => M.formDirty(b))) {
      hashAsking = true;
      let ok = false;
      try { ok = await M.confirm('入力した内容が保存されていません。移動しますか？', '移動する', true, '入力に戻る'); } finally { hashAsking = false; }
      if (!ok) { history.replaceState(history.state, '', shownHash || (location.pathname + location.search)); return; }
    }
    document.querySelectorAll('.modal-back').forEach(b => b.remove());
    shownHash = location.hash;
    M.render();
  });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); document.getElementById('global-search')?.focus(); }
  });

  (async function boot() {
    const main = document.getElementById('main');
    // Google login is required (js/auth.js). Each account uses its own database on this device.
    if (M.Auth?.required()) {
      const u = M.Auth.current();
      if (!u) { M.Auth.showLogin(); return; }
      await M.Auth.chooseDatabase(u);
    }
    main.appendChild(h('div.empty', h('div.spinner'), '読み込み中…'));
    await S.load();
    if (S.settings().apiKey || S.settings().aiPanelOpen) { S.setSetting('apiKey', ''); S.setSetting('aiPanelOpen', false); } // AI features were removed
    M.applyTheme();
    // Installable app (PWA): offline cache + ask the browser to keep data (not auto-delete when space runs low)
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !window.MOS_DB_NAME) {
      // when a new version of the app takes over, reload once so the new screens show right away
      const hadController = !!navigator.serviceWorker.controller; let reloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloading) { reloading = true; S.flush().finally(() => location.reload()); } });
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
        reg.update().catch(() => { });
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => { }); });
      }).catch(e => console.warn('service worker', e));
    }
    if (navigator.storage?.persist) navigator.storage.persisted().then(p => p || navigator.storage.persist()).then(p => { M.storagePersisted = !!p; }).catch(() => { });
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); M.installPrompt = e; if (M.parseHash().name === 'settings') M.render(); });
    // invite only: someone who signed in with Google but is not a member of an organization does not get in
    if (M.Auth?.required() && M.Cloud && !(await M.Cloud.gate())) return;
    M.render();
    if (M.Sync && !window.MOS_DB_NAME) M.Sync.init(); // PC ⇄ phone sync through Google Drive (when connected)
    if (M.GApps && !window.MOS_DB_NAME) M.GApps.init(); // Google Calendar / ToDo / Gmail link (when connected)
    if (M.Cloud && !window.MOS_DB_NAME) M.Cloud.init(); // team data sharing (Firestore), when this account belongs to an organization
  })();
})(window.MOS);
