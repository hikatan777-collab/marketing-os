/* Marketing OS — link with Google apps (uses js/google.js for sign-in)
   - Google Calendar (two-way): the app writes initiative periods / deadlines / publish dates / experiments / goal deadline
     and tasks (all-day on their 予定日 = data.date, or the 期限 when there is none; in a team only my own tasks)
     into its own calendar "Marketing OS". If a date is moved there in Google Calendar, the app follows.
     Your own Google Calendar events are shown in the app's calendar (read only).
   - Google ToDo / Tasks (two-way): the app's tasks <-> the list "Marketing OS" (title, due date, done).
     Tasks added in that list on Google are imported. Deleting on one side deletes on the other.
   - Gmail: search / read mail in the app and turn it into a task or customer research, create drafts,
     and a daily summary mail to yourself (sent when the app is open and signed in to Google). */
'use strict';
(function (M) {
  const { h, U, Store: S } = M;
  const G = M.Google;
  const X = M.GApps = { status: 'off', message: '' };
  const SC = () => G.SCOPES.apps;
  const CAL = 'https://www.googleapis.com/calendar/v3';
  const TASKS = 'https://tasks.googleapis.com/tasks/v1';
  const GM = 'https://gmail.googleapis.com/gmail/v1/users/me';
  const NAME = 'Marketing OS';
  const enc = encodeURIComponent;
  const j = (url, opt) => G.json(url, opt, SC());
  const body = (method, data) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const localDate = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

  const cfg = () => S.settings().gapps || {};
  const setCfg = (patch) => S.setSetting('gapps', Object.assign({}, cfg(), patch));
  X.enabled = () => !!cfg().enabled;
  X.ready = () => X.enabled() && !!G.token(SC());
  const setStatus = (status, message = '') => { X.status = status; X.message = message; M.emit('gapps-status'); };

  // ================= Google Calendar =================
  const liveBiz = () => { const st = S.state(); return new Set(st.businesses.map(b => b.id)); };
  // events the app wants in its Google calendar. field(s) = which record dates follow a move made in Google
  X.desiredEvents = () => {
    const st = S.state(); const biz = liveBiz(); const multi = st.businesses.length > 1;
    const bname = (id) => st.businesses.find(b => b.id === id)?.data.name || '';
    const pre = (bizId) => (multi ? '[' + bname(bizId) + '] ' : '');
    const out = [];
    const add = (key, title, from, to, recId, fields) => { if (isDate(from) && (!to || isDate(to)) && (!to || to >= from)) out.push({ key, title, from, to: to || from, recId, fields }); };
    // tasks: in a team only my own tasks go to my calendar (like Google ToDo); working alone, all tasks
    const team = !!M.Cloud?.enabled();
    for (const r of st.records) {
      if (!biz.has(r.bizId)) continue;
      const d = r.data || {}, t = S.titleOf(r), p = pre(r.bizId);
      if (r.type === 'initiative') {
        if (d.start && d.end) add(r.id + ':period', p + '施策：' + t, d.start, d.end, r.id, ['start', 'end']);
        else if (d.start) add(r.id + ':start', p + '施策開始：' + t, d.start, null, r.id, ['start']);
        if (d.due) add(r.id + ':due', p + '⏰施策期限：' + t, d.due, null, r.id, ['due']);
      } else if (r.type === 'content' && d.publishDate) add(r.id + ':publish', p + '📣公開：' + t, d.publishDate, null, r.id, ['publishDate']);
      else if (r.type === 'experiment' && d.start) add(r.id + ':exp', p + '🧪検証：' + t, d.start, d.end || d.start, r.id, d.end ? ['start', 'end'] : ['start']);
      // a task is an all-day event on its 予定日 (older tasks without one: on the 期限). Moving it in Google changes the 予定日
      else if (r.type === 'task' && (d.date || d.due) && (!team || M.Team?.isMine(r))) add(r.id + ':task', p + (d.status === '完了' ? '✓' : '') + 'タスク：' + t, d.date || d.due, null, r.id, ['date']);
    }
    for (const b of st.businesses) if (b.data.deadline) add(b.id + ':deadline', pre(b.id) + '🎯目標達成期限', b.data.deadline, null, null, null);
    return out;
  };
  const eventBody = (e) => ({
    summary: e.title, start: { date: e.from }, end: { date: addDays(e.to, 1) }, transparency: 'transparent',
    description: 'Marketing OS が自動で作成した予定です。内容はアプリで編集してください（日付はここで動かしてもアプリに反映されます）。',
    extendedProperties: { private: { mosKey: e.key } },
  });
  async function calendarId() {
    let id = cfg().calId;
    if (id) { try { await j(CAL + '/calendars/' + enc(id)); return id; } catch (e) { if (e.auth || e.offline || (e.status !== 404 && e.status !== 403)) throw e; } }
    const list = await j(CAL + '/users/me/calendarList?minAccessRole=owner&maxResults=250');
    const found = (list.items || []).find(c => c.summary === NAME);
    id = found ? found.id : (await j(CAL + '/calendars', body('POST', { summary: NAME, description: 'Marketing OS が自動で作成・更新するカレンダーです（施策・タスク・公開日・検証・目標期限）', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Tokyo' }))).id;
    setCfg({ calId: id });
    return id;
  }
  async function listAll(url, key) {
    const out = []; let page = '';
    do { const r = await j(url + (url.includes('?') ? '&' : '?') + (page ? 'pageToken=' + enc(page) : '')); out.push(...(r[key] || [])); page = r.nextPageToken; } while (page);
    return out;
  }
  async function syncCalendar() {
    const cid = await calendarId();
    const evs = await listAll(CAL + '/calendars/' + enc(cid) + '/events?maxResults=2500&showDeleted=false', 'items');
    const byKey = new Map();
    for (const ev of evs) { const k = ev.extendedProperties?.private?.mosKey; if (k) { if (byKey.has(k)) await j(CAL + '/calendars/' + enc(cid) + '/events/' + enc(ev.id), { method: 'DELETE' }).catch(() => { }); else byKey.set(k, ev); } }
    // 1) dates moved in Google Calendar -> app
    let pulled = 0;
    for (const e of X.desiredEvents()) {
      const ev = byKey.get(e.key); if (!ev || !e.recId || !e.fields) continue;
      const gFrom = ev.start?.date, gTo = ev.end?.date ? addDays(ev.end.date, -1) : null;
      if (!gFrom || (gFrom === e.from && gTo === e.to)) continue;
      const r = S.get(e.recId); if (!r || (ev.updated || '') <= (r.updatedAt || '')) continue;
      const patch = e.fields.length === 2 ? { [e.fields[0]]: gFrom, [e.fields[1]]: gTo } : { [e.fields[0]]: gFrom };
      S.update(r.id, patch); pulled++;
    }
    // 2) app -> Google (create / update / remove)
    const want = X.desiredEvents(); const wantKeys = new Set(want.map(e => e.key));
    for (const e of want) {
      const ev = byKey.get(e.key), b = eventBody(e);
      if (!ev) await j(CAL + '/calendars/' + enc(cid) + '/events', body('POST', b));
      else if (ev.summary !== b.summary || ev.start?.date !== b.start.date || ev.end?.date !== b.end.date) await j(CAL + '/calendars/' + enc(cid) + '/events/' + enc(ev.id), body('PATCH', { summary: b.summary, start: b.start, end: b.end }));
    }
    for (const [k, ev] of byKey) if (!wantKeys.has(k)) await j(CAL + '/calendars/' + enc(cid) + '/events/' + enc(ev.id), { method: 'DELETE' }).catch(() => { });
    return pulled;
  }
  // your Google Calendar events for a month (shown in the app's calendar)
  const evCache = {};
  X.monthEvents = (y, m) => {
    const k = y + '-' + m;
    if (!X.ready()) return [];
    const c = evCache[k];
    if (!c || (Date.now() - c.at > 5 * 60000 && !c.loading)) {
      evCache[k] = Object.assign(c || { items: [] }, { loading: true, at: Date.now() });
      const from = new Date(y, m - 1, 20), to = new Date(y, m + 1, 12);
      j(CAL + '/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=250&timeMin=' + enc(from.toISOString()) + '&timeMax=' + enc(to.toISOString()))
        .then(r => {
          evCache[k] = { at: Date.now(), items: (r.items || []).filter(ev => ev.status !== 'cancelled').map(ev => {
            const allDay = !!ev.start?.date;
            const s = allDay ? ev.start.date : localDate(new Date(ev.start?.dateTime));
            const e = allDay ? addDays(ev.end.date, -1) : localDate(new Date(ev.end?.dateTime || ev.start?.dateTime));
            const time = allDay ? '' : new Date(ev.start.dateTime).toTimeString().slice(0, 5) + ' ';
            return Object.assign(s === e ? { date: s } : { from: s, to: e }, { label: 'G ' + time + (ev.summary || '（予定）'), url: ev.htmlLink, color: 'var(--gcal-weak, var(--ok-weak))', kind: 'g' });
          }) };
          if (M.parseHash().name === 'calendar') M.render();
        })
        .catch(() => { evCache[k] = { at: Date.now(), items: c?.items || [] }; });
    }
    return evCache[k].items;
  };

  // ================= Google ToDo (Tasks) =================
  const MARK = /\n*mos:([\w-]+)\s*$/;
  X.taskBody = (r) => {
    const st = S.state(); const bname = st.businesses.find(b => b.id === r.bizId)?.data.name || '';
    const note = String(r.data.note || '').replace(MARK, '');
    return {
      title: S.titleOf(r),
      notes: (st.businesses.length > 1 ? '【' + bname + '】\n' : '') + (note ? note + '\n\n' : '') + 'mos:' + r.id,
      due: isDate(r.data.due) ? r.data.due + 'T00:00:00.000Z' : null,
      status: r.data.status === '完了' ? 'completed' : 'needsAction',
    };
  };
  // returns { id, prev }: prev = the list id used last time (differs from id when the list was deleted / recreated)
  async function taskListId() {
    const prev = cfg().listId || '';
    const lists = await listAll(TASKS + '/users/@me/lists?maxResults=100', 'items');
    if (prev && lists.some(l => l.id === prev)) return { id: prev, prev };
    const found = lists.find(l => l.title === NAME);
    const id = found ? found.id : (await j(TASKS + '/users/@me/lists', body('POST', { title: NAME }))).id;
    // another list: its tasks were never seen before, so "missing there" must not mean "deleted" -> start over
    setCfg({ listId: id, lastTasks: '' });
    return { id, prev };
  }
  X.DELETE_ASK = 3; // more than this many tasks vanished on Google in one sync -> ask before deleting them in the app
  async function syncTasks() {
    const { id: lid, prev: prevLid } = await taskListId();
    // each person's Google ToDo id is kept under their own key (team data is shared, Google lists are personal)
    const meKey = M.Team?.me() || 'local';
    const myGid = (r) => (r.data.gTaskIds || {})[meKey];
    const setGid = (r, id) => { const ids = Object.assign({}, r.data.gTaskIds || {}); if (id) ids[meKey] = id; else delete ids[meKey]; return S.update(r.id, { gTaskIds: ids }, { quiet: true, track: false }); };
    // the list was deleted / replaced on Google: forget my old ids, so the tasks are created again there (not deleted here)
    if (prevLid && prevLid !== lid) S.state().records.filter(r => r.type === 'task' && myGid(r)).forEach(r => setGid(r, null));
    const T = TASKS + '/lists/' + enc(lid) + '/tasks';
    const gtasks = await listAll(T + '?maxResults=100&showCompleted=true&showHidden=true', 'items');
    const byId = new Map(gtasks.map(t => [t.id, t]));
    const byMos = new Map(); gtasks.forEach(t => { const m = MARK.exec(t.notes || ''); if (m) byMos.set(m[1], t); });
    const st = S.state(); const biz = liveBiz(); const tomb = st.tombstones || {};
    const last = cfg().lastTasks || '';
    const used = new Set(); const gone = []; let pulled = 0;
    // in a team only my own tasks go to my ToDo; working alone, all tasks
    const team = !!M.Cloud?.enabled();
    const live = st.records.filter(r => r.type === 'task' && biz.has(r.bizId) && (!team || M.Team?.isMine(r)));
    const liveIds = new Set(live.map(r => r.id));
    for (const r of live) {
      const g = (myGid(r) && byId.get(myGid(r))) || byMos.get(r.id);
      const want = X.taskBody(r);
      if (!g) {
        if (myGid(r) && last && (r.updatedAt || '') <= last) { gone.push(r.id); continue; } // deleted in my Google ToDo
        const c = await j(T, body('POST', want));
        setGid(r, c.id); used.add(c.id); continue;
      }
      used.add(g.id);
      if (myGid(r) !== g.id) setGid(r, g.id);
      const gDue = g.due ? g.due.slice(0, 10) : '';
      const gDone = g.status === 'completed', aDone = want.status === 'completed';
      const core = g.title === want.title && gDue === (want.due ? want.due.slice(0, 10) : '') && gDone === aDone;
      if (core && g.notes === want.notes) continue;
      if (!core && (g.updated || '') > (r.updatedAt || '')) { // changed in Google ToDo -> app
        const patch = {};
        if (g.title !== want.title && g.title) patch.title = g.title;
        if (gDue !== (r.data.due || '')) patch.due = gDue;
        if (gDone !== aDone) patch.status = gDone ? '完了' : '進行中';
        S.update(r.id, patch); pulled++;
      } else {
        await j(T + '/' + enc(g.id), body('PATCH', Object.assign({}, want, want.status === 'needsAction' ? { completed: null } : {})));
      }
    }
    // tasks deleted in my Google ToDo -> delete in the app (shared with the team). Many at once: ask first;
    // "keep" only unlinks them, and the next sync creates them again in Google ToDo
    if (gone.length) {
      const del = gone.length <= X.DELETE_ASK || await M.confirm('Google ToDo から' + gone.length + '件のタスクが消えています。アプリのタスクも削除しますか？\n\n「削除しない」を選ぶと、アプリのタスクは残り、Google ToDo に作り直されます。', '削除する', true, '削除しない');
      for (const id of gone) { const r = S.get(id); if (!r) continue; if (del) { S.remove(id); pulled++; } else setGid(r, null); }
    }
    // deleted in the app -> delete in Google ToDo ; new in Google ToDo -> import into the app
    const target = S.currentBizId() || st.businesses[0]?.id;
    for (const g of gtasks) {
      if (used.has(g.id)) continue;
      const m = MARK.exec(g.notes || '');
      // deleted in the app, or (in a team) no longer my task -> remove from my ToDo
      if (m) { if (tomb[m[1]] || !S.get(m[1]) || !liveIds.has(m[1])) await j(T + '/' + enc(g.id), { method: 'DELETE' }).catch(() => { }); continue; }
      if (!target || !g.title) continue;
      const r = S.create('task', { title: g.title, due: g.due ? g.due.slice(0, 10) : '', status: g.status === 'completed' ? '完了' : '未着手', note: (g.notes || '').trim(), owner: M.Team?.me() || undefined, gTaskIds: { [meKey]: g.id } }, { bizId: target, silent: true });
      await j(T + '/' + enc(g.id), body('PATCH', { notes: X.taskBody(r).notes })).catch(() => { });
      pulled++;
    }
    setCfg({ lastTasks: U.now() });
    return pulled;
  }

  // ================= Gmail =================
  const b64u = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const fromB64u = (s) => { try { return decodeURIComponent(escape(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')))); } catch (e) { return ''; } };
  const mime = ({ to, subject, text }) => b64u(
    (to ? 'To: ' + to + '\r\n' : '') + 'Subject: =?UTF-8?B?' + btoa(unescape(encodeURIComponent(subject || ''))) + '?=\r\n' +
    'MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n' +
    btoa(unescape(encodeURIComponent(text || ''))).replace(/(.{76})/g, '$1\r\n'));
  X.mailSearch = async (q, pageToken) => {
    const r = await j(GM + '/messages?maxResults=20&q=' + enc(q || 'in:inbox') + (pageToken ? '&pageToken=' + enc(pageToken) : ''));
    const items = await Promise.all((r.messages || []).map(m => j(GM + '/messages/' + m.id + '?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date&metadataHeaders=To').then(x => {
      const hd = (n) => (x.payload?.headers || []).find(v => v.name.toLowerCase() === n.toLowerCase())?.value || '';
      return { id: x.id, threadId: x.threadId, from: hd('From'), to: hd('To'), subject: hd('Subject') || '（件名なし）', date: x.internalDate ? new Date(Number(x.internalDate)).toISOString() : '', snippet: x.snippet || '', unread: (x.labelIds || []).includes('UNREAD') };
    }).catch(() => null)));
    return { items: items.filter(Boolean), next: r.nextPageToken || null };
  };
  X.mailBody = async (id) => {
    const x = await j(GM + '/messages/' + id + '?format=full');
    let plain = '', html = '';
    const walk = (p) => { if (!p) return; if (p.mimeType === 'text/plain' && p.body?.data && !plain) plain = fromB64u(p.body.data); else if (p.mimeType === 'text/html' && p.body?.data && !html) html = fromB64u(p.body.data); (p.parts || []).forEach(walk); };
    walk(x.payload);
    if (!plain && html) { const d = new DOMParser().parseFromString(html, 'text/html'); d.querySelectorAll('style,script').forEach(n => n.remove()); plain = (d.body?.innerText || d.body?.textContent || '').replace(/\n{3,}/g, '\n\n'); }
    return plain.trim() || x.snippet || '';
  };
  X.gmailLink = (threadId) => 'https://mail.google.com/mail/u/0/#all/' + threadId;
  X.createDraft = async (msg) => { await j(GM + '/drafts', body('POST', { message: { raw: mime(msg) } })); };
  X.sendMail = async (msg) => { if (!X.ready()) await G.authorize(SC()); await j(GM + '/messages/send', body('POST', { raw: mime(msg) })); };
  let myAddress = null;
  X.myAddress = async () => (myAddress = myAddress || (await j(GM + '/profile')).emailAddress);

  // ---------- daily summary mail ----------
  const DIGEST_SUBJECT = 'Marketing OS 今日の予定';
  X.digestText = (googleToday = []) => {
    const st = S.state(); const today = localDate(); const tomorrow = localDate(new Date(Date.now() + 864e5));
    const lines = [];
    for (const b of st.businesses) {
      const recs = st.records.filter(r => r.bizId === b.id);
      const tasks = recs.filter(r => r.type === 'task' && r.data.status !== '完了' && isDate(r.data.due));
      const sec = (title, list) => list.length ? ['■ ' + title + '（' + list.length + '件）', ...list.map(x => '・' + x)] : [];
      const part = [
        ...sec('期限切れのタスク', tasks.filter(r => r.data.due < today).map(r => S.titleOf(r) + '（期限 ' + r.data.due + '）')),
        ...sec('今日が期限のタスク', tasks.filter(r => r.data.due === today).map(r => S.titleOf(r))),
        ...sec('明日が期限のタスク', tasks.filter(r => r.data.due === tomorrow).map(r => S.titleOf(r))),
        ...sec('今日の施策・公開・検証', recs.filter(r => (r.type === 'initiative' && (r.data.due === today || r.data.start === today)) || (r.type === 'content' && r.data.publishDate === today) || (r.type === 'experiment' && (r.data.start === today || r.data.end === today))).map(r => S.titleOf(r))),
      ];
      if (part.length) lines.push('【' + (b.data.name || '事業') + '】', ...part, '');
    }
    if (googleToday.length) lines.push('【Googleカレンダーの今日の予定】', ...googleToday.map(x => '・' + x), '');
    if (!lines.length) lines.push('今日・明日が期限のタスクや予定はありません。');
    return lines.join('\n') + '\n—\nMarketing OS（' + location.origin + location.pathname + '）から送信';
  };
  async function checkDigest() {
    const d = cfg().digest || {};
    if (!d.enabled || !X.ready()) return;
    const today = localDate();
    if (cfg().lastDigest === today || new Date().getHours() < (d.hour ?? 8)) return;
    const after = today.replace(/-/g, '/');
    const found = await j(GM + '/messages?maxResults=1&q=' + enc('subject:"' + DIGEST_SUBJECT + '" in:anywhere after:' + after));
    if (!(found.messages || []).length) {
      const start = new Date(); start.setHours(0, 0, 0, 0); const end = new Date(start.getTime() + 864e5);
      const ev = await j(CAL + '/calendars/primary/events?singleEvents=true&orderBy=startTime&timeMin=' + enc(start.toISOString()) + '&timeMax=' + enc(end.toISOString())).catch(() => ({ items: [] }));
      const g = (ev.items || []).filter(x => x.status !== 'cancelled').map(x => (x.start?.dateTime ? new Date(x.start.dateTime).toTimeString().slice(0, 5) + ' ' : '終日 ') + (x.summary || '（予定）'));
      const to = await X.myAddress();
      await j(GM + '/messages/send', body('POST', { raw: mime({ to, subject: DIGEST_SUBJECT + '（' + today + '）', text: X.digestText(g) }) }));
    }
    setCfg({ lastDigest: today });
  }
  X.sendDigestNow = async () => {
    try {
      if (!X.ready()) await G.authorize(SC());
      const to = await X.myAddress();
      await j(GM + '/messages/send', body('POST', { raw: mime({ to, subject: DIGEST_SUBJECT + '（' + localDate() + '・テスト送信）', text: X.digestText() }) }));
      M.toast(to + ' に送信しました');
    } catch (e) { M.toast(e.message, 5000); }
  };

  // ================= run =================
  let running = null, again = false;
  X.syncAll = () => {
    if (!X.enabled()) return Promise.resolve();
    if (running) { again = true; return running; }
    running = (async () => {
      do {
        again = false;
        if (!X.ready()) { setStatus('needAuth'); break; }
        setStatus('syncing');
        try {
          const a = await syncCalendar(); const b = await syncTasks();
          setCfg({ lastSync: U.now() });
          setStatus('ok');
          if (a + b) refresh();
          await checkDigest().catch(e => console.warn('digest', e));
        } catch (e) {
          if (e.auth) setStatus('needAuth', e.message); else if (e.offline) setStatus('offline', e.message); else { console.error(e); setStatus('error', e.message); }
        }
      } while (again);
      running = null;
    })();
    return running;
  };
  function refresh() {
    const a = document.activeElement;
    if (document.querySelector('.modal-back')) { M._dirtyWhileModal = true; return; }
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.id !== 'global-search') return;
    M.render();
  }
  // what the app sends to Google; when it changes, sync soon
  const fingerprint = () => M.Sync.hash([X.desiredEvents(), S.state().records.filter(r => r.type === 'task').map(r => [r.id, r.data.title, r.data.due, r.data.status, r.data.note])]);
  let lastPrint = '';
  const autoSync = U.debounce(() => { if (!X.ready() || running) return; const p = fingerprint(); if (p !== lastPrint) { lastPrint = p; X.syncAll(); } }, 5000);
  M.on('save-status', () => { if (X.enabled() && S.saveStatus() === 'saved') autoSync(); });
  M.on('google-auth', () => { if (X.enabled()) X.syncAll(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && X.ready()) X.syncAll(); });
  setInterval(() => { if (document.visibilityState === 'visible' && X.ready() && !running) X.syncAll(); }, 5 * 60000);
  X.init = () => {
    if (!X.enabled()) { setStatus('off'); return; }
    G.loadGIS().catch(() => { });
    lastPrint = fingerprint();
    if (X.ready()) X.syncAll(); else setStatus('needAuth');
  };

  X.connect = async () => {
    setCfg({ enabled: true });
    try {
      await G.authorize(SC());
      await X.syncAll();
      M.toast(X.status === 'ok' ? 'Googleカレンダー・ToDo・Gmailと連動しました' : (X.message || '連動を開始しました'), 5000);
    } catch (e) { setCfg({ enabled: false }); setStatus('off'); M.toast(e.message, 6000); }
    M.render();
  };
  X.signIn = async () => { try { await G.authorize(SC()); } catch (e) { M.toast(e.message, 5000); } };
  X.disconnect = async () => {
    if (!await M.confirm('Googleカレンダー・ToDo・Gmailとの連動を解除します（この端末）。\n・アプリのデータはそのまま残ります\n・Googleに作られた「Marketing OS」カレンダーとToDoリストも残ります（不要ならGoogle側で削除できます）', '連動を解除')) return;
    setCfg({ enabled: false }); setStatus('off');
    if (!S.settings().sync?.enabled) G.revoke();
    M.render();
  };

  // ================= UI =================
  const LABEL = { ok: ['連動中', 'ok'], syncing: ['同期中…', 'info'], needAuth: ['Googleへのログインが必要', 'warn'], error: ['エラー', 'bad'], offline: ['オフライン', 'warn'], off: ['未接続', ''] };
  X.statusLine = () => {
    const [l, k] = LABEL[X.status] || LABEL.off;
    return h('span.small', { class: 'gapps-state' }, M.UI.badge(l, k), cfg().lastSync ? ' 最終同期：' + U.dt(cfg().lastSync) : '', X.message && X.status !== 'ok' ? h('span', { style: { color: 'var(--bad)' } }, ' ' + X.message) : null);
  };
  M.on('gapps-status', () => document.querySelectorAll('.gapps-state').forEach(el => el.replaceWith(X.statusLine())));
  // small bar at the top of the calendar / tasks / Gmail pages
  X.bar = (what) => {
    if (!X.enabled()) return h('div.card.tight', { style: { marginBottom: '12px' } }, h('div.row', { style: { justifyContent: 'space-between', flexWrap: 'wrap' } },
      h('span.small', 'Google' + what + 'と連動できます。'),
      h('button.btn.sm.primary', { on: { click: () => X.connect() } }, 'Googleと連動する')));
    return h('div.card.tight', { style: { marginBottom: '12px' } }, h('div.row', { style: { justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' } },
      h('span', h('b.small', 'Google' + what + '　'), X.statusLine()),
      X.ready() ? h('button.btn.sm', { on: { click: () => X.syncAll().then(() => M.toast(X.status === 'ok' ? '同期しました' : X.message, 4000)) } }, '今すぐ同期')
        : h('button.btn.sm.primary', { on: { click: async () => { await X.signIn(); if (X.ready()) X.syncAll(); } } }, 'Googleにログイン')));
  };
  X.settingsCard = () => {
    const card = h('div.card', { style: { marginTop: '14px' } }, h('h2', 'Googleカレンダー・ToDo・Gmail との連動'));
    if (location.protocol === 'file:') { card.append(h('p.small', 'ファイルを直接開いた状態では使えません。公開アドレスから開いてください。')); return card; }
    G.loadGIS().catch(() => { });
    card.append(h('ul.small',
      h('li', h('b', 'カレンダー：'), '施策の期間・期限、タスクの予定日（チームでは自分が担当のタスクのみ）、コンテンツ公開日、検証期間、目標期限を、Googleカレンダーの「Marketing OS」カレンダーに書き込みます。Google側で日付を動かすとアプリにも反映。あなたのGoogleカレンダーの予定はアプリのカレンダーに表示されます。'),
      h('li', h('b', 'タスク：'), 'Google ToDo の「Marketing OS」リストと、タスク名・期限・完了を相互に反映します（Google側で追加したタスクも取り込み）。'),
      h('li', h('b', 'Gmail：'), 'メニュー「⑥ 誰がいつやる → Gmail」で受信メールを見てタスク化・顧客リサーチ化、下書き作成、毎朝の予定メール。')));
    if (!X.enabled()) {
      card.append(h('button.btn.primary', { on: { click: () => X.connect() } }, '📅 Googleと連動する'),
        h('p.small.muted', 'Googleのログイン画面で「このアプリは確認されていません」と出たら「続行」を押し、表示されるすべての項目にチェックを入れて許可してください。'));
      return card;
    }
    const d = cfg().digest || {};
    const hourSel = h('select', { style: { width: 'auto' } }, Array.from({ length: 18 }, (_, i) => i + 5).map(x => h('option', { value: x, selected: (d.hour ?? 8) === x }, x + '時以降')));
    hourSel.addEventListener('change', () => setCfg({ digest: Object.assign({}, cfg().digest, { hour: Number(hourSel.value) }) }));
    const chk = h('input', { type: 'checkbox', checked: !!d.enabled });
    chk.addEventListener('change', () => setCfg({ digest: Object.assign({}, cfg().digest, { enabled: chk.checked, hour: Number(hourSel.value) }) }));
    card.append(h('p', X.statusLine()),
      h('div.row', X.ready() ? h('button.btn.primary', { on: { click: () => X.syncAll().then(() => M.toast(X.status === 'ok' ? '同期しました' : X.message, 4000)) } }, '今すぐ同期') : h('button.btn.primary', { on: { click: async () => { await X.signIn(); if (X.ready()) X.syncAll(); } } }, 'Googleにログイン'),
        h('button.btn', { on: { click: () => X.disconnect() } }, '連動を解除')),
      h('h3', { style: { marginTop: '14px' } }, '毎日の予定メール（自分宛て）'),
      h('div.row', h('label.row', { style: { gap: '6px' } }, chk, '送る'), hourSel, h('button.btn.sm', { on: { click: () => X.sendDigestNow() } }, '今すぐテスト送信')),
      h('p.small.muted', '期限切れ・今日・明日が期限のタスク、今日の施策・公開予定、Googleカレンダーの今日の予定を、あなたのGmailに1日1回送ります。サーバーを持たないアプリのため、送信はその日に指定時刻以降でアプリを開き、Googleにログインしているときに行われます（PCとスマホで二重には送りません）。'));
    return card;
  };

  // compose a Gmail draft (to, subject, text)
  X.composeDialog = (preset = {}) => {
    const to = h('input', { type: 'email', value: preset.to || '', placeholder: '宛先（空欄のままでも下書きは作れます）' });
    const subject = h('input', { type: 'text', value: preset.subject || '' });
    const text = h('textarea', { rows: 10 }, preset.text || '');
    const m = M.modal({
      kind: 'dialog', title: 'Gmailの下書きを作成',
      body: h('div', h('div.field', h('label.fl', '宛先'), to), h('div.field', h('label.fl', '件名'), subject), h('div.field', h('label.fl', '本文'), text),
        h('p.small.muted', 'Gmailの「下書き」に保存します。送信は、Gmailで内容を確認してからあなたが行ってください。')),
      foot: [h('span'), h('div.row', h('button.btn', { on: { click: () => m.close() } }, 'キャンセル'), h('button.btn.primary', { on: { click: async () => {
        try {
          if (!X.ready()) { if (!X.enabled()) return M.toast('先に「設定」でGoogleとの連動をオンにしてください', 5000); await G.authorize(SC()); }
          await X.createDraft({ to: to.value.trim(), subject: subject.value, text: text.value });
          m.close();
          M.modal({ kind: 'dialog', title: '下書きを保存しました', body: h('div', h('p', 'Gmailの「下書き」フォルダに保存しました。'), h('a.btn.primary', { href: 'https://mail.google.com/mail/u/0/#drafts', target: '_blank', rel: 'noopener' }, 'Gmailの下書きを開く')) });
        } catch (e) { M.toast(e.message, 5000); }
      } } }, '下書きを保存'))],
    });
  };
  X.draftAction = (kind) => ({ label: '✉ Gmailで下書き', run: (r) => X.composeDialog({ subject: S.titleOf(r), text: [kind === 'task' ? 'タスク：' + S.titleOf(r) : '施策：' + S.titleOf(r), r.data.due ? '期限：' + r.data.due : '', r.data.purpose ? '目的：' + r.data.purpose : '', r.data.note || ''].filter(Boolean).join('\n') }) });
})(window.MOS);
