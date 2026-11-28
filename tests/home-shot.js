// 首頁截圖（無頭瀏覽器，不開視窗）：檢查字型有載入、沒有 console 錯誤
const ENV = require('./_env'); const puppeteer = require('puppeteer-core'); const path = require('path');
(async () => {
  const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: true, args: ['--allow-file-access-from-files'] });
  const errors = [];
  try {
    for (const [name, w, h] of [['desktop', 1100, 800], ['mobile', 375, 812]]) {
      const pg = await b.newPage(); await pg.setViewport({ width: w, height: h, deviceScaleFactor: 1.5 });
      pg.on('pageerror', e => errors.push(String(e)));
      pg.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
      await pg.goto(require('url').pathToFileURL(path.join(ENV.ROOT, 'index.html')).href, { waitUntil: 'networkidle0' });
      await pg.evaluate(() => document.fonts.ready);
      const font = await pg.evaluate(() => document.fonts.check('16px Huninn', '食物網疊疊樂'));
      if (!font) errors.push(name + '：粉圓字型沒有載入');
      const file = path.join(ENV.out('home'), name + '.png');
      await pg.screenshot({ path: file, fullPage: true });
      console.log('截圖', file);
    }
  } finally { await b.close(); }
  if (errors.length) { console.log('失敗：\n' + errors.join('\n')); process.exit(1); }
  console.log('首頁正常，字型已載入');
})();
