// 測試共用設定：遊戲資料夾、輸出資料夾、Chrome 路徑（可用環境變數覆寫）
const path = require('path'), fs = require('fs');
exports.ROOT = process.env.FW_ROOT || path.join(__dirname, '..', 'FoodWebTower');
exports.CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
exports.out = name => { const d = path.join(__dirname, 'out', name); fs.mkdirSync(d, { recursive: true }); return d; };
// 在 Node 裡載入瀏覽器用的資料檔（data/*.js 會寫到全域 FW_DATA）
exports.loadData = name => {
  global.window = global.window || global;
  require(path.join(exports.ROOT, 'data', name + '.js'));
  return global.FW_DATA[name];
};
