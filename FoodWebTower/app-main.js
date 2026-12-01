/* 食物網疊疊樂 — 首頁（同一台裝置／連線對戰、設定）、大廳、頂列選單與事件綁定（最後載入） */
'use strict';
(function () {
  const MAX_PLAYERS = 4;
  const DEFAULT_PLAYERS = [{ name: '小明', bot: null }, { name: '小華', bot: null }];
  const TYPE_LABEL = { '': '👤 人類', easy: '🤖 簡單電腦', hard: '🤖 困難電腦' };

  // ───── 首頁：同一台裝置／連線對戰 ─────
  function setHomeMode(m) {
    document.querySelectorAll('.modes [data-mode]').forEach(b => { const on = b.dataset.mode === m; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $('paneLocal').classList.toggle('hidden', m !== 'local');
    $('localStartRow').classList.toggle('hidden', m !== 'local');
    $('paneNet').classList.toggle('hidden', m !== 'net');
    store.set('fwt-home-mode', m);
  }
  document.querySelector('.modes').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) setHomeMode(b.dataset.mode); });

  // ───── 玩家列表（同一台裝置） ─────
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

  // ───── 設定（首頁與房主的大廳共用同一塊） ─────
  const SET_DEFAULT = { web: 'pond-taoyuan', collapse: 's0.25', starve: '0.5', topDown: true, hint: false, fx: 'auto' };
  // 生態系選單（內建＋自訂）
  function fillWebs() {
    const cur = $('setWeb').value || S.webId;
    $('setWeb').innerHTML = Webs.list().map(d => `<option value="${esc(d.id)}">${esc(Webs.label(d))}</option>`).join('');
    $('setWeb').value = cur && Webs.list().some(d => d.id === cur) ? cur : Webs.builtins()[0].id;
    showWeb();
  }
  function showWeb() {
    S.webId = $('setWeb').value;
    const d = Webs.get(S.webId);
    $('webBlurb').textContent = d.blurb || '';
  }
  window.addEventListener('fwt-webs', fillWebs);   // 編輯器存檔後更新選單
  $('btnEditor').addEventListener('click', () => Editor.open());
  function loadSettings() {
    const s = Object.assign({}, SET_DEFAULT, store.get('fwt-settings') || {});
    fillWebs();
    $('setWeb').value = Webs.list().some(d => d.id === s.web) ? s.web : SET_DEFAULT.web;
    showWeb();
    $('setCollapse').value = s.collapse; $('setStarve').value = s.starve;
    $('setTopDown').checked = !!s.topDown; $('setHint').checked = !!s.hint; $('setFx').value = s.fx;
    if (!$('setCollapse').value) $('setCollapse').value = SET_DEFAULT.collapse;   // 存的值已不在選單裡
    if (!$('setStarve').value) $('setStarve').value = SET_DEFAULT.starve;
    applyFx();
  }
  function readSettings() {
    const s = { web: $('setWeb').value, collapse: $('setCollapse').value, starve: $('setStarve').value, topDown: $('setTopDown').checked, hint: $('setHint').checked, fx: $('setFx').value };
    store.set('fwt-settings', s);
    applyFx();
    showWeb();
    return s;
  }
  function applyFx() { const v = $('setFx').value; S.fx = v === 'on' ? true : v === 'off' ? false : null; }
  function rulesFrom(s) {
    const r = { starveBelow: +s.starve, topDown: !!s.topDown };
    if (s.collapse[0] === 's') r.collapseShare = +s.collapse.slice(1); else r.collapseAt = +s.collapse.slice(1);
    return r;
  }
  $('settingsWrap').addEventListener('change', () => {
    const s = readSettings();
    if (S.mode === 'host' && !S.game) Net.setRules(rulesFrom(s), s.hint, s.web);
  });
  $('btnResetSettings').addEventListener('click', () => {
    const web = $('setWeb').value;   // 恢復預設值不改生態系
    store.set('fwt-settings', Object.assign({}, SET_DEFAULT, { web })); loadSettings();
    if (S.mode === 'host' && !S.game) { const s = readSettings(); Net.setRules(rulesFrom(s), s.hint, s.web); }
  });
  // 設定區（含生態系選單）跟著畫面移動：房主在大廳時搬到大廳裡，回首頁再搬回來
  function placeSettings() {
    const inLobby = S.mode === 'host' && !$('lobby').classList.contains('hidden');
    const slot = inLobby ? $('lobbySettingsSlot') : $('homeSettingsSlot');
    if ($('settingsWrap').parentNode !== slot) slot.appendChild($('settingsWrap'));
    if (inLobby) $('settingsBox').open = true;
  }
  new MutationObserver(placeSettings).observe($('lobby'), { attributes: true, attributeFilter: ['class'] });

  // ───── 同一台裝置：開始／繼續 ─────
  $('btnStart').addEventListener('click', () => {
    readPlayers();
    const s = readSettings();
    localStart(players.map((p, i) => ({ name: p.name || `玩家 ${i + 1}`, bot: p.bot })), { rules: rulesFrom(s), hint: s.hint });
  });
  $('btnResume').addEventListener('click', () => { const g = savedGame(); if (g) resumeGame(g); });

  // ───── 連線對戰 ─────
  $('netName').value = store.get('fwt-name') || '';
  const netName = () => { const n = $('netName').value.trim(); if (n) store.set('fwt-name', n); return n; };
  $('btnCreate').addEventListener('click', () => {
    const name = netName(); if (!name) { toast('請先輸入你的名字'); $('netName').focus(); return; }
    const s = readSettings();
    Net.hostCreate(name, { rules: rulesFrom(s), hint: s.hint, webId: s.web });
  });
  $('btnHostResume').addEventListener('click', () => Net.hostResume());
  const join = watch => {
    const name = watch ? '觀戰' : netName();
    if (!watch && !name) { toast('請先輸入你的名字'); $('netName').focus(); return; }
    Net.clientJoin($('codeInput').value, name, watch);
  };
  $('btnJoin').addEventListener('click', () => join(false));
  $('btnWatch').addEventListener('click', () => join(true));
  $('codeInput').addEventListener('keydown', e => { if (e.key === 'Enter') join(false); });
  $('codeInput').addEventListener('input', () => { $('codeInput').value = $('codeInput').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });

  // ───── 大廳 ─────
  $('btnAddEasy').addEventListener('click', () => Net.addBot('easy'));
  $('btnAddHard').addEventListener('click', () => Net.addBot('hard'));
  $('btnLobbyStart').addEventListener('click', () => Net.start());
  $('plist').addEventListener('click', e => { const k = e.target.closest('[data-kick]'); if (k) Net.removePlayer(+k.dataset.kick); });
  $('btnLeave').addEventListener('click', () => {
    if (S.mode === 'host' && !confirm('確定關閉房間？所有人都會離開。')) return;
    goHome();
  });

  function refreshHome() {
    const g = savedGame();
    $('btnResume').classList.toggle('hidden', !(g && g.phase === 'play'));
    const h = Net.hostSaved();
    $('btnHostResume').classList.toggle('hidden', !h);
    if (h) $('hostResumeCode').textContent = h.code;
    placeSettings();
  }
  window.addEventListener('fwt-home', refreshHome);

  // ───── 遊戲畫面 ─────
  $('btnHome').addEventListener('click', () => {
    if (S.mode === 'host' && S.game && S.game.phase === 'play' && !confirm('確定離開？房間會暫停，之後可以在首頁「繼續主持房間」。')) return;
    goHome();
  });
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
    if (a.dataset.act === 'again') playAgain();
    else if (a.dataset.act === 'home') goHome();
    else if (a.dataset.act === 'keystone') Dialogs.keystone();
    else if (a.dataset.act === 'lab') Dialogs.lab('exp');
  });
  // 投影模式
  $('btnProj').addEventListener('click', () => { document.body.classList.toggle('proj'); Render.links(); });
  // 音效：頂列按鈕與設定的勾選框同步
  function showSfx() { $('btnSfx').textContent = Sfx.isOn() ? '🔊' : '🔇'; $('setSfx').checked = Sfx.isOn(); }
  $('btnSfx').addEventListener('click', () => { Sfx.setOn(!Sfx.isOn()); showSfx(); toast(Sfx.isOn() ? '音效：開' : '音效：關', 1200); });
  $('setSfx').addEventListener('change', () => { Sfx.setOn($('setSfx').checked); showSfx(); });
  showSfx();
  // 老師選單
  $('btnHostMenu').addEventListener('click', e => { e.stopPropagation(); $('hostMenu').classList.toggle('hidden'); });
  document.addEventListener('click', e => { if (!e.target.closest('.menu-wrap')) $('hostMenu').classList.add('hidden'); });
  $('hostMenu').addEventListener('click', e => {
    const b = e.target.closest('[data-cmd]'); if (!b || b.disabled) return;
    $('hostMenu').classList.add('hidden');
    const c = b.dataset.cmd;
    if (c === 'pause' || c === 'resume') teacherCmd(c);
    else if (c === 'proxy') Net.proxyMove();
    else if (c === 'lobby') { if (S.game && S.game.phase === 'play' && !confirm('目前這局還沒結束，確定回大廳？')) return; Net.backToLobby(); }
  });

  // 視窗大小改變時重畫連線
  if (window.ResizeObserver) new ResizeObserver(() => Render.links()).observe($('tower'));
  else window.addEventListener('resize', () => Render.links());

  // ───── 安裝成 App（PWA）：只在網址上執行時啟用（直接開本機檔案時瀏覽器不允許） ─────
  if (location.protocol.startsWith('http')) {
    const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.appendChild(l);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn('離線快取註冊失敗', e));
  }
  let installPrompt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; $('btnInstall').classList.remove('hidden'); });
  $('btnInstall').addEventListener('click', async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    try { await installPrompt.userChoice; } catch (e) { /* 使用者取消 */ }
    installPrompt = null; $('btnInstall').classList.add('hidden');
  });
  window.addEventListener('appinstalled', () => toast('已安裝！可以從主畫面或開始選單開啟', 3000));

  // ───── 啟動 ─────
  drawPlayers();
  loadSettings();
  const qp = new URLSearchParams(location.search);
  if (qp.get('room')) { $('codeInput').value = qp.get('room').toUpperCase().slice(0, 4); setHomeMode('net'); }
  else setHomeMode(store.get('fwt-home-mode') === 'net' ? 'net' : 'local');
  refreshHome();
  if (Net.autoResume()) return;     // 重新整理時回到原本的房間
  const live = liveGame();          // 這個分頁剛才在玩的局（重新整理不掉局）
  if (live) resumeGame(live);
})();
