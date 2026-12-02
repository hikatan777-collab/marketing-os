/* Marketing OS — core: DOM helper, store (IndexedDB), router, UI primitives */
'use strict';
window.MOS = window.MOS || {};

(function (M) {
  // ---------- utils ----------
  const U = M.U = {};
  U.uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  U.now = () => new Date().toISOString();
  U.today = () => new Date().toISOString().slice(0, 10);
  U.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.isBlank = (v) => v == null || v === '' || (Array.isArray(v) && v.length === 0);
  U.num = (v) => {
    if (v == null || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    const n = Number(String(v).replace(/[,，\s¥￥円%]/g, ''));
    return isFinite(n) ? n : null;
  };
  U.fmt = (v, opt = {}) => {
    if (v == null || !isFinite(v)) return opt.empty ?? '—';
    const d = opt.digits ?? (Math.abs(v) < 10 && v % 1 !== 0 ? 2 : (v % 1 !== 0 ? 1 : 0));
    const s = Math.abs(Number(v)).toLocaleString('ja-JP', { maximumFractionDigits: d, minimumFractionDigits: opt.fixed ? d : 0 });
    return (v < 0 ? '-' : '') + (opt.prefix || '') + s + (opt.suffix || '');
  };
  U.yen = (v) => U.fmt(v, { prefix: '¥', digits: 0 });
  U.pct = (v, d = 1) => U.fmt(v, { suffix: '%', digits: d });
  U.date = (iso) => iso ? String(iso).slice(0, 10) : '';
  U.dt = (iso) => iso ? new Date(iso).toLocaleString('ja-JP', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
  U.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  U.clone = (o) => JSON.parse(JSON.stringify(o));
  U.truncate = (s, n = 60) => { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; };
  U.download = (name, content, mime = 'text/plain') => {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  // CSV (export). A cell starting with = + - @ (or tab / CR) would run as a formula in Excel: put ' in front. Plain numbers stay as they are
  U.toCSV = (rows) => rows.map(r => r.map(c => {
    // breakdown lines [{name, qty, unit, unitPrice}] → 「材料A 0.5kg×1200」 so the CSV stays readable
    const cellText = (x) => (x && typeof x === 'object') ? [x.name, (x.qty ?? '') + (x.unit || ''), x.unitPrice != null ? '×' + x.unitPrice : ''].filter(v => v !== '' && v != null).join(' ') || JSON.stringify(x) : x;
    let s = c == null ? '' : (Array.isArray(c) ? c.map(cellText).join('|') : String(cellText(c)));
    if (typeof c !== 'number' && /^[=+\-@\t\r]/.test(s) && !/^[+-]?\d[\d,]*(\.\d+)?%?$/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(',')).join('\r\n');
  U.parseCSV = (text) => {
    text = text.replace(/^﻿/, '');
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    // undo the ' that toCSV puts before = + - @ (so export → import gives back the same text)
    return rows.filter(r => r.some(c => c.trim() !== '')).map(r => r.map(c => /^'[=+\-@\t\r]/.test(c) ? c.slice(1) : c));
  };
  U.pickFile = (accept, multiple = false) => new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept || ''; i.multiple = multiple;
    i.onchange = () => res(multiple ? [...i.files] : i.files[0]); i.click();
  });
  U.readText = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsText(file); });

  // ---------- DOM helper ----------
  // h('div.cls#id', {attrs, on:{click}}, children...)
  M.h = function h(sel, attrs, ...kids) {
    if (attrs == null || typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs)) { kids.unshift(attrs); attrs = {}; }
    const m = sel.match(/^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i);
    const el = document.createElement((m && m[1]) || 'div');
    if (m && m[2]) m[2].replace(/([.#])([\w-]+)/g, (_, t, n) => { if (t === '.') el.classList.add(n); else el.id = n; });
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
      else if (k === 'class') String(v).split(/\s+/).filter(Boolean).forEach(c => el.classList.add(c));
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'open') el[k] = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    const add = (c) => {
      if (c == null || c === false) return;
      if (Array.isArray(c)) c.forEach(add);
      else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    };
    kids.forEach(add);
    return el;
  };
  const h = M.h;

  // ---------- Event bus ----------
  const listeners = {};
  M.on = (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); };
  M.emit = (ev, data) => (listeners[ev] || []).forEach(fn => { try { fn(data); } catch (e) { console.error(e); } });

  // ---------- IndexedDB persistence ----------
  let DB_NAME = window.MOS_DB_NAME || 'marketing-os'; const DB_VER = 1; // tests use a separate database
  // each signed-in Google account gets its own database on a shared device (js/auth.js decides the name)
  M.setDatabase = (name) => { if (!window.MOS_DB_NAME && name) DB_NAME = name; };
  let idb = null;
  function openDB() {
    return new Promise((res) => {
      if (!window.indexedDB) return res(null);
      try {
        const r = indexedDB.open(DB_NAME, DB_VER);
        r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv'); if (!d.objectStoreNames.contains('files')) d.createObjectStore('files'); };
        r.onsuccess = () => res(r.result);
        r.onerror = () => res(null);
      } catch (e) { res(null); }
    });
  }
  function idbGet(store, key) {
    return new Promise((res) => {
      if (!idb) return res(undefined);
      const tx = idb.transaction(store, 'readonly'); const rq = tx.objectStore(store).get(key);
      rq.onsuccess = () => res(rq.result); rq.onerror = () => res(undefined);
    });
  }
  function idbPut(store, key, val) {
    return new Promise((res, rej) => {
      if (!idb) return rej(new Error('IndexedDB unavailable'));
      const tx = idb.transaction(store, 'readwrite'); tx.objectStore(store).put(val, key);
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
  }
  function idbDel(store, key) {
    return new Promise((res) => { if (!idb) return res(); const tx = idb.transaction(store, 'readwrite'); tx.objectStore(store).delete(key); tx.oncomplete = () => res(); tx.onerror = () => res(); });
  }
  function idbAll(store) {
    return new Promise((res) => {
      if (!idb) return res([]);
      const out = []; const tx = idb.transaction(store, 'readonly'); const cur = tx.objectStore(store).openCursor();
      cur.onsuccess = () => { const c = cur.result; if (c) { out.push([c.key, c.value]); c.continue(); } else res(out); };
      cur.onerror = () => res(out);
    });
  }

  // ---------- Store ----------
  const SCHEMA_VERSION = 1;
  const blankState = () => ({
    schemaVersion: SCHEMA_VERSION,
    currentBusinessId: null,
    businesses: [],
    records: [],
    docs: {},
    activity: [],
    tombstones: {}, // id -> deletedAt. Lets a deletion on one device reach the other when syncing
    settings: { theme: 'light', navClosed: {}, userName: '' },
  });
  let state = blankState();
  const S = M.Store = {};
  S.ready = false;
  S.persistMode = 'indexeddb';

  S.load = async () => {
    idb = await openDB();
    let saved = await idbGet('kv', 'state');
    if (!saved) { try { const ls = localStorage.getItem(DB_NAME + '-state'); if (ls) saved = JSON.parse(ls); } catch (e) { } }
    if (!idb) S.persistMode = 'localstorage';
    state = saved ? migrate(saved) : blankState(); // (can be called again after switching the database)
    S.ready = true;
  };
  function migrate(s) {
    const b = blankState();
    const out = Object.assign(b, s);
    out.settings = Object.assign(blankState().settings, s.settings || {});
    out.docs = s.docs || {};
    out.records = s.records || [];
    out.tombstones = s.tombstones || {};
    out.schemaVersion = SCHEMA_VERSION;
    return out;
  }
  let saveTimer = null, saveState = 'saved';
  S.saveStatus = () => saveState;
  const doSave = async () => {
    saveState = 'saving'; M.emit('save-status');
    try {
      if (idb) await idbPut('kv', 'state', state);
      else localStorage.setItem(DB_NAME + '-state', JSON.stringify(state));
      saveState = 'saved';
    } catch (e) { console.error(e); saveState = 'error'; M.toast('保存に失敗しました: ' + e.message); }
    M.emit('save-status');
  };
  S.save = () => { saveState = 'pending'; clearTimeout(saveTimer); saveTimer = setTimeout(doSave, 300); };
  S.flush = () => { clearTimeout(saveTimer); return doSave(); };
  window.addEventListener('beforeunload', () => { if (saveState === 'pending') doSave(); });

  S.state = () => state;
  S.settings = () => state.settings;
  S.setSetting = (k, v) => { state.settings[k] = v; S.save(); M.emit('settings', k); };

  // Businesses
  S.businesses = () => state.businesses;
  S.currentBizId = () => state.currentBusinessId;
  S.currentBiz = () => state.businesses.find(b => b.id === state.currentBusinessId) || null;
  S.setCurrentBiz = (id) => { state.currentBusinessId = id; S.save(); M.emit('biz-changed'); };
  // who made the change (signed-in Google account; used when a team shares the data)
  const who = () => M.Auth?.current()?.email || undefined;
  S.createBiz = (data) => {
    const b = { id: U.uid('biz_'), createdAt: U.now(), updatedAt: U.now(), updatedBy: who(), data: Object.assign({ mode: 'build' }, data) };
    state.businesses.push(b); state.currentBusinessId = b.id;
    S.log('事業「' + (data.name || '名称未設定') + '」を作成しました', '#/business', b.id);
    S.save(); M.emit('biz-changed'); return b;
  };
  S.updateBiz = (id, data, opts = {}) => {
    const b = state.businesses.find(x => x.id === id); if (!b) return;
    b.data = Object.assign({}, b.data, data); b.updatedAt = U.now(); b.updatedBy = who(); S.save(); if (!opts.quiet) M.emit('data', { type: 'business' });
  };
  S.removeBiz = (id) => {
    const at = U.now();
    state.tombstones[id] = at;
    state.records.filter(r => r.bizId === id).forEach(r => { state.tombstones[r.id] = at; });
    state.businesses = state.businesses.filter(b => b.id !== id);
    const fileIds = state.records.filter(r => r.bizId === id).flatMap(r => collectFileIds(r.data));
    state.records = state.records.filter(r => r.bizId !== id);
    delete state.docs[id];
    state.activity = state.activity.filter(a => a.bizId !== id);
    fileIds.forEach(f => idbDel('files', f));
    if (state.currentBusinessId === id) state.currentBusinessId = state.businesses[0]?.id || null;
    S.save(); M.emit('biz-changed');
  };

  // Records
  S.list = (type, bizId = state.currentBusinessId) => state.records.filter(r => r.type === type && r.bizId === bizId);
  S.listAll = (bizId = state.currentBusinessId) => state.records.filter(r => r.bizId === bizId);
  S.get = (id) => state.records.find(r => r.id === id) || null;
  S.create = (type, data = {}, opts = {}) => {
    const bizId = opts.bizId || state.currentBusinessId;
    const r = { id: U.uid(type.slice(0, 3) + '_'), type, bizId, createdAt: U.now(), updatedAt: U.now(), createdBy: who(), updatedBy: who(), data: Object.assign({}, data), history: [] };
    state.records.push(r);
    const def = M.ENTITIES && M.ENTITIES[type];
    if (!opts.silent) S.log((def ? def.label : type) + '「' + S.titleOf(r) + '」を登録', '#/' + (def?.route || type) + '?open=' + r.id);
    S.save(); M.emit('data', { type, id: r.id }); return r;
  };
  S.update = (id, data, opts = {}) => {
    const r = S.get(id); if (!r) return null;
    const changed = Object.keys(data).filter(k => JSON.stringify(r.data[k]) !== JSON.stringify(data[k]));
    if (!changed.length) return r;
    if (opts.track !== false) {
      r.history = r.history || [];
      r.history.unshift({ at: U.now(), by: who(), fields: changed, before: Object.fromEntries(changed.map(k => [k, r.data[k]])) });
      r.history = r.history.slice(0, 40);
    }
    r.data = Object.assign({}, r.data, data); r.updatedAt = U.now(); r.updatedBy = who();
    S.save(); if (!opts.quiet) M.emit('data', { type: r.type, id }); return r;
  };
  S.remove = (id) => {
    const r = S.get(id); if (!r) return;
    collectFileIds(r.data).forEach(f => idbDel('files', f));
    state.tombstones[id] = U.now();
    state.records = state.records.filter(x => x.id !== id);
    // clean references
    state.records.forEach(x => { for (const [k, v] of Object.entries(x.data)) if (Array.isArray(v) && v.includes(id)) { x.data[k] = v.filter(i => i !== id); x.updatedAt = U.now(); } });
    S.save(); M.emit('data', { type: r.type, id });
  };
  S.titleOf = (r) => {
    if (!r) return '(削除済み)';
    const def = M.ENTITIES && M.ENTITIES[r.type];
    const f = def?.titleField || 'title';
    return r.data[f] || r.data.title || r.data.name || '(無題)';
  };
  S.backlinks = (id) => state.records.filter(r => r.bizId === state.currentBusinessId && Object.values(r.data).some(v => Array.isArray(v) && v.includes(id)));

  function collectFileIds(data) {
    const out = [];
    Object.values(data || {}).forEach(v => { if (Array.isArray(v)) v.forEach(x => { if (x && typeof x === 'object' && x.fileId) out.push(x.fileId); }); });
    return out;
  }

  // Docs (singleton per business: SWOT, journey, simulator...)
  S.doc = (key, def = {}) => {
    const b = state.currentBusinessId; if (!b) return U.clone(def);
    state.docs[b] = state.docs[b] || {};
    if (!state.docs[b][key]) state.docs[b][key] = Object.assign(U.clone(def), { _versions: [] });
    return state.docs[b][key];
  };
  S.hasDoc = (key) => { const b = state.currentBusinessId; return !!(b && state.docs[b] && state.docs[b][key]); };
  S.saveDoc = (key, obj, opts = {}) => {
    const b = state.currentBusinessId; if (!b) return;
    state.docs[b] = state.docs[b] || {};
    obj._updatedAt = U.now(); obj._updatedBy = who();
    state.docs[b][key] = obj;
    S.save(); if (!opts.quiet) M.emit('data', { type: 'doc:' + key });
  };
  // explicit snapshot (update history)
  S.snapshotDoc = (key, note) => {
    const d = S.doc(key); const snap = U.clone(d); delete snap._versions;
    d._versions = d._versions || [];
    d._versions.unshift({ at: U.now(), note: note || '', data: snap });
    d._versions = d._versions.slice(0, 30);
    S.saveDoc(key, d);
    S.log('「' + (M.DOC_LABELS?.[key] || key) + '」の版を保存: ' + (note || ''), '#/' + key);
  };

  // Activity
  S.log = (text, link, bizId) => {
    state.activity.unshift({ at: U.now(), bizId: bizId || state.currentBusinessId, text, link });
    state.activity = state.activity.slice(0, 300);
  };
  S.activity = (n = 10) => state.activity.filter(a => a.bizId === state.currentBusinessId).slice(0, n);

  // Files (attachments)
  const urlCache = {};
  S.putFile = async (file) => {
    const id = U.uid('file_');
    if (!idb) throw new Error('このブラウザではファイル添付を保存できません (IndexedDB 無効)');
    await idbPut('files', id, file);
    return { fileId: id, name: file.name, type: file.type, size: file.size, addedAt: U.now() };
  };
  S.fileURL = async (fileId) => {
    if (urlCache[fileId]) return urlCache[fileId];
    const blob = await idbGet('files', fileId); if (!blob) return null;
    return (urlCache[fileId] = URL.createObjectURL(blob));
  };
  S.fileBlob = (fileId) => idbGet('files', fileId);
  S.deleteFile = (fileId) => idbDel('files', fileId);
  S.putFileWithId = (fileId, file) => idbPut('files', fileId, file); // used by sync (attachment from the other device)

  // Sync (js/sync.js): the shared part of the data. settings / currentBusinessId stay per device.
  S.syncData = () => U.clone({ businesses: state.businesses, records: state.records, docs: state.docs, activity: state.activity, tombstones: state.tombstones || {} });
  S.applySyncData = async (d) => {
    Object.assign(state, { businesses: d.businesses, records: d.records, docs: d.docs, activity: d.activity, tombstones: d.tombstones });
    if (!state.businesses.some(b => b.id === state.currentBusinessId)) state.currentBusinessId = state.businesses[0]?.id || null;
    await S.flush();
  };

  // team sharing (js/cloud.js) after deleting / restoring: stay in the organization, but download all of its data again on the next sync
  const resetCloud = (c) => (c && c.orgId ? Object.assign({}, c, { lastPull: '', lastPush: '' }) : c);

  // Backup
  S.exportJSON = async (withFiles = true) => {
    const out = { app: 'Marketing OS', exportedAt: U.now(), state: U.clone(state), files: {} };
    out.state.settings.apiKey = ''; // never export secrets
    if (withFiles) {
      for (const [k, blob] of await idbAll('files')) {
        out.files[k] = { type: blob.type, name: blob.name, data: await blobToB64(blob) };
      }
    }
    return JSON.stringify(out);
  };
  S.importJSON = async (text) => {
    const obj = JSON.parse(text);
    if (!obj || !obj.state || !Array.isArray(obj.state.businesses)) throw new Error('Marketing OS のバックアップ形式ではありません');
    const keepSync = state.settings.sync, keepCloud = state.settings.cloud; // sync / team connection belongs to this device, not to the backup
    state = migrate(obj.state); delete state.settings.apiKey;
    if (keepSync) state.settings.sync = keepSync; else delete state.settings.sync;
    if (keepCloud) state.settings.cloud = resetCloud(keepCloud); else delete state.settings.cloud;
    M.Cloud?.forget?.();
    for (const [k, f] of Object.entries(obj.files || {})) {
      const blob = b64ToBlob(f.data, f.type); try { blob.name = f.name; } catch (e) { }
      await idbPut('files', k, new File([blob], f.name || k, { type: f.type }));
    }
    await S.flush(); M.emit('biz-changed');
  };
  S.resetAll = async () => {
    const keep = state.settings; state = blankState(); state.settings = keep;
    if (keep.sync) keep.sync = { enabled: false }; // otherwise the next sync would bring everything back from Google Drive
    if (keep.cloud) keep.cloud = resetCloud(keep.cloud); M.Cloud?.forget?.();
    for (const [k] of await idbAll('files')) await idbDel('files', k);
    await S.flush(); M.emit('biz-changed');
  };
  function blobToB64(blob) { return new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.readAsDataURL(blob); }); }
  function b64ToBlob(b64, type) { const bin = atob(b64); const arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); return new Blob([arr], { type }); }

  // ---------- Router ----------
  M.routes = {};
  M.route = (name, fn) => { M.routes[name] = fn; };
  M.parseHash = () => {
    const raw = location.hash.replace(/^#\/?/, '');
    const [path, qs] = raw.split('?');
    const params = Object.fromEntries(new URLSearchParams(qs || ''));
    return { name: path || 'home', params };
  };
  M.go = (hash) => { if (location.hash === hash) M.render(); else location.hash = hash; };

  // ---------- UI primitives ----------
  M.toast = (msg, ms = 2600) => {
    const el = h('div.toast', msg); document.getElementById('toast-root').appendChild(el);
    setTimeout(() => el.remove(), ms);
  };
  // Drawer / dialog. returns {close, el}
  M.modal = ({ title, body, foot, kind = 'drawer', onClose, wide }) => {
    const root = document.getElementById('modal-root');
    const back = h('div.modal-back' + (kind === 'dialog' ? '.center' : ''));
    const box = h(kind === 'dialog' ? 'div.dialog' : 'div.drawer');
    if (wide) box.style.width = 'min(1100px, 100%)';
    const close = () => { back.remove(); document.removeEventListener('keydown', esc); onClose && onClose(); };
    // closing by ✕ / Esc / outside tap asks first when an edit form inside has unsaved input
    let asking = false;
    const guardedClose = async () => {
      if (asking) return;
      if (M.formDirty?.(back)) {
        asking = true;
        const ok = await M.confirm('入力した内容が保存されていません。閉じますか？', '閉じる', true, '入力に戻る');
        asking = false;
        if (!ok) return;
      }
      close();
    };
    const esc = (e) => { if (e.key === 'Escape' && back.parentNode && back === root.lastElementChild) guardedClose(); };
    document.addEventListener('keydown', esc);
    back.addEventListener('mousedown', (e) => { if (e.target === back) guardedClose(); });
    box.append(
      h('div.modal-head', h('h2', { style: { margin: 0 } }, title), h('button.btn.ghost', { on: { click: guardedClose }, 'aria-label': '閉じる' }, '✕')),
      h('div.modal-body', body));
    if (foot) box.append(h('div.modal-foot', foot));
    back.appendChild(box); root.appendChild(back);
    return { close, el: box };
  };
  M.confirm = (msg, okLabel = 'OK', danger = false, cancelLabel = 'キャンセル') => new Promise(res => {
    let done = false;
    const m = M.modal({
      kind: 'dialog', title: '確認', body: h('p', { style: { whiteSpace: 'pre-wrap' } }, msg),
      foot: [h('span'), h('div.row',
        h('button.btn', { on: { click: () => { done = true; m.close(); res(false); } } }, cancelLabel),
        h('button.btn' + (danger ? '.danger' : '.primary'), { on: { click: () => { done = true; m.close(); res(true); } } }, okLabel))],
      onClose: () => { if (!done) res(false); }
    });
  });
  M.prompt = (title, label, def = '') => new Promise(res => {
    const inp = h('input', { type: 'text', value: def });
    let done = false;
    const ok = () => { done = true; m.close(); res(inp.value.trim()); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
    const m = M.modal({
      kind: 'dialog', title, body: h('div.field', h('label.fl', label), inp),
      foot: [h('span'), h('div.row', h('button.btn', { on: { click: () => { done = true; m.close(); res(null); } } }, 'キャンセル'), h('button.btn.primary', { on: { click: ok } }, 'OK'))],
      onClose: () => { if (!done) res(null); }
    });
    setTimeout(() => inp.focus(), 30);
  });
})(window.MOS);
