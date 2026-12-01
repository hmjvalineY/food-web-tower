/* 食物網疊疊樂 — 畫面：頂列、塔、食性連線、說明區、紀錄 */
'use strict';
const Render = (() => {
  const LV_NAME = lv => lv === 1 ? '生產者' : `消費者 · 第 ${lv} 層`;

  // 被抽掉或死掉的物種：第幾步、怎麼消失的
  function goneInfo(s) {
    const web = Game.webOf(s), info = {};
    for (const m of s.history) {
      info[m.removed] = { turn: m.turn, how: 'removed', who: s.players[m.player].name };
      m.waves.forEach((w, i) => w.deaths.forEach(d => { info[d.id] = { turn: m.turn, wave: i + 1, how: d.cause, d, text: FW.describeDeath(web, d) }; }));
    }
    return info;
  }
  const pname = p => esc(p.name) + (p.bot ? ' 🤖' : '');
  const goneShort = g => g.how === 'removed' ? `第 ${g.turn} 步被抽掉` : g.how === 'starve' ? `第 ${g.turn} 步餓死` : `第 ${g.turn} 步被吃光`;

  function top() {
    const s = S.state;
    // 房間代碼與老師選單（連線時）
    const net = isNet();
    $('tbRoom').classList.toggle('hidden', !net);
    if (net) {
      const code = S.mode === 'host' ? Net.code() : S.lobby && S.lobby.code;
      const who = S.mode === 'host' ? '👑 房主' : S.watch ? '📺 觀戰' : (S.myPid != null && s ? `你是 ${esc(s.players[S.myPid].name)}` : '');
      $('tbRoom').innerHTML = `房間 <b>${esc(code || '')}</b>${who ? ' · ' + who : ''}`;
    }
    const canTeach = S.mode === 'host' || S.mode === 'local';
    $('btnHostMenu').classList.toggle('hidden', !canTeach || !s);
    if (!s) return;
    const web = Game.webOf(s);
    $('tbWeb').textContent = '· ' + web.title + (web.draft ? '（草案）' : '');
    if (s.phase === 'play') {
      const thr = FW.collapseThreshold(s.rules, s.alive.length - 1);
      const cur = s.players[s.current];
      const me = isNet() && S.myPid === s.current ? '（你）' : '';
      $('tbStatus').innerHTML = (s.paused ? '<span class="paused-tag">⏸️ 暫停中</span> ' : '') +
        `第 ${s.turn} 步 · 輪到 <b>${pname(cur)}${me}</b>${offline(s, s.current) ? ' <span class="off-tag">離線</span>' : ''} · 剩 ${s.alive.length} 種` +
        `<span class="thr">這一步帶走 ${thr} 種就會倒</span>` + (s.hint ? ' <span class="muted">🔍 提示模式</span>' : '');
    } else {
      $('tbStatus').innerHTML = `遊戲結束 · 共 ${s.history.length} 步`;
    }
    // 老師選單：依狀態啟用
    const m = $('hostMenu');
    m.querySelector('[data-cmd="pause"]').disabled = s.phase !== 'play' || s.paused;
    m.querySelector('[data-cmd="resume"]').disabled = !s.paused;
    m.querySelector('[data-cmd="proxy"]').classList.toggle('hidden', S.mode !== 'host');
    m.querySelector('[data-cmd="proxy"]').disabled = !(s.phase === 'play' && !s.paused && offline(s, s.current));
    m.querySelector('[data-cmd="lobby"]').classList.toggle('hidden', S.mode !== 'host');
  }

  function banner() {
    const s = S.state, b = $('banner'), web = Game.webOf(s);
    if (s.phase !== 'gameover') {
      if (s.paused) { b.className = 'banner pause'; b.dataset.over = '1'; b.innerHTML = '⏸️ 老師暫停了遊戲，請看前面。'; return; }
      if (!b.textContent || b.dataset.over) { b.className = 'banner hidden'; b.textContent = ''; delete b.dataset.over; }
      return;
    }
    const againBtn = S.mode === 'client' ? '<span class="muted">等房主開新的一局……</span>'
      : `<button class="btn primary" data-act="again">${S.mode === 'host' ? '回大廳再玩一局' : '再玩一次'}</button>`;
    const r = s.result, again = `<div class="actions" style="justify-content:center;margin-top:8px">` +
      (r.type === 'collapse' ? `<button class="btn" data-act="keystone">🔑 關鍵物種卡</button>` : '') +
      `<button class="btn" data-act="lab">🔬 生態實驗室</button>${againBtn}<button class="btn" data-act="home">${isNet() ? '離開房間' : '回首頁'}</button></div>`;
    b.dataset.over = '1';
    if (r.type === 'collapse') {
      const m = s.history[s.history.length - 1];
      b.className = 'banner';
      b.innerHTML = `🧱 <b>塔倒了！</b>${esc(s.players[r.loser].name)} 抽掉 <b>${esc(web.name(r.keystone))}</b>，一口氣帶走 ${m.total} 種。<br>` +
        `這一刻，<b>${esc(web.name(r.keystone))}</b> 就是這座生態系的關鍵物種。${again}`;
    } else {
      b.className = 'banner draw';
      b.innerHTML = `🌫️ 生態系被一點一點拆光了——平手。${again}`;
    }
  }

  function tower() {
    const s = S.state, web = Game.webOf(s), alive = new Set(s.alive), gone = goneInfo(s);
    const booming = new Set(s.booming || []);
    const sel = S.selected;
    const eatSet = new Set(sel ? web.eats[sel].filter(x => alive.has(x)) : []);
    const eatenSet = new Set(sel ? web.eatenBy[sel].filter(x => alive.has(x)) : []);
    const html = [];
    for (let lv = web.levels.length; lv >= 1; lv--) {
      html.push(`<div class="row" data-lv="${lv}">`);
      for (const id of web.levels[lv - 1]) {
        const sp = web.byId[id], g = gone[id];
        const cls = ['sp', 'lv' + Math.min(lv, 5)];
        if (g) cls.push('gone');
        if (booming.has(id) && !g) cls.push('booming');
        if (sel === id) cls.push('sel');
        else if (sel && !g) cls.push(eatSet.has(id) ? 'related-eat' : eatenSet.has(id) ? 'related-eaten' : 'faded');
        html.push(`<button class="${cls.join(' ')}" data-id="${id}" aria-label="${esc(sp.name)}${g ? '（' + goneShort(g) + '）' : ''}">` +
          (sp.alien ? '<span class="tag">外來</span>' : '') +
          (booming.has(id) && !g ? '<span class="boom emoji" title="失控爆量">🔥</span>' : '') +
          `<span class="icon">${sp.icon || '❔'}</span><span class="nm">${esc(sp.name)}</span>` +
          (g ? `<span class="why">${goneShort(g)}</span>` : '') + `</button>`);
      }
      html.push('</div>');
    }
    $('rows').innerHTML = html.join('');
    links();   // 同步畫（取位置時瀏覽器會先排版），之後的尺寸變化由 ResizeObserver 處理
  }

  // 食性連線：箭頭從食物（下方）指向吃牠的物種（上方）
  function links() {
    const s = S.state; if (!s) return;
    if (typeof Fx !== 'undefined' && Fx.isRunning()) return;   // 動畫中不重畫，保留淡出中的連線
    const web = Game.webOf(s), alive = new Set(s.alive), sel = S.selected;
    const tw = $('tower'), svg = $('links');
    const box = tw.getBoundingClientRect();
    if (!box.width) return;
    svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    const rect = {};
    for (const el of $('rows').querySelectorAll('.sp')) {
      const r = el.getBoundingClientRect();
      rect[el.dataset.id] = { l: r.left - box.left, r: r.right - box.left, t: r.top - box.top, b: r.bottom - box.top, cx: (r.left + r.right) / 2 - box.left };
    }
    // 端點在方塊上平均分開，線比較不會擠成一團
    const spread = (list, key, own) => {
      const ord = list.slice().sort((a, b) => rect[a].cx - rect[b].cx);
      const W = rect[own].r - rect[own].l;
      const out = {}; ord.forEach((x, i) => { out[x] = rect[own].l + W * (0.2 + 0.6 * (i + 1) / (ord.length + 1)); });
      return out;
    };
    const top = {}, bottom = {};
    for (const id of web.ids) {
      if (!alive.has(id)) continue;
      bottom[id] = spread(web.eats[id].filter(x => alive.has(x)), 'eats', id);      // 吃的東西從底部進來
      top[id] = spread(web.eatenBy[id].filter(x => alive.has(x)), 'eatenBy', id);   // 被吃從頂部出去
    }
    const paths = [];
    for (const c of web.ids) {
      if (!alive.has(c)) continue;
      for (const f of web.eats[c]) {
        if (!alive.has(f)) continue;
        const x1 = top[f][c], y1 = rect[f].t, x2 = bottom[c][f], y2 = rect[c].b + 2;
        const dy = Math.max(24, (y1 - y2) * 0.45);
        let cls = 'lk', mk = 'ah';
        if (sel === c) { cls += ' eat'; mk = 'ah-eat'; }
        else if (sel === f) { cls += ' eaten'; mk = 'ah-eaten'; }
        else if (sel) cls += ' dim';
        paths.push({ hi: sel === c || sel === f, d: `<path class="${cls}" data-f="${f}" data-c="${c}" d="M${x1.toFixed(1)},${y1.toFixed(1)} C${x1.toFixed(1)},${(y1 - dy).toFixed(1)} ${x2.toFixed(1)},${(y2 + dy).toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" marker-end="url(#${mk})"/>` });
      }
    }
    paths.sort((a, b) => a.hi - b.hi);   // 亮起來的線畫在最上面
    const marker = (id, color) => `<marker id="${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${color}"/></marker>`;
    svg.innerHTML = `<defs>${marker('ah', '#6f8b88')}${marker('ah-eat', '#2e9e5b')}${marker('ah-eaten', '#d0483a')}</defs>` + paths.map(p => p.d).join('');
  }

  function chip(web, id, kind, alive) {
    const g = !alive.has(id);
    return `<button class="chip ${kind}${g ? ' gone' : ''}" data-id="${id}">${web.byId[id].icon ? `<span class="emoji">${web.byId[id].icon}</span> ` : ''}${esc(web.name(id))}</button>`;
  }

  const isNet = () => S.mode === 'host' || S.mode === 'client';
  const offline = (s, pid) => isNet() && !s.players[pid].bot && !Net.connectedOf(pid);
  // 「輪到誰」的一句話（說明區沒選物種時、選了物種但不是你的回合時）
  function turnLine(s) {
    const cur = s.players[s.current], name = esc(cur.name);
    if (s.paused) return `<div class="prompt">⏸️ 老師暫停了遊戲，請稍等。</div>`;
    if (cur.bot) return `<div class="prompt bot-think">🤖 <b>${name}</b>（電腦${cur.bot === 'hard' ? '・困難' : '・簡單'}）思考中<span class="dots"></span></div>`;
    if (isMyTurn(s)) {
      return isNet()
        ? `<div class="prompt">🎯 <b>輪到你了（${name}）！</b>點一個物種，看看牠吃誰、被誰吃，再決定要抽掉誰。</div>`
        : `<div class="prompt">輪到 <b>${name}</b>：點一個物種，看看牠吃誰、被誰吃，再決定要抽掉誰。</div>`;
    }
    const off = offline(s, s.current) ? `<div class="muted">（${name} 目前離線${S.mode === 'host' ? '，可以用 👑 選單「替離線玩家出手一步」' : '，等他重新連線或房主代打'}）</div>` : '';
    return `<div class="prompt">${S.watch ? '📺 觀戰中：' : '⏳ '}等待 <b>${name}</b> 抽掉一個物種……</div>${off}`;
  }

  function detail() {
    const s = S.state, web = Game.webOf(s), alive = new Set(s.alive), el = $('detail');
    const id = S.selected;
    const mine = isMyTurn(s);
    if (!id) {
      if (s.phase === 'play') {
        el.innerHTML = turnLine(s) + (mine
          ? `<div class="muted">塔倒的條件：一步帶走的物種 ≥ 剩下物種的 1/4（至少 1 種）。抽的人輸。</div>`
          : `<div class="muted">這段時間可以點物種，看看牠和其他物種的關係。</div>`);
      } else {
        el.innerHTML = `<div class="prompt">點任何一個物種，可以看牠和其他物種的關係。</div>`;
      }
      return;
    }
    const sp = web.byId[id], lv = web.level[id], g = goneInfo(s)[id];
    const eats = web.eats[id], by = web.eatenBy[id];
    let h = `<div class="sp-head"><span class="icon">${sp.icon || '❔'}</span><div><h2>${esc(sp.name)}` +
      `<span class="badge lvl">${LV_NAME(lv)}</span>${sp.alien ? '<span class="badge alien">外來種</span>' : ''}` +
      (g ? `<span class="badge dead">${goneShort(g)}</span>` : '') + `</h2>` +
      (sp.sci ? `<div class="sci">${esc(sp.sci)}</div>` : '') + `</div></div>`;
    if (sp.note) h += `<div class="note">${esc(sp.note)}</div>`;
    if (sp.renewable) h += `<div class="note muted">🌊 由外界不斷補充：失控的物種也吃不完牠。</div>`;
    if (g && g.text) h += `<div class="note">💀 ${esc(g.text)}</div>`;
    h += `<div class="rel"><div class="k">🍽️ 牠吃</div><div class="chips">` +
      (eats.length ? eats.map(x => chip(web, x, 'eat', alive)).join('') : '<span class="chip none">行光合作用（生產者）</span>') +
      `</div><div class="k">⚠️ 吃牠的</div><div class="chips">` +
      (by.length ? by.map(x => chip(web, x, 'eaten', alive)).join('') : '<span class="chip none">沒有天敵</span>') + `</div></div>`;
    if (s.phase === 'play' && alive.has(id) && s.hint && mine) {
      const p = Game.preview(s, id);
      h += `<div class="hint-box${p.collapsed ? ' bad' : ''}">🔍 提示：抽掉${esc(sp.name)}會帶走 <b>${p.total}</b> 種` +
        (p.total ? `（${p.dead.map(x => esc(web.name(x))).join('、')}）` : '') +
        `——${p.collapsed ? `<b>塔會倒！</b>（門檻 ${p.threshold} 種）` : `塔不會倒（門檻 ${p.threshold} 種）`}</div>`;
    }
    if (s.phase === 'play' && alive.has(id) && mine) {
      const confirm = S.confirm === id;
      h += `<div class="actions">` +
        (confirm
          ? `<button class="btn danger" data-act="remove" data-id="${id}">再按一次：確定抽掉${esc(sp.name)}</button><button class="btn" data-act="cancel">取消</button>`
          : `<button class="btn primary" data-act="remove" data-id="${id}">抽掉${esc(sp.name)}</button><span class="hint">${esc(s.players[s.current].name)} 的回合</span>`) +
        `</div>`;
    } else if (s.phase === 'play') {
      h += `<div class="wait-line">${turnLine(s)}</div>`;
    }
    el.innerHTML = h;
  }

  function log() {
    const s = S.state;
    $('log').innerHTML = s.history.map(m => `<li>${esc(Game.describeMove(s, m).replace(/^第 \d+ 步：/, ''))}</li>`).join('');
  }

  function all() {
    if (!S.state) return;
    top(); banner(); tower(); detail(); log();
  }

  // ───── 連線大廳 ─────
  const RULE_TEXT = r => {
    if (!r) return '預設規則';
    const share = { 0.2: '1/5', 0.25: '1/4', [1 / 3]: '1/3', 0.5: '1/2' };
    const thr = r.collapseShare != null ? `帶走剩下物種的 ${share[r.collapseShare] || Math.round(r.collapseShare * 100) + '%'} 就倒` : `固定帶走 ${r.collapseAt} 種就倒`;
    const sb = r.starveBelow;
    const st = sb === 0 ? '食物全斷才餓死' : sb === 1 ? '少一種食物就餓死' : `食物剩不到 ${({ 0.5: '1/2', [1 / 3]: '1/3', [2 / 3]: '2/3' })[sb] || sb} 就餓死`;
    return `${thr}；${st}；由上而下效應${r.topDown === false ? '關' : '開'}`;
  };
  function lobby() {
    const L = S.mode === 'host' ? Net.publicLobby() : S.lobby;
    top();
    if (!L) {
      $('lobbyCode').textContent = '…';
      $('plist').innerHTML = '<li class="muted">連線中，請稍等……</li>';
      $('hostCtl').classList.add('hidden');
      $('guestWait').classList.add('hidden');
      $('lobbyRules').textContent = '';
      $('joinLink').textContent = '';
      $('qr').innerHTML = ''; $('qr').dataset.code = '';
      return;
    }
    $('lobbyCode').textContent = L.code || '';
    const isHttp = location.protocol.startsWith('http');
    const url = location.origin + location.pathname + '?room=' + L.code;
    $('joinLink').innerHTML = isHttp ? `掃 QR Code，或打開 <a href="${esc(url)}">${esc(url)}</a>` : '把房間代碼告訴同學，在同一個網頁的「🌐 連線對戰」輸入代碼加入。';
    const qr = $('qr');
    if (isHttp && typeof QRCode !== 'undefined' && qr.dataset.code !== L.code) {
      qr.innerHTML = ''; new QRCode(qr, { text: url, width: 148, height: 148 }); qr.dataset.code = L.code;
    }
    qr.classList.toggle('hidden', !isHttp);
    $('pcount').textContent = `${L.players.length} / 4`;
    $('plist').innerHTML = L.players.map((p, i) => `<li>
      <span>${i === 0 ? '👑 ' : ''}${p.bot ? '🤖 ' : ''}${esc(p.name)}${i === S.myPid && !S.watch ? ' <b>（你）</b>' : ''}${p.bot ? ` <span class="muted">${p.bot === 'hard' ? '困難' : '簡單'}電腦</span>` : ''}</span>
      <span>${p.bot ? '' : p.connected ? '🟢 在線' : '⚪ 離線'}${S.mode === 'host' && i > 0 ? ` <button class="btn small ghost" data-kick="${i}" title="移出">✕</button>` : ''}</span></li>`).join('');
    $('lobbyWatchers').textContent = L.watchers ? `📺 觀戰中：${L.watchers} 台` : '';
    const host = S.mode === 'host';
    $('hostCtl').classList.toggle('hidden', !host);
    const webLine = L.web ? `<div><span class="muted">生態系：</span>${esc(L.web.icon)} <b>${esc(L.web.title)}</b>（${L.web.count} 種）${L.web.custom ? ' · 老師自訂' : ''}${L.web.draft ? ' · 草案' : ''}</div>` : '';
    $('lobbyRules').innerHTML = host ? '' : `${webLine}<span class="muted">本局規則：</span>${esc(RULE_TEXT(L.rules))}${L.hint ? '；提示模式開' : ''}`;
    $('guestWait').classList.toggle('hidden', host);
    $('guestWait').textContent = S.watch ? '📺 觀戰中，等待房主開始遊戲……（開始後會自動切到全場畫面）' : '等待房主開始遊戲……';
    if (host) {
      $('btnLobbyStart').disabled = L.players.length < 2;
      $('btnAddEasy').disabled = $('btnAddHard').disabled = L.players.length >= 4;
    }
  }

  return { all, top, detail, links, goneInfo, lobby, RULE_TEXT };
})();
