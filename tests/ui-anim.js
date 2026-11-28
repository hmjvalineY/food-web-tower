// 連鎖動畫測試（無頭瀏覽器，不開視窗）：node tests/ui-anim.js
// 檢查：抽出 → 各波死亡 → 爆量 → 塔倒 → 結果，事件順序正確、動畫中不能操作、可以略過、減少動態效果時不播
const ENV = require('./_env'); const puppeteer = require('puppeteer-core'); const path = require('path');
const assert = require('assert');
const URL = require('url').pathToFileURL(path.join(ENV.ROOT, 'index.html')).href;
const OUT = ENV.out('ui-anim');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function removeVia(pg, id) {
  await pg.click(`.sp[data-id="${id}"]`);
  await pg.click('#detail [data-act="remove"]');
  await pg.click('#detail [data-act="remove"]');
}
const animLog = pg => pg.evaluate(() => window.__animLog.slice());
const waitDone = pg => pg.waitForFunction(() => !__app.S.busy, { timeout: 15000 });

(async () => {
  const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: true, args: ['--allow-file-access-from-files'] });
  const errors = [];
  try {
    const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 900, deviceScaleFactor: 1 });
    pg.on('pageerror', e => errors.push(String(e)));
    pg.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await pg.goto(URL, { waitUntil: 'networkidle0' });
    await pg.evaluate(() => { __app.S.fx = true; __app.localStart(['小明', '小華'], { first: 0 }); });

    // 1. 沒有連鎖的一步：抽出 → 「塔還站著」
    await removeVia(pg, 'kingfisher');
    await sleep(150);
    assert.ok(await pg.$eval('.sp[data-id="kingfisher"]', e => e.classList.contains('pulled')), '抽出動畫');
    assert.ok(await pg.evaluate(() => __app.S.busy), '動畫中應鎖住操作');
    // 動畫中按另一個物種不會選取
    await pg.evaluate(() => { __app.S.selected = null; });
    await waitDone(pg);
    assert.deepStrictEqual(await animLog(pg), ['pull:kingfisher', 'done']);
    assert.ok((await pg.$eval('#tbStatus', e => e.textContent)).includes('輪到 小華'));
    assert.strictEqual(await pg.$$eval('#links path.lk', l => l.length), 20, '動畫後重畫連線');

    // 2. 塔倒的一步：三波、吳郭魚等爆量、最後垮下
    await removeVia(pg, 'egret');
    await sleep(1300);
    await pg.screenshot({ path: path.join(OUT, '1-wave1.png') });
    const mid = await pg.evaluate(() => ({
      dying: [...document.querySelectorAll('.sp.dying, .sp.dead')].map(e => e.dataset.id).sort(),
      bubbles: [...document.querySelectorAll('.bubble')].map(e => e.textContent),
      narr: document.querySelector('#detail .narr')?.textContent || '',
    }));
    assert.deepStrictEqual(mid.dying, ['hornwort', 'peri', 'phyto'], '第 1 波：三種生產者');
    assert.ok(mid.bubbles.includes('被吃光') && mid.bubbles.includes('失控爆量'), mid.bubbles.join(','));
    assert.ok(mid.narr.includes('第 1 波') && mid.narr.includes('被失控爆量的吳郭魚吃光'), mid.narr);
    await sleep(2200);
    await pg.screenshot({ path: path.join(OUT, '2-collapse.png') });
    await waitDone(pg);
    const lg = await animLog(pg);
    assert.deepStrictEqual(lg.filter(x => /^(pull|wave|collapse|done)/.test(x)), ['pull:egret', 'wave:1', 'wave:2', 'wave:3', 'collapse', 'done']);
    assert.ok(lg.includes('boom:tilapia') && lg.includes('die:tilapia'), lg.join(','));
    assert.ok(lg.indexOf('die:hornwort') < lg.indexOf('wave:2') && lg.indexOf('die:gambusia') > lg.indexOf('wave:3'), '死亡要在正確的波次');
    const ban = await pg.$eval('#banner', e => e.textContent);
    assert.ok(ban.includes('塔倒了'), ban);
    assert.ok(!(await pg.$eval('#tower', e => e.classList.contains('collapsing'))), '動畫結束要清掉垮下的樣式');
    await pg.screenshot({ path: path.join(OUT, '3-result.png') });

    // 3. 略過：點塔直接跳到結果
    await pg.evaluate(() => __app.localStart(['小明', '小華'], { first: 0 }));
    await removeVia(pg, 'phyto');
    await sleep(200);
    const t0 = Date.now();
    await pg.click('.sp[data-id="snail"]');   // 點塔＝略過
    await waitDone(pg);
    assert.ok(Date.now() - t0 < 600, '略過後應立刻結束');
    assert.strictEqual((await animLog(pg)).slice(-1)[0], 'skipped');
    assert.ok((await pg.$eval('#banner', e => e.textContent)).includes('塔倒了'));
    assert.strictEqual(await pg.evaluate(() => __app.S.selected), null, '略過的那一下不應選取物種');

    // 4. 「略過動畫」按鈕
    await pg.evaluate(() => __app.localStart(['小明', '小華'], { first: 0 }));
    await removeVia(pg, 'phyto');
    await sleep(200);
    await pg.click('#detail [data-act="skip"]');
    await waitDone(pg);
    assert.strictEqual((await animLog(pg)).slice(-1)[0], 'skipped');

    // 5. 系統設定「減少動態效果」→ 不播動畫
    await pg.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await pg.evaluate(() => { __app.S.fx = null; __app.localStart(['小明', '小華'], { first: 0 }); });
    await removeVia(pg, 'kingfisher');
    await waitDone(pg);
    assert.deepStrictEqual(await animLog(pg), ['skip-all']);

    // 6. 動畫中回首頁不會出錯
    await pg.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await pg.evaluate(() => { __app.S.fx = true; __app.localStart(['小明', '小華'], { first: 0 }); });
    await removeVia(pg, 'phyto');
    await sleep(200);
    await pg.click('#btnHome');
    await waitDone(pg);
    assert.ok(!(await pg.$eval('#home', e => e.classList.contains('hidden'))), '應回到首頁');
  } catch (e) { errors.push(String(e && e.stack || e)); }
  finally { await b.close(); }
  if (errors.length) { console.log('失敗：\n' + errors.join('\n')); process.exit(1); }
  console.log('ui-anim.js：全部通過，截圖在 ' + OUT);
})();
