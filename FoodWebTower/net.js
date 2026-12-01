/* 食物網疊疊樂 — 連線對戰（沿用演化桌遊的架構）
 *
 * 房主的瀏覽器分頁就是伺服器：PeerJS 點對點連線，配對伺服器在 config.js 設定（預設 PeerJS 公共伺服器）。
 * 房主是唯一的裁判：加入者只送 { t:'act', action }，房主用 game.js 判定後廣播
 * { t:'sync', lobby, state }。這個遊戲沒有隱藏資訊，所以直接送完整狀態。
 *
 * 訊息：
 *   加入者 → 房主：join { name, token }、watch、act { action }
 *   房主 → 加入者：welcome { pid, code, watch }、sync { lobby, state }、error { msg, fatal }
 */
'use strict';
const Net = (() => {
  const PREFIX = 'fwtower-ymhs-';
  const MAX_PLAYERS = 4;
  const N = { peer: null, conn: null, conns: {}, watchers: [], code: null, retry: 0, retryTimer: null, name: '' };

  function peerOpts() { const c = (window.FW_CONFIG && FW_CONFIG.peer) || null; return Object.assign({ debug: 1 }, c || {}); }
  function genCode() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)]; return s; }
  function randToken() { return Math.random().toString(36).slice(2) + Date.now().toString(36); }
  // 身分代碼存在 sessionStorage：同一分頁重新整理可回到原座位，不同分頁算不同玩家
  function tokenFor(code) {
    const k = 'fwt-token-' + code;
    let t = session.get(k);
    if (!t) { t = randToken(); session.set(k, t); }
    return t;
  }
  const peerOk = () => typeof Peer !== 'undefined';

  // ───────────────────────── 房主 ─────────────────────────
  // opts：{ rules, hint }
  function hostCreate(name, opts) {
    if (!peerOk()) { toast('連線元件載入失敗，請確認網路'); return; }
    enterNet('host');
    N.code = genCode();
    S.myPid = 0;
    S.lobby = { code: N.code, players: [{ name, token: tokenFor(N.code), connected: true, bot: null }], rules: opts.rules, hint: !!opts.hint, webId: opts.webId || null };
    S.game = null;
    session.set('fwt-net', { role: 'host' });
    renderLobbyOrGame();
    openHostPeer(false);
  }
  function hostSaved() {
    const s = store.get('fwt-host');
    return s && s.code && s.lobby && Date.now() - (s.t || 0) < 1000 * 60 * 60 * 12 ? s : null;
  }
  function hostResume() {
    const saved = hostSaved();
    if (!saved || !peerOk()) return false;
    enterNet('host');
    N.code = saved.code;
    S.myPid = 0;
    S.lobby = saved.lobby;
    S.lobby.players.forEach((p, i) => { p.connected = i === 0 || !!p.bot; });
    S.game = saved.game || null;
    session.set('fwt-net', { role: 'host' });
    renderLobbyOrGame();
    openHostPeer(true);
    return true;
  }
  function openHostPeer(isResume, tries) {
    tries = tries || 0;
    netbar('正在建立房間……');
    const peer = new Peer(PREFIX + N.code, peerOpts());
    N.peer = peer;
    peer.on('open', () => {
      peer.wasOpen = true;
      netbar(null);
      save(); broadcast();
      if (isResume) toast('已恢復房間，其他玩家會自動重新連線');
    });
    peer.on('connection', conn => {
      conn.on('data', msg => hostHandle(conn, msg));
      conn.on('close', () => hostDrop(conn));
      conn.on('error', () => hostDrop(conn));
    });
    peer.on('disconnected', () => { if (!peer.destroyed) { netbar('與連線伺服器中斷，重新連線中……'); setTimeout(() => !peer.destroyed && peer.reconnect(), 1500); } });
    peer.on('error', err => {
      if (N.peer !== peer) return;
      if (err.type === 'unavailable-id' && peer.wasOpen) {
        netbar('與連線伺服器重新連線中……');
        setTimeout(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 5000);
        return;
      }
      if (err.type === 'unavailable-id') {
        peer.destroy();
        if (!isResume && (S.game || S.lobby.players.length > 1)) isResume = true;   // 已經有人加入的房間不換代碼
        if (isResume && tries < 15) { netbar(`房間代碼仍被佔用，4 秒後重試（${tries + 1}/15）……`); setTimeout(() => openHostPeer(true, tries + 1), 4000); }
        else if (!isResume) { N.code = genCode(); S.lobby.code = N.code; S.lobby.players[0].token = tokenFor(N.code); renderLobbyOrGame(); openHostPeer(false); }
        else { netbar(null); toast('無法恢復房間，請重新建立', 4000); }
      } else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) {
        netbar('連線伺服器有問題（' + err.type + '），正在重試……');
        setTimeout(() => { if (!peer.destroyed && peer.disconnected) peer.reconnect(); }, 4000);
      } else console.warn('peer error', err.type, err);
    });
  }
  function hostDrop(conn) {
    if (conn.watch) { N.watchers = N.watchers.filter(c => c !== conn); broadcast(); return; }
    if (conn.pid == null || N.conns[conn.pid] !== conn) return;
    delete N.conns[conn.pid];
    if (S.lobby.players[conn.pid]) S.lobby.players[conn.pid].connected = false;
    save(); broadcast();
  }
  function hostHandle(conn, msg) {
    if (!msg || typeof msg !== 'object' || S.mode !== 'host') return;
    if (msg.t === 'join') {
      const name = String(msg.name || '').trim().slice(0, 10) || '玩家';
      const token = String(msg.token || '');
      let idx = S.lobby.players.findIndex(p => p.token === token && !p.bot);
      if (idx < 0) {
        if (S.game) return conn.send({ t: 'error', msg: '遊戲已經開始，無法加入新玩家；可以改用「📺 觀戰」', fatal: true });
        if (S.lobby.players.length >= MAX_PLAYERS) return conn.send({ t: 'error', msg: `房間已滿（最多 ${MAX_PLAYERS} 人）`, fatal: true });
        S.lobby.players.push({ name, token, connected: true, bot: null });
        idx = S.lobby.players.length - 1;
      } else if (!S.game) S.lobby.players[idx].name = name;
      if (N.conns[idx] && N.conns[idx] !== conn) { try { N.conns[idx].close(); } catch (e) { /* 舊連線已斷 */ } }
      conn.pid = idx; N.conns[idx] = conn;
      S.lobby.players[idx].connected = true;
      conn.send({ t: 'welcome', pid: idx, code: N.code });
      save(); broadcast();
      return;
    }
    if (msg.t === 'watch') {
      conn.watch = true;
      N.watchers = N.watchers.filter(c => c !== conn && c.open !== false);
      N.watchers.push(conn);
      conn.send({ t: 'welcome', pid: null, watch: true, code: N.code });
      broadcast();
      return;
    }
    if (msg.t === 'act' && conn.pid != null) {
      if (!S.game) return;
      const err = applyAuth(conn.pid, msg.action);   // game.js 會檢查是不是這個人的回合
      if (err) conn.send({ t: 'error', msg: err });
    }
  }
  function publicLobby() {
    const L = S.lobby, w = Webs.get(L.webId);
    return { code: N.code, rules: L.rules, hint: L.hint, watchers: N.watchers.length,
      web: { id: w.id, title: w.title, icon: w.icon || '🌿', count: w.species.length, custom: !!w.custom, draft: !!w.draft },
      players: L.players.map(p => ({ name: p.name, connected: !!p.connected, bot: p.bot || null })) };
  }
  function broadcast() {
    if (S.mode !== 'host') return;
    const msg = { t: 'sync', lobby: publicLobby(), state: S.game };
    for (const pid in N.conns) { try { N.conns[pid].send(msg); } catch (e) { /* 斷線的會在 close 事件處理 */ } }
    for (const c of N.watchers) { try { c.send(msg); } catch (e) { /* 同上 */ } }
    if (!S.game) renderLobbyOrGame();
    else Render.top();
  }
  function save() { if (S.mode === 'host') store.set('fwt-host', { code: N.code, lobby: S.lobby, game: S.game, t: Date.now() }); }

  function addBot(level) {
    if (S.mode !== 'host' || S.game) return;
    if (S.lobby.players.length >= MAX_PLAYERS) { toast(`房間已滿（最多 ${MAX_PLAYERS} 人）`); return; }
    const n = S.lobby.players.filter(p => p.bot).length + 1;
    S.lobby.players.push({ name: `電腦 ${n}`, token: 'bot-' + randToken(), connected: true, bot: level === 'hard' ? 'hard' : 'easy' });
    save(); broadcast();
  }
  function removePlayer(i) {
    if (S.mode !== 'host' || S.game || i <= 0) return;
    const p = S.lobby.players[i]; if (!p) return;
    if (!p.bot) { const c = N.conns[i]; if (c) { try { c.send({ t: 'error', msg: '房主把你移出房間', fatal: true }); } catch (e) { /* 已斷 */ } } }
    // 移除座位後，後面的人座位往前移
    S.lobby.players.splice(i, 1);
    const conns = {};
    for (const k in N.conns) { const pid = +k; if (pid === i) continue; const c = N.conns[k]; c.pid = pid > i ? pid - 1 : pid; conns[c.pid] = c; try { c.send({ t: 'welcome', pid: c.pid, code: N.code }); } catch (e) { /* 已斷 */ } }
    N.conns = conns;
    save(); broadcast();
  }
  function setRules(rules, hint, webId) {
    if (S.mode !== 'host' || S.game) return;
    S.lobby.rules = rules; S.lobby.hint = !!hint;
    if (webId) S.lobby.webId = webId;
    save(); broadcast();
  }
  function start() {
    if (S.mode !== 'host' || S.game) return;
    if (S.lobby.players.length < 2) { toast('至少要 2 位玩家（可以加電腦玩家）'); return; }
    S.game = Game.createGame(S.lobby.players.map(p => ({ name: p.name, bot: p.bot })), { data: Webs.get(S.lobby.webId), rules: S.lobby.rules, hint: S.lobby.hint });
    save(); broadcast();
    show('game');
    resetDisplay(S.game);
    runBots();
  }
  function backToLobby() {
    if (S.mode !== 'host') return;
    stopBots();
    S.game = null;
    save(); broadcast();
    resetDisplay(null);
    renderLobbyOrGame();
  }
  // 房主替離線玩家出手（由簡單電腦代打一步）
  function proxyMove() {
    const s = S.game;
    if (S.mode !== 'host' || !s || s.phase !== 'play' || s.paused || !idle()) return;
    const p = S.lobby.players[s.current];
    if (!p || p.bot || p.connected) { toast('目前輪到的玩家在線上'); return; }
    const err = applyAuth(s.current, Bot.choose(s, { level: 'easy' }));
    if (err) toast('⚠️ ' + err); else toast(`已替 ${p.name} 出手一步`);
  }

  // ───────────────────────── 加入者／觀戰 ─────────────────────────
  function clientJoin(code, name, watch) {
    code = String(code || '').toUpperCase().trim();
    if (!/^[A-Z0-9]{4}$/.test(code)) { toast('房間代碼是 4 個字元'); return; }
    if (!watch && !name) { toast('請先輸入名字'); return; }
    if (!peerOk()) { toast('連線元件載入失敗，請確認網路'); return; }
    enterNet('client');
    S.watch = !!watch; N.code = code; N.name = name || '觀戰';
    document.body.classList.toggle('proj', !!watch);
    session.set('fwt-net', { role: 'client', code, watch: !!watch, name: N.name });
    store.set('fwt-last-room', code);
    show('lobby'); Render.lobby();
    netbar('連線中……');
    const peer = new Peer(peerOpts());
    N.peer = peer;
    peer.on('open', () => clientConnect());
    peer.on('error', err => {
      if (N.peer !== peer) return;
      if (err.type === 'peer-unavailable' && S.myPid == null && !S.lobby) { toast('找不到房間 ' + N.code + '，請確認代碼、房主是否已建立房間', 4500); goHome(); }
      else if (err.type === 'peer-unavailable') clientRetry('找不到房間 ' + N.code + '（房主可能暫時離開）');
      else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) netbar('連線伺服器有問題，重試中……');
      else console.warn(err.type, err);
    });
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => !peer.destroyed && peer.reconnect(), 1500); });
  }
  function clientConnect() {
    if (S.mode !== 'client') return;
    const old = N.conn;
    const conn = N.peer.connect(PREFIX + N.code, { reliable: true });
    N.conn = conn;
    if (old && old !== conn) { try { old.close(); } catch (e) { /* 已斷 */ } }
    const timer = setTimeout(() => { if (N.conn === conn && !conn.open) { try { conn.close(); } catch (e) { /* 已斷 */ } clientRetry('連線逾時'); } }, 12000);
    conn.on('open', () => {
      if (N.conn !== conn) { try { conn.close(); } catch (e) { /* 已斷 */ } return; }
      clearTimeout(timer); N.retry = 0; netbar(null);
      conn.send(S.watch ? { t: 'watch' } : { t: 'join', name: N.name, token: tokenFor(N.code) });
    });
    conn.on('data', msg => {
      if (N.conn !== conn || !msg) return;
      if (msg.t === 'welcome') { S.myPid = msg.pid; if (S.state) Render.all(); else Render.lobby(); }
      else if (msg.t === 'sync') onSync(msg.lobby, msg.state);
      else if (msg.t === 'error') { toast('⚠️ ' + msg.msg, 4000); if (msg.fatal) goHome(); }
    });
    conn.on('close', () => { if (N.conn === conn && S.mode === 'client') clientRetry('和房主的連線中斷了'); });
  }
  function clientRetry(why) {
    if (S.mode !== 'client') return;
    clearTimeout(N.retryTimer);
    N.retry++;
    if (N.retry > 40) { netbar(why + '，已停止重試。請重新整理頁面再加入。'); return; }
    netbar(`${why}，3 秒後重新連線（第 ${N.retry} 次）……`);
    N.retryTimer = setTimeout(() => { if (N.peer && !N.peer.destroyed && N.peer.open) clientConnect(); }, 3000);
  }
  // 收到房主的狀態
  function onSync(lobby, state) {
    S.lobby = lobby;
    if (!state) {
      S.game = null;
      if (S.state) resetDisplay(null);
      renderLobbyOrGame();
      return;
    }
    const fresh = !S.state || S.state.gid !== state.gid;
    S.game = state;
    if (fresh) { show('game'); resetDisplay(state); }
    else showState(state);
  }
  function sendAction(action) {
    if (!N.conn || !N.conn.open) { toast('尚未連上房主，請稍等'); return; }
    N.conn.send({ t: 'act', action });
  }

  // ───────────────────────── 共用 ─────────────────────────
  function enterNet(mode) {
    leave(true);
    stopBots();
    session.del('fwt-live');
    S.mode = mode; S.watch = false; S.myPid = null; S.game = null; S.lobby = null;
    resetDisplay(null);
  }
  function renderLobbyOrGame() {
    if (S.game) { show('game'); if (!S.state) resetDisplay(S.game); return; }
    show('lobby');
    Render.lobby();
  }
  // quiet：換模式時順手清掉，不動畫面
  function leave(quiet) {
    clearTimeout(N.retryTimer);
    if (N.peer) { try { N.peer.destroy(); } catch (e) { /* 已關 */ } }
    if (!quiet && S.mode === 'host' && (!S.game || S.game.phase === 'gameover')) store.del('fwt-host');
    Object.assign(N, { peer: null, conn: null, conns: {}, watchers: [], code: null, retry: 0 });
    if (!quiet) { session.del('fwt-net'); netbar(null); }
  }
  // 重新整理頁面時，自動回到原本的房間
  function autoResume() {
    const ss = session.get('fwt-net');
    if (!ss) return false;
    if (ss.role === 'host') return hostResume();
    if (ss.role === 'client' && ss.code) { clientJoin(ss.code, ss.name, ss.watch); return true; }
    return false;
  }

  window.addEventListener('beforeunload', e => {
    if (S.mode === 'host' && S.game && S.game.phase === 'play') { e.preventDefault(); e.returnValue = ''; }
  });

  return {
    hostCreate, hostResume, hostSaved, addBot, removePlayer, setRules, start, backToLobby, proxyMove,
    clientJoin, sendAction, broadcast, save, leave, autoResume, publicLobby,
    code: () => N.code, watchers: () => N.watchers.length, connectedOf: pid => !!(S.lobby && S.lobby.players[pid] && S.lobby.players[pid].connected),
  };
})();
