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
    const s = S.state, web = Game.webOf(s);
    $('tbWeb').textContent = '· ' + web.title + (web.draft ? '（草案）' : '');
    if (s.phase === 'play') {
      const thr = FW.collapseThreshold(s.rules, s.alive.length - 1);
      $('tbStatus').innerHTML = `第 ${s.turn} 步 · 輪到 <b>${pname(s.players[s.current])}</b> · 剩 ${s.alive.length} 種` +
        `<span class="thr">這一步帶走 ${thr} 種就會倒</span>` + (s.hint ? ' <span class="muted">🔍 提示模式</span>' : '');
    } else {
      $('tbStatus').innerHTML = `遊戲結束 · 共 ${s.history.length} 步`;
    }
  }

  function banner() {
    const s = S.state, b = $('banner'), web = Game.webOf(s);
    if (s.phase !== 'gameover') { if (!b.textContent || b.dataset.over) { b.className = 'banner hidden'; b.textContent = ''; delete b.dataset.over; } return; }
    const r = s.result, again = `<div class="actions" style="justify-content:center;margin-top:8px">` +
      (r.type === 'collapse' ? `<button class="btn" data-act="keystone">🔑 關鍵物種卡</button>` : '') +
      `<button class="btn" data-act="lab">🔬 生態實驗室</button><button class="btn primary" data-act="again">再玩一次</button><button class="btn" data-act="home">回首頁</button></div>`;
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

  function detail() {
    const s = S.state, web = Game.webOf(s), alive = new Set(s.alive), el = $('detail');
    const id = S.selected;
    const botTurn = s.phase === 'play' && !!s.players[s.current].bot;
    if (!id) {
      if (botTurn) {
        el.innerHTML = `<div class="prompt bot-think">🤖 <b>${esc(s.players[s.current].name)}</b>（電腦${s.players[s.current].bot === 'hard' ? '・困難' : '・簡單'}）思考中<span class="dots"></span></div>` +
          `<div class="muted">這段時間可以點物種，看看牠和其他物種的關係。</div>`;
      } else if (s.phase === 'play') {
        el.innerHTML = `<div class="prompt">輪到 <b>${esc(s.players[s.current].name)}</b>：點一個物種，看看牠吃誰、被誰吃，再決定要抽掉誰。</div>` +
          `<div class="muted">塔倒的條件：一步帶走的物種 ≥ 剩下物種的 1/4（至少 1 種）。抽的人輸。</div>`;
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
    if (g && g.text) h += `<div class="note">💀 ${esc(g.text)}</div>`;
    h += `<div class="rel"><div class="k">🍽️ 牠吃</div><div class="chips">` +
      (eats.length ? eats.map(x => chip(web, x, 'eat', alive)).join('') : '<span class="chip none">行光合作用（生產者）</span>') +
      `</div><div class="k">⚠️ 吃牠的</div><div class="chips">` +
      (by.length ? by.map(x => chip(web, x, 'eaten', alive)).join('') : '<span class="chip none">沒有天敵</span>') + `</div></div>`;
    if (s.phase === 'play' && alive.has(id) && s.hint && !botTurn) {
      const p = Game.preview(s, id);
      h += `<div class="hint-box${p.collapsed ? ' bad' : ''}">🔍 提示：抽掉${esc(sp.name)}會帶走 <b>${p.total}</b> 種` +
        (p.total ? `（${p.dead.map(x => esc(web.name(x))).join('、')}）` : '') +
        `——${p.collapsed ? `<b>塔會倒！</b>（門檻 ${p.threshold} 種）` : `塔不會倒（門檻 ${p.threshold} 種）`}</div>`;
    }
    if (s.phase === 'play' && alive.has(id) && botTurn) {
      h += `<div class="actions"><span class="hint">🤖 現在是電腦的回合</span></div>`;
    } else if (s.phase === 'play' && alive.has(id)) {
      const confirm = S.confirm === id;
      h += `<div class="actions">` +
        (confirm
          ? `<button class="btn danger" data-act="remove" data-id="${id}">再按一次：確定抽掉${esc(sp.name)}</button><button class="btn" data-act="cancel">取消</button>`
          : `<button class="btn primary" data-act="remove" data-id="${id}">抽掉${esc(sp.name)}</button><span class="hint">${esc(s.players[s.current].name)} 的回合</span>`) +
        `</div>`;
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

  return { all, detail, links, goneInfo };
})();
