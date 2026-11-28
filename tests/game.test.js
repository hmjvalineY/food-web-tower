// 遊戲流程測試（Node，不開視窗）：node tests/game.test.js
const ENV = require('./_env');
const path = require('path');
const assert = require('assert');
const G = require(path.join(ENV.ROOT, 'game.js'));
const POND = ENV.loadData('pond-taoyuan');

let pass = 0; const fails = [];
function test(name, fn) {
  try { fn(); pass++; } catch (e) { fails.push(`✘ ${name}\n    ${String(e && e.stack || e).split('\n').slice(0, 4).join('\n    ')}`); }
}
const R = species => ({ type: 'remove', species });
const newGame = (names, extra) => G.createGame(names || ['小明', '小華'], Object.assign({ data: POND, first: 0 }, extra));

test('開局：12 種都活著、輪到先手、沒有紀錄', () => {
  const s = newGame();
  assert.strictEqual(s.alive.length, 12);
  assert.strictEqual(G.actor(s), 0);
  assert.strictEqual(s.phase, 'play'); assert.deepStrictEqual(s.history, []);
  assert.deepStrictEqual(s.booming, []);
  assert.strictEqual(s.hint, false);
  assert.strictEqual(newGame(null, { hint: true }).hint, true);
  assert.strictEqual(G.listActions(s, 0).length, 12);
  assert.strictEqual(G.listActions(s, 1).length, 0);
});
test('完整一局：小明抽翠鳥沒事，小華抽小白鷺塔倒、小華輸', () => {
  let s = newGame();
  s = G.applyAction(s, 0, R('kingfisher'));
  assert.strictEqual(s.phase, 'play'); assert.strictEqual(G.actor(s), 1); assert.strictEqual(s.turn, 2);
  assert.strictEqual(s.history[0].total, 0);
  s = G.applyAction(s, 1, R('egret'));
  assert.strictEqual(s.phase, 'gameover'); assert.strictEqual(G.actor(s), null);
  assert.deepStrictEqual(s.result, { type: 'collapse', loser: 1, winners: [0], keystone: 'egret', turn: 2 });
  assert.strictEqual(s.history[1].total, 10);
  assert.strictEqual(s.history[0].threshold, 3, '每一步記下門檻');
  assert.deepStrictEqual(G.listActions(s, 0), []);
});
test('沒倒時：爆量狀態會記在 booming', () => {
  let s = newGame(null, { rules: { collapseAt: 12 } });
  s = G.applyAction(s, 0, R('tilapia'));
  s = G.applyAction(s, 1, R('kingfisher'));
  s = G.applyAction(s, 0, R('egret'));
  assert.deepStrictEqual(s.booming.slice().sort(), ['gambusia', 'nymph']);
});
test('三人輪流：0 → 1 → 2 → 0', () => {
  let s = newGame(['甲', '乙', '丙'], { first: 1 });
  const order = [];
  for (const id of ['snail', 'hornwort', 'kingfisher', 'nymph']) { order.push(s.current); s = G.applyAction(s, s.current, R(id)); }
  assert.deepStrictEqual(order, [1, 2, 0, 1]);
});
test('三人時塔倒：其他兩人都贏', () => {
  let s = newGame(['甲', '乙', '丙'], { first: 2 });
  s = G.applyAction(s, 2, R('phyto'));
  assert.deepStrictEqual(s.result.winners, [0, 1]); assert.strictEqual(s.result.loser, 2);
  assert.strictEqual(s.result.keystone, 'phyto');
});
test('平手：門檻設到不可能倒，抽到全部物種消失', () => {
  let s = newGame(null, { rules: { collapseAt: 12 } });
  let guard = 0;
  while (s.phase === 'play' && guard++ < 20) s = G.applyAction(s, s.current, R(s.alive[0]));
  assert.strictEqual(s.phase, 'gameover');
  assert.strictEqual(s.result.type, 'draw');
  assert.deepStrictEqual(s.alive, []);
});
test('不合法的動作會丟出明確錯誤，狀態不變', () => {
  const s = newGame();
  const snap = JSON.stringify(s);
  assert.throws(() => G.applyAction(s, 1, R('phyto')), /還沒輪到你（現在輪到 小明）/);
  assert.throws(() => G.applyAction(s, 0, { type: 'eat' }), /不認得的動作/);
  assert.throws(() => G.applyAction(s, 0, R('shark')), /沒有這個物種/);
  const s2 = G.applyAction(s, 0, R('kingfisher'));
  assert.throws(() => G.applyAction(s2, 1, R('kingfisher')), /已經不在了/);
  const s3 = G.applyAction(s2, 1, R('egret'));
  assert.throws(() => G.applyAction(s3, 0, R('phyto')), /遊戲已經結束/);
  assert.strictEqual(JSON.stringify(s), snap, '原本的狀態被改到了');
});
test('狀態 JSON 來回之後還能繼續玩，結果相同', () => {
  let a = newGame(), b = JSON.parse(JSON.stringify(a));
  for (const [p, id] of [[0, 'kingfisher'], [1, 'egret']]) {
    a = G.applyAction(a, p, R(id));
    b = JSON.parse(JSON.stringify(G.applyAction(b, p, R(id))));
  }
  assert.deepStrictEqual(a, b);
});
test('同一個 seed 先手相同；不同 seed 會換人', () => {
  const firsts = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const x = G.createGame(['a', 'b', 'c'], { data: POND, seed }), y = G.createGame(['a', 'b', 'c'], { data: POND, seed });
    assert.strictEqual(x.first, y.first); firsts.add(x.first);
  }
  assert.strictEqual(firsts.size, 3);
});
test('玩家可以是電腦；空白名字給預設名字', () => {
  const s = G.createGame([{ name: '小明' }, { name: '', bot: 'hard' }], { data: POND, first: 0 });
  assert.deepStrictEqual(s.players, [{ name: '小明', bot: null }, { name: '玩家 2', bot: 'hard' }]);
});
test('開局參數錯誤', () => {
  assert.throws(() => G.createGame([], { data: POND }), /玩家人數/);
  assert.throws(() => G.createGame(['a']), /缺少食物網資料/);
  assert.throws(() => G.createGame(['a', 'b'], { data: POND, first: 5 }), /先手/);
  assert.throws(() => G.createGame(['a', 'b'], { data: POND, rules: { collapseAt: 0 } }), /collapseAt/);
});
test('提示模式與生態實驗室不改變狀態', () => {
  const s = G.applyAction(newGame(), 0, R('kingfisher'));
  const snap = JSON.stringify(s);
  assert.strictEqual(G.preview(s, 'egret').total, 10);
  const now = G.removalTable(s), start = G.removalTable(s, true);
  assert.strictEqual(now[0].id, 'egret'); assert.strictEqual(now.length, 11);
  assert.strictEqual(start[0].id, 'phyto'); assert.strictEqual(start.length, 12);
  assert.strictEqual(JSON.stringify(s), snap);
});
test('文字紀錄', () => {
  let s = newGame();
  s = G.applyAction(s, 0, R('kingfisher'));
  assert.strictEqual(G.describeMove(s, s.history[0]), '第 1 步：小明 抽掉 翠鳥，沒有物種跟著死亡');
  s = G.applyAction(s, 1, R('egret'));
  const t = G.describeMove(s, s.history[1]);
  assert.ok(t.startsWith('第 2 步：小華 抽掉 小白鷺，連帶死亡 10 種——塔倒了！'), t);
  assert.ok(t.includes('  第 1 波：') && t.includes('  第 3 波：'), t);
});
test('每局有自己的識別碼；JSON 來回不變', () => {
  const a = newGame(), b = newGame();
  assert.ok(a.gid && b.gid && a.gid !== b.gid);
  assert.strictEqual(G.applyAction(a, 0, R('snail')).gid, a.gid);
  assert.strictEqual(newGame(null, { gid: 'x1' }).gid, 'x1');
});
test('老師暫停：不能抽、輪到誰變成 null；繼續後恢復', () => {
  const s = newGame();
  const p = G.hostCmd(s, 'pause');
  assert.strictEqual(s.paused, false, '原本的狀態不變');
  assert.strictEqual(p.paused, true);
  assert.strictEqual(G.actor(p), null);
  assert.deepStrictEqual(G.listActions(p, 0), []);
  assert.throws(() => G.applyAction(p, 0, R('snail')), /暫停/);
  assert.throws(() => G.hostCmd(p, 'pause'), /已經暫停/);
  const r = G.hostCmd(p, 'resume');
  assert.strictEqual(G.actor(r), 0);
  assert.strictEqual(G.applyAction(r, 0, R('snail')).turn, 2);
  assert.throws(() => G.hostCmd(r, 'resume'), /沒有暫停/);
  assert.throws(() => G.hostCmd(r, 'xx'), /不認得/);
  assert.throws(() => G.hostCmd(G.applyAction(s, 0, R('phyto')), 'pause'), /結束/);
});
test('食物網資料被複製進狀態，改原始資料不影響進行中的遊戲', () => {
  const data = JSON.parse(JSON.stringify(POND));
  const s = G.createGame(['a', 'b'], { data, first: 0 });
  data.species.find(x => x.id === 'egret').eats = [];
  assert.strictEqual(G.applyAction(G.applyAction(s, 0, R('kingfisher')), 1, R('egret')).history[1].total, 10);
});

console.log(`game.test.js：${pass} 項通過` + (fails.length ? `，${fails.length} 項失敗` : ''));
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
