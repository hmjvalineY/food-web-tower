/* 桃園埤塘食物網（12 種、24 條食性連線）
 * 2026-11-28 老師審核通過；每條連線的出處見 refs 與 資料審核/埤塘物種審核表.md。
 * 改了食性要同步改 refs，tests/data.test.js 會檢查。
 * eats：這個物種吃哪些物種（填代號）；生產者為空陣列。
 * alien：外來種。
 */
(function (root) {
  root.FW_DATA = root.FW_DATA || {};
  root.FW_DATA['pond-taoyuan'] = {
    id: 'pond-taoyuan',
    title: '桃園埤塘',
    order: 1,
    icon: '🐸',
    blurb: '淡水池塘：藻類、水草、浮游動物、魚、水鳥，還有三種外來種。',
    draft: false,   // 2026-11-28 老師審核通過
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
        note: '南美洲引進的外來種，大量啃食水生植物，在台灣幾乎沒有天敵；實驗中吳郭魚會吃牠的幼螺。' },

      { id: 'tilapia', name: '吳郭魚', icon: '🐟', sci: 'Oreochromis spp.', alien: true, eats: ['phyto', 'peri', 'hornwort', 'daphnia', 'larva', 'snail'],
        note: '非洲引進的外來種，雜食性、耐污染、繁殖快，是台灣埤塘最常見的魚。主要吃藻類，水草、小動物和福壽螺幼螺是次要食物。' },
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
    // 每條連線的出處（詳見 資料審核/埤塘物種審核表.md）
    //   'A>B' ＝ A 吃 B；level：ok 充分／partial 部分／todo 待補
    refs: {
      'daphnia>phyto': { level: 'ok', src: '生態學報；Portland State 湖沼學講義', url: 'https://www.ecologica.cn/stxb/article/pdf/020510' },
      'larva>phyto': { level: 'ok', src: 'J. Med. Entomol. 41(5)（主食其實是細菌與碎屑）', url: 'https://doi.org/10.1603/0022-2585-41.5.853' },
      'tadpole>phyto': { level: 'partial', src: 'Herpetologica 72(2)（非澤蛙研究）', url: 'https://doi.org/10.1655/HERPETOLOGICA-D-15-00051' },
      'tadpole>peri': { level: 'partial', src: 'Herpetologica 72(2)（非澤蛙研究）', url: 'https://doi.org/10.1655/HERPETOLOGICA-D-15-00051' },
      'snail>hornwort': { level: 'ok', src: '農業部：福壽螺啃食水生植物', url: 'https://www.moa.gov.tw/ws.php?id=3939' },
      'snail>peri': { level: 'partial', src: '多數水生螺類刮食附著藻；同屬的佛州蘋果螺以附著藻為主，福壽螺則偏好水生植物', url: 'https://academic.oup.com/mollus/article/83/4/481/4091301' },
      'tilapia>phyto': { level: 'ok', src: 'FishBase：Oreochromis niloticus', url: 'https://www.fishbase.se/summary/2' },
      'tilapia>peri': { level: 'ok', src: 'FAO：尼羅吳郭魚以刮食附著藻為主', url: 'https://www.fao.org/fishery/docs/CDrom/aquaculture/I1129m/file/en/en_niletilapia.htm' },
      'tilapia>hornwort': { level: 'partial', src: 'FishBase、農業部（水生植物是次要食物）', url: 'https://www.moa.gov.tw/ws.php?id=2613' },
      'tilapia>daphnia': { level: 'partial', src: 'Lake Shala 研究（雨季、依體型而變）', url: 'https://doaj.org/article/8689aac33dea42bda48a039f5b9dedec' },
      'tilapia>larva': { level: 'ok', src: 'FishBase：昆蟲幼蟲有一定重要性', url: 'https://www.fishbase.se/summary/2' },
      'tilapia>snail': { level: 'partial', src: 'Halwart 2006：實驗室中吳郭魚會吃福壽螺幼螺，田間效果較弱（老師 2026-11-28 決定加入）', url: 'https://agris.fao.org/search/en/records/647248952c1d629bc979a564' },
      'gambusia>larva': { level: 'ok', src: '科技新報；TaiEOL', url: 'https://taieol.tw/pages/53983/media' },
      'gambusia>daphnia': { level: 'ok', src: '池塘研究：食蚊魚幾乎吃光 Daphnia；Copeia 105(3)：引進食蚊魚造成浮游動物大減', url: 'https://doi.org/10.1007/BF02187157' },
      'nymph>larva': { level: 'ok', src: '科普與學術文章', url: 'https://www.sciengine.com/doi/pdfView/C8D77C48D6AA4582A0FE4F44B8A7598C' },
      'nymph>tadpole': { level: 'ok', src: '科普與學術文章', url: 'https://www.sciengine.com/doi/pdfView/C8D77C48D6AA4582A0FE4F44B8A7598C' },
      'nymph>daphnia': { level: 'partial', src: '緬因州環保局：小齡水蠆以浮游動物為主', url: 'https://www1.maine.gov/dep/water/monitoring/biomonitoring/sampling/bugs/dragonsanddamsels.html' },
      'kingfisher>gambusia': { level: 'ok', src: 'Animal Diversity Web；日本國立科學博物館', url: 'https://animaldiversity.org/accounts/Alcedo_atthis/' },
      'kingfisher>tilapia': { level: 'ok', src: 'Animal Diversity Web（小型魚類）', url: 'https://animaldiversity.org/accounts/Alcedo_atthis/' },
      'kingfisher>tadpole': { level: 'partial', src: '只有圖說，待補文獻', url: 'https://wikiwand.com/simple/Alcedo_atthis' },
      'egret>tilapia': { level: 'ok', src: 'Ornithological Science 15:55', url: 'https://doi.org/10.2326/osj.15.55' },
      'egret>gambusia': { level: 'ok', src: 'Ornithological Science 15:55', url: 'https://doi.org/10.2326/osj.15.55' },
      'egret>tadpole': { level: 'ok', src: '稻田鷺科捕食蛙類與蝌蚪研究', url: 'https://core.ac.uk/download/33519992.pdf' },
      'egret>nymph': { level: 'ok', src: 'Ornithological Science 15:55（蜻蛉目幼蟲）', url: 'https://doi.org/10.2326/osj.15.55' },
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
