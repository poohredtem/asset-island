// Asset Island jsdom テストスイート
// 実行: npm test （要 jsdom）
// 検証対象は ../index.html。回帰ケースの数字は CONTEXT.md の正規値と一致させること。
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let pass = 0, fail = 0;
function ok(name, cond) { if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name); } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function load(seed) {
  return new JSDOM(html, {
    url: 'https://poohredtem.github.io/asset-island/',
    runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse: seed ? ((w) => w.localStorage.setItem('assetIslandSave_v3', JSON.stringify(seed))) : undefined,
  });
}
function simSeed(mutate) {
  const sm = { charId: 'kotukotu', age: 30, salary: 350000, living: 200000, monthly: 80000, cash: 600000, invested: 500000, debt: 0, happy: 60, know: 40, deck: Array(35).fill(0.05), deckPos: 5, usedCards: [1, 2], cardIdx: -1, phase: 'plan', yearsContributed: 5, crashesHeld: 0, crashesSold: 0, lastResult: null, lastSummary: '', lastReturn: 0.05, yearStartTotal: 1100000, logged: false, endReason: '', ghosts: [{ name: '積立しなかった自分', monthly: 0, cash: 600000, invested: 500000 }, { name: '月5万円だけ積立した自分', monthly: 50000, cash: 600000, invested: 500000 }] };
  mutate(sm);
  return { cash: 1500000, funds: 9000000, stocks: 2500000, target: 45000000, monthlySaving: 120000, expectedReturn: 5, materials: 3, coins: 0, buildings: [], completed: [], visits: 3, lastVisit: '2026-11-07', lastAction: '2026-11-07', welcomed: true, sim: sm, voyageLog: [] };
}
function loadWithFetch(fetchImpl, seed) {
  return new JSDOM(html, {
    url: 'https://poohredtem.github.io/asset-island/',
    runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse: (w) => { if (seed) w.localStorage.setItem('assetIslandSave_v3', JSON.stringify(seed)); if (fetchImpl) w.fetch = fetchImpl; },
  });
}
const versionRes = (v) => () => Promise.resolve({ ok: true, json: () => Promise.resolve({ version: v, url: 'https://note.com/prime_rabbit105/n/nb863350abfa0' }) });
function openSim(d) {
  const tab = [...d.querySelectorAll('button')].find((b) => /人生シミュレーション/.test(b.textContent) && !b.closest('#simRoot'));
  tab.click();
  return d.getElementById('simRoot');
}

