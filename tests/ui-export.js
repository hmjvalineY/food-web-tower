// 對局紀錄匯出測試（無頭瀏覽器，不開視窗）：node tests/ui-export.js
// 在「生態實驗室 → 本局回放」按下載，檢查兩個 CSV 的內容
const ENV = require('./_env'); const puppeteer = require('puppeteer-core');
const path = require('path'), fs = require('fs');
const assert = require('assert');
const URL = require('url').pathToFileURL(path.join(ENV.ROOT, 'index.html')).href;
const OUT = ENV.out('ui-export');
const frame = pg => pg.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
// 簡單的 CSV 解析（處理引號）
function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  return rows;
}
async function waitFile(dir, prefix) {
  for (let i = 0; i < 50; i++) {
    const f = fs.readdirSync(dir).find(n => n.includes(prefix) && n.endsWith('.csv'));
    if (f) return path.join(dir, f);
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('沒有下載到 ' + prefix);
}

(async () => {
  for (const f of fs.readdirSync(OUT)) fs.unlinkSync(path.join(OUT, f));
  const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: true, args: ['--allow-file-access-from-files'] });
  const errors = [];
  try {
    const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 900 });
    pg.on('pageerror', e => errors.push(String(e)));
    const cdp = await pg.createCDPSession();
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: OUT });
    await pg.goto(URL, { waitUntil: 'networkidle0' });
    await pg.evaluate(async () => {
      __app.S.fx = false; __app.localStart(['小明', '小華'], { first: 0 });
      await __app.send({ type: 'remove', species: 'kingfisher' });
      await __app.send({ type: 'remove', species: 'egret' });
    });
    await frame(pg);
    await pg.click('#modal [data-act="lab"]'); await frame(pg);
    await pg.click('#modal [data-tab="replay"]'); await frame(pg);
    await pg.click('#modal [data-act="csv-moves"]');
    const fm = await waitFile(OUT, '每一步');
    await pg.click('#modal [data-act="csv-species"]');
    const fs2 = await waitFile(OUT, '物種表');

    const rawM = fs.readFileSync(fm, 'utf8');
    assert.ok(rawM.startsWith('﻿'), '要有 BOM，Excel 才不會亂碼');
    const M = parseCSV(rawM.slice(1));
    assert.deepStrictEqual(M[0], ['生態系', '步數', '玩家', '抽掉的物種', '抽之前剩幾種', '這一步的門檻', '帶走幾種', '塔倒', '連鎖過程', '失控的物種']);
    assert.strictEqual(M.length, 3, '標題＋2 步');
    assert.deepStrictEqual(M[1].slice(0, 8), ['桃園埤塘', '1', '小明', '翠鳥', '12', '3', '0', '否']);
    assert.deepStrictEqual(M[2].slice(0, 8), ['桃園埤塘', '2', '小華', '小白鷺', '11', '3', '10', '是']);
    assert.ok(M[2][8].startsWith('第1波：浮游藻類（被失控的吳郭魚吃光）') && M[2][8].includes('｜第3波：'), M[2][8]);
    assert.strictEqual(M[2][9], '吳郭魚、大肚魚、蜻蜓水蠆');

    const S2 = parseCSV(fs.readFileSync(fs2, 'utf8').slice(1));
    assert.strictEqual(S2.length, 13, '標題＋12 種');
    const row = name => S2.find(r => r[0] === name);
    assert.deepStrictEqual(row('翠鳥').slice(6, 8), ['被抽掉', '1']);
    assert.deepStrictEqual(row('吳郭魚').slice(6, 9), ['餓死', '2', '3']);
    assert.strictEqual(row('金魚藻')[6], '被吃光');
    assert.strictEqual(row('浮游藻類')[10], '4', '開局單獨抽掉浮游藻類會帶走 4 種');
    assert.strictEqual(row('吳郭魚')[3], '外來');
    console.log('下載：' + path.basename(fm) + '、' + path.basename(fs2));
  } catch (e) { errors.push(String(e && e.stack || e)); }
  finally { await b.close(); }
  if (errors.length) { console.log('失敗：\n' + errors.join('\n')); process.exit(1); }
  console.log('ui-export.js：全部通過');
})();
