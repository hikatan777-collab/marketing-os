/* Marketing OS — Google sign-in shared by Drive sync (sync.js) and the Google apps link (gapps.js).
   Google Identity Services "token" flow: an access token valid for about 1 hour, no server needed.
   The token is kept only in this browser. */
'use strict';
(function (M) {
  const { Store: S } = M;
  const G = M.Google = {};
  // OAuth client ID of the app (public identifier, not a secret). Google Cloud project "marketing-os-sync".
  G.CLIENT_ID = '15898318851-1oo03f453kdtare1f303vs7fde2mdd1t.apps.googleusercontent.com';
  const A = 'https://www.googleapis.com/auth/';
  G.SCOPES = {
    id: ['openid', A + 'userinfo.email', A + 'userinfo.profile'], // who is signed in (login screen)
    drive: [A + 'drive.file'], // only files this app created
    apps: [
      A + 'calendar.app.created',            // the app's own calendar "Marketing OS" and its events
      A + 'calendar.calendarlist.readonly',   // find that calendar again on another device
      A + 'calendar.events.readonly',         // show your Google Calendar events in the app
      A + 'tasks',                            // Google ToDo (Tasks)
      A + 'gmail.readonly',                   // read / search mail in the app
      A + 'gmail.compose',                    // create drafts, send the daily summary to yourself
    ],
  };
  const KEY = 'mos-google-token', OLD_KEY = 'mos-sync-token';
  let mem = null;
  const read = () => {
    let t = mem;
    try { t = t || JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { }
    if (!t) { try { const o = JSON.parse(localStorage.getItem(OLD_KEY) || 'null'); if (o) t = { token: o.token, exp: o.exp, scopes: G.SCOPES.drive }; } catch (e) { } }
    return t;
  };
  G.token = (need = []) => {
    const t = read();
    if (!t || !(t.exp > Date.now() + 60000)) return null;
    const me = M.Auth?.current();
    if (me && t.email && t.email.toLowerCase() !== me.email.toLowerCase()) return null; // token of another account
    return need.every(s => (t.scopes || []).includes(s)) ? t.token : null;
  };
  G.granted = (need) => { const t = read(); return !!t && need.every(s => (t.scopes || []).includes(s)); };
  G.clear = () => { mem = null; try { localStorage.removeItem(KEY); localStorage.removeItem(OLD_KEY); } catch (e) { } };

  // scopes this device currently uses (sync and/or Google apps)
  G.wanted = () => {
    const st = S.settings();
    return [...G.SCOPES.id, ...(st.sync?.enabled ? G.SCOPES.drive : []), ...(st.gapps?.enabled ? G.SCOPES.apps : [])];
  };

  let gisP = null;
  G.loadGIS = () => {
    if (window.google?.accounts?.oauth2) return Promise.resolve();
    if (gisP) return gisP;
    gisP = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = () => res(); s.onerror = () => { gisP = null; s.remove(); rej(new Error('Googleのログイン部品を読み込めませんでした（オフラインの可能性があります）')); };
      document.head.appendChild(s);
    });
    return gisP;
  };

  // Must run directly from a tap (the browser blocks the sign-in window otherwise)
  // opts.selectAccount: show the account chooser (login screen). Otherwise Google is asked for the signed-in account
  // (login_hint) and a token for any other account is refused, so sync / calendar never mix two accounts.
  G.authorize = (extra = [], opts = {}) => new Promise((res, rej) => {
    if (!window.google?.accounts?.oauth2) { G.loadGIS().catch(() => { }); return rej(new Error('Googleのログイン部品を準備しています。数秒後にもう一度押してください')); }
    const scopes = [...new Set([...G.wanted(), ...extra])];
    const me = M.Auth?.current();
    const client = google.accounts.oauth2.initTokenClient({
      client_id: G.CLIENT_ID, scope: scopes.join(' '), include_granted_scopes: true,
      prompt: opts.selectAccount ? 'select_account' : '', hint: !opts.selectAccount && me ? me.email : undefined,
      callback: async (r) => {
        if (r.error) return rej(new Error('Googleへのログインに失敗しました（' + (r.error_description || r.error) + '）'));
        const granted = String(r.scope || '').split(/\s+/).filter(Boolean);
        let info = null;
        try { info = await (await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + r.access_token } })).json(); } catch (e) { }
        if (!opts.selectAccount && me && info?.email && info.email.toLowerCase() !== me.email.toLowerCase()) {
          return rej(new Error('ログイン中のアカウント（' + me.email + '）とは別のGoogleアカウント（' + info.email + '）が選ばれました。' + me.email + ' を選んでください'));
        }
        mem = { token: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000, scopes: granted, email: info?.email || me?.email || '' };
        try { localStorage.setItem(KEY, JSON.stringify(mem)); localStorage.removeItem(OLD_KEY); } catch (e) { }
        const missing = extra.filter(s => !granted.includes(s));
        if (missing.length) return rej(new Error('一部の許可が得られませんでした。もう一度押して、すべての項目にチェックを入れて許可してください'));
        M.emit('google-auth');
        res(opts.withInfo ? { token: r.access_token, info } : r.access_token);
      },
      error_callback: (e) => rej(new Error(e?.type === 'popup_closed' ? 'ログイン画面が閉じられました' : e?.type === 'popup_failed_to_open' ? 'ログイン画面を開けませんでした（ポップアップがブロックされた可能性があります）' : 'Googleへのログインに失敗しました')),
    });
    client.requestAccessToken();
  });
  G.revoke = () => {
    const t = read();
    if (t?.token && window.google?.accounts?.oauth2) try { google.accounts.oauth2.revoke(t.token, () => { }); } catch (e) { }
    G.clear();
  };

  // fetch with the token. Errors: e.auth (sign-in needed), e.offline (no network)
  G.authErr = (msg) => Object.assign(new Error(msg || 'Googleへのログインの有効期限が切れました'), { auth: true });
  G.api = async (url, opt = {}, need = []) => {
    const tok = G.token(need); if (!tok) throw G.authErr();
    let r;
    try { r = await fetch(url, Object.assign({}, opt, { headers: Object.assign({ Authorization: 'Bearer ' + tok }, opt.headers || {}) })); }
    catch (e) { throw Object.assign(new Error('インターネットに接続できません'), { offline: true }); }
    if (r.status === 401) { G.clear(); throw G.authErr(); }
    if (!r.ok) {
      let m = String(r.status); try { const j = await r.json(); m += ' ' + (j.error?.message || ''); } catch (e) { }
      if (r.status === 403 && /has not been used|is disabled/i.test(m)) m = 'GoogleのAPIが有効になっていません（' + m + '）';
      throw Object.assign(new Error('Googleとの通信に失敗しました（' + m + '）'), { status: r.status });
    }
    return r;
  };
  G.json = async (url, opt, need) => { const r = await G.api(url, opt, need); return r.status === 204 ? null : r.json(); };
})(window.MOS);
