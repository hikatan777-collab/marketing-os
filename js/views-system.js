/* Marketing OS — integrations, settings */
'use strict';
(function (M) {
  const { h, U, Store: S, UI } = M;

  // ---------- Integrations ----------
  M.route('integrations', () => {
    const planned = [['Google Analytics', 'サイト流入・CV', 'データ分析（時系列・ファネル）'], ['Google Search Console', '検索キーワード・表示回数', '検索リサーチ'], ['Google Ads / Meta Ads', '表示・クリック・広告費・CV', '広告分析・KPI'], ['Instagram', '投稿・反応（自社アカウント・API規約の範囲内）', 'SNSリサーチ・コンテンツ分析'], ['CRM（HubSpot等）', '問い合わせ・商談・成約', 'ファネル・成約率'], ['Googleスプレッドシート', '実績データ', 'データ分析']];
    return h('div', UI.pageHead('外部連携', '実装済みの連携と、今後の候補を区別して表示しています。'),
      h('div.grid.g2',
        h('div.card', h('h2', '利用可能（実装済み）'), h('div.list',
          h('div.list-item', h('div.grow', h('b', 'CSVインポート / エクスポート'), h('div.small.muted', '各一覧画面から利用できます。広告管理画面や会計ソフトのレポートを取り込めます。'))),
          h('div.list-item', h('div.grow', h('b', '実績データCSV'), h('div.small.muted', 'データ分析 → データ入力 からテンプレートをダウンロードして取り込みます。')), h('a.btn.sm', { href: '#/data' }, '開く')),
          // in team mode the organization database replaces the personal Drive sync (settings hides its card)
          h('div.list-item', h('div.grow', h('b', 'Googleドライブ（PCとスマホの同期）'), h('div.small.muted', M.Cloud?.enabled() ? '組織でデータを共有中のため不要です。PCとスマホのデータは自動でそろいます。' : 'データと添付ファイルをGoogleドライブ経由で端末間で自動同期します。')), M.Cloud?.enabled() ? UI.badge('不要', 'ok') : h('a.btn.sm', { href: '#/settings' }, '設定へ')),
          h('div.list-item', h('div.grow', h('b', 'Googleカレンダー / Google ToDo'), h('div.small.muted', '施策・公開日・検証・目標期限をカレンダーへ、タスクをToDoへ。日付の変更や完了は両方向に反映します。')), h('a.btn.sm', { href: '#/calendar' }, '開く')),
          h('div.list-item', h('div.grow', h('b', 'Gmail'), h('div.small.muted', '受信メールをタスク・顧客の声に。下書き作成、毎日の予定メール（自分宛て）。')), h('a.btn.sm', { href: '#/mail' }, '開く')),
          h('div.list-item', h('div.grow', h('b', 'バックアップ / 復元'), h('div.small.muted', 'すべての事業・データ・添付ファイルを1つのファイルに保存し、あとから元に戻せます。')), h('a.btn.sm', { href: '#/settings' }, '設定へ')))),
        h('div.card', h('h2', '今後の連携候補（未実装）'), h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', 'サービス'), h('th', '取得データ'), h('th', '連携先'), h('th', '状態'))), h('tbody', planned.map(p => h('tr', p.map(x => h('td.small', x)), h('td', UI.badge('未実装'))))))),
          h('p.small.muted', '連携するときは各サービスの利用規約と取得できる範囲を守り、どこから・いつ取得したかを記録します。取得できていない数字は0として扱いません。'))));
  });

  // ---------- Settings ----------
  M.route('settings', () => {
    const st = S.settings();
    const theme = h('select', [['light', 'ライト（標準）'], ['dark', 'ダーク'], ['auto', 'システムに合わせる']].map(([v, l]) => h('option', { value: v, selected: (st.theme || 'light') === v }, l)));
    theme.addEventListener('change', () => { S.setSetting('theme', theme.value); M.applyTheme(); });
    const exp = async (withFiles) => { await S.flush(); const json = await S.exportJSON(withFiles); U.download('marketing-os-backup_' + U.today() + '.json', json, 'application/json'); S.setSetting('lastBackup', U.now()); M.toast('バックアップを保存しました'); M.render(); };
    const imp = async () => { const f = await U.pickFile('.json,application/json'); if (!f) return; if (!await M.confirm('バックアップから復元すると、この端末のすべてのデータが置き換わります。' + (M.Cloud?.enabled() ? '\n※ 組織でデータを共有中です。復元したデータは、組織のメンバー全員に共有されます。' : '') + '\nよろしいですか？', '復元する', true)) return; try { await S.importJSON(await U.readText(f)); M.toast('復元しました'); M.go('#/home'); } catch (e) { M.toast('復元に失敗しました：' + e.message, 5000); } };
    const sizeBox = h('span.small.muted');
    if (navigator.storage?.estimate) navigator.storage.estimate().then(e => { sizeBox.textContent = '使用量 約' + (e.usage / 1024 / 1024).toFixed(1) + 'MB / 上限 約' + (e.quota / 1024 / 1024 / 1024).toFixed(1) + 'GB'; });
    return h('div', UI.pageHead('設定'),
      M.Auth?.current() ? h('div.card', { style: { marginBottom: '14px' } }, h('h2', 'ログイン中のGoogleアカウント'), M.Auth.accountBody()) : null,
      h('div.card', h('h2', '表示'), h('div.form-grid',
        h('div.field', h('label.fl', 'テーマ'), theme),
        // team mode: your name in the organization (member document; shown to everyone instead of the e-mail). Alone: this device only
        M.Cloud?.enabled() && M.Auth?.current() && M.Cloud.setName
          ? h('div.field', h('label.fl', '表示名（組織のメンバーに表示）'), (() => {
            const cur = String(M.Team?.myMember()?.name || '').trim();
            const i = h('input', { type: 'text', value: cur, maxlength: M.Cloud.NAME_MAX || 40, placeholder: '例：山田 太郎（' + (M.Cloud.NAME_MAX || 40) + '文字まで）' });
            i.addEventListener('change', () => { M.Cloud.setName(M.Team.me(), i.value).then(() => { M.toast(i.value.trim() ? '名前を登録しました' : '名前を消しました'); M.render(); }).catch(e => { M.toast(e.message, 5000); i.value = cur; }); });
            return h('div', i, M.Team?.needsName() ? h('p.small', { style: { margin: '4px 0 0', color: 'var(--primary)' } }, 'あなたの名前を登録してください。担当者やチームの画面で、メールアドレスの代わりに表示されます。') : null);
          })())
          : h('div.field', h('label.fl', '表示名'), (() => { const i = h('input', { type: 'text', value: st.userName || '', placeholder: 'このPC内のみで使用' }); i.addEventListener('change', () => { S.setSetting('userName', i.value.trim()); M.render(); }); return i; })()),
        h('div.field', h('label.fl', 'キーボード操作'), h('p.small', 'Ctrl+K：全体検索　Esc：ダイアログを閉じる　Tab：項目移動')))),
      (() => {
        const standalone = window.matchMedia?.('(display-mode: standalone)').matches;
        const online = /^https:/.test(location.protocol);
        return h('div.card', { style: { marginTop: '14px' } }, h('h2', 'スマホ・アプリとして使う'),
          standalone ? h('p', UI.badge('アプリとして起動中', 'ok'), ' ホーム画面のアイコンから開いています。一度開けばオフラインでも使えます。')
            : M.installPrompt ? h('div.row', h('button.btn.primary', { on: { click: async () => { M.installPrompt.prompt(); const r = await M.installPrompt.userChoice; M.installPrompt = null; M.toast(r.outcome === 'accepted' ? 'インストールしました' : 'インストールを中止しました'); M.render(); } } }, '📲 アプリとしてインストール'), h('span.small.muted', 'ホーム画面にアイコンが追加されます'))
              : h('p.small', online ? 'Androidの Chrome で、右上の「︙」→「アプリをインストール」（または「ホーム画面に追加」）を選ぶと、アプリとして使えます。' : 'スマホで使うには、インターネット上の公開アドレスから開く必要があります。公開アドレスは管理者に確認してください。'),
          h('p.small', 'データの保護：', M.storagePersisted ? UI.badge('自動削除されない設定になっています', 'ok') : UI.badge('ブラウザの空き容量が少ないと削除される可能性があります', 'warn')),
          h('p.small.muted', M.Sync?.enabled() ? 'データはこの端末のブラウザに保存され、下の「PCとスマホの同期」でGoogleドライブを通じてもう一方の端末とそろえられます。' : 'データはこの端末のブラウザの中に保存されます。PCとスマホでデータをそろえるには、下の「PCとスマホの同期」を使います。'));
      })(),
      M.Cloud ? M.Cloud.settingsCard() : null,
      M.Cloud?.enabled() ? null : (M.Sync ? M.Sync.settingsCard() : null), // the team database replaces the personal Drive sync
      M.GApps ? M.GApps.settingsCard() : null,
      h('div.card', { style: { marginTop: '14px' } }, h('h2', 'バックアップと復元'),
        h('p.small', 'データはこの端末のブラウザの中に保存され、ページの更新やPCの再起動のあとも残ります。ブラウザのデータ削除や故障に備えて、定期的にバックアップを保存してください。'),
        h('p.small', '保存先：' + location.origin.replace('null', 'この端末のファイル') + '（開いたアドレス・端末・ブラウザごとに保存場所が分かれます。例：PCで開いたアドレスとスマホで開いたアドレスが違うと、別々のデータになります）'),
        h('p.small', '最終バックアップ：', st.lastBackup ? U.dt(st.lastBackup) : h('b', { style: { color: 'var(--warn)' } }, 'まだありません'), '　', sizeBox),
        h('div.row', h('button.btn.primary', { on: { click: () => exp(true) } }, 'バックアップを保存（添付ファイル含む）'), h('button.btn', { on: { click: () => exp(false) } }, 'バックアップを保存（データのみ）'), h('button.btn', { on: { click: imp } }, 'バックアップから復元'))),
      h('div.card', { style: { marginTop: '14px' } }, h('h2', 'データのリセット'), h('p.small', 'すべての事業・データ・添付ファイルを削除します（設定は残ります）。'),
        h('button.btn.danger', { on: { click: async () => { if (await M.confirm('すべての事業とデータ（' + S.state().records.length + '件・添付ファイル含む）を完全に削除します。\nこの操作は取り消せません。先にバックアップを保存しましたか？' + (M.Cloud?.enabled() ? '\n※ 消えるのはこの端末のデータだけです。組織で共有しているデータは消えません。' : '') + (M.Sync?.enabled() ? '\n※ Googleドライブとの同期は解除されます（ドライブ側のデータは残ります）。' : ''), 'すべて削除', true)) { await S.resetAll(); M.toast('すべてのデータを削除しました'); M.go('#/home'); } } } }, 'すべてのデータを削除')),
      h('div.card', { style: { marginTop: '14px' } }, h('h2', 'Marketing OS について'), h('p.small', 'マーケティングを、感覚ではなく仕組みで回す。')));
  });
})(window.MOS);
