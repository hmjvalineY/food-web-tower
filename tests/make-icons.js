// 產生 App 圖示（PWA）：一座由彩色物種方塊疊成的塔，存成 192／512 與可裁切（maskable）的 PNG
// node tests/make-icons.js（無頭瀏覽器，不開視窗）
const ENV = require('./_env');
const puppeteer = require('puppeteer-core'); const path = require('path'), fs = require('fs');
(async () => {
  fs.mkdirSync(path.join(ENV.ROOT, 'icons'), { recursive: true });
  const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: true });
  const pg = await b.newPage();
  for (const [size, mask] of [[512, false], [192, false], [512, true]]) {
    await pg.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
    const u = size / 100;   // 1 單位＝圖示的 1%
    const pad = mask ? 14 : 4;   // 可裁切圖示的內容要縮在中間 80% 安全區
    const s = (100 - pad * 2) / 100;
    const block = (x, y, w, c, b2) => `<div style="position:absolute;left:${(pad + x * s) * u}px;top:${(pad + y * s) * u}px;width:${w * s * u}px;height:${16 * s * u}px;background:${c};border:${1.6 * s * u}px solid ${b2};border-radius:${4 * s * u}px;box-sizing:border-box;box-shadow:0 ${1.2 * s * u}px 0 rgba(0,0,0,.18)"></div>`;
    const html = `<html><body style="margin:0">
      <div style="position:relative;width:${size}px;height:${size}px;border-radius:${mask ? 0 : 22 * u}px;overflow:hidden;background:radial-gradient(circle at 50% 30%,#f3f8f6,#9cc5bf)">
        ${block(38, 14, 24, '#c9dcf2', '#4a7fbf')}
        ${block(24, 34, 24, '#f7cfa8', '#d9822b')}${block(52, 34, 24, '#f7cfa8', '#d9822b')}
        ${block(12, 54, 24, '#f6e7a6', '#c9a227')}${block(38, 54, 24, '#f6e7a6', '#c9a227')}${block(64, 54, 24, '#f6e7a6', '#c9a227')}
        ${block(6, 74, 28, '#cfe8b8', '#6aa84f')}${block(36, 74, 28, '#cfe8b8', '#6aa84f')}${block(66, 74, 28, '#cfe8b8', '#6aa84f')}
      </div></body></html>`;
    await pg.setContent(html);
    const name = mask ? `icon-maskable-${size}.png` : `icon-${size}.png`;
    await pg.screenshot({ path: path.join(ENV.ROOT, 'icons', name), omitBackground: !mask });
    console.log('產生', name);
  }
  await b.close();
})();
