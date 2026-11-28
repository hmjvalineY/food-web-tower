// 首頁、設定、電腦玩家、提示模式、存檔測試（無頭瀏覽器，不開視窗）：node tests/ui-home.js
const ENV = require('./_env'); const puppeteer = require('puppeteer-core'); const path = require('path');
const assert = require('assert');
const URL = require('url').pathToFileURL(path.join(ENV.ROOT, 'index.html')).href;
const OUT = ENV.out('ui-home');
const frame = pg => pg.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const visible = (pg, sel) => pg.$eval(sel, e => !e.classList.contains('hidden'));
const rows = pg => pg.$$eval('#players .pl-row', l => l.length);
const st = pg => pg.evaluate(() => __app.S.state && JSON.parse(JSON.stringify(__app.S.state)));
// 等到輪到人類（或遊戲結束）
const waitHuman = pg => pg.waitForFunction(() => { const s = __app.S.state; return s && !__app.S.busy && !__app.S.botTimer && (s.phase === 'gameover' || !s.players[s.current].bot); }, { timeout: 20000 });

(async () => {
  const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: true, args: ['--allow-file-access-from-files'] });
  const errors = [];
  try {
    const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 900, deviceScaleFactor: 1.5 });
    pg.on('pageerror', e => errors.push(String(e)));
    pg.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await pg.goto(URL, { waitUntil: 'networkidle0' });
    await pg.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await pg.reload({ waitUntil: 'networkidle0' });

    // ── 玩家列表 ──
    assert.ok(await visible(pg, '#home'));
    assert.strictEqual(await rows(pg), 2);
    assert.ok(!(await visible(pg, '#btnResume')), '沒有上一局時不顯示「繼續」');
    assert.ok(await pg.$eval('#players .pl-del', e => e.disabled), '只剩 2 位時不能再刪');
    await pg.click('#btnAddPlayer'); await pg.click('#btnAddPlayer');
    assert.strictEqual(await rows(pg), 4);
    assert.ok(await pg.$eval('#btnAddPlayer', e => e.disabled), '最多 4 位');
    await pg.click('#players .pl-row[data-i="3"] .pl-del'); await pg.click('#players .pl-row[data-i="2"] .pl-del');
    assert.strictEqual(await rows(pg), 2);
    // 第 2 位改成困難電腦
    await pg.$eval('#players .pl-row[data-i="1"] .pl-name', e => { e.value = ''; });
    await pg.type('#players .pl-row[data-i="1"] .pl-name', '阿電');
    await pg.select('#players .pl-row[data-i="1"] .pl-type', 'hard');

    // ── 設定 ──
    await pg.click('#settingsBox summary');
    await pg.select('#setFx', 'off');
    await pg.select('#setCollapse', 'a3');
    await pg.click('#setTopDown');   // 關掉由上而下
    await pg.click('#setHint');      // 打開提示
    await pg.screenshot({ path: path.join(OUT, 'desktop-home.png'), fullPage: true });

    await pg.click('#btnStart'); await frame(pg);
    let s = await st(pg);
    assert.deepStrictEqual(s.rules, { collapseShare: null, collapseAt: 3, starveBelow: 0.5, topDown: false });
    assert.strictEqual(s.hint, true);
    assert.deepStrictEqual(s.players, [{ name: '小明', bot: null }, { name: '阿電', bot: 'hard' }]);

    // ── 電腦出手、提示模式 ──
    await waitHuman(pg);
    s = await st(pg);
    const before = s.history.length;
    if (s.phase === 'play') {
      await pg.click('.sp[data-id="phyto"]'); await frame(pg);
      const hint = await pg.$eval('#detail .hint-box', e => e.textContent);
      assert.ok(hint.includes('會帶走') && hint.includes('門檻 3 種'), hint);
      await pg.screenshot({ path: path.join(OUT, 'desktop-hint.png'), fullPage: true });
      // 挑一個不會倒的抽掉
      const safe = await pg.evaluate(() => __app.S.state.alive.find(id => !Game.preview(__app.S.state, id).collapsed));
      await pg.click(`.sp[data-id="${safe}"]`); await frame(pg);
      await pg.click('#detail [data-act="remove"]'); await pg.click('#detail [data-act="remove"]');
      await waitHuman(pg);
      s = await st(pg);
      assert.ok(s.phase === 'gameover' || s.history.length === before + 2, '人類一步、電腦自動回一步');
      assert.ok(s.history.slice(before).some(m => m.player === 1), '電腦有出手');
    }

    // ── 重新整理不掉局 ──
    const n = s.history.length;
    await pg.reload({ waitUntil: 'networkidle0' }); await frame(pg);
    assert.ok(await visible(pg, '#game'), '重新整理後應直接回到遊戲');
    assert.strictEqual((await st(pg)).history.length, n);
    // 設定與玩家名單有記住
    await pg.click('#btnHome'); await frame(pg);
    assert.strictEqual(await pg.$eval('#setCollapse', e => e.value), 'a3');
    assert.strictEqual(await pg.$eval('#setTopDown', e => e.checked), false);
    assert.strictEqual(await pg.$eval('#players .pl-row[data-i="1"] .pl-type', e => e.value), 'hard');
    assert.strictEqual(await pg.$eval('#players .pl-row[data-i="1"] .pl-name', e => e.value), '阿電');
    // 回首頁後重新整理停在首頁，但可以「繼續上一局」
    await pg.reload({ waitUntil: 'networkidle0' }); await frame(pg);
    assert.ok(await visible(pg, '#home'), '回首頁後重新整理應停在首頁');
    if ((await st(pg)) === null && s.phase === 'play') {
      assert.ok(await visible(pg, '#btnResume'), '應顯示「繼續上一局」');
      await pg.click('#btnResume'); await frame(pg);
      assert.strictEqual((await st(pg)).history.length, n, '繼續上一局');
    }

    // ── 恢復預設值 ──
    await pg.evaluate(() => __app.goHome());
    await pg.evaluate(() => { document.getElementById('settingsBox').open = true; });
    await pg.click('#btnResetSettings'); await frame(pg);
    assert.strictEqual(await pg.$eval('#setCollapse', e => e.value), 's0.25');
    assert.strictEqual(await pg.$eval('#setTopDown', e => e.checked), true);

    // ── 電腦對電腦：自己打完，跳出關鍵物種卡 ──
    await pg.evaluate(() => { __app.S.fx = false; __app.localStart([{ name: '甲', bot: 'easy' }, { name: '乙', bot: 'hard' }]); });
    await pg.waitForFunction(() => __app.S.state.phase === 'gameover' && !__app.S.busy, { timeout: 30000 });
    assert.ok(await visible(pg, '#modal'), '電腦對打結束也要跳出卡片');

    // ── 手機版首頁 ──
    const m = await b.newPage(); await m.setViewport({ width: 375, height: 812, deviceScaleFactor: 1.5 });
    m.on('pageerror', e => errors.push('mobile：' + e));
    await m.goto(URL, { waitUntil: 'networkidle0' });
    await m.click('#btnAddPlayer');
    await m.click('#settingsBox summary'); await frame(m);
    const ov = await m.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(ov <= 0, `手機首頁出現水平捲軸（多 ${ov}px）`);
    const nameW = await m.$eval('#players .pl-name', e => e.getBoundingClientRect().width);
    assert.ok(nameW >= 80, `手機上名字欄太窄（${nameW}px）`);
    await m.screenshot({ path: path.join(OUT, 'mobile-home.png'), fullPage: true });
  } catch (e) { errors.push(String(e && e.stack || e)); }
  finally { await b.close(); }
  if (errors.length) { console.log('失敗：\n' + errors.join('\n')); process.exit(1); }
  console.log('ui-home.js：全部通過，截圖在 ' + OUT);
})();
