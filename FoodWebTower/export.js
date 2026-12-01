/* 食物網疊疊樂 — 對局紀錄匯出（CSV，Excel 直接開不會亂碼）
 * movesCSV(s)   ：每一步一列
 * speciesCSV(s) ：每個物種一列（怎麼消失、開局單獨抽掉會帶走幾種）
 */
'use strict';
const Export = (() => {
  const cell = v => {
    const t = v == null ? '' : String(v);
    return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  };
  const toCSV = rows => '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';   // BOM：Excel 才知道是 UTF-8

  function deathText(web, d) {
    return d.cause === 'starve'
      ? `${web.name(d.id)}（餓死，食物 ${d.orig}→${d.left}）`
      : `${web.name(d.id)}（被失控的${d.by.map(web.name).join('、')}吃光）`;
  }

  function movesCSV(s) {
    const web = Game.webOf(s);
    const rows = [['生態系', '步數', '玩家', '抽掉的物種', '抽之前剩幾種', '這一步的門檻', '帶走幾種', '塔倒', '連鎖過程', '失控的物種']];
    let alive = web.ids.length;
    for (const m of s.history) {
      rows.push([
        web.title, m.turn, s.players[m.player].name, web.name(m.removed), alive, m.threshold, m.total, m.collapsed ? '是' : '否',
        m.waves.map((w, i) => `第${i + 1}波：` + w.deaths.map(d => deathText(web, d)).join('、')).join('｜'),
        [...new Set(m.waves.flatMap(w => w.booming))].map(web.name).join('、'),
      ]);
      alive -= 1 + m.total;
    }
    return toCSV(rows);
  }

  function speciesCSV(s) {
    const web = Game.webOf(s), gone = Render.goneInfo(s);
    const single = {};
    for (const r of FW.removalTable(web, null, s.rules)) single[r.id] = r.total;
    const rows = [['物種', '學名', '塔的第幾層', '原生或外來', '吃幾種', '被幾種吃', '結果', '第幾步', '第幾波', '死因', '開局單獨抽掉會帶走幾種']];
    for (const id of web.ids) {
      const sp = web.byId[id], g = gone[id];
      const result = !g ? '存活' : g.how === 'removed' ? '被抽掉' : g.how === 'starve' ? '餓死' : '被吃光';
      rows.push([
        sp.name, sp.sci || '', web.level[id], sp.alien ? '外來' : '原生', web.eats[id].length, web.eatenBy[id].length,
        result, g ? g.turn : '', g && g.wave ? g.wave : '', g && g.text ? g.text : (g ? `${g.who} 抽掉` : ''), single[id],
      ]);
    }
    return toCSV(rows);
  }

  function stamp() {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
  }
  function download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  function downloadMoves(s) { download(`食物網疊疊樂-${Game.webOf(s).title}-每一步-${stamp()}.csv`, movesCSV(s)); }
  function downloadSpecies(s) { download(`食物網疊疊樂-${Game.webOf(s).title}-物種表-${stamp()}.csv`, speciesCSV(s)); }

  return { movesCSV, speciesCSV, downloadMoves, downloadSpecies };
})();
