// 塔與連線畫面測試（無頭瀏覽器，不開視窗）：node tests/ui-tower.js
// 截圖：tests/out/ui-tower/
const ENV = require('./_env'); const puppeteer = require('puppeteer-core'); const path = require('path');
const assert = require('assert');
const URL = require('url').pathToFileURL(path.join(ENV.ROOT, 'index.html')).href;
const OUT = ENV.out('ui-tower');

async function checkLayout(pg, label) {
  const r = await pg.evaluate(() => {
    const boxes = [...document.querySelectorAll('#rows .sp')].map(e => { const r = e.getBoundingClientRect(); return { id: e.dataset.id, l: r.left, r: r.right, t: r.top, b: r.bottom }; });
    const overlap = [];
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1) overlap.push(a.id + '/' + b.id);
    }
    const nmCut = [...document.querySelectorAll('#rows .sp .nm')].filter(n => n.scrollWidth > n.parentElement.clientWidth + 1).map(n => n.textContent);
    return { n: boxes.length, overlap, nmCut, sw: document.documentElement.scrollWidth, iw: window.innerWidth };
  });
  assert.strictEqual(r.n, 12, label + '：方塊數');
  assert.deepStrictEqual(r.overlap, [], label + '：方塊重疊');
  assert.deepStrictEqual(r.nmCut, [], label + '：名稱被截斷');
  assert.ok(r.sw <= r.iw, `${label}：頁面出現水平捲軸（${r.sw} > ${r.iw}）`);
}
const countLinks = pg => pg.evaluate(() => ({
  all: document.querySelectorAll('#links path.lk').length,
  eat: document.querySelectorAll('#links path.lk.eat').length,
  eaten: document.querySelectorAll('#links path.lk.eaten').length,
}));
const frame = pg => pg.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

(async () => {
  const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: true, args: ['--allow-file-access-from-files'] });
  const errors = [];
  try {
    for (const [name, w, h] of [['desktop', 1100, 900], ['mobile', 375, 812]]) {
      const pg = await b.newPage(); await pg.setViewport({ width: w, height: h, deviceScaleFactor: 1.5 });
      pg.on('pageerror', e => errors.push(name + '：' + e));
      pg.on('console', m => { if (m.type() === 'error') errors.push(name + '：' + m.text()); });
      await pg.goto(URL, { waitUntil: 'networkidle0' });
      await pg.evaluate(() => document.fonts.ready);

      // 從首頁按「開始」
      await pg.click('#btnStart'); await frame(pg);
      assert.ok(await pg.$eval('#home', e => e.classList.contains('hidden')), '按開始後應離開首頁');
      // 改用固定先手，方便檢查；這個測試只看畫面結果，關掉動畫（動畫在 ui-anim.js 測）
      await pg.evaluate(() => { __app.S.fx = false; __app.localStart(['小明', '小華'], { first: 0 }); }); await frame(pg);
      await checkLayout(pg, name);
      assert.strictEqual((await countLinks(pg)).all, 24, name + '：食性連線應有 24 條');
      const status = await pg.$eval('#tbStatus', e => e.textContent);
      assert.ok(status.includes('輪到 小明') && status.includes('這一步帶走 3 種就會倒'), status);
      await pg.screenshot({ path: path.join(OUT, `${name}-1-start.png`), fullPage: true });

      // 點吳郭魚：吃 6 種（綠）、被 2 種吃（紅）
      await pg.click('.sp[data-id="tilapia"]'); await frame(pg);
      const lk = await countLinks(pg);
      assert.deepStrictEqual([lk.eat, lk.eaten], [6, 2], name + '：吳郭魚的連線');
      const det = await pg.$eval('#detail', e => e.textContent);
      assert.ok(det.includes('外來種') && det.includes('浮游藻類') && det.includes('小白鷺'), det);
      await pg.screenshot({ path: path.join(OUT, `${name}-2-select.png`), fullPage: true });

      // 抽翠鳥：要按兩次
      await pg.click('.sp[data-id="kingfisher"]'); await frame(pg);
      await pg.click('#detail [data-act="remove"]'); await frame(pg);
      assert.ok((await pg.$eval('#detail [data-act="remove"]', e => e.textContent)).includes('再按一次'), '第一次按應變成確認');
      await pg.click('#detail [data-act="remove"]'); await frame(pg);
      assert.ok(await pg.$eval('.sp[data-id="kingfisher"]', e => e.classList.contains('gone')), '翠鳥應變成空位');
      assert.ok((await pg.$eval('#tbStatus', e => e.textContent)).includes('輪到 小華'));
      assert.strictEqual((await countLinks(pg)).all, 21, name + '：抽掉翠鳥後剩 21 條連線');

      // 小華抽小白鷺 → 塔倒
      await pg.click('.sp[data-id="egret"]'); await frame(pg);
      await pg.click('#detail [data-act="remove"]'); await pg.click('#detail [data-act="remove"]'); await frame(pg);
      const ban = await pg.$eval('#banner', e => e.classList.contains('hidden') ? '' : e.textContent);
      assert.ok(ban.includes('塔倒了') && ban.includes('關鍵物種'), '應出現塔倒橫幅：' + ban);
      assert.strictEqual(await pg.$$eval('.sp.gone', l => l.length), 12);
      // 塔倒後會跳出關鍵物種卡（ui-dialogs.js 詳測），先關掉看盤面
      assert.ok(!(await pg.$eval('#modal', e => e.classList.contains('hidden'))), '塔倒應跳出關鍵物種卡');
      await pg.click('#modal .modal-x'); await frame(pg);
      await pg.click('.sp[data-id="tilapia"]'); await frame(pg);
      assert.ok((await pg.$eval('#detail', e => e.textContent)).includes('吳郭魚：食物全部消失 → 餓死'), '死因說明');
      await pg.screenshot({ path: path.join(OUT, `${name}-3-collapse.png`), fullPage: true });

      // 再玩一次
      await pg.click('#banner [data-act="again"]'); await frame(pg);
      assert.strictEqual(await pg.$$eval('.sp.gone', l => l.length), 0, '再玩一次應重新開始');

      // 藻礁：第二層有 5 種，方塊要縮小但不重疊、名稱不截斷
      await pg.evaluate(() => __app.localStart(['小明', '小華'], { first: 0, data: FW_DATA['reef-taoyuan'] })); await frame(pg);
      await checkLayout(pg, name + ' 藻礁');
      assert.deepStrictEqual(await pg.$$eval('#rows .row', l => l.map(r => r.children.length)), [1, 2, 5, 4], name + '：藻礁塔形');
      await pg.click('.sp[data-id="plankton"]'); await frame(pg);
      assert.ok((await pg.$eval('#detail', e => e.textContent)).includes('由外界不斷補充'), '浮游植物標示吃不完');
      await pg.screenshot({ path: path.join(OUT, `${name}-4-reef.png`), fullPage: true });
      console.log(name + '：通過');
      await pg.close();
    }
  } catch (e) { errors.push(String(e && e.stack || e)); }
  finally { await b.close(); }
  if (errors.length) { console.log('失敗：\n' + errors.join('\n')); process.exit(1); }
  console.log('ui-tower.js：全部通過，截圖在 ' + OUT);
})();
