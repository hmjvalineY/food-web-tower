// 連鎖引擎測試（Node，不開視窗）：node tests/web.test.js
const ENV = require('./_env');
const path = require('path');
const assert = require('assert');
const FW = require(path.join(ENV.ROOT, 'web.js'));
const POND = ENV.loadData('pond-taoyuan');
const web = FW.buildWeb(POND);

let pass = 0; const fails = [];
function test(name, fn) {
  try { fn(); pass++; } catch (e) { fails.push(`✘ ${name}\n    ${String(e && e.message || e).split('\n').join('\n    ')}`); }
}
const sorted = a => a.slice().sort();
const ids = r => r.waves.map(w => sorted(w.deaths.map(d => d.id)));
// 一連串抽法，回傳每一步的 cascade 結果
function play(w, seq, rules) {
  let alive = w.ids;
  return seq.map(id => { const r = FW.cascade(w, alive, id, rules); alive = r.alive; return r; });
}
// 小型自訂食物網
const mini = (species) => FW.buildWeb({ id: 'mini', species });

// ───────── 資料與塔形 ─────────
test('埤塘資料：12 種、3 個生產者', () => {
  assert.strictEqual(web.ids.length, 12);
  assert.deepStrictEqual(web.ids.filter(web.isProducer), ['phyto', 'peri', 'hornwort']);
});
test('塔形：每層 3／4／3／2，兩種鳥在最上層', () => {
  assert.deepStrictEqual(web.levels.map(l => l.length), [3, 4, 3, 2]);
  assert.deepStrictEqual(sorted(web.levels[3]), ['egret', 'kingfisher']);
  assert.deepStrictEqual(sorted(web.levels[2]), ['gambusia', 'nymph', 'tilapia']);
});
test('被誰吃的索引', () => {
  assert.deepStrictEqual(web.eatenBy.phyto, ['daphnia', 'larva', 'tadpole', 'tilapia']);
  assert.deepStrictEqual(web.eatenBy.tadpole, ['nymph', 'kingfisher', 'egret']);
  assert.deepStrictEqual(web.eatenBy.snail, ['tilapia']);   // 老師 2026-11-28 決定加入：吳郭魚吃福壽螺幼螺
});

