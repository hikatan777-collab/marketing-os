/* Marketing OS — Instagram numbers for the competitor benchmark, automatically.
   Instagram API with Facebook Login, "Business Discovery": through your own Instagram professional account
   (linked to a Facebook Page) the app reads public numbers of other business / creator accounts:
   followers, number of posts, likes and comments of the recent posts.
   - Login: Facebook login window (no server, so the access token lasts about 1–2 hours; kept only in this browser).
   - App: a Meta app in development mode (only people with a role in the app can use it; no app review needed). */
'use strict';
(function (M) {
  const { U, Store: S } = M;
  const IG = M.Instagram = {};
  IG.APP_ID = ''; // Meta app ID (public identifier) — set after the app is created in Meta for Developers
  const VER = 'v23.0';
  const GRAPH = 'https://graph.facebook.com/' + VER;
  const SCOPES = ['instagram_basic', 'pages_show_list', 'pages_read_engagement', 'business_management'];
  const KEY = 'mos-ig-token';
  const RECENT = 12; // recent posts used for the averages

  IG.configured = () => !!IG.APP_ID;
  const readTok = () => { try { const t = JSON.parse(localStorage.getItem(KEY) || 'null'); return t && t.exp > Date.now() + 60000 && t.user === (M.Auth?.current()?.email || '') ? t : null; } catch (e) { return null; } };
  const saveTok = (t) => { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch (e) { } };
  IG.clear = () => { try { localStorage.removeItem(KEY); } catch (e) { } };
  IG.redirectUri = () => location.origin + location.pathname.replace(/[^/]*$/, '') + 'ig-callback.html';

  // Facebook login in a small window (must start from a tap)
  IG.login = () => new Promise((res, rej) => {
    const state = Math.random().toString(36).slice(2);
    const url = 'https://www.facebook.com/' + VER + '/dialog/oauth?' + new URLSearchParams({ client_id: IG.APP_ID, redirect_uri: IG.redirectUri(), response_type: 'token', scope: SCOPES.join(','), state }).toString();
    const w = window.open(url, 'mos-ig-login', 'width=520,height=700');
    if (!w) return rej(new Error('ログイン画面を開けませんでした（ポップアップがブロックされた可能性があります）'));
    const done = (fn, v) => { window.removeEventListener('message', onMsg); clearInterval(timer); fn(v); };
    const onMsg = (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'mos-ig-token') return;
      if (e.data.state !== state) return done(rej, new Error('ログインの確認に失敗しました。もう一度お試しください'));
      if (!e.data.token) return done(rej, new Error('Facebookへのログインが完了しませんでした' + (e.data.error ? '（' + e.data.error + '）' : '')));
      const t = { token: e.data.token, exp: Date.now() + (e.data.expiresIn || 3600) * 1000, user: M.Auth?.current()?.email || '' };
      saveTok(t); done(res, t);
    };
    window.addEventListener('message', onMsg);
    const timer = setInterval(() => { if (w.closed) done(rej, new Error('ログイン画面が閉じられました')); }, 700);
  });

  async function graph(path, tok) {
    let r;
    try { r = await fetch(GRAPH + path + (path.includes('?') ? '&' : '?') + 'access_token=' + encodeURIComponent(tok.token)); }
    catch (e) { throw new Error('インターネットに接続できません'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) {
      if (r.status === 401 || j.error?.code === 190) { IG.clear(); throw Object.assign(new Error('Facebookへのログインの有効期限が切れました'), { auth: true }); }
      throw Object.assign(new Error(j.error?.error_user_msg || j.error?.message || ('通信に失敗しました（' + r.status + '）')), { code: j.error?.code, sub: j.error?.error_subcode });
    }
    return j;
  }
  // your Instagram professional account (via the Facebook Page it is linked to)
  async function myAccount(tok) {
    const cached = S.settings().igAccount;
    if (cached?.id) return cached;
    const r = await graph('/me/accounts?fields=name,instagram_business_account{id,username}&limit=100', tok);
    const page = (r.data || []).find(p => p.instagram_business_account);
    if (!page) throw new Error('Facebookページにつながったインスタグラムのビジネスアカウントが見つかりません。インスタのプロフィール編集で「ページ」をつないでから、もう一度お試しください');
    const acc = { id: page.instagram_business_account.id, username: page.instagram_business_account.username, page: page.name };
    S.setSetting('igAccount', acc);
    return acc;
  }
  // numbers from a profile + its recent posts (pure; used by tests)
  IG.summarize = (p) => {
    const media = (p.media?.data || []).slice(0, RECENT);
    const likes = media.map(m => m.like_count).filter(v => typeof v === 'number');
    const comments = media.map(m => m.comments_count).filter(v => typeof v === 'number');
    const avg = (a) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null);
    return { igFollowers: p.followers_count ?? null, igPosts: p.media_count ?? null, igAvgLikes: avg(likes), igAvgComments: avg(comments) };
  };
  const FIELDS = 'username,followers_count,media_count,media.limit(' + RECENT + '){like_count,comments_count,timestamp}';
  const clean = (u) => String(u || '').replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/[/?#].*$/, '').trim();

  // fetch every registered target that has an Instagram user name, and record today's numbers
  IG.fetchAll = async () => {
    let tok = readTok();
    if (!tok) tok = await IG.login();
    const acc = await myAccount(tok);
    const targets = S.list('bench').filter(t => clean(t.data.igUsername));
    const results = [];
    for (const t of targets) {
      const u = clean(t.data.igUsername);
      try {
        const p = u.toLowerCase() === String(acc.username).toLowerCase()
          ? await graph('/' + acc.id + '?fields=' + FIELDS, tok)
          : (await graph('/' + acc.id + '?fields=' + encodeURIComponent('business_discovery.username(' + u + '){' + FIELDS + '}'), tok)).business_discovery;
        const nums = IG.summarize(p || {});
        const today = U.today();
        const ex = S.list('benchsnap').find(s => (s.data.target || [])[0] === t.id && s.data.date === today);
        const data = Object.assign({}, nums, { note: ((ex?.data.note || '') + ' インスタは自動取得').trim() });
        Object.keys(data).forEach(k => data[k] == null && delete data[k]);
        if (ex) S.update(ex.id, data); else S.create('benchsnap', Object.assign({ target: [t.id], date: today }, data), { silent: true });
        results.push({ name: S.titleOf(t), ok: true, nums });
      } catch (e) {
        if (e.auth) throw e;
        const why = e.code === 110 || /business|professional|not.*found|Invalid user id/i.test(e.message) ? 'ビジネス／クリエイターアカウントではないか、ユーザー名が違う可能性があります' : e.message;
        results.push({ name: S.titleOf(t), ok: false, why });
      }
    }
    return { account: acc, results };
  };

  // button action on the benchmark page
  IG.run = async () => {
    if (!IG.configured()) return M.toast('インスタグラム連携の準備がまだ完了していません', 4000);
    if (!S.list('bench').some(t => clean(t.data.igUsername))) return M.toast('ベンチマーク対象に「インスタグラムのユーザー名」を入れてください', 4000);
    try {
      M.toast('インスタグラムから取得しています…', 2000);
      const { account, results } = await IG.fetchAll();
      const ok = results.filter(r => r.ok), ng = results.filter(r => !r.ok);
      M.modal({ kind: 'dialog', title: 'インスタグラムから取得しました', body: M.h('div',
        M.h('p.small.muted', '取得に使った自社アカウント：@' + account.username + '（' + account.page + '）'),
        ok.length ? M.h('div', M.h('b', '取得できた（' + ok.length + '件）'), ok.map(r => M.h('div.small', '・' + r.name + '：フォロワー ' + U.fmt(r.nums.igFollowers) + '・投稿 ' + U.fmt(r.nums.igPosts) + '・平均いいね ' + U.fmt(r.nums.igAvgLikes) + '・平均コメント ' + U.fmt(r.nums.igAvgComments)))) : null,
        ng.length ? M.h('div', { style: { marginTop: '8px' } }, M.h('b', { style: { color: 'var(--bad)' } }, '取得できなかった（' + ng.length + '件）'), ng.map(r => M.h('div.small', '・' + r.name + '：' + r.why))) : null) });
      M.render();
    } catch (e) { M.toast(e.message, 6000); }
  };
})(window.MOS);
