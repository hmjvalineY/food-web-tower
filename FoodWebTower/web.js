/* 食物網疊疊樂 — 連鎖滅絕引擎（瀏覽器與 Node 共用，純函式，與畫面無關）
 *
 * buildWeb(data)                       建立食物網索引（吃誰、被誰吃、層數）
 * cascade(web, alive, removedId, rules) 抽掉一個物種後的連鎖滅絕，一波一波計算
 * boomingOf(web, alive, rules)          目前「失控爆量」的物種
 * removalTable(web, alive, rules)       每個存活物種「如果現在抽掉」各會帶走幾種（生態實驗室）
 *
 * 規則（規格書 4.3）：
 *   由下而上：消費者存活的食物數 ÷ 原本食物數 < starveBelow → 餓死；食物全斷一定餓死。
 *   由上而下：原本有天敵、現在天敵全部消失的物種會爆量，把它吃的「生產者」全部吃光
 *             （資料標 renewable: true 的生產者由外界不斷補充，不會被吃光）。
 *   每一波都依這一波開始時的狀態同時判定，判定完才一起移除，所以結果與計算順序無關。
 *   塔倒：一步連帶死亡 ≥ 剩下物種的 1/4（至少 1 種），見 collapseThreshold。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FW = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 塔倒條件（二選一）：
  //   collapseShare：一步連帶死亡 ≥「抽掉之後剩下物種數 × 這個比例」（無條件進位、至少 1 種）→ 塔倒
  //                  預設 1/4：剩 11 種要死 3 種、剩 6 種死 2 種、剩 4 種以下死 1 種就倒
  //   collapseAt：   固定數量（只給 collapseAt、沒給 collapseShare 時使用）
  // 連帶死亡都不含玩家抽掉的那一種。
  const DEFAULT_RULES = Object.freeze({
    collapseShare: 0.25,
    collapseAt: null,
    starveBelow: 0.5,  // 食物剩不到原本的這個比例就餓死；0 ＝ 只有食物全斷才餓死
    topDown: true,     // 由上而下（失控爆量吃光生產者）
  });
  const EPS = 1e-9;

  function rulesOf(r) {
    r = r || {};
    const out = Object.assign({}, DEFAULT_RULES, r);
    if (r.collapseAt != null && r.collapseShare == null) out.collapseShare = null;   // 指定固定數量
    if (out.collapseShare != null) {
      if (!(out.collapseShare > 0 && out.collapseShare <= 1)) throw new Error('rules.collapseShare 必須在 0～1 之間（不含 0）');
      out.collapseAt = null;
    } else if (!(out.collapseAt >= 1)) throw new Error('rules.collapseAt 必須 ≥ 1');
    if (!(out.starveBelow >= 0 && out.starveBelow <= 1)) throw new Error('rules.starveBelow 必須在 0～1 之間');
    return out;
  }

  // 抽掉之後剩下 n 種時，這一步要帶走幾種才會倒
  function collapseThreshold(rules, n) {
    rules = rulesOf(rules);
    if (rules.collapseShare == null) return rules.collapseAt;
    return Math.max(1, Math.ceil(n * rules.collapseShare - EPS));
  }

  // ───────────────────────── 建立食物網 ─────────────────────────
  function buildWeb(data) {
    if (!data || !Array.isArray(data.species) || !data.species.length) throw new Error('食物網資料沒有物種');
    const ids = [], byId = {}, eats = {}, eatenBy = {};
    for (const sp of data.species) {
      if (!sp.id) throw new Error('有物種沒有代號 id');
      if (byId[sp.id]) throw new Error(`物種代號重複：${sp.id}`);
      ids.push(sp.id); byId[sp.id] = sp; eatenBy[sp.id] = [];
    }
    for (const id of ids) {
      const list = byId[id].eats || [];
      const seen = new Set();
      for (const f of list) {
        if (!byId[f]) throw new Error(`${byId[id].name || id} 吃的「${f}」不在物種名單裡`);
        if (f === id) throw new Error(`${byId[id].name || id} 不能吃自己`);
        if (seen.has(f)) throw new Error(`${byId[id].name || id} 的食物「${f}」重複`);
        seen.add(f);
      }
      eats[id] = list.slice();
    }
    // 被誰吃：依物種名單順序，保持輸出穩定
    for (const id of ids) for (const f of eats[id]) eatenBy[f].push(id);

    // 層數：生產者 1；其他 ＝ 1 ＋ 食物中最高的層數（＝從生產者到它最長的食物鏈）
    const level = {}, state = {};
    function lv(id, path) {
      if (state[id] === 2) return level[id];
      if (state[id] === 1) throw new Error('食物網有循環：' + path.concat(id).map(x => byId[x].name || x).join(' → '));
      state[id] = 1;
      let L = 1;
      for (const f of eats[id]) L = Math.max(L, lv(f, path.concat(id)) + 1);
      state[id] = 2; level[id] = L;
      return L;
    }
    for (const id of ids) lv(id, []);
    const levels = [];
    for (const id of ids) (levels[level[id] - 1] = levels[level[id] - 1] || []).push(id);

    return {
      id: data.id || '', title: data.title || '', draft: !!data.draft,
      ids, byId, eats, eatenBy, level, levels,
      isProducer: id => eats[id].length === 0,
      name: id => (byId[id] && byId[id].name) || id,
    };
  }

  // ───────────────────────── 判定工具 ─────────────────────────
  function toSet(web, alive) {
    const s = alive instanceof Set ? new Set(alive) : new Set(alive == null ? web.ids : alive);
    for (const id of s) if (!web.byId[id]) throw new Error(`沒有這個物種：${id}`);
    return s;
  }
  const ordered = (web, set) => web.ids.filter(id => set.has(id));

  // 原本有天敵、現在天敵全部消失 → 爆量
  function boomingOf(web, alive, rules) {
    rules = rulesOf(rules);
    const s = toSet(web, alive);
    if (!rules.topDown) return [];
    return web.ids.filter(id => s.has(id) && web.eatenBy[id].length > 0 && web.eatenBy[id].every(p => !s.has(p)));
  }

  // 這一波的死亡（依這一波開始時的狀態 s 判定，不修改 s）
  function judgeWave(web, s, rules) {
    const booming = boomingOf(web, s, rules);
    const deaths = [];
    for (const id of web.ids) {
      if (!s.has(id)) continue;
      if (!web.isProducer(id)) {
        const orig = web.eats[id].length;
        const left = web.eats[id].filter(f => s.has(f)).length;
        if (left === 0 || left < rules.starveBelow * orig - EPS) {
          deaths.push({ id, cause: 'starve', left, orig, lost: web.eats[id].filter(f => !s.has(f)) });
        }
      } else if (booming.length && !web.byId[id].renewable) {   // renewable：外界不斷補充（例如潮水帶來的浮游植物），吃不完
        const by = booming.filter(b => web.eats[b].includes(id));
        if (by.length) deaths.push({ id, cause: 'overgrazed', by });
      }
    }
    return { booming, deaths };
  }

  // ───────────────────────── 連鎖滅絕 ─────────────────────────
  // 回傳 { removed, waves: [{ booming, deaths }], dead: [id…], total, threshold, collapsed, alive: [id…], booming: [id…] }
  //   waves 只收有死亡的波次；每一波的 booming 是造成這一波「被吃光」時正在爆量的物種
  //   total ＝ 連帶死亡數（不含 removed）；threshold ＝ 這一步要帶走幾種才會倒
  //   booming ＝ 連鎖結束後仍在爆量的物種（畫面發紅光用）
  function cascade(web, alive, removedId, rules) {
    rules = rulesOf(rules);
    const s = toSet(web, alive);
    if (!web.byId[removedId]) throw new Error(`沒有這個物種：${removedId}`);
    if (!s.has(removedId)) throw new Error(`${web.name(removedId)} 已經不在了，不能再抽`);
    s.delete(removedId);
    const threshold = collapseThreshold(rules, s.size);
    const waves = [], dead = [];
    for (let guard = 0; guard <= web.ids.length; guard++) {
      const w = judgeWave(web, s, rules);
      if (!w.deaths.length) break;
      for (const d of w.deaths) { s.delete(d.id); dead.push(d.id); }
      waves.push({ booming: w.deaths.some(d => d.cause === 'overgrazed') ? w.booming : [], deaths: w.deaths });
    }
    return {
      removed: removedId, waves, dead, total: dead.length, threshold,
      collapsed: dead.length >= threshold,
      alive: ordered(web, s), booming: boomingOf(web, s, rules),
    };
  }

  // 生態實驗室：每個存活物種「如果現在抽掉」各會帶走幾種（依帶走數由多到少）
  function removalTable(web, alive, rules) {
    rules = rulesOf(rules);
    const s = toSet(web, alive);
    return ordered(web, s)
      .map(id => { const r = cascade(web, s, id, rules); return { id, total: r.total, collapsed: r.collapsed, dead: r.dead }; })
      .sort((a, b) => b.total - a.total || web.ids.indexOf(a.id) - web.ids.indexOf(b.id));
  }

  // 死因說明（畫面與紀錄共用）
  function describeDeath(web, d) {
    if (d.cause === 'starve') {
      return d.left === 0
        ? `${web.name(d.id)}：食物全部消失 → 餓死`
        : `${web.name(d.id)}：食物 ${d.orig} 種只剩 ${d.left} 種 → 餓死`;
    }
    return `${web.name(d.id)}：被失控爆量的${d.by.map(web.name).join('、')}吃光`;
  }

  return { DEFAULT_RULES, rulesOf, collapseThreshold, buildWeb, boomingOf, cascade, removalTable, describeDeath };
});