// ───────── 已驗算的情境（工作清單） ─────────
test('完整食物網：抽浮游藻（4 種）、吳郭魚（3 種）會垮，其他都安全', () => {
  const t = FW.removalTable(web, null);
  assert.deepStrictEqual(t.slice(0, 2).map(r => [r.id, r.total, r.collapsed]), [['phyto', 4, true], ['tilapia', 3, true]]);
  for (const row of t.slice(2)) assert.strictEqual(row.total, 0, `${row.id} 應該帶走 0 種，實際 ${row.total}`);
});
test('抽浮游藻：水蚤、孑孓餓死 → 大肚魚、水蠆餓死；吳郭魚食物 6 剩 3 撐住', () => {
  const r = FW.cascade(web, null, 'phyto');
  assert.deepStrictEqual(ids(r), [['daphnia', 'larva'], ['gambusia', 'nymph']]);
  assert.deepStrictEqual(sorted(r.alive), ['egret', 'hornwort', 'kingfisher', 'peri', 'snail', 'tadpole', 'tilapia']);
});
test('抽吳郭魚：福壽螺失去唯一天敵而失控，吃光附著藻與金魚藻，自己也餓死', () => {
  const r = FW.cascade(web, null, 'tilapia');
  assert.deepStrictEqual(ids(r), [['hornwort', 'peri'], ['snail']]);
  for (const d of r.waves[0].deaths) { assert.strictEqual(d.cause, 'overgrazed'); assert.deepStrictEqual(d.by, ['snail']); }
  assert.deepStrictEqual(r.waves[0].booming, ['snail']);
  assert.ok(r.collapsed);
});
test('先抽翠鳥 0 種；再抽小白鷺，吳郭魚失控，三波帶走 10 種', () => {
  const [a, b] = play(web, ['kingfisher', 'egret']);
  assert.strictEqual(a.total, 0); assert.ok(!a.collapsed);
  assert.strictEqual(b.total, 10); assert.ok(b.collapsed);
  assert.deepStrictEqual(ids(b), [
    ['hornwort', 'peri', 'phyto'],
    ['daphnia', 'larva', 'snail', 'tadpole'],
    ['gambusia', 'nymph', 'tilapia'],
  ]);
  for (const d of b.waves[0].deaths) { assert.strictEqual(d.cause, 'overgrazed'); assert.deepStrictEqual(d.by, ['tilapia']); }
  // 兩種鳥都沒了：吳郭魚、大肚魚，還有天敵只有小白鷺的水蠆都爆量
  assert.deepStrictEqual(sorted(b.waves[0].booming), ['gambusia', 'nymph', 'tilapia']);
  // 第 2 波開始時吳郭魚還剩水蚤、孑孓、福壽螺（6 剩 3＝50%）撐住，第 3 波才餓死
  const til = b.waves[2].deaths.find(d => d.id === 'tilapia');
  assert.deepStrictEqual([til.cause, til.left, til.orig], ['starve', 0, 6]);
  assert.deepStrictEqual(b.alive, []);
});
test('死因說明文字', () => {
  const b = play(web, ['kingfisher', 'egret'])[1];
  const txt = b.waves.flatMap(w => w.deaths.map(d => FW.describeDeath(web, d)));
  assert.ok(txt.includes('金魚藻：被失控爆量的吳郭魚吃光'), txt.join('\n'));
  assert.ok(txt.includes('大肚魚：食物全部消失 → 餓死'), txt.join('\n'));
  const p = FW.cascade(web, null, 'phyto').waves.flatMap(w => w.deaths.map(d => FW.describeDeath(web, d)));
  assert.ok(p.includes('蜻蜓水蠆：食物 3 種只剩 1 種 → 餓死'), p.join('\n'));
});

// ───────── 餓死比例邊界 ─────────
const BOUND = mini([
  { id: 'a', eats: [] }, { id: 'b', eats: [] }, { id: 'c', eats: [] },
  { id: 'two', eats: ['a', 'b'] },        // 原本 2 種
  { id: 'three', eats: ['a', 'b', 'c'] }, // 原本 3 種
  { id: 'one', eats: ['c'] },             // 原本 1 種
]);
test('50% 邊界：2 種剩 1 種要活', () => {
  const r = FW.cascade(BOUND, null, 'a');
  assert.ok(!r.dead.includes('two'));
});
test('50% 邊界：3 種剩 1 種要死', () => {
  const [, r] = play(BOUND, ['a', 'b']);
  assert.ok(r.dead.includes('three'), JSON.stringify(r.dead));
  assert.ok(r.dead.includes('two')); // 2 種剩 0 種
});
test('食物全斷一定餓死；1 種剩 1 種要活', () => {
  const r = FW.cascade(BOUND, null, 'c');
  assert.ok(r.dead.includes('one')); assert.ok(!r.dead.includes('three'));
});
test('starveBelow = 0：只有食物全斷才餓死', () => {
  const [, r] = play(BOUND, ['a', 'b'], { starveBelow: 0 });
  assert.ok(!r.dead.includes('three')); assert.ok(r.dead.includes('two'));
});
test('starveBelow = 1：少了任何一種食物就餓死', () => {
  const r = FW.cascade(BOUND, null, 'a', { starveBelow: 1 });
  assert.deepStrictEqual(sorted(r.dead), ['three', 'two']);
});