(async () => {
  console.log('[初期表示と文言]');
  {
    const dom = load(); const d = dom.window.document;
    ok('版表記 v6.5.0', d.querySelector('.brand').textContent.includes('v6.5.0') && d.title.includes('v6.5.0'));
    ok('初期の純資産 ¥12,900,000', d.getElementById('netWorth').textContent.includes('12,900,000'));
    const footer = d.querySelector('.footer-note').textContent;
    ok('免責（投資助言ではない／教育・動機づけ／保証しない）', footer.includes('投資助言ではなく') && footer.includes('教育・動機づけ') && footer.includes('保証しません'));
    ok('初期表示は入力例の明示', d.body.textContent.includes('初期表示の金額は入力例です'));
    const presets = [...d.querySelectorAll('.preset-btn')].map((b) => b.textContent);
    ok('プリセット内訳の表示', presets[0].includes('現金30万・投信50万・株20万') && presets[1].includes('現金100万・投信700万・株200万') && presets[2].includes('現金300万・投信2,000万・株700万'));
    ok('スマホで資産入力が1列になるCSS', html.includes('.asset-grid{grid-template-columns:1fr'));
  }

  console.log('[マイ島 回帰ケース]');
  {
    const dom = load(); const w = dom.window, d = w.document, $ = (id) => d.getElementById(id);
    const set = (id, v) => { const el = $(id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
    set('cashInput', 1500000); set('fundInput', 9000000); set('stockInput', 2500000);
    set('targetInput', 45000000); set('savingInput', 120000); set('returnInput', 5);
    $('saveAssetsBtn').click();
    ok('純資産 ¥13,000,000', $('netWorth').textContent.includes('13,000,000'));
    ok('STAGE 3', $('stagePill').textContent.includes('STAGE 3'));
    ok('クエスト 4/9', $('questCount').textContent.includes('4 / 9'));
    ok('到達目安 約11.9年', $('fireEta').textContent.includes('11.9'));
  }

  console.log('[シム状態の矛盾対策]');
  {
    const root1 = openSim(load(simSeed((sm) => { sm.phase = 'card'; sm.cardIdx = -1; })).window.document);
    ok('card＋番号なし → 計画画面に復帰', root1.textContent.includes('歳の計画'));
    const root2 = openSim(load(simSeed((sm) => { sm.phase = 'crash'; sm.lastReturn = null; })).window.document);
    ok('crash＋暴落率なし → 計画画面に復帰', root2.textContent.includes('歳の計画'));
    const root3 = openSim(load(simSeed((sm) => { sm.phase = 'card'; sm.cardIdx = 5; })).window.document);
    ok('正常な途中セーブはカード画面を復元', !!root3.querySelector('.event-card'));
  }

  console.log('[結果表示の安全化]');
  {
    const dom = load(simSeed((sm) => { sm.phase = 'cardResult'; sm.cardIdx = 3; sm.lastResult = { main: '<img src=x onerror="window.__pwn=1">', sub: '<b>太字</b>' }; }));
    const root = openSim(dom.window.document);
    const p = root.querySelector('.panel p');
    ok('細工した結果が実行されない', dom.window.__pwn === undefined && !p.querySelector('img') && !p.querySelector('b'));
    ok('細工した結果は文字として表示される', p.textContent.includes('<img src=x'));
  }

  console.log('[インポートのサイズ上限]');
  {
    const dom = load(); const w = dom.window, d = w.document, $ = (id) => d.getElementById(id);
    const input = $('importFile');
    const big = new w.File(['x'.repeat(1024 * 1024 + 10)], 'big.json', { type: 'application/json' });
    Object.defineProperty(input, 'files', { value: [big], configurable: true });
    input.dispatchEvent(new w.Event('change', { bubbles: true }));
    ok('1MB超は理由つきで拒否', $('toast').textContent.includes('大きすぎます') && !$('importModal').classList.contains('open'));
    const good = new w.File([JSON.stringify({ app: 'Asset Island', state: { cash: 123000, funds: 0, stocks: 0 } })], 'save.json', { type: 'application/json' });
    Object.defineProperty(input, 'files', { value: [good], configurable: true });
    input.dispatchEvent(new w.Event('change', { bubbles: true }));
    await sleep(400);
    ok('正常なセーブは取り込み確認が開く', $('importModal').classList.contains('open'));
  }

  console.log('[シム完走]');
  {
    const dom = load(); const d = dom.window.document;
    const root = openSim(d);
    const q = (s) => root.querySelector(s), qa = (s) => [...root.querySelectorAll(s)];
    q('[data-sim-char="fukugyo"]').click();
    q('[data-sim-action="start"]').click();
    let g = 0;
    while (g++ < 800) {
      if (q('.report-card')) break;
      const a = q('[data-sim-action="advance"]'); if (a) { a.click(); continue; }
      const chs = qa('[data-sim-action="choose"]'); if (chs.length) { chs[0].click(); continue; }
      const tm = q('[data-sim-action="toMarket"]'); if (tm) { tm.click(); continue; }
      const h = q('[data-sim-action="crashHold"]'); if (h) { h.click(); continue; }
      const ny = q('[data-sim-action="nextYear"]'); if (ny) { ny.click(); continue; }
      break;
    }
    ok('人生が最後まで進み、結果レポートが出る', !!q('.report-card'));
  }

  console.log('[v6.2.4 モーダルと保存の堅牢化]');
  {
    const dom = load(); const w = dom.window, d = w.document, $ = (id) => d.getElementById(id);
    ok('確認モーダル3つに role=dialog / aria-modal', ['guideModal', 'importModal', 'resetModal'].every((id) => $(id).getAttribute('role') === 'dialog' && $(id).getAttribute('aria-modal') === 'true'));
    ok('prefers-reduced-motion 対応CSS', html.includes('prefers-reduced-motion'));
    $('introSkipBtn').click(); await sleep(30);
    $('guideBtn').focus(); $('guideBtn').click();
    await sleep(30);
    ok('モーダルを開くと中へフォーカスが移る', d.activeElement === $('closeGuide'));
    d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(30);
    ok('Escapeで閉じてフォーカスが戻る', !$('guideModal').classList.contains('open') && d.activeElement === $('guideBtn'));
    $('resetBtn').click();
    await sleep(30);
    ok('リセット確認が開く', $('resetModal').classList.contains('open'));
    d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(30);
    ok('Escapeはキャンセル扱いでリセットされない', !$('resetModal').classList.contains('open') && $('netWorth').textContent.includes('12,900,000'));
  }
  {
    const dom = load(); const w = dom.window, d = w.document, $ = (id) => d.getElementById(id);
    Object.getPrototypeOf(w.localStorage).setItem = () => { throw new Error('quota'); };
    $('saveAssetsBtn').click();
    await sleep(450);
    ok('保存失敗時にトーストで通知', $('toast').textContent.includes('保存できませんでした'));
  }

  console.log('[v6.2.5 プレビューの保存漏れ対策]');
  {
    const dom = load(); const w = dom.window, d = w.document, $ = (id) => d.getElementById(id);
    const stored = () => JSON.parse(w.localStorage.getItem('assetIslandSave_v3'));
    const set = (id, v) => { const el = $(id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
    set('cashInput', 9000000);
    $('collectDividendsBtn').click();
    ok('プレビュー値は別操作（コイン回収）で保存されない', stored().cash === 500000);
    $('saveAssetsBtn').click();
    ok('「資産を反映」で初めて保存される', stored().cash === 9000000);
  }

  console.log('[v6.2.5 売却後の待機現金]');
  {
    const dom = load(simSeed((sm) => { sm.phase = 'cardResult'; sm.cardIdx = 3; sm.lastResult = { main: 'テスト', sub: '' }; sm.cash = 1300000; sm.invested = 4000000; sm.monthly = 0; sm.deck[5] = -0.30; }));
    const w = dom.window, d = w.document;
    const root = openSim(d);
    const stored = () => JSON.parse(w.localStorage.getItem('assetIslandSave_v3'));
    root.querySelector('[data-sim-action="toMarket"]').click();
    root.querySelector('[data-sim-action="crashSell"]').click();
    ok('売却で待機額が記録される', stored().sim.hold === 1400000 && stored().sim.crashesSold === 1);
    root.querySelector('[data-sim-action="nextYear"]').click();
    root.querySelector('[data-sim-action="advance"]').click();
    const sm2 = stored().sim;
    ok('翌年の自動投資は待機分を除く（投資 ¥3,306,000）', sm2.invested === 3306000);
    ok('待機は1年で解除される', sm2.hold === 0);
  }
  {
    const dom = load(simSeed((sm) => { sm.deck[5] = -0.25; sm.lastReturn = -0.2; }));
    const stored = JSON.parse(dom.window.localStorage.getItem('assetIslandSave_v3'));
    ok('再読込後も暴落の山札と直近リターンが保持される', stored.sim.deck[5] === -0.25 && stored.sim.lastReturn === -0.2);
  }

  console.log('[シム出来事カード]');
  {
    // SIM_CARDS は IIFE 内の定数のため、HTML ソースからデータ部分だけを取り出して検証する
    const m = html.match(/const SIM_CARDS=(\[[\s\S]*?\n\]);/);
    const deck = m ? eval(m[1]) : [];
    ok('出来事カードは40枚', deck.length === 40);
    ok('カードのタイトルは全て一意', deck.length > 0 && new Set(deck.map((c) => c.title)).size === deck.length);
    ok('全カードに必須項目と選択肢2件（ラベル・ノートつき）', deck.every((c) => c.icon && c.title && c.text && Array.isArray(c.choices) && c.choices.length === 2 && c.choices.every((e) => e.label && typeof e.note === 'string' && e.note.length > 0)));
    const inRange = (v, lo, hi) => v === undefined || (typeof v === 'number' && v >= lo && v <= hi);
    ok('効果値が既存カードの範囲内', deck.every((c) => inRange(c.grant, 0, 300000) && c.choices.every((e) => inRange(e.cash, -600000, 300000) && inRange(e.happy, -10, 10) && inRange(e.know, -10, 10) && inRange(e.living, -20000, 20000) && inRange(e.salary, -30000, 30000))));
  }

  console.log('[v6.4.0 更新チェック]');
  {
    // 取得先URLとキャッシュ無効化の指定
    let seenUrl = '', seenOpts = null;
    const spy = (u, o) => { seenUrl = u; seenOpts = o; return versionRes('6.5.0')(u, o); };
    loadWithFetch(spy); await sleep(120);
    ok('version.json を no-store で取得する', seenUrl === 'https://poohredtem.github.io/asset-island/version.json' && seenOpts && seenOpts.cache === 'no-store');
  }
  {
    const dom = loadWithFetch(versionRes('6.5.1')); const d = dom.window.document, $ = (id) => d.getElementById(id);
    await sleep(120);
    ok('新しいパッチ版 → バナーが出る', $('updateBanner').classList.contains('show'));
    ok('バナーに版番号とバックアップの注意がある', $('updateBannerText').textContent.includes('v6.5.1') && $('updateBannerText').textContent.includes('データ保存'));
    const a = $('updateBannerLink');
    ok('バナーのリンク先は販売記事（別タブ・noopener）', a.getAttribute('href') === 'https://note.com/prime_rabbit105/n/nb863350abfa0' && a.getAttribute('target') === '_blank' && (a.getAttribute('rel') || '').includes('noopener'));
    $('updateBannerClose').click();
    ok('バナーは閉じられる', !$('updateBanner').classList.contains('show'));
    $('updateCheckBtn').click(); await sleep(120);
    ok('手動チェックで再表示される', $('updateBanner').classList.contains('show'));
  }
  {
    const dom = loadWithFetch(versionRes('6.6.0')); const d = dom.window.document;
    await sleep(120);
    ok('新しいマイナー版 → バナーが出る', d.getElementById('updateBanner').classList.contains('show'));
  }
  {
    const dom = loadWithFetch(versionRes('7.0.0')); const d = dom.window.document;
    await sleep(120);
    ok('新しいメジャー版 → バナーが出る', d.getElementById('updateBanner').classList.contains('show'));
  }
  {
    const dom = loadWithFetch(versionRes('6.5.0')); const d = dom.window.document, $ = (id) => d.getElementById(id);
    await sleep(120);
    ok('同じ版 → バナーは出ない', !$('updateBanner').classList.contains('show'));
    $('updateCheckBtn').click(); await sleep(120);
    ok('手動チェック（最新）→ トーストで知らせる', $('toast').textContent.includes('最新版です（v6.5.0）') && !$('updateBanner').classList.contains('show'));
  }
  {
    const dom = loadWithFetch(versionRes('6.4.0')); const d = dom.window.document;
    await sleep(120);
    ok('古い版 → バナーは出ない', !d.getElementById('updateBanner').classList.contains('show'));
  }
  {
    const dom = loadWithFetch(() => Promise.reject(new Error('offline'))); const d = dom.window.document, $ = (id) => d.getElementById(id);
    await sleep(120);
    ok('取得失敗（自動）→ 静かに何も出ず、画面は通常表示', !$('updateBanner').classList.contains('show') && $('netWorth').textContent.includes('12,900,000'));
    $('updateCheckBtn').click(); await sleep(120);
    ok('手動チェック（失敗）→ トーストで知らせる', $('toast').textContent.includes('チェックできませんでした'));
  }
  {
    const dom = loadWithFetch(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ nope: 1 }) })); const d = dom.window.document;
    await sleep(120);
    ok('壊れたJSON → バナーは出ない', !d.getElementById('updateBanner').classList.contains('show'));
  }

  console.log('[v6.4.0 結果カード]');
  {
    // simResultCardData は IIFE 内のため、ソースから取り出して検証する（出来事カードのテストと同じ方式）
    const moneySrc = (html.match(/function money\(n\)\{[^\n]*\}/) || [''])[0];
    const shortSrc = (html.match(/function shortMoney\(n\)\{[^\n]*\}/) || [''])[0];
    const cardSrc = (html.match(/function simResultCardData[\s\S]*?\n\}/) || [''])[0];
    const simResultCardData = eval('(() => {' + moneySrc + '\n' + shortSrc + '\n' + cardSrc + '\nreturn simResultCardData;})()');
    const early = simResultCardData({ age: 57, endReason: 'early', yearsContributed: 32, crashesHeld: 4 }, 'コツコツ会社員', '🏝️ 自由な島主', 87980000, 68590000);
    ok('早期卒業の住民行・最終資産・ゴースト差', early.residentLine === 'コツコツ会社員（25歳→57歳・早期卒業）' && early.totalText === '8798万円' && early.ghostLine === '積立しなかった自分との差 +1939万円' && early.ghostPositive === true);
    ok('称号・統計行・フッター（販売記事URL）', early.title === '🏝️ 自由な島主' && early.statsLine === '積立を続けた年数 32年 ／ 暴落で売らなかった回数 4回' && early.footerUrl === 'note.com/prime_rabbit105/n/nb863350abfa0');
    const normal = simResultCardData({ age: 60, endReason: 'age60', yearsContributed: 35, crashesHeld: 2 }, '浪費家', '🚶 旅の途中', 5000000, 8000000);
    ok('60歳到達の住民行（早期卒業なし）・負の差', normal.residentLine === '浪費家（25歳→60歳）' && normal.ghostLine === '積立しなかった自分との差 -300万円' && normal.ghostPositive === false);
    const zero = simResultCardData({ age: 60, endReason: 'age60', yearsContributed: 0, crashesHeld: 0 }, '浪費家', '🚶 旅の途中', 1000000, 1000000);
    ok('差ゼロの表示', zero.ghostLine === '積立しなかった自分との差 ¥0' && zero.ghostPositive === true);
    const uri = (html.match(/data:image\/webp;base64,[A-Za-z0-9+/=]+/) || [''])[0];
    ok('ぼねくん画像は単一ファイル内蔵（データURI 60KB以下）', uri.length > 1000 && uri.length <= 60000);
  }
  {
    const dom = load(simSeed((sm) => { sm.phase = 'ended'; sm.endReason = 'early'; sm.age = 57; sm.yearsContributed = 32; sm.crashesHeld = 4; sm.cash = 1000000; sm.invested = 86800000; sm.ghosts[0].cash = 500000; sm.ghosts[0].invested = 68090000; }));
    const d = dom.window.document;
    const root = openSim(d);
    const btn = root.querySelector('[data-sim-action="saveCard"]');
    ok('結果レポートに「結果カードを保存」ボタンがある', !!btn && btn.textContent.includes('結果カードを保存'));
    btn.click();
    await sleep(1600);
    ok('canvas のない環境でも例外なくトーストで知らせる', d.getElementById('toast').textContent.includes('結果カードを作成できませんでした'));
  }

  console.log('[v6.5.0 最高到達ステージ]');
  {
    const seed = { cash: 100000, funds: 0, stocks: 0, target: 45000000, saving: 120000, rate: 5, monthlyExpenses: 200000, sideIncome: 100000, dividendYield: 3.5, materials: 5, coins: 0, buildings: [], completed: [], visits: 1, welcomed: true, assetHistory: [] };
    const dom = load(seed); const w = dom.window, d = w.document, $ = (id) => d.getElementById(id);
    const stored = () => JSON.parse(w.localStorage.getItem('assetIslandSave_v3'));
    const set = (id, v) => { const el = $(id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
    ok('移行直後は現在資産から導出（STAGE 1）', $('stagePill').textContent.includes('STAGE 1') && stored().peakStage === 0);
    set('cashInput', 16000000);
    ok('プレビューでは最高記録は上がらない', stored().peakStage === 0);
    $('saveAssetsBtn').click();
    ok('確定でステージ4到達・peakStage保存', $('stagePill').textContent.includes('STAGE 4') && stored().peakStage === 3);
    set('cashInput', 2000000);
    $('saveAssetsBtn').click();
    ok('資産が下がっても島は最高ステージの姿を維持', $('stagePill').textContent.includes('STAGE 4'));
    const solar = [...d.querySelectorAll('.building')].find((el) => el.textContent.includes('ソーラーファーム'));
    ok('ステージ4建物（ソーラー）は解放されたまま', !!solar && !solar.textContent.includes('🔒'));
    ok('進捗は現在ステージ基準＋維持の注記', Math.abs(parseFloat($('stageProgress').style.width) - 8.333) < 0.1 && $('stageProgressText').textContent.includes('最高到達の姿を維持中'));
  }
  {
    // 旧セーブ移行：履歴の最大が現在より高ければそちらを最高記録にする
    const seed = { cash: 2000000, funds: 0, stocks: 0, target: 45000000, materials: 5, coins: 0, buildings: [], completed: [], visits: 1, welcomed: true, assetHistory: [{ date: '2026-11-01', total: 16000000, cash: 16000000, funds: 0, stocks: 0 }] };
    const dom = load(seed); const d = dom.window.document;
    ok('旧セーブ移行：資産履歴の最大から最高ステージを導出', d.getElementById('stagePill').textContent.includes('STAGE 4'));
  }
  {
    // 初回（セーブなし）は入力例で最高記録を作らない
    const dom = load(); const w = dom.window, d = w.document, $ = (id) => d.getElementById(id);
    const set = (id, v) => { const el = $(id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
    set('cashInput', 1500000); set('fundInput', 9000000); set('stockInput', 2500000); set('targetInput', 45000000);
    $('saveAssetsBtn').click();
    ok('初回は入力例のステージを引き継がない（STAGE 3）', $('stagePill').textContent.includes('STAGE 3'));
  }

  console.log('[v6.5.0 プレビューでは島・建物解放が進まない]');
  {
    const seed = { cash: 1500000, funds: 9000000, stocks: 2500000, target: 45000000, saving: 120000, rate: 5, monthlyExpenses: 200000, sideIncome: 100000, dividendYield: 3.5, materials: 10, coins: 0, buildings: [], completed: [], visits: 1, welcomed: true, peakStage: 2, assetHistory: [] };
    const dom = load(seed); const w = dom.window, d = w.document, $ = (id) => d.getElementById(id);
    const stored = () => JSON.parse(w.localStorage.getItem('assetIslandSave_v3'));
    const set = (id, v) => { const el = $(id); el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
    const islandBefore = $('islandSvg').innerHTML;
    const ambientBefore = $('ambientSvg').innerHTML;
    set('cashInput', 50000000);
    ok('プレビューで資産を増やしても島のステージ表示・景観は変わらない', $('stagePill').textContent.includes('STAGE 3') && $('islandSvg').innerHTML === islandBefore && $('ambientSvg').innerHTML === ambientBefore);
    let solarBtn = d.querySelector('[data-build="solar"]');
    const solarCard = solarBtn.closest('.building');
    ok('プレビュー中は上位建物（ソーラー）が解放されない', solarCard.textContent.includes('🔒') && solarBtn.disabled);
    const materialsBefore = stored().materials;
    solarBtn.disabled = false;
    solarBtn.click();
    ok('プレビュー中に建設を試みても所有・素材消費は起きない', !stored().buildings.includes('solar') && stored().materials === materialsBefore);
    set('cashInput', 1500000);
    ok('プレビューを元に戻しても最高記録は変わらない', $('stagePill').textContent.includes('STAGE 3') && stored().peakStage === 2);
    set('cashInput', 20000000);
    $('saveAssetsBtn').click();
    solarBtn = d.querySelector('[data-build="solar"]');
    ok('確定保存後は島の景観・建物解放・最高記録が更新される', $('stagePill').textContent.includes('STAGE 4') && !solarBtn.closest('.building').textContent.includes('🔒') && !solarBtn.disabled && stored().peakStage === 3);
  }

  console.log('[v6.5.0 インポートのpeakStage]');
  {
    const importSave = async (stateObj) => {
      const dom = load(); const w = dom.window, d = w.document, $ = (id) => d.getElementById(id);
      const f = new w.File([JSON.stringify({ app: 'Asset Island', state: stateObj })], 'save.json', { type: 'application/json' });
      const input = $('importFile');
      Object.defineProperty(input, 'files', { value: [f], configurable: true });
      input.dispatchEvent(new w.Event('change', { bubbles: true }));
      await sleep(400);
      $('confirmImport').click();
      return d;
    };
    const d1 = await importSave({ cash: 100000, funds: 0, stocks: 0, target: 45000000, peakStage: 99 });
    ok('peakStage 99 は 4 に丸められる（STAGE 5表示）', d1.getElementById('stagePill').textContent.includes('STAGE 5'));
    const d2 = await importSave({ cash: 2000000, funds: 0, stocks: 0, target: 45000000, peakStage: 'x', assetHistory: [{ date: '2026-11-01', total: 16000000, cash: 16000000, funds: 0, stocks: 0 }] });
    ok('peakStage 不正値は履歴から導出（STAGE 4表示）', d2.getElementById('stagePill').textContent.includes('STAGE 4'));
  }

  console.log('[v6.5.0 常時アニメーション層]');
  {
    const seed = { cash: 13000000, funds: 0, stocks: 0, target: 45000000, materials: 5, coins: 0, buildings: ['hut'], completed: [], visits: 1, welcomed: true, assetHistory: [{ date: '2026-12-01', total: 13000000, cash: 13000000, funds: 0, stocks: 0 }] };
    const dom = load(seed); const w = dom.window, d = w.document, $ = (id) => d.getElementById(id);
    const amb = $('ambientSvg');
    ok('アニメーション層が存在する', !!amb && amb.classList.contains('ambient-svg'));
    ok('STAGE 3 では住民2人（うち1人はぼねくん）・船1隻', amb.querySelectorAll('.amb-villager').length === 2 && !!amb.querySelector('.amb-villager image') && amb.querySelectorAll('.amb-boat').length === 1);
    ok('雲3つ・鳥2組・小屋の煙3つ', amb.querySelectorAll('.amb-cloud').length === 3 && amb.querySelectorAll('.amb-bird').length === 2 && amb.querySelectorAll('.amb-smoke').length === 3);
    const before = amb.innerHTML;
    const el = $('cashInput'); el.value = 13100000; el.dispatchEvent(new w.Event('input', { bubbles: true }));
    ok('入力プレビューでアニメーション層は作り直されない', amb.innerHTML === before);
    ok('木の揺れが付いている', d.querySelectorAll('#islandSvg .tree-sway').length > 0);
    ok('アニメーション層は島SVGと同じ高さで重なる', html.includes('.ambient-svg{position:absolute;top:0;left:0;width:100%;height:390px') && html.includes('@media(max-width:760px){.ambient-svg{height:310px}}'));
  }

  console.log('[v6.5.0 コイン雨]');
  {
    const seed = { cash: 1000000, funds: 0, stocks: 0, target: 45000000, materials: 5, coins: 0, buildings: [], completed: [], visits: 1, welcomed: true, assetHistory: [] };
    const dom = load(seed); const w = dom.window, d = w.document, $ = (id) => d.getElementById(id);
    const el = $('cashInput'); el.value = 1100000; el.dispatchEvent(new w.Event('input', { bubbles: true }));
    ok('プレビューでは降らない', $('coinRain').children.length === 0);
    $('saveAssetsBtn').click();
    ok('確定保存で資産が増えるとコインが降る', $('coinRain').children.length === 16);
  }
  {
    const seed = { cash: 1000000, funds: 0, stocks: 0, target: 45000000, materials: 5, coins: 0, buildings: [], completed: [], visits: 1, welcomed: true, assetHistory: [] };
    const dom = load(seed); const w = dom.window, d = w.document, $ = (id) => d.getElementById(id);
    const el = $('cashInput'); el.value = 900000; el.dispatchEvent(new w.Event('input', { bubbles: true }));
    $('saveAssetsBtn').click();
    ok('資産が減った保存では降らない', $('coinRain').children.length === 0);
    w.matchMedia = () => ({ matches: true, media: '(prefers-reduced-motion: reduce)', addEventListener() {}, removeEventListener() {} });
    el.value = 1200000; el.dispatchEvent(new w.Event('input', { bubbles: true }));
    $('saveAssetsBtn').click();
    ok('動きを減らす設定では降らない', $('coinRain').children.length === 0);
  }

  console.log(`\n結果: ${pass} パス / ${fail} 失敗`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('テスト実行エラー:', e); process.exit(1); });
