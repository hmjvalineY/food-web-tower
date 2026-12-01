/* 食物網疊疊樂 — 流程核心：權威狀態、顯示佇列（動畫）、送出動作、電腦玩家、存檔
 *
 * 兩份狀態：
 *   S.game  ＝權威狀態。單機與房主由這台裝置用 game.js 算；加入者是最後收到的狀態。
 *   S.state ＝畫面上顯示的狀態。新的一步先排進佇列，從舊狀態播完連鎖動畫才換過去，
 *            所以動畫播到一半又收到下一步（例如別人略過了動畫馬上出手）也不會跳步。
 *
 * 模式：'local'（同一台裝置輪流）、'host'（房主）、'client'（加入者；S.watch＝觀戰）。
 * 連線的細節在 net.js。
 */
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 瀏覽器儲存（私密視窗、封鎖儲存時不會出錯，只是不記）
function makeStore(kind) {
  return {
    get(k) { try { const v = window[kind].getItem(k); return v == null ? null : JSON.parse(v); } catch (e) { return null; } },
    set(k, v) { try { window[kind].setItem(k, JSON.stringify(v)); } catch (e) { /* 存不了就算了 */ } },
    del(k) { try { window[kind].removeItem(k); } catch (e) { /* 同上 */ } },
  };
}
const store = makeStore('localStorage');     // 設定、玩家名單、上一局、房主的房間（關掉瀏覽器也記得）
const session = makeStore('sessionStorage'); // 這個分頁正在玩的局／所在的房間（重新整理不掉局）

const S = {
  mode: null,        // 'local'｜'host'｜'client'
  watch: false,      // 觀戰／投影（不佔座位）
  myPid: null,       // 這台裝置的座位；單機為 null（輪到誰就是誰）
  game: null,        // 權威狀態
  state: null,       // 顯示狀態
  queue: [],         // 等著播的新狀態
  lobby: null,       // 連線大廳（net.js）
  selected: null,    // 目前點選的物種代號
  confirm: null,     // 按過一次「抽掉」、等待確認的物種代號
  fx: null,          // 動畫：null＝跟著系統「減少動態效果」設定，true／false＝手動開關
  busy: false,       // 動畫播放中，不接受操作
  botTimer: null,
};

function show(id) {
  for (const sec of ['home', 'lobby', 'game', 'editor']) $(sec).classList.toggle('hidden', sec !== id);
  window.scrollTo(0, 0);
}

