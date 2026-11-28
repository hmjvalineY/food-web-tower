/* 桃園埤塘食物網（12 種）
 * ⚠️ 草案：食性連線尚未查證出處、尚未經老師審核（工作清單 T1）。
 *    審核完成後把 draft 改成 false，並在 refs 填上每條連線的出處。
 * eats：這個物種吃哪些物種（填代號）；生產者為空陣列。
 * alien：外來種。
 */
(function (root) {
  root.FW_DATA = root.FW_DATA || {};
  root.FW_DATA['pond-taoyuan'] = {
    id: 'pond-taoyuan',
    title: '桃園埤塘',
    draft: true,
    species: [
      { id: 'phyto', name: '浮游藻類', icon: '🟢', sci: '綠藻、矽藻等', alien: false, eats: [],
        note: '懸浮在水中的微小藻類，行光合作用，是埤塘食物網最主要的能量來源。' },
      { id: 'peri', name: '附著藻類', icon: '🪨', sci: '附生藻類', alien: false, eats: [],
        note: '長在石頭、水草和池壁表面的一層藻類，是螺類和蝌蚪刮食的對象。' },
      { id: 'hornwort', name: '金魚藻', icon: '🌿', sci: 'Ceratophyllum demersum', alien: false, eats: [],
        note: '沉水植物，整株沉在水中，提供魚蝦躲藏與產卵的地方。' },

      { id: 'daphnia', name: '水蚤', icon: '🦐', sci: 'Daphnia spp.', alien: false, eats: ['phyto'],
        note: '浮游動物，用胸肢濾食水中的藻類，是小魚與水生昆蟲幼蟲的重要食物。' },
      { id: 'larva', name: '孑孓', icon: '🦟', sci: '蚊科幼蟲', alien: false, eats: ['phyto'],
        note: '蚊子的幼蟲，在水面附近濾食藻類與有機碎屑（遊戲簡化成只吃浮游藻）。' },
      { id: 'tadpole', name: '蝌蚪', icon: '🐸', sci: '澤蛙 Fejervarya limnocharis 幼體', alien: false, eats: ['phyto', 'peri'],
        note: '蛙類的幼體，主要刮食藻類。' },
      { id: 'snail', name: '福壽螺', icon: '🐌', sci: 'Pomacea canaliculata', alien: true, eats: ['hornwort', 'peri'],
        note: '南美洲引進的外來種，大量啃食水生植物，在台灣幾乎沒有天敵。' },

      { id: 'tilapia', name: '吳郭魚', icon: '🐟', sci: 'Oreochromis spp.', alien: true, eats: ['phyto', 'peri', 'hornwort', 'daphnia', 'larva'],
        note: '非洲引進的外來種，雜食性、耐污染、繁殖快，是台灣埤塘最常見的魚。' },
      { id: 'gambusia', name: '大肚魚', icon: '🐠', sci: 'Gambusia affinis（食蚊魚）', alien: true, eats: ['daphnia', 'larva'],
        note: '北美洲引進的外來種，原本用來吃孑孓防蚊，也大量捕食浮游動物。' },
      { id: 'nymph', name: '蜻蜓水蠆', icon: '🪲', sci: '蜻蛉目幼蟲', alien: false, eats: ['daphnia', 'larva', 'tadpole'],
        note: '蜻蜓的幼蟲，用可以彈出的下唇捕捉小動物。' },

      { id: 'kingfisher', name: '翠鳥', icon: '🐦', sci: 'Alcedo atthis', alien: false, eats: ['gambusia', 'tilapia', 'tadpole'],
        note: '停在水邊枝頭，看準了就俯衝入水捕捉小魚。' },
      { id: 'egret', name: '小白鷺', icon: '🦢', sci: 'Egretta garzetta', alien: false, eats: ['tilapia', 'gambusia', 'tadpole', 'nymph'],
        note: '在淺水處涉水步行，啄食魚、蝌蚪與水生昆蟲。' },
    ],
    // 結算「討論題」裡固定出現的題目（另外還有依這一局結果自動產生的題目）
    questions: [
      '為什麼兩種鳥都還在的時候，抽掉其中一種沒事；抽掉第二種，卻可能讓整座塔垮掉？',
      '這座埤塘有三種外來種：吳郭魚、大肚魚、福壽螺。如果當初沒有引進吳郭魚，這座塔會更穩還是更不穩？為什麼？',
      '把設定裡的「由上而下效應」關掉再玩一次。只算餓死的話，塔還容易倒嗎？這說明了什麼？',
    ],
    // 每條連線的出處：refs['kingfisher>gambusia'] = '…'（T1 查證後填入）
    refs: {},
  };
})(typeof window !== 'undefined' ? window : globalThis);
