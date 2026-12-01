/* Marketing OS — improvement & knowledge pages */
'use strict';
(function (M) {
  const { h, U, Store: S, UI } = M;

  // ---------- Issues ----------
  M.route('issues', () => {
    const rows = S.list('issue');
    const open = rows.filter(r => !['解決'].includes(r.data.status));
    const L = ['高', '中', '低'];
    const matrix = h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '重要度＼緊急度'), L.map(u => h('th', '緊急度 ' + u)))),
      h('tbody', L.map(i => h('tr', h('th', '重要度 ' + i), L.map(u => h('td', { style: { minWidth: '160px', background: i === '高' && u === '高' ? 'var(--bad-weak)' : null } }, open.filter(r => r.data.importance === i && r.data.urgency === u).map(r => h('div.small', UI.recordLink(r.id))))))))));
    return M.page('issues', '課題管理', '課題を「現状と理想のGAP」として定義し、根拠データと原因候補を整理します。', h('div',
      rows.length ? h('div.card', { style: { marginBottom: '14px' } }, h('h3', 'ステータス別の件数'), M.Charts.hbar(M.OPT.issueStatus.map(s => ({ label: s, value: rows.filter(r => (r.data.status || '未対応') === s).length, color: s === '解決' ? '#258579' : s === '未対応' ? '#DC2626' : null })), { fmt: v => v + '件' })) : null,
      open.length ? h('div.card', { style: { marginBottom: '14px' } }, h('h3', '優先度マトリクス（未解決 ' + open.length + '件）'), matrix, open.some(r => !r.data.importance || !r.data.urgency) ? h('p.small.muted', '重要度・緊急度が未設定の課題はマトリクスに表示されません。') : null) : null,
      M.EntityList('issue', { columns: ['title', 'importance', 'urgency', 'status', 'kpis', 'foundAt'], extraActions: () => [{ label: '原因の仮説を立てる', run: (r) => UI.recordDrawer('hypothesis', null, { issue: [r.id], facts: [r.data.current, r.data.evidence].filter(Boolean).join('\n'), cause: r.data.causes || '', status: '未検証' }) }, { label: '施策を作成', run: (r) => UI.recordDrawer('initiative', null, { title: '【対策】' + S.titleOf(r), relIssues: [r.id], purpose: r.data.gap || '', status: 'アイデア' }) }] })));
  });

  // ---------- Hypotheses ----------
  M.route('hypotheses', () => {
    const rows = S.list('hypothesis');
    const unverified = rows.filter(r => ['未検証', '検証準備中', undefined, null, ''].includes(r.data.status));
    const noMethod = unverified.filter(r => !r.data.method);
    return M.page('hypotheses', '仮説管理', '課題の原因を検証可能な仮説として記録します。', h('div',
      h('div.grid.g4', { style: { marginBottom: '14px' } }, UI.stat('仮説数', rows.length + '件'), UI.stat('未検証', unverified.length + '件'), UI.stat('支持された', rows.filter(r => r.data.status === '支持された').length + '件'), UI.stat('棄却された', rows.filter(r => r.data.status === '棄却された').length + '件', '棄却も重要な学びです')),
      rows.length ? h('div.card', { style: { marginBottom: '14px' } }, h('h3', '検証状況'), M.Charts.pie(M.OPT.hypoStatus.map(s => ({ label: s, value: rows.filter(r => (r.data.status || '未検証') === s).length })))) : null,
      noMethod.length ? h('div.sugg', '検証方法が決まっていない仮説が ' + noMethod.length + ' 件あります。', h('div.why', '「何をどう測れば正しいと分かるか」を書くと検証に進めます。')) : null,
      M.EntityList('hypothesis', { columns: ['title', 'issue', 'confidence', 'status', 'updatedAt'], extraActions: () => [{ label: '検証を設計', run: (r) => UI.recordDrawer('experiment', null, { title: S.titleOf(r) + ' の検証', hypothesis: [r.id], purpose: r.data.cause || '', conditions: r.data.method || '' }) }] })));
  });

  // ---------- Experiments ----------
  M.route('experiments', () => {
    const rows = S.list('experiment');
    const noCriteria = rows.filter(r => !r.data.criteria);
    return M.page('experiments', '仮説検証', '検証条件・成功基準を事前に決め、結果から判断します。ABテストの統計的な判定にも対応しています。', h('div',
      noCriteria.length ? h('div.sugg', '成功の判断基準が未設定の検証が ' + noCriteria.length + ' 件あります。', h('div.why', '結果を見てから基準を決めると、都合の良い解釈になりがちです。実施前に決めましょう。')) : null,
      M.EntityList('experiment', { columns: ['title', 'hypothesis', 'start', 'end', 'ab', 'decision'],
        extraActions: () => [
          { label: '改善履歴に記録', run: (r) => UI.recordDrawer('improvement', null, { title: S.titleOf(r), date: U.today(), reason: r.data.purpose, before: r.data.before != null ? String(r.data.before) : '', after: r.data.after != null ? String(r.data.after) : '', result: r.data.result, decision: r.data.decision, experiment: [r.id] }) },
          { label: 'ナレッジとして保存', run: (r) => { const ok = ['継続'].includes(r.data.decision); UI.recordDrawer('knowledge', null, { title: S.titleOf(r), category: ok ? '成功事例' : '失敗事例', body: ['目的：' + (r.data.purpose || ''), '条件：' + (r.data.conditions || ''), '結果：' + (r.data.result || ''), '学び：' + (r.data.learning || '')].join('\n'), conditions: r.data.conditions, relInitiatives: [r.id, ...(r.data.initiative || [])] }); } },
          { label: '仮説の検証状況を更新', run: async (r) => { const hid = (r.data.hypothesis || [])[0]; if (!hid) return M.toast('仮説が紐付いていません'); const map = { '継続': '支持された', '中止': '棄却された', '改善して再検証': '検証中', 'データ不足で保留': '保留' }; const st = map[r.data.decision]; if (!st) return M.toast('先に「検証後の判断」を選択してください'); S.update(hid, { status: st }); M.toast('仮説を「' + st + '」に更新しました'); } },
        ] })));
  });

  M.route('improvements', () => M.page('improvements', '改善履歴', '何を・なぜ変えて・何が起きたかを時系列で記録します。', h('div', M.EntityList('improvement', { columns: ['title', 'date', 'decision', 'experiment'] }),
    (() => { const rs = [...S.list('improvement')].filter(r => r.data.date).sort((a, b) => b.data.date.localeCompare(a.data.date)); return rs.length ? h('div.card', { style: { marginTop: '14px' } }, h('h3', 'タイムライン'), h('div.list', rs.map(r => h('div.list-item', h('span.small.muted', { style: { width: '90px' } }, r.data.date), h('div.grow', UI.recordLink(r.id), r.data.result ? h('div.small.muted', U.truncate(r.data.result, 100)) : null), UI.statusBadge(r.data.decision))))) : null; })())));

  // ---------- Knowledge ----------
  M.route('knowledge', () => {
    const rows = S.list('knowledge');
    const cats = M.ENTITIES.knowledge.fields.find(f => f.key === 'category').options;
    return M.page('knowledge', 'ナレッジベース', '成功・失敗事例、インサイト、ノウハウを適用条件・注意点とともに蓄積します。', h('div',
      h('div.row', { style: { marginBottom: '12px' } }, cats.map(c => h('span.badge', c + ' ' + rows.filter(r => r.data.category === c).length))),
      M.EntityList('knowledge', { views: ['cards', 'table'], cardLines: ['category', 'body', 'conditions', 'tags'] })));
  });

  // ---------- Learning guide ----------
  function quiz(item) {
    const results = S.settings().learnQuiz || {};
    const wrap = h('div.quiz');
    (item.quiz || []).forEach((qq, qi) => {
      const key = item.id + ':' + qi;
      const fb = h('div.small', { style: { margin: '-2px 0 12px' } });
      const labels = qq.choices.map((c, ci) => {
        const rb = h('input', { type: 'radio', name: key });
        const lab = h('label', rb, c);
        rb.addEventListener('change', () => {
          const ok = ci === qq.answer;
          labels.forEach((l, li) => { l.classList.remove('right', 'wrong'); if (li === qq.answer) l.classList.add('right'); });
          if (!ok) lab.classList.add('wrong');
          fb.textContent = (ok ? '✓ 正解：' : '✗ 不正解：') + qq.why;
          results[key] = ok; S.setSetting('learnQuiz', results);
        });
        return lab;
      });
      wrap.append(h('p', h('b', 'Q' + (qi + 1) + '. ' + qq.question)), ...labels, fb);
    });
    return wrap;
  }
  M.route('learn', () => {
    const p = M.parseHash().params;
    const item = M.LEARN.find(l => l.id === p.id);
    if (item) {
      const i = M.LEARN.indexOf(item);
      const done = S.settings().learnDone || {};
      return h('div', UI.pageHead((i + 1) + '. ' + item.title, '学習ガイド', [h('a.btn', { href: '#/learn' }, '← 一覧'),
        h('button.btn' + (done[item.id] ? '' : '.primary'), { on: { click: () => { done[item.id] = !done[item.id]; S.setSetting('learnDone', done); M.render(); } } }, done[item.id] ? '✓ 学習済み（取り消す）' : '学習済みにする')]),
        h('div.card.learn',
          h('h3', '理論'), h('p', item.theory),
          h('h3', '用語の意味'), h('ul', item.terms.map(t => { const g = M.GLOSSARY.find(x => x[0] === t || t.includes(x[0])); return h('li', h('b', t), g ? '：' + g[1] : ''); })),
          h('h3', 'なぜ必要なのか'), h('p', item.why),
          h('h3', '使用するタイミング'), h('p', item.timing),
          h('h3', '実務での使い方'), h('p', item.practice), h('ol', item.steps.map(s => h('li', s))),
          h('h3', '具体例'), h('p', { style: { background: 'var(--surface-2)', padding: '10px', borderRadius: '8px' } }, item.example),
          h('h3', 'よくある間違い'), h('ul', item.pitfalls.map(s => h('li', s))),
          h('h3', '実践課題'), h('div.sugg.info', item.task),
          h('h3', '理解度チェック'), quiz(item),
          h('h3', '関連機能へのリンク'), h('div.row', item.links.map(l => h('a.btn', { href: '#/' + l }, M.ROUTE_LABEL[l] + ' →')))),
        h('div.row', { style: { marginTop: '12px', justifyContent: 'space-between' } }, i > 0 ? h('a.btn', { href: '#/learn?id=' + M.LEARN[i - 1].id }, '← ' + M.LEARN[i - 1].title) : h('span'), i < M.LEARN.length - 1 ? h('a.btn', { href: '#/learn?id=' + M.LEARN[i + 1].id }, M.LEARN[i + 1].title + ' →') : h('span')));
    }
    const done = S.settings().learnDone || {};
    const n = Object.values(done).filter(Boolean).length;
    return h('div', UI.pageHead('学習ガイド', 'マーケティングの基本から実践までを12のテーマで体系的に学びます。'), UI.guide('learn'),
      h('div.grid.g2', { style: { marginBottom: '14px' } }, UI.stat('学習進捗', n + ' / ' + M.LEARN.length, null, { progress: n / M.LEARN.length * 100 }),
        (() => { const r = Object.values(S.settings().learnQuiz || {}); const total = M.LEARN.reduce((a, l) => a + (l.quiz || []).length, 0); const ok = r.filter(Boolean).length; return UI.stat('理解度チェック 正答', ok + ' / ' + total, r.length + '問に回答済み', { progress: total ? ok / total * 100 : 0 }); })()),
      h('div.grid.g3', M.LEARN.map((l, i) => h('a.card.tight', { href: '#/learn?id=' + l.id, style: { color: 'inherit', textDecoration: 'none' } },
        h('div.row', { style: { justifyContent: 'space-between' } }, h('b', (i + 1) + '. ' + l.title), done[l.id] ? UI.badge('学習済み', 'ok') : null), h('div.small.muted', U.truncate(l.theory, 70))))));
  });

  // ---------- Glossary ----------
  M.route('glossary', () => {
    const q = h('input', { type: 'search', placeholder: '用語を検索（例：CVR、リード、LP）', style: { maxWidth: '320px' } });
    const list = h('div');
    const user = S.list('term');
    const cats = ['すべて', ...M.GLOSSARY_CATS, ...(user.length ? ['独自用語'] : [])];
    let cat = M.page._gcat || 'すべて';
    const chips = h('div.row', { style: { gap: '4px' } });
    const all = [...M.GLOSSARY.map(([t, d, c]) => ({ t, d, c })), ...user.map(r => ({ t: r.data.title, d: r.data.body, c: '独自用語', id: r.id }))];
    const drawChips = () => { chips.innerHTML = ''; cats.forEach(c => chips.appendChild(h('button.btn.sm' + (c === cat ? '.primary' : ''), { 'aria-pressed': String(c === cat), on: { click: () => { cat = M.page._gcat = c; drawChips(); draw(); } } }, c + '（' + (c === 'すべて' ? all.length : all.filter(x => x.c === c).length) + '）'))); };
    const draw = () => {
      list.innerHTML = '';
      const kw = q.value.trim().toLowerCase();
      const rows = all.filter(x => (cat === 'すべて' || x.c === cat) && (!kw || (x.t + x.d).toLowerCase().includes(kw)));
      const groups = cat === 'すべて' && !kw ? [...M.GLOSSARY_CATS, '独自用語'] : [null];
      groups.forEach(g => {
        const rs = g ? rows.filter(x => x.c === g) : rows;
        if (!rs.length) return;
        if (g) list.appendChild(h('h2', { style: { margin: '18px 0 8px' } }, g));
        list.appendChild(h('div.table-wrap', h('table.tbl', h('tbody', rs.map(x => h('tr' + (x.id ? '.clickable' : ''), { on: x.id ? { click: () => UI.openRecord(x.id) } : {} }, h('th', { style: { width: '200px' } }, x.t), h('td', x.d, kw && cat === 'すべて' ? h('span.muted.small', '　［' + x.c + '］') : null)))))));
      });
      if (!rows.length) list.appendChild(h('div.card', UI.empty('見つかりませんでした。独自用語として追加できます。', '＋ 独自用語を追加', () => UI.recordDrawer('term', null, { title: q.value.trim() }))));
    };
    q.addEventListener('input', draw); drawChips(); draw();
    return h('div', UI.pageHead('用語集', 'よく使うマーケティング用語を7つのカテゴリーで確認できます。入力画面の「?」マークからも意味を確認できます。', [S.currentBiz() ? h('button.btn.primary', { on: { click: () => UI.recordDrawer('term', null) } }, '＋ 独自用語を追加') : null]), UI.guide('glossary'),
      h('div.card', { style: { marginBottom: '10px' } }, q, h('div', { style: { marginTop: '8px' } }, chips)), list);
  });

  // ---------- Ideas ----------
  M.route('ideas', () => M.page('ideas', 'アイデア管理', '思いつきを記録し、有望なものを施策に昇格させます。',
    M.EntityList('idea', { views: ['cards', 'table'], cardLines: ['detail', 'expected', 'status'], extraActions: () => [{ label: '施策に昇格', run: (r) => { UI.recordDrawer('initiative', null, { title: S.titleOf(r), purpose: r.data.expected || '', rationale: r.data.detail || '', status: 'アイデア' }, { onSave: () => S.update(r.id, { status: '施策化済み' }) }); } }] })));
})(window.MOS);
