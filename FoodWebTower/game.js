/* 食物網疊疊樂 — 遊戲流程（瀏覽器與 Node 共用）
 * 狀態完全是 JSON（含食物網資料本身），可以存在瀏覽器或在連線時直接傳送。
 * 介面對齊演化桌遊：createGame / listActions / applyAction / actor / viewFor
 * 唯一的動作：{ type: 'remove', species: '<物種代號>' }
 * applyAction 不修改傳入的狀態，回傳新的狀態。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./web.js'));
  else root.Game = factory(root.FW);
})(typeof self !== 'undefined' ? self : this, function (FW) {
  'use strict';

  const clone = o => JSON.parse(JSON.stringify(o));

  // 由狀態取得食物網（依資料內容快取，JSON 來回之後仍可命中）
  const webCache = new Map();
  function webOf(s) {
    const key = JSON.stringify(s.data.species);
    let w = webCache.get(key);
    if (!w) { w = FW.buildWeb(s.data); webCache.set(key, w); if (webCache.size > 20) webCache.delete(webCache.keys().next().value); }
    return w;
  }

  // mulberry32：相鄰的 seed 也會得到差很多的結果（簡單的線性同餘法第一個數幾乎一樣）
  function seededRng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // names：玩家名字陣列，或 { name, bot } 物件陣列（bot：'easy'／'hard'，人類為 null）
  // opts：{ data（食物網資料，必填）, rules, seed, first（指定先手）, hint（提示模式） }
  function createGame(names, opts) {
    opts = opts || {};
    if (!Array.isArray(names) || names.length < 1 || names.length > 6) throw new Error('玩家人數要在 1～6 人之間');
    if (!opts.data) throw new Error('缺少食物網資料 opts.data');
    const data = clone(opts.data);
    const web = FW.buildWeb(data);             // 順便檢查資料
    const rules = FW.rulesOf(opts.rules);
    const seed = opts.seed != null ? opts.seed : Math.floor(Math.random() * 2 ** 31);
    const players = names.map((n, i) => {
      const p = typeof n === 'string' ? { name: n } : Object.assign({}, n);
      p.name = String(p.name || '').trim() || `玩家 ${i + 1}`;
      p.bot = p.bot || null;
      return p;
    });
    let first = opts.first;
    if (first == null) first = Math.floor(seededRng(seed)() * players.length);
    if (!(first >= 0 && first < players.length)) throw new Error('先手玩家編號不正確');
    return {
      v: 1,
      gid: opts.gid || (seed.toString(36) + Math.random().toString(36).slice(2, 8)),   // 每局的識別碼（連線時判斷是不是同一局）
      paused: false,           // 老師暫停（hostCmd）
      data, rules, seed,
      hint: !!opts.hint,       // 提示模式：選物種時先顯示「抽掉會帶走誰」
      players,
      first, current: first,
      turn: 1,                 // 第幾步（每抽一個物種 +1）
      alive: web.ids.slice(),
      booming: FW.boomingOf(web, web.ids, rules),
      history: [],             // 每一步：{ turn, player, removed, waves, dead, total, collapsed }
      phase: 'play',           // play／gameover
      result: null,            // { type:'collapse', loser, winners, keystone, turn } 或 { type:'draw', turn }
    };
  }

  function actor(s) { return s.phase === 'gameover' || s.paused ? null : s.current; }

  // 老師控制（房主或單機）：'pause' 暫停、'resume' 繼續。回傳新狀態，不修改傳入的狀態。
  function hostCmd(s0, cmd) {
    if (!s0 || s0.phase === 'gameover') throw new Error('遊戲已經結束');
    const s = clone(s0);
    if (cmd === 'pause') { if (s.paused) throw new Error('已經暫停了'); s.paused = true; }
    else if (cmd === 'resume') { if (!s.paused) throw new Error('遊戲沒有暫停'); s.paused = false; }
    else throw new Error('不認得的老師指令：' + cmd);
    return s;
  }

  function listActions(s, pid) {
    if (s.phase !== 'play' || s.paused || pid !== s.current) return [];
    return s.alive.map(id => ({ type: 'remove', species: id }));
  }

  function applyAction(s0, pid, action) {
    if (!s0 || s0.phase === 'gameover') throw new Error('遊戲已經結束');
    if (s0.paused) throw new Error('老師暫停了遊戲，請稍等');
    if (pid !== s0.current) throw new Error(`還沒輪到你（現在輪到 ${s0.players[s0.current].name}）`);
    if (!action || action.type !== 'remove') throw new Error('不認得的動作');
    const s = clone(s0);
    const web = webOf(s);
    const r = FW.cascade(web, s.alive, action.species, s.rules);   // 物種不存在或已死會丟出錯誤
    const move = {
      turn: s.turn, player: pid, removed: r.removed,
      waves: r.waves, dead: r.dead, total: r.total, threshold: r.threshold, collapsed: r.collapsed,
    };
    s.history.push(move);
    s.alive = r.alive;
    s.booming = r.booming;
    if (r.collapsed) {
      s.phase = 'gameover';
      s.result = { type: 'collapse', loser: pid, winners: s.players.map((_, i) => i).filter(i => i !== pid), keystone: r.removed, turn: s.turn };
    } else if (!s.alive.length) {
      s.phase = 'gameover';
      s.result = { type: 'draw', turn: s.turn };
    } else {
      s.turn++;
      s.current = (s.current + 1) % s.players.length;
    }
    return s;
  }

  // 沒有隱藏資訊，每個人看到的都一樣
  function viewFor(s) { return clone(s); }

  // 提示模式：如果現在抽掉這個物種，會怎樣（不改變狀態）
  function preview(s, speciesId) { return FW.cascade(webOf(s), s.alive, speciesId, s.rules); }

  // 生態實驗室：目前盤面上每個物種抽掉各會帶走幾種
  function removalTable(s, fromStart) { return FW.removalTable(webOf(s), fromStart ? null : s.alive, s.rules); }

  // 一步的文字紀錄
  function describeMove(s, m) {
    const web = webOf(s);
    const who = s.players[m.player].name;
    const head = `第 ${m.turn} 步：${who} 抽掉 ${web.name(m.removed)}`;
    if (!m.total) return `${head}，沒有物種跟著死亡`;
    const lines = m.waves.map((w, i) => `  第 ${i + 1} 波：` + w.deaths.map(d => FW.describeDeath(web, d)).join('；'));
    return `${head}，連帶死亡 ${m.total} 種${m.collapsed ? '——塔倒了！' : ''}\n` + lines.join('\n');
  }

  return { createGame, listActions, applyAction, hostCmd, actor, viewFor, preview, removalTable, describeMove, webOf, seededRng };
});
