/* Marketing OS — Gmail page: search / read mail, turn a mail into a task or customer research, create drafts */
'use strict';
(function (M) {
  const { h, U, Store: S, UI } = M;
  const fromName = (f) => String(f || '').replace(/<[^>]+>/, '').replace(/"/g, '').trim() || f;
  const low = (s) => String(s || '').trim().toLowerCase();
  const fromAddr = (f) => (String(f || '').match(/<([^>]+)>/) || [, f])[1];

  M.route('mail', () => {
    const X = M.GApps;
    const st = M.page._mail = M.page._mail || { q: 'in:inbox', items: null, next: null, loading: false, err: '' };
    const sub = '受信メールを見て、タスクや顧客の声（顧客リサーチ）として保存できます。下書きの作成もここから。';
    if (!X || !X.enabled()) return M.page('mail', 'Gmail', sub, h('div', X ? X.bar('のGmail・カレンダー・ToDo') : null,
      h('div.card', h('h3', 'できること'), h('ul.small', h('li', 'Gmailの受信メールを検索・表示'), h('li', 'メールをワンタップでタスクに（期限・メモ付き）'), h('li', 'お客様からのメールを「顧客の声」として顧客リサーチに保存'), h('li', '返信やお知らせの下書きを作成（送信はGmailで確認してから）')))));
    if (!X.ready()) return M.page('mail', 'Gmail', sub, h('div', X.bar('のGmail・カレンダー・ToDo'), h('div.card', UI.empty('Googleへのログインが切れています（約1時間で切れます）。', 'Googleにログイン', async () => { await X.signIn(); M.render(); }))));

    const load = (more) => {
      st.loading = true; st.err = '';
      X.mailSearch(st.q, more ? st.next : null)
        .then(r => { st.items = more ? [...(st.items || []), ...r.items] : r.items; st.next = r.next; })
        .catch(e => { st.err = e.message; if (!more) st.items = []; else M.toast('続きのメールを読み込めませんでした。少し待ってから、もう一度「さらに読み込む」を押してください。', 5000); })
        .finally(() => { st.loading = false; if (M.parseHash().name === 'mail') M.render(); });
    };
    if (st.items == null && !st.loading) load();

    const q = h('input', { type: 'search', value: st.q, placeholder: '例：件名や本文のことば、相手の名前やメールアドレス', 'aria-label': 'メールの検索' });
    const go = () => { st.q = q.value.trim() || 'in:inbox'; st.items = null; load(); M.render(); };
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    const chips = [['受信トレイ', 'in:inbox'], ['未読', 'is:unread in:inbox'], ['今週', 'in:inbox newer_than:7d'], ['スター付き', 'is:starred'], ['送信済み', 'in:sent']];

    const withBody = async (m, fn) => { try { M.toast('メールを読み込んでいます…', 1500); fn(await X.mailBody(m.id)); } catch (e) { M.toast(e.message, 5000); } };
    const toTask = (m) => withBody(m, (b) => UI.recordDrawer('task', null, { title: m.subject, status: '未着手', note: ['差出人：' + m.from, '日時：' + U.dt(m.date), 'Gmail：' + X.gmailLink(m.threadId), '', U.truncate(b, 1500)].join('\n') }));
    const toVoice = (m) => withBody(m, (b) => UI.recordDrawer('r-customer', null, { title: '問い合わせ：' + m.subject, method: '問い合わせ・商談記録', date: U.date(m.date), source: 'Gmail（' + fromName(m.from) + '）', url: X.gmailLink(m.threadId), facts: U.truncate(b, 3000) }));
    const toCustomer = (m) => withBody(m, (b) => {
      const addr = low(fromAddr(m.from));
      const ex = S.list('customer').find(c => low(c.data.email) === addr);
      if (ex) { M.toast('この差出人はすでに顧客として登録されています'); return UI.openRecord(ex.id); }
      UI.recordDrawer('customer', null, { name: fromName(m.from), email: addr, stage: '問い合わせ', source: 'メール', firstDate: U.date(m.date), owner: M.Team?.me() || undefined,
        nextAction: '返信する', nextDate: U.today(), note: ['件名：' + m.subject, 'Gmail：' + X.gmailLink(m.threadId), '', U.truncate(b, 1500)].join('\n') });
    });
    const reply = (m) => X.composeDialog({ to: fromAddr(m.from), subject: /^re:/i.test(m.subject) ? m.subject : 'Re: ' + m.subject, text: '' });
    const actions = (m) => h('div.row', { style: { gap: '6px', flexWrap: 'wrap', marginTop: '6px' } },
      h('button.btn.sm.primary', { on: { click: () => toTask(m) } }, '＋ タスクにする'),
      h('button.btn.sm', { on: { click: () => toCustomer(m) } }, '見込み客として登録'),
      h('button.btn.sm', { on: { click: () => toVoice(m) } }, '顧客の声として保存'),
      h('button.btn.sm', { on: { click: () => reply(m) } }, '返信の下書き'),
      h('a.btn.sm.ghost', { href: X.gmailLink(m.threadId), target: '_blank', rel: 'noopener' }, 'Gmailで開く'));
    const open = (m) => {
      const box = h('div', h('div.empty', h('div.spinner'), '読み込み中…'));
      M.modal({ title: m.subject, body: h('div', h('p.small.muted', fromName(m.from) + '　' + U.dt(m.date)), actions(m), h('hr'), box) });
      X.mailBody(m.id).then(b => { box.innerHTML = ''; box.append(h('div', { style: { whiteSpace: 'pre-wrap', fontSize: '14px', lineHeight: '1.7' } }, b)); }).catch(e => { box.textContent = e.message; });
    };

    const list = st.loading && !st.items ? h('div.empty', h('div.spinner'), '読み込み中…')
      : st.err && !(st.items || []).length ? h('div.sugg.bad', st.err)
        : !(st.items || []).length ? h('div.empty', '該当するメールはありません。')
          : h('div.list', st.items.map(m => h('div.list-item', { style: { display: 'block' } },
            h('div.row', { style: { justifyContent: 'space-between', gap: '8px' } },
              h('a', { href: 'javascript:void 0', style: { fontWeight: m.unread ? 700 : 500 }, on: { click: () => open(m) } }, m.subject),
              h('span.small.muted', { style: { whiteSpace: 'nowrap' } }, U.dt(m.date).slice(5))),
            h('div.small.muted', fromName(m.from)),
            h('div.small', { style: { color: 'var(--text-2)' } }, U.truncate(m.snippet, 110)),
            actions(m))));

    return M.page('mail', 'Gmail', sub, h('div',
      X.bar('のGmail・カレンダー・ToDo'),
      h('div.card', { style: { marginBottom: '12px' } },
        h('div.row', { style: { gap: '6px' } }, q, h('button.btn.primary', { on: { click: go } }, '検索')),
        h('details.small.muted', { style: { marginTop: '6px' } }, h('summary', '検索のコツ（Gmailと同じ書き方が使えます）'),
          h('ul', { style: { margin: '4px 0 0', paddingLeft: '18px' } },
            h('li', '送信者で探す：「from:」のあとに相手のアドレス（例：from:tanaka@example.com）'),
            h('li', '未読だけ：「is:unread」'),
            h('li', '最近7日間だけ：「newer_than:7d」'),
            h('li', '受信トレイの中だけ：「in:inbox」（下のボタンでも切り替えられます）'))),
        h('div.row', { style: { gap: '6px', flexWrap: 'wrap', marginTop: '8px' } }, chips.map(([l, v]) => h('button.btn.sm' + (st.q === v ? '.primary' : ''), { on: { click: () => { q.value = v; go(); } } }, l)),
          h('span.spacer'), h('button.btn.sm', { on: { click: () => X.composeDialog() } }, '✉ 新しいメールを作成（下書き）'))),
      h('div.card', list,
        st.next && !st.loading ? h('div', { style: { textAlign: 'center', marginTop: '10px' } }, h('button.btn', { on: { click: () => { load(true); } } }, 'さらに読み込む')) : null,
        st.loading && st.items ? h('div.small.muted', { style: { textAlign: 'center' } }, '読み込み中…') : null)));
  });
})(window.MOS);
