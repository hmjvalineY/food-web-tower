/* 食物網疊疊樂 — 首頁按鈕與事件綁定（最後載入） */
'use strict';
(function () {
  $('btnStart').addEventListener('click', () => {
    const names = [$('name0').value.trim() || '玩家 1', $('name1').value.trim() || '玩家 2'];
    localStart(names);
  });
  $('btnHome').addEventListener('click', goHome);

  // 塔與說明區：點物種方塊或關係標籤 → 選取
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
    if (a.dataset.act === 'again') localStart(S.state.players.map(p => ({ name: p.name, bot: p.bot })), { rules: S.state.rules });
    else if (a.dataset.act === 'home') goHome();
    else if (a.dataset.act === 'keystone') Dialogs.keystone();
    else if (a.dataset.act === 'lab') Dialogs.lab('exp');
  });

  // 視窗大小改變時重畫連線
  if (window.ResizeObserver) new ResizeObserver(() => Render.links()).observe($('tower'));
  else window.addEventListener('resize', () => Render.links());
})();