// ───────── 由上而下 ─────────
test('關掉由上而下：連抽兩種鳥都不會死任何物種', () => {
  const [a, b] = play(web, ['kingfisher', 'egret'], { topDown: false });
  assert.strictEqual(a.total + b.total, 0);
  assert.deepStrictEqual(b.booming, []);
});
test('只有生產者會被吃光：大肚魚、水蠆爆量時，水蚤、孑孓、蝌蚪不會死', () => {
  // 吳郭魚先移除，避免牠吃光生產者；之後兩種鳥都抽掉
  const [, k, e] = play(web, ['tilapia', 'kingfisher', 'egret']);
  assert.strictEqual(k.total, 0);
  assert.deepStrictEqual(sorted(e.booming), ['gambusia', 'nymph']);
  assert.strictEqual(e.total, 0, JSON.stringify(e.dead));
});
test('原本沒有天敵的物種（兩種鳥）永遠不會爆量；福壽螺在吳郭魚消失後會爆量', () => {
  for (const id of ['kingfisher', 'egret']) {
    assert.ok(!FW.boomingOf(web, [id]).includes(id), id);
    assert.ok(!FW.boomingOf(web, web.ids).includes(id), id);
  }
  assert.ok(!FW.boomingOf(web, web.ids).includes('snail'));
  assert.ok(FW.boomingOf(web, web.ids.filter(x => x !== 'tilapia')).includes('snail'));
});
test('爆量物種與牠吃光的生產者同一波死亡也照算', () => {
  // x 吃 p；y 吃 x 和 q；抽 y → x 爆量吃光 p，同時 x 不餓
  const W = mini([{ id: 'p', eats: [] }, { id: 'q', eats: [] }, { id: 'x', eats: ['p'] }, { id: 'y', eats: ['x', 'q'] }]);
  const r = FW.cascade(W, null, 'y');
  assert.deepStrictEqual(ids(r), [['p'], ['x']]);
  assert.strictEqual(r.waves[1].deaths[0].cause, 'starve');
});

test('renewable 的生產者不會被失控的物種吃光，但其他生產者照樣會', () => {
  const sp = r => [{ id: 'p', eats: [], renewable: r }, { id: 'q', eats: [] }, { id: 'x', eats: ['p', 'q'] }, { id: 'y', eats: ['x'] }];
  // 抽 y → x 爆量
  assert.deepStrictEqual(ids(FW.cascade(mini(sp(false)), null, 'y')), [['p', 'q'], ['x']]);
  const r = FW.cascade(mini(sp(true)), null, 'y');
  assert.deepStrictEqual(ids(r), [['q']]);   // x 還有 p 可吃（2 剩 1＝50%），撐得住
  assert.ok(r.booming.includes('x'));
});

// ───────── 順序無關 ─────────
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
function shuffle(a, r) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
test('物種名單順序不同，每一步、每一波的結果都相同（300 組隨機抽法）', () => {
  const r = rng(20261128);
  for (let g = 0; g < 300; g++) {
    const w2 = FW.buildWeb({ id: 'x', species: shuffle(POND.species, r).map(s => Object.assign({}, s, { eats: shuffle(s.eats, r) })) });
    const rules = [{}, { topDown: false }, { starveBelow: 0 }, { starveBelow: 2 / 3 }][g % 4];
    let alive = web.ids;
    while (alive.length) {
      const pick = alive[Math.floor(r() * alive.length)];
      const a = FW.cascade(web, alive, pick, rules), b = FW.cascade(w2, alive, pick, rules);
      assert.deepStrictEqual(ids(a), ids(b), `第 ${g} 組，抽 ${pick}`);
      assert.deepStrictEqual(sorted(a.alive), sorted(b.alive));
      assert.deepStrictEqual(sorted(a.booming), sorted(b.booming));
      alive = a.alive;
    }
  }
});
test('結果可以 JSON 序列化（連線時要傳）', () => {
  const r = play(web, ['kingfisher', 'egret'])[1];
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r)), r);
});
test('傳入的存活名單不會被修改', () => {
  const alive = web.ids.slice(); const set = new Set(alive);
  FW.cascade(web, alive, 'phyto'); FW.cascade(web, set, 'phyto');
  assert.strictEqual(alive.length, 12); assert.strictEqual(set.size, 12);
});

