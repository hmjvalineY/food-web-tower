/* 食物網疊疊樂 — 單機流程與畫面狀態
 * 第二階段連線時，在這裡加上 host／client 模式（沿用演化桌遊 app-core.js 的寫法），
 * 送出動作一律經過 send(action)，規則判定都在 game.js。
 */
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const S = {
  mode: null,        // 'local'（第二階段加 'host'／'client'）
  state: null,       // game.js 的狀態
  selected: null,    // 目前點選的物種代號
  confirm: null,     // 按過一次「抽掉」、等待確認的物種代號
  fx: null,          // 動畫：null＝跟著系統「減少動態效果」設定，true／false＝手動開關
  busy: false,       // 動畫播放中，不接受操作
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

function localStart(names, opts) {
  opts = opts || {};
  // Fx、Dialogs 是 const 全域變數（不在 window 上），用 typeof 判斷
  if (typeof Fx !== 'undefined') Fx.skip();
  if (typeof Dialogs !== 'undefined') Dialogs.close();
  S.mode = 'local';
  S.state = Game.createGame(names, { data: currentData(), rules: opts.rules, seed: opts.seed, first: opts.first });
  S.selected = null; S.confirm = null;
  show('game');
  Render.all();
}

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
}

function select(id) {
  if (S.busy) { Fx.skip(); return; }
  S.selected = S.selected === id ? null : id;
  S.confirm = null;
  Render.all();
}

// 「抽掉」要按兩次：第一次變成確認按鈕
function pressRemove(id) {
  if (S.busy) return;
  if (S.confirm === id) send({ type: 'remove', species: id });
  else { S.confirm = id; Render.detail(); }
}

function goHome() { Fx.skip(); Dialogs.close(); S.state = null; S.mode = null; show('home'); }

window.__app = { S, localStart, send, select, pressRemove };
