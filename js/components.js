/* Marketing OS — reusable UI components: guide, forms, pickers, record drawer */
'use strict';
(function (M) {
  const { h, U, Store: S } = M;
  const UI = M.UI = {};

  UI.KIND = { fact: ['事実', 'fact'], interp: ['解釈', 'interp'], hypo: ['仮説', 'hypo'] };

  UI.guide = (route) => {
    const g = M.GUIDES[route]; if (!g) return null;
    // always starts closed; tap to read it
    const d = h('details.guide',
      h('summary', h('span', '📘 このページのガイド'), h('span.small.guide-hint', h('span.when-closed', '押すと開く ▼'), h('span.when-open', '閉じる ▲'))),
      h('div.guide-body',
        [['目的', 'なぜこの作業をするのか', g.why], ['内容', '何を調べる・考えるのか', g.what], ['進め方', 'どのように進めるのか', g.how],
        ['根拠', '何を根拠に判断するのか', g.evidence], ['成果', '何を明確にするのか', g.output], ['次へ', '次に何をするのか', g.next]]
          .map(([k, sub, t]) => h('div.guide-item', h('b', k + '｜' + sub), t))));
    return d;
  };

  UI.pageHead = (title, sub, actions) => h('div.page-head',
    h('div', h('h1', title), sub ? h('p.sub', { style: { marginBottom: 0 } }, sub) : null),
    actions ? h('div.row.no-print', actions) : null);

  UI.empty = (msg, btnLabel, onClick) => h('div.empty', h('div', msg), btnLabel ? h('button.btn.primary', { on: { click: onClick } }, btnLabel) : null);

  UI.stat = (label, value, meta, opts = {}) => h('div.card.tight.stat',
    h('span.label', label),
    h('span.value' + (value == null || value === '未計測' ? '.unmeasured' : ''), value == null ? '未計測' : value),
    meta ? h('span.meta', meta) : null,
    opts.progress != null ? h('div.progress', h('div', { style: { width: Math.max(0, Math.min(100, opts.progress)) + '%', background: opts.progress >= 100 ? 'var(--ok)' : opts.progress < 70 ? 'var(--warn)' : 'var(--primary)' } })) : null);

  // big number tile for the top of a dashboard. value null/'' = not measured → "—" (never 0, D-02).
  // o: { label, value, unit, sub, href, linkLabel, tone: 'blue'|'green'|'orange'|'red'|'gray', icon, progress }
  UI.kpiTile = (o) => {
    const missing = o.value == null || o.value === '';
    return h('a.kpi-tile' + (o.tone ? '.t-' + o.tone : ''), { href: o.href || 'javascript:void 0' },
      h('div.kpi-top', h('span.kpi-label', o.label), o.icon ? h('span.kpi-icon', { 'aria-hidden': 'true' }, o.icon) : null),
      h('div.kpi-value' + (missing ? '.unmeasured' : ''), missing ? '—' : String(o.value), !missing && o.unit ? h('small', o.unit) : null),
      o.progress != null ? h('div.progress', h('div', { style: { width: Math.max(0, Math.min(100, o.progress)) + '%', background: UI.rateColor(o.progress) } })) : null,
      h('div.kpi-sub', o.sub || ' '),
      o.linkLabel ? h('div.kpi-link', o.linkLabel + ' →') : null);
  };

  UI.badge = (text, cls = '') => h('span.badge' + (cls ? '.' + cls : ''), text);

  // achievement-rate color (KPI tables and charts): 100%以上＝緑、70〜99%＝橙、70%未満＝赤
  UI.rateColor = (a) => a == null ? null : a >= 100 ? 'var(--ok)' : a < 70 ? 'var(--bad)' : 'var(--warn)';

  // ---------- delete with confirmation (one look and one question everywhere) ----------
  // what: name of the item (string or function returning it). Resolves true when the user chose 削除する.
  UI.askDel = (what, note) => {
    const w = U.truncate(String((typeof what === 'function' ? what() : what) || '').trim(), 40);
    return M.confirm((w ? '「' + w + '」' : 'この項目') + 'を削除します。よろしいですか？' + (note ? '\n\n' + note : ''), '削除する', true);
  };
  // opts: { skip: bool|fn (true = nothing worth keeping, delete without asking), note, label, cls }
  UI.delBtn = (what, onDel, opts = {}) => h('button.btn.sm' + (opts.cls || '.ghost'), {
    type: 'button', 'aria-label': '削除', title: '削除', on: { click: async (e) => {
      e.preventDefault(); e.stopPropagation();
      const skip = typeof opts.skip === 'function' ? opts.skip() : opts.skip;
      if (skip || await UI.askDel(what, opts.note)) onDel();
    } } }, opts.label || '削除');
  // simple choice dialog. choices: [[value, label, 'primary'|'danger'|'']]. Resolves the value, or null when closed.
  UI.choose = (title, msg, choices) => new Promise(res => {
    let done = false;
    const m = M.modal({
      kind: 'dialog', title, body: h('p', { style: { whiteSpace: 'pre-wrap' } }, msg),
      foot: [h('span'), h('div.row', choices.map(([v, l, cls]) => h('button.btn' + (cls ? '.' + cls : ''), { on: { click: () => { done = true; m.close(); res(v); } } }, l)))],
      onClose: () => { if (!done) res(null); }
    });
  });

  // ---------- safety helpers (pure; tested in tests.js) ----------
  // links are made only for http(s) addresses (a typed or imported "javascript:..." must never run)
  UI.safeUrl = (v) => { const s = String(v ?? '').trim(); return /^https?:\/\//i.test(s) ? s : null; };
  // attachments opened in a new tab: only these types, and the file name must agree with the stored type
  // (the stored type is whatever the uploader's browser said). Everything else is downloaded as a file.
  UI.INLINE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', pdf: 'application/pdf' };
  UI.inlineType = (f) => {
    const type = String(f?.type || '').toLowerCase().split(';')[0].trim();
    const ext = (String(f?.name || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1];
    const t = ext && Object.prototype.hasOwnProperty.call(UI.INLINE_TYPES, ext) ? UI.INLINE_TYPES[ext] : null;
    return t && t === type ? t : null;
  };
  UI.isRasterImage = (f) => (UI.inlineType(f) || '').startsWith('image/'); // png/jpeg/gif/webp only (no SVG)
  UI.openFile = async (f) => {
    const blob = await S.fileBlob(f.fileId); if (!blob) return M.toast('ファイルが見つかりません');
    const t = UI.inlineType(f);
    if (!t) return U.download(f.name || 'file', new Blob([blob], { type: 'application/octet-stream' }));
    const u = URL.createObjectURL(new Blob([blob], { type: t }));
    window.open(u, '_blank'); setTimeout(() => URL.revokeObjectURL(u), 5 * 60000);
  };
  // fields whose value differs (blank = '', null, undefined, [] all count as the same "empty")
  const sameVal = (a, b) => (U.isBlank(a) && U.isBlank(b)) || JSON.stringify(a) === JSON.stringify(b);
  UI.changedFields = (before = {}, after = {}) => {
    const out = {};
    new Set([...Object.keys(before || {}), ...Object.keys(after || {})]).forEach(k => { if (!sameVal(before?.[k], after?.[k])) out[k] = after?.[k] === undefined ? null : after[k]; });
    return out;
  };
  // ---------- status pills: one color per status value on every page (DESIGN_RULES 3) ----------
  // gray = not started, blue = in progress, green = done, orange = on hold / provisional, red = stopped / high
  UI.STATUS_TONE = {
    gray: ['未着手', 'アイデア', '未対応', '未検証', '未確認', '未確定', '企画', '新規', '予定', '見込み', 'サブターゲット', 'なし', '低'],
    blue: ['進行中', '対応中', '実行中', '調査中', '検証中', '準備中', '制作中', '原因調査中', '対策中', '検証準備中', '検討中', 'レビュー', '問い合わせ', '商談中', '見積・提案'],
    green: ['完了', '確認済み', '確定', '採用', '支持された', '解決', '公開済み', '継続', 'メインターゲット', '施策化済み', '成約', 'リピート'],
    orange: ['保留', '仮設定', '要再確認', '改善して再検証', 'データ不足で保留', '見送り', '中'],
    red: ['中止', '不採用', '棄却された', '非ターゲット', '失注', '高'],
  };
  const TONE_CLASS = { gray: '', blue: 'info', green: 'ok', orange: 'warn', red: 'bad' };
  UI.statusTone = (v) => Object.keys(UI.STATUS_TONE).find(k => UI.STATUS_TONE[k].includes(String(v ?? '').trim())) || 'gray';
  UI.statusBadge = (v) => {
    if (U.isBlank(v)) return h('span.muted', '—');
    const cls = TONE_CLASS[UI.statusTone(v)];
    return h('span.badge.st' + (cls ? '.' + cls : ''), String(v));
  };
  // finished work (overdue dates are not shown in red for these)
  UI.DONE_STATUS = ['完了', '中止', '解決', '公開済み', '成約', '失注', '不採用', '支持された', '棄却された'];
  UI.isDone = (r) => !!r && [r.data?.status, r.data?.stage].some(s => UI.DONE_STATUS.includes(s));

  // assignee: small round avatar with the initial + name. Same person → same color.
  UI.person = (owner) => {
    const name = M.Team ? M.Team.label(owner) : String(owner || '').trim();
    if (U.isBlank(owner) || !name || name === '—') return h('span.muted', '—');
    const key = M.Team?.keyOf ? M.Team.keyOf(owner) : String(owner);
    let n = 0; for (const ch of String(key)) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
    return h('span.person', { title: name }, h('span.av.av' + (n % 4), { 'aria-hidden': 'true' }, Array.from(name)[0]), h('span.person-name', name));
  };

  // compact date: 11/30 this year, 2025/11/30 otherwise. due dates in the past (and not finished) are red with ⚠
  UI.DUE_KEYS = ['due', 'nextDate', 'deadline'];
  UI.shortDate = (v) => {
    const m = String(v || '').match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/);
    if (!m) return String(v || '');
    const thisYear = m[1] === U.today().slice(0, 4);
    return m[3] ? (thisYear ? '' : m[1] + '/') + Number(m[2]) + '/' + Number(m[3]) : m[1] + '/' + Number(m[2]);
  };
  UI.dateCell = (v, opts = {}) => {
    if (U.isBlank(v)) return h('span.muted', '—');
    const s = String(v).slice(0, 10);
    const overdue = !!opts.due && /^\d{4}-\d{2}-\d{2}$/.test(s) && s < U.today() && !UI.isDone(opts.rec);
    return overdue
      ? h('span.date.overdue', { title: s + '（期限切れ）' }, h('span', { 'aria-hidden': 'true' }, '⚠ '), UI.shortDate(s), h('span.sr-only', '（期限切れ）'))
      : h('span.date', { title: s }, UI.shortDate(s));
  };

  UI.recordLink = (id) => {
    const r = S.get(id);
    if (!r) return h('span.muted', '(削除済み)');
    const def = M.ENTITIES[r.type];
    return h('a', { href: 'javascript:void 0', on: { click: (e) => { e.preventDefault(); UI.openRecord(id); } }, title: def?.label }, (def ? '[' + def.label + '] ' : '') + U.truncate(S.titleOf(r), 40));
  };

  // Display value in table cell
  UI.cell = (fd, v, r) => {
    if (!fd) {
      if (v && /At$/.test(v)) return '';
      return v == null ? '' : String(v);
    }
    if (U.isBlank(v)) return h('span.muted', '—');
    switch (fd.type) {
      case 'number': return U.fmt(U.num(v));
      case 'lines': { const t = UI.linesTotal(v); return t ? t.count + '項目・' + U.yen(t.total) : h('span.muted', '—'); }
      case 'member': return UI.person(v);
      case 'date': return UI.dateCell(v, { due: UI.DUE_KEYS.includes(fd.key), rec: r });
      case 'month': return h('span.date', UI.shortDate(v));
      case 'tags': case 'multiselect': return h('span', (v || []).map(t => h('span.tag', t)));
      case 'links': return h('span', v.slice(0, 3).map(id => h('div.small', UI.recordLink(id))), v.length > 3 ? h('span.muted.small', ' 他' + (v.length - 3)) : null);
      case 'select': return ['status', 'importance', 'progress', 'verify', 'decision', 'priority', 'urgency', 'stage'].includes(fd.key) ? UI.statusBadge(v) : String(fd.labels?.[v] || v);
      case 'rating': return '★'.repeat(U.num(v) || 0) + '☆'.repeat(5 - (U.num(v) || 0));
      case 'url': return UI.safeUrl(v) ? h('a', { href: UI.safeUrl(v), target: '_blank', rel: 'noopener noreferrer' }, U.truncate(v, 30)) : U.truncate(String(v), 30);
      case 'ice': { const s = M.Calc.ice(v); return s == null ? h('span.muted', '—') : h('b', s.toFixed(1)); }
      case 'files': return (v || []).length + '件';
      case 'check': return v ? '✓' : '';
      case 'textarea': return U.truncate(v, 50);
      default: return U.truncate(String(v), 60);
    }
  };

  // ---------- Field inputs ----------
  // Breakdown lines (内訳): [{name, qty, unit, unitPrice}] → amount = qty × unitPrice. Blank qty counts as 1; a line without a unit price is not counted
  // area = { area } (js/money.js 「面積で計算」): a line with perArea: true is also × area (area blank → null, not 0).
  // Without area (「1ついくら」), perArea is ignored.
  UI.lineAmount = (l, area) => {
    const p = U.num(l?.unitPrice); if (p == null) return null;
    const q = U.isBlank(l.qty) ? 1 : U.num(l.qty); if (q == null) return null;
    if (l.perArea && area && typeof area === 'object') { const a = U.num(area.area); return a == null ? null : q * p * a; }
    return q * p;
  };
  UI.linesTotal = (lines, area) => {
    const amounts = (Array.isArray(lines) ? lines : []).map(l => UI.lineAmount(l, area)).filter(a => a != null);
    return amounts.length ? { total: amounts.reduce((a, b) => a + b, 0), count: amounts.length } : null;
  };
  // fd.kinds = [[value, label], …] adds a 種類 select to each row (row.kind; js/money.js splits 原価 / 変動費 / 人件費).
  // fd.simple = only 項目 + 金額 (e.g. monthly fixed costs; the amount is stored as unitPrice with qty blank = 1).
  // fd.totalText(rows) replaces the 合計 text, fd.totalLabel its label.
  // fd.per = { label: '㎡あたり', area } adds a かかり方 select (1件あたり／㎡あたり → row.perArea) and multiplies those rows by area.
  UI.linesInput = (value, set, fd = {}) => {
    let rows = Array.isArray(value) ? U.clone(value) : [];
    const kinds = fd.kinds || null, simple = !!fd.simple, per = !simple && fd.per ? fd.per : null;
    const wrap = h('div.lines' + (kinds ? '.with-kind' : '') + (per ? '.with-per' : '') + (simple ? '.simple' : ''));
    if (kinds) rows.forEach(r => { if (!r.kind) r.kind = kinds[0][0]; });
    const emit = () => { const clean = rows.filter(r => !U.isBlank(r.name) || !U.isBlank(r.qty) || !U.isBlank(r.unit) || !U.isBlank(r.unitPrice)); set(clean.length ? U.clone(clean) : null); };
    const draw = () => {
      wrap.innerHTML = '';
      const total = h('b');
      const showTotal = () => { if (fd.totalText) { total.textContent = fd.totalText(rows); return; } const t = UI.linesTotal(rows, per || undefined); total.textContent = t ? U.yen(t.total) : '—'; };
      const cell = (r, k, ph, opt = {}) => {
        const el = h('input', { type: 'text', value: r[k] ?? '', placeholder: ph, 'aria-label': opt.aria || ph, inputmode: opt.num ? 'decimal' : null });
        el.addEventListener('input', () => { const raw = el.value.trim(); r[k] = opt.num ? (raw === '' ? null : (U.num(raw) ?? raw)) : el.value; amt(); showTotal(); emit(); });
        return el;
      };
      const kindSel = (r) => {
        const s = h('select.lines-kind', { 'aria-label': '種類' }, kinds.map(([v, l]) => h('option', { value: v, selected: r.kind === v }, l)));
        s.addEventListener('change', () => { r.kind = s.value; showTotal(); emit(); });
        return s;
      };
      const perSel = (r) => {
        const s = h('select.lines-per', { 'aria-label': 'かかり方' }, [['', '1件あたり'], ['area', per.label]].map(([v, l]) => h('option', { value: v, selected: (r.perArea ? 'area' : '') === v }, l)));
        s.addEventListener('change', () => { if (s.value === 'area') r.perArea = true; else delete r.perArea; amt(); showTotal(); emit(); });
        return s;
      };
      const amtEls = [];
      const amt = () => amtEls.forEach(([r, el]) => { const a = UI.lineAmount(r, per || undefined); el.textContent = a == null ? '—' : U.yen(a); });
      wrap.append(simple
        ? h('div.lines-head', h('span', '項目'), h('span', fd.amountHead || '金額（円）'), h('span'))
        : h('div.lines-head', h('span', '品目'), kinds ? h('span', '種類') : null, per ? h('span', 'かかり方') : null, h('span', '数量'), h('span', '単位'), h('span', '単価（円）'), h('span', '金額'), h('span')));
      rows.forEach((r, i) => {
        const a = h('span.lines-amt');
        if (!simple) amtEls.push([r, a]);
        const del = h('button.btn.sm.ghost', { type: 'button', 'aria-label': 'この行を消す', title: 'この行を消す', on: { click: () => { rows.splice(i, 1); emit(); draw(); } } }, '✕');
        wrap.append(simple
          ? h('div.lines-row', cell(r, 'name', fd.namePh || '項目'), cell(r, 'unitPrice', '金額', { num: true, aria: fd.amountHead || '金額' }), del)
          : h('div.lines-row', cell(r, 'name', fd.namePh || '品目（例：材料A）'), kinds ? kindSel(r) : null, per ? perSel(r) : null, cell(r, 'qty', '数量', { num: true }), cell(r, 'unit', '単位（例：個・kg・時間）'), cell(r, 'unitPrice', '単価', { num: true }), a, del));
      });
      amt(); showTotal();
      wrap.append(h('div.lines-foot',
        h('button.btn.sm', { type: 'button', on: { click: () => { rows.push(Object.assign({ name: '', qty: null, unit: '', unitPrice: null }, kinds ? { kind: kinds[0][0] } : {})); draw(); [...wrap.querySelectorAll('.lines-row')].pop()?.querySelector('input')?.focus(); } } }, '＋ 行を追加'),
        h('span', (fd.totalLabel || '合計') + ' ', total)));
    };
    draw();
    return wrap;
  };
  UI.input = (fd, value, onChange) => {
    const set = (v) => onChange(v);
    switch (fd.type) {
      case 'textarea': { const el = h('textarea', { value: value || '', rows: fd.full ? 3 : 2, placeholder: fd.placeholder || '' }); el.addEventListener('input', () => set(el.value)); return el; }
      case 'number': {
        const el = h('input', { type: 'text', inputmode: 'decimal', value: value ?? '', placeholder: fd.placeholder || '未入力（空欄＝未計測）' });
        const warn = h('div.help', { style: { color: 'var(--bad)' } });
        el.addEventListener('input', () => {
          const raw = el.value.trim();
          if (raw === '') { warn.textContent = ''; return set(null); }
          const v = U.num(raw);
          warn.textContent = v == null ? '数値として認識できません' : (v < 0 ? '負の値です。意図した値か確認してください' : '');
          set(v == null ? raw : v);
        });
        return h('div', el, warn);
      }
      case 'date': case 'month': case 'url': { const el = h('input', { type: fd.type, value: value || '', placeholder: fd.type === 'url' ? 'https://…' : null }); el.addEventListener('input', () => set(el.value)); return el; }
      case 'member': return M.Team ? M.Team.memberInput(value, set) : (() => { const el = h('input', { type: 'text', value: value || '' }); el.addEventListener('input', () => set(el.value)); return el; })();
      case 'lines': return UI.linesInput(value, set, fd);
      case 'select': {
        const el = h('select', h('option', { value: '' }, '—'), fd.options.map(o => h('option', { value: o, selected: o === value }, fd.labels?.[o] || o)));
        el.addEventListener('change', () => set(el.value || null)); return el;
      }
      case 'multiselect': {
        const cur = new Set(value || []);
        return h('div.chips', fd.options.map(o => {
          const cb = h('input', { type: 'checkbox', checked: cur.has(o) });
          cb.addEventListener('change', () => { cb.checked ? cur.add(o) : cur.delete(o); set([...cur]); });
          return h('label.chip', { style: { paddingRight: '8px' } }, cb, o);
        }));
      }
      case 'check': { const cb = h('input', { type: 'checkbox', checked: !!value }); cb.addEventListener('change', () => set(cb.checked)); return h('label.row', cb, h('span.small', 'はい')); }
      case 'rating': {
        const el = h('select', h('option', { value: '' }, '未評価'), [1, 2, 3, 4, 5].map(i => h('option', { value: i, selected: U.num(value) === i }, i + ' ' + '★'.repeat(i))));
        el.addEventListener('change', () => set(el.value ? Number(el.value) : null)); return el;
      }
      case 'tags': return UI.tagsInput(value || [], set);
      case 'links': return UI.linksInput(fd, value || [], set);
      case 'files': return UI.filesInput(value || [], set);
      case 'ice': return UI.iceInput(value || {}, set);
      case 'ab': return UI.abInput(value || {}, set);
      default: { const el = h('input', { type: 'text', value: value || '', placeholder: fd.placeholder || '' }); el.addEventListener('input', () => set(el.value)); return el; }
    }
  };

  UI.tagsInput = (tags, set) => {
    tags = [...tags];
    const wrap = h('div');
    const chips = h('div.chips', { style: { marginBottom: '4px' } });
    const inp = h('input', { type: 'text', placeholder: 'タグを入力してEnter', list: 'taglist-' + Math.random().toString(36).slice(2) });
    const all = [...new Set(S.listAll().flatMap(r => Object.values(r.data).filter(Array.isArray).flat().filter(x => typeof x === 'string' && !/^[a-z-]{2,3}_[a-z0-9]+$/.test(x))))];
    const dl = h('datalist', { id: inp.getAttribute('list') }, all.slice(0, 200).map(t => h('option', { value: t })));
    const draw = () => { chips.innerHTML = ''; tags.forEach((t, i) => chips.appendChild(h('span.chip', t, h('button', { type: 'button', on: { click: () => { tags.splice(i, 1); set([...tags]); draw(); } } }, '×')))); };
    const add = () => { inp.value.split(/[,、，]/).map(s => s.trim()).filter(Boolean).forEach(t => { if (!tags.includes(t)) tags.push(t); }); inp.value = ''; set([...tags]); draw(); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } });
    inp.addEventListener('blur', () => { if (inp.value.trim()) add(); });
    draw(); wrap.append(chips, inp, dl); return wrap;
  };

  UI.linksInput = (fd, ids, set) => {
    ids = [...ids];
    const wrap = h('div');
    const draw = () => {
      wrap.innerHTML = '';
      wrap.append(
        h('div.chips', { style: { marginBottom: '4px' } }, ids.map((id, i) => h('span.chip', UI.recordLink(id), h('button', { type: 'button', on: { click: () => { ids.splice(i, 1); set([...ids]); draw(); } } }, '×')))),
        h('button.btn.sm', { type: 'button', on: { click: async () => { const r = await UI.pickRecords(fd.targets, ids, fd.label); if (r) { ids = r; set([...ids]); draw(); } } } }, '＋ 紐付け'));
    };
    draw(); return wrap;
  };

  UI.pickRecords = (types, selected = [], title = '紐付ける情報を選択') => new Promise(res => {
    const sel = new Set(selected);
    const q = h('input', { type: 'search', placeholder: 'キーワードで絞り込み' });
    const typeSel = h('select', h('option', { value: '' }, 'すべての種類'), types.map(t => h('option', { value: t }, M.ENTITIES[t]?.label || t)));
    const list = h('div.picker-list');
    const draw = () => {
      list.innerHTML = '';
      const kw = q.value.trim().toLowerCase();
      const rows = types.filter(t => !typeSel.value || t === typeSel.value).flatMap(t => S.list(t))
        .filter(r => !kw || JSON.stringify(r.data).toLowerCase().includes(kw))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      if (!rows.length) list.appendChild(h('div.empty', '該当する情報がありません。先に該当ページで登録してください。'));
      rows.forEach(r => {
        const cb = h('input', { type: 'checkbox', checked: sel.has(r.id) });
        cb.addEventListener('change', () => cb.checked ? sel.add(r.id) : sel.delete(r.id));
        list.appendChild(h('label', cb, h('div', h('div', S.titleOf(r)), h('div.small.muted', M.ENTITIES[r.type]?.label + (r.data.facts ? '｜事実: ' + U.truncate(r.data.facts, 40) : '')))));
      });
    };
    q.addEventListener('input', draw); typeSel.addEventListener('change', draw);
    let done = false;
    const m = M.modal({
      kind: 'dialog', title, body: h('div.col', h('div.row', { style: { flexWrap: 'nowrap' } }, q, types.length > 1 ? typeSel : null), list),
      foot: [h('span.small.muted', '複数選択できます'), h('div.row', h('button.btn', { on: { click: () => { done = true; m.close(); res(null); } } }, 'キャンセル'), h('button.btn.primary', { on: { click: () => { done = true; m.close(); res([...sel]); } } }, '決定'))],
      onClose: () => { if (!done) res(null); }
    });
    draw(); setTimeout(() => q.focus(), 30);
  });

  UI.filesInput = (files, set) => {
    files = [...files];
    const wrap = h('div');
    const draw = () => {
      wrap.innerHTML = '';
      const box = h('div.att');
      files.forEach((f, i) => {
        const item = h('div.att-item', { title: f.name });
        const isImg = UI.isRasterImage(f); // SVG etc. get an icon, not a preview
        const thumb = h('div', { style: { height: '70px', display: 'grid', placeItems: 'center', fontSize: '22px' } }, isImg ? '🖼' : (UI.inlineType(f) === 'application/pdf' ? '📄' : '📎'));
        item.append(thumb, h('div.nm', f.name), h('button.x', { type: 'button', 'aria-label': '削除', title: '削除', on: { click: async (e) => { e.stopPropagation(); if (!await UI.askDel(f.name, '添付ファイルはすぐに削除され、元に戻せません。')) return; const k = files.indexOf(f); if (k < 0) return; S.deleteFile(f.fileId); files.splice(k, 1); set([...files]); draw(); } } }, '✕'));
        item.style.cursor = 'pointer';
        item.title = f.name + (UI.inlineType(f) ? '' : '（クリックでダウンロード）');
        item.addEventListener('click', () => UI.openFile(f));
        if (isImg) S.fileURL(f.fileId).then(u => { if (u) thumb.replaceWith(h('img', { src: u, alt: f.name })); });
        box.appendChild(item);
      });
      const add = h('button.btn.sm', { type: 'button', on: { click: async () => {
        const picked = await U.pickFile('image/*,application/pdf,.png,.jpg,.jpeg,.webp,.gif,.pdf,.csv,.txt,.xlsx,.docx', true);
        if (!picked || !picked.length) return;
        for (const file of picked) {
          if (file.size > 25 * 1024 * 1024) { M.toast(file.name + ' は25MBを超えています'); continue; }
          try { files.push(await S.putFile(file)); } catch (e) { M.toast(e.message); }
        }
        set([...files]); draw();
      } } }, '＋ ファイルを添付');
      // paste screenshot
      const paste = h('div.small.muted', { tabindex: 0, style: { border: '1px dashed var(--border)', padding: '6px', borderRadius: '6px', marginTop: '6px' } }, 'ここをクリックして Ctrl+V でスクリーンショットを貼り付け');
      paste.addEventListener('paste', async (e) => {
        const items = [...(e.clipboardData?.items || [])].filter(i => i.type.startsWith('image/'));
        for (const it of items) { const blob = it.getAsFile(); const file = new File([blob], 'screenshot-' + U.today() + '.png', { type: blob.type }); files.push(await S.putFile(file)); }
        if (items.length) { set([...files]); draw(); }
      });
      wrap.append(box, h('div', { style: { marginTop: '6px' } }, add), paste);
    };
    draw(); return wrap;
  };

  UI.iceInput = (ice, set) => {
    ice = Object.assign({}, ice);
    const score = h('b');
    const upd = () => { const s = M.Calc.ice(ice); score.textContent = s == null ? '未評価（3項目すべて入力すると算出）' : s.toFixed(1) + ' / 10'; set(Object.assign({}, ice)); };
    const row = (k, label, help) => {
      const s = h('select', h('option', { value: '' }, '—'), Array.from({ length: 10 }, (_, i) => h('option', { value: i + 1, selected: U.num(ice[k]) === i + 1 }, i + 1)));
      s.addEventListener('change', () => { ice[k] = s.value ? Number(s.value) : null; upd(); });
      const why = h('input', { type: 'text', value: ice[k + 'Why'] || '', placeholder: '評価根拠' });
      why.addEventListener('input', () => { ice[k + 'Why'] = why.value; set(Object.assign({}, ice)); });
      return h('tr', h('td', h('b', label), h('div.small.muted', help)), h('td', { style: { width: '90px' } }, s), h('td', why));
    };
    const el = h('div', h('div.table-wrap', h('table.tbl', h('tbody',
      row('i', 'Impact', '成果への影響'), row('c', 'Confidence', '確信度（根拠の強さ）'), row('e', 'Ease', '実行のしやすさ')))),
      h('div', { style: { marginTop: '6px' } }, 'ICEスコア（平均）：', score));
    const s0 = M.Calc.ice(ice); score.textContent = s0 == null ? '未評価（3項目すべて入力すると算出）' : s0.toFixed(1) + ' / 10';
    return el;
  };

  UI.abInput = (ab, set) => {
    ab = Object.assign({}, ab);
    const out = h('div', { style: { marginTop: '8px' } });
    const calc = () => {
      const r = M.Calc.abTest(ab.nA, ab.cA, ab.nB, ab.cB);
      out.innerHTML = '';
      if (!r) { out.append(h('div.small.muted', '4つの値を入力すると結果が表示されます。')); }
      else if (r.error) out.append(h('div.sugg.bad', r.error));
      if (r && !r.error) out.append(M.Charts.hbar([{ label: 'A ' + (ab.nameA || '（コントロール）'), value: r.pA, color: '#94A3B8' }, { label: 'B ' + (ab.nameB || '（テスト）'), value: r.pB }], { fmt: v => U.pct(v, 2) }));
      if (r && !r.error) out.append(h('div.sugg' + (r.significant ? '.info' : ''),
        h('div', `A: ${U.pct(r.pA, 2)}　B: ${U.pct(r.pB, 2)}　改善率: ${r.lift == null ? '—' : U.pct(r.lift)}　p値: ${r.p.toFixed(4)}`),
        h('div.why', r.significant ? '有意水準5%で差があると判断できます（偶然の可能性は低い）。ただし期間・季節要因など他の条件差がないか確認してください。' : '統計的に有意な差とは言えません。サンプルを増やすか、データ不足で保留を検討してください。'),
        r.small ? h('div.why', '⚠ 成果数が少ないため近似の精度が低い可能性があります。') : null));
      const ss = M.Calc.sampleSize(ab.base, ab.mde);
      out.append(h('div.small', { style: { marginTop: '6px' } }, '必要サンプル数の目安（各群）：', h('b', ss ? U.fmt(ss) + ' 人' : '基準CVRと検出したい改善率を入力'), h('span.muted', '（有意水準5%・検出力80%）')));
    };
    const num = (k, label) => { const i = h('input', { type: 'text', inputmode: 'decimal', value: ab[k] ?? '', placeholder: label }); i.addEventListener('input', () => { ab[k] = U.num(i.value); set(Object.assign({}, ab)); calc(); }); return h('div', h('label.fl', label), i); };
    const nmA = h('input', { type: 'text', value: ab.nameA || '', placeholder: 'A案の内容' }); nmA.addEventListener('input', () => { ab.nameA = nmA.value; set(Object.assign({}, ab)); });
    const nmB = h('input', { type: 'text', value: ab.nameB || '', placeholder: 'B案の内容' }); nmB.addEventListener('input', () => { ab.nameB = nmB.value; set(Object.assign({}, ab)); });
    const el = h('div',
      h('div.grid.g2', h('div', h('label.fl', 'A案（コントロール）'), nmA), h('div', h('label.fl', 'B案（テスト）'), nmB)),
      h('div.grid.g4', { style: { marginTop: '8px' } }, num('nA', 'A 母数'), num('cA', 'A 成果数'), num('nB', 'B 母数'), num('cB', 'B 成果数')),
      h('div.grid.g2', { style: { marginTop: '8px' } }, num('base', '基準CVR（%）'), num('mde', '検出したい改善率（%）')),
      out);
    calc(); return el;
  };

  // ---------- Generic form ----------
  // returns { el, data } where data is a live working copy
  // "?" mark explaining glossary terms that appear in a label
  let termRe = null;
  UI.termTip = (text) => {
    if (!termRe) {
      const terms = M.GLOSSARY.flatMap(([t]) => t.split(/\s*\/\s*|（|）/)).map(s => s.trim()).filter(s => s.length >= 2);
      termRe = new RegExp('(' + [...new Set(terms)].sort((a, b) => b.length - a.length).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')');
    }
    const m = String(text).match(termRe); if (!m) return null;
    const g = M.GLOSSARY.find(([t]) => t.split(/\s*\/\s*|（|）/).map(s => s.trim()).includes(m[1]));
    if (!g) return null;
    return h('button.term-tip', { type: 'button', title: g[0] + '：' + g[1], 'aria-label': g[0] + 'の意味', on: { click: (e) => { e.preventDefault(); e.stopPropagation(); M.modal({ kind: 'dialog', title: '用語：' + g[0], body: h('div', h('p', g[1]), h('p.small.muted', 'カテゴリー：' + (g[2] || '—')), h('a.small', { href: '#/glossary', on: { click: () => document.querySelectorAll('.modal-back').forEach(x => x.remove()) } }, '用語集を開く →')) }); } } }, '?');
  };

  UI.form = (fields, data, opts = {}) => {
    data = Object.assign({}, data);
    let base = U.clone(data); // the values when the form was opened (or last saved)
    const el = h('div.form');
    const basicKeys = opts.type && M.BASIC_FIELDS[opts.type];
    const filled = (fd) => !U.isBlank(data[fd.key]) && !(fd.type === 'ice' && M.Calc.ice(data[fd.key]) == null);
    const isBasic = (fd) => !basicKeys || fd.required || basicKeys.includes(fd.key) || filled(fd);
    let simple = !!(basicKeys && opts.simple);
    const sections = [];
    let sec = null, curGroup;
    const computedEls = [], inputsByKey = {};
    // fields marked money:true (price, cost, … in js/schema.js) are shown together as one お金の計算 card (js/money.js)
    let moneyCard = null;
    fields.forEach(fd => {
      if (fd.money && UI.moneyCard) {
        if (moneyCard) return;
        const mf = fields.filter(x => x.money), keys = mf.map(x => x.key);
        moneyCard = UI.moneyCard(data, () => { refreshComputed(); opts.onChange && opts.onChange(data); },
          { fixed: keys.includes('fixedCost'), certKeys: opts.certainty ? mf.filter(x => x.certainty).map(x => x.key) : [] });
        curGroup = '\u0000money';
        sec = { title: null, grid: h('div.form-grid'), items: [] };
        el.appendChild(sec.grid); sections.push(sec);
        const box = h('div.field.full', moneyCard);
        sec.grid.appendChild(box); sec.items.push({ box, basic: true });
        return;
      }
      if (!sec || fd.group !== curGroup) {
        curGroup = fd.group;
        sec = { title: fd.group ? h('div.form-group-title', fd.group) : null, grid: h('div.form-grid'), items: [] };
        if (sec.title) el.appendChild(sec.title); el.appendChild(sec.grid); sections.push(sec);
      }
      const kind = fd.kind ? UI.KIND[fd.kind] : null;
      const label = h('label.fl', fd.label, fd.required ? h('span.req', '必須') : null, kind ? h('span.badge.' + kind[1], { style: { marginLeft: '6px' } }, kind[0]) : null, UI.termTip(fd.label));
      const fdx = Object.assign({}, fd, { placeholder: fd.placeholder || M.example(opts.type || '', fd.key) });
      let input;
      if (fd.type === 'computed') {
        input = h('div', { style: { padding: '6px 0' } }); computedEls.push([fd, input]);
      } else {
        input = UI.input(fdx, data[fd.key], (v) => {
          data[fd.key] = v;
          // a breakdown (内訳) fills its total into the target field (e.g. costLines → cost)
          if (fd.type === 'lines' && fd.target) {
            const t = UI.linesTotal(v);
            if (t) { data[fd.target] = t.total; const ti = inputsByKey[fd.target]?.querySelector('input'); if (ti) ti.value = t.total; }
          }
          refreshAll(); opts.onChange && opts.onChange(data);
        });
        inputsByKey[fd.key] = input;
      }
      let body = input;
      if (fd.certainty && opts.certainty) {
        const c = h('select.cert', { 'aria-label': fd.label + 'の確度', title: '未確定：まだ決まっていない／仮設定：とりあえずの値／確定：決定済み' }, M.OPT.certainty.map(o => h('option', { value: o, selected: (data[fd.key + '__c'] || '未確定') === o }, o)));
        c.addEventListener('change', () => { data[fd.key + '__c'] = c.value; opts.onChange && opts.onChange(data); });
        body = h('div.field-row', input, c);
      }
      const box = h('div.field' + (fd.full || ['links', 'files', 'ice', 'ab', 'multiselect', 'lines'].includes(fd.type) ? '.full' : ''), label, body, fd.help ? h('div.help', fd.help) : null);
      sec.grid.appendChild(box); sec.items.push({ box, basic: isBasic(fd) });
    });
    // simple / full toggle
    const hiddenCount = () => sections.reduce((a, s) => a + s.items.filter(i => !i.basic).length, 0);
    const apply = () => sections.forEach(s => {
      let visible = 0;
      s.items.forEach(i => { const show = !simple || i.basic; i.box.style.display = show ? '' : 'none'; if (show) visible++; });
      if (s.title) s.title.style.display = visible ? '' : 'none';
      s.grid.style.display = visible ? '' : 'none';
    });
    if (basicKeys && hiddenCount()) {
      const btn = h('button.btn.sm', { type: 'button' });
      const lab = () => { btn.textContent = simple ? '▼ すべての項目を表示（あと' + hiddenCount() + '項目）' : '▲ かんたん入力に戻す'; };
      btn.addEventListener('click', () => { simple = !simple; S.setSetting('formSimple', simple); apply(); lab(); });
      lab();
      el.prepend(h('div.sugg.info', { style: { marginBottom: '10px' } },
        h('div.row', { style: { justifyContent: 'space-between' } }, h('span.small', simple ? '✏️ かんたん入力：まずは表示されている項目だけでOKです。分かる所から書きましょう。' : '📋 すべての項目を表示中。空欄のままでも保存できます。'), btn)));
      const note = el.firstChild.querySelector('.small');
      btn.addEventListener('click', () => { note.textContent = simple ? '✏️ かんたん入力：まずは表示されている項目だけでOKです。分かる所から書きましょう。' : '📋 すべての項目を表示中。空欄のままでも保存できます。'; });
      apply();
    }
    const refreshComputed = () => { computedEls.forEach(([fd, box]) => {
      if (fd.compute === 'bizMargin') {
        const r = M.Calc.bizMargin(data);
        box.innerHTML = '';
        box.append(r ? h('span', h('b', U.pct(r.pct)), h('span.muted.small', `（1件あたり粗利 ${U.yen(r.unit)}${r.varMissing ? '・変動費未入力のため含まず' : ''}${r.laborMissing ? '・人件費未入力のため含まず' : ''}）`)) : h('span.muted', '販売価格と原価を入力すると自動計算されます'));
      }
    }); };
    const refreshAll = () => { refreshComputed(); moneyCard && moneyCard.refresh(); };
    refreshComputed();
    const changes = () => UI.changedFields(base, data);
    return { el, data, get: () => data, changes, dirty: () => Object.keys(changes()).length > 0, markClean: () => { base = U.clone(data); } };
  };

  // record forms open in a drawer. M.formDirty(scope) = true when an open form (inside scope, if given) has unsaved input.
  // Used when a drawer is about to be closed by clicking outside / Esc / moving to another page.
  const openForms = new Set();
  M.formDirty = (scope) => {
    for (const x of [...openForms]) {
      if (!x.anchor.isConnected) { openForms.delete(x); continue; }
      if ((!scope || scope === x.anchor || scope.contains(x.anchor)) && x.form.dirty()) return true;
    }
    return false;
  };
  // a dialog built elsewhere (e.g. the strategy map) joins the same "unsaved input" check. form: any object with dirty()
  UI.trackForm = (form, anchor) => { openForms.add({ form, anchor }); };

  UI.validate =(fields, data) => {
    const miss = fields.filter(f => f.required && U.isBlank(data[f.key]));
    return miss.length ? miss.map(f => f.label).join('、') + ' は必須です' : null;
  };

  // ---------- Record drawer ----------
  UI.openRecord = (id) => { const r = S.get(id); if (!r) return M.toast('この情報は削除されています'); UI.recordDrawer(r.type, id); };

  UI.recordDrawer = (type, id, preset = {}, opts = {}) => {
    const def = M.ENTITIES[type];
    const rec = id ? S.get(id) : null;
    const initial = rec ? rec.data : Object.assign({}, preset);
    const form = UI.form(def.fields, initial, { type, simple: S.settings().formSimple !== false });
    const tabs = h('div.tabs');
    const panes = {};
    const body = h('div');
    const addTab = (key, label, pane) => {
      panes[key] = pane;
      const b = h('button.tab', { type: 'button', on: { click: () => show(key) } }, label); b.dataset.key = key; tabs.appendChild(b);
    };
    const show = (key) => { [...tabs.children].forEach(b => b.classList.toggle('active', b.dataset.key === key)); body.innerHTML = ''; body.appendChild(panes[key]()); };
    addTab('form', '入力', () => form.el);
    if (rec) {
      addTab('lineage', '根拠をたどる', () => h('div',
        h('p.small.muted', 'この情報が「なぜ」作られたのかを、紐付けをさかのぼって表示します（施策 → 戦略 → 分析 → リサーチ）。'),
        UI.lineage(rec)));
      addTab('links', '関連・被参照', () => {
        const back = S.backlinks(rec.id);
        const cited = UI.docsCiting(rec.id);
        return h('div',
          h('h3', 'この情報を参照している項目'),
          back.length ? h('div.list', back.map(r => h('div.list-item', UI.recordLink(r.id)))) : h('p.muted', 'まだ参照されていません。'),
          h('h3', { style: { marginTop: '16px' } }, '引用している分析・戦略'),
          cited.length ? h('div.list', cited.map(c => h('div.list-item', h('a', { href: '#/' + c.key }, M.ROUTE_LABEL[c.key] || c.key), h('span.muted.small', c.where)))) : h('p.muted', 'まだ分析に引用されていません。'));
      });
      addTab('hist', '更新履歴', () => h('div',
        h('p.small.muted', '作成: ' + U.dt(rec.createdAt) + '　最終更新: ' + U.dt(rec.updatedAt)),
        (rec.history || []).length ? h('div.list', rec.history.map(hh => h('div.list-item', h('div.grow',
          h('div.small', U.dt(hh.at) + (hh.by ? '（' + (M.Team?.label ? M.Team.label(hh.by) : hh.by) + '）' : '') + '　変更: ' + hh.fields.map(k => def.fields.find(f => f.key === k)?.label || k).join('、')),
          h('div.small.muted', Object.entries(hh.before).map(([k, v]) => (def.fields.find(f => f.key === k)?.label || k) + '（変更前）: ' + U.truncate(Array.isArray(v) ? v.length + '件' : (v ?? '空欄'), 60)).join(' / ')))))) : h('p.muted', '変更履歴はまだありません。')));
    }
    const save = (close = true) => {
      const d = form.get();
      const err = UI.validate(def.fields, d); if (err) { M.toast(err); return null; }
      let r;
      if (rec) {
        // send only what was changed in this form: changes other members made meanwhile are kept
        r = S.update(rec.id, form.changes());
        if (!r) { M.toast('この項目は他の端末で削除されたため、保存できませんでした', 5000); return null; }
      } else r = S.create(type, d);
      form.markClean();
      M.toast('保存しました');
      opts.onSave && opts.onSave(r);
      if (close) m.close();
      return r;
    };
    const extra = (opts.extraActions || []).map(a => h('button.btn', { on: { click: () => { const r = save(false); if (r) { m.close(); a.run(r); } } } }, a.label));
    const del = async () => {
      const back = S.backlinks(rec.id), cited = UI.docsCiting(rec.id);
      const warn = back.length || cited.length ? '\n\nこの情報は次から参照されています（削除すると紐付けが解除されます）：\n' + back.slice(0, 8).map(r => '・' + (M.ENTITIES[r.type]?.label || '') + '「' + S.titleOf(r) + '」').join('\n') + (cited.length ? '\n・分析/戦略シート：' + cited.map(c => M.ROUTE_LABEL[c.key] || c.key).join('、') : '') : '';
      if (await M.confirm('「' + S.titleOf(rec) + '」を削除しますか？この操作は取り消せません。' + warn, '削除する', true)) { S.remove(rec.id); form.markClean(); m.close(); M.toast('削除しました'); }
    };
    const dup = () => { const d = U.clone(form.get()); d[def.titleField] = (d[def.titleField] || '') + '（コピー）'; delete d.attachments; form.markClean(); m.close(); UI.recordDrawer(type, null, d); M.toast('複製しました。内容を確認して保存してください（添付ファイルは複製されません）'); };
    const favBtn = rec ? h('button.btn' + (rec.fav ? '.primary' : ''), { title: 'お気に入り', 'aria-pressed': String(!!rec.fav), on: { click: () => { rec.fav = !rec.fav; rec.updatedAt = U.now(); S.save(); favBtn.classList.toggle('primary', rec.fav); favBtn.textContent = rec.fav ? '★ お気に入り' : '☆ お気に入り'; M._dirtyWhileModal = true; } } }, rec.fav ? '★ お気に入り' : '☆ お気に入り') : null;
    const m = M.modal({
      title: (rec ? '' : '新規 ') + def.label + (rec ? '：' + U.truncate(S.titleOf(rec), 30) : ''),
      body: h('div', tabs, body),
      foot: [
        rec ? h('div.row', h('button.btn.danger', { on: { click: del } }, '削除'), h('button.btn', { on: { click: dup } }, '複製'), favBtn) : h('span'),
        h('div.row', ...extra, h('button.btn', { on: { click: () => m.close() } }, 'キャンセル'), h('button.btn.primary.btn-save', { on: { click: () => save() } }, '保存'))]
    });
    openForms.add({ form, anchor: m.el });
    show('form');
    return m;
  };

  // Evidence lineage: follow "links" fields upstream recursively (initiative → strategy → analysis → research)
  UI.lineage = (rec, depth = 0, seen = new Set()) => {
    seen.add(rec.id);
    const def = M.ENTITIES[rec.type];
    const kids = [];
    def.fields.filter(f => f.type === 'links' && (rec.data[f.key] || []).length).forEach(f => {
      rec.data[f.key].forEach(id => {
        const r = S.get(id); if (!r) return;
        kids.push(h('div', { style: { marginTop: '6px' } }, h('div.lv', f.label), h('div', UI.recordLink(id), seen.has(id) ? h('span.small.muted', '（上で表示済み）') : null),
          !seen.has(id) && depth < 5 ? h('div.lineage', UI.lineage(r, depth + 1, seen)) : null));
      });
    });
    if (rec.data.sourceDoc) {
      const key = rec.data.sourceDoc;
      const d = S.hasDoc(key) ? S.doc(key) : null;
      const cites = d ? [...new Set((JSON.stringify(Object.assign({}, d, { _versions: undefined })).match(/"[a-z-]{2,3}_[a-z0-9]+"/g) || []).map(s => s.replace(/"/g, '')))].filter(id => S.get(id) && !seen.has(id)) : [];
      kids.push(h('div', { style: { marginTop: '6px' } }, h('div.lv', '元になった分析'), h('a', { href: '#/' + key }, M.ROUTE_LABEL[key] || key),
        cites.length ? h('div.lineage', h('div.lv', 'その分析が引用しているリサーチ'), cites.map(id => h('div', UI.recordLink(id)))) : null));
    }
    if (!kids.length) return depth === 0 ? h('p.muted.small', '紐付けられた根拠がありません。「関連戦略」「根拠リサーチ」などを紐付けると、ここから根拠をさかのぼれます。') : h('span');
    return h('div', kids);
  };

  // find docs that cite a record id
  UI.docsCiting = (id) => {
    const docs = (S.state().docs[S.currentBizId()]) || {};
    const out = [];
    for (const [key, d] of Object.entries(docs)) {
      const json = JSON.stringify(Object.assign({}, d, { _versions: undefined }));
      if (json.includes('"' + id + '"')) out.push({ key, where: '' });
    }
    return out;
  };

  // ---------- Generic analysis item list (for frameworks) ----------
  // items: [{id,text,kind,cites:[],score}] ; renders editable list with kind + citations
  UI.itemList = (items, onChange, opts = {}) => {
    const wrap = h('div');
    const draw = () => {
      wrap.innerHTML = '';
      items.forEach((it, i) => {
        const ta = h('textarea', { value: it.text || '', rows: 2, placeholder: opts.placeholder || '内容を入力' });
        ta.addEventListener('input', () => { it.text = ta.value; onChange(); });
        const kind = h('select', { style: { width: '74px', fontSize: '12px', padding: '3px' } }, Object.entries(UI.KIND).map(([k, [l]]) => h('option', { value: k, selected: (it.kind || 'fact') === k }, l)));
        kind.addEventListener('change', () => { it.kind = kind.value; onChange(); });
        const extra = [];
        if (opts.score) {
          const sc = h('select', { style: { width: '74px', fontSize: '12px', padding: '3px' }, title: opts.score }, h('option', { value: '' }, opts.score), [1, 2, 3, 4, 5].map(n => h('option', { value: n, selected: U.num(it.score) === n }, opts.score + n)));
          sc.addEventListener('change', () => { it.score = sc.value ? Number(sc.value) : null; onChange(); });
          extra.push(sc);
        }
        const cites = h('div.cite', (it.cites || []).map(cid => h('span', UI.recordLink(cid), ' ')));
        wrap.appendChild(h('div.item-row',
          h('div.grow', ta, cites),
          h('div.col', { style: { gap: '4px' } }, kind, ...extra,
            h('button.btn.sm', { type: 'button', title: 'リサーチを引用', on: { click: async () => { const r = await UI.pickRecords(opts.citeTypes || M.RESEARCH_TYPES, it.cites || [], '根拠となるリサーチを引用'); if (r) { it.cites = r; onChange(); draw(); } } } }, '📎引用'),
            UI.delBtn(() => it.text, () => { const k = items.indexOf(it); if (k >= 0) items.splice(k, 1); onChange(); draw(); }, { skip: () => U.isBlank(it.text) && !(it.cites || []).length }))));
      });
      wrap.appendChild(h('button.btn.sm', { type: 'button', on: { click: () => { items.push({ id: U.uid('it_'), text: '', kind: opts.defaultKind || 'fact', cites: [] }); onChange(); draw(); } } }, '＋ 項目を追加'));
    };
    draw(); return wrap;
  };

  // labelled textarea bound to object key
  UI.boundText = (obj, key, label, onChange, opts = {}) => {
    const ta = h(opts.single ? 'input' : 'textarea', { type: 'text', value: obj[key] || '', rows: opts.rows || 3, placeholder: opts.placeholder || '' });
    ta.addEventListener('input', () => { obj[key] = ta.value; onChange(); });
    const kind = opts.kind ? UI.KIND[opts.kind] : null;
    if (!opts.placeholder && M.EXAMPLES[key]) ta.placeholder = M.EXAMPLES[key];
    return h('div.field', label ? h('label.fl', label, kind ? h('span.badge.' + kind[1], { style: { marginLeft: '6px' } }, kind[0]) : null, UI.termTip(label)) : null, ta, opts.help ? h('div.help', opts.help) : null);
  };

  // common footer for analysis pages
  UI.analysisFooter = (doc, onChange, docKey, originLabel) => h('div.card', { style: { marginTop: '14px' } },
    h('h2', '分析のまとめ'),
    h('div.form-grid',
      UI.boundText(doc, 'result', '分析結果', onChange, { kind: 'interp' }),
      UI.boundText(doc, 'issues', '発見した課題', onChange),
      UI.boundText(doc, 'implications', '戦略への示唆', onChange, { kind: 'interp' }),
      UI.boundText(doc, 'moreResearch', '追加調査項目', onChange, { help: '不足している事実・確認すべきこと' })),
    h('div.row',
      h('button.btn.primary', { on: { click: () => UI.recordDrawer('strategyCandidate', null, { origin: originLabel, sourceDoc: docKey, detail: doc.implications || '', rationale: (doc.result || '') + '', status: '検討中' }) } }, '＋ この分析から戦略候補を作成'),
      h('button.btn', { on: { click: async () => { const note = await M.prompt('版を保存', '変更メモ（任意）'); if (note !== null) { S.snapshotDoc(docKey, note); M.toast('版を保存しました'); M.render(); } } } }, '版を保存（更新履歴）')),
    UI.versionList(docKey));

  UI.versionList = (docKey) => {
    const d = S.doc(docKey); const v = d._versions || [];
    if (!v.length) return h('p.small.muted', { style: { marginTop: '10px' } }, '保存された版はまだありません。重要な変更時に「版を保存」すると更新履歴に残ります。');
    return h('details', { style: { marginTop: '10px' } }, h('summary.small', '更新履歴（' + v.length + '版）'),
      h('div.list', v.map((ver, i) => h('div.list-item', h('div.grow', h('div.small', U.dt(ver.at) + (ver.note ? '　' + ver.note : ''))),
        h('button.btn.sm', { on: { click: () => UI.showVersion(docKey, ver) } }, '内容を見る'),
        h('button.btn.sm', { on: { click: async () => { if (await M.confirm('この版の内容に戻しますか？（現在の内容は自動で版として保存されます）')) { S.snapshotDoc(docKey, '復元前の自動保存'); const cur = S.doc(docKey); const restored = Object.assign(U.clone(ver.data), { _versions: cur._versions }); S.saveDoc(docKey, restored); M.render(); } } } }, 'この版に戻す')))));
  };
  UI.showVersion = (docKey, ver) => {
    M.modal({ kind: 'dialog', title: U.dt(ver.at) + ' の版', body: h('pre', { style: { whiteSpace: 'pre-wrap', fontSize: '12px' } }, UI.docToText(ver.data)) });
  };
  // plain-text rendering of an analysis/strategy sheet (used for viewing saved versions)
  UI.docToText = (d) => {
    const walk = (o, depth = 0) => {
      if (o == null) return '';
      if (Array.isArray(o)) return o.map(x => walk(x, depth)).filter(Boolean).join('\n');
      if (typeof o === 'object') {
        if ('text' in o) { const k = o.kind ? '[' + (UI.KIND[o.kind]?.[0] || '') + ']' : ''; const c = (o.cites || []).length ? '（引用: ' + o.cites.map(id => S.titleOf(S.get(id))).join('、') + '）' : ''; return o.text ? '  '.repeat(depth) + '- ' + k + o.text + (o.score ? ' 評価' + o.score : '') + c : ''; }
        return Object.entries(o).filter(([k]) => !k.startsWith('_')).map(([k, v]) => { const t = walk(v, depth + 1); return t ? '  '.repeat(depth) + k + ':\n' + t : ''; }).filter(Boolean).join('\n');
      }
      return '  '.repeat(depth) + String(o);
    };
    return walk(d);
  };

  UI.csvButtons = (type, rows) => {
    const def = M.ENTITIES[type];
    const exportCsv = () => {
      const cols = def.fields.filter(f => !['files', 'ice', 'ab'].includes(f.type));
      const data = [['id', ...cols.map(c => c.label), '作成日', '更新日'], ...rows.map(r => [r.id, ...cols.map(c => { const v = r.data[c.key]; return c.type === 'links' ? (v || []).map(id => S.titleOf(S.get(id))).join('|') : v; }), r.createdAt, r.updatedAt])];
      U.download(def.label + '_' + U.today() + '.csv', '﻿' + U.toCSV(data), 'text/csv');
    };
    const importCsv = async () => {
      const file = await U.pickFile('.csv,text/csv'); if (!file) return;
      const rows2 = U.parseCSV(await U.readText(file)); if (rows2.length < 2) return M.toast('データ行がありません');
      const head = rows2[0].map(s => s.trim());
      const map = head.map(hd => def.fields.find(f => f.label === hd || f.key === hd));
      if (!map.some(Boolean)) return M.toast('列名が一致しません。エクスポートしたCSVの見出しを使ってください。');
      let count = 0;
      rows2.slice(1).forEach(row => {
        const d = {};
        row.forEach((v, i) => { const fd = map[i]; if (!fd || v === '') return; if (fd.type === 'number') d[fd.key] = U.num(v); else if (fd.type === 'tags' || fd.type === 'multiselect') d[fd.key] = v.split('|').filter(Boolean); else if (['links', 'files', 'ice', 'ab'].includes(fd.type)) return; else d[fd.key] = v; });
        if (Object.keys(d).length) { S.create(type, d, { silent: true }); count++; }
      });
      S.log(def.label + 'をCSVから' + count + '件インポート', '#/' + def.route);
      M.toast(count + '件インポートしました'); M.render();
    };
    return [h('button.btn', { on: { click: importCsv } }, 'CSVインポート'), h('button.btn', { on: { click: exportCsv } }, 'CSVエクスポート')];
  };
})(window.MOS);