// ───────── 錯誤處理 ─────────
test('不合法的抽法與資料會丟出明確錯誤', () => {
  const after = FW.cascade(web, null, 'phyto').alive;
  assert.throws(() => FW.cascade(web, after, 'phyto'), /已經不在了/);
  assert.throws(() => FW.cascade(web, null, 'shark'), /沒有這個物種/);
  assert.throws(() => FW.cascade(web, null, 'phyto', { collapseAt: 0 }), /collapseAt/);
  assert.throws(() => FW.cascade(web, null, 'phyto', { starveBelow: 1.5 }), /starveBelow/);
  assert.throws(() => mini([{ id: 'a', eats: ['zz'] }]), /不在物種名單/);
  assert.throws(() => mini([{ id: 'a', eats: [] }, { id: 'a', eats: [] }]), /重複/);
  assert.throws(() => mini([{ id: 'a', eats: ['a'] }]), /不能吃自己/);
  assert.throws(() => mini([{ id: 'a', eats: ['b'] }, { id: 'b', eats: ['a'] }]), /循環/);
});

// ───────── 塔倒門檻 ─────────
test('比例門檻（預設 1/4）：剩 11 種要 3、剩 6 種要 2、剩 4 種以下要 1', () => {
  const t = n => FW.collapseThreshold(null, n);
  assert.deepStrictEqual([11, 8, 7, 6, 5, 4, 3, 1, 0].map(t), [3, 2, 2, 2, 2, 1, 1, 1, 1]);
  assert.strictEqual(FW.collapseThreshold({ collapseShare: 1 / 3 }, 9), 3);   // 剛好整除不會多進一位
  assert.strictEqual(FW.collapseThreshold({ collapseAt: 3 }, 1), 3);         // 固定數量
});
test('比例門檻：剩下的物種少了，死 1 種就倒', () => {
  // 剩 {p, a, b}：抽 b 之後剩 2 種，門檻 1；抽 p → a 餓死 1 種 → 倒
  const W = mini([{ id: 'p', eats: [] }, { id: 'a', eats: ['p'] }, { id: 'b', eats: ['p'] }]);
  const r = FW.cascade(W, ['p', 'a'], 'p');
  assert.strictEqual(r.threshold, 1); assert.strictEqual(r.total, 1); assert.ok(r.collapsed);
  assert.ok(!FW.cascade(W, null, 'a').collapsed);
});
test('cascade 回傳 threshold', () => {
  assert.strictEqual(FW.cascade(web, null, 'egret').threshold, 3);
  assert.strictEqual(FW.cascade(web, null, 'egret', { collapseAt: 5 }).threshold, 5);
});
test('collapseShare 參數檢查', () => {
  assert.throws(() => FW.rulesOf({ collapseShare: 0 }), /collapseShare/);
  assert.throws(() => FW.rulesOf({ collapseShare: 1.2 }), /collapseShare/);
  assert.deepStrictEqual([FW.rulesOf({}).collapseShare, FW.rulesOf({}).collapseAt], [0.25, null]);
  assert.deepStrictEqual([FW.rulesOf({ collapseAt: 4 }).collapseShare, FW.rulesOf({ collapseAt: 4 }).collapseAt], [null, 4]);
});
test('固定門檻：連帶死亡 ≥ collapseAt 才倒，抽掉的那一種不算', () => {
  const W = mini([{ id: 'p', eats: [] }, { id: 'a', eats: ['p'] }, { id: 'b', eats: ['p'] }, { id: 'c', eats: ['p'] }]);
  assert.ok(FW.cascade(W, null, 'p', { collapseAt: 3 }).collapsed);
  assert.ok(!FW.cascade(W, null, 'p', { collapseAt: 4 }).collapsed);
});

console.log(`web.test.js：${pass} 項通過` + (fails.length ? `，${fails.length} 項失敗` : ''));
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
