// 平衡模擬（Node，不開視窗）：node tests/sim.js [資料檔名稱，預設 pond-taoyuan]
// 比較不同設定下：一局幾步、先手是否吃虧、完美對局結果、最常成為關鍵物種的物種
// 報告寫到 tests/out/sim/balance-<資料檔名稱>.md
const ENV = require('./_env');
const path = require('path'), fs = require('fs');
const G = require(path.join(ENV.ROOT, 'game.js'));
const Bot = require(path.join(ENV.ROOT, 'bot.js'));
const FW = require(path.join(ENV.ROOT, 'web.js'));
const WEB_NAME = process.argv[2] || 'pond-taoyuan';
const POND = ENV.loadData(WEB_NAME);
const web = FW.buildWeb(POND);
const N = +(process.env.SIM_GAMES || 2000);

const pct = (a, b) => b ? (100 * a / b).toFixed(0) + '%' : '—';
const VAL = { 1: '先手必勝', 0: '平手', '-1': '先手必輸' };
const FRAC = { 0: '全斷', [1 / 3]: '1/3', 0.5: '1/2', [2 / 3]: '2/3', 1: '少一種' };

function play(levels, rules, seed) {
  let s = G.createGame(levels.map((b, i) => ({ name: 'P' + i, bot: b })), { data: POND, rules, seed, first: 0 });
  const rng = G.seededRng(seed * 7919 + 1);
  const safeCounts = [];
  while (s.phase === 'play') {
    safeCounts.push(Bot.analyze(s).filter(x => !x.collapsed).length);
    s = G.applyAction(s, s.current, Bot.choose(s, { rng }));
  }
  return { s, safeCounts };
}

function runConfig(rules) {
  const s0 = G.createGame(['a', 'b'], { data: POND, rules, first: 0 });
  const value = Bot.positionValue(s0);
  const openSafe = Bot.analyze(s0).filter(x => !x.collapsed).length;
  const out = { rules, value, openSafe };
  // 簡單 vs 簡單（像兩個不太會算的學生）
  let steps = [], firstLoss = 0, draws = 0, safeSum = 0, safeN = 0; const keystone = {};
  for (let g = 1; g <= N; g++) {
    const { s, safeCounts } = play(['easy', 'easy'], rules, g);
    steps.push(s.history.length);
    safeCounts.forEach(c => { safeSum += c; safeN++; });
    if (s.result.type === 'draw') draws++;
    else { if (s.result.loser === 0) firstLoss++; keystone[s.result.keystone] = (keystone[s.result.keystone] || 0) + 1; }
  }
  steps.sort((a, b) => a - b);
  out.easy = {
    avg: steps.reduce((a, b) => a + b, 0) / N, min: steps[0], med: steps[N >> 1], max: steps[N - 1],
    firstLoss, draws, avgSafe: safeSum / safeN,
    keystone: Object.entries(keystone).sort((a, b) => b[1] - a[1]).slice(0, 5),
  };
  // 困難 vs 簡單（各當一半先手）
  let hardLoss = 0, easyLoss = 0;
  for (let g = 1; g <= N / 4; g++) {
    const lv = g % 2 ? ['hard', 'easy'] : ['easy', 'hard'];
    const { s } = play(lv, rules, g);
    if (s.result.type === 'collapse') (lv[s.result.loser] === 'hard' ? hardLoss++ : easyLoss++);
  }
  out.hard = { games: N / 4, hardLoss, easyLoss };
  return out;
}

const configs = [];
for (const collapseShare of [0.2, 0.25, 1 / 3, 0.5]) configs.push({ collapseShare, starveBelow: 0.5, topDown: true });
for (const collapseAt of [2, 3, 4]) configs.push({ collapseAt, starveBelow: 0.5, topDown: true });
configs.push({ collapseShare: 0.25, starveBelow: 0.5, topDown: false });
for (const starveBelow of [0, 1 / 3, 2 / 3, 1]) configs.push({ collapseShare: 0.25, starveBelow, topDown: true });

