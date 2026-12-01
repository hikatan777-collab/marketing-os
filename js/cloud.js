/* Marketing OS — team data sharing through Cloud Firestore (Firebase, free Spark plan). No SDK: plain REST.
   - Sign-in: the Google login of the app is exchanged for a Firebase login (long-lived: no hourly tap needed for sharing).
   - Who may read / write: Firestore security rules (firestore.rules) — members of the organization only.
   - Data: every business / record / analysis sheet / deletion is one document in orgs/{org}/items.
     Merge rule is the same as the Drive sync (sync.js): the newer change wins, deletions reach everyone.
     Changes are pulled with a server timestamp (syncAt), so wrong device clocks do not lose changes.
   - Attachments: split into chunks in orgs/{org}/files (Cloud Storage would need the paid plan). Max 10MB per file. */
'use strict';
(function (M) {
  const { h, U, Store: S } = M;
  const C = M.Cloud = { status: 'off', message: '' };
  const PROJECT = 'marketing-os-sync';
  const API_KEY = 'AIzaSyAQ2aRnbrbtwu18n792sEeQPikr_tarY_g'; // Firebase web API key (public identifier; access is controlled by the security rules)
  const DOCS = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents';
  const FB_KEY = 'mos-fb-auth';
  const CHUNK = 700 * 1024, MAX_FILE = 10 * 1024 * 1024;
  const low = (s) => String(s || '').trim().toLowerCase();
  const me = () => low(M.Auth?.current()?.email);

  const cfg = () => S.settings().cloud || {};
  const setCfg = (patch) => S.setSetting('cloud', Object.assign({}, cfg(), patch));
  C.enabled = () => !!cfg().orgId;
  const setStatus = (status, message = '') => { C.status = status; C.message = message; M.emit('cloud-status'); };
  const err = (msg, extra) => Object.assign(new Error(msg), extra || {});

  // ================= Firebase sign-in =================
  const readAuth = () => { try { return JSON.parse(localStorage.getItem(FB_KEY) || 'null'); } catch (e) { return null; } };
  const saveAuth = (a) => { try { localStorage.setItem(FB_KEY, JSON.stringify(a)); } catch (e) { } };
  C.clearAuth = () => { try { localStorage.removeItem(FB_KEY); } catch (e) { } };
  C.signedIn = () => { const a = readAuth(); return !!(a && a.refreshToken && low(a.email) === me()); };
  // exchange a Google access token (from the app's Google login) for a Firebase login
  C.signIn = async (googleToken) => {
    let r;
    try {
      r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=' + API_KEY, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postBody: 'access_token=' + encodeURIComponent(googleToken) + '&providerId=google.com', requestUri: location.origin + location.pathname, returnSecureToken: true, returnIdpCredential: true }),
      });
    } catch (e) { throw err('インターネットに接続できません', { offline: true }); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw err('チーム共有へのログインに失敗しました（' + (j.error?.message || r.status) + '）', r.status === 400 || r.status === 401 ? { auth: true, status: r.status } : { status: r.status, temp: true });
    const a = { idToken: j.idToken, refreshToken: j.refreshToken, exp: Date.now() + (Number(j.expiresIn) || 3600) * 1000, email: low(j.email) };
    saveAuth(a); return a;
  };
  let refreshing = null;
  C.idToken = async () => {
    const a = readAuth();
    if (!a || low(a.email) !== me()) throw err('チーム共有へのログインが必要です', { auth: true });
    if (a.exp > Date.now() + 60000) return a.idToken;
    refreshing = refreshing || (async () => {
      let r;
      try { r = await fetch('https://securetoken.googleapis.com/v1/token?key=' + API_KEY, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(a.refreshToken) }); }
      catch (e) { throw err('インターネットに接続できません', { offline: true }); }
      const j = await r.json().catch(() => ({}));
      // only a rejected login (400 / 401: expired or revoked) is forgotten; a server or network hiccup keeps it for the next try
      if (r.status === 400 || r.status === 401) { C.clearAuth(); throw err('チーム共有へのログインの有効期限が切れました', { auth: true }); }
      if (!r.ok) throw err('チーム共有のサーバーと通信できませんでした（' + r.status + '）', { status: r.status, temp: true });
      const n = { idToken: j.id_token, refreshToken: j.refresh_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000, email: a.email };
      saveAuth(n); return n.idToken;
    })().finally(() => { refreshing = null; });
    return refreshing;
  };
  // make sure we have a Firebase login: use the Google token if there is one (no window needed)
  C.ensureAuth = async () => {
    if (C.signedIn()) return true;
    const g = M.Google?.token(M.Google.SCOPES.id);
    if (g) { await C.signIn(g); return true; }
    return false;
  };
  // after any Google sign-in in this app, also sign in to Firebase
  M.on('google-auth', () => { const g = M.Google?.token(M.Google.SCOPES.id); if (g && !C.signedIn()) C.signIn(g).then(() => C.init()).catch(e => console.warn('cloud sign-in', e)); });

  // ================= Firestore REST =================
  async function fs(path, opt = {}) {
    const tok = await C.idToken();
    let r;
    try { r = await fetch((path.startsWith('http') ? path : DOCS + path), Object.assign({}, opt, { headers: Object.assign({ Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, opt.headers || {}) })); }
    catch (e) { throw err('インターネットに接続できません', { offline: true }); }
    if (r.status === 404 && (!opt.method || opt.method === 'GET')) return null;
    if (r.status === 401) {
      // the short-lived pass was refused: get a new one once; only if that is refused too, sign in again
      if (!opt._retried) { const a = readAuth(); if (a) saveAuth(Object.assign({}, a, { exp: 0 })); return fs(path, Object.assign({}, opt, { _retried: true })); }
      C.clearAuth(); throw err('チーム共有へのログインの有効期限が切れました', { auth: true });
    }
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      const m = j.error?.message || String(r.status);
      throw err(r.status === 403 ? 'このデータを見る権限がありません（組織のメンバーではない可能性があります）' : 'チーム共有のデータベースとの通信に失敗しました（' + m + '）', { status: r.status, temp: r.status >= 500 || r.status === 429 });
    }
    return r.status === 204 ? null : r.json();
  }
  // value encoding (flat objects: string / bool / number / null / {ts} / {bytes})
  C.enc = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k,
    v === null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
      : v && v.ts ? { timestampValue: v.ts } : v && v.bytes != null ? { bytesValue: v.bytes } : { stringValue: String(v) }]));
  C.dec = (f = {}) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k,
    'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue
      : 'timestampValue' in v ? v.timestampValue : 'bytesValue' in v ? v.bytesValue : null]));
  const docName = (path) => 'projects/' + PROJECT + '/databases/(default)/documents' + path;
  const commit = (writes) => fs(':commit', { method: 'POST', body: JSON.stringify({ writes }) });
  const setDoc = (path, data, { mustNotExist } = {}) => fs(path + '?' + (mustNotExist ? 'currentDocument.exists=false' : ''), { method: 'PATCH', body: JSON.stringify({ fields: C.enc(data) }) });

  // ================= organization & members =================
  C.findOrg = async () => {
    const u = await fs('/users/' + encodeURIComponent(me()));
    const orgId = u ? C.dec(u.fields).orgId : null;
    if (!orgId) return null;
    const org = await fs('/orgs/' + orgId).catch(e => { if (e.status === 403) return null; throw e; });
    if (!org) return null;
    const mem = await fs('/orgs/' + orgId + '/members/' + encodeURIComponent(me()));
    if (!mem) return null;
    return { orgId, name: C.dec(org.fields).name, role: C.dec(mem.fields).role };
  };
  // invite only: new organizations cannot be made from the app (the security rules refuse it too)
  const NO_NEW_ORG = '新しい組織は作れません。使うには、組織の管理者に、あなたのGmailアドレスでの招待を依頼してください。';
  C.createOrg = async () => { throw err(NO_NEW_ORG); };
  C.members = async () => {
    const out = []; let page = '';
    do {
      const r = await fs('/orgs/' + cfg().orgId + '/members?pageSize=100' + (page ? '&pageToken=' + encodeURIComponent(page) : ''));
      (r?.documents || []).forEach(d => out.push(Object.assign({ email: decodeURIComponent(d.name.split('/').pop()) }, C.dec(d.fields))));
      page = r?.nextPageToken;
    } while (page);
    return out.sort((a, b) => (a.role === b.role ? a.email.localeCompare(b.email) : a.role === 'admin' ? -1 : 1));
  };
  // the cached member list (settings.cloud.members) used by 担当者 / the team page; refreshed now
  C.refreshMembers = () => C.members().then(ms => { setCfg({ members: ms.map(m => ({ email: m.email, role: m.role, name: m.name || '' })), membersAt: U.now() }); return ms; });
  // display name of a member (field `name`, up to 40 characters). Everyone may set their own; admins may set anyone's
  C.NAME_MAX = 40;
  const cleanName = (name) => {
    const n = String(name == null ? '' : name).replace(/\s+/g, ' ').trim();
    if (n.length > C.NAME_MAX) throw err('名前は' + C.NAME_MAX + '文字以内で入力してください');
    return n;
  };
  // write only the given fields of a member document (the others stay as they are)
  const patchMember = (email, data, { mustExist } = {}) => fs('/orgs/' + cfg().orgId + '/members/' + encodeURIComponent(low(email)) + '?' +
    Object.keys(data).map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&') + (mustExist ? '&currentDocument.exists=true' : ''),
    { method: 'PATCH', body: JSON.stringify({ fields: C.enc(data) }) });
  C.setName = async (email, name) => {
    const n = cleanName(name);
    await patchMember(email, { name: n }, { mustExist: true });
    await C.refreshMembers().catch(e => console.warn('members', e));
    return n;
  };
  // small dialog to enter / change a member's name
  C.editName = (email) => {
    email = low(email);
    const cur = (cfg().members || []).find(m => low(m.email) === email);
    const mine = email === me();
    const inp = h('input', { type: 'text', value: (cur && cur.name) || '', maxlength: C.NAME_MAX, placeholder: '例：山田 太郎' });
    const msg = h('p.small', { style: { color: 'var(--bad)', minHeight: '1.4em', margin: '6px 0 0' } });
    const save = async () => {
      btn.disabled = true; msg.textContent = '';
      try {
        await C.setName(email, inp.value);
        m.close(); M.toast(inp.value.trim() ? '名前を登録しました' : '名前を消しました'); M.render();
      } catch (e) { msg.textContent = e.message; btn.disabled = false; }
    };
    const btn = h('button.btn.primary', { on: { click: save } }, '保存');
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
    const m = M.modal({
      kind: 'dialog', title: mine ? 'あなたの名前' : 'メンバーの名前',
      body: h('div',
        h('div.field', h('label.fl', mine ? '組織のメンバーに表示される名前' : email + ' の名前'), inp),
        h('p.small.muted', '担当者を選ぶときやチームの画面で、メールアドレスの代わりにこの名前が表示されます（' + C.NAME_MAX + '文字まで）。空欄にすると、メールアドレスの@より前が表示されます。'), msg),
      foot: [h('span'), h('div.row', h('button.btn', { on: { click: () => m.close() } }, 'キャンセル'), btn)],
    });
    setTimeout(() => inp.focus(), 30);
    return m;
  };
  C.addMember = async (email, role = 'member', name = '') => {
    email = low(email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw err('メールアドレスの形式が正しくありません');
    const nm = cleanName(name);
    const o = cfg().orgId, mpath = '/orgs/' + o + '/members/' + encodeURIComponent(email);
    const existed = await fs(mpath).then((d) => !!d, () => true); // GET returns null when missing; unsure -> treat as existing (never delete it)
    // only these fields are written: adding someone again keeps the name they already registered (unless a new one is entered)
    await patchMember(email, Object.assign({ role, email, addedBy: me(), addedAt: U.now() }, nm ? { name: nm } : {}));
    await setDoc('/users/' + encodeURIComponent(email), { orgId: o }).catch(async (e) => {
      if (e.status !== 403) throw e;
      if (!existed) await fs(mpath, { method: 'DELETE' }).catch(() => { }); // undo the half-made addition (only if we created it)
      throw err('この人は、すでに別の組織に登録されているため追加できませんでした（その組織の管理者に外してもらう必要があります）');
    });
  };
  // changes the role only (the name and the other fields stay)
  C.setRole = (email, role) => patchMember(email, { role, email: low(email) }, { mustExist: true });
  C.removeMember = async (email) => {
    email = low(email);
    await fs('/orgs/' + cfg().orgId + '/members/' + encodeURIComponent(email), { method: 'DELETE' });
    await fs('/users/' + encodeURIComponent(email), { method: 'DELETE' }).catch(() => { });
  };

  // ================= state <-> items (pure; used by tests) =================
  // item = { id, kind: 'biz'|'rec'|'doc'|'del', json, updatedAt, updatedBy }
  const docItemId = (bizId, key) => 'doc__' + bizId + '__' + key;
  // privateIds: data this device kept to itself when joining (「共有しない」). Records / sheets of such a business stay private too
  C.toItems = (st, privateIds) => {
    const out = [], P = new Set(privateIds || []);
    const hide = (id, bizId) => P.size > 0 && (P.has(id) || (bizId != null && P.has(bizId)));
    (st.businesses || []).forEach(b => { if (!hide(b.id)) out.push({ id: b.id, kind: 'biz', json: JSON.stringify(b), updatedAt: b.updatedAt || '', updatedBy: b.updatedBy || '' }); });
    (st.records || []).forEach(r => { if (!hide(r.id, r.bizId)) out.push({ id: r.id, kind: 'rec', json: JSON.stringify(r), updatedAt: r.updatedAt || '', updatedBy: r.updatedBy || '' }); });
    Object.entries(st.docs || {}).forEach(([b, set]) => Object.entries(set || {}).forEach(([k, d]) => { if (d && d._updatedAt && !hide(docItemId(b, k), b)) out.push({ id: docItemId(b, k), kind: 'doc', json: JSON.stringify({ bizId: b, key: k, doc: d }), updatedAt: d._updatedAt, updatedBy: d._updatedBy || '' }); }));
    Object.entries(st.tombstones || {}).forEach(([id, at]) => { if (!hide(id)) out.push({ id, kind: 'del', json: '', updatedAt: at, updatedBy: '' }); });
    return out;
  };
  // everything on this device at the moment (used for 「共有しない」)
  C.localIds = (st) => [...(st.businesses || []).map(b => b.id), ...(st.records || []).map(r => r.id),
    ...Object.entries(st.docs || {}).flatMap(([b, set]) => Object.keys(set || {}).map(k => docItemId(b, k))), ...Object.keys(st.tombstones || {})];
  // a Firestore document holds about 1MB: drop the oldest saved versions / change history of the organization's copy until it fits; null = still too large
  const MAX_ITEM = 900000;
  C.byteSize = (s) => new TextEncoder().encode(String(s || '')).length;
  C.fitItem = (it, max = MAX_ITEM) => {
    if (!it.json || it.json.length * 3 <= max || C.byteSize(it.json) <= max) return it;
    let o; try { o = JSON.parse(it.json); } catch (e) { return null; }
    const list = it.kind === 'doc' ? o.doc && o.doc._versions : it.kind === 'rec' ? o.history : null; // newest first
    while (Array.isArray(list) && list.length) {
      list.pop();
      const json = JSON.stringify(o);
      if (C.byteSize(json) <= max) return Object.assign({}, it, { json });
    }
    return null;
  };
  C.fromItems = (items) => {
    const st = { businesses: [], records: [], docs: {}, activity: [], tombstones: {} };
    for (const it of items) {
      try {
        if (it.kind === 'del') st.tombstones[it.id] = it.updatedAt;
        else if (it.kind === 'biz') st.businesses.push(JSON.parse(it.json));
        else if (it.kind === 'rec') st.records.push(JSON.parse(it.json));
        else if (it.kind === 'doc') { const d = JSON.parse(it.json); (st.docs[d.bizId] = st.docs[d.bizId] || {})[d.key] = d.doc; }
      } catch (e) { console.warn('bad item', it.id, e); }
    }
    return st;
  };
  // which items changed locally since the last push (and were not just received from the team)
  C.pending = (items, lastPush, seen) => items.filter(it => (it.updatedAt || '') > (lastPush || '') && seen[it.id] !== it.updatedAt);

  // ================= attachments (chunks) =================
  C.splitB64 = (b64, size = Math.ceil(CHUNK / 3) * 4) => { const out = []; for (let i = 0; i < b64.length; i += size) out.push(b64.slice(i, i + size)); return out.length ? out : ['']; };
  const blobToB64 = (blob) => new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.readAsDataURL(blob); });
  const b64ToBytes = (b64) => { const bin = atob(b64); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; };
  const upKey = () => 'mos-cloud-up-' + cfg().orgId;
  const uploaded = () => { try { return new Set(JSON.parse(localStorage.getItem(upKey()) || '[]')); } catch (e) { return new Set(); } };
  const markUploaded = (set) => { try { localStorage.setItem(upKey(), JSON.stringify([...set].slice(-2000))); } catch (e) { } };
  const fileRefs = (st) => { const m = {}; (st.records || []).forEach(r => Object.values(r.data || {}).forEach(v => { if (Array.isArray(v)) v.forEach(x => { if (x && typeof x === 'object' && x.fileId) m[x.fileId] = x; }); })); return m; };
  const tried = new Set();
  async function syncFiles(st) {
    const refs = fileRefs(st); const up = uploaded(); const org = cfg().orgId; let changed = false;
    for (const [id, meta] of Object.entries(refs)) {
      const blob = await S.fileBlob(id);
      if (blob && !up.has(id)) {
        if (blob.size > MAX_FILE) { up.add(id); continue; } // too large to share on the free plan: stays on this device
        const parts = C.splitB64(await blobToB64(blob));
        for (let i = 0; i < parts.length; i++) await setDoc('/orgs/' + org + '/files/' + id + '_' + i, { n: i, total: parts.length, name: meta.name || id, type: blob.type || meta.type || '', data: { bytes: parts[i] } });
        up.add(id); changed = true;
      } else if (!blob && !tried.has(id)) {
        tried.add(id);
        const first = await fs('/orgs/' + org + '/files/' + id + '_0'); if (!first) continue;
        const f0 = C.dec(first.fields); const parts = [f0.data];
        for (let i = 1; i < f0.total; i++) { const d = await fs('/orgs/' + org + '/files/' + id + '_' + i); if (!d) break; parts.push(C.dec(d.fields).data); }
        if (parts.length !== f0.total) continue;
        const bytes = parts.map(b64ToBytes);
        await S.putFileWithId(id, new File(bytes, f0.name || meta.name || id, { type: f0.type || meta.type || '' }));
        up.add(id);
      }
    }
    if (changed || up.size) markUploaded(up);
  }

  // ================= sync =================
  const seen = {}; // id -> updatedAt last received from the team (do not send it back)
  let running = null, again = false, applying = false;
  let lastHash = null; // the shared data as of the last sync (a save that changed only settings must not start another sync)
  const shared = () => C.toItems(S.syncData(), cfg().privateIds);
  C.forget = () => { Object.keys(seen).forEach(k => delete seen[k]); lastHash = null; }; // after 「すべて削除」 / restoring a backup
  const PAGE = 300;
  async function pull() {
    const org = cfg().orgId;
    const since = cfg().lastPull || '1970-01-01T00:00:00Z';
    const margin = new Date(Math.max(0, new Date(since).getTime() - 5000)).toISOString();
    // one commit gives up to 200 documents the same syncAt: page with the cursor (syncAt, document name), not with syncAt alone
    const items = []; let maxSeen = since, after = null;
    for (let guard = 0; guard < 200; guard++) {
      const q = {
        from: [{ collectionId: 'items' }],
        where: { fieldFilter: { field: { fieldPath: 'syncAt' }, op: 'GREATER_THAN', value: { timestampValue: margin } } },
        orderBy: [{ field: { fieldPath: 'syncAt' }, direction: 'ASCENDING' }, { field: { fieldPath: '__name__' }, direction: 'ASCENDING' }], limit: PAGE };
      if (after) q.startAt = { values: [{ timestampValue: after[0] }, { referenceValue: after[1] }], before: false }; // = start after the last one received
      const res = await fs('/orgs/' + org + ':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery: q }) });
      const docs = (res || []).map(x => x.document).filter(Boolean);
      for (const d of docs) {
        const f = C.dec(d.fields);
        items.push({ id: decodeURIComponent(d.name.split('/').pop()), kind: f.kind, json: f.json, updatedAt: f.updatedAt, updatedBy: f.updatedBy });
        if (Date.parse(f.syncAt) > Date.parse(maxSeen)) maxSeen = f.syncAt;
        after = [f.syncAt, d.name];
      }
      if (docs.length < PAGE) break;
    }
    return { items, maxSeen };
  }
  const tooBig = new Set(); // told once per item
  const itemLabel = (it) => { try { const o = JSON.parse(it.json); return it.kind === 'doc' ? (M.DOC_LABELS?.[o.key] || o.key) : it.kind === 'biz' ? (o.data?.name || '事業') : S.titleOf(o); } catch (e) { return it.id; } };
  async function push(items) {
    const org = cfg().orgId;
    const ok = [];
    items.forEach(it => {
      const f = C.fitItem(it);
      if (f) ok.push(f);
      else if (!tooBig.has(it.id)) { tooBig.add(it.id); M.toast('「' + itemLabel(it) + '」はデータが大きすぎるため、組織に共有できませんでした（この端末には残っています）', 8000); }
    });
    // up to 200 documents and about 8MB per request
    let batch = [], size = 0;
    const send = async () => {
      if (!batch.length) return;
      await commit(batch.map(it => ({
        update: { name: docName('/orgs/' + org + '/items/' + encodeURIComponent(it.id)), fields: C.enc({ kind: it.kind, json: it.json, updatedAt: it.updatedAt, updatedBy: it.updatedBy || me(), deleted: it.kind === 'del' }) },
        updateTransforms: [{ fieldPath: 'syncAt', setToServerValue: 'REQUEST_TIME' }],
      })));
      batch = []; size = 0;
    };
    for (const it of ok) {
      const n = it.json.length * 3 < 100000 ? it.json.length * 3 : C.byteSize(it.json);
      if (batch.length >= 200 || (batch.length && size + n > 8000000)) await send();
      batch.push(it); size += n;
    }
    await send();
  }
  async function syncOnce() {
    if (!(await C.ensureAuth())) { setStatus('needAuth', 'チーム共有へのログインが必要です（右上の「☁」を押してください）'); return; }
    setStatus('syncing');
    await S.flush();
    lastHash = M.Sync.hash(shared()); // if this attempt fails, unchanged data does not retry on every save (every 20 seconds / back online instead)
    // 1) receive the team's changes
    const { items, maxSeen } = await pull();
    let changed = false;
    if (items.length) {
      // what the organization already has is not private (e.g. this device was in the organization before)
      const priv = cfg().privateIds;
      if (priv && priv.length) { const there = new Set(items.map(it => it.id)); const keep = priv.filter(id => !there.has(id)); if (keep.length !== priv.length) setCfg({ privateIds: keep }); }
      items.forEach(it => { seen[it.id] = it.updatedAt; });
      const now = S.syncData();
      const merged = M.Sync.merge(now, C.fromItems(items));
      if (M.Sync.hash(merged) !== M.Sync.hash(M.Sync.merge(now, {}))) { applying = true; try { await S.applySyncData(merged); } finally { applying = false; } changed = true; }
    }
    // 2) send this device's changes
    const started = U.now();
    const all = shared();
    const pend = C.pending(all, cfg().lastPush, seen);
    if (pend.length) { await push(pend); pend.forEach(it => { seen[it.id] = it.updatedAt; }); }
    lastHash = M.Sync.hash(all);
    setCfg({ lastPull: maxSeen, lastPush: pend.length ? started : (cfg().lastPush || started), lastSync: U.now() });
    // 3) attachments
    await syncFiles(S.syncData()).catch(e => console.warn('files', e));
    // 4) member list (for 担当者 and the team page), refreshed every few minutes
    if (!cfg().membersAt || Date.now() - new Date(cfg().membersAt).getTime() > 5 * 60000) {
      await C.refreshMembers().catch(e => console.warn('members', e));
    }
    setStatus('ok');
    if (changed) refresh();
  }
  C.sync = () => {
    if (!C.enabled()) return Promise.resolve();
    if (running) { again = true; return running; }
    running = (async () => {
      do {
        again = false;
        try { await syncOnce(); }
        catch (e) {
          if (e.auth) setStatus('needAuth', e.message); else if (e.offline) setStatus('offline', e.message); else { console.error(e); setStatus('error', e.message); }
          // removed from the organization by an admin -> stop sharing; the next start shows "not invited"
          if (e.status === 403 && !(await C.findOrg().catch(() => 'unknown'))) { S.setSetting('cloud', {}); await S.flush(); M.toast('組織から外されたため、データの共有を終了しました', 6000); setTimeout(() => location.reload(), 2500); }
        }
      } while (again);
      running = null;
    })();
    return running;
  };
  function refresh() {
    const a = document.activeElement;
    if (document.querySelector('.modal-back')) { M._dirtyWhileModal = true; return; }
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.id !== 'global-search') { pendingRender = true; return; }
    M.render();
  }
  let pendingRender = false;
  document.addEventListener('focusout', () => setTimeout(() => { const a = document.activeElement; if (pendingRender && !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) && !document.querySelector('.modal-back')) { pendingRender = false; M.render(); } }, 80));

  // automatic: soon after a save that changed the shared data, when the screen comes back, every 20 seconds while open
  // (the sync itself saves settings such as the sync time: that alone must not start another sync)
  const soon = U.debounce(() => {
    if (!C.enabled() || applying) return;
    if (running) return soon(); // look again after the sync in progress
    if (lastHash === null || M.Sync.hash(shared()) !== lastHash) C.sync();
  }, 2000);
  M.on('save-status', () => { if (C.enabled() && !applying && S.saveStatus() === 'saved') soon(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && C.enabled()) C.sync(); });
  window.addEventListener('online', () => { if (C.enabled()) C.sync(); });
  setInterval(() => { if (document.visibilityState === 'visible' && C.enabled() && navigator.onLine !== false && !running) C.sync(); }, 20000);

  // invite only: the app opens only for members of an organization (checked once per device, then remembered)
  C.gate = async () => {
    if (C.enabled()) return true;
    const A = M.Auth;
    const relogin = () => { A.showMessage('もう一度ログインしてください', '招待されているかを確認するため、Googleでログインし直してください。', [['ログインし直す', () => A.logoutNow(), true]]); return false; };
    try {
      if (!(await C.ensureAuth())) return relogin();
      const org = await C.findOrg();
      if (org) { await join(org); return true; }
    } catch (e) {
      console.warn('gate', e);
      if (e.offline) { A.showMessage('インターネットに接続してください', 'この端末で初めて使うときは、招待されているかの確認のためにインターネット接続が必要です。', [['もう一度試す', () => location.reload(), true]]); return false; }
      if (e.auth) return relogin();
      // "not invited" only when the membership is really missing (not found / refused); a server hiccup asks to try again
      if (e.status !== 403) { A.showMessage('通信できませんでした', '招待されているかを確認できませんでした（サーバーとの通信がうまくいきませんでした）。\nしばらくしてから、もう一度開いてください。', [['もう一度試す', () => location.reload(), true], ['別のアカウントでログイン', () => A.logoutNow()]]); return false; }
    }
    A.showMessage('このアカウントは招待されていません', '「' + me() + '」は、まだどの組織にも招待されていません。\n使うには、組織の管理者に、このメールアドレスでの招待を依頼してください。', [['別のアカウントでログイン', () => A.logoutNow(), true], ['もう一度確認する', () => location.reload()]]);
    return false;
  };

  // on start: find out whether this account belongs to an organization (an admin may have added it)
  C.init = async () => {
    if (!M.Auth?.current() || window.MOS_DB_NAME) return;
    try {
      if (!(await C.ensureAuth())) { setStatus(C.enabled() ? 'needAuth' : 'off'); return; }
      if (C.enabled()) { C.sync(); return; }
      const org = await C.findOrg();
      if (!org) { setStatus('off'); return; }
      await join(org);
    } catch (e) { if (e.offline) setStatus('offline', e.message); else console.warn('cloud init', e); }
  };
  async function join(org, { created } = {}) {
    const st = S.state(); const hasData = st.businesses.length > 0 || st.records.length > 0;
    let share = true;
    if (!created && hasData) share = await M.confirm('組織「' + org.name + '」のメンバーとして登録されています。\nこの端末にあるあなたのデータ（事業 ' + st.businesses.length + '件・データ ' + st.records.length + '件）も、組織で共有しますか？\n\n・共有する → 組織のメンバー全員が見られるようになります\n・共有しない → 組織のデータだけを受け取ります（あなたのデータは組織には送りません）', '共有する', false, '共有しない');
    // 共有しない: remember what is on this device now, so that editing it later does not send it either
    setCfg({ orgId: org.orgId, orgName: org.name, role: org.role, lastPull: '', lastPush: share ? '' : U.now(), privateIds: share ? [] : C.localIds(st) });
    if (S.settings().sync?.enabled) S.setSetting('sync', Object.assign({}, S.settings().sync, { enabled: false })); // the team database replaces the personal Drive sync
    M.toast('組織「' + org.name + '」のデータ共有を開始しました', 4000);
    await C.sync();
    M.render();
  }
  C.create = async () => { M.toast(NO_NEW_ORG, 6000); }; // invite only (new organizations are not made from the app)
  C.leave = async () => {
    if (!await M.confirm('この端末で組織のデータ共有をやめます。\n・この端末のデータはそのまま残ります（以後は他のメンバーの変更が届きません）\n・組織のデータや他のメンバーには影響しません', 'やめる')) return;
    S.setSetting('cloud', {}); setStatus('off'); M.render();
  };
  C.connectTap = async () => { // topbar ☁ / settings: sign in again if needed, then sync
    try { if (!(await C.ensureAuth())) { await M.Google.authorize(); await C.ensureAuth(); } } catch (e) { M.toast(e.message, 5000); return; }
    if (C.enabled()) await C.sync(); else await C.init();
  };

  // ================= invitation e-mail =================
  C.appUrl = () => location.origin + location.pathname.replace(/[^/]*$/, '');
  C.inviteText = (email) => {
    const org = cfg().orgName || '組織', from = String((cfg().members || []).find(m => low(m.email) === me())?.name || '').trim() || M.Auth?.current()?.name || me();
    return {
      to: email,
      subject: '【Marketing OS】' + org + ' への招待',
      text: [
        'こんにちは。', '', from + ' さんから、マーケティング管理アプリ「Marketing OS」の組織「' + org + '」に招待されました。', '',
        '■ はじめ方（1分）',
        '1. 次のURLを開きます（スマホでもPCでも使えます）', '   ' + C.appUrl(), '',
        '2. 「Googleでログイン」を押し、このメールアドレス（' + email + '）のGoogleアカウントを選びます', '',
        '3. ログインすると、組織のデータが表示されます', '   ※「このアプリは確認されていません」と表示された場合は「続行」を押してください', '',
        '■ スマホのホーム画面に追加するには', 'Chromeで上のURLを開き、右上の「︙」→「アプリをインストール」（iPhoneのSafariは共有ボタン →「ホーム画面に追加」）', '',
        'わからないことがあれば、' + from + ' さんにお問い合わせください。',
      ].join('\n'),
    };
  };
  C.inviteDialog = (email) => {
    const msg = C.inviteText(email);
    const area = h('textarea', { rows: 12, readonly: true, style: { fontSize: '13px' } }, msg.text);
    const mailto = 'mailto:' + encodeURIComponent(email) + '?subject=' + encodeURIComponent(msg.subject) + '&body=' + encodeURIComponent(msg.text);
    const m = M.modal({
      kind: 'dialog', title: '招待メールを送る',
      body: h('div', h('p.small', h('b', '宛先：'), email), h('p.small', h('b', '件名：'), msg.subject), area,
        h('div', { style: { display: 'grid', gap: '8px', marginTop: '10px' } },
          M.GApps?.enabled() ? h('button.btn.primary', { style: { justifyContent: 'center' }, on: { click: async () => {
            if (!await M.confirm(email + ' に招待メールを送信します（あなたのGmailから送られます）。', '送信する')) return;
            try { await M.GApps.sendMail(msg); m.close(); M.toast(email + ' に招待メールを送りました', 4000); } catch (e) { M.toast(e.message, 6000); }
          } } }, '✉ Gmailからそのまま送信') : null,
          h('a.btn' + (M.GApps?.enabled() ? '' : '.primary'), { href: mailto, style: { justifyContent: 'center' } }, '📮 メールアプリで送る（内容は入力済み）'),
          h('button.btn', { style: { justifyContent: 'center' }, on: { click: async () => { try { await navigator.clipboard.writeText(msg.subject + '\n\n' + msg.text); M.toast('コピーしました。LINEやチャットに貼り付けて送れます'); } catch (e) { area.select(); M.toast('文面を選択しました。コピーして使ってください'); } } } }, '📋 文面をコピー（LINE・チャットで送る）'))),
    });
  };

  // ================= UI =================
  const LABEL = { ok: ['共有中', 'ok'], syncing: ['同期中…', 'info'], needAuth: ['ログインの確認が必要', 'warn'], error: ['エラー', 'bad'], offline: ['オフライン（つながると送ります）', 'warn'], off: ['未接続', ''] };
  C.statusLine = () => {
    const [l, k] = LABEL[C.status] || LABEL.off;
    return h('span.small.cloud-state', M.UI.badge(l, k), cfg().lastSync ? ' 最終同期：' + U.dt(cfg().lastSync) : '', C.message && C.status !== 'ok' ? h('span', { style: { color: 'var(--bad)' } }, ' ' + C.message) : null);
  };
  M.on('cloud-status', () => document.querySelectorAll('.cloud-state').forEach(el => el.replaceWith(C.statusLine())));

  C.settingsCard = () => {
    const card = h('div.card', { style: { marginTop: '14px' } }, h('h2', 'チーム（組織）でデータを共有'));
    if (!M.Auth?.current()) { card.append(h('p.small', 'ログインした状態で使えます。')); return card; }
    if (!C.enabled()) {
      card.append(
        h('p.small', '組織のメンバーになると、事業・リサーチ・施策・タスクなどのデータを、組織のメンバー全員で共有できます。変更は数秒〜20秒ほどで、ほかのメンバーの画面にも届きます。'),
        h('ul.small',
          h('li', NO_NEW_ORG),
          h('li', 'メンバーとして追加された人は、次にアプリを開くと自動で組織につながります。'),
          h('li', 'データはGoogleのデータベース（Firebase・東京）に保存され、組織のメンバーだけが読み書きできます（無料プランの範囲）。')),
        h('div.row', h('button.btn.primary', { on: { click: () => C.connectTap().then(() => { if (!C.enabled()) M.toast('まだどの組織のメンバーにも登録されていません', 4000); }) } }, '招待されているか確認')),
        h('p', C.statusLine()));
      return card;
    }
    const c = cfg(); const isAdmin = c.role === 'admin';
    const list = h('div.list', h('div.empty', h('div.spinner'), 'メンバーを読み込み中…'));
    const notice = h('div'); // 「あなたの名前を登録してください」 (only while your name is empty)
    const nameBtn = (m) => h('button.btn.sm', { title: m.email === me() ? 'あなたの名前を登録・変更' : 'この人の名前を登録・変更', on: { click: () => C.editName(m.email) } }, '✎ 名前');
    const loadMembers = () => C.refreshMembers().then(ms => {
      list.innerHTML = ''; notice.innerHTML = '';
      const mine = ms.find(m => m.email === me());
      if (mine && !String(mine.name || '').trim()) notice.append(h('div.sugg.info', { style: { marginTop: '8px' } }, 'あなたの名前を登録してください。担当者を選ぶときやチームの画面で、メールアドレスの代わりに表示されます。', ' ', h('button.btn.sm', { on: { click: () => C.editName(me()) } }, '✎ 名前を登録')));
      ms.forEach(m => list.append(h('div.list-item',
        h('div.grow', h('b', String(m.name || '').trim() || m.email.split('@')[0]), m.email === me() ? h('span.small.muted', '（あなた）') : null, h('div.small.muted', m.email)),
        isAdmin && m.email !== me()
          ? h('div.row', (() => { const s = h('select', { style: { width: 'auto' } }, [['admin', '管理者'], ['member', 'メンバー']].map(([v, l]) => h('option', { value: v, selected: m.role === v }, l))); s.addEventListener('change', () => C.setRole(m.email, s.value).then(() => M.toast('役割を変更しました')).catch(e => M.toast(e.message, 5000))); return s; })(),
            nameBtn(m),
            h('button.btn.sm', { title: '招待メールを送る', on: { click: () => C.inviteDialog(m.email) } }, '✉ 招待'),
            h('button.btn.sm.danger', { on: { click: async () => { if (await M.confirm((String(m.name || '').trim() ? m.name + '（' + m.email + '）' : m.email) + ' を組織から外しますか？\nこの人は組織のデータを見られなくなります（この人の端末に残っている分は消えません）。', '外す', true)) { C.removeMember(m.email).then(() => { M.toast('外しました'); loadMembers(); }).catch(e => M.toast(e.message, 5000)); } } } }, '外す'))
          : h('div.row', M.UI.badge(m.role === 'admin' ? '管理者' : 'メンバー', m.role === 'admin' ? 'info' : ''), m.email === me() ? nameBtn(m) : null))));
    }).catch(e => { list.innerHTML = ''; list.append(h('div.sugg.bad', e.message)); });
    loadMembers();
    const email = h('input', { type: 'email', placeholder: '追加する人のGmailアドレス' });
    const newName = h('input', { type: 'text', placeholder: '名前（任意）', maxlength: C.NAME_MAX, style: { width: 'auto', minWidth: '0', flex: '1 1 140px' } });
    const role = h('select', { style: { width: 'auto' } }, h('option', { value: 'member' }, 'メンバー'), h('option', { value: 'admin' }, '管理者'));
    card.append(
      h('p', h('b', c.orgName || '組織'), '　', M.UI.badge(isAdmin ? 'あなたは管理者' : 'あなたはメンバー', isAdmin ? 'info' : '')),
      h('p', C.statusLine()),
      h('div.row', h('button.btn.primary', { on: { click: () => C.connectTap().then(() => M.toast(C.status === 'ok' ? '同期しました' : C.message, 4000)) } }, '今すぐ同期'), h('button.btn', { on: { click: () => C.leave() } }, 'この端末で共有をやめる')),
      h('h3', { style: { marginTop: '14px' } }, 'メンバー'), notice, list,
      isAdmin ? h('div', { style: { marginTop: '10px' } },
        h('div.row', email, newName, role, h('button.btn', { on: { click: () => { const to = email.value.trim(); C.addMember(to, role.value, newName.value).then(() => { email.value = ''; newName.value = ''; loadMembers(); C.inviteDialog(to); }).catch(e => M.toast(e.message, 5000)); } } }, '＋ メンバーを追加して招待')),
        h('p.small.muted', '追加すると招待メールの画面が開きます。招待された人は、そのGmailアドレスでGoogleログインするだけで使い始められます。名前は空欄でもかまいません（本人があとから登録できます）。')) : null);
    return card;
  };
})(window.MOS);
