/* 桃園藻礁食物網（12 種）
 * ⚠️ 草案：2026-12-01 查證，等老師審核（第三階段工作清單 T16）。審核通過後把 draft 改成 false。
 * 每條連線的出處見 refs 與 資料審核/藻礁物種審核表.md。改了食性要同步改 refs，tests/data.test.js 會檢查。
 */
(function (root) {
  root.FW_DATA = root.FW_DATA || {};
  root.FW_DATA['reef-taoyuan'] = {
    id: 'reef-taoyuan',
    title: '桃園藻礁',
    order: 2,
    icon: '🪸',
    blurb: '觀新藻礁的潮間帶：殼狀珊瑚藻堆成的礁體、海藻、螺貝、螃蟹與岩鷺。',
    draft: true,
    species: [
      { id: 'cca', name: '殼狀珊瑚藻', icon: '🪸', sci: '無節珊瑚藻類（紅藻門）', alien: false, eats: [],
        note: '會沉積碳酸鈣的紅藻，一層層堆疊成藻礁，平均 10 年才長 1 公分；礁體的孔隙是許多生物的家。' },
      { id: 'seaweed', name: '大型海藻', icon: '🌿', sci: '石蓴、滸苔、紅藻與褐藻等', alien: false, eats: [],
        note: '長在礁石上的海藻，春天特別繁盛，是植食動物的主要食物。' },
      { id: 'biofilm', name: '底棲微藻', icon: '🟤', sci: '附著在礁石表面的矽藻等（藻膜）', alien: false, eats: [],
        note: '礁石表面一層薄薄的藻膜，肉眼不容易看到，卻是螺類刮食的主食。' },
      { id: 'plankton', name: '浮游植物', icon: '🟢', sci: '矽藻、甲藻等', alien: false, eats: [], renewable: true,
        note: '漲潮時隨海水帶來的微小藻類，是固著生物濾食的對象。每次漲潮都會補充，所以不會被吃光。' },

      { id: 'topshell', name: '草蓆鐘螺', icon: '🐚', sci: 'Monodonta labio', alien: false, eats: ['biofilm', 'seaweed'],
        note: '藻礁上最常見的螺之一，用齒舌刮食礁石表面的藻膜。' },
      { id: 'chiton', name: '石鱉', icon: '🪲', sci: 'Acanthopleura japonica（日本花棘石鱉）', alien: false, eats: ['cca', 'seaweed', 'biofilm'],
        note: '背上有八片殼板，緊貼礁石刮食藻類，刮下來的碎屑裡常有珊瑚藻和石粒。' },
      { id: 'barnacle', name: '藤壺', icon: '🌋', sci: '藤壺類', alien: false, eats: ['plankton'],
        note: '雖然長得像貝類，其實是甲殼類；固著在礁石上，伸出蔓足濾食浮游生物。' },
      { id: 'oyster', name: '牡蠣', icon: '🦪', sci: '牡蠣類', alien: false, eats: ['plankton', 'biofilm'],
        note: '固著在礁石上的雙殼貝，打開殼濾食海水中的浮游植物與懸浮的微藻。' },
      { id: 'rabbitfish', name: '籃子魚', icon: '🐟', sci: 'Siganus fuscescens（臭肚魚）', alien: false, eats: ['seaweed'],
        note: '藻礁潮池常見的植食性魚類，主要啃食紅藻和褐藻；背鰭有毒棘。' },

      { id: 'whelk', name: '疣荔枝螺', icon: '🐌', sci: 'Reishia clavigera', alien: false, eats: ['barnacle', 'oyster', 'chiton'],
        note: '肉食性的螺，在獵物殼上鑽洞進食；台灣潮間帶的牡蠣損失主要就是牠造成的。' },
      { id: 'crab', name: '短槳蟹', icon: '🦀', sci: 'Thalamita spp.', alien: false, eats: ['oyster', 'topshell', 'seaweed'],
        note: '藻礁上很常見的梭子蟹，雜食，會用螯夾碎貝類和螺，也吃海藻。' },

      { id: 'heron', name: '岩鷺', icon: '🐦‍⬛', sci: 'Egretta sacra', alien: false, eats: ['crab', 'rabbitfish'],
        note: '在礁石上慢慢走、伺機啄食的鷺鷥，主要吃小魚和螃蟹。' },
    ],
    questions: [
      '疣荔枝螺吃藤壺、牡蠣和石鱉。把牠抽掉以後，為什麼最先倒下的反而是藻類？這和「關鍵物種」一詞的由來（海星實驗）有什麼相似之處？',
      '藻礁要上千年才能長成。如果殼狀珊瑚藻因為開發或汙染消失，哪些物種會最先受到影響？',
      '比較埤塘和藻礁：哪一座塔比較容易倒？是因為物種少、食物種類少，還是天敵的關係？',
    ],
    // 每條連線的出處（詳見 資料審核/藻礁物種審核表.md）。'A>B' ＝ A 吃 B；level：ok 充分／partial 部分／todo 待補
    refs: {
      'topshell>biofilm': { level: 'ok', src: 'Monodonta labio：刮食微藻的植食性螺', url: 'https://en.wikipedia.org/wiki/Monodonta_labio' },
      'topshell>seaweed': { level: 'partial', src: '近緣的笠螺有大量攝食大型海藻的證據（Marine Biology 2016）；草蓆鐘螺本身未證實', url: 'https://link.springer.com/article/10.1007/s00227-016-2942-7' },
      'chiton>cca': { level: 'partial', src: '南非研究：石鱉等潮間帶軟體動物會主動攝食殼狀珊瑚藻（非同一種石鱉）', url: 'https://repository.uwc.ac.za/handle/10566/902' },
      'chiton>seaweed': { level: 'ok', src: '日本花棘石鱉腸胃內容物：藻類佔 50.4%（La mer 61）', url: 'https://www.sfjo-lamer.org/la_mer/lamer.61.1-2/lamer.61.1-2_13.pdf' },
      'chiton>biofilm': { level: 'ok', src: '同上；刮食礁石表面藻類', url: 'https://www.sfjo-lamer.org/la_mer/lamer.61.1-2/lamer.61.1-2_13.pdf' },
      'barnacle>plankton': { level: 'ok', src: '中研院週報：藤壺用蔓足濾食浮游生物', url: 'https://newsletter.sinica.edu.tw/reviews/knowledge/1334.pdf' },
      'oyster>plankton': { level: 'ok', src: '雙殼貝濾食浮游植物（懸浮食性綜述）', url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC3904936/' },
      'oyster>biofilm': { level: 'partial', src: '懸浮食性雙殼貝也吃被掀起的底棲微藻，比例視可得性而定（蛤蜊研究）', url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC3904936/' },
      'rabbitfish>seaweed': { level: 'ok', src: 'Siganus fuscescens 以紅藻、褐藻為主食（Edith Cowan University 論文）', url: 'https://ro.ecu.edu.au/theses/2139' },
      'whelk>barnacle': { level: 'ok', src: '疣荔枝螺捕食藤壺、牡蠣、貽貝（Marine Biology 2025）', url: 'https://link.springer.com/article/10.1007/s00227-025-04727-z' },
      'whelk>oyster': { level: 'ok', src: '台灣潮間帶牡蠣損失 87～100% 由疣荔枝螺造成', url: 'https://www.wikipedia.org/wiki/Reishia_clavigera' },
      'whelk>chiton': { level: 'ok', src: '疣荔枝螺捕食雙殼貝、笠螺、石鱉、藤壺', url: 'https://www.wikipedia.org/wiki/Reishia_clavigera' },
      'crab>oyster': { level: 'ok', src: 'Thalamita crenata 胃內容物以雙殼貝為主（J. Crust. Biol. 1996）', url: 'https://serm.ulb.be/wp-content/uploads/2022/04/Canniccietal_1996_JCrustBiol.pdf' },
      'crab>topshell': { level: 'partial', src: '同上：主要吃固著與行動緩慢的無脊椎動物（未指名螺類）', url: 'https://serm.ulb.be/wp-content/uploads/2022/04/Canniccietal_1996_JCrustBiol.pdf' },
      'crab>seaweed': { level: 'ok', src: '澳洲潮間帶族群最常見的食物是藻類（Williams 1981，同上引用）', url: 'https://serm.ulb.be/wp-content/uploads/2022/04/Canniccietal_1996_JCrustBiol.pdf' },
      'heron>crab': { level: 'ok', src: '岩鷺主要吃小螃蟹與小魚', url: 'https://www.heronconservation.org/herons-of-the-world/list-of-herons/eastern-reef-heron' },
      'heron>rabbitfish': { level: 'partial', src: '岩鷺主要吃 25 mm 以下的小魚（未指名籃子魚，只能吃幼魚）', url: 'https://www.heronconservation.org/herons-of-the-world/list-of-herons/eastern-reef-heron' },
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
