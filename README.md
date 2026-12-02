# 食物網疊疊樂

高中生物「生態系／食物網／關鍵物種」單元的教學遊戲：畫面上是一座由物種疊成的塔，連線是真實的食性關係。玩家輪流抽掉一個物種，系統算出誰跟著死；讓塔倒的那一步，就是這座生態系的關鍵物種。

- 🎮 **線上遊玩：https://hmjvaliney.github.io/food-web-tower/**（GitHub Pages；學生掃大廳的 QR Code 就能加入連線對戰）
- **怎麼玩、怎麼上課、怎麼改資料：[使用說明.md](使用說明.md)**（也可以直接打開 `FoodWebTower/index.html` 單機玩）
- 規格：[規格書.md](規格書.md)
- 進度：[第一階段工作清單.md](第一階段工作清單.md)（完成）、[第二階段工作清單.md](第二階段工作清單.md)（連線對戰）、[第三階段工作清單.md](第三階段工作清單.md)（擴充）
- 物種資料審核：[資料審核/](資料審核/)

## 目錄
```
食物網疊疊樂/
├─ FoodWebTower/          ← 網站本體（發佈的就是這個資料夾）
│  ├─ index.html、style.css
│  ├─ data/pond-taoyuan.js   桃園埤塘 12 種、24 條食性連線（已審核，附出處）
│  ├─ data/reef-taoyuan.js   桃園藻礁 12 種、17 條食性連線（草案，待審）
│  ├─ web.js                 連鎖滅絕引擎（瀏覽器與 Node 共用）
│  ├─ game.js                遊戲流程：輪流、塔倒、勝負（狀態全是 JSON）
│  ├─ bot.js                 電腦玩家（簡單／困難＝完整解出賽局）
│  ├─ app-core.js            流程核心：權威狀態與顯示佇列、送出動作、電腦玩家、單機存檔
│  ├─ net.js                 連線對戰：房主／加入者／觀戰、斷線重連（PeerJS 點對點）
│  ├─ config.js              網站設定（自架連線配對伺服器時改這裡）
│  ├─ lib/                   PeerJS、QR Code、粉圓字型（放在本站，不靠外部網站）
│  ├─ app-render.js          畫面：頂列、塔、食性連線（SVG）、說明區、紀錄
│  ├─ fx.js                  連鎖動畫：抽出、一波一波死亡、失控爆量、塔倒垮下（可略過）
│  ├─ app-dialogs.js         關鍵物種卡、生態實驗室（移除實驗、本局回放、討論題）
│  ├─ export.js              對局紀錄匯出 CSV
│  ├─ sfx.js                 音效（Web Audio 即時合成）
│  ├─ editor.js              老師自訂食物網編輯器
│  ├─ manifest.webmanifest、sw.js、icons/   可安裝成 App（PWA）與離線快取
│  ├─ app-main.js            首頁（玩家、設定、繼續上一局）與事件綁定（最後載入）
│  └─ web.config             IIS 設定
├─ tests/                 自動測試（全部無視窗），說明見 tests/README.md
└─ 資料審核/              每條食性連線的出處與老師勾選
```

## 測試
```
cd tests
npm run quick
```
