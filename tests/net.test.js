// 連線對戰測試（無頭瀏覽器，不開視窗）：node tests/net.test.js
// 本機 HTTP 伺服器＋4 個獨立瀏覽器環境：房主（王老師）、小明、小華（手機尺寸）、觀戰（投影）
// 需要網路：透過 PeerJS 公共伺服器配對
const ENV = require('./_env');
const puppeteer = require('puppeteer-core');
const http = require('http'), fs = require('fs'), path = require('path');
const assert = require('assert');
const ROOT = ENV.ROOT, OUT = ENV.out('net');
const PORT = 8766;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(PORT);
// 預設測本機伺服器；BASE=https://hmjvaliney.github.io/food-web-tower/ 可以直接測線上網站
const BASE = process.env.BASE || `http://localhost:${PORT}/`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const T = 45000;
const log = (...a) => console.log('  ·', ...a);

(async () => {
  const browser = await puppeteer.launch({ executablePath: ENV.CHROME, headless: true, args: ['--no-first-run', '--mute-audio'] });
  const errors = [];
  const pages = {};
  async function open(name, w, h) {
    const ctx = await browser.createBrowserContext();
    const pg = await ctx.newPage();
    await pg.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    pg.on('dialog', d => d.accept());
    pg.on('pageerror', e => errors.push(`[${name}] ${e.message}`));
    pg.on('console', m => { if (m.type() === 'error' && !/peerjs|PeerJS|WebSocket|ERR_|net::/.test(m.text())) errors.push(`[${name} console] ${m.text()}`); });
    await pg.goto(BASE, { waitUntil: 'networkidle0' });
    pages[name] = pg;
    return pg;
  }
  const st = pg => pg.evaluate(() => { const s = __app.S; return { mode: s.mode, pid: s.myPid, watch: s.watch, busy: s.busy, q: s.queue.length,
    steps: s.state ? s.state.history.length : -1, gid: s.state && s.state.gid, phase: s.state && s.state.phase, cur: s.state && s.state.current, paused: s.state && s.state.paused }; });
  // 等所有人的畫面都追上房主（同一局、同樣步數、動畫播完）
  async function syncAll(label) {
    const h = await st(pages.host);
    for (const [n, pg] of Object.entries(pages)) {
      await pg.waitForFunction((gid, steps, paused) => { const s = __app.S; return s.state && s.state.gid === gid && s.state.history.length === steps && !s.busy && !s.queue.length && !!s.state.paused === paused; },
        { timeout: T }, h.gid, h.steps, !!h.paused).catch(() => { throw new Error(`${label}：${n} 沒有追上房主（${JSON.stringify(h)}）`); });
    }
  }
  const byPid = {};
  try {
    const host = await open('host', 1200, 900);
    // ── 房主建立房間 ──
    await host.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await host.reload({ waitUntil: 'networkidle0' });
    await host.click('.modes [data-mode="net"]');
    await host.type('#netName', '王老師');
    await host.click('#btnCreate');
    await host.waitForFunction(() => /^[A-Z0-9]{4}$/.test(document.getElementById('lobbyCode').textContent) && document.getElementById('netbar').classList.contains('hidden'), { timeout: T });
    const code = await host.$eval('#lobbyCode', e => e.textContent);
    log('房間代碼', code);
    assert.ok(await host.$eval('#qr', e => !!e.querySelector('img, canvas')), '大廳要有 QR Code');

    // ── 兩位學生用連結加入（?room=代碼），一位老師觀戰 ──
    for (const [name, w, h] of [['小明', 1000, 800], ['小華', 390, 844]]) {
      const pg = await open(name, w, h);
      await pg.goto(BASE + '?room=' + code, { waitUntil: 'networkidle0' });
      assert.strictEqual(await pg.$eval('#codeInput', e => e.value), code, '網址帶代碼時自動填好');
      await pg.type('#netName', name);
      await pg.click('#btnJoin');
    }
    const watch = await open('watch', 1280, 800);
    await watch.click('.modes [data-mode="net"]');
    await watch.type('#codeInput', code);
    await watch.click('#btnWatch');
    await host.waitForFunction(() => document.querySelectorAll('#plist li').length === 3 && /觀戰中：1/.test(document.getElementById('lobbyWatchers').textContent), { timeout: T });
    await pages['小華'].waitForFunction(() => document.querySelectorAll('#plist li').length === 3, { timeout: T });
    log('三人進入大廳、一台觀戰');
    assert.ok((await pages['小明'].$eval('#lobbyRules', e => e.textContent)).includes('1/4'), '加入者看得到規則');
    await host.screenshot({ path: path.join(OUT, '1-lobby-host.png') });
    await pages['小華'].screenshot({ path: path.join(OUT, '2-lobby-phone.png') });

    // 房主在大廳改規則：打開提示模式 → 加入者看得到
    await host.click('#setHint');
    await pages['小明'].waitForFunction(() => document.getElementById('lobbyRules').textContent.includes('提示模式開'), { timeout: T });

    // 動畫：玩家關掉（加快），觀戰留著（測試顯示佇列）
    for (const n of ['host', '小明', '小華']) await pages[n].evaluate(() => { __app.S.fx = false; });
    await watch.evaluate(() => { __app.S.fx = true; });

    // ── 開始 ──
    await host.click('#btnLobbyStart');
    for (const pg of Object.values(pages)) await pg.waitForFunction(() => __app.S.state && __app.S.state.phase === 'play', { timeout: T });
    for (const n of ['host', '小明', '小華']) byPid[(await st(pages[n])).pid] = n;
    assert.deepStrictEqual(Object.keys(byPid).sort(), ['0', '1', '2'], '每人一個座位');
    assert.ok((await st(watch)).watch && (await watch.evaluate(() => document.body.classList.contains('proj'))), '觀戰自動投影模式');
    log('座位', JSON.stringify(byPid));

    // ── 不是你的回合：沒有抽掉按鈕；硬送動作會被房主拒絕 ──
    let s0 = await st(host);
    // 挑一位「不是現在輪到」的加入者（房主沒有連到自己的連線，不能用 Net.sendAction 測）
    const other = ['小明', '小華'].find(n => byPid[s0.cur] !== n);
    await pages[other].click('.sp[data-id="snail"]');
    assert.strictEqual(await pages[other].$('#detail [data-act="remove"]'), null, '不是自己的回合不能抽');
    await pages[other].evaluate(() => Net.sendAction({ type: 'remove', species: 'snail' }));
    await pages[other].waitForFunction(() => /還沒輪到你/.test(document.getElementById('toast').textContent), { timeout: T });
    assert.strictEqual((await st(host)).steps, 0, '被拒絕的動作不能改變盤面');

    // ── 打一整局：輪到誰，誰就在自己的畫面上點（挑不會倒的；中途重新整理、暫停）──
    let moves = 0, reloaded = false, paused = false;
    while ((await st(host)).phase === 'play' && moves < 14) {
      const h = await st(host);
      const name = byPid[h.cur], pg = pages[name];
      const pick = await pg.evaluate(() => { const s = __app.S.state; return s.alive.find(id => !Game.preview(s, id).collapsed) || s.alive[0]; });
      await pg.click(`.sp[data-id="${pick}"]`);
      await pg.waitForSelector('#detail [data-act="remove"]', { timeout: T });
      await pg.click('#detail [data-act="remove"]'); await pg.click('#detail [data-act="remove"]');
      await host.waitForFunction(n => __app.S.game.history.length === n, { timeout: T }, h.steps + 1);
      moves++;
      await syncAll(`第 ${moves} 步`);
      log(`第 ${moves} 步：${name} 抽 ${pick}`);

      if (moves === 1 && !reloaded) {
        // 小明重新整理 → 自動回到原座位
        reloaded = true;
        const pid = (await st(pages['小明'])).pid;
        await pages['小明'].reload({ waitUntil: 'networkidle0' });
        await pages['小明'].evaluate(() => { __app.S.fx = false; });
        await pages['小明'].waitForFunction(p => __app.S.myPid === p && __app.S.state && __app.S.state.phase === 'play', { timeout: T }, pid);
        await syncAll('重新整理後');
        log('小明重新整理後回到座位', pid);
      }
      if (moves === 2 && !paused) {
        // 老師暫停 → 大家看到暫停；輪到的人不能抽 → 繼續
        paused = true;
        await host.click('#btnHostMenu'); await host.click('#hostMenu [data-cmd="pause"]');
        await syncAll('暫停');
        const cur = byPid[(await st(host)).cur];
        assert.ok((await pages[cur].$eval('#banner', e => e.textContent)).includes('暫停'), '暫停橫幅');
        await pages[cur].click('.sp[data-id="snail"]').catch(() => {});
        assert.strictEqual(await pages[cur].$('#detail [data-act="remove"]'), null, '暫停時不能抽');
        await watch.screenshot({ path: path.join(OUT, '3-watch-paused.png') });
        await host.click('#btnHostMenu'); await host.click('#hostMenu [data-cmd="resume"]');
        await syncAll('繼續');
        log('暫停／繼續');
      }
    }
    const end = await st(host);
    assert.strictEqual(end.phase, 'gameover', '應該打完整局');
    await syncAll('結束');
    for (const [n, pg] of Object.entries(pages)) assert.ok(await pg.$eval('#modal', e => !e.classList.contains('hidden')), `${n} 應該看到關鍵物種卡`);
    assert.strictEqual(await pages['小明'].$('#banner [data-act="again"]'), null, '加入者沒有「再玩一次」');
    await watch.screenshot({ path: path.join(OUT, '4-watch-keystone.png') });
    await pages['小華'].evaluate(() => Dialogs.close());
    await pages['小華'].screenshot({ path: path.join(OUT, '5-phone-end.png'), fullPage: true });
    log(`整局 ${moves} 步結束`);

    // ── 回大廳 → 房主重新整理（接回房間）→ 大家自動重連 → 再開一局 ──
    await host.evaluate(() => Dialogs.close());
    await host.click('#banner [data-act="again"]');
    for (const pg of Object.values(pages)) await pg.waitForFunction(() => !document.getElementById('lobby').classList.contains('hidden'), { timeout: T });
    log('大家回到大廳');
    await host.reload({ waitUntil: 'networkidle0' });
    await host.waitForFunction(c => __app.S.mode === 'host' && document.getElementById('lobbyCode').textContent === c && document.getElementById('netbar').classList.contains('hidden'), { timeout: 90000 }, code);
    await host.waitForFunction(() => [...document.querySelectorAll('#plist li')].filter(li => /在線/.test(li.textContent)).length === 3, { timeout: 90000 });
    log('房主重新整理後接回房間，兩位學生自動重連');
    for (const n of ['host', '小明', '小華']) await pages[n].evaluate(() => { __app.S.fx = false; });
    await host.click('#btnLobbyStart');
    for (const pg of Object.values(pages)) await pg.waitForFunction(() => __app.S.state && __app.S.state.phase === 'play' && __app.S.state.history.length === 0, { timeout: T });
    log('第二局開始');
  } catch (e) { errors.push(String(e && e.stack || e)); }
  finally { await browser.close(); server.close(); }
  if (errors.length) { console.log('失敗：\n' + errors.join('\n')); process.exit(1); }
  console.log('net.test.js：全部通過，截圖在 ' + OUT);
})();
