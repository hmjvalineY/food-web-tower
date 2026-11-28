// 食物網資料檢查（Node，不開視窗）：node tests/data.test.js
// 每條食性連線都要有出處；審核完成（draft: false）後不能還有「待補」
const ENV = require('./_env');
const path = require('path'), fs = require('fs');
const assert = require('assert');
const FW = require(path.join(ENV.ROOT, 'web.js'));

const files = fs.readdirSync(path.join(ENV.ROOT, 'data')).filter(f => f.endsWith('.js')).map(f => f.replace(/\.js$/, ''));
let pass = 0; const fails = [], notes = [];
for (const name of files) {
  try {
    const d = ENV.loadData(name);
    const web = FW.buildWeb(d);   // 資料格式錯誤會丟出錯誤
    const links = web.ids.flatMap(c => web.eats[c].map(f => `${c}>${f}`));
    const refs = d.refs || {};
    const missing = links.filter(k => !refs[k]);
    const extra = Object.keys(refs).filter(k => !links.includes(k));
    assert.deepStrictEqual(missing, [], `${name}：這些連線沒有出處`);
    assert.deepStrictEqual(extra, [], `${name}：出處對不到任何連線（可能是改了食性忘了刪）`);
    for (const k of links) assert.ok(['ok', 'partial', 'todo'].includes(refs[k].level), `${name}：${k} 的 level 不對`);
    const todo = links.filter(k => refs[k].level === 'todo');
    if (!d.draft) assert.deepStrictEqual(todo, [], `${name}：已審核完成（draft: false），但還有待補的出處`);
    for (const sp of d.species) assert.ok(sp.name && sp.icon && sp.note, `${name}：${sp.id} 缺少名稱、圖示或說明`);
    const cnt = l => links.filter(k => refs[k].level === l).length;
    notes.push(`${name}：${web.ids.length} 種、${links.length} 條連線（充分 ${cnt('ok')}、部分 ${cnt('partial')}、待補 ${cnt('todo')}）${d.draft ? '，草案待審' : ''}`);
    pass++;
  } catch (e) { fails.push(`✘ ${name}\n    ${String(e.message || e).split('\n').join('\n    ')}`); }
}
console.log(notes.join('\n'));
console.log(`data.test.js：${pass} 個資料檔通過` + (fails.length ? `，${fails.length} 個失敗` : ''));
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
