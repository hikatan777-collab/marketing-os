/* Marketing OS — sync between devices (PC / phone) through the user's own Google Drive.
   - Data is stored in one Drive folder created by this app. Scope drive.file: the app can only reach files it created.
   - Merge rule: per record / business / document, the newer update wins; deletions are kept as tombstones so they reach the other device.
   - Attachments are synced as separate files.
   - Settings and the selected business stay per device. */
'use strict';
(function (M) {
  const { h, U, Store: S } = M;
  // OAuth client ID of the app (public identifier, not a secret). Created in Google Cloud console.
  const CLIENT_ID = '15898318851-1oo03f453kdtare1f303vs7fde2mdd1t.apps.googleusercontent.com'; // Google Cloud project "marketing-os-sync"
  // drive.file = access ONLY to files this app created (not the rest of the user's Drive)
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const FOLDER_NAME = 'Marketing OS 同期データ（削除しないでください）';
  const DATA_NAME = 'marketing-os-data.json';
  const ATT_PREFIX = 'att_';
  const API = 'https://www.googleapis.com/drive/v3/files';
  const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
  const TOKEN_KEY = 'mos-sync-token';

  const Y = M.Sync = { status: 'off', message: '' };
  Y.configured = () => !!CLIENT_ID;
  const cfg = () => S.settings().sync || {};
  const setCfg = (patch) => S.setSetting('sync', Object.assign({}, cfg(), patch));
  Y.enabled = () => Y.configured() && !!cfg().enabled;

  // ---------- merge (pure; also used by tests) ----------
  const byCreated = (a, b) => ((a.createdAt || '') < (b.createdAt || '') ? -1 : (a.createdAt || '') > (b.createdAt || '') ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const sortKeys = (o) => Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]]));
  Y.merge = (local = {}, remote = {}) => {
    const tomb = Object.assign({}, remote.tombstones || {});
    for (const [k, v] of Object.entries(local.tombstones || {})) if (!tomb[k] || v > tomb[k]) tomb[k] = v;
    const newer = (a, b) => (!a ? b : !b ? a : ((b.updatedAt || '') > (a.updatedAt || '') ? b : a));
    const mergeList = (la = [], ra = []) => {
      const map = new Map();
      la.forEach(x => map.set(x.id, x));
      ra.forEach(x => map.set(x.id, newer(map.get(x.id), x)));
      return [...map.values()].filter(x => !tomb[x.id]).sort(byCreated);
    };
    const businesses = mergeList(local.businesses, remote.businesses);
    const dead = (id) => typeof id === 'string' && !!tomb[id];
    const records = mergeList(local.records, remote.records).filter(r => !tomb[r.bizId]).map(r => {
      let data = null;
      for (const [k, v] of Object.entries(r.data || {})) if (Array.isArray(v) && v.some(dead)) { data = data || Object.assign({}, r.data); data[k] = v.filter(i => !dead(i)); }
      return data ? Object.assign({}, r, { data }) : r;
    });
    const docs = {};
    for (const src of [local.docs || {}, remote.docs || {}]) {
      for (const [b, set] of Object.entries(src)) {
        if (tomb[b]) continue;
        docs[b] = docs[b] || {};
        for (const [k, d] of Object.entries(set || {})) {
          const cur = docs[b][k];
          if (!cur || (d && (d._updatedAt || '') > (cur._updatedAt || ''))) docs[b][k] = d;
        }
      }
    }
    for (const b of Object.keys(docs)) docs[b] = sortKeys(docs[b]);
    const seen = new Set();
    const activity = [...(local.activity || []), ...(remote.activity || [])]
      .filter(a => { const k = a.at + '|' + a.text; if (seen.has(k) || tomb[a.bizId]) return false; seen.add(k); return true; })
      .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.text < b.text ? -1 : 1)).slice(0, 300);
    return { businesses, records, docs: sortKeys(docs), activity, tombstones: sortKeys(tomb) };
  };
  Y.hash = (obj) => { const s = JSON.stringify(obj); let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return (x >>> 0).toString(36) + ':' + s.length; };

  // ---------- Google sign-in (access token, 1 hour) ----------
  let memToken = null;
  const getToken = () => {
    let t = memToken;
    try { t = t || JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null'); } catch (e) { }
    return t && t.exp > Date.now() + 60000 ? t.token : null;
  };
  const setToken = (token, sec) => { memToken = { token, exp: Date.now() + (Number(sec) || 3600) * 1000 }; try { localStorage.setItem(TOKEN_KEY, JSON.stringify(memToken)); } catch (e) { } };
  const clearToken = () => { memToken = null; try { localStorage.removeItem(TOKEN_KEY); } catch (e) { } };
  Y.hasToken = () => !!getToken();

  let gisP = null;
  Y.loadGIS = () => {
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
  const authorize = () => new Promise((res, rej) => {
    if (!window.google?.accounts?.oauth2) { Y.loadGIS().catch(() => { }); return rej(new Error('Googleのログイン部品を準備しています。数秒後にもう一度押してください')); }
    const client = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID, scope: SCOPE, prompt: '',
      callback: (r) => {
        if (r.error) return rej(new Error('Googleへのログインに失敗しました（' + (r.error_description || r.error) + '）'));
        if (!google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return rej(new Error('Googleドライブへのアクセスが許可されませんでした。もう一度押して、チェックを入れて許可してください'));
        setToken(r.access_token, r.expires_in); res(r.access_token);
      },
      error_callback: (e) => rej(new Error(e?.type === 'popup_closed' ? 'ログイン画面が閉じられました' : e?.type === 'popup_failed_to_open' ? 'ログイン画面を開けませんでした（ポップアップがブロックされた可能性があります）' : 'Googleへのログインに失敗しました')),
    });
    client.requestAccessToken();
  });

  // ---------- Drive REST ----------
  const authErr = () => Object.assign(new Error('Googleへのログインの有効期限が切れました'), { auth: true });
  async function api(url, opt = {}) {
    const tok = getToken(); if (!tok) throw authErr();
    let r;
    try { r = await fetch(url, Object.assign({}, opt, { headers: Object.assign({ Authorization: 'Bearer ' + tok }, opt.headers || {}) })); }
    catch (e) { throw Object.assign(new Error('インターネットに接続できません'), { offline: true }); }
    if (r.status === 401) { clearToken(); throw authErr(); }
    if (!r.ok) { let m = String(r.status); try { const j = await r.json(); m += ' ' + (j.error?.message || ''); } catch (e) { } throw new Error('Googleドライブとの通信に失敗しました（' + m + '）'); }
    return r;
  }
  let folderId = null;
  async function getFolder() {
    const q = "mimeType='application/vnd.google-apps.folder' and name='" + FOLDER_NAME + "' and trashed=false";
    const r = await (await api(API + '?q=' + encodeURIComponent(q) + '&orderBy=createdTime&fields=files(id)')).json();
    if (r.files?.length) return r.files[0].id;
    const c = await (await api(API + '?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }) })).json();
    return c.id;
  }
  async function listFiles() {
    const out = []; let page = '';
    const q = "'" + folderId + "' in parents and trashed=false";
    do {
      const r = await (await api(API + '?q=' + encodeURIComponent(q) + '&pageSize=1000&fields=' + encodeURIComponent('nextPageToken,files(id,name,modifiedTime)') + (page ? '&pageToken=' + encodeURIComponent(page) : ''))).json();
      out.push(...(r.files || [])); page = r.nextPageToken;
    } while (page);
    return out;
  }
  async function upload(existingId, name, blob) {
    if (existingId) return (await api(UPLOAD + '/' + existingId + '?uploadType=media&fields=id,modifiedTime', { method: 'PATCH', headers: { 'Content-Type': blob.type || 'application/octet-stream' }, body: blob })).json();
    const fd = new FormData();
    fd.append('metadata', new Blob([JSON.stringify({ name, parents: [folderId] })], { type: 'application/json' }));
    fd.append('file', blob);
    return (await api(UPLOAD + '?uploadType=multipart&fields=id,modifiedTime', { method: 'POST', body: fd })).json();
  }
  const download = (id) => api(API + '/' + id + '?alt=media');

  function fileMeta(data) {
    const meta = {};
    (data.records || []).forEach(r => Object.values(r.data || {}).forEach(v => { if (Array.isArray(v)) v.forEach(x => { if (x && typeof x === 'object' && x.fileId) meta[x.fileId] = x; }); }));
    return meta;
  }
  async function syncFiles(files, merged) {
    const meta = fileMeta(merged);
    const remote = new Map(files.filter(f => f.name.startsWith(ATT_PREFIX)).map(f => [f.name.slice(ATT_PREFIX.length), f]));
    for (const [id, m] of Object.entries(meta)) {
      const local = await S.fileBlob(id);
      if (local && !remote.has(id)) await upload(null, ATT_PREFIX + id, local);
      else if (!local && remote.has(id)) {
        const blob = await (await download(remote.get(id).id)).blob();
        await S.putFileWithId(id, new File([blob], m.name || id, { type: m.type || blob.type }));
      }
    }
    // attachments no longer used anywhere (older than a day, so a file the other device is uploading right now is safe)
    const dayAgo = new Date(Date.now() - 864e5).toISOString();
    for (const [id, f] of remote) if (!meta[id] && f.modifiedTime < dayAgo) await api(API + '/' + f.id, { method: 'DELETE' }).catch(() => { });
  }

  // ---------- status ----------
  const setStatus = (status, message = '') => { Y.status = status; Y.message = message; M.emit('sync-status'); };

  // ---------- sync ----------
  let running = null, again = false, applying = false;
  Y.sync = () => {
    if (!Y.enabled()) return Promise.resolve();
    if (running) { again = true; return running; }
    running = (async () => {
      do {
        again = false;
        try { await syncOnce(); }
        catch (e) {
          if (e.auth) setStatus('needAuth', e.message);
          else if (e.offline) setStatus('offline', e.message);
          else { console.error(e); setStatus('error', e.message); }
          again = false;
        }
      } while (again);
      running = null;
    })();
    return running;
  };
  async function syncOnce() {
    if (!getToken()) { setStatus('needAuth'); return; }
    setStatus('syncing');
    await S.flush();
    const c = cfg();
    folderId = await getFolder();
    const files = await listFiles();
    const dataFiles = files.filter(f => f.name === DATA_NAME).sort((a, b) => (a.modifiedTime < b.modifiedTime ? 1 : -1));
    const remoteKey = dataFiles.map(f => f.id + '@' + f.modifiedTime).join(',');
    let merged = Y.merge(S.syncData(), {});
    let remoteHash = c.hash;
    if (dataFiles.length && remoteKey !== c.remoteKey) {
      let remoteAll = {};
      for (const f of dataFiles) {
        const body = await (await download(f.id)).json().catch(() => null);
        if (body && body.app === 'Marketing OS' && body.data) remoteAll = Y.merge(remoteAll, body.data);
      }
      remoteHash = dataFiles.length === 1 ? Y.hash(remoteAll) : 'several';
      merged = Y.merge(merged, remoteAll);
    }
    await syncFiles(files, merged);
    const mergedHash = Y.hash(merged);
    let newKey = remoteKey;
    if (!dataFiles.length || mergedHash !== remoteHash) {
      const body = new Blob([JSON.stringify({ app: 'Marketing OS', format: 1, savedAt: U.now(), data: merged })], { type: 'application/json' });
      const up = await upload(dataFiles[0]?.id, DATA_NAME, body);
      for (const f of dataFiles.slice(1)) await api(API + '/' + f.id, { method: 'DELETE' }).catch(() => { });
      newKey = up.id + '@' + up.modifiedTime;
    }
    // apply locally (merging again with anything typed while we were talking to Drive)
    const now = S.syncData();
    const finalData = Y.merge(now, merged);
    const changed = Y.hash(finalData) !== Y.hash(Y.merge(now, {}));
    if (changed) { applying = true; try { await S.applySyncData(finalData); } finally { applying = false; } }
    setCfg({ remoteKey: newKey, hash: mergedHash, lastSync: U.now() });
    setStatus('ok');
    if (changed) refresh();
    if (Y.hash(finalData) !== mergedHash) again = true; // local edits made during the sync still need uploading
  }

  // re-draw with the new data, but never while the user is typing or has a dialog open
  let pendingRender = false;
  const typing = () => { const a = document.activeElement; return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.id !== 'global-search'); };
  function refresh() {
    if (document.querySelector('.modal-back')) { M._dirtyWhileModal = true; return; }
    if (typing()) { pendingRender = true; return; }
    M.render();
  }
  document.addEventListener('focusout', () => setTimeout(() => { if (pendingRender && !typing() && !document.querySelector('.modal-back')) { pendingRender = false; M.render(); } }, 80));

  // ---------- user actions ----------
  Y.connect = async () => {
    try {
      await authorize();
      setCfg({ enabled: true, remoteKey: '', hash: '' });
      await Y.sync();
      if (Y.status === 'ok') M.toast('Googleドライブとの同期を開始しました');
      M.render();
    } catch (e) { M.toast(e.message, 5000); }
  };
  Y.syncNow = async () => {
    try {
      if (!getToken()) await authorize();
      await Y.sync();
      if (Y.status === 'ok') M.toast('同期しました');
      else if (Y.message) M.toast(Y.message, 5000);
    } catch (e) { M.toast(e.message, 5000); }
  };
  Y.disconnect = async () => {
    if (!await M.confirm('このデバイスの同期を解除します。\n・この端末のデータはそのまま残ります\n・Googleドライブに保存された同期データも残ります（もう一度接続すると再開できます）', '同期を解除')) return;
    const tok = getToken();
    if (tok && window.google?.accounts?.oauth2) try { google.accounts.oauth2.revoke(tok, () => { }); } catch (e) { }
    clearToken(); S.setSetting('sync', { enabled: false }); setStatus('off'); M.render();
  };

  // ---------- automatic sync ----------
  // only when the shared data really changed (saving a setting, e.g. the sync time itself, must not start another sync)
  const autoSync = U.debounce(() => { if (Y.enabled() && getToken() && !applying && !running && Y.hash(Y.merge(S.syncData(), {})) !== cfg().hash) Y.sync(); }, 4000);
  M.on('save-status', () => { if (!applying && S.saveStatus() === 'saved' && Y.enabled() && !running) autoSync(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Y.enabled() && getToken()) Y.sync(); });
  window.addEventListener('online', () => { if (Y.enabled() && getToken()) Y.sync(); });
  setInterval(() => { if (document.visibilityState === 'visible' && Y.enabled() && getToken() && !running) Y.sync(); }, 120000);
  Y.init = () => {
    if (!Y.enabled()) { setStatus('off'); return; }
    Y.loadGIS().catch(() => { });
    if (getToken()) Y.sync(); else setStatus('needAuth');
  };

  // ---------- UI ----------
  const LABEL = { syncing: '☁ 同期中…', ok: '☁ 同期済み', needAuth: '☁ タップで同期', error: '☁ ⚠ 同期エラー', offline: '☁ オフライン' };
  Y.topbarButton = () => {
    if (!Y.enabled()) return null;
    const b = h('button.btn.sm.sync-btn', { id: 'sync-btn', on: { click: () => Y.syncNow() } });
    paint(b); return b;
  };
  function paint(b) {
    b = b || document.getElementById('sync-btn'); if (!b) return;
    b.textContent = LABEL[Y.status] || '☁ 同期';
    b.classList.toggle('warn', Y.status === 'needAuth' || Y.status === 'error');
    const last = cfg().lastSync;
    b.title = (Y.message ? Y.message + '\n' : '') + (last ? '最終同期：' + U.dt(last) : 'まだ同期していません') + '\n押すと今すぐ同期します';
  }
  M.on('sync-status', () => { paint(); const box = document.getElementById('sync-state'); if (box) box.replaceWith(stateLine()); });

  function stateLine() {
    const last = cfg().lastSync;
    const map = { ok: ['同期済み', 'ok'], syncing: ['同期中…', 'info'], needAuth: ['ログインの確認が必要（下のボタンを押してください）', 'warn'], error: ['エラー', 'bad'], offline: ['オフライン（電波が戻ると同期します）', 'warn'], off: ['未接続', ''] };
    const [label, kind] = map[Y.status] || map.off;
    return h('p.small', { id: 'sync-state' }, '状態：', M.UI ? M.UI.badge(label, kind) : label, '　最終同期：', last ? U.dt(last) : 'まだありません', Y.message && Y.status !== 'ok' ? h('div.small', { style: { color: 'var(--bad)' } }, Y.message) : null);
  }
  Y.settingsCard = () => {
    const card = h('div.card', { style: { marginTop: '14px' } }, h('h2', 'PCとスマホの同期（Googleドライブ）'));
    if (!Y.configured()) {
      card.append(h('p.small', UI_badge('準備中', 'warn'), ' Googleとの接続設定がまだ完了していないため、同期は使えません。'), h('p.small.muted', 'それまでは、下の「バックアップを保存」→ もう一方の端末で「バックアップから復元」でデータを移してください。'));
      return card;
    }
    if (location.protocol === 'file:') {
      card.append(h('p.small', 'ファイルを直接開いた状態では同期できません。start.bat か公開アドレスから開いてください。'));
      return card;
    }
    Y.loadGIS().catch(() => { });
    card.append(h('p.small', 'あなたのGoogleドライブを使って、PCとスマホのデータを自動でそろえます。データはドライブに作られる「' + FOLDER_NAME + '」フォルダに保存され、共有しない限り他の人には見えません。このアプリは、自分で作ったファイル以外（ドライブの他のファイル）にはアクセスできません。'));
    if (!Y.enabled()) {
      card.append(
        h('div.row', h('button.btn.primary', { on: { click: () => Y.connect() } }, '☁ Googleドライブと接続して同期を始める')),
        h('p.small.muted', '・はじめて接続すると、この端末のデータとドライブのデータが1つにまとめられます（どちらも消えません）。'),
        h('p.small.muted', '・もう一方の端末でも、同じGoogleアカウントで接続してください。'));
      return card;
    }
    card.append(stateLine(),
      h('div.row', h('button.btn.primary', { on: { click: () => Y.syncNow() } }, '今すぐ同期'), h('button.btn', { on: { click: () => Y.disconnect() } }, '同期を解除')),
      h('details', { style: { marginTop: '8px' } }, h('summary.small', '同期のしくみ'),
        h('ul.small',
          h('li', '保存したとき・アプリを開いたとき・画面に戻ったときに自動で同期します（右上の「☁」でも同期できます）。'),
          h('li', '同じ項目を両方の端末で書き換えた場合は、あとから保存した方が残ります。'),
          h('li', '削除はもう一方の端末にも反映されます。添付ファイルも同期されます。'),
          h('li', 'Googleへのログインは約1時間で切れます。切れたら右上の「☁ タップで同期」を押してください。'),
          h('li', '表示設定・表示名・選択中の事業は端末ごとに別です。'))));
    return card;
  };
  const UI_badge = (t, k) => (M.UI ? M.UI.badge(t, k) : t);
})(window.MOS);
