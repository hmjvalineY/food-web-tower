/* 食物網疊疊樂 — 對話框：關鍵物種卡（塔倒的那一刻）、生態實驗室（結算） */
'use strict';
const Dialogs = (() => {
  const LV_NAME = lv => lv === 1 ? '生產者' : `消費者 · 第 ${lv} 層`;

  function open(html, cls) {
    $('modalBody').innerHTML = html;
    $('modal').className = 'modal' + (cls ? ' ' + cls : '');
    $('modal').querySelector('.modal-box').scrollTop = 0;
  }
  function close() { $('modal').className = 'modal hidden'; $('modalBody').innerHTML = ''; }
  const isOpen = () => !$('modal').classList.contains('hidden');

  // 「再玩一次」：單機開新局、房主回大廳、加入者沒有這個按鈕
  const againBtn = cls => S.mode === 'client' ? '' : `<button class="btn ${cls}" data-act="again">${S.mode === 'host' ? '回大廳再玩一局' : '再玩一次'}</button>`;
  const icon = (web, id) => `<span class="emoji">${web.byId[id].icon || '❔'}</span>`;
  function shortCause(web, d) {
    if (d.cause === 'overgrazed') return `被${d.by.map(web.name).join('、')}吃光`;
    return d.left === 0 ? '食物全斷，餓死' : `食物 ${d.orig}→${d.left}，餓死`;
  }
  // 最後一步之前還活著的物種
  function aliveBeforeLast(s) {
    const web = Game.webOf(s), m = s.history[s.history.length - 1];
    if (!m) return s.alive.slice();
    const set = new Set(s.alive.concat([m.removed], m.dead));
    return web.ids.filter(id => set.has(id));
  }

  // 連鎖圖：抽掉 → 第 1 波 → 第 2 波…
  function chain(s, m) {
    const web = Game.webOf(s);
    let h = `<div class="chain"><div class="ch-step ch-start">${icon(web, m.removed)} <b>${esc(s.players[m.player].name)}</b> 抽掉 <b>${esc(web.name(m.removed))}</b></div>`;
    m.waves.forEach((w, i) => {
      h += `<div class="ch-arrow">↓ 第 ${i + 1} 波` + (w.booming.length ? `<span class="ch-boom">🔥 失控：${w.booming.map(b => esc(web.name(b))).join('、')}</span>` : '') + `</div>`;
      h += `<div class="ch-step">` + w.deaths.map(d =>
        `<span class="ch-death ${d.cause}" title="${esc(FW.describeDeath(web, d))}">${icon(web, d.id)} ${esc(web.name(d.id))}<small>${esc(shortCause(web, d))}</small></span>`).join('') + `</div>`;
    });
    return h + '</div>';
  }

  // ───── 關鍵物種卡 ─────
  function keystone() {
    const s = S.state; if (!s || s.phase !== 'gameover') return;
    const web = Game.webOf(s), r = s.result;
    const btns = `<div class="actions dlg-actions"><button class="btn primary" data-act="lab">🔬 生態實驗室</button>${againBtn('')}<button class="btn ghost" data-act="close">看盤面</button></div>`;
    if (r.type === 'draw') {
      open(`<div class="ks-head draw"><div class="ks-title">🌫️ 平手</div></div>
        <p class="ks-text">${s.history.length} 步之後，所有物種都被抽光了，塔卻一直沒有倒。<br>生態系不一定會「轟然倒下」，也可能被<b>一點一點拆光</b>。</p>${btns}`, 'ks');
      return;
    }
    const m = s.history[s.history.length - 1], id = r.keystone, sp = web.byId[id];
    const fromStart = FW.cascade(web, null, id, s.rules);
    const compare = fromStart.total === m.total
      ? `在開局的完整食物網裡抽掉${esc(sp.name)}，一樣會帶走 ${fromStart.total} 種——牠從一開始就是這座塔的弱點。`
      : `但在開局的完整食物網裡，抽掉${esc(sp.name)}只會帶走 <b>${fromStart.total}</b> 種。<b>同一個物種是不是關鍵，要看當下還剩下誰。</b>`;
    open(`
      <div class="ks-head">
        <div class="ks-label">🔑 關鍵物種</div>
        <div class="ks-sp"><span class="ks-icon emoji">${sp.icon || '❔'}</span>
          <div><div class="ks-name">${esc(sp.name)}</div>
            <div class="ks-meta">${sp.sci ? `<i>${esc(sp.sci)}</i> · ` : ''}${LV_NAME(web.level[id])}${sp.alien ? ' · <span class="badge alien">外來種</span>' : ''}</div></div></div>
      </div>
      <p class="ks-text">第 ${r.turn} 步，<b>${esc(s.players[r.loser].name)}</b> 抽掉${esc(sp.name)}，一口氣帶走 <b>${m.total}</b> 種（這一步的門檻是 ${m.threshold} 種）——塔倒了。</p>
      ${chain(s, m)}
      <p class="ks-concl">在這一局的這個時刻，<b>${esc(sp.name)}</b> 是關鍵物種：抽掉牠帶走了 ${m.total} 個物種。</p>
      <p class="ks-note">💡 ${compare}</p>
      ${btns}`, 'ks');
  }

  // ───── 生態實驗室 ─────
  let labTab = 'exp', labWhen = 'start';
  function lab(tab) {
    const s = S.state; if (!s) return;
    if (tab) labTab = tab;
    const tabs = [['exp', '🧪 移除實驗'], ['replay', '📜 本局回放'], ['q', '💬 討論題']];
    let body = '';
    if (labTab === 'exp') body = experiment(s);
    else if (labTab === 'replay') body = replay(s);
    else body = questions(s);
    open(`<h2 class="dlg-title">🔬 生態實驗室</h2>
      <div class="tabs" role="tablist">${tabs.map(([k, t]) => `<button class="tab${k === labTab ? ' on' : ''}" role="tab" aria-selected="${k === labTab}" data-tab="${k}">${t}</button>`).join('')}</div>
      <div class="tab-body">${body}</div>
      <div class="actions dlg-actions">${s.phase === 'gameover' ? '<button class="btn" data-act="keystone">🔑 關鍵物種卡</button>' + againBtn('primary') : ''}<button class="btn ghost" data-act="close">關閉</button></div>`, 'lab');
  }

  // 單獨移除實驗：橫條圖（單一數列，名稱與數字直接標在每一列，也可當表格讀）
  function experiment(s) {
    const web = Game.webOf(s);
    const canLast = s.history.length > 0;
    if (!canLast) labWhen = 'start';
    const alive = labWhen === 'start' ? web.ids.slice() : aliveBeforeLast(s);
    const rows = FW.removalTable(web, alive, s.rules);
    const thr = FW.collapseThreshold(s.rules, alive.length - 1);
    const max = Math.max(1, ...rows.map(r => r.total));
    const key = s.result && s.result.type === 'collapse' ? s.result.keystone : null;
    const when = canLast ? `<div class="seg" role="radiogroup">
        <button class="seg-b${labWhen === 'start' ? ' on' : ''}" data-when="start" role="radio" aria-checked="${labWhen === 'start'}">開局（完整 ${web.ids.length} 種）</button>
        <button class="seg-b${labWhen === 'last' ? ' on' : ''}" data-when="last" role="radio" aria-checked="${labWhen === 'last'}">${s.phase === 'gameover' ? '塔倒前那一刻' : '上一步之前'}（${alive.length} 種）</button></div>` : '';
    const bars = rows.map(r => {
      const w = r.total ? Math.max(3, 100 * r.total / max) : 0;
      const tip = `${web.name(r.id)}：抽掉會帶走 ${r.total} 種${r.collapsed ? '，塔會倒' : ''}` + (r.dead.length ? `（${r.dead.map(web.name).join('、')}）` : '');
      return `<div class="bar-row${r.id === key ? ' key' : ''}" title="${esc(tip)}">
        <span class="bar-name">${icon(web, r.id)} ${esc(web.name(r.id))}</span>
        <span class="bar-track"><span class="bar ${r.collapsed ? 'crit' : ''}" style="width:${w}%"></span></span>
        <span class="bar-val">${r.total} 種${r.collapsed ? ' <span class="crit-tag">🧱 倒</span>' : ''}</span>
        <span class="bar-dead hidden">${r.dead.length ? '會帶走：' + r.dead.map(x => esc(web.name(x))).join('、') : '不會帶走任何物種'}</span></div>`;
    }).join('');
    return `<p class="muted">如果只抽掉其中一種，會跟著帶走幾種？（這時候帶走 ${thr} 種以上就會倒）</p>${when}
      <div class="bars" role="table" aria-label="單獨移除實驗">${bars}</div>
      <p class="muted">${key ? '粗框是這一局的關鍵物種。' : ''}點一下任一列，可以看會帶走哪些物種。</p>`;
  }

  function replay(s) {
    if (!s.history.length) return '<p class="muted">還沒有人抽過物種。</p>';
    return `<div class="actions" style="margin-bottom:10px">
        <button class="btn small" data-act="csv-moves">⬇️ 下載每一步（CSV）</button>
        <button class="btn small" data-act="csv-species">⬇️ 下載物種表（CSV）</button>
        <span class="muted">Excel 可以直接開，適合做數據分析或探究與實作。</span></div>
      <ol class="replay">${s.history.map(m => {
      const t = Game.describeMove(s, m).replace(/^第 \d+ 步：/, '');
      return `<li class="${m.collapsed ? 'fell' : ''}"><b>第 ${m.turn} 步</b>（門檻 ${m.threshold} 種）<div>${esc(t).replace(/\n/g, '<br>')}</div></li>`;
    }).join('')}</ol>`;
  }

  function questions(s) {
    const web = Game.webOf(s), qs = [];
    if (s.result && s.result.type === 'collapse') {
      const m = s.history[s.history.length - 1], k = web.name(s.result.keystone);
      const k0 = FW.cascade(web, null, s.result.keystone, s.rules).total;
      qs.push(`這一局讓塔倒的是<b>${esc(k)}</b>：在這一局帶走 ${m.total} 種，在開局的完整食物網裡抽掉卻帶走 ${k0} 種。為什麼同一個物種，時機不同、影響可以差這麼多？`);
      const starve = m.dead.length - m.waves.reduce((a, w) => a + w.deaths.filter(d => d.cause === 'overgrazed').length, 0);
      qs.push(`這一步裡，有 ${starve} 種是<b>餓死</b>（由下而上），${m.total - starve} 種是<b>被失控的物種吃光</b>（由上而下）。哪一種效應先發生？牠又怎麼引發後面的連鎖？`);
    }
    for (const q of (s.data.questions || [])) qs.push(esc(q));
    return `<ol class="qs">${qs.map(q => `<li>${q}</li>`).join('')}</ol>`;
  }

  // 事件
  $('modal').addEventListener('click', e => {
    if (e.target === $('modal')) { close(); return; }
    const t = e.target.closest('[data-tab]'); if (t) { lab(t.dataset.tab); return; }
    const w = e.target.closest('[data-when]'); if (w) { labWhen = w.dataset.when; lab(); return; }
    const row = e.target.closest('.bar-row'); if (row) { row.querySelector('.bar-dead').classList.toggle('hidden'); return; }
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act;
    if (act === 'close') close();
    else if (act === 'lab') lab('exp');
    else if (act === 'keystone') keystone();
    else if (act === 'again') { close(); playAgain(); }
    else if (act === 'csv-moves') Export.downloadMoves(S.state);
    else if (act === 'csv-species') Export.downloadSpecies(S.state);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) close(); });

  return { keystone, lab, close, isOpen };
})();
