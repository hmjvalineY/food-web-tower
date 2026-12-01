/* 食物網疊疊樂 — 電腦玩家（瀏覽器與 Node 共用）
 *
 * 12 種物種最多 2^12 = 4096 種「存活組合」，每個組合的每一種抽法結果都是確定的，
 * 所以可以把整個賽局完整解出來（記憶化搜尋）。
 *
 * 局面價值（從「輪到的人」的角度）：+1 必勝、0 平手、−1 必輸。
 *   抽了會讓塔倒 → −1；抽完物種全沒了又沒倒 → 0；其他 → −（下一位的局面價值）
 *   三人以上時把「其他人」當成一個對手，是合理的近似。
 *
 * 難度：
 *   easy ＝ 隨機挑一個「這一步不會倒」的物種（全部都會倒才隨便抽）
 *   hard ＝ 完美對局：挑價值最高的抽法，同分時隨機
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./web.js'), require('./game.js'));
  else root.Bot = factory(root.FW, root.Game);
})(typeof self !== 'undefined' ? self : this, function (FW, Game) {
  'use strict';

  // 一個「食物網＋規則」對應一個求解器，存在快取裡
  const solvers = new Map();
  function solverFor(s) {
    const web = Game.webOf(s);
    if (web.ids.length > 30) throw new Error('物種超過 30 種，無法完整求解');
    // 快取鍵要包含所有會影響連鎖計算的欄位（eats、renewable…），所以直接用整份物種資料
    const key = JSON.stringify([s.data.species, s.rules]);
    let sv = solvers.get(key);
    if (!sv) { sv = makeSolver(web, s.rules); solvers.set(key, sv); if (solvers.size > 20) solvers.delete(solvers.keys().next().value); }
    return sv;
  }

  function makeSolver(web, rules) {
    const n = web.ids.length;
    const bit = {}; web.ids.forEach((id, i) => { bit[id] = 1 << i; });
    const toMask = alive => alive.reduce((m, id) => m | bit[id], 0);
    const toIds = mask => web.ids.filter((_, i) => mask & (1 << i));
    const moveCache = new Map();   // mask → [{ id, total, collapsed, next }]
    const valueCache = new Map();  // mask → 局面價值

    function moves(mask) {
      let m = moveCache.get(mask);
      if (!m) {
        const alive = toIds(mask);
        m = alive.map(id => {
          const r = FW.cascade(web, alive, id, rules);
          return { id, total: r.total, collapsed: r.collapsed, next: toMask(r.alive) };
        });
        moveCache.set(mask, m);
      }
      return m;
    }
    function moveValue(mv) {
      if (mv.collapsed) return -1;
      if (mv.next === 0) return 0;
      return 0 - value(mv.next);   // 用 0 - 而不是負號，避免平手算出 -0
    }
    function value(mask) {
      let v = valueCache.get(mask);
      if (v === undefined) {
        v = -1;
        for (const mv of moves(mask)) { const x = moveValue(mv); if (x > v) v = x; if (v === 1) break; }
        valueCache.set(mask, v);
      }
      return v;
    }
    // 每一種抽法的分析：{ id, total, collapsed, value }
    function analyze(alive) {
      return moves(toMask(alive)).map(mv => ({ id: mv.id, total: mv.total, collapsed: mv.collapsed, value: moveValue(mv) }));
    }
    return { n, value: alive => value(toMask(alive)), analyze, stats: () => ({ positions: valueCache.size, cached: moveCache.size }) };
  }

  const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];

  // 回傳這一步要做的動作 { type:'remove', species }
  function choose(s, opts) {
    opts = opts || {};
    if (s.phase !== 'play') throw new Error('遊戲已經結束');
    const rng = opts.rng || Math.random;
    const level = opts.level || (s.players[s.current] && s.players[s.current].bot) || 'easy';
    const list = solverFor(s).analyze(s.alive);
    let pool;
    if (level === 'hard') {
      const best = Math.max(...list.map(x => x.value));
      pool = list.filter(x => x.value === best);
      // 同樣必輸時，至少挑「不會立刻倒」的，讓對手有機會犯錯
      if (best === -1) { const safe = pool.filter(x => !x.collapsed); if (safe.length) pool = safe; }
    } else {
      const safe = list.filter(x => !x.collapsed);
      pool = safe.length ? safe : list;
    }
    return { type: 'remove', species: pick(pool, rng).id };
  }

  // 給模擬與老師參考：目前局面每種抽法的價值
  function analyze(s) { return solverFor(s).analyze(s.alive); }
  function positionValue(s) { return solverFor(s).value(s.alive); }

  return { choose, analyze, positionValue };
});
