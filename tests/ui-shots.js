// 完整截圖組（無頭瀏覽器，不開視窗）：node tests/ui-shots.js
// 首頁、開局、點選物種（提示模式）、連鎖動畫中、關鍵物種卡、生態實驗室 × 桌面／手機
// 輸出到 tests/out/shots/，同時複製一份到專案的 截圖/（只在本機，不進 git）
const ENV = require('./_env'); const puppeteer = require('puppeteer-core');
const path = require('path'), fs = require('fs');
const URL = require('url').pathToFileURL(path.join(ENV.ROOT, 'index.html')).href;
const OUT = ENV.out('shots');
const LOCAL = path.join(__dirname, '..', '截圖');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const frame = pg => pg.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

(async () => {
  fs.mkdirSync(LOCAL, { recursive: true });
  const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: true, args: ['--allow-file-access-from-files'] });
  const errors = [], files = [];
  try {
    for (const [dev, w, h] of [['desktop', 1100, 900], ['mobile', 375, 812]]) {
      const pg = await b.newPage(); await pg.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
      pg.on('pageerror', e => errors.push(dev + '：' + e));
      pg.on('console', m => { if (m.type() === 'error') errors.push(dev + '：' + m.text()); });
      const shot = async (name, full) => {
        const f = path.join(OUT, `${dev}-${name}.png`);
        await pg.screenshot({ path: f, fullPage: !!full });
        fs.copyFileSync(f, path.join(LOCAL, `${dev}-${name}.png`));
        files.push(f);
      };
      await pg.goto(URL, { waitUntil: 'networkidle0' });
      await pg.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
      await pg.reload({ waitUntil: 'networkidle0' });
      await pg.evaluate(() => document.fonts.ready);

      // 1. 首頁（展開設定）
      await pg.evaluate(() => { document.getElementById('settingsBox').open = true; });
      await shot('1-home', true);

      // 2. 開局；3. 點選吳郭魚（提示模式）
      await pg.evaluate(() => { __app.S.fx = true; __app.localStart(['小明', '小華'], { first: 0, hint: true }); });
      await frame(pg);
      await shot('2-start', true);
      await pg.click('.sp[data-id="tilapia"]'); await frame(pg);
      await shot('3-select-hint', true);

      // 4. 連鎖動畫中：小明抽翠鳥、小華抽小白鷺
      await pg.evaluate(async () => { __app.S.fx = false; await __app.send({ type: 'remove', species: 'kingfisher' }); __app.S.fx = true; });
      await pg.click('.sp[data-id="egret"]'); await pg.click('#detail [data-act="remove"]'); await pg.click('#detail [data-act="remove"]');
      await sleep(2600);
      await shot('4-cascade', dev === 'mobile');
      await pg.waitForFunction(() => !__app.S.busy, { timeout: 15000 }); await frame(pg);

      // 5. 關鍵物種卡；6. 生態實驗室
      await shot('5-keystone');
      await pg.click('#modal [data-act="lab"]'); await frame(pg);
      await pg.click('#modal [data-when="last"]'); await frame(pg);
      await shot('6-lab');
      await pg.click('#modal [data-tab="q"]'); await frame(pg);
      await shot('7-questions');
      await pg.close();
    }
  } catch (e) { errors.push(String(e && e.stack || e)); }
  finally { await b.close(); }
  if (errors.length) { console.log('失敗：\n' + errors.join('\n')); process.exit(1); }
  console.log(`ui-shots.js：${files.length} 張截圖在 ${OUT}（也複製到 ${LOCAL}）`);
})();
