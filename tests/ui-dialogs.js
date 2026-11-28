// 關鍵物種卡與生態實驗室測試（無頭瀏覽器，不開視窗）：node tests/ui-dialogs.js
const ENV = require('./_env'); const puppeteer = require('puppeteer-core'); const path = require('path');
const assert = require('assert');
const URL = require('url').pathToFileURL(path.join(ENV.ROOT, 'index.html')).href;
const OUT = ENV.out('ui-dialogs');
const frame = pg => pg.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const modalOpen = pg => pg.$eval('#modal', e => !e.classList.contains('hidden'));
const txt = (pg, sel) => pg.$eval(sel, e => e.textContent);

async function noOverflow(pg, label) {
  const r = await pg.evaluate(() => { const b = document.querySelector('.modal-box'); return { sw: b.scrollWidth, cw: b.clientWidth, dw: document.documentElement.scrollWidth, iw: innerWidth }; });
  assert.ok(r.sw <= r.cw + 1, `${label}：對話框內容太寬（${r.sw} > ${r.cw}）`);
  assert.ok(r.dw <= r.iw, `${label}：頁面出現水平捲軸`);
}

(async () => {
  const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: true, args: ['--allow-file-access-from-files'] });
  const errors = [];
  try {
    for (const [name, w, h] of [['desktop', 1000, 900], ['mobile', 375, 812]]) {
      const pg = await b.newPage(); await pg.setViewport({ width: w, height: h, deviceScaleFactor: 1.5 });
      pg.on('pageerror', e => errors.push(name + '：' + e));
      pg.on('console', m => { if (m.type() === 'error') errors.push(name + '：' + m.text()); });
      await pg.goto(URL, { waitUntil: 'networkidle0' });
      await pg.evaluate(() => document.fonts.ready);

      // 玩到塔倒：小明抽翠鳥、小華抽小白鷺
      await pg.evaluate(async () => {
        __app.S.fx = false; __app.localStart(['小明', '小華'], { first: 0 });
        await __app.send({ type: 'remove', species: 'kingfisher' });
        await __app.send({ type: 'remove', species: 'egret' });
      });
      await frame(pg);

      // ── 關鍵物種卡 ──
      assert.ok(await modalOpen(pg), name + '：塔倒後應自動跳出關鍵物種卡');
      assert.strictEqual(await txt(pg, '.ks-name'), '小白鷺');
      assert.strictEqual(await pg.$$eval('.ch-arrow', l => l.length), 3, '連鎖圖 3 波');
      assert.strictEqual(await pg.$$eval('.ch-death', l => l.length), 10, '連鎖圖 10 種');
      const ks = await txt(pg, '#modalBody');
      assert.ok(ks.includes('一口氣帶走 10 種') && ks.includes('門檻是 3 種'), ks);
      assert.ok(ks.includes('只會帶走 0 種') && ks.includes('要看當下還剩下誰'), '開局比較：' + ks);
      assert.ok(ks.includes('失控：吳郭魚'), '第 1 波標出失控物種');
      await noOverflow(pg, name + ' 關鍵物種卡');
      await pg.screenshot({ path: path.join(OUT, `${name}-1-keystone.png`), fullPage: false });

      // ── 生態實驗室：移除實驗 ──
      await pg.click('#modal [data-act="lab"]'); await frame(pg);
      let rows = await pg.$$eval('.bar-row', l => l.map(e => ({ n: e.querySelector('.bar-name').textContent.trim(), v: e.querySelector('.bar-val').textContent, key: e.classList.contains('key'), crit: !!e.querySelector('.bar.crit') })));
      assert.strictEqual(rows.length, 12, '開局 12 種');
      assert.ok(rows[0].n.includes('浮游藻類') && rows[0].v.startsWith('4 種') && rows[0].crit, JSON.stringify(rows[0]));
      assert.ok(rows[1].n.includes('吳郭魚') && rows[1].v.startsWith('3 種') && rows[1].crit, JSON.stringify(rows[1]));
      assert.ok(rows.find(r => r.n.includes('小白鷺')).key, '關鍵物種粗框');
      await noOverflow(pg, name + ' 移除實驗');
      await pg.screenshot({ path: path.join(OUT, `${name}-2-lab-start.png`) });
      await pg.click('#modal [data-when="last"]'); await frame(pg);
      rows = await pg.$$eval('.bar-row', l => l.map(e => ({ n: e.querySelector('.bar-name').textContent.trim(), v: e.querySelector('.bar-val').textContent, crit: !!e.querySelector('.bar.crit') })));
      assert.strictEqual(rows.length, 11, '塔倒前那一刻 11 種');
      assert.ok(rows[0].n.includes('小白鷺') && rows[0].v.startsWith('10 種'), JSON.stringify(rows[0]));
      // 點一列展開會帶走的物種（手機沒有滑鼠懸停）
      await pg.click('.bar-row'); await frame(pg);
      const dead = await pg.$eval('.bar-row .bar-dead', e => e.classList.contains('hidden') ? '' : e.textContent);
      assert.ok(dead.startsWith('會帶走：') && dead.includes('吳郭魚'), '點一列展開：' + dead);
      await pg.screenshot({ path: path.join(OUT, `${name}-3-lab-last.png`) });

      // ── 本局回放、討論題 ──
      await pg.click('#modal [data-tab="replay"]'); await frame(pg);
      assert.strictEqual(await pg.$$eval('.replay li', l => l.length), 2);
      assert.ok((await txt(pg, '.replay')).includes('塔倒了'));
      await pg.click('#modal [data-tab="q"]'); await frame(pg);
      const qs = await pg.$$eval('.qs li', l => l.map(e => e.textContent));
      assert.strictEqual(qs.length, 5, '2 題依本局產生＋3 題固定');
      assert.ok(qs[0].includes('小白鷺') && qs[1].includes('餓死'), qs.join('\n'));
      await noOverflow(pg, name + ' 討論題');
      await pg.screenshot({ path: path.join(OUT, `${name}-4-questions.png`) });

      // ── 關閉與重開 ──
      await pg.click('#modal .modal-x'); await frame(pg);
      assert.ok(!(await modalOpen(pg)), 'X 關閉');
      await pg.click('#banner [data-act="keystone"]'); await frame(pg);
      assert.ok(await modalOpen(pg), '橫幅可以重開關鍵物種卡');
      await pg.keyboard.press('Escape'); await frame(pg);
      assert.ok(!(await modalOpen(pg)), 'Esc 關閉');
      await pg.click('#banner [data-act="lab"]'); await frame(pg);
      assert.ok((await txt(pg, '.dlg-title')).includes('生態實驗室'));
      await pg.click('#modal [data-act="again"]'); await frame(pg);
      assert.ok(!(await modalOpen(pg)) && (await pg.$$eval('.sp.gone', l => l.length)) === 0, '再玩一次');

      // ── 平手 ──
      await pg.evaluate(async () => {
        __app.localStart(['小明', '小華'], { first: 0, rules: { collapseAt: 12 } });
        while (__app.S.state.phase === 'play') await __app.send({ type: 'remove', species: __app.S.state.alive[0] });
      });
      await frame(pg);
      assert.ok(await modalOpen(pg));
      assert.ok((await txt(pg, '#modalBody')).includes('平手'));
      await pg.click('#modal [data-act="lab"]'); await frame(pg);
      assert.strictEqual(await pg.$$eval('.qs li, .bar-row', l => l.length) > 0, true);
      console.log(name + '：通過');
      await pg.close();
    }
  } catch (e) { errors.push(String(e && e.stack || e)); }
  finally { await b.close(); }
  if (errors.length) { console.log('失敗：\n' + errors.join('\n')); process.exit(1); }
  console.log('ui-dialogs.js：全部通過，截圖在 ' + OUT);
})();