function toast(msg, ms) {
  const t = $('toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.add('hidden'), ms || 2800);
}
function netbar(msg) { const n = $('netbar'); if (msg) { n.textContent = msg; n.classList.remove('hidden'); } else n.classList.add('hidden'); }

// ───── 生態系（食物網資料）登記 ─────
// 內建：data/*.js 登記在 FW_DATA；自訂：老師用編輯器做的，存在 localStorage 'fwt-custom'
const Webs = {
  builtins() { return Object.values(window.FW_DATA || {}).sort((a, b) => (a.order || 99) - (b.order || 99)); },
  custom() { const c = store.get('fwt-custom'); return Array.isArray(c) ? c.filter(d => d && d.id && Array.isArray(d.species)) : []; },
  list() { return Webs.builtins().concat(Webs.custom()); },
  get(id) { return Webs.list().find(d => d.id === id) || Webs.builtins()[0]; },
  label(d) { return `${d.icon || '🌿'} ${d.title}（${d.species.length} 種）${d.custom ? ' · 自訂' : ''}${d.draft ? ' · 草案' : ''}`; },
};
S.webId = null;   // 首頁選的生態系（app-main.js 從設定讀進來）
function currentData() { return Webs.get(S.webId); }

// ───── 顯示佇列 ─────
// 直接換成某個狀態（新開局、加入房間、回首頁），清掉佇列與動畫
function resetDisplay(state) {
  Fx.skip();
  S.queue = [];
  S.state = state;
  S.selected = null; S.confirm = null;
  Dialogs.close();
  if (state) Render.all();
}
// 排進一個新狀態；比畫面上的多一步就播連鎖動畫
function showState(next) {
  S.queue.push(next);
  if (!S.busy) pump();
}
async function pump() {
  while (S.queue.length) {
    const next = S.queue.shift(), prev = S.state;
    const sameGame = prev && next && prev.gid === next.gid;
    if (sameGame && next.history.length === prev.history.length + 1) {
      S.selected = null; S.confirm = null;
      S.busy = true;
      Render.all();
      try { await Fx.play(prev, next); } catch (e) { console.error('動畫錯誤', e); }
      S.busy = false;
      if (S.state !== prev) continue;          // 動畫期間回首頁或重新開局了
      S.state = next;
      Render.all();
      chimeIfMyTurn(prev, next);
      if (next.phase === 'gameover') Dialogs.keystone();   // 塔倒（或平手）→ 關鍵物種卡
    } else {
      if (!sameGame || next.history.length !== prev.history.length) { S.selected = null; S.confirm = null; Dialogs.close(); }
      S.state = next;
      Render.all();
      if (sameGame) chimeIfMyTurn(prev, next);
      if (!sameGame && next && next.phase === 'gameover') Dialogs.keystone();
    }
  }
  while (idleWaiters.length) idleWaiters.shift()();
  runBots();
}
const idle = () => !S.busy && !S.queue.length;
// 剛輪到這台裝置的人時響一聲（連線時、或對電腦時電腦剛下完）
function chimeIfMyTurn(prev, next) { if (prev && next && isMyTurn(next) && !isMyTurn(prev)) Sfx.play('turn'); }
// 等畫面播完（測試與「送出後再做事」用）
const idleWaiters = [];
function whenIdle() { return idle() ? Promise.resolve() : new Promise(r => idleWaiters.push(r)); }

// ───── 輪到誰 ─────
function isMyTurn(s) {
  s = s || S.state;
  if (!s || s.phase !== 'play' || s.paused || s.players[s.current].bot) return false;
  if (S.mode === 'local') return true;
  return !S.watch && S.myPid === s.current;
}

// ───── 單機存檔 ─────
function saveLocal() {
  if (S.mode !== 'local' || !S.game) return;
  session.set('fwt-live', S.game);
  store.set('fwt-last', S.game);
}
function validSaved(g) { return g && g.v === 1 && g.data && Array.isArray(g.alive) && Array.isArray(g.players) ? g : null; }
const liveGame = () => validSaved(session.get('fwt-live'));
const savedGame = () => validSaved(store.get('fwt-last'));

function stopBots() { clearTimeout(S.botTimer); S.botTimer = null; }

// ───── 單機 ─────
function enterLocal(state) {
  if (typeof Net !== 'undefined') Net.leave(true);
  stopBots();
  session.del('fwt-net');
  S.mode = 'local'; S.watch = false; S.myPid = null; S.lobby = null;
  S.game = state;
  saveLocal();
  show('game');
  resetDisplay(state);
  runBots();
}
// players：名字陣列或 { name, bot } 陣列；opts：{ data, rules, hint, seed, first }（沒給 data 就用首頁選的生態系）
function localStart(players, opts) {
  opts = opts || {};
  enterLocal(Game.createGame(players, { data: opts.data || currentData(), rules: opts.rules, seed: opts.seed, first: opts.first, hint: opts.hint }));
}
function resumeGame(state) {
  try { Game.webOf(state); } catch (e) { console.warn('存檔無法讀取', e); session.del('fwt-live'); return; }
  enterLocal(state);
}

// ───── 套用動作（單機與房主才有權威狀態）─────
// 回傳錯誤訊息（成功時回傳 null）
function applyAuth(pid, action) {
  let next;
  try { next = Game.applyAction(S.game, pid, action); }
  catch (e) { return e.message; }
  commitAuth(next);
  return null;
}
function commitAuth(next) {
  S.game = next;
  if (S.mode === 'local') saveLocal();
  else if (S.mode === 'host') { Net.save(); Net.broadcast(); }
  showState(next);
}

// 這台裝置的人送出動作；回傳的 Promise 在畫面播完後完成
function send(action) {
  if (!S.game || S.busy) return Promise.resolve();
  if (S.mode === 'client') { Net.sendAction(action); return Promise.resolve(); }
  const pid = S.mode === 'host' ? S.myPid : S.game.current;
  const err = applyAuth(pid, action);
  if (err) toast('⚠️ ' + err);
  return whenIdle();
}

// 老師控制：暫停／繼續（單機或房主）
function teacherCmd(cmd) {
  if (!S.game || (S.mode !== 'local' && S.mode !== 'host')) return;
  let next;
  try { next = Game.hostCmd(S.game, cmd); } catch (e) { toast('⚠️ ' + e.message); return; }
  if (cmd === 'resume') stopBots();
  commitAuth(next);
}

// 輪到電腦：等畫面播完、再稍等一下才出手（讓大家看得到輪到誰）
function runBots() {
  stopBots();
  const s = S.game;
  if ((S.mode !== 'local' && S.mode !== 'host') || !s || s.phase !== 'play' || s.paused) return;
  if (!s.players[s.current].bot || !idle()) return;
  const delay = Fx.enabled() ? 900 : 150;
  S.botTimer = setTimeout(() => {
    S.botTimer = null;
    if (S.game !== s || !idle()) return;
    let action;
    try { action = Bot.choose(s); }
    catch (e) { console.error('電腦玩家錯誤', e); return; }
    const err = applyAuth(s.current, action);
    if (err) console.error('電腦玩家的動作被拒絕', err);
  }, delay);
}

function select(id) {
  if (S.busy) { Fx.skip(); return; }
  S.selected = S.selected === id ? null : id;
  S.confirm = null;
  Render.all();
}

// 「抽掉」要按兩次：第一次變成確認按鈕
function pressRemove(id) {
  if (S.busy || !isMyTurn()) return;
  if (S.confirm === id) send({ type: 'remove', species: id });
  else { S.confirm = id; Render.detail(); }
}

// 再玩一局：單機直接開新局；房主回大廳
function playAgain() {
  if (S.mode === 'host') { Net.backToLobby(); return; }
  if (S.mode !== 'local' || !S.state) return;
  localStart(S.state.players.map(p => ({ name: p.name, bot: p.bot })), { data: S.state.data, rules: S.state.rules, hint: S.state.hint });
}

function goHome() {
  stopBots();
  if (S.mode === 'host' || S.mode === 'client') Net.leave();
  session.del('fwt-live');            // 回首頁後重新整理就停在首頁；上一局仍可「繼續」
  S.mode = null; S.game = null; S.lobby = null; S.myPid = null; S.watch = false;
  resetDisplay(null);
  document.body.classList.remove('proj');
  netbar(null);
  show('home');
  window.dispatchEvent(new Event('fwt-home'));
}

window.__app = { S, Webs, localStart, resumeGame, send, select, pressRemove, goHome, teacherCmd, playAgain, isMyTurn, whenIdle, store, session };
