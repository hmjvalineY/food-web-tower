// 一次跑全部測試：node tests/run-all.js（只跑引擎與模擬、不開瀏覽器：node tests/run-all.js --quick）
const { spawnSync } = require('child_process');
const path = require('path');
const quick = process.argv.includes('--quick');
const list = ['data.test.js', 'web.test.js', 'game.test.js', 'bot.test.js'].concat(quick ? [] : ['home-shot.js', 'ui-tower.js', 'ui-anim.js', 'ui-dialogs.js', 'ui-home.js', 'ui-export.js', 'pwa-sfx.js', 'ui-editor.js', 'net.test.js']);
let bad = 0;
for (const f of list) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [path.join(__dirname, f)], { encoding: 'utf8', timeout: 600000 });
  const out = (r.stdout || '') + (r.stderr || '');
  const fail = r.status !== 0 || /失敗|Error:/.test(out);
  if (fail) bad++;
  console.log(`${fail ? '✘' : '✔'} ${f}（${((Date.now() - t0) / 1000).toFixed(1)} 秒）`);
  console.log(out.trim().split('\n').slice(fail ? -15 : -3).map(l => '    ' + l).join('\n'));
}
console.log(bad ? `\n${bad} 項失敗` : '\n全部通過');
process.exit(bad ? 1 : 0);
