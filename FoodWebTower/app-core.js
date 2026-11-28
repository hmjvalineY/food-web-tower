/* 食物網疊疊樂 — 單機流程、電腦玩家、存檔與畫面狀態
 * 第二階段連線時，在這裡加上 host／client 模式（沿用演化桌遊 app-core.js 的寫法），
 * 送出動作一律經過 send(action)，規則判定都在 game.js。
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
const store = makeStore('localStorage');     // 設定、玩家名單、上一局（關掉瀏覽器也記得）
const session = makeStore('sessionStorage'); // 這個分頁正在玩的局（重新整理不掉局）

const S = {
  mode: null,        // 'local'（第二階段加 'host'／'client'）
  state: null,       // game.js 的狀態
  selected: null,    // 目前點選的物種代號
  confirm: null,     // 按過一次「抽掉」、等待確認的物種代號
  fx: null,          // 動畫：null＝跟著系統「減少動態效果」設定，true／false＝手動開關
  busy: false,       // 動畫播放中，不接受操作
  botTimer: null,
};

function show(id) {
  for (const sec of ['home', 'game']) $(sec).classList.toggle('hidden', sec !== id);
  window.scrollTo(0, 0);
}

function toast(msg) {
  console.warn(msg);
  const b = $('banner');
  b.textContent = msg; b.className = 'banner';
  clearTimeout(toast.t); toast.t = setTimeout(() => { if (S.state && S.state.phase === 'play') b.classList.add('hidden'); }, 2500);
}

function currentData() { return window.FW_DATA['pond-taoyuan']; }

// ───── 存檔 ─────
function saveGame() {
  if (!S.state) return;
  session.set('fwt-live', S.state);
  store.set('fwt-last', S.state);
}
function validSaved(g) { return g && g.v === 1 && g.data && Array.isArray(g.alive) && Array.isArray(g.players) ? g : null; }
const liveGame = () => validSaved(session.get('fwt-live'));
const savedGame = () => validSaved(store.get('fwt-last'));

function stopBots() { clearTimeout(S.botTimer); S.botTimer = null; }

function enterGame(state) {
  if (typeof Fx !== 'undefined') Fx.skip();     // Fx、Dialogs 是 const 全域變數（不在 window 上），用 typeof 判斷
  if (typeof Dialogs !== 'undefined') Dialogs.close();
  stopBots();
  S.mode = 'local';
  S.state = state;
  S.selected = null; S.confirm = null;
  saveGame();
  show('game');
  Render.all();
  runBots();
}

// players：名字陣列或 { name, bot } 陣列；opts：{ rules, hint, seed, first }
function localStart(players, opts) {
  opts = opts || {};
  enterGame(Game.createGame(players, { data: currentData(), rules: opts.rules, seed: opts.seed, first: opts.first, hint: opts.hint }));
}

function resumeGame(state) {
  try { Game.webOf(state); } catch (e) { console.warn('存檔無法讀取', e); session.del('fwt-live'); return; }
  enterGame(state);
}

const isBotTurn = s => !!(s && s.phase === 'play' && s.players[s.current].bot);

// 送出動作（單機直接套用；連線時改成送給房主）
async function send(action) {
  if (!S.state || S.busy) return;
  const prev = S.state;
  let next;
  try {
    next = Game.applyAction(prev, prev.current, action);
  } catch (e) {
    toast('⚠️ ' + e.message);
    return;
  }
  S.selected = null; S.confirm = null;
  // 先存新狀態：動畫播到一半重新整理，也會直接看到結果
  session.set('fwt-live', next); store.set('fwt-last', next);
  // 先用「抽之前」的盤面播連鎖動畫，播完再換成新狀態
  S.busy = true;
  Render.all();
  try { await Fx.play(prev, next); }
  catch (e) { console.error('動畫錯誤', e); }
  finally { S.busy = false; }
  if (S.state !== prev) return;   // 動畫期間回首頁或重新開局了
  S.state = next;
  Render.all();
  if (next.phase === 'gameover') Dialogs.keystone();   // 塔倒（或平手）→ 關鍵物種卡
  else runBots();
}

// 輪到電腦：稍等一下再出手（讓大家看得到輪到誰）
function runBots() {
  stopBots();
  const s = S.state;
  if (!isBotTurn(s) || S.busy) return;
  const delay = Fx.enabled() ? 900 : 150;
  S.botTimer = setTimeout(() => {
    S.botTimer = null;
    if (S.state !== s || S.busy) return;
    let action;
    try { action = Bot.choose(s); }
    catch (e) { console.error('電腦玩家錯誤', e); return; }
    send(action);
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
  if (S.busy || isBotTurn(S.state)) return;
  if (S.confirm === id) send({ type: 'remove', species: id });
  else { S.confirm = id; Render.detail(); }
}

function goHome() {
  Fx.skip(); Dialogs.close(); stopBots();
  session.del('fwt-live');            // 回首頁後重新整理就停在首頁；上一局仍可「繼續」
  S.state = null; S.mode = null;
  show('home');
  window.dispatchEvent(new Event('fwt-home'));
}

window.__app = { S, localStart, resumeGame, send, select, pressRemove, goHome, store, session };
