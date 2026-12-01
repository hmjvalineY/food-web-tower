/* 食物網疊疊樂 — 音效（Web Audio 即時合成，沒有外部音檔）
 * pull 抽出、wave 一波死亡（越後面的波越低沉）、boom 失控、collapse 塔倒、safe 沒有物種死亡、turn 輪到你
 * 瀏覽器規定要先有一次點擊才能發聲，所以第一次點畫面時才建立 AudioContext。
 * 每次播放記在 window.__sfxLog（音效關閉時不記），給自動測試檢查。
 */
'use strict';
const Sfx = (() => {
  let ctx = null, master = null;
  let on = store.get('fwt-sfx') !== false;   // 預設開
  const VOL = 0.5;
  window.__sfxLog = [];

  function ac() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
      master = ctx.createGain(); master.gain.value = VOL; master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  // 單音：頻率可滑到 slideTo；有起音與衰減，避免爆音
  function tone(c, freq, t0, dur, type, vol, slideTo) {
    const t = c.currentTime + t0;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  // 雜訊（崩塌、沙沙聲），經過低通濾波
  function noise(c, t0, dur, vol, cutoff) {
    const t = c.currentTime + t0;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff || 1000;
    const g = c.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
  }
  const SOUNDS = {
    pull: c => { tone(c, 620, 0, 0.14, 'triangle', 0.18, 320); noise(c, 0, 0.12, 0.05, 2500); },
    wave: (c, i) => { const f = 392 / (1 + i * 0.22); tone(c, f, 0, 0.3, 'sine', 0.2, f * 0.62); tone(c, f * 1.5, 0.04, 0.22, 'triangle', 0.07, f); },
    boom: c => { noise(c, 0, 0.4, 0.12, 900); tone(c, 140, 0, 0.4, 'sawtooth', 0.06, 220); },
    collapse: c => { noise(c, 0, 1.1, 0.35, 450); tone(c, 110, 0, 1.0, 'sine', 0.3, 38); tone(c, 70, 0.15, 0.9, 'triangle', 0.18, 30); },
    safe: c => { tone(c, 523, 0, 0.12, 'sine', 0.1); tone(c, 784, 0.09, 0.18, 'sine', 0.1); },
    turn: c => { tone(c, 660, 0, 0.16, 'sine', 0.16); tone(c, 880, 0.13, 0.22, 'sine', 0.16); },
  };
  function play(name, arg) {
    if (!on || !SOUNDS[name]) return;
    window.__sfxLog.push(name);
    const c = ac(); if (!c) return;
    try { SOUNDS[name](c, arg || 0); } catch (e) { /* 音效失敗不影響遊戲 */ }
  }
  function setOn(v) { on = !!v; store.set('fwt-sfx', on); if (on) ac(); }
  document.addEventListener('pointerdown', () => { if (on) ac(); }, { once: true });
  return { play, setOn, isOn: () => on };
})();
