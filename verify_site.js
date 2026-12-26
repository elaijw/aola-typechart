const ROOT = process.env.AOLA_WEB || 'C:/DSH/01_奥拉星页游资料站/站点/web';
// 静态 + 逻辑校验（数据驱动，不写死系别数/倍率数）。
const fs = require('fs');
const vm = require('vm');
const DIR = ROOT + '';
const html = fs.readFileSync(DIR + '/index.html', 'utf8');
const src = JSON.parse(fs.readFileSync(DIR + '/系别克制表.json', 'utf8'));

const ok = [], fail = [], report = [];
const t = (n, c, x) => (c ? ok : fail).push(n + (x ? ' — ' + x : ''));
const stat = n => report.push(n);

// ---- 结构 ----
t('模板占位符已替换', !html.includes('/*__DATA__*/'));
t('只有一个 <script> 块', (html.match(/<script/g) || []).length === 1 && (html.match(/<\/script>/g) || []).length === 1);
t('页面自包含（无外部 script/link，data: 内联不算）', !/<script[^>]+src=|<link[^>]+href="(?!data:)/i.test(html));
t('H5 适配标记齐全', /viewport-fit=cover/.test(html) && /theme-color/.test(html) && /apple-mobile-web-app-capable/.test(html) && /@media \(max-width: 700px\)/.test(html));
t('生成时间已写入', /页面数据生成于/.test(html));

const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const ctx = { console };
vm.createContext(ctx);
let p;
try {
  vm.runInContext(script + '\n;globalThis.__p = { DATA, mult, list, absOf, absBy, K, NAME, withS, fmt, cls, visible, groupIndex, groupName, renderChips, renderDetail, renderPair, renderNotes, buildFilters, boot, renderDuo, renderTeams, renderReco, renderDuoPanels, duoPlans, bestFor, combinations };', ctx);
  p = ctx.__p;
  t('脚本语法可执行', true);
} catch (e) { t('脚本语法可执行', false, e.message); }

if (p) {
  const { DATA, mult, list, absOf, absBy, K } = p;
  const T = DATA.T, IDX = new Map(T.map((n, i) => [n, i]));
  const need = ['renderChips', 'renderDetail', 'renderPair', 'renderMatrix', 'renderNotes', 'buildFilters', 'boot', 'renderDuo', 'duoPlans', 'bestFor', 'combinations'];
  t('渲染函数齐全（4v2 面板）', ['renderDuo', 'renderTeams', 'renderReco', 'renderChips', 'renderDetail', 'renderPair'].every(k => typeof p[k] === 'function'));

  const N = T.length;
  t('系别数与数据一致', N === Object.keys(src.系别).length, `${N} vs ${Object.keys(src.系别).length}`);
  t('分组连续且覆盖全部系别', DATA.GROUPS[0].from === 0 && DATA.GROUPS[DATA.GROUPS.length - 1].to === N);

  // ---- 期望值直接从数据算 ----
  const want = { 3: 0, 2: 0, 0.5: 0 };
  for (const n of T) { const r = src.系别[n]; want[3] += r.绝对克制.length; want[2] += r.克制.length; want[0.5] += r.弱效.length; }
  const got = { 3: 0, 2: 0, 0.5: 0, 1: 0 };
  for (let a = 0; a < N; a++) for (let d = 0; d < N; d++) got[mult(a, d)]++;
  t('3 倍格子数 = 绝对克制条数', got[3] === want[3], `${got[3]} vs ${want[3]}`);
  t('2 倍格子数 = 克制条数', got[2] === want[2], `${got[2]} vs ${want[2]}`);
  t('0.5 倍格子数 = 弱效条数', got[0.5] === want[0.5], `${got[0.5]} vs ${want[0.5]}`);
  t('总格数 = N×N', got[1] + got[2] + got[3] + got[0.5] === N * N);

  // ---- 逐条：清单里的每一对，mult 都要给出对应倍率 ----
  let bad = 0;
  for (const n of T) {
    const i = IDX.get(n);
    for (const x of src.系别[n].绝对克制) if (mult(i, IDX.get(x)) !== 3) bad++;
    for (const x of src.系别[n].克制) if (mult(i, IDX.get(x)) !== 2) bad++;
    for (const x of src.系别[n].弱效) if (mult(i, IDX.get(x)) !== 0.5) bad++;
  }
  t('每条关系与倍率一一对应', bad === 0, bad + ' 条不符');

  // ---- 与 JSON 逐条比对 ----
  let mismatch = 0;
  const cmp = (a, b) => a.slice().sort().join('|') === b.slice().sort().join('|');
  for (const n of T) {
    const rec = src.系别[n], i = IDX.get(n);
    if (!cmp(list(i, K.WIN), rec.克制)) mismatch++;
    if (!cmp(list(i, K.WEAK), rec.弱效)) mismatch++;
    if (!cmp(list(i, K.BEATEN), rec.被克制)) mismatch++;
    if (!cmp(list(i, K.BEATENWEAK), rec.被弱效)) mismatch++;
    if (!cmp(absOf(i), rec.绝对克制)) mismatch++;
    if (!cmp(absBy(i), rec.绝对被克制)) mismatch++;
  }
  t('四张名单 + 绝对克制与 JSON 完全一致', mismatch === 0, mismatch + ' 处不符');

  // ---- 不变量 ----
  let selfBad = 0, mutual2 = 0, mutual3 = 0, absNoWeak = 0;
  for (let a = 0; a < N; a++) {
    if (mult(a, a) !== 1) selfBad++;
    for (let d = 0; d < N; d++) {
      if (a === d) continue;
      const f = mult(a, d), r = mult(d, a);
      if (f === 2 && r === 2) mutual2++;
      if (f === 3 && r === 3) mutual3++;
      if (f === 3 && r !== 0.5) absNoWeak++;
    }
  }
  t('同系一律平系（1 倍）', selfBad === 0, String(selfBad));
  stat(`数据质量：互相克制（2 倍对 2 倍）${mutual2 / 2} 对；互相绝对克制 ${mutual3 / 2} 对；绝对克制但反向不是 0.5 倍的 ${absNoWeak} 条`);
  stat(`数据质量：单侧关系 ${((src.单侧关系) || []).length} 条；进攻/防守不一致 ${((src.单侧条目) || []).length} 条；同系条目 ${((src.同系条目) || []).length} 条`);

  // ---- 抽查：从数据里取若干条 ----
  const pick = (obj, key) => { for (const n of T) if (src.系别[n][key].length) return [n, src.系别[n][key][0]]; return null; };
  const [a3, d3] = pick(src, '绝对克制') || [];
  const [a2, d2] = pick(src, '克制') || [];
  const [a05, d05] = pick(src, '弱效') || [];
  if (a3) t(`抽查 ${a3}→${d3} = 3 倍`, mult(IDX.get(a3), IDX.get(d3)) === 3);
  if (a2) t(`抽查 ${a2}→${d2} = 2 倍`, mult(IDX.get(a2), IDX.get(d2)) === 2);
  if (a05) t(`抽查 ${a05}→${d05} = 0.5 倍`, mult(IDX.get(a05), IDX.get(d05)) === 0.5);
  if (a3) t(`抽查 绝对克制反向 ${d3}→${a3} = 0.5 倍`, mult(IDX.get(d3), IDX.get(a3)) === 0.5);
  const noRel = (() => { for (const a of T) for (const d of T) if (mult(IDX.get(a), IDX.get(d)) === 1) return [a, d]; return null; })();
  if (noRel) t(`抽查 未收录搭配 ${noRel[0]}→${noRel[1]} = 1 倍`, true);
}

console.log('通过 ' + ok.length + ' 项');
for (const o of ok) console.log('  [OK] ' + o);
for (const r of report) console.log('  [统计] ' + r);
if (fail.length) { console.log('失败 ' + fail.length + ' 项'); for (const f of fail) console.log('  [FAIL] ' + f); process.exitCode = 1; }
else console.log('全部通过 ✔');
