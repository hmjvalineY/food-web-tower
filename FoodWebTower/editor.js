/* 食物網疊疊樂 — 老師自訂食物網編輯器
 * 自訂的塔存在 localStorage 'fwt-custom'（陣列），格式和內建的 data/*.js 一樣，多一個 custom: true。
 * 可以：新增空白／複製現有的塔來改、編輯物種與「牠吃誰」、即時檢查錯誤、預覽塔形與開局單獨移除、
 *       試算平衡（電腦對打）、匯出／匯入 JSON、直接拿來玩（單機與連線）。
 */
'use strict';
const Editor = (() => {
  const MAX_SPECIES = 14;   // 電腦玩家要把整個賽局算完（2^14 種組合），再多會太慢
  const MIN_SPECIES = 4;
  let cur = null;           // 正在編輯的塔（自訂資料的複本）
  let selId = null;         // 選取的物種
  let simResult = null;     // 試算結果（資料改了就清掉）

  // ───── 存取 ─────
  const all = () => Webs.custom();
  function saveAll(list) { store.set('fwt-custom', list); window.dispatchEvent(new Event('fwt-webs')); }
  function save() {
    if (!cur) return;
    const list = all(), i = list.findIndex(d => d.id === cur.id);
    if (i >= 0) list[i] = cur; else list.push(cur);
    saveAll(list);
  }
  const rid = p => p + Math.random().toString(36).slice(2, 8);
  function blank() {
    return { id: rid('custom-'), title: '我的食物網', icon: '🌿', blurb: '', custom: true, order: 50, refs: {}, questions: [],
      species: [
        { id: 's1', name: '生產者', icon: '🌱', sci: '', alien: false, eats: [], note: '' },
        { id: 's2', name: '植食者', icon: '🐛', sci: '', alien: false, eats: ['s1'], note: '' },
        { id: 's3', name: '肉食者', icon: '🐸', sci: '', alien: false, eats: ['s2'], note: '' },
        { id: 's4', name: '頂端捕食者', icon: '🦅', sci: '', alien: false, eats: ['s3'], note: '' },
      ] };
  }
  // 從任何一座塔複製一份可以改的
  function copyOf(src) {
    const d = JSON.parse(JSON.stringify(src));
    return Object.assign(d, { id: rid('custom-'), title: d.title + '（複製）', custom: true, draft: false, order: 50, refs: {} });
  }
  // 匯入或讀取時清理資料：限制長度、去掉對不到的食性
  function sanitize(d) {
    const str = (v, n) => String(v == null ? '' : v).slice(0, n);
    const sp = (Array.isArray(d.species) ? d.species : []).slice(0, MAX_SPECIES).map((s, i) => ({
      id: str(s.id || 's' + (i + 1), 24).replace(/[^\w-]/g, '') || 's' + (i + 1),
      name: str(s.name, 12), icon: str(s.icon, 8), sci: str(s.sci, 60), note: str(s.note, 200),
      alien: !!s.alien, renewable: !!s.renewable, eats: Array.isArray(s.eats) ? s.eats.map(x => str(x, 24)) : [],
    }));
    const seen = new Set();
    for (const s of sp) { while (seen.has(s.id)) s.id += 'x'; seen.add(s.id); }
    for (const s of sp) { s.eats = [...new Set(s.eats.filter(x => seen.has(x) && x !== s.id))]; if (s.eats.length) s.renewable = false; }
    return { id: str(d.id, 40) || rid('custom-'), title: str(d.title, 16) || '我的食物網', icon: str(d.icon, 8) || '🌿', blurb: str(d.blurb, 80),
      custom: true, order: 50, refs: {}, questions: (Array.isArray(d.questions) ? d.questions : []).slice(0, 5).map(q => str(q, 200)), species: sp };
  }

  // ───── 檢查 ─────
  function check(d) {
    const errors = [], warns = [];
    if (d.species.length < MIN_SPECIES) errors.push(`至少要 ${MIN_SPECIES} 種物種。`);
    d.species.forEach(s => { if (!s.name.trim()) errors.push('有物種沒有名稱。'); });
    const names = d.species.map(s => s.name.trim()).filter(Boolean);
    const dup = names.filter((n, i) => names.indexOf(n) !== i);
    if (dup.length) warns.push(`名稱重複：${[...new Set(dup)].join('、')}（玩的時候分不出來）。`);
    let web = null;
    try { web = FW.buildWeb(d); } catch (e) { errors.push(e.message.replace('食物網有循環', '食物網有循環（A 吃 B、B 又吃 A）') + '。'); }
    if (web) {
      const isolated = web.ids.filter(id => !web.eats[id].length && !web.eatenBy[id].length);
      if (isolated.length) warns.push(`${isolated.map(web.name).join('、')} 跟其他物種都沒有連線（抽掉也不會影響任何物種）。`);
      if (!web.ids.some(id => web.eatenBy[id].length && web.eats[id].length)) warns.push('沒有「既吃別人、又被吃」的物種，連鎖會很短。');
      const t = FW.removalTable(web, null);
      if (!t.some(r => !r.collapsed)) warns.push('開局抽哪一種都會倒，先手一定輸。');
      if (t.every(r => !r.total)) warns.push('開局抽哪一種都不會帶走任何物種，可能太容易平手（按「試算平衡」看看）。');
    }
    return { errors, warns, web };
  }

  // ───── 畫面 ─────
  const LV = lv => lv === 1 ? '生產者' : `第 ${lv} 層`;
  function render() {
    const list = all();
    $('edPick').innerHTML = list.length
      ? list.map(d => `<option value="${esc(d.id)}">${esc(d.icon || '🌿')} ${esc(d.title)}（${d.species.length} 種）</option>`).join('')
      : '<option value="">（還沒有自訂的塔）</option>';
    $('edCopyFrom').innerHTML = Webs.list().map(d => `<option value="${esc(d.id)}">${esc(Webs.label(d))}</option>`).join('');
    if (cur && !list.some(d => d.id === cur.id)) cur = null;
    if (!cur && list.length) cur = JSON.parse(JSON.stringify(list[0]));
    if (cur) $('edPick').value = cur.id;
    $('edExport').disabled = $('edDelete').disabled = !cur;
    if (!cur) { $('edBody').innerHTML = '<div class="card"><p>還沒有自訂的塔。按「＋ 新的空白」從四種物種開始，或選一座現有的塔「複製來改」，也可以「匯入 JSON」。</p></div>'; return; }
    if (!cur.species.some(s => s.id === selId)) selId = cur.species[0] ? cur.species[0].id : null;
    const ck = check(cur), web = ck.web;
    const sp = cur.species.find(s => s.id === selId);
    let h = `<div class="card ed-meta">
      <label class="set-row"><span>名稱</span><input id="edTitle" maxlength="16" value="${esc(cur.title)}"></label>
      <label class="set-row"><span>圖示</span><input id="edIcon" class="ed-icon" maxlength="8" value="${esc(cur.icon || '')}"></label>
      <label class="set-row"><span>簡介</span><input id="edBlurb" class="ed-wide" maxlength="80" value="${esc(cur.blurb || '')}" placeholder="一句話介紹這個生態系"></label>
    </div>
    <div class="ed-grid">
      <div class="card ed-list">
        <h3>物種（${cur.species.length} / ${MAX_SPECIES}）</h3>
        ${cur.species.map(s => `<button class="ed-sp${s.id === selId ? ' on' : ''}" data-sel="${esc(s.id)}"><span class="emoji">${esc(s.icon || '❔')}</span> ${esc(s.name || '（未命名）')}<small>${web ? LV(web.level[s.id]) : ''}</small></button>`).join('')}
        <button id="edAddSp" class="btn small"${cur.species.length >= MAX_SPECIES ? ' disabled' : ''}>＋ 新增物種</button>
      </div>
      <div class="card ed-form">${sp ? speciesForm(sp, web) : ''}</div>
    </div>
    <div class="card ed-check">
      ${ck.errors.map(e => `<div class="ed-err">⛔ ${esc(e)}</div>`).join('')}
      ${ck.warns.map(e => `<div class="ed-warn">⚠️ ${esc(e)}</div>`).join('')}
      ${!ck.errors.length && !ck.warns.length ? '<div class="ed-ok">✅ 沒有問題</div>' : ''}
    </div>`;
    if (web) h += preview(web);
    h += `<div class="start-row"><button id="edPlay" class="btn primary big"${ck.errors.length ? ' disabled' : ''}>▶ 用這座塔玩</button></div>`;
    $('edBody').innerHTML = h;
  }
  function speciesForm(s, web) {
    const others = cur.species.filter(x => x.id !== s.id);
    const eatenBy = cur.species.filter(x => x.eats.includes(s.id));
    return `<h3>編輯：${esc(s.name || '（未命名）')}</h3>
      <label class="set-row"><span>名稱</span><input data-f="name" maxlength="12" value="${esc(s.name)}"></label>
      <label class="set-row"><span>圖示</span><input data-f="icon" class="ed-icon" maxlength="8" value="${esc(s.icon || '')}" placeholder="emoji"></label>
      <label class="set-row"><span>學名</span><input data-f="sci" class="ed-wide" maxlength="60" value="${esc(s.sci || '')}"></label>
      <label class="set-row"><span>說明</span><textarea data-f="note" class="ed-wide" maxlength="200" rows="2">${esc(s.note || '')}</textarea></label>
      <label class="set-row check"><input type="checkbox" data-f="alien"${s.alien ? ' checked' : ''}><span>外來種</span></label>
      ${s.eats.length ? '' : `<label class="set-row check"><input type="checkbox" data-f="renewable"${s.renewable ? ' checked' : ''}><span>🌊 由外界不斷補充（例如潮水帶來的浮游植物）：失控的物種也吃不完</span></label>`}
      <div class="set-row ed-eats"><span>🍽️ 牠吃</span><div class="chips">${others.length
        ? others.map(o => `<button class="chip eat${s.eats.includes(o.id) ? ' on' : ''}" data-eat="${esc(o.id)}">${esc(o.icon || '')} ${esc(o.name || '（未命名）')}</button>`).join('')
        : '<span class="muted">先新增其他物種</span>'}</div></div>
      <div class="muted">${s.eats.length ? '' : '沒有勾選任何食物＝生產者。'}點一下切換。吃牠的：${eatenBy.length ? eatenBy.map(x => esc(x.name)).join('、') : '沒有'}</div>
      <div class="start-row"><button class="btn small danger" id="edDelSp"${cur.species.length <= 1 ? ' disabled' : ''}>🗑 刪除這個物種</button></div>`;
  }
  function preview(web) {
    const t = FW.removalTable(web, null);
    const rows = [];
    for (let lv = web.levels.length; lv >= 1; lv--) rows.push(`<div><b>${LV(lv)}</b>：${web.levels[lv - 1].map(id => `${esc(web.byId[id].icon || '')} ${esc(web.name(id))}`).join('、')}</div>`);
    const sim = simResult
      ? `<div class="ed-sim">簡單電腦對打 ${simResult.n} 局：平均 <b>${simResult.avg.toFixed(1)}</b> 步、平手 <b>${simResult.draw}%</b>、先手輸 ${simResult.first}%；完美對局${{ 1: '先手必勝', 0: '平手', '-1': '先手必輸' }[simResult.value]}。` +
        (simResult.draw > 40 ? '<div class="ed-warn">⚠️ 平手太多：可以多加一些連線，或讓頂端物種的食物種類少一點。</div>' : '') +
        (simResult.avg < 3 ? '<div class="ed-warn">⚠️ 一局太短：開局安全的選項太少。</div>' : '') +
        (simResult.draw < 100 && (simResult.first <= 10 || simResult.first >= 90) ? `<div class="ed-warn">⚠️ 一面倒：先手${simResult.first <= 10 ? '幾乎一定贏' : '幾乎一定輸'}。可以增減物種數，或多加幾條連線讓步數改變。</div>` : '') + '</div>'
      : '';
    return `<div class="card ed-preview"><h3>預覽</h3><div class="ed-tower">${rows.join('')}</div>
      <h3>開局單獨抽掉</h3>
      <div class="ed-table">${t.map(r => `<div>${esc(web.byId[r.id].icon || '')} ${esc(web.name(r.id))}：帶走 ${r.total} 種${r.collapsed ? ' <b class="crit-tag">🧱 倒</b>' : ''}</div>`).join('')}</div>
      <div class="start-row"><button id="edSim" class="btn small">🧪 試算平衡（電腦對打 300 局）</button></div>${sim}</div>`;
  }

  // 試算：用簡單電腦對打（不擋畫面：分批跑）
  async function simulate() {
    const data = JSON.parse(JSON.stringify(cur)), n = 300;
    $('edSim').disabled = true; $('edSim').textContent = '試算中……';
    await new Promise(r => setTimeout(r, 20));
    let steps = 0, draws = 0, firstLoss = 0;
    for (let g = 1; g <= n; g++) {
      let s = Game.createGame([{ name: 'a', bot: 'easy' }, { name: 'b', bot: 'easy' }], { data, seed: g, first: 0 });
      const rng = Game.seededRng(g * 31 + 7);
      while (s.phase === 'play') s = Game.applyAction(s, s.current, Bot.choose(s, { rng }));
      steps += s.history.length;
      if (s.result.type === 'draw') draws++; else if (s.result.loser === 0) firstLoss++;
      if (g % 50 === 0) await new Promise(r => setTimeout(r, 0));
    }
    const value = Bot.positionValue(Game.createGame(['a', 'b'], { data, first: 0 }));
    simResult = { n, avg: steps / n, draw: Math.round(100 * draws / n), first: Math.round(100 * firstLoss / n), value };
    render();
  }

  // ───── 事件 ─────
  function changed(rerender) { simResult = null; save(); if (rerender) render(); else refreshSide(); }
  // 打字時不重畫表單（游標才不會跳掉），只更新清單、檢查與預覽
  function refreshSide() {
    const keepFocus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.f : null;
    const pos = document.activeElement && 'selectionStart' in document.activeElement ? document.activeElement.selectionStart : null;
    const metaFocus = document.activeElement && document.activeElement.id;
    render();
    const el = keepFocus ? document.querySelector(`#edBody [data-f="${keepFocus}"]`) : metaFocus ? document.getElementById(metaFocus) : null;
    if (el) { el.focus(); if (pos != null && el.setSelectionRange) try { el.setSelectionRange(pos, pos); } catch (e) { /* checkbox */ } }
  }
  function bind() {
    $('edBack').addEventListener('click', close);
    $('edPick').addEventListener('change', () => { const d = all().find(x => x.id === $('edPick').value); if (d) { cur = JSON.parse(JSON.stringify(d)); selId = null; simResult = null; render(); } });
    $('edNew').addEventListener('click', () => { cur = blank(); selId = null; simResult = null; save(); render(); });
    $('edCopy').addEventListener('click', () => { cur = copyOf(Webs.get($('edCopyFrom').value)); selId = null; simResult = null; save(); render(); toast('已複製，可以開始修改'); });
    $('edDelete').addEventListener('click', () => {
      if (!cur || !confirm(`確定刪除「${cur.title}」？刪除後無法復原（可以先匯出 JSON 備份）。`)) return;
      saveAll(all().filter(d => d.id !== cur.id)); cur = null; render();
    });
    $('edExport').addEventListener('click', () => {
      if (!cur) return;
      const url = URL.createObjectURL(new Blob([JSON.stringify(cur, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = `食物網-${cur.title}.json`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    });
    $('edImport').addEventListener('change', async () => {
      const f = $('edImport').files[0]; $('edImport').value = '';
      if (!f) return;
      try {
        const d = sanitize(JSON.parse(await f.text()));
        if (!d.species.length) throw new Error('檔案裡沒有物種');
        if (all().some(x => x.id === d.id) || Webs.builtins().some(x => x.id === d.id)) d.id = rid('custom-');
        cur = d; selId = null; simResult = null; save(); render();
        toast(`已匯入「${d.title}」（${d.species.length} 種）`);
      } catch (e) { toast('⚠️ 無法匯入：' + e.message, 4000); }
    });
    const body = $('edBody');
    body.addEventListener('input', e => {
      if (!cur) return;
      const t = e.target;
      if (t.id === 'edTitle') { cur.title = t.value; changed(false); }
      else if (t.id === 'edIcon') { cur.icon = t.value; changed(false); }
      else if (t.id === 'edBlurb') { cur.blurb = t.value; changed(false); }
      else if (t.dataset.f && t.type !== 'checkbox') { const s = cur.species.find(x => x.id === selId); if (s) { s[t.dataset.f] = t.value; changed(false); } }
    });
    body.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.f && t.type === 'checkbox') { const s = cur.species.find(x => x.id === selId); if (s) { s[t.dataset.f] = t.checked; changed(true); } }
    });
    body.addEventListener('click', e => {
      if (!cur) return;
      const sel = e.target.closest('[data-sel]'); if (sel) { selId = sel.dataset.sel; render(); return; }
      const eat = e.target.closest('[data-eat]');
      if (eat) {
        const s = cur.species.find(x => x.id === selId), id = eat.dataset.eat;
        s.eats = s.eats.includes(id) ? s.eats.filter(x => x !== id) : s.eats.concat(id);
        if (s.eats.length) s.renewable = false;
        changed(true); return;
      }
      const t = e.target.closest('button'); if (!t) return;
      if (t.id === 'edAddSp') {
        if (cur.species.length >= MAX_SPECIES) return;
        let n = cur.species.length + 1; while (cur.species.some(x => x.id === 's' + n)) n++;
        cur.species.push({ id: 's' + n, name: '新物種 ' + n, icon: '❔', sci: '', alien: false, eats: [], note: '' });
        selId = 's' + n; changed(true);
        const inp = document.querySelector('#edBody [data-f="name"]'); if (inp) { inp.focus(); inp.select(); }
      } else if (t.id === 'edDelSp') {
        const s = cur.species.find(x => x.id === selId); if (!s) return;
        if (!confirm(`刪除「${s.name}」？吃牠的物種也會少一種食物。`)) return;
        cur.species = cur.species.filter(x => x.id !== selId);
        cur.species.forEach(x => { x.eats = x.eats.filter(y => y !== selId); });
        selId = null; changed(true);
      } else if (t.id === 'edSim') simulate();
      else if (t.id === 'edPlay') { save(); close(); $('setWeb').value = cur.id; $('setWeb').dispatchEvent(new Event('change', { bubbles: true })); toast(`已選「${cur.title}」，按「開始」或建立房間就能玩`); }
    });
  }
  function open() { show('editor'); render(); }
  function close() { show('home'); window.dispatchEvent(new Event('fwt-home')); }
  bind();
  return { open, close, sanitize, check, MAX_SPECIES };
})();
