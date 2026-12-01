/* Marketing OS — Google login required to use the app.
   - Who may log in is decided by Google: only the accounts registered as test users of the
     Google Cloud project "marketing-os-sync" (OAuth consent screen: Testing) can sign in.
   - Each account gets its own database in the browser, so on a shared device people never see each other's data.
     The first account that logs in on a device keeps the data that was already there.
   - This is a login screen in the browser, not server-side protection: the data itself lives in each person's
     browser and (when sync is on) in their own Google Drive. */
'use strict';
(function (M) {
  const { h } = M;
  const A = M.Auth = {};
  const KEY = 'mos-user', OWNER = 'mos-db-owner';
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } }, del: (k) => { try { localStorage.removeItem(k); } catch (e) { } } };

  A.current = () => { try { return JSON.parse(ls.get(KEY) || 'null'); } catch (e) { return null; } };
  // tests (own database) and a file opened directly (no web address for Google) skip the login screen
  A.required = () => !window.MOS_DB_NAME && location.protocol !== 'file:';
  A.hash = (s) => { let x = 5381; s = String(s).toLowerCase(); for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return (x >>> 0).toString(36); };
  // pure: which database an account uses on a device whose existing data belongs to `owner`
  A.dbNameFor = (email, owner) => (owner && owner.toLowerCase() === String(email).toLowerCase() ? 'marketing-os' : 'marketing-os-u-' + A.hash(email));
  A.owner = () => ls.get(OWNER);
  A.setOwner = (email) => ls.set(OWNER, email);
  A.dbName = (u) => A.dbNameFor(u.email, A.owner());
  // first login on a device: the data already in this browser belongs to whom? (asked once, only when there is data)
  A.chooseDatabase = async (u) => {
    if (A.owner()) { M.setDatabase(A.dbName(u)); return; }
    M.setDatabase('marketing-os');
    await M.Store.load();
    const st = M.Store.state();
    const has = st.businesses.length > 0 || st.records.length > 0;
    const yes = !has || await M.confirm('この端末には、今までに入力したデータ（事業 ' + st.businesses.length + '件・データ ' + st.records.length + '件）があります。\n\nこのデータを「' + u.email + '」のデータとして使いますか？\n\n・使う → このアカウントで今までのデータが表示されます\n・使わない → このアカウントは空の状態から始まります（今までのデータは消えず、別のアカウントでログインしたときに選べます）', '使う', false, '使わない');
    if (yes) { A.setOwner(u.email); return; }
    M.setDatabase(A.dbNameFor(u.email, null));
  };

  A.login = async (btn, msg) => {
    try {
      if (btn) btn.disabled = true;
      const { token, info } = await M.Google.authorize([], { selectAccount: true, withInfo: true });
      if (!info?.email) throw new Error('Googleアカウントの情報を取得できませんでした。もう一度お試しください');
      ls.set(KEY, JSON.stringify({ email: info.email, name: info.name || '', picture: info.picture || '', at: new Date().toISOString() }));
      if (msg) msg.textContent = '';
      try { await M.Cloud?.signIn(token); } catch (e) { console.warn('team sign-in', e); } // team sharing (if any) starts after reload
      location.reload();
    } catch (e) {
      if (btn) btn.disabled = false;
      if (msg) msg.textContent = /access_denied|denied/i.test(e.message)
        ? 'このGoogleアカウントでは利用できません。利用するには、管理者にGmailアドレスの登録を依頼してください。'
        : e.message;
    }
  };
  A.logout = async () => {
    if (!await M.confirm('ログアウトしますか？\n・データはこの端末に残り、次にこのアカウントでログインすると表示されます\n・別のGoogleアカウントでログインすると、そのアカウントのデータ（別の保存場所）が表示されます', 'ログアウト')) return;
    try { await M.Store.flush(); } catch (e) { }
    M.Google.clear(); M.Cloud?.clearAuth(); ls.del(KEY);
    location.hash = '#/home'; location.reload();
  };

  A.showLogin = () => {
    document.body.classList.add('login-mode');
    const msg = h('p.small', { style: { color: 'var(--bad)', minHeight: '1.6em', margin: '10px 0 0' } });
    const btn = h('button.btn.primary.login-btn', { disabled: true, on: { click: () => A.login(btn, msg) } },
      h('span.g-mark', 'G'), 'Googleでログイン');
    M.Google.loadGIS().then(() => { btn.disabled = false; }).catch(e => { msg.textContent = e.message + '（インターネットにつないでから開き直してください）'; });
    const box = h('div.login-screen',
      h('div.login-card',
        h('div.login-logo', 'M'),
        h('h1', 'Marketing OS'),
        h('p.sub', 'マーケティングを、感覚ではなく仕組みで回す。'),
        btn, msg,
        h('ul.small.login-notes',
          h('li', '招待制です。組織の管理者から招待されたGoogleアカウントで使えます。'),
          h('li', 'データはアカウントごとに分かれて保存されます。同じ端末でも、別のアカウントのデータは見えません。'),
          h('li', 'Googleの画面で「このアプリは確認されていません」と出たら「続行」を押してください。')),
        h('p.small', { style: { marginTop: '10px' } }, h('a', { href: 'privacy.html', target: '_blank', rel: 'noopener' }, 'プライバシーポリシー'))));
    document.body.appendChild(box);
  };

  // full-screen message instead of the app (e.g. "not invited"); buttons: [[label, fn, primary?]]
  A.showMessage = (title, text, buttons = []) => {
    document.body.classList.add('login-mode');
    document.querySelector('.login-screen')?.remove();
    const u = A.current();
    document.body.appendChild(h('div.login-screen', h('div.login-card',
      h('div.login-logo', 'M'), h('h1', { style: { fontSize: '20px' } }, title),
      h('p', { style: { textAlign: 'left', whiteSpace: 'pre-wrap' } }, text),
      u ? h('p.small.muted', 'ログイン中：' + u.email) : null,
      h('div', { style: { display: 'grid', gap: '8px', marginTop: '14px' } }, buttons.map(([label, fn, primary]) => h('button.btn' + (primary ? '.primary' : ''), { style: { justifyContent: 'center' }, on: { click: fn } }, label))))));
  };
  // sign out without asking (used on the "not invited" screen)
  A.logoutNow = () => { M.Google.clear(); M.Cloud?.clearAuth(); ls.del(KEY); location.hash = '#/home'; location.reload(); };

  // account card for Settings / the profile button
  A.accountBody = () => {
    const u = A.current(); if (!u) return h('p.small', 'ログインしていません（ファイルを直接開いた状態）。');
    // team mode: the name registered in the organization (what the other members see)
    const team = !!(M.Cloud?.enabled() && M.Cloud.editName && M.Team);
    const shown = (team ? M.Team.nameOf(u.email) : u.name) || u.email;
    return h('div',
      h('div.row', { style: { gap: '12px' } },
        u.picture ? h('img', { src: u.picture, alt: '', referrerpolicy: 'no-referrer', style: { width: '44px', height: '44px', borderRadius: '50%' } }) : h('span.avatar', shown.slice(0, 1)),
        h('div', h('b', shown), h('div.small.muted', u.email)),
        team ? h('button.btn.sm', { title: '組織のメンバーに表示される名前を登録・変更', on: { click: () => M.Cloud.editName(u.email) } }, '✎ 名前') : null),
      team && M.Team.needsName() ? h('p.small', { style: { margin: '8px 0 0', color: 'var(--primary)' } }, 'あなたの名前を登録してください。担当者やチームの画面で、メールアドレスの代わりに表示されます。') : null,
      h('div.row', { style: { marginTop: '12px' } }, h('button.btn', { on: { click: () => A.logout() } }, 'ログアウト（別のアカウントに切り替え）')),
      h('p.small.muted', { style: { marginTop: '8px' } }, 'ドライブ同期・Googleカレンダー・ToDo・Gmailとの連動も、このアカウントで行います。別のアカウントで連動するときは、ログアウトしてそのアカウントでログインし直してください。'));
  };
})(window.MOS);
