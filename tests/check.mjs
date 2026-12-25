// 練習頁自動檢查。用法：node tests/check.mjs
// 需要：npm install --no-save playwright-core，以及電腦上的 Google Chrome。
// 要檢查哪些頁面、每頁的規則，寫在 tests/pages.json。
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const pages = JSON.parse(readFileSync(path.join(here, 'pages.json'), 'utf8'));

// 在瀏覽器裡執行：看題庫內容，再把每一題實際作答一次
function inPage(cfg) {
  const errs = [], bad = (where, msg) => errs.push(`${where}：${msg}`);
  const uniq = a => new Set(a).size === a.length;
  const body = () => document.getElementById('q-body');
  const title = () => body().querySelector('.feedback h3')?.textContent || '';
  const btn = t => [...body().querySelectorAll('button')].find(b => b.textContent === t);
  const optOrder = () => [...body().querySelectorAll('.opt,.imgopt,.tiles .tile')].map(b => b.dataset.v ?? b.textContent).join('|');
  let count = 0;

  if (TOO_FAST !== cfg.tooFast) bad('設定', `TOO_FAST 是 ${TOO_FAST}，應該是 ${cfg.tooFast}`);
  if (ROUND !== 5) bad('設定', `每回是 ${ROUND} 題，應該是 5 題`);

  const clickTiles = want => {
    for (const w of want) {
      const t = [...body().querySelectorAll('.tiles button')].find(b => !b.disabled && b.textContent === w);
      if (!t) return false;
      t.click();
    }
    btn('確認').click();
    return true;
  };

  // where：題目名稱；render()：重新出這一題；right()／wrong()：答對／答錯的動作（wrong 可省略）
  function play(where, render, right, wrong, stable = true) {
    count++;
    try {
      render();
      if (/undefined|NaN|\[object/.test(body().innerHTML)) bad(where, '畫面出現 undefined 或 NaN');
      if (document.documentElement.scrollWidth > innerWidth) bad(where, '畫面超出 iPad 寬度');
      qStart = 0;
      if (right() === false || title() !== '答對了！') bad(where, `選了正確答案，但結果是「${title() || '沒有反應'}」`);
      if (!wrong) return;
      render();
      const before = optOrder();
      qStart = 0; wrong();
      if (!body().querySelector('.hintcard')) return bad(where, '第一次答錯沒有出現提示');
      if (stable && optOrder() !== before) bad(where, '重試時選項或字卡位置變了');
      qStart = 0; right();
      if (title() !== '訂正成功！') bad(where, `訂正後的結果是「${title() || '沒有反應'}」`);
    } catch (e) { bad(where, `程式錯誤：${e.message}`); }
  }
  const pickOpt = v => { const b = [...body().querySelectorAll('.opt,.imgopt')].find(x => x.dataset.v === String(v)); if (!b) return false; b.click(); };
  const pickOther = v => [...body().querySelectorAll('.opt,.imgopt')].find(x => x.dataset.v !== String(v)).click();
  const paperRight = () => { btn('寫好了，看答案').click(); btn('寫對了').click(); };

  // 太快作答：不算分
  function fastCheck(render, score) {
    render();
    const n = score();
    const b = body().querySelector('.opt,.imgopt'); if (!b) return;
    qStart = Date.now(); b.click();
    if (!body().querySelector('.nudge') || score() !== n) bad('太快作答', '1 秒內作答沒有擋下來');
  }

  if (cfg.type === 'units') {
    for (const [u, U] of Object.entries(UNITS)) {
      const curly = JSON.stringify(U).match(/[A-Za-z][’‘]/);
      if (curly) bad(U.name, '英文裡有彎的撇（’），要改成直的（\'）');
      const modes = [...MODE_KEYS, ...OPT_MODES.filter(m => U.groups[m])];
      for (const m of modes) {
        if (!U.desc[m]) bad(`${U.name}・${m}`, '沒有入口說明');
        const g = U.groups[m];
        if (!g) { bad(`${U.name}・${m}`, '沒有題型配方'); continue; }
        const sum = g.reduce((n, x) => n + x[1], 0);
        if (sum !== 5) bad(`${U.name}・${MODE_INFO[m].name}`, `配方加起來是 ${sum} 題，應該是 5 題`);
        for (const [banks, need, same] of g) {
          if (same) banks.filter(b => (U.banks[b]?.length || 0) < need).forEach(b => bad(U.name, `題庫 ${b} 不夠抽 ${need} 題`));
          const size = banks.reduce((n, b) => n + (U.banks[b]?.length || 0), 0);
          banks.filter(b => !U.banks[b]?.length).forEach(b => bad(U.name, `題庫 ${b} 不存在或是空的`));
          if (size < need) bad(U.name, `題庫 ${banks.join('＋')} 只有 ${size} 題，不夠抽 ${need} 題`);
        }
      }
      for (const [b, items] of Object.entries(U.banks)) items.forEach((it, i) => {
        const where = `${U.name}・${b}[${i}]（${it.a || it.target || it.s || it.text || it.fixed}）`;
        if (!RENDER[it.kind] || !TYPE_LABEL[it.kind]) return bad(where, `沒有「${it.kind}」這種題型`);
        if (!it.tip || !it.tip.trim()) bad(where, '沒有 tip');
        let right, wrong;
        if (it.story) {
          const lines = [...it.tip.matchAll(/第 (\d)(?:[、～](\d))? 行/g)].flatMap(m => [m[1], m[2]]).filter(Boolean).map(Number);
          if (!lines.length || lines.some(n => n < 1 || n > it.story.lines.length)) bad(where, '短文的提示要寫看第幾行，而且那一行要存在');
        }
        if (it.kind === 'fill' || it.kind === 'zhsent') {
          if (it.kind === 'fill' && it.s.split('___').length !== 2) bad(where, '句子要剛好有一個 ___');
          if (!Array.isArray(it.bad) || it.bad.length < 1 || it.bad.length > 2) return bad(where, '干擾選項要有 1～2 個');
          if (!uniq([it.a, ...it.bad])) bad(where, '選項重複');
        }
        if (['zhword', 'listenword', 'picword'].includes(it.kind)) {
          if (!it.pool.includes(it.a)) bad(where, '正確答案不在選項清單裡');
          if (!uniq(it.pool) || it.pool.length < 3) bad(where, '選項清單重複或不到 3 個');
        }
        if (['fill', 'zhsent', 'zhword', 'listenword', 'picword'].includes(it.kind)) { right = () => pickOpt(it.a); wrong = () => pickOther(it.a); }
        if (it.kind === 'picpick') {
          if (it.opts.length !== 3 || !uniq(it.opts.map(x => JSON.stringify(x)))) bad(where, '要有 3 張不同的圖');
          right = () => pickOpt(0); wrong = () => pickOther(0);
        }
        if (it.kind === 'gap') {
          if (!it.blanks.length || !uniq(it.blanks) || it.blanks.some(k => !(k >= 0 && k < it.target.length) || it.target[k] === ' ')) return bad(where, '挖空位置不對');
          if (it.extra.length !== 3) bad(where, '干擾字母要剛好 3 個');
          const good = it.blanks.slice().sort((x, y) => x - y).map(k => it.target[k]);
          const x = it.extra.find(c => c !== good[0]);
          if (x === undefined) bad(where, '干擾字母和正確字母一樣');
          right = () => clickTiles(good);
          wrong = x === undefined ? null : () => clickTiles([x, ...good.slice(1)]);
        }
        if (it.kind === 'order') {
          const w = it.s.split(' '), ex = it.extra || [];
          if (ex.length > 1) bad(where, '陷阱字卡最多 1 張');
          if (ex.some(x => w.includes(x))) bad(where, '陷阱字卡和句子裡的字一樣');
          if (/^[A-Z]/.test(it.s) !== /[.?!]$/.test(it.s)) bad(where, '句首大寫和句尾標點要一起有');
          right = () => clickTiles(w); wrong = () => clickTiles(w.slice(0, -1));
        }
        if (it.kind === 'find') {
          if (!it.toks[it.wrong]) return bad(where, 'wrong 的位置不對');
          const norm = s => s.replace(/\s+([.,?!])/g, '$1');
          if (norm(it.toks.join(' ')) === norm(it.fixed)) bad(where, '題目和正確句子一樣，沒有錯可以找');
          right = () => { body().querySelectorAll('.tok')[it.wrong].click(); };
          wrong = () => { body().querySelectorAll('.tok')[it.wrong ? 0 : 1].click(); };
        }
        if (it.kind === 'paper') {
          if (/^[A-Z].* /.test(it.text) && !/[.?!]$/.test(it.text)) bad(where, '句尾沒有標點');
          right = paperRight;
        }
        play(where, () => {
          cu = u; day = newDay();
          session = { u, mode: 'words', qs: [{ u, b, i, kind: it.kind, banks: [b], seed: 7 }], i: 0, streak: 0, stars: 0 };
          show('quiz'); renderQ();
        }, right, wrong);
      });
      for (const m of modes) for (let k = 0; k < 20; k++) {
        const r = buildRound(u, m, 5);
        if (m === 'read' && !r.every(q => q.b === r[0].b)) { bad(`${U.name}・${m}`, '一回裡出現兩篇短文'); break; }
        if (r.length !== 5 || !uniq(r.map(keyOf))) { bad(`${U.name}・${m}`, '抽出來的一回不是 5 題不重複的題目'); break; }
      }
    }
    fastCheck(() => { const u = Object.keys(UNITS)[0]; cu = u; day = newDay(); startSession('grammar'); const k = session.qs.findIndex(q => q.kind === 'fill'); session.i = Math.max(0, k); renderQ(); }, () => R().length);
  }

  if (cfg.type === 'words') {
    WORDS.forEach((it, i) => {
      const where = `單字 ${it.w}`;
      if (!it.tip) bad(where, '沒有 tip');
      if (!IMG[it.w]) bad(where, '沒有圖片');
      if (!uniq(it.key) || it.key.some(k => !it.w[k])) bad(where, '挖空位置不對');
      if (it.sim.filter(w => w !== it.w && w in IDX).length < 2) bad(where, '易混單字不夠 2 個');
      const good = it.key.slice().sort((a, b) => a - b).map(k => it.w[k]), x = it.ex.find(c => c !== good[0]);
      const acts = {
        pickWord: [() => pickOpt(i), () => pickOther(i)], pickPic: [() => pickOpt(i), () => pickOther(i)],
        spell: [() => clickTiles([...it.w]), () => clickTiles([...it.w].slice(0, -1))],
        gap: [() => clickTiles(good), () => clickTiles([x, ...good.slice(1)])], paper: [paperRight]
      };
      for (const [type, [r, w]] of Object.entries(acts)) play(`${where}・${TYPE_LABEL[type]}`, () => {
        day = newDay(); session = { mode: 'daily', qs: [{ type, params: { i } }], i: 0, streak: 0, stars: 0 };
        show('quiz'); renderQ();
      }, r, w, cfg.stableRetry !== false);
    });
    for (const m of Object.keys(MODES)) if (buildRound(m, 5).length !== 5) bad(MODES[m].name, '一回不是 5 題');
    fastCheck(() => { day = newDay(); startSession('warm'); }, () => R().length);
  }

  if (cfg.type === 'days') {
    if (DAYS.length !== 7) bad('星期', '不是 7 天');
    for (const mode of MODE_KEYS) {
      DAYS.forEach((d, i) => {
        if (!d.tip) bad(d.en, '沒有 tip');
        const aloud = mode === 'aloud';
        play(`${MODES[mode].name}・${d.en}`, () => {
          day = newDay(); session = { mode, qs: [{ mode, d: i, seed: 7 }], i: 0, streak: 0, stars: 0 };
          show('quiz'); renderQ();
        }, aloud ? () => btn('念對了').click() : () => pickOpt(i), aloud ? () => btn('還不會').click() : () => pickOther(i));
      });
      day = newDay();
      if (buildRound(mode).length !== 5) bad(MODES[mode].name, '一回不是 5 題');
    }
    fastCheck(() => { day = newDay(); startSession('pic'); }, () => R().length);
  }
  return { errs, count, stored: Object.keys(localStorage) };
}

const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
let failed = 0;
for (const cfg of pages) {
  const errs = [];
  const file = path.join(root, cfg.file);
  const src = readFileSync(file, 'utf8');
  // 外部資源：原始碼裡不能有網址（SVG 的命名空間除外）
  const urls = [...src.matchAll(/(?:https?:)?\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+[^\s"'`)<]*/gi)].map(m => m[0]).filter(u => !/^(https?:)?\/\/www\.w3\.org\//.test(u));
  if (urls.length) errs.push(`外部資源：${[...new Set(urls)].slice(0, 5).join('、')}`);
  // localStorage：只能用這一頁登記的 key
  const keys = [...new Set([...src.matchAll(/['"`]((?:kid2|wt3)_[A-Za-z0-9_]*)['"`]/g)].map(m => m[1]))];
  const extra = keys.filter(k => !cfg.keys.includes(k)), miss = cfg.keys.filter(k => !keys.includes(k));
  if (extra.length || miss.length) errs.push(`localStorage 名稱不符：多了 [${extra}]，少了 [${miss}]`);

  const page = await (await browser.newContext({ viewport: { width: 820, height: 1180 } })).newPage();
  page.on('pageerror', e => errs.push(`程式錯誤：${e.message}`));
  page.on('request', r => { if (/^(https?|wss?):/.test(r.url())) errs.push(`連到外部：${r.url()}`); });
  await page.goto(pathToFileURL(file).href);
  let count = 0;
  try {
    const res = await page.evaluate(inPage, cfg);
    errs.push(...res.errs); count = res.count;
    const other = res.stored.filter(k => !cfg.keys.includes(k));
    if (other.length) errs.push(`存了沒登記的 localStorage：${other}`);
    if (!count) errs.push('一題都沒有檢查到');
  } catch (e) { errs.push(`檢查中斷：${e.message.split('\n')[0]}`); }
  await page.close();
  if (errs.length) {
    failed++;
    console.log(`✗ ${cfg.name}（${cfg.file}）：${errs.length} 個問題`);
    [...new Set(errs)].slice(0, 40).forEach(e => console.log(`  - ${e}`));
  } else console.log(`✓ ${cfg.name}（${cfg.file}）：${count} 題全部通過`);
}
await browser.close();
process.exit(failed ? 1 : 0);
