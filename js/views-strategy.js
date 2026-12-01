/* Marketing OS — strategy pages */
'use strict';
(function (M) {
  const { h, U, Store: S, UI } = M;

  // ---------- Strategy overview ----------
  M.route('strategy', () => {
    const steps = [['stp', 'STP', () => S.list('segment').some(s => s.data.decision === 'メインターゲット')], ['persona', 'ペルソナ', () => S.list('persona').length > 0], ['vpc', 'バリュープロポジション', () => M.countFrameworkItems(S.hasDoc('vpc') ? S.doc('vpc') : null) > 0], ['usp', 'USP・差別化', () => !!(S.hasDoc('usp') && S.doc('usp').usp)], ['positioning', 'ポジショニング', () => S.hasDoc('positioning') && (S.doc('positioning').points || []).length > 0], ['brand', 'ブランド', () => !!(S.hasDoc('brand') && S.doc('brand').concept)], ['summary', '戦略サマリー', () => !!(S.hasDoc('summary') && S.doc('summary').target)]];
    return M.page('strategy', '戦略概要', '分析から導いた戦略候補を比較・選択し、戦略を設計します。', h('div',
      h('div.card', h('h2', '戦略設計の進捗'), h('div.stepper', steps.map(([r, l, done]) => h('a.step' + (done() ? '.done' : ''), { href: '#/' + r }, (done() ? '✓ ' : '') + l)))),
      h('div.card', { style: { marginTop: '14px' } }, h('h2', '戦略候補'), h('p.small.muted', '分析ページやクロスSWOTから作成された戦略候補です。採用したものを戦略サマリーに反映します。'), M.EntityList('strategyCandidate', { columns: ['title', 'origin', 'status', 'evidence', 'createdAt'], extraActions: () => [{ label: 'この戦略から施策を作成', run: (r) => UI.recordDrawer('initiative', null, { title: '【施策】' + S.titleOf(r), relStrategy: [r.id], rationale: '戦略「' + S.titleOf(r) + '」を実行するため。\n' + (r.data.rationale || ''), relResearch: r.data.evidence || [], status: 'アイデア' }) }] }))));
  });

  // ---------- STP ----------
  M.route('stp', () => M.page('stp', 'STP戦略', 'セグメンテーション → ターゲティング → ポジショニング', null, [
    ['seg', 'Segmentation：セグメント', () => h('div', h('p.small.muted', '地理・人口統計・心理・行動・ニーズ・購入目的などの軸で顧客層を分けます。'), M.EntityList('segment', { views: ['cards', 'table'], cardLines: ['demo', 'needs', 'size', 'decision'] }))],
    ['target', 'Targeting：評価', () => targeting()],
    ['pos', 'Positioning', () => h('div.card', h('p', 'ポジショニングマップは専用ページで作成します。'), h('a.btn.primary', { href: '#/positioning' }, 'ポジショニングマップを開く'))],
  ]));

  const DEFAULT_CRITERIA = [['size', '市場規模'], ['demand', '需要の強さ'], ['growth', '市場成長性'], ['profit', '利益性'], ['competition', '競争環境（競合が少ないほど高評価）'], ['fit', '自社との相性'], ['reach', '顧客への到達しやすさ']];
  function targeting() {
    const segs = S.list('segment');
    const doc = S.doc('targeting', { criteria: DEFAULT_CRITERIA.map(([id, label]) => ({ id, label, weight: 1 })), scores: {}, reasons: {}, decisionNote: '' });
    const save = () => S.saveDoc('targeting', doc, { quiet: true });
    if (!segs.length) return h('div.card', UI.empty('先にセグメントを登録してください。', '＋ セグメントを登録', () => UI.recordDrawer('segment', null)));
    const totalEl = {};
    const calc = (sid) => {
      let sum = 0, wsum = 0, missing = 0;
      doc.criteria.forEach(c => { const v = U.num(doc.scores[sid]?.[c.id]); const w = U.num(c.weight) ?? 1; if (v == null) { missing++; return; } sum += v * w; wsum += w * 5; });
      return { pct: wsum ? sum / wsum * 100 : null, missing };
    };
    const chartBox = h('div.grid.g2');
    const drawCharts = () => {
      chartBox.innerHTML = '';
      chartBox.append(
        h('div', h('h3', '評価軸ごとの比較'), M.Charts.radar(doc.criteria.map(c => c.label.replace(/（.*$/, '')), segs.map(sg => ({ name: S.titleOf(sg), values: doc.criteria.map(c => U.num(doc.scores[sg.id]?.[c.id])) })))),
        h('div', h('h3', '総合点（重み付き・100点換算）'), M.Charts.hbar(segs.map(sg => ({ label: S.titleOf(sg), value: calc(sg.id).pct })), { max: 100, fmt: v => v.toFixed(0) + '点' }), h('p.small.muted', '点数は判断の材料です。最終的なターゲットは下の「ターゲット決定」で決めてください。')));
    };
    const refresh = () => { segs.forEach(sg => { const r = calc(sg.id); totalEl[sg.id].textContent = r.pct == null ? '未評価' : r.pct.toFixed(0) + '点' + (r.missing ? `（未評価${r.missing}項目）` : ''); }); drawCharts(); };
    const table = h('table.tbl',
      h('thead', h('tr', h('th', '評価軸'), h('th', '重み'), segs.map(s => h('th', { style: { minWidth: '170px' } }, UI.recordLink(s.id))))),
      h('tbody',
        doc.criteria.map((c, ci) => {
          const w = h('select', { style: { width: '64px' } }, [0, 1, 2, 3].map(n => h('option', { value: n, selected: (U.num(c.weight) ?? 1) === n }, '×' + n)));
          w.addEventListener('change', () => { c.weight = Number(w.value); save(); refresh(); });
          return h('tr', h('th', c.label, ci >= DEFAULT_CRITERIA.length ? h('div', UI.delBtn(c.label, () => { const k = doc.criteria.indexOf(c); if (k >= 0) doc.criteria.splice(k, 1); save(); M.render(); }, { note: 'この評価軸と、各セグメントにつけた点数は使われなくなります。' })) : null), h('td', w),
            segs.map(sg => {
              doc.scores[sg.id] = doc.scores[sg.id] || {}; doc.reasons[sg.id] = doc.reasons[sg.id] || {};
              const s = h('select', h('option', { value: '' }, '—'), [1, 2, 3, 4, 5].map(n => h('option', { value: n, selected: U.num(doc.scores[sg.id][c.id]) === n }, n)));
              s.addEventListener('change', () => { doc.scores[sg.id][c.id] = s.value ? Number(s.value) : null; save(); refresh(); });
              const r = h('input.cell', { type: 'text', value: doc.reasons[sg.id][c.id] || '', placeholder: '評価根拠' });
              r.addEventListener('input', () => { doc.reasons[sg.id][c.id] = r.value; save(); });
              return h('td', h('div.row', { style: { flexWrap: 'nowrap' } }, h('div', { style: { width: '62px' } }, s), r));
            }));
        }),
        h('tr', h('th', '総合（重み付き・100点換算）'), h('td'), segs.map(sg => { totalEl[sg.id] = h('b'); return h('td', totalEl[sg.id], h('div.small', UI.statusBadge(sg.data.decision))); }))));
    refresh();
    return h('div',
      h('div.sugg.info', '評価点は判断補助です。最高得点のセグメントを自動で採用することはありません。根拠を確認し、各セグメントの「判断」をあなたが決定してください。'),
      h('div.card', h('div.card-head', h('h2', 'ターゲット評価マトリクス'), h('button.btn.sm', { on: { click: async () => { const l = await M.prompt('評価軸を追加', '評価軸の名前'); if (l) { doc.criteria.push({ id: U.uid('cr_'), label: l, weight: 1 }); save(); M.render(); } } } }, '＋ 評価軸を追加')),
        h('div.table-wrap', table)),
      h('div.card', { style: { marginTop: '14px' } }, h('h2', 'グラフで比較'), chartBox),
      h('div.card', { style: { marginTop: '14px' } }, h('h2', 'ターゲット決定'),
        h('div.list', segs.map(sg => {
          const s = h('select', { style: { width: 'auto' } }, h('option', { value: '' }, '—'), M.ENTITIES.segment.fields.find(f => f.key === 'decision').options.map(o => h('option', { value: o, selected: sg.data.decision === o }, o)));
          s.addEventListener('change', () => { S.update(sg.id, { decision: s.value || null }); M.toast('判断を更新しました'); });
          return h('div.list-item', h('div.grow', UI.recordLink(sg.id)), s);
        })),
        UI.boundText(doc, 'decisionNote', 'ターゲット選定の根拠（戦略サマリーに反映されます）', save, { rows: 3 })));
  }

  // ---------- Persona ----------
  M.route('persona', () => M.page('persona', 'ペルソナ設計', '顧客リサーチに基づき、代表的な顧客像を描きます。複数登録できます。',
    M.EntityList('persona', { views: ['cards', 'table'], cardLines: ['basic', 'pains', 'desires', 'motive', 'quote'] })));

  // ---------- VPC ----------
  M.route('vpc', () => M.framework('vpc', 'バリュープロポジションキャンバス', '顧客の求めること（右）と自社の提供価値（左）を対応付けます。',
    { jobs: {}, pains: {}, gains: {}, products: {}, relievers: {}, creators: {} },
    (doc, save) => {
      const it = (k) => (doc[k].items = doc[k].items || []);
      const linkSel = (item, targetKey) => {
        const opts = it(targetKey).filter(x => x.text);
        if (!opts.length) return h('div.small.muted', '対応先がまだありません');
        item.links = item.links || [];
        return h('div.chips', opts.map(o => { const cb = h('input', { type: 'checkbox', checked: item.links.includes(o.id) }); cb.addEventListener('change', () => { if (cb.checked) item.links.push(o.id); else item.links = item.links.filter(x => x !== o.id); save(); }); return h('label.chip', { style: { paddingRight: '8px' } }, cb, U.truncate(o.text, 20)); }));
      };
      const side = (k, title, hint, kind, linkTo) => {
        const box = h('div');
        const draw = () => {
          box.innerHTML = '';
          box.appendChild(UI.itemList(it(k), () => { save(); }, { defaultKind: kind, citeTypes: ['r-customer', 'r-review', 'r-search', 'r-company'] }));
          if (linkTo) it(k).forEach(item => { if (item.text) box.appendChild(h('div', { style: { margin: '2px 0 8px' } }, h('div.small', '「' + U.truncate(item.text, 16) + '」が対応する顧客側：'), linkSel(item, linkTo))); });
        };
        draw();
        return h('div.card', h('h3', title), h('p.small.muted', hint), box);
      };
      const fit = () => {
        const pains = it('pains').filter(x => x.text), gains = it('gains').filter(x => x.text);
        const covered = new Set([...it('relievers'), ...it('creators')].flatMap(x => x.links || []));
        const pc = pains.filter(p => covered.has(p.id)).length, gc = gains.filter(g => covered.has(g.id)).length;
        return h('div.card', { style: { marginBottom: '14px' } }, h('h2', '適合度（フィット）'),
          h('div.grid.g2', UI.stat('ペインの解消カバー率', pains.length ? U.pct(pc / pains.length * 100, 0) : null, pc + ' / ' + pains.length + ' 件', { progress: pains.length ? pc / pains.length * 100 : 0 }),
            UI.stat('ゲインの創出カバー率', gains.length ? U.pct(gc / gains.length * 100, 0) : null, gc + ' / ' + gains.length + ' 件', { progress: gains.length ? gc / gains.length * 100 : 0 })),
          pains.filter(p => !covered.has(p.id)).length ? h('p.small', '未対応のペイン：', pains.filter(p => !covered.has(p.id)).map(p => h('span.tag', U.truncate(p.text, 20)))) : null,
          h('p.small.muted', 'ペイン解消・ゲイン創出の各項目で「対応する顧客側」にチェックを入れると、カバー率が計算されます（保存後に再表示で更新）。'));
      };
      return h('div', fit(), h('div.grid.g2',
        h('div.col', h('h2', '自社側（Value Map）'), side('products', 'Products & Services：製品・サービス', '提供するもの', 'fact'), side('relievers', 'Pain Relievers：ペイン解消', 'どうペインを取り除くか', 'interp', 'pains'), side('creators', 'Gain Creators：ゲイン創出', 'どうゲインを生むか', 'interp', 'gains')),
        h('div.col', h('h2', '顧客側（Customer Profile）'), side('jobs', 'Customer Jobs：顧客のジョブ', '顧客が片付けたい用事・課題', 'fact'), side('pains', 'Pains：ペイン', '不満・不安・障害', 'fact'), side('gains', 'Gains：ゲイン', '得たい成果・喜び', 'fact'))));
    }, 'その他'));

  // ---------- USP ----------
  M.route('usp', () => M.framework('usp', 'USP・差別化戦略', '顧客が求め、自社が提供でき、競合にはない価値を言語化します。',
    {},
    (doc, save) => {
      const vrio = S.hasDoc('vrio') ? S.doc('vrio').resources.filter(r => r.name && M.Calc.vrio(r).cls !== 'bad' && M.Calc.vrio(r).cls !== '') : [];
      return h('div',
        vrio.length ? h('div.sugg.info', 'VRIO分析で優位性がある資源：', vrio.map(r => h('span.tag', r.name + '（' + M.Calc.vrio(r).label + '）'))) : null,
        h('div.card', h('h2', '3つの円'), h('div.grid.g3',
          UI.boundText(doc, 'customerValue', '顧客が求める価値', save, { kind: 'fact', help: '顧客ニーズ分析・VPCから' }),
          UI.boundText(doc, 'ownValue', '自社が提供できる価値', save, { kind: 'fact', help: '自社リサーチ・VRIOから' }),
          UI.boundText(doc, 'diff', '競合との違い', save, { kind: 'interp', help: '競合比較マトリクスから' }))),
        h('div.card', { style: { marginTop: '14px' } }, h('h2', '差別化の言語化'), h('div.form-grid',
          h('div.full', UI.boundText(doc, 'usp', 'USP（独自の価値提案）', save, { single: true, placeholder: '例：下処理不要、15分で本格和食が完成するミールキット' })),
          UI.boundText(doc, 'benefit', 'ベネフィット', save, { help: '顧客にとっての良い変化' }),
          UI.boundText(doc, 'rtb', 'RTB（価値を信じてもらう根拠）', save, { kind: 'fact', help: '実績・データ・仕組み・第三者評価' }),
          UI.boundText(doc, 'whyUs', '選ばれる理由', save),
          UI.boundText(doc, 'mainMessage', 'メインメッセージ', save, { help: '広告・LP・SNSで一貫して使う中心メッセージ' }))),
        h('div.card', { style: { marginTop: '14px' } }, h('h3', 'セルフチェック'), h('ul.small', ['顧客の言葉で書かれているか（業界用語・社内用語になっていないか）', '競合も同じことを言えないか', 'RTBは事実か（根拠となるリサーチがあるか）', 'ターゲットが一読で理解できる長さか'].map(t => h('li', t)))));
    }, 'その他'));

  // ---------- Positioning map ----------
  M.route('positioning', () => {
    const doc = S.doc('positioning', { xLabel: ['低価格', '高価格'], yLabel: ['機能重視', '感情重視'], points: [], note: '' });
    const save = () => S.saveDoc('positioning', doc, { quiet: true });
    const W = 560, H = 560, pad = 40;
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'chart pos-map'); svg.style.maxWidth = '560px'; svg.style.width = '100%';
    const toPx = (v, axis) => pad + (v + 5) / 10 * ((axis === 'x' ? W : H) - pad * 2);
    const draw = () => {
      svg.innerHTML = '';
      const mk = (t, a, txt) => { const e = document.createElementNS(svgNS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt) e.textContent = txt; svg.appendChild(e); return e; };
      mk('rect', { x: pad, y: pad, width: W - pad * 2, height: H - pad * 2, fill: 'none', stroke: 'var(--border)' });
      mk('line', { x1: W / 2, x2: W / 2, y1: pad, y2: H - pad, stroke: 'var(--text-3)' }); mk('line', { y1: H / 2, y2: H / 2, x1: pad, x2: W - pad, stroke: 'var(--text-3)' });
      mk('text', { x: pad, y: H / 2 - 6 }, doc.xLabel[0]); mk('text', { x: W - pad, y: H / 2 - 6, 'text-anchor': 'end' }, doc.xLabel[1]);
      mk('text', { x: W / 2 + 6, y: H - pad - 6 }, doc.yLabel[0]); mk('text', { x: W / 2 + 6, y: pad + 14 }, doc.yLabel[1]);
      doc.points.forEach((p, i) => {
        const cx = toPx(p.x, 'x'), cy = H - toPx(p.y, 'y');
        const c = mk('circle', { cx, cy, r: p.own ? 12 : 9, fill: p.own ? '#276FD6' : '#F29A1F', 'fill-opacity': .85, stroke: 'var(--surface)', 'stroke-width': 2, style: 'cursor:grab' });
        mk('text', { x: cx, y: cy - 15, 'text-anchor': 'middle', style: 'font-weight:600' }, p.label);
        c.addEventListener('pointerdown', (e) => {
          e.preventDefault(); c.setPointerCapture(e.pointerId);
          const move = (ev) => { const r = svg.getBoundingClientRect(); const sx = (ev.clientX - r.left) / r.width * W, sy = (ev.clientY - r.top) / r.height * H;
            p.x = Math.max(-5, Math.min(5, ((sx - pad) / (W - pad * 2)) * 10 - 5)); p.y = Math.max(-5, Math.min(5, ((H - sy - pad) / (H - pad * 2)) * 10 - 5)); draw(); };
          const up = () => { c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', up); save(); drawTable(); };
          c.addEventListener('pointermove', move); c.addEventListener('pointerup', up);
        });
      });
    };
    const tableBox = h('div');
    const drawTable = () => {
      tableBox.innerHTML = '';
      tableBox.appendChild(h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '名前'), h('th', 'X (−5〜5)'), h('th', 'Y (−5〜5)'), h('th', ''))),
        h('tbody', doc.points.map((p, i) => {
          const nx = h('input.cell', { type: 'number', step: '0.5', min: -5, max: 5, value: p.x.toFixed(1) }); nx.addEventListener('change', () => { p.x = Math.max(-5, Math.min(5, Number(nx.value) || 0)); save(); draw(); });
          const ny = h('input.cell', { type: 'number', step: '0.5', min: -5, max: 5, value: p.y.toFixed(1) }); ny.addEventListener('change', () => { p.y = Math.max(-5, Math.min(5, Number(ny.value) || 0)); save(); draw(); });
          return h('tr', h('td', p.own ? h('b', p.label + '（自社）') : (p.ref ? UI.recordLink(p.ref) : p.label)), h('td', { style: { width: '90px' } }, nx), h('td', { style: { width: '90px' } }, ny), h('td', UI.delBtn(p.label + (p.own ? '（自社）' : ''), () => { const k = doc.points.indexOf(p); if (k >= 0) doc.points.splice(k, 1); save(); draw(); drawTable(); })));
        })))));
    };
    const axisIn = (arr, i, ph) => { const e = h('input', { type: 'text', value: arr[i], placeholder: ph }); e.addEventListener('input', () => { arr[i] = e.value; save(); draw(); }); return e; };
    draw(); drawTable();
    return h('div', UI.pageHead('ポジショニング', '縦軸・横軸を自由に設定し、自社と競合を配置します。点はドラッグで移動できます。'), UI.guide('positioning'),
      h('div.grid.g2',
        h('div.card', svg),
        h('div.col',
          h('div.card', h('h3', '軸の設定'), h('p.small.muted', '顧客が商品を選ぶときに重視する基準（顧客リサーチの「選定基準」）から2つ選ぶのが基本です。'),
            h('div.grid.g2', h('div', h('label.fl', '横軸 左'), axisIn(doc.xLabel, 0)), h('div', h('label.fl', '横軸 右'), axisIn(doc.xLabel, 1)), h('div', h('label.fl', '縦軸 下'), axisIn(doc.yLabel, 0)), h('div', h('label.fl', '縦軸 上'), axisIn(doc.yLabel, 1)))),
          h('div.card', h('h3', '配置する対象'), h('div.row',
            h('button.btn', { on: { click: () => { if (doc.points.some(p => p.own)) return M.toast('自社はすでに配置されています'); doc.points.push({ id: U.uid('pt_'), label: S.currentBiz()?.data.name || '自社', own: true, x: 0, y: 0 }); save(); draw(); drawTable(); } } }, '＋ 自社'),
            h('button.btn', { on: { click: async () => { const ids = await UI.pickRecords(['r-competitor'], doc.points.filter(p => p.ref).map(p => p.ref), '配置する競合'); if (ids) { ids.forEach(id => { if (!doc.points.some(p => p.ref === id)) doc.points.push({ id: U.uid('pt_'), label: S.titleOf(S.get(id)), ref: id, x: Math.random() * 6 - 3, y: Math.random() * 6 - 3 }); }); doc.points = doc.points.filter(p => !p.ref || ids.includes(p.ref)); save(); draw(); drawTable(); } } } }, '＋ 競合リサーチから'),
            h('button.btn', { on: { click: async () => { const l = await M.prompt('対象を追加', '名前（例：代替品、他業界）'); if (l) { doc.points.push({ id: U.uid('pt_'), label: l, x: 0, y: 0 }); save(); draw(); drawTable(); } } } }, '＋ その他')), h('div', { style: { marginTop: '8px' } }, tableBox)),
          h('div.card', UI.boundText(doc, 'note', '狙うポジションとその理由', save, { kind: 'interp', rows: 3 })))));
  });

  // ---------- Brand ----------
  M.route('brand', () => M.framework('brand', 'ブランド戦略', 'ブランドの約束と一貫した表現の指針を定めます。', {},
    (doc, save) => h('div.card', h('div.form-grid',
      UI.boundText(doc, 'concept', 'ブランドコンセプト', save), UI.boundText(doc, 'mission', 'ブランドミッション', save),
      UI.boundText(doc, 'value', 'ブランドが提供する価値', save), UI.boundText(doc, 'image', 'ブランドイメージ（顧客にどう思われたいか）', save),
      UI.boundText(doc, 'personality', 'ブランドパーソナリティ（人に例えると）', save), UI.boundText(doc, 'tone', 'トーン＆マナー（言葉づかい・色・写真の方針）', save),
      h('div.full', UI.boundText(doc, 'promise', '顧客への約束', save, { help: '必ず守ること。守れない約束は書かない' })),
      UI.boundText(doc, 'doList', '使う表現（Do）', save), UI.boundText(doc, 'dontList', '使わない表現（Don\'t）', save))), 'その他'));

  // ---------- Summary ----------
  M.route('summary', () => {
    const doc = S.doc('summary', {});
    const save = U.debounce(() => S.saveDoc('summary', doc, { quiet: true }), 400);
    const pull = () => {
      const main = S.list('segment').filter(s => s.data.decision === 'メインターゲット'); const non = S.list('segment').filter(s => s.data.decision === '非ターゲット');
      const usp = S.hasDoc('usp') ? S.doc('usp') : {}; const pos = S.hasDoc('positioning') ? S.doc('positioning') : {}; const tg = S.hasDoc('targeting') ? S.doc('targeting') : {};
      const needs = S.hasDoc('needs') ? S.doc('needs') : {};
      const fill = (k, v) => { if (v && !doc[k]) doc[k] = v; };
      fill('target', main.map(s => s.data.title + (s.data.needs ? '：' + s.data.needs : '')).join('\n'));
      fill('nonTarget', non.map(s => s.data.title).join('\n'));
      fill('needs', ['explicit', 'latent', 'functional', 'emotional'].flatMap(k => (needs[k]?.items || []).filter(i => i.text).map(i => '・' + i.text)).slice(0, 8).join('\n'));
      fill('value', usp.benefit); fill('usp', usp.usp); fill('diff', usp.diff); fill('appeal', usp.mainMessage);
      fill('positioning', pos.note); fill('rationale', tg.decisionNote);
      fill('channels', S.list('channel').map(c => c.data.title + (c.data.role ? '（' + c.data.role + '）' : '')).join('\n'));
      fill('assumptions', S.list('strategyCandidate').filter(c => c.data.status === '採用' && c.data.assumptions).map(c => '・' + c.data.assumptions).join('\n'));
      fill('market', S.list('r-market').filter(r => r.data.importance === '高').map(r => r.data.title).join('\n'));
      save(); M.toast('空欄の項目に各ページの内容を反映しました（入力済みの項目は変更していません）'); M.render();
    };
    const F = [['market', '狙う市場'], ['target', 'メインターゲット'], ['nonTarget', '非ターゲット'], ['needs', '顧客ニーズ'], ['value', '提供価値'], ['positioning', 'ポジショニング'], ['diff', '差別化'], ['usp', 'USP'], ['appeal', '訴求軸'], ['channels', '優先チャネル'], ['rationale', '戦略の根拠'], ['assumptions', '未検証の前提']];
    const adopted = S.list('strategyCandidate').filter(c => c.data.status === '採用');
    return h('div', UI.pageHead('戦略サマリー', '決定した戦略を1ページに集約します。変更時は版を保存して履歴を残しましょう。', [
      h('button.btn', { on: { click: pull } }, '⇩ 各ページから反映'),
      h('button.btn', { on: { click: async () => { const n = await M.prompt('戦略の版を保存', '変更内容・理由'); if (n !== null) { S.snapshotDoc('summary', n); M.render(); } } } }, '版を保存'),
      h('button.btn', { on: { click: () => window.print() } }, '印刷・PDF')]), UI.guide('summary'),
      h('div.card', h('div.form-grid', F.map(([k, l]) => h(['rationale', 'assumptions'].includes(k) ? 'div.full' : 'div', UI.boundText(doc, k, l, save, { kind: k === 'assumptions' ? 'hypo' : null, rows: 3 }))))),
      h('div.card', { style: { marginTop: '14px' } }, h('h2', '採用した戦略候補'), adopted.length ? h('div.list', adopted.map(c => h('div.list-item', h('div.grow', UI.recordLink(c.id), h('div.small.muted', U.truncate(c.data.rationale, 120)))))) : h('p.muted', '戦略概要で戦略候補の状態を「採用」にするとここに表示されます。')),
      h('div.card', { style: { marginTop: '14px' } }, h('h2', '戦略の変更履歴'), UI.versionList('summary')));
  });
})(window.MOS);
