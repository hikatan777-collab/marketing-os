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
          h('div.list-item', h('div.grow', h('b', 'Googleドライブ（PCとスマホの同期）'), h('div.small.muted', 'データと添付ファイルをGoogleドライブ経由で端末間で自動同期します。')), h('a.btn.sm', { href: '#/settings' }, '設定へ')),
          h('div.list-item', h('div.grow', h('b', 'Googleカレンダー / Google ToDo'), h('div.small.muted', '施策・公開日・検証・目標期限をカレンダーへ、タスクをToDoへ。日付の変更や完了は両方向に反映します。')), h('a.btn.sm', { href: '#/calendar' }, '開く')),
          h('div.list-item', h('div.grow', h('b', 'Gmail'), h('div.small.muted', '受信メールをタスク・顧客の声に。下書き作成、毎日の予定メール（自分宛て）。')), h('a.btn.sm', { href: '#/mail' }, '開く')),
          h('div.list-item', h('div.grow', h('b', 'JSONバックアップ / 復元'), h('div.small.muted', 'すべての事業・データ・添付ファイルを1ファイルで書き出し／復元できます。')), h('a.btn.sm', { href: '#/settings' }, '設定へ')))),
        h('div.card', h('h2', '今後の連携候補（未実装）'), h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', 'サービス'), h('th', '取得データ'), h('th', '連携先'), h('th', '状態'))), h('tbody', planned.map(p => h('tr', p.map(x => h('td.small', x)), h('td', UI.badge('未実装'))))))),
          h('p.small.muted', '連携時は各サービスのAPI仕様・利用規約・取得制限に従い、取得元と取得日時を記録します。未取得の指標は0として扱いません。'))),
      h('div.card', { style: { marginTop: '14px' } }, h('h2', 'データ構造（開発者向け）'), h('p.small', '詳細は docs/ARCHITECTURE.md（データモデル）を参照してください。JSONバックアップの形式をそのまま外部連携の入出力に利用できます。')));
  });

  // ---------- Settings ----------
  M.route('settings', () => {
    const st = S.settings();
    const theme = h('select', [['light', 'ライト（標準）'], ['dark', 'ダーク'], ['auto', 'システムに合わせる']].map(([v, l]) => h('option', { value: v, selected: (st.theme || 'light') === v }, l)));
    theme.addEventListener('change', () => { S.setSetting('theme', theme.value); M.applyTheme(); });
    const exp = async (withFiles) => { await S.flush(); const json = await S.exportJSON(withFiles); U.download('marketing-os-backup_' + U.today() + '.json', json, 'application/json'); S.setSetting('lastBackup', U.now()); M.toast('バックアップを保存しました'); M.render(); };
    const imp = async () => { const f = await U.pickFile('.json,application/json'); if (!f) return; if (!await M.confirm('バックアップから復元すると、現在のすべてのデータが置き換わります。よろしいですか？', '復元する', true)) return; try { await S.importJSON(await U.readText(f)); M.toast('復元しました'); M.go('#/home'); } catch (e) { M.toast('復元に失敗しました：' + e.message, 5000); } };
    const sizeBox = h('span.small.muted');
    if (navigator.storage?.estimate) navigator.storage.estimate().then(e => { sizeBox.textContent = '使用量 約' + (e.usage / 1024 / 1024).toFixed(1) + 'MB / 上限 約' + (e.quota / 1024 / 1024 / 1024).toFixed(1) + 'GB'; });
    return h('div', UI.pageHead('設定'),
      M.Auth?.current() ? h('div.card', { style: { marginBottom: '14px' } }, h('h2', 'ログイン中のGoogleアカウント'), M.Auth.accountBody()) : null,
      h('div.card', h('h2', '表示'), h('div.form-grid',
        h('div.field', h('label.fl', 'テーマ'), theme),
        h('div.field', h('label.fl', '表示名'), (() => { const i = h('input', { type: 'text', value: st.userName || '', placeholder: 'このPC内のみで使用' }); i.addEventListener('change', () => { S.setSetting('userName', i.value.trim()); M.render(); }); return i; })()),
        h('div.field', h('label.fl', 'キーボード操作'), h('p.small', 'Ctrl+K：全体検索　Esc：ダイアログを閉じる　Tab：項目移動')))),
      (() => {
        const standalone = window.matchMedia?.('(display-mode: standalone)').matches;
        const online = /^https:/.test(location.protocol);
        return h('div.card', { style: { marginTop: '14px' } }, h('h2', 'スマホ・アプリとして使う'),
          standalone ? h('p', UI.badge('アプリとして起動中', 'ok'), ' ホーム画面のアイコンから開いています。一度開けばオフラインでも使えます。')
            : M.installPrompt ? h('div.row', h('button.btn.primary', { on: { click: async () => { M.installPrompt.prompt(); const r = await M.installPrompt.userChoice; M.installPrompt = null; M.toast(r.outcome === 'accepted' ? 'インストールしました' : 'インストールを中止しました'); M.render(); } } }, '📲 アプリとしてインストール'), h('span.small.muted', 'ホーム画面にアイコンが追加されます'))
              : h('p.small', online ? 'Androidの Chrome で、右上の「︙」→「アプリをインストール」（または「ホーム画面に追加」）を選ぶと、アプリとして使えます。' : 'スマホで使うには、アプリをWebに公開する必要があります。手順は docs/OPERATIONS.md（アプリのフォルダ内）を参照してください。'),
          h('p.small', 'データの保護：', M.storagePersisted ? UI.badge('自動削除されない設定になっています', 'ok') : UI.badge('ブラウザの空き容量が少ないと削除される可能性があります', 'warn')),
          h('p.small.muted', M.Sync?.enabled() ? 'データはこの端末のブラウザに保存され、下の「PCとスマホの同期」でGoogleドライブを通じてもう一方の端末とそろえられます。' : 'データはこの端末のブラウザの中に保存されます。PCとスマホでデータをそろえるには、下の「PCとスマホの同期」を使います。'));
      })(),
      M.Cloud ? M.Cloud.settingsCard() : null,
      M.Cloud?.enabled() ? null : (M.Sync ? M.Sync.settingsCard() : null), // the team database replaces the personal Drive sync
      M.GApps ? M.GApps.settingsCard() : null,
      h('div.card', { style: { marginTop: '14px' } }, h('h2', 'バックアップと復元'),
        h('p.small', 'データはこのブラウザ（' + (S.persistMode === 'indexeddb' ? 'IndexedDB' : 'localStorage') + '）に保存され、ページ更新やPC再起動後も保持されます。ブラウザのデータ削除・故障に備え、定期的にバックアップを保存してください。'),
        h('p.small', '保存先：' + location.origin.replace('null', 'ファイル直接') + '（開いたアドレス・端末・ブラウザごとに別の保存場所です。例：PCの start.bat と、スマホの公開アドレスは別のデータ）'),
        h('p.small', '最終バックアップ：', st.lastBackup ? U.dt(st.lastBackup) : h('b', { style: { color: 'var(--warn)' } }, 'まだありません'), '　', sizeBox),
        h('div.row', h('button.btn.primary', { on: { click: () => exp(true) } }, 'バックアップを保存（添付ファイル含む）'), h('button.btn', { on: { click: () => exp(false) } }, 'バックアップを保存（データのみ）'), h('button.btn', { on: { click: imp } }, 'バックアップから復元'))),
      h('div.card', { style: { marginTop: '14px' } }, h('h2', 'データのリセット'), h('p.small', 'すべての事業・データ・添付ファイルを削除します（設定は残ります）。'),
        h('button.btn.danger', { on: { click: async () => { if (await M.confirm('すべての事業とデータ（' + S.state().records.length + '件・添付ファイル含む）を完全に削除します。\nこの操作は取り消せません。先にバックアップを保存しましたか？' + (M.Cloud?.enabled() ? '\n※ 消えるのはこの端末のデータだけです。組織で共有しているデータは消えません。' : '') + (M.Sync?.enabled() ? '\n※ Googleドライブとの同期は解除されます（ドライブ側のデータは残ります）。' : ''), 'すべて削除', true)) { await S.resetAll(); M.toast('すべてのデータを削除しました'); M.go('#/home'); } } } }, 'すべてのデータを削除')),
      h('div.card', { style: { marginTop: '14px' } }, h('h2', 'Marketing OS について'), h('p.small', 'マーケティングを、感覚ではなく仕組みで回す。'), h('p.small.muted', 'データ形式 v1 ／ 設計資料：docs/SPEC.md ほか ／ テスト：tests.html')));
  });
})(window.MOS);