const t0 = Date.now();
const rows = configs.map(runConfig);
const isDefault = r => r.collapseShare === 0.25 && r.starveBelow === 0.5 && r.topDown;
const SHARE = { 0.2: '剩下的 1/5', 0.25: '剩下的 1/4', [1 / 3]: '剩下的 1/3', 0.5: '剩下的 1/2' };
const thrText = r => r.collapseShare != null ? SHARE[r.collapseShare] : `固定 ${r.collapseAt} 種`;

// 三人（預設設定）
let three = { firstLoss: [0, 0, 0], draws: 0, steps: 0 };
for (let g = 1; g <= N / 2; g++) {
  const { s } = play(['easy', 'easy', 'easy'], {}, g);
  three.steps += s.history.length;
  if (s.result.type === 'draw') three.draws++; else three.firstLoss[s.result.loser]++;
}

const L = [];
L.push('# 平衡模擬報告', '');
L.push(`> 產生時間：${new Date().toLocaleString('zh-TW')}　·　食物網：${web.title}${web.draft ? '（草案）' : ''} ${web.ids.length} 種　·　每種設定 ${N} 局簡單 vs 簡單、${N / 4} 局困難 vs 簡單`);
L.push('> 「簡單」＝隨機挑這一步不會倒的物種，模擬「不太會算的學生」；「困難」＝完美對局。', '');
L.push('## 各設定比較（2 人）', '');
L.push('| 倒塌門檻 | 餓死線 | 由上而下 | 完美對局 | 開局安全選項 | 平均步數（最少／中位／最多） | 平均每步安全選項 | 先手輸 | 平手 | 困難電腦輸／簡單電腦輸 | 最常成為關鍵物種 |');
L.push('|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) {
  const e = r.easy, k = e.keystone.map(([id, c]) => `${web.name(id)} ${pct(c, N - e.draws)}`).join('、');
  L.push(`| ${thrText(r.rules)}${isDefault(r.rules) ? ' ⭐' : ''} | ${FRAC[r.rules.starveBelow]} | ${r.rules.topDown ? '開' : '關'} | ${VAL[r.value]} | ${r.openSafe}/12 | ${e.avg.toFixed(1)}（${e.min}／${e.med}／${e.max}） | ${e.avgSafe.toFixed(1)} | ${pct(e.firstLoss, N)} | ${pct(e.draws, N)} | ${r.hard.hardLoss}／${r.hard.easyLoss} | ${k} |`);
}
L.push('', '⭐ 目前預設值。', '');
L.push('## 三人（預設設定，簡單電腦）', '');
L.push(`${N / 2} 局，平均 ${(three.steps / (N / 2)).toFixed(1)} 步；輸的人：第 1 位 ${pct(three.firstLoss[0], N / 2)}、第 2 位 ${pct(three.firstLoss[1], N / 2)}、第 3 位 ${pct(three.firstLoss[2], N / 2)}；平手 ${pct(three.draws, N / 2)}。`, '');
L.push('## 完整食物網單獨移除（預設設定）', '');
L.push('| 物種 | 帶走幾種 |', '|---|---|');
for (const r of FW.removalTable(web, null)) L.push(`| ${web.name(r.id)} | ${r.total}${r.collapsed ? '（倒）' : ''} |`);
L.push('', `_模擬耗時 ${((Date.now() - t0) / 1000).toFixed(1)} 秒_`);

const file = path.join(ENV.out('sim'), `balance-${WEB_NAME}.md`);
fs.writeFileSync(file, L.join('\n') + '\n');
const d = rows.find(r => isDefault(r.rules));
console.log(`預設設定：平均 ${d.easy.avg.toFixed(1)} 步、先手輸 ${pct(d.easy.firstLoss, N)}、平手 ${pct(d.easy.draws, N)}、完美對局 ${VAL[d.value]}`);
console.log('報告：' + file);
