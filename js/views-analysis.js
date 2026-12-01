/* Marketing OS — analysis frameworks */
'use strict';
(function (M) {
  const { h, U, Store: S, UI } = M;

  // Shared framework page builder
  M.framework = (key, title, sub, def, body, originLabel) => {
    const doc = S.doc(key, def);
    const save = U.debounce(() => S.saveDoc(key, doc, { quiet: true }), 400);
    const el = h('div', UI.pageHead(title, sub, [
      doc._updatedAt ? h('span.small.muted', '最終更新 ' + U.dt(doc._updatedAt)) : null,
      h('button.btn', { on: { click: () => window.print() } }, '印刷')]), UI.guide(key), M.THEORY[key] ? h('details.card.tight', { style: { marginBottom: '14px' } }, h('summary', h('b', '📖 理論の解説と具体例')), h('div.learn', { style: { marginTop: '8px' } }, M.THEORY[key])) : null);
    el.appendChild(body(doc, save));
    el.appendChild(UI.analysisFooter(doc, save, key, originLabel));
    return el;
  };
  const items = (sec) => (sec.items = sec.items || []);

  M.THEORY = {
    pest: h('div', h('p', 'PEST分析は、自社ではコントロールできないマクロ環境の変化を4つの視点で整理する手法です。重要なのは「変化」と「その事業への影響」をセットで書くことです。'), h('p.small', '例（オンライン学習事業）：S「リスキリング需要の高まり」→ 社会人向け講座の機会 / T「生成AIの普及」→ 教材制作コスト低下（機会）・無料AI学習による代替（脅威）')),
    fiveforces: h('div', h('p', '5フォース分析は、業界の収益性を決める5つの競争要因を評価します。力が強いほど業界の利益は圧迫されます。'), h('p.small', '例：飲食店 — 新規参入の脅威：強（参入障壁が低い）、代替品：強（中食・デリバリー）、買い手の交渉力：中（選択肢が多い）')),
    threec: h('div', h('p', '3C分析は、顧客（市場）・競合・自社の3つの視点から、成功の鍵（KSF）を見つける手法です。「顧客が求め、競合が満たせず、自社が提供できる」領域が狙い目です。'), h('p.small', '例：顧客「平日の夕食を時短したい」／競合「品数は多いが調理30分」／自社「下処理済み食材の調達力」→ KSF「15分以内で完成」')),
    swot: h('div', h('p', 'SWOTは内部要因（強み・弱み）と外部要因（機会・脅威）を整理します。内部＝自社でコントロールできるもの、外部＝できないもの、で分けます。各項目に根拠となるリサーチを引用し、事実か解釈か仮説かを区別しましょう。')),
    crossswot: h('div', h('p', 'クロスSWOTはSWOTの要素を掛け合わせて戦略を導きます。'), h('ul', h('li', 'S×O（積極化）：強みで機会を取りにいく'), h('li', 'W×O（改善）：弱みを克服して機会を活かす'), h('li', 'S×T（差別化）：強みで脅威をかわす'), h('li', 'W×T（防衛・撤退）：最悪の事態を避ける'))),
    vrio: h('div', h('p', 'VRIOは経営資源が競争優位の源泉になるかを4つの問いで判定します。V（経済的価値があるか）→ R（希少か）→ I（模倣が難しいか）→ O（活かす組織体制があるか）。'), h('p.small', 'すべてYesなら「持続的な競争優位」。途中でNoになった段階で判定が決まります。')),
    needs: h('div', h('p', '顧客ニーズは、顕在ニーズ（顧客が自覚し言語化できる）と潜在ニーズ（自覚していない）に分かれます。価値は機能的（便利・速い）、感情的（安心・楽しい）、社会的（認められる）の3種類で整理します。'), h('p.small', '潜在ニーズは推測なので「仮説」として扱い、検証方法を考えます。')),
    insight: h('div', h('p', 'インサイトは「顧客の行動や発言の裏にある本音」です。事実（発言・行動）の矛盾に注目すると見つかります。'), h('p.small', '型：「（顧客）は〇〇したいと言いつつ、実は△△を恐れている／求めている」 例：「健康のため自炊したいと言う人が、実は『ちゃんとしている自分』でいたい」')),
  };

  // ---------- Overview ----------
  const FW = [
    ['pest', 'PEST分析', '外部環境（マクロ）', 'build'], ['fiveforces', '5フォース分析', '業界構造', 'build'], ['threec', '3C分析', '顧客・競合・自社', 'both'],
    ['swot', 'SWOT分析', '内部×外部の整理', 'both'], ['crossswot', 'クロスSWOT分析', '戦略候補の導出', 'both'], ['vrio', 'VRIO分析', '経営資源の優位性', 'operate'],
    ['needs', '顧客ニーズ分析', '提供すべき価値', 'both'], ['insight', 'インサイト分析', '顧客の本音', 'both'],
  ];
  const countItems = (d) => { let n = 0; JSON.stringify(d || {}, (k, v) => { if (v && typeof v === 'object' && 'text' in v && v.text) n++; if (v && typeof v === 'object' && 'name' in v && 'v' in v && v.name) n++; return v; }); return n; };
  M.countFrameworkItems = countItems;
  M.route('analysis', () => {
    const biz = S.currentBiz(); const mode = biz?.data.mode || 'build';
    const cands = S.list('strategyCandidate');
    return h('div', UI.pageHead('分析概要', 'フレームワークは状況に応じて選択します。すべてを埋める必要はありません。'), UI.guide('analysis'),
      h('div.grid.g4', FW.map(([k, l, d, m]) => {
        const has = S.hasDoc(k); const doc = has ? S.doc(k) : null; const n = countItems(doc);
        const rec = m === 'both' || m === mode;
        return h('a.card.tight', { href: '#/' + k, style: { color: 'inherit', textDecoration: 'none' } },
          h('div.row', { style: { justifyContent: 'space-between' } }, h('b', l), rec ? UI.badge('おすすめ', 'info') : null),
          h('div.small.muted', d), h('div', { style: { marginTop: '6px' } }, n ? UI.badge(n + '項目', 'ok') : UI.badge('未着手')),
          doc?._updatedAt ? h('div.small.muted', '更新 ' + U.date(doc._updatedAt)) : null);
      })),
      h('div.card', { style: { marginTop: '14px' } }, h('h2', '各分析の記入量'), M.Charts.hbar(FW.map(([k, l]) => ({ label: l, value: S.hasDoc(k) ? countItems(S.doc(k)) : 0 })), { fmt: v => v + '項目' }), h('p.small.muted', 'すべてを埋める必要はありません。おすすめ（上の青いラベル）から始めましょう。')),
      h('div.card', { style: { marginTop: '14px' } }, h('div.card-head', h('h2', '戦略候補（' + cands.length + '件）'), h('a.btn', { href: '#/strategy' }, '戦略概要で管理')),
        cands.length ? h('div.list', cands.slice(-8).reverse().map(c => h('div.list-item', h('div.grow', UI.recordLink(c.id), h('div.small.muted', c.data.origin || '')), UI.statusBadge(c.data.status)))) : h('p.muted', '各分析ページ下部の「この分析から戦略候補を作成」で登録できます。')),
      h('div.card', { style: { marginTop: '14px' } }, h('h2', '進め方の例'),
        h('p', h('b', '新規事業（戦略構築モード）：'), 'PEST → 5フォース → 3C → SWOT → クロスSWOT → 顧客ニーズ → インサイト'),
        h('p', h('b', '既存事業（運用改善モード）：'), '3C → VRIO → SWOT → クロスSWOT（データ分析で見つけた課題を起点に）')));
  });

  // ---------- PEST ----------
  M.route('pest', () => M.framework('pest', 'PEST分析', '政治・経済・社会・技術の変化が事業に与える影響を分析します。',
    { P: {}, E: {}, S: {}, T: {} },
    (doc, save) => h('div.grid.g2', [['P', 'Politics：政治・法律', '法改正、規制、税制、補助金'], ['E', 'Economy：経済', '景気、物価、金利、為替、所得'], ['S', 'Society：社会', '人口動態、価値観、ライフスタイル、流行'], ['T', 'Technology：技術', '新技術、普及率、DX、代替技術']].map(([k, l, hint]) =>
      h('div.card', h('h2', l), h('p.small.muted', hint), UI.itemList(items(doc[k]), save, { score: '影響', placeholder: '変化（事実）と事業への影響を書く' }),
        UI.boundText(doc[k], 'impact', 'この領域の事業への影響（まとめ）', save, { kind: 'interp', rows: 2 })))),
    'PEST分析'));

  // ---------- 5 Forces ----------
  M.route('fiveforces', () => M.framework('fiveforces', '5フォース分析', '業界の競争要因を評価し、収益構造と脅威を把握します。',
    { rivalry: {}, entrants: {}, substitutes: {}, buyers: {}, suppliers: {} },
    (doc, save) => {
      const F = [['rivalry', '業界内の競争', '競合数、成長率、差別化の程度、撤退障壁'], ['entrants', '新規参入の脅威', '参入障壁、必要資本、規模の経済、ブランド'], ['substitutes', '代替品の脅威', '別の手段で同じニーズを満たすもの'], ['buyers', '買い手の交渉力', '顧客の選択肢、乗り換えコスト、価格感度'], ['suppliers', '売り手の交渉力', '仕入先の数、代替調達のしやすさ']];
      const scores = F.map(([k]) => U.num(doc[k].score));
      const chart = h('div');
      const drawChart = () => { chart.innerHTML = ''; chart.appendChild(M.Charts.radar(F.map(f => f[1].replace('の脅威', '').replace('の交渉力', '')), [{ name: '力の強さ（外側ほど強い＝利益を圧迫）', values: F.map(([k]) => U.num(doc[k].score)) }], { empty: '各要因の強さ（1〜5）を選択するとグラフが表示されます' })); };
      drawChart();
      return h('div', h('div.card', { style: { marginBottom: '14px' } }, h('h2', '力の強さ（5が最も強い＝業界の収益を圧迫）'), chart,
        scores.every(s => s != null) ? h('p', '平均 ', h('b', (scores.reduce((a, b) => a + b, 0) / 5).toFixed(1)), ' ／ 3.5以上なら収益を上げにくい業界の可能性（判断補助）') : null),
        h('div.grid.g2', F.map(([k, l, hint]) => {
          const s = h('select', { style: { width: 'auto' } }, h('option', { value: '' }, '未評価'), [1, 2, 3, 4, 5].map(n => h('option', { value: n, selected: U.num(doc[k].score) === n }, n + ['（非常に弱い）', '（弱い）', '（中程度）', '（強い）', '（非常に強い）'][n - 1])));
          s.addEventListener('change', () => { doc[k].score = s.value ? Number(s.value) : null; save(); drawChart(); });
          return h('div.card', h('div.card-head', h('h2', l), s), h('p.small.muted', hint), UI.boundText(doc[k], 'rationale', '評価根拠', save, { rows: 2 }), UI.itemList(items(doc[k]), save, { placeholder: '要因（事実）' }));
        })));
    }, '5フォース分析'));

  // ---------- 3C ----------
  M.route('threec', () => M.framework('threec', '3C分析', '顧客・競合・自社の関係から主要成功要因（KSF）と競争優位の候補を導きます。',
    { customer: {}, competitor: {}, company: {}, ksf: '', opportunity: '', advantage: '' },
    (doc, save) => h('div',
      h('div.grid.g3', [['customer', 'Customer：市場・顧客', '市場規模、ニーズ、購買行動', ['r-market', 'r-customer', 'r-review', 'r-search']], ['competitor', 'Competitor：競合', '競合の強み・弱み・戦略', ['r-competitor', 'r-ad', 'r-sns']], ['company', 'Company：自社', '自社の強み・弱み・資源', ['r-company']]].map(([k, l, hint, ct]) =>
        h('div.card', h('h2', l), h('p.small.muted', hint),
          h('button.btn.sm', { style: { marginBottom: '6px' }, on: { click: async () => { const ids = await UI.pickRecords(ct, [], 'リサーチから項目を取り込む'); if (ids) { ids.forEach(id => { const r = S.get(id); items(doc[k]).push({ id: U.uid('it_'), text: r.data.facts || r.data.strengths || r.data.needs || S.titleOf(r), kind: 'fact', cites: [id] }); }); save(); M.render(); } } } }, '⇩ リサーチから取り込む'),
          UI.itemList(items(doc[k]), save, { citeTypes: ct })))),
      h('div.card', { style: { marginTop: '14px' } }, h('h2', '導かれる結論'), h('div.grid.g3',
        UI.boundText(doc, 'ksf', '主要成功要因（KSF）', save, { kind: 'interp', help: 'この市場で勝つために必要な条件' }),
        UI.boundText(doc, 'opportunity', '市場機会', save, { kind: 'interp', help: '顧客ニーズ × 競合が満たせていない領域' }),
        UI.boundText(doc, 'advantage', '競争優位性の候補', save, { kind: 'hypo', help: 'KSFを自社が満たせる理由' })))), '3C分析'));

  // ---------- SWOT ----------
  M.route('swot', () => M.framework('swot', 'SWOT分析', '内部要因（強み・弱み）と外部要因（機会・脅威）を4象限で整理します。',
    { S: {}, W: {}, O: {}, T: {} },
    (doc, save) => {
      const Q = [['S', 's', 'Strengths：強み', '内部・プラス', ['r-company', 'r-review', 'r-customer']], ['W', 'w', 'Weaknesses：弱み', '内部・マイナス', ['r-company', 'r-review']], ['O', 'o', 'Opportunities：機会', '外部・プラス', ['r-market', 'r-customer', 'r-search', 'r-competitor']], ['T', 't', 'Threats：脅威', '外部・マイナス', ['r-market', 'r-competitor']]];
      const importPest = () => {
        const pest = S.hasDoc('pest') ? S.doc('pest') : null; if (!pest) return M.toast('PEST分析がまだありません');
        let n = 0; ['P', 'E', 'S', 'T'].forEach(k => (pest[k]?.items || []).forEach(it => { if (it.text && !items(doc.O).some(x => x.text === it.text) && !items(doc.T).some(x => x.text === it.text)) { items(doc.O).push(Object.assign(U.clone(it), { id: U.uid('it_') })); n++; } }));
        save(); M.toast(n + '件を「機会」に取り込みました。脅威にあたる項目は移動・削除してください。'); M.render();
      };
      return h('div', h('div.row', { style: { marginBottom: '10px' } }, h('button.btn.sm', { on: { click: importPest } }, '⇩ PEST分析の項目を取り込む'), h('a.btn.sm', { href: '#/crossswot' }, 'クロスSWOTへ →')),
        h('div.matrix', Q.map(([k, c, l, sub, ct]) => h('div.quad.' + c, h('h3', l, h('span.small.muted', sub)), UI.itemList(items(doc[k]), save, { citeTypes: ct, placeholder: '項目（根拠をリサーチから引用）' })))));
    }, 'SWOT分析'));

  // ---------- Cross SWOT ----------
  M.route('crossswot', () => M.framework('crossswot', 'クロスSWOT分析', 'SWOTの要素を組み合わせて戦略候補を作成します。',
    { SO: [], WO: [], ST: [], WT: [] },
    (doc, save) => {
      const sw = S.hasDoc('swot') ? S.doc('swot') : { S: {}, W: {}, O: {}, T: {} };
      const pool = (k) => (sw[k]?.items || []).filter(i => i.text);
      if (!['S', 'W', 'O', 'T'].some(k => pool(k).length)) return h('div.card', UI.empty('先にSWOT分析で項目を登録してください。', 'SWOT分析へ', () => M.go('#/swot')));
      const Q = [['SO', 'S', 'O', '強み × 機会（積極化戦略）', 's'], ['WO', 'W', 'O', '弱み × 機会（改善戦略）', 'o'], ['ST', 'S', 'T', '強み × 脅威（差別化戦略）', 't'], ['WT', 'W', 'T', '弱み × 脅威（防衛・撤退戦略）', 'w']];
      const pickIn = (arr, k, sel) => { const box = h('div.chips'); pool(k).forEach(it => { const cb = h('input', { type: 'checkbox', checked: sel.includes(it.id) }); cb.addEventListener('change', () => { if (cb.checked) sel.push(it.id); else sel.splice(sel.indexOf(it.id), 1); save(); }); box.appendChild(h('label.chip', { style: { paddingRight: '8px' } }, cb, U.truncate(it.text, 24))); }); return box; };
      return h('div.matrix', Q.map(([q, a, b, label, cls]) => {
        doc[q] = doc[q] || [];
        const list = h('div');
        const draw = () => {
          list.innerHTML = '';
          doc[q].forEach((st, i) => {
            st.a = st.a || []; st.b = st.b || [];
            const ta = h('textarea', { value: st.text || '', rows: 2, placeholder: '戦略案' }); ta.addEventListener('input', () => { st.text = ta.value; save(); });
            list.appendChild(h('div.card.tight', { style: { marginBottom: '8px' } },
              h('div.small.muted', a + 'の要素'), pickIn(doc[q], a, st.a), h('div.small.muted', { style: { marginTop: '4px' } }, b + 'の要素'), pickIn(doc[q], b, st.b),
              h('div', { style: { marginTop: '6px' } }, ta),
              h('div.row', { style: { marginTop: '4px' } },
                st.candidateId && S.get(st.candidateId) ? h('span.small', '戦略候補：', UI.recordLink(st.candidateId)) :
                  h('button.btn.sm', { on: { click: () => {
                    if (!st.text) return M.toast('戦略案を入力してください');
                    const src = [...st.a, ...st.b].map(id => ['S', 'W', 'O', 'T'].flatMap(k => pool(k)).find(x => x.id === id)).filter(Boolean);
                    const r = S.create('strategyCandidate', { title: st.text.split('\n')[0].slice(0, 60), origin: 'クロスSWOT', sourceDoc: 'crossswot', status: '検討中', detail: st.text, rationale: label + '\n' + src.map(x => '・' + x.text).join('\n'), evidence: [...new Set(src.flatMap(x => x.cites || []))] });
                    st.candidateId = r.id; save(); M.toast('戦略候補に登録しました'); draw();
                  } } }, '→ 戦略候補にする'),
                UI.delBtn(() => st.text || 'この組み合わせ', () => { const k = doc[q].indexOf(st); if (k >= 0) doc[q].splice(k, 1); save(); draw(); }, { skip: () => U.isBlank(st.text) && !st.a.length && !st.b.length }))));
          });
          list.appendChild(h('button.btn.sm', { on: { click: () => { doc[q].push({ id: U.uid('cs_'), a: [], b: [], text: '' }); save(); draw(); } } }, '＋ 組み合わせを追加'));
        };
        draw();
        return h('div.quad.' + cls, h('h3', label), list);
      }));
    }, 'クロスSWOT'));

  // ---------- VRIO ----------
  M.route('vrio', () => M.framework('vrio', 'VRIO分析', '経営資源ごとに競争優位性を判定します。',
    { resources: [] },
    (doc, save) => {
      const wrap = h('div');
      const draw = () => {
        wrap.innerHTML = '';
        const yn = (res, k) => { const s = h('select', { style: { width: '70px' } }, ['', 'yes', 'no'].map(v => h('option', { value: v, selected: (res[k] || '') === v }, v === 'yes' ? 'Yes' : v === 'no' ? 'No' : '—'))); s.addEventListener('change', () => { res[k] = s.value; save(); draw(); }); return s; };
        wrap.appendChild(h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '経営資源'), h('th', 'V 経済的価値'), h('th', 'R 希少性'), h('th', 'I 模倣困難性'), h('th', 'O 組織'), h('th', '判定'), h('th', '根拠'), h('th', ''))),
          h('tbody', doc.resources.map((res, i) => {
            const nm = h('input', { type: 'text', value: res.name || '', placeholder: '例：独自の仕入れルート' }); nm.addEventListener('input', () => { res.name = nm.value; save(); });
            const why = h('textarea', { value: res.why || '', rows: 2 }); why.addEventListener('input', () => { res.why = why.value; save(); });
            const v = M.Calc.vrio(res);
            return h('tr', h('td', { style: { minWidth: '180px' } }, nm, h('div.cite', (res.cites || []).map(id => h('span', UI.recordLink(id), ' ')))), h('td', yn(res, 'v')), h('td', yn(res, 'r')), h('td', yn(res, 'i')), h('td', yn(res, 'o')),
              h('td', UI.badge(v.label, v.cls)), h('td', { style: { minWidth: '200px' } }, why),
              h('td', h('div.col', h('button.btn.sm', { on: { click: async () => { const r = await UI.pickRecords(['r-company', 'r-competitor', 'r-review'], res.cites || []); if (r) { res.cites = r; save(); draw(); } } } }, '📎引用'), UI.delBtn(() => res.name, () => { const k = doc.resources.indexOf(res); if (k >= 0) doc.resources.splice(k, 1); save(); draw(); }, { skip: () => U.isBlank(res.name) && U.isBlank(res.why) && !(res.cites || []).length }))));
          })))),
          doc.resources.some(r => r.name) ? h('div', { style: { marginTop: '12px' } }, h('h3', '判定の内訳'), M.Charts.hbar(['持続的な競争優位', '未活用の競争優位', '一時的な競争優位', '競争均衡', '競争劣位'].map((l, i) => ({ label: l, value: doc.resources.filter(r => r.name && M.Calc.vrio(r).label === l).length, color: ['#258579', '#D97706', '#276FD6', '#94A3B8', '#DC2626'][i] })), { fmt: v => v + '件' })) : null,
          h('div.row', { style: { marginTop: '8px' } }, h('button.btn', { on: { click: () => { doc.resources.push({ name: '', v: '', r: '', i: '', o: '', cites: [] }); save(); draw(); } } }, '＋ 経営資源を追加'),
            h('button.btn', { on: { click: () => { const c = S.list('r-company'); let n = 0; c.forEach(r => { (r.data.strengths || '').split(/\n|。/).map(s => s.trim()).filter(Boolean).forEach(s => { doc.resources.push({ name: s.slice(0, 60), cites: [r.id] }); n++; }); }); save(); M.toast(n ? n + '件の強みを取り込みました' : '自社リサーチの「強み」が未入力です'); draw(); } } }, '⇩ 自社リサーチの強みを取り込む')));
      };
      draw(); return h('div.card', wrap);
    }, 'VRIO分析'));

  // ---------- Needs ----------
  M.route('needs', () => M.framework('needs', '顧客ニーズ分析', '顕在・潜在ニーズと、顧客が求める価値（機能・感情・社会）を整理します。',
    { explicit: {}, latent: {}, functional: {}, emotional: {}, social: {}, motive: {}, barrier: {} },
    (doc, save) => {
      const ct = ['r-customer', 'r-review', 'r-search', 'r-sns'];
      const blk = (k, l, hint, kind) => h('div.card', h('h2', l), h('p.small.muted', hint), UI.itemList(items(doc[k]), save, { citeTypes: ct, defaultKind: kind }));
      const tagStats = {}; S.list('r-customer').forEach(r => (r.data.needTags || []).forEach(t => tagStats[t] = (tagStats[t] || 0) + 1));
      return h('div',
        Object.keys(tagStats).length ? h('div.sugg.info', '顧客リサーチの回答分類：', Object.entries(tagStats).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t, n]) => h('span.tag', t + '×' + n)), h('div.why', '共通するタグはニーズの候補です。')) : null,
        h('div.grid.g2', blk('explicit', '顕在ニーズ', '顧客が自覚し、言葉にしているもの', 'fact'), blk('latent', '潜在ニーズの仮説', '顧客自身も気づいていないもの（仮説として検証）', 'hypo')),
        h('h2', { style: { margin: '16px 0 8px' } }, '顧客が求める価値'),
        h('div.grid.g3', blk('functional', '機能的価値', '便利・速い・安い・高品質', 'interp'), blk('emotional', '感情的価値', '安心・楽しい・誇らしい', 'interp'), blk('social', '社会的価値', '認められる・所属・自己表現', 'interp')),
        h('div.grid.g2', { style: { marginTop: '14px' } }, blk('motive', '購入動機', '買う理由', 'fact'), blk('barrier', '購入障壁', '買わない理由・不安', 'fact')));
    }, '顧客ニーズ分析'));

  // ---------- Insight ----------
  M.route('insight', () => M.framework('insight', 'インサイト分析', '顧客の発言・行動の裏にある本音を見つけ、訴求の種にします。',
    { rows: [] },
    (doc, save) => {
      const wrap = h('div');
      const draw = () => {
        wrap.innerHTML = '';
        doc.rows.forEach((r, i) => {
          const t = (k, label, kind, ph) => { const ta = h('textarea', { value: r[k] || '', rows: 3, placeholder: ph }); ta.addEventListener('input', () => { r[k] = ta.value; save(); }); return h('div', h('label.fl', label, h('span.badge.' + kind, { style: { marginLeft: '6px' } }, UI.KIND[kind][0])), ta); };
          wrap.appendChild(h('div.card', { style: { marginBottom: '10px' } }, h('div.grid.g3',
            t('fact', '事実（発言・行動）', 'fact', '例：「自炊したい」と言うが、平日はほぼ惣菜'),
            t('insight', 'インサイト（本音）', 'hypo', '例：手抜きと思われたくない、罪悪感を減らしたい'),
            t('implication', '示唆（訴求・施策のヒント）', 'interp', '例：「ひと手間で手作り感」を訴求')),
            h('div.row', { style: { marginTop: '6px' } }, h('div.cite', (r.cites || []).map(id => h('span', UI.recordLink(id), ' '))),
              h('button.btn.sm', { on: { click: async () => { const x = await UI.pickRecords(['r-customer', 'r-review', 'r-sns', 'r-search'], r.cites || []); if (x) { r.cites = x; save(); draw(); } } } }, '📎根拠を引用'),
              h('button.btn.sm', { on: { click: () => UI.recordDrawer('appeal', null, { title: U.truncate(r.insight || 'インサイトからの訴求', 40), pain: r.fact, hook: r.insight, benefit: r.implication, evidence: r.cites || [] }) } }, '→ 訴求設計を作成'),
              h('button.btn.sm', { on: { click: () => UI.recordDrawer('knowledge', null, { title: U.truncate(r.insight || '顧客インサイト', 50), category: '顧客インサイト', body: '事実：' + (r.fact || '') + '\nインサイト：' + (r.insight || '') + '\n示唆：' + (r.implication || '') }) } }, 'ナレッジに保存'),
              UI.delBtn(() => r.insight || r.fact || 'このインサイト', () => { const k = doc.rows.indexOf(r); if (k >= 0) doc.rows.splice(k, 1); save(); draw(); }, { skip: () => U.isBlank(r.fact) && U.isBlank(r.insight) && U.isBlank(r.implication) && !(r.cites || []).length }))));
        });
        wrap.appendChild(h('button.btn', { on: { click: () => { doc.rows.push({ fact: '', insight: '', implication: '', cites: [] }); save(); draw(); } } }, '＋ インサイトを追加'));
      };
      draw(); return wrap;
    }, 'インサイト分析'));
})(window.MOS);
