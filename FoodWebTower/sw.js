// 離線快取（PWA）：有網路時一律抓最新版（所以更新後重新整理就是新版），沒網路時用上次存下來的檔案
// 單機可以離線玩；連線對戰仍然需要網路（配對伺服器）
const CACHE = 'fwt-v1';
const CORE = ['./', 'index.html', 'style.css', 'config.js', 'lib/peerjs.min.js', 'lib/qrcode.min.js', 'lib/fonts/huninn.css',
  'data/pond-taoyuan.js', 'data/reef-taoyuan.js', 'web.js', 'game.js', 'bot.js', 'app-core.js', 'net.js', 'sfx.js', 'fx.js',
  'app-dialogs.js', 'export.js', 'editor.js', 'app-render.js', 'app-main.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => {
  // 個別加入：少一個檔案也不要整個安裝失敗
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;   // 只處理本站檔案
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : undefined))));
});
