// 網站設定（發佈到學校伺服器時可以改這裡，不用動遊戲程式）
window.FW_CONFIG = {
  // 連線配對伺服器（PeerJS Server）。null＝用 PeerJS 公共伺服器 0.peerjs.com。
  // 學校自架時（需要能執行 Node.js 的主機，例如 `npx peer --port 9000 --path /fwt`），改成：
  // peer: { host: 'academic.ymhs.tyc.edu.tw', port: 9000, path: '/fwt', secure: true },
  // 遊戲資料仍然是瀏覽器之間點對點傳送，配對伺服器只負責讓大家找到彼此。
  peer: null,
};
