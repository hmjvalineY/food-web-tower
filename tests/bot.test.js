// 電腦玩家測試（Node，不開視窗）：node tests/bot.test.js
const ENV = require('./_env');
const path = require('path');
const assert = require('assert');
const G = require(path.join(ENV.ROOT, 'game.js'));
const Bot = require(path.join(ENV.ROOT, 'bot.js'));
const POND = ENV.loadData('pond-taoyuan');

let pass = 0; const fails = [];
function test(name, fn) {
  try { fn(); pass++; } catch (e) { fails.push(`✘ ${name}\n    ${String(e && e.stack || e).split('\n').slice(0, 4).join('\n    ')}`); }
}
const R = species => ({ type: 'remove', species });
const newGame = (extra) => G.createGame(['甲', '乙'], Object.assign({ data: POND, first: 0 }, extra));

test('簡單：有安全的物種時，絕不抽會倒的', () => {
  // 抽掉翠鳥後，小白鷺、浮游藻、吳郭魚會倒，其他都安全
  const s = G.applyAction(newGame(), 0, R('kingfisher'));
  assert.deepStrictEqual(Bot.analyze(s).filter(x => x.collapsed).map(x => x.id).sort(), ['egret', 'phyto', 'tilapia']);
  const rng = G.seededRng(7);
  for (let i = 0; i < 300; i++) {
    const a = Bot.choose(s, { level: 'easy', rng });
    assert.ok(!['egret', 'phyto', 'tilapia'].includes(a.species), a.species);
  }
});
test('簡單：全部都會倒時，還是會抽一個', () => {
  const s = G.createGame(['甲', '乙'], { data: { id: 't', species: [{ id: 'p', eats: [] }, { id: 'a', eats: ['p'] }] }, first: 0, rules: { collapseAt: 1 } });
  // 抽 a：0 種死亡 → 安全；抽 p：a 餓死 1 種 → 倒
  assert.strictEqual(Bot.choose(s, { level: 'easy' }).species, 'a');
  const s2 = G.createGame(['甲', '乙'], { data: { id: 't', species: [{ id: 'p', eats: [] }, { id: 'a', eats: ['p'] }, { id: 'b', eats: ['p'] }] }, first: 0, rules: { collapseAt: 1 } });
  const s3 = G.applyAction(s2, 0, R('a'));   // 剩 p、b：抽 p 會倒、抽 b 安全
  assert.strictEqual(Bot.choose(s3, { level: 'easy' }).species, 'b');
});
test('困難：價值與手算一致（小型賽局）', () => {
  // p 被 a、b 吃；門檻 1。開局可抽 a 或 b（安全）或 p（倒）
  // 抽 a → 剩 p、b，輪到對手：抽 b 安全、剩 p，再輪到我抽 p → 物種全沒了平手… 實際以求解器為準，但「抽 p」一定是 −1
  const s = G.createGame(['甲', '乙'], { data: { id: 't', species: [{ id: 'p', eats: [] }, { id: 'a', eats: ['p'] }, { id: 'b', eats: ['p'] }] }, first: 0, rules: { collapseAt: 1 } });
  const an = Bot.analyze(s);
  assert.strictEqual(an.find(x => x.id === 'p').value, -1);
  // 抽 a 後剩 {p,b}：對手抽 b（安全）→ 剩 {p}，我抽 p（0 種死亡、物種全沒）→ 平手；對手抽 p → b 餓死 → 對手輸。所以對手會抽 b，價值 0
  assert.strictEqual(an.find(x => x.id === 'a').value, 0);
  assert.strictEqual(Bot.positionValue(s), 0);
});
test('困難：有致勝的抽法一定會抽', () => {
  // 先抽翠鳥後輪到乙：困難電腦要挑價值最高的
  const s = G.applyAction(newGame(), 0, R('kingfisher'));
  const an = Bot.analyze(s), best = Math.max(...an.map(x => x.value));
  const rng = G.seededRng(3);
  for (let i = 0; i < 100; i++) {
    const a = Bot.choose(s, { level: 'hard', rng });
    assert.strictEqual(an.find(x => x.id === a.species).value, best);
  }
});
test('困難 vs 困難：每局結果都等於開局的求解價值', () => {
  for (let seed = 1; seed <= 30; seed++) {
    let s = G.createGame([{ name: '甲', bot: 'hard' }, { name: '乙', bot: 'hard' }], { data: POND, seed });
    const v0 = Bot.positionValue(s), first = s.first, rng = G.seededRng(seed);
    while (s.phase === 'play') s = G.applyAction(s, s.current, Bot.choose(s, { rng }));
    const got = s.result.type === 'draw' ? 0 : (s.result.loser === first ? -1 : 1);
    assert.strictEqual(got, v0, `seed ${seed}`);
  }
});
test('困難對簡單：200 局困難電腦不會比簡單電腦輸得多', () => {
  let hardLoss = 0, easyLoss = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const hardFirst = seed % 2 === 0;
    let s = G.createGame([{ name: 'H', bot: hardFirst ? 'hard' : 'easy' }, { name: 'E', bot: hardFirst ? 'easy' : 'hard' }], { data: POND, seed, first: 0 });
    const rng = G.seededRng(seed * 7);
    while (s.phase === 'play') s = G.applyAction(s, s.current, Bot.choose(s, { rng }));
    if (s.result.type === 'collapse') (s.players[s.result.loser].bot === 'hard' ? hardLoss++ : easyLoss++);
  }
  assert.ok(hardLoss < easyLoss, `困難輸 ${hardLoss} 局、簡單輸 ${easyLoss} 局`);
});
test('選擇的動作一定合法，可以 JSON 傳送', () => {
  let s = newGame({ rules: { collapseAt: 12 } });
  const rng = G.seededRng(11);
  while (s.phase === 'play') {
    const a = Bot.choose(s, { level: s.turn % 2 ? 'hard' : 'easy', rng });
    assert.ok(G.listActions(s, s.current).some(x => x.species === a.species));
    s = G.applyAction(s, s.current, JSON.parse(JSON.stringify(a)));
  }
});
test('同一個程式裡換了 renewable 標記，電腦的判斷也要跟著換（快取不能沿用）', () => {
  const sp = r => [{ id: 'p', eats: [], renewable: r }, { id: 'q', eats: [] }, { id: 'x', eats: ['p', 'q'] }, { id: 'y', eats: ['x'] }];
  const mk = r => G.createGame(['甲', '乙'], { data: { id: 't', species: sp(r) }, first: 0, rules: { collapseAt: 2 } });
  // 抽 y：renewable=false → p、q、x 都死（倒）；renewable=true → 只有 q 死（不倒）
  assert.strictEqual(Bot.analyze(mk(false)).find(x => x.id === 'y').collapsed, true);
  assert.strictEqual(Bot.analyze(mk(true)).find(x => x.id === 'y').collapsed, false);
});
test('遊戲結束後不能再要電腦出手', () => {
  const s = G.applyAction(newGame(), 0, R('phyto'));
  assert.throws(() => Bot.choose(s), /遊戲已經結束/);
});

console.log(`bot.test.js：${pass} 項通過` + (fails.length ? `，${fails.length} 項失敗` : ''));
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
