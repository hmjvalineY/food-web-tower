// 音效與安裝成 App（無頭瀏覽器，不開視窗）：node tests/pwa-sfx.js
// 1. 音效：開著時抽出／連鎖／塔倒都有聲音，關掉就沒有；開關會記住
// 2. PWA：localhost 上讀得到 App 設定檔、離線快取註冊成功；斷網後重新整理仍能開啟並開始單機
const ENV = require('./_env');
const puppeteer = require('puppeteer-core'); const path = require('path'), http = require('http'), fs = require('fs');
const assert = require('assert');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const PORT = 8772;
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(ENV.ROOT, p);
  if (!f.startsWith(ENV.ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(f).pipe(res);
}).listen(PORT);
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  try {
    const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
    pg.on('pageerror', e => errors.push(e.message));
    await pg.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle0' });

    // ── 音效 ──
    const play = async () => pg.evaluate(async () => {
      window.__sfxLog = [];
      __app.S.fx = true; __app.localStart(['小明', '小華'], { first: 0 });
      await __app.send({ type: 'remove', species: 'kingfisher' });
      await __app.send({ type: 'remove', species: 'egret' });
      return window.__sfxLog.slice();
    });
    let log = await play();
    assert.deepStrictEqual(log.filter(x => x !== 'boom'), ['pull', 'safe', 'pull', 'wave', 'wave', 'wave', 'collapse'], '音效順序：' + log.join(','));
    assert.ok(log.includes('boom'), '失控要有音效');
    await pg.evaluate(() => __app.goHome());
    await pg.evaluate(() => { document.getElementById('settingsBox').open = true; });
    await pg.click('#setSfx');   // 關掉
    log = await play();
    assert.deepStrictEqual(log, [], '音效關掉就沒有聲音');
    assert.strictEqual(await pg.evaluate(() => localStorage.getItem('fwt-sfx')), 'false', '音效開關要記住');
    assert.strictEqual(await pg.$eval('#btnSfx', e => e.textContent), '🔇');
    await pg.evaluate(() => Dialogs.close());   // 塔倒後的關鍵物種卡蓋住頂列
    await pg.click('#btnSfx');   // 頂列按鈕打開
    assert.strictEqual(await pg.evaluate(() => Sfx.isOn()), true);
    // 對電腦時，電腦下完輪到你要響一聲
    const turn = await pg.evaluate(async () => {
      window.__sfxLog = []; __app.S.fx = false;
      __app.localStart([{ name: '小明', bot: null }, { name: '電腦', bot: 'easy' }], { first: 1 });
      await new Promise(r => { const t = setInterval(() => { if (__app.S.state.current === 0 && __app.S.state.history.length === 1 && !__app.S.busy) { clearInterval(t); r(); } }, 50); });
      return window.__sfxLog.slice();
    });
    assert.ok(turn.includes('turn'), '輪到你要響：' + turn.join(','));
    console.log('音效：通過');

    // ── PWA ──
    await pg.evaluate(() => __app.goHome());
    await pg.evaluate(() => navigator.serviceWorker.ready);
    await sleep(800);
    const cdp = await pg.createCDPSession();
    const man = await cdp.send('Page.getAppManifest');
    assert.deepStrictEqual(man.errors, [], 'App 設定檔錯誤：' + JSON.stringify(man.errors));
    assert.strictEqual(JSON.parse(man.data).name, '食物網疊疊樂');
    await pg.reload({ waitUntil: 'networkidle0' });   // 讓所有檔案都進快取
    await pg.setOfflineMode(true);
    await pg.reload({ waitUntil: 'domcontentloaded' }); await sleep(800);
    const r = await pg.evaluate(() => ({ home: !document.getElementById('home').classList.contains('hidden'), Game: typeof Game, Bot: typeof Bot, webs: Webs.list().length }));
    assert.ok(r.home && r.Game === 'object' && r.Bot === 'object' && r.webs >= 2, '斷網重新整理：' + JSON.stringify(r));
    await pg.click('#btnStart'); await sleep(300);
    assert.strictEqual(await pg.evaluate(() => __app.S.state && __app.S.state.phase), 'play', '斷網也能開始單機');
    console.log('安裝成 App：通過');
  } catch (e) { errors.push(String(e && e.stack || e)); }
  finally { await b.close(); server.close(); }
  if (errors.length) { console.log('失敗：\n' + errors.join('\n')); process.exit(1); }
  console.log('pwa-sfx.js：全部通過');
})();
