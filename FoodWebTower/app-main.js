/* 食物網疊疊樂 — 首頁（玩家、設定、繼續上一局）與事件綁定（最後載入） */
'use strict';
(function () {
  const MAX_PLAYERS = 4;
  const DEFAULT_PLAYERS = [{ name: '小明', bot: null }, { name: '小華', bot: null }];
  const TYPE_LABEL = { '': '👤 人類', easy: '🤖 簡單電腦', hard: '🤖 困難電腦' };

  // ───── 玩家列表 ─────
  let players = (store.get('fwt-players') || DEFAULT_PLAYERS).slice(0, MAX_PLAYERS);
  if (players.length < 2) players = DEFAULT_PLAYERS.slice();
  function drawPlayers() {
    $('players').innerHTML = players.map((p, i) => `<div class="pl-row" data-i="${i}">
      <span class="pl-no">${i + 1}</span>
      <input class="pl-name" maxlength="10" placeholder="玩家 ${i + 1}" value="${esc(p.name || '')}" aria-label="玩家 ${i + 1} 的名字">
      <select class="pl-type" aria-label="玩家 ${i + 1} 是人還是電腦">${Object.entries(TYPE_LABEL).map(([v, t]) => `<option value="${v}"${(p.bot || '') === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <button class="btn small ghost pl-del" title="移除這位玩家"${players.length <= 2 ? ' disabled' : ''}>✕</button></div>`).join('');
    $('btnAddPlayer').disabled = players.length >= MAX_PLAYERS;
  }
  function readPlayers() {
    players = [...document.querySelectorAll('#players .pl-row')].map(row => ({
      name: row.querySelector('.pl-name').value.trim(),
      bot: row.querySelector('.pl-type').value || null,
    }));
    store.set('fwt-players', players);
  }
  $('players').addEventListener('input', readPlayers);
  $('players').addEventListener('change', readPlayers);
  $('players').addEventListener('click', e => {
    const d = e.target.closest('.pl-del'); if (!d) return;
    readPlayers(); players.splice(+d.closest('.pl-row').dataset.i, 1); store.set('fwt-players', players); drawPlayers();
  });
  $('btnAddPlayer').addEventListener('click', () => {
    readPlayers(); if (players.length >= MAX_PLAYERS) return;
    players.push({ name: '', bot: null }); store.set('fwt-players', players); drawPlayers();
  });

  // ───── 設定 ─────
  const SET_DEFAULT = { collapse: 's0.25', starve: '0.5', topDown: true, hint: false, fx: 'auto' };
  function loadSettings() {
    const s = Object.assign({}, SET_DEFAULT, store.get('fwt-settings') || {});
    $('setCollapse').value = s.collapse; $('setStarve').value = s.starve;
    $('setTopDown').checked = !!s.topDown; $('setHint').checked = !!s.hint; $('setFx').value = s.fx;
    if (!$('setCollapse').value) $('setCollapse').value = SET_DEFAULT.collapse;   // 存的值已不在選單裡
    if (!$('setStarve').value) $('setStarve').value = SET_DEFAULT.starve;
    applyFx();
  }
  function readSettings() {
    const s = { collapse: $('setCollapse').value, starve: $('setStarve').value, topDown: $('setTopDown').checked, hint: $('setHint').checked, fx: $('setFx').value };
    store.set('fwt-settings', s);
    applyFx();
    return s;
  }
  function applyFx() { const v = $('setFx').value; S.fx = v === 'on' ? true : v === 'off' ? false : null; }
  function rulesFrom(s) {
    const r = { starveBelow: +s.starve, topDown: !!s.topDown };
    if (s.collapse[0] === 's') r.collapseShare = +s.collapse.slice(1); else r.collapseAt = +s.collapse.slice(1);
    return r;
  }
  $('settingsBox').addEventListener('change', readSettings);
  $('btnResetSettings').addEventListener('click', () => { store.set('fwt-settings', SET_DEFAULT); loadSettings(); });

  // ───── 開始／繼續 ─────
  $('btnStart').addEventListener('click', () => {
    readPlayers();
    const s = readSettings();
    localStart(players.map((p, i) => ({ name: p.name || `玩家 ${i + 1}`, bot: p.bot })), { rules: rulesFrom(s), hint: s.hint });
  });
  $('btnResume').addEventListener('click', () => { const g = savedGame(); if (g) resumeGame(g); });
  function refreshResume() { const g = savedGame(); $('btnResume').classList.toggle('hidden', !(g && g.phase === 'play')); }
  window.addEventListener('fwt-home', refreshResume);

  // ───── 遊戲畫面事件 ─────
  $('btnHome').addEventListener('click', goHome);
  $('rows').addEventListener('click', e => { const b = e.target.closest('.sp'); if (b) select(b.dataset.id); });
  $('detail').addEventListener('click', e => {
    const c = e.target.closest('.chip[data-id]'); if (c) { select(c.dataset.id); return; }
    const a = e.target.closest('[data-act]'); if (!a) return;
    if (a.dataset.act === 'skip') Fx.skip();
    else if (a.dataset.act === 'remove') pressRemove(a.dataset.id);
    else if (a.dataset.act === 'cancel') { S.confirm = null; Render.detail(); }
  });
  $('banner').addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    if (a.dataset.act === 'again') localStart(S.state.players.map(p => ({ name: p.name, bot: p.bot })), { rules: S.state.rules, hint: S.state.hint });
    else if (a.dataset.act === 'home') goHome();
    else if (a.dataset.act === 'keystone') Dialogs.keystone();
    else if (a.dataset.act === 'lab') Dialogs.lab('exp');
  });

  // 視窗大小改變時重畫連線
  if (window.ResizeObserver) new ResizeObserver(() => Render.links()).observe($('tower'));
  else window.addEventListener('resize', () => Render.links());

  // ───── 啟動 ─────
  drawPlayers();
  loadSettings();
  const live = liveGame();          // 這個分頁剛才在玩的局（重新整理不掉局）
  if (live) resumeGame(live);
  else refreshResume();
})();
