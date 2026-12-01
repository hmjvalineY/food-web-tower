/* 食物網疊疊樂 — 連鎖動畫
 * 抽出 → 第 1 波死亡（晃動、標死因、變成空位）→ 第 2 波… → 塔倒（整座垮下）
 * 動畫期間畫面停在「抽之前」的盤面，播完才換成新狀態。點塔或「略過」直接跳到結果。
 * 每個事件記在 window.__animLog，給自動測試檢查。
 */
'use strict';
const Fx = (() => {
  const T = { pull: 700, wave: 1100, collapse: 1600 };
  let skipFn = null, running = false;
  window.__animLog = [];
  const log = e => window.__animLog.push(e);

  function enabled() {
    if (S.fx === false) return false;
    if (S.fx === true) return true;
    return !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  // 可被「略過」提早結束的等待
  function wait(ms) {
    return new Promise(res => {
      const t = setTimeout(() => { skipFn = null; res(false); }, ms);
      skipFn = () => { clearTimeout(t); skipFn = null; res(true); };
    });
  }
  function skip() { if (skipFn) { S.skipping = true; skipFn(); } }

  const block = id => document.querySelector(`#rows .sp[data-id="${id}"]`);
  function fadeLinks(id) {
    for (const p of document.querySelectorAll(`#links path[data-f="${id}"], #links path[data-c="${id}"]`)) p.classList.add('fading');
  }
  function bubble(el, text, cls) {
    if (!el) return;
    const b = document.createElement('span');
    b.className = 'bubble ' + (cls || ''); b.textContent = text;
    el.appendChild(b);
  }

  function narrate(lines, done) {
    $('detail').innerHTML = `<div class="narr">${lines.map(l => `<div class="${l.cls || ''}">${l.html}</div>`).join('')}</div>` +
      (done ? '' : `<div class="actions" style="margin-top:10px"><button class="btn small" data-act="skip">略過動畫 ⏭</button></div>`);
  }

  // prev：抽之前的狀態；next：抽之後的狀態
  async function play(prev, next) {
    const move = next.history[next.history.length - 1];
    if (running) skip();
    window.__animLog = [];
    if (!enabled()) { log('skip-all'); Sfx.play(move.collapsed ? 'collapse' : move.total ? 'wave' : 'safe'); return; }
    running = true; S.skipping = false;
    const web = Game.webOf(prev);
    const who = esc(prev.players[move.player].name), name = id => esc(web.name(id));
    const lines = [{ html: `✋ <b>${who}</b> 抽掉了 <b>${name(move.removed)}</b>` }];

    // 1. 抽出
    $('tower').classList.add('animating');
    narrate(lines);
    const rb = block(move.removed);
    if (rb) { rb.classList.add('pulled'); fadeLinks(move.removed); }
    log('pull:' + move.removed);
    Sfx.play('pull');
    let skipped = await wait(T.pull);

    // 2. 一波一波
    for (let i = 0; i < move.waves.length && !skipped; i++) {
      const w = move.waves[i];
      log('wave:' + (i + 1));
      Sfx.play('wave', i);
      for (const b of w.booming) {
        const el = block(b);
        if (el && !el.classList.contains('booming')) {
          if (!w.booming.indexOf(b)) Sfx.play('boom');
          el.classList.add('booming');
          const f = document.createElement('span'); f.className = 'boom emoji'; f.textContent = '🔥'; el.appendChild(f);
          bubble(el, '失控爆量', 'hot');
        }
        log('boom:' + b);
      }
      for (const d of w.deaths) {
        const el = block(d.id);
        if (el) { el.classList.add('dying'); bubble(el, d.cause === 'starve' ? '餓死' : '被吃光'); }
        log('die:' + d.id);
      }
      lines.push({ cls: 'wave', html: `<b>第 ${i + 1} 波</b>：` + w.deaths.map(d => esc(FW.describeDeath(web, d))).join('；') });
      narrate(lines);
      skipped = await wait(T.wave * 0.6);
      for (const d of w.deaths) { const el = block(d.id); if (el) { el.classList.remove('dying'); el.classList.add('dead'); } fadeLinks(d.id); }
      if (!skipped) skipped = await wait(T.wave * 0.4);
    }

    // 3. 塔倒
    if (!skipped && move.collapsed) {
      log('collapse');
      Sfx.play('collapse');
      lines.push({ cls: 'fall', html: `🧱 一步帶走 ${move.total} 種（門檻 ${move.threshold} 種）——<b>塔倒了！</b>` });
      narrate(lines);
      document.querySelectorAll('#rows .sp').forEach((el, i) => {
        el.style.setProperty('--r', ((i * 37) % 50 - 25) + 'deg');
        el.style.setProperty('--x', ((i * 53) % 80 - 40) + 'px');
        el.style.setProperty('--d', ((11 - i) * 40) + 'ms');
      });
      $('tower').classList.add('collapsing');
      skipped = await wait(T.collapse);
    } else if (!skipped && !move.total) {
      lines.push({ html: '沒有物種跟著死亡，塔還站著。' });
      narrate(lines);
      Sfx.play('safe');
      skipped = await wait(500);
    }
    $('tower').classList.remove('animating', 'collapsing');
    if (skipped && move.collapsed && !window.__animLog.includes('collapse')) Sfx.play('collapse');   // 略過動畫也要聽到塔倒
    running = false;
    log(skipped ? 'skipped' : 'done');
  }

  return { play, skip, enabled, isRunning: () => running };
})();
