// 自訂食物網編輯器測試（無頭瀏覽器，不開視窗）：node tests/ui-editor.js
// 從零做一座 6 種的塔 → 改名、加物種、設定食性 → 循環會被擋下 → 試算 → 匯出、刪除、匯入 → 拿來玩
const ENV = require('./_env'); const puppeteer = require('puppeteer-core');
const path = require('path'), fs = require('fs');
const assert = require('assert');
const URL = require('url').pathToFileURL(path.join(ENV.ROOT, 'index.html')).href;
const OUT = ENV.out('ui-editor');
const frame = pg => pg.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const txt = (pg, sel) => pg.$eval(sel, e => e.textContent);
const custom = pg => pg.evaluate(() => JSON.parse(localStorage.getItem('fwt-custom') || '[]'));

(async () => {
  for (const f of fs.readdirSync(OUT)) fs.unlinkSync(path.join(OUT, f));
  const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: true, args: ['--allow-file-access-from-files'] });
  const errors = [];
  try {
    const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900, deviceScaleFactor: 1.5 });
    pg.on('pageerror', e => errors.push(String(e)));
    pg.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    pg.on('dialog', d => d.accept());
    const cdp = await pg.createCDPSession();
    await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: OUT });
    await pg.goto(URL, { waitUntil: 'networkidle0' });
    await pg.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await pg.reload({ waitUntil: 'networkidle0' });

    // ── 打開編輯器、新的空白 ──
    await pg.click('#btnEditor'); await frame(pg);
    assert.ok(!(await pg.$eval('#editor', e => e.classList.contains('hidden'))), '進入編輯器');
    assert.ok((await txt(pg, '#edBody')).includes('還沒有自訂的塔'));
    await pg.click('#edNew'); await frame(pg);
    assert.strictEqual(await pg.$$eval('.ed-sp', l => l.length), 4, '空白的塔有 4 種');
    assert.ok((await txt(pg, '.ed-check')).includes('沒有問題'), await txt(pg, '.ed-check'));

    // ── 改名：連續打字，游標不能跳掉 ──
    await pg.click('#edTitle', { clickCount: 3 });
    await pg.type('#edTitle', '校園水池');
    assert.strictEqual(await pg.$eval('#edTitle', e => e.value), '校園水池');
    assert.strictEqual((await custom(pg))[0].title, '校園水池', '自動存檔');
    assert.ok((await pg.$eval('#edPick', e => e.selectedOptions[0].textContent)).includes('校園水池'));

    // ── 加兩種物種、取名、設定食性 ──
    for (const name of ['水蘊草', '螺']) {
      await pg.click('#edAddSp'); await frame(pg);
      await pg.$eval('#edBody [data-f="name"]', e => { e.value = ''; });
      await pg.type('#edBody [data-f="name"]', name);
    }
    assert.strictEqual(await pg.$$eval('.ed-sp', l => l.length), 6);
    // 螺（s6）吃水蘊草（s5）、也吃生產者（s1）；植食者（s2）也吃水蘊草；肉食者（s3）也吃螺
    await pg.click('[data-sel="s6"]'); await pg.click('[data-eat="s5"]'); await pg.click('[data-eat="s1"]');
    await pg.click('[data-sel="s2"]'); await pg.click('[data-eat="s5"]');
    await pg.click('[data-sel="s3"]'); await pg.click('[data-eat="s6"]');
    let d = (await custom(pg))[0];
    assert.deepStrictEqual(d.species.find(s => s.id === 's6').eats.sort(), ['s1', 's5']);
    assert.deepStrictEqual(d.species.find(s => s.id === 's3').eats.sort(), ['s2', 's6']);

    // ── 循環：生產者吃頂端 → 擋下、不能玩；取消後恢復 ──
    await pg.click('[data-sel="s1"]'); await pg.click('[data-eat="s4"]'); await frame(pg);
    assert.ok((await txt(pg, '.ed-check')).includes('循環'), '要提示循環');
    assert.ok(await pg.$eval('#edPlay', e => e.disabled), '有錯誤時不能玩');
    await pg.click('[data-eat="s4"]'); await frame(pg);
    assert.ok(!(await pg.$eval('#edPlay', e => e.disabled)));
    // 預覽：塔形與開局單獨抽掉
    assert.ok((await txt(pg, '.ed-tower')).includes('生產者'));
    assert.strictEqual(await pg.$$eval('.ed-table > div', l => l.length), 6);

    // ── 試算平衡 ──
    await pg.click('#edSim');
    await pg.waitForSelector('.ed-sim', { timeout: 60000 });
    assert.ok(/平均 [\d.]+ 步/.test(await txt(pg, '.ed-sim')), await txt(pg, '.ed-sim'));
    await pg.screenshot({ path: path.join(OUT, 'desktop-editor.png'), fullPage: true });

    // ── 匯出 → 刪除 → 匯入 ──
    await pg.click('#edExport');
    let file = null;
    for (let i = 0; i < 50 && !file; i++) { file = fs.readdirSync(OUT).find(n => n.endsWith('.json')); await new Promise(r => setTimeout(r, 100)); }
    assert.ok(file, '要下載 JSON');
    const exported = JSON.parse(fs.readFileSync(path.join(OUT, file), 'utf8'));
    assert.strictEqual(exported.title, '校園水池'); assert.strictEqual(exported.species.length, 6);
    await pg.click('#edDelete'); await frame(pg);
    assert.strictEqual((await custom(pg)).length, 0, '刪除');
    const input = await pg.$('#edImport');
    await input.uploadFile(path.join(OUT, file));
    await pg.waitForFunction(() => JSON.parse(localStorage.getItem('fwt-custom') || '[]').length === 1, { timeout: 5000 });
    d = (await custom(pg))[0];
    assert.strictEqual(d.title, '校園水池');
    assert.deepStrictEqual(d.species.map(s => [s.name, s.eats.slice().sort()]), exported.species.map(s => [s.name, s.eats.slice().sort()]), '匯入後內容相同');

    // ── 壞掉的檔案：不能匯入、不會出錯 ──
    fs.writeFileSync(path.join(OUT, 'bad.json'), '{ 這不是 JSON');
    await input.uploadFile(path.join(OUT, 'bad.json'));
    await pg.waitForFunction(() => /無法匯入/.test(document.getElementById('toast').textContent), { timeout: 5000 });

    // ── 拿來玩 ──
    await pg.click('#edPlay'); await frame(pg);
    assert.ok(!(await pg.$eval('#home', e => e.classList.contains('hidden'))), '回到首頁');
    assert.strictEqual(await pg.$eval('#setWeb', e => e.selectedOptions[0].textContent).then(t => t.includes('校園水池') && t.includes('自訂')), true);
    await pg.evaluate(() => { __app.S.fx = false; });
    await pg.click('#btnStart'); await frame(pg);
    const s = await pg.evaluate(() => ({ title: __app.S.state.data.title, n: __app.S.state.alive.length }));
    assert.deepStrictEqual(s, { title: '校園水池', n: 6 });
    assert.strictEqual(await pg.$$eval('#rows .sp', l => l.length), 6);
    await pg.evaluate(async () => { const st = __app.S.state; await __app.send({ type: 'remove', species: st.alive[st.alive.length - 1] }); });
    assert.strictEqual(await pg.evaluate(() => __app.S.state.history.length), 1, '可以玩');

    // ── 從內建的塔複製 ──
    await pg.evaluate(() => __app.goHome());
    await pg.click('#btnEditor'); await frame(pg);
    await pg.select('#edCopyFrom', 'reef-taoyuan');
    await pg.click('#edCopy'); await frame(pg);
    assert.strictEqual((await custom(pg)).length, 2);
    assert.ok((await pg.$eval('#edTitle', e => e.value)).includes('桃園藻礁（複製）'));
    assert.strictEqual(await pg.$$eval('.ed-sp', l => l.length), 12);

    // ── 手機版不超出寬度 ──
    const m = await b.newPage(); await m.setViewport({ width: 375, height: 812, deviceScaleFactor: 1.5 });
    m.on('pageerror', e => errors.push('mobile：' + e));
    await m.goto(URL, { waitUntil: 'networkidle0' });
    await m.click('#btnEditor'); await frame(m);
    const ov = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(ov <= 0, `手機編輯器出現水平捲軸（多 ${ov}px）`);
    await m.screenshot({ path: path.join(OUT, 'mobile-editor.png'), fullPage: true });
  } catch (e) { errors.push(String(e && e.stack || e)); }
  finally { await b.close(); }
  if (errors.length) { console.log('失敗：\n' + errors.join('\n')); process.exit(1); }
  console.log('ui-editor.js：全部通過，截圖在 ' + OUT);
})();
