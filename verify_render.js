const ROOT = process.env.AOLA_WEB || 'C:/DSH/01_奥拉星页游资料站/站点/web';
// 渲染冒烟测试：给页面脚本喂一个极简 DOM 桩，跑 boot() 并检查真实产出的 HTML。
const fs = require('fs');
const vm = require('vm');
const DIR = ROOT + '';
const html = fs.readFileSync(DIR + '/index.html', 'utf8');
const src = JSON.parse(fs.readFileSync(DIR + '/系别克制表.json', 'utf8'));
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const stripTags = h => String(h).replace(/<[^>]*>/g, '');

const els = new Map();
const el = id => ({
  id, innerHTML: '', textContent: '', value: 0, hidden: false, dataset: {}, handlers: {},
  addEventListener(t, f) { (this.handlers[t] = this.handlers[t] || []).push(f); }
});
const document = { getElementById(id) { if (!els.has(id)) els.set(id, el(id)); return els.get(id); }, addEventListener() { } };
const location = { pathname: '/index.html', search: '' };
const history = { replaceState() { } };
const store = new Map();
const localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
const ctx = { console, document, location, history, URLSearchParams, Date, localStorage };
vm.createContext(ctx);
vm.runInContext(script + '\n;globalThis.__p = { DATA, boot, select, renderChips, renderDetail, renderPair, renderNotes, buildFilters, buildBossSelects, renderDuo, duoPlans, bestFor, combinations, candidateList, readURL, sync, renderTeams, teamRows, renderDuoPanels, setFoldSummary, bindFold, renderBossSug, setBossByPet, searchPets, bossLabel, TEAMS, teamRows, state, mult, IDX, withS };', ctx);
const p = ctx.__p;
const T = p.DATA.T, N = T.length, IDX = p.IDX;

const ok = [], fail = [];
const t = (n, c, x) => (c ? ok : fail).push(n + (x ? ' — ' + x : ''));
const g = id => els.get(id);
const count = (s, re) => (s.match(re) || []).length;

let bootErr = null;
try { p.boot(); } catch (e) { bootErr = e; }
t('boot() 无异常', !bootErr, bootErr && bootErr.message);

// chips：数量 = 系别数，且按分组出现
const chips = g('chips').innerHTML;
t(`系别 chips 数量 = ${N}`, count(chips, /data-go="/g) === N, String(count(chips, /data-go="/g)));
t('chips 按分组分节', p.DATA.GROUPS.every(gr => chips.includes(gr.name)));

// 筛选按钮：分组数 + 全部
t(`筛选按钮 = 全部分组（${p.DATA.GROUPS.length + 1} 个）`, count(g('filters').innerHTML, /data-f="/g) === p.DATA.GROUPS.length + 1);

// 详情：六组标题
t('详情渲染了系名', /<h2>/.test(g('detail').innerHTML));
t('详情含六个分组标题', ['克制', '绝对克制', '弱效', '被克制', '被绝对克制', '被弱效'].every(x => g('detail').innerHTML.includes(x)));

// 挑一个关系最多的系，检查它的名单都出现在详情里
let busiest = T[0];
for (const n of T) { const r = src.系别[n]; const c = r.克制.length + r.绝对克制.length + r.弱效.length; const b = src.系别[busiest]; if (c > b.克制.length + b.绝对克制.length + b.弱效.length) busiest = n; }
p.select(IDX.get(busiest));
const d = g('detail').innerHTML;
t(`详情标题 = ${busiest}系`, stripTags((d.match(/<h2>([\s\S]*?)<\/h2>/) || ['', ''])[1]).includes(p.withS(busiest)));
const rec = src.系别[busiest];
const shown = [...rec.克制, ...rec.绝对克制, ...rec.弱效, ...rec.被克制, ...rec.绝对被克制, ...rec.被弱效];
t(`${busiest} 的名单都渲染出来了`, shown.every(x => d.includes(p.withS(x))), shown.filter(x => !d.includes(p.withS(x))).join(','));
t('详情标注了分组', d.includes(p.DATA.GROUPS.map(x => x.name).find(nm => d.includes(nm)) || '###'));

// 对比器：从数据里取三种倍率各一条
const firstWith = key => { for (const n of T) if (src.系别[n][key].length) return [n, src.系别[n][key][0]]; return null; };
for (const [key, expect] of [['绝对克制', '3 倍 · 绝对克制'], ['克制', '2 倍 · 克制'], ['弱效', '0.5 倍 · 弱效']]) {
  const hit = firstWith(key);
  if (!hit) continue;
  p.state.atk = IDX.get(hit[0]); p.state.def = IDX.get(hit[1]); p.renderPair();
  t(`对比器 ${hit[0]}→${hit[1]} 显示「${expect}」`, g('pair').innerHTML.includes(expect));
}

// 搜索：中文 + 拼音
const sample = T.find(n => (p.DATA.PY[IDX.get(n)] || '').includes(' ') && p.DATA.PY[IDX.get(n)].split(' ')[0] !== n) || T[0];
const py = p.DATA.PY[IDX.get(sample)].split(' ')[0];
p.state.q = sample; p.renderChips();
t(`搜「${sample}」命中`, g('chips').innerHTML.includes(sample));
t(`搜「${sample}」结果变少`, count(g('chips').innerHTML, /data-go="/g) <= N);
p.state.q = py; p.renderChips();
t(`搜拼音「${py}」命中 ${sample}`, g('chips').innerHTML.includes(sample));
p.state.q = ''; p.renderChips();

// ---- 4v2 双 Boss 方案 ----
const hasType = n => IDX.has(n);
const B1 = hasType('草') ? IDX.get('草') : 0;
const B2 = hasType('电') ? IDX.get('电') : 1;
const allIdx = T.map((_, i) => i);
p.state.b1 = B1; p.state.b2 = B2; p.state.k = 2; p.renderDuo();
const duo = g('duo').innerHTML;
t('双 Boss 面板已渲染', duo.includes('Boss 1') && duo.includes('Boss 2') && duo.includes('推荐组合'));
t('面板列出「一个系通吃」', duo.includes('通吃两个 Boss'));

// 通吃名单 = 对两个 Boss 都 ≥2 倍的系别
const dualExpected = allIdx.filter(i => p.mult(i, B1) >= 2 && p.mult(i, B2) >= 2);
const dualShown = dualExpected.filter(i => duo.includes('>' + p.withS(T[i]) + '<span'));
t('通吃名单与暴力枚举一致', dualShown.length === dualExpected.length, `${dualShown.length}/${dualExpected.length}`);

// 推荐组合：与独立暴力枚举的最优解对比
const POINT = { 3: 3, 2: 2, 1: 0, 0.5: -2 };
const pickBest = (boss, set) => set.reduce((b, a) => {
  const ma = p.mult(a, boss), mb = p.mult(b, boss);
  return (POINT[ma] > POINT[mb] || (POINT[ma] === POINT[mb] && ma > mb)) ? a : b;
}, set[0]);
function bruteBest(k) {
  const sets = [];
  const walk = (start, acc) => {
    if (acc.length === k) { sets.push(acc.slice()); return; }
    for (let i = start; i < N; i++) { acc.push(i); walk(i + 1, acc); acc.pop(); }
  };
  walk(0, []);
  let bestScore = -Infinity, bestSets = [];
  for (const s of sets) {
    const sc = POINT[p.mult(pickBest(B1, s), B1)] + POINT[p.mult(pickBest(B2, s), B2)];
    if (sc > bestScore) { bestScore = sc; bestSets = [s]; } else if (sc === bestScore) bestSets.push(s);
  }
  return { bestScore, bestSets };
}
const parseFirstPlan = () => {
  const m = g('duo').innerHTML.match(/1\.([\s\S]*?)<\/b>\s*<span class="multi">— 合计 (-?\d+) 分/);
  return m ? { names: stripTags(m[1]).trim().split(' + ').map(s => s.trim().replace(/系$/, '')), score: +m[2] } : null;
};
const brute2 = bruteBest(2);
const plan2 = parseFirstPlan();
t('k=2 推荐方案存在', !!plan2, JSON.stringify(plan2));
if (plan2) {
  t('k=2 推荐分数 = 暴力枚举最优分', plan2.score === brute2.bestScore, `${plan2.score} vs ${brute2.bestScore}`);
  const key = s => s.slice().sort().join(',');
  t('k=2 推荐组合属于最优解集合', brute2.bestSets.some(s => key(s) === key(plan2.names.map(n => IDX.get(n)))), plan2.names.join('+'));
  const covers = plan2.names.map(n => [p.mult(IDX.get(n), B1), p.mult(IDX.get(n), B2)]);
  t('k=2 方案对每个 Boss 都至少有 2 倍', Math.max(...covers.map(c => c[0])) >= 2 && Math.max(...covers.map(c => c[1])) >= 2, JSON.stringify(covers));
}
p.state.k = 1; p.renderDuo();
const brute1 = bruteBest(1);
const plan1 = parseFirstPlan();
t('k=1 推荐分数 = 暴力枚举最优分', plan1 && plan1.score === brute1.bestScore, plan1 ? `${plan1.score} vs ${brute1.bestScore}` : 'no plan');
p.state.k = 3; p.renderDuo();
const plan3 = parseFirstPlan();
t('k=3 推荐给出 3 个系别', !!plan3 && plan3.names.length === 3, plan3 ? plan3.names.join('+') : 'no plan');
p.state.k = 2; p.renderDuo();

// 换一组「确实存在通吃系」的 Boss，验证通吃名单真的列全了
let dB1 = null, dB2 = null, dA = null;
for (const a of allIdx) {
  const hits = allIdx.filter(x => x !== a && p.mult(a, x) >= 2);
  if (hits.length >= 2) { dA = a; dB1 = hits[0]; dB2 = hits[1]; break; }
}
if (dA != null) {
  p.state.b1 = dB1; p.state.b2 = dB2; p.state.k = 2; p.renderDuo();
  const html2 = g('duo').innerHTML;
  const dualExp = allIdx.filter(i => p.mult(i, dB1) >= 2 && p.mult(i, dB2) >= 2);
  t(`通吃名单包含 ${T[dA]}（对 ${T[dB1]}/${T[dB2]} 都 ≥2 倍）`, html2.includes('>' + p.withS(T[dA]) + '<span'));
  t('通吃名单条数与暴力枚举一致', dualExp.length === dualExp.filter(i => html2.includes('>' + p.withS(T[i]) + '<span')).length, `${dualExp.length} 条`);
  const plan = parseFirstPlan();
  const cover = plan ? plan.names.map(nm => [p.mult(IDX.get(nm), dB1), p.mult(IDX.get(nm), dB2)]) : [];
  t('该组合下推荐方案覆盖两个 Boss（各自 ≥2 倍）', !!plan && Math.max(...cover.map(c => c[0])) >= 2 && Math.max(...cover.map(c => c[1])) >= 2, JSON.stringify(cover));
}
p.state.b1 = B1; p.state.b2 = B2; p.state.k = 2; p.renderDuo();

// Boss 会反打的系别名单
const badExpected = allIdx.filter(i => p.mult(B1, i) >= 2);
const badShown = badExpected.filter(i => duo.includes('>' + p.withS(T[i]) + '<span'));
t('「会被反打」名单与暴力枚举一致', badShown.length === badExpected.length, `${badShown.length}/${badExpected.length}`);

// 点击推荐里的系别应切到该系详情
const target = p.state.cur === 5 ? 7 : 5;
g('duo').handlers.click[0]({ target: { closest: () => ({ dataset: { go: String(target) } }) } });
t('点击推荐系别可切换详情', p.state.cur === target, String(p.state.cur));
p.state.b1 = B1; p.state.b2 = B1; p.renderDuo();
t('两个 Boss 同系时给出提示', g('duo').innerHTML.includes('同一个系别'));

// ---- 五体系队 ----
const pickB = (boss, set) => set.reduce((b, a) => {
  const ma = p.mult(a, boss), mb = p.mult(b, boss);
  return (POINT[ma] > POINT[mb] || (POINT[ma] === POINT[mb] && ma > mb)) ? a : b;
}, set[0]);
const rowsForTeam = t => {
  if (t.special) return null;
  const fixed = [IDX.get(t.fixed)].filter(x => x !== undefined);
  const opts = [...new Set(t.options.map(n => IDX.get(n)).filter(x => x !== undefined))];
  const rows = (opts.length ? opts : [null]).map(opt => {
    const set = opt === null ? fixed.slice() : [...new Set(fixed.concat(opt))];
    const a1 = pickB(B1, set), a2 = pickB(B2, set);
    return { set, score: POINT[p.mult(a1, B1)] + POINT[p.mult(a2, B2)] };
  });
  return rows.sort((x, y) => y.score - x.score);
};
p.state.b1 = B1; p.state.b2 = B2; p.renderTeams();
const th = g('teams').innerHTML;
t('体系队面板渲染了全部队伍', p.TEAMS.every(x => th.includes(x.name)), `配置 ${p.TEAMS.length} 个队`);
const blocks = th.split('<div class="grp g-win"').slice(1);
t('队伍块数与配置一致', blocks.length === p.TEAMS.length, `${blocks.length} vs ${p.TEAMS.length}`);
for (const tm of p.TEAMS) {
  const blk = blocks.find(b => b.includes(tm.name)) || '';
  const m = blk.match(/(?:固定[^｜]*|特殊队)\s*｜\s*(-?\d+) 分/);
  if (tm.special) continue;
  const exp = (rowsForTeam(tm) || [])[0].score;
  t(`${tm.name}：最优分 = 独立枚举`, m && +m[1] === exp, `${m && m[1]} vs ${exp}`);
  const rec = blk.match(/推荐搭配：<b>([^<]+)<\/b>/);
  const names = rec ? rec[1].split(' + ').map(x => x.trim().replace(/系$/, '')) : [];
  t(`${tm.name}：最优搭配含固定打手 ${tm.fixed}`, names.includes(tm.fixed), names.join('+'));
  t(`${tm.name}：另一系别取自该队选项`, names.every(n => n === tm.fixed || tm.options.includes(n)), names.join('+'));
}
const scores = blocks.map(b => { const m = b.match(/(?:固定[^｜]*|特殊队)\s*｜\s*(-?\d+) 分/); return m ? +m[1] : null; });
t('队伍按分数从高到低排名', scores.every((s, i) => i === 0 || scores[i - 1] >= s), JSON.stringify(scores));
t('每队都列出全部搭配对照表', p.TEAMS.every(tm => (blocks.find(b => b.includes(tm.name)) || '').match(/<tr/g).length >= 2));

// ---- 蜜蜂队（特殊队）----
const bee = p.TEAMS.find(x => x.name === '蜜蜂队');
t('蜜蜂队已加入体系队配置', !!bee && bee.special === 'bee', p.TEAMS.map(x => x.name).join('、'));
const beeBlockOf = () => (g('teams').innerHTML.split('<div class="grp g-win"').slice(1).find(b => b.includes('蜜蜂队'))) || '';
t('蜜蜂队卡片显示条件说明', beeBlockOf().includes('光 + 任意系别，或单系通吃'), beeBlockOf().slice(0, 60));
t('蜜蜂队标注为特殊队', beeBlockOf().includes('特殊队'));

// ① 单系通吃：找一对能被同一个系别同时压制的 Boss
let singlePair = null;
for (const a1 of T) { for (const a2 of T) {
  if (a1 === a2) continue;
  const hit = T.find(x => p.mult(IDX.get(x), IDX.get(a1)) >= 2 && p.mult(IDX.get(x), IDX.get(a2)) >= 2);
  if (hit) { singlePair = [a1, a2, hit]; break; }
} if (singlePair) break; }
if (singlePair) {
  p.state.b1 = IDX.get(singlePair[0]); p.state.b2 = IDX.get(singlePair[1]); p.renderTeams();
  const blk = beeBlockOf();
  const rec = blk.match(/推荐搭配：<b>([^<]+)<\/b>/);
  const names = rec ? rec[1].split(' + ').map(x => x.trim()) : [];
  t(`蜜蜂队：单系通吃（${singlePair[0]}+${singlePair[1]}）时只带一个系别`, names.length === 1, names.join('+'));
  t(`蜜蜂队：推荐的就是那个通吃系别「${singlePair[2]}」`, names[0] === p.withS(singlePair[2]), names.join('+'));
  const lvl = blk.match(/class="lvl [^"]*">([^<]+)</);
  t('蜜蜂队：单系通吃时为可用（完美/适用）', lvl && ['完美', '适用'].includes(lvl[1]), lvl && lvl[1]);
}

// ② 光 + 任意：找一对「光克一个、但没有任何单系通吃」的 Boss
let lightPair = null;
for (const a1 of T) { for (const a2 of T) {
  if (a1 === a2) continue;
  const i1 = IDX.get(a1), i2 = IDX.get(a2), L = IDX.get('光');
  const single = T.some(x => p.mult(IDX.get(x), i1) >= 2 && p.mult(IDX.get(x), i2) >= 2);
  if (single) continue;
  const ok = (p.mult(L, i1) >= 2 && T.some(x => p.mult(IDX.get(x), i2) >= 2))
          || (p.mult(L, i2) >= 2 && T.some(x => p.mult(IDX.get(x), i1) >= 2));
  if (ok) { lightPair = [a1, a2]; break; }
} if (lightPair) break; }
if (lightPair) {
  p.state.b1 = IDX.get(lightPair[0]); p.state.b2 = IDX.get(lightPair[1]); p.renderTeams();
  const blk = beeBlockOf();
  const rec = blk.match(/推荐搭配：<b>([^<]+)<\/b>/);
  const names = rec ? rec[1].split(' + ').map(x => x.trim()) : [];
  t(`蜜蜂队：光+任意（${lightPair[0]}+${lightPair[1]}）时带两个系别`, names.length === 2, names.join('+'));
  t('蜜蜂队：推荐里含光系', names.includes('光系'), names.join('+'));
  const lvl = blk.match(/class="lvl [^"]*">([^<]+)</);
  t('蜜蜂队：这种情况下为可用（完美/适用）', lvl && ['完美', '适用'].includes(lvl[1]), lvl && lvl[1]);
}

// ③ 光克不动、且没有单系通吃 → 不适用（而不是消失）
let badPair = null;
for (const a1 of T) { for (const a2 of T) {
  if (a1 === a2) continue;
  const i1 = IDX.get(a1), i2 = IDX.get(a2), L = IDX.get('光');
  const single = T.some(x => p.mult(IDX.get(x), i1) >= 2 && p.mult(IDX.get(x), i2) >= 2);
  const lightOk = p.mult(L, i1) >= 2 || p.mult(L, i2) >= 2;
  if (!single && !lightOk) { badPair = [a1, a2]; break; }
} if (badPair) break; }
if (badPair) {
  p.state.b1 = IDX.get(badPair[0]); p.state.b2 = IDX.get(badPair[1]); p.renderTeams();
  const blk = beeBlockOf();
  const lvl = blk.match(/class="lvl [^"]*">([^<]+)</);
  t(`蜜蜂队：光克不动时标为不适用（${badPair[0]}+${badPair[1]}）`, lvl && lvl[1] === '不适用', lvl && lvl[1]);
}

p.state.b1 = B1; p.state.b2 = B2; p.renderDuoPanels();

// 单 Boss（两个 Boss 同系）时第二列显示 —
p.renderTeams.call(null);
const saveB2 = p.state.b2;
p.state.b2 = p.state.b1; p.renderTeams();
t('单 Boss 时 Boss 2 列显示 —', g('teams').innerHTML.includes('<td>—</td>'));
p.state.b2 = saveB2; p.renderTeams();

// 点击队伍里的系别可切详情
const teamChip = IDX.get('火');
const curBefore = p.state.cur;
g('teams').handlers.click[0]({ target: { closest: () => ({ dataset: { go: String(teamChip) } }) } });
t('点击队伍系别可切换详情', p.state.cur === teamChip && p.state.cur !== curBefore);
p.state.b1 = B1; p.state.b2 = B2; p.renderDuoPanels();

// ---- 顶部结论（Boss 输入后直接推荐）----
const statusOf = tm => {
  const rows = tm.special ? p.teamRows(tm, B1, B2) : rowsForTeam(tm);
  if (!rows || !rows.length) return null;
  const best = rows[0], same = B1 === B2;
  const m1 = p.mult(best.set[0] === undefined ? 0 : pickB(B1, best.set), B1);
  const a1 = pickB(B1, best.set), a2 = same ? a1 : pickB(B2, best.set);
  const mm1 = p.mult(a1, B1), mm2 = same ? mm1 : p.mult(a2, B2);
  const level = (mm1 >= 3 && mm2 >= 3) ? '完美' : (mm1 >= 2 && mm2 >= 2) ? '适用' : (mm1 >= 2 || mm2 >= 2) ? '勉强' : '不适用';
  return { team: tm, best, mm1, mm2, level, score: best.score };
};
p.state.b1 = B1; p.state.b2 = B2; p.renderDuoPanels();
const reco = g('reco').innerHTML;
t('顶部结论已渲染', reco.includes('Boss：') && reco.length > 20);
t('结论优先给体系队', reco.includes('推荐体系队'));
const allStatus = p.TEAMS.map(statusOf).filter(Boolean);
const app = allStatus.filter(s => s.level === '适用' || s.level === '完美').sort((a, b) => b.score - a.score);
t('草+电 存在适用的体系队', app.length > 0, JSON.stringify(allStatus.map(s => `${s.team.name}:${s.level}:${s.score}`)));
if (app.length) {
  t(`结论推荐的队 = 适用里分最高的 ${app[0].team.name}`, reco.includes(`推荐体系队 <b>${app[0].team.name}</b>`));
  t('结论给出该队的具体搭配', app[0].best.set.every(i => reco.includes(p.withS(T[i]))));
}
t('结论同时给出散队方案', reco.includes('散队'));
const duoTop = (() => {
  const bm = g('duo').innerHTML.match(/1\.([\s\S]*?)<\/b>\s*<span class="multi">— 合计 (-?\d+) 分/);
  return bm ? { names: stripTags(bm[1]), score: +bm[2] } : null;
})();
t('结论里的散队与散队面板第一名一致', duoTop && stripTags(reco).includes(duoTop.names.trim()), duoTop ? duoTop.names : 'n/a');
t('队伍卡片带适用等级标签', count(th, /class="lvl lvl-/g) === p.TEAMS.length, `${count(th, /class="lvl lvl-/g)} 个标签`);

// 找一组「没有体系队适用」的 Boss，验证结论会退化为散队建议
let noTeam = null;
for (let i = 0; i < N && !noTeam; i++) for (let j = i + 1; j < N && !noTeam; j++) {
  const anyApply = p.TEAMS.some(tm => {
    if (tm.special) {                      // 蜜蜂队：单系通吃 或 光+任意
      const L = IDX.get('光');
      const single = T.some(x => p.mult(IDX.get(x), i) >= 2 && p.mult(IDX.get(x), j) >= 2);
      const lightOk = (p.mult(L, i) >= 2 && T.some(x => p.mult(IDX.get(x), j) >= 2))
                   || (p.mult(L, j) >= 2 && T.some(x => p.mult(IDX.get(x), i) >= 2));
      return single || lightOk;
    }
    const fixed = [IDX.get(tm.fixed)];
    const opts = [...new Set((tm.options || []).map(n => IDX.get(n)))];
    return (opts.length ? opts : [null]).some(opt => {
      const set = opt === null ? fixed : [...new Set(fixed.concat(opt))];
      return p.mult(pickB(i, set), i) >= 2 && p.mult(pickB(j, set), j) >= 2;
    });
  });
  if (!anyApply) noTeam = [i, j];
}
if (noTeam) {
  p.state.b1 = noTeam[0]; p.state.b2 = noTeam[1]; p.renderDuoPanels();
  const r2 = g('reco').innerHTML;
  t('没有适用体系队时明确说明并给散队', r2.includes('没有体系队能同时压制') && r2.includes('建议散队'), `${T[noTeam[0]]}+${T[noTeam[1]]}`);
} else {
  t('没有适用体系队时明确说明并给散队', true, '（全部 Boss 组合都至少有一个体系队适用，跳过）');
}
p.state.b1 = B1; p.state.b2 = B2; p.renderDuoPanels();

// ---- Boss 名字搜索（输入亚比名 → 直接出阵容）----
const P = p.DATA.PETS;
p.state.bname = [null, null];
const petName = P.n.find(x => x.includes('圣天伊') && !/[（）()\s]/.test(x)) || P.n.find(x => !/[（）()\s]/.test(x));
const petIdx = P.n.indexOf(petName);
g('bq1').value = petName.slice(0, 3);
p.renderBossSug(0);
const sug1 = g('bs1').innerHTML;
t(`Boss 名字联想有候选（搜「${petName.slice(0, 3)}」）`, sug1.includes('data-boss-pet='), petName);
t('联想里标出该亚比的系别', sug1.includes(p.withS(T[P.t[petIdx]])));
const firstPetIdx = +sug1.match(/data-boss-pet="(\d+)"/)[1];
g('bs1').handlers.click[0]({ target: { closest: () => ({ dataset: { slot: '0', bossPet: String(firstPetIdx) } }) } });
t('选中候选后 Boss 系别 = 该亚比的系别', p.state.b1 === P.t[firstPetIdx], `${T[p.state.b1]} vs ${T[P.t[firstPetIdx]]}`);
t('记住 Boss 名字', p.state.bname[0] === P.n[firstPetIdx], String(p.state.bname[0]));
t('推荐标题显示「名字（系别）」', stripTags(g('reco').innerHTML).includes(P.n[firstPetIdx]) && stripTags(g('reco').innerHTML).includes('（' + p.withS(T[P.t[firstPetIdx]]) + '）'));
t('选完后输入框清空、联想收起', g('bq1').value === '' && g('bs1').hidden === true);
g('bq2').value = petName.slice(0, 3);
p.renderBossSug(1);
g('bq2').handlers.keydown[0]({ key: 'Enter' });
t('回车选第一条候选', p.state.bname[1] != null, String(p.state.bname[1]));
const exName = (p.DATA.PETS.ex.n || []).find(x => !/[（）()\s]/.test(x));
if (exName) {
  g('bq1').value = exName.slice(0, 3);
  p.renderBossSug(0);
  const s = g('bs1').innerHTML;
  t(`原系亚比「${exName}」被标为用不了`, s.includes('原系') && /class="no"[^>]*disabled/.test(s), s.slice(0, 120));
} else t('原系亚比给出提示', true, '（无原系样本）');
g('b1').handlers.change[0]({ target: { value: '3' } });
t('手动改下拉后清掉 Boss 名字', p.state.bname[0] === null && p.state.b1 === 3);
p.state.bname = [null, null]; p.renderDuoPanels();

// ---- 多选系别 + 合并视图 ----
const winOf = n => new Set([...src.系别[n].克制, ...src.系别[n].绝对克制]);
let pairN = null;
for (const a of T) { for (const b of T) { if (a === b) continue; const inter = [...winOf(a)].filter(x => winOf(b).has(x)); if (inter.length >= 2) { pairN = [a, b]; break; } } if (pairN) break; }
const A = IDX.get(pairN[0]), B = IDX.get(pairN[1]);
p.state.multi = []; p.state.dview = 'single';
p.select(A, false); p.select(B, false);
t(`点两个系别进入多选（${pairN.join('+')}）`, p.state.multi.length === 2 && p.state.multi.includes(A) && p.state.multi.includes(B), JSON.stringify(p.state.multi));
t('多选提示列出已选系别', g('dsel').textContent.includes(p.withS(T[A])) && g('dsel').textContent.includes(p.withS(T[B])));
t('逐个详情渲染出两张卡', count(g('detail').innerHTML, /<h2>/g) === 2, String(count(g('detail').innerHTML, /<h2>/g)));
p.state.dview = 'merge'; p.renderDetail();
const mt = g('detail').innerHTML;
const boldNames = h => [...h.matchAll(/<b[^>]*>([\s\S]*?)<\/b>/g)].map(m => m[1].replace(/<[^>]*>/g, ''));
const mtBolds = boldNames(mt);
t('共同克制视图已渲染', mt.includes('共同克制') && mt.includes('要打的目标'));
const CA = a => new Set([...src.系别[a].克制, ...src.系别[a].绝对克制]);      // 独立算：该系 ≥2 倍能打的目标
const cover = a => pairN.filter(t => CA(a).has(t)).length;
const maxCov = Math.max(...T.filter(a => !pairN.includes(a)).map(cover));
const topSet = T.filter(a => !pairN.includes(a) && cover(a) === maxCov);
t(`目标 ${pairN.join('+')}：最高覆盖 ${maxCov}/${pairN.length}`, maxCov >= 1);
t('最高覆盖的系别都被列出', topSet.every(n => mtBolds.includes(p.withS(n))), topSet.join('、'));
t('分组标题与最高覆盖一致', maxCov === pairN.length ? mt.includes(`能一次克制全部 ${pairN.length} 个`) : mt.includes(`能克制其中 ${maxCov} 个`));
const zero = T.filter(a => !pairN.includes(a) && cover(a) === 0);
t('一个目标都克不动的系别不出现', zero.every(n => !mtBolds.includes(p.withS(n))), `${zero.length} 个`);
const threeT = T.find(a => !pairN.includes(a) && pairN.some(t => p.mult(IDX.get(a), IDX.get(t)) === 3));
if (threeT) t(`能标出 3 倍（${threeT}）`, mtBolds.includes(p.withS(threeT)) && /3×/.test(mt));
t('写出「差哪个目标」', mt.includes('差：'));
t('不再单列绝对克制那一档', !/绝对克制<\/b>/.test(mt));

// 找一组「存在一个系别全克」的目标，验证最优档位
let fullPair = null;
for (const a of T) { for (const b of T) { if (a === b) continue; const hit = T.filter(x => x !== a && x !== b && CA(x).has(a) && CA(x).has(b)); if (hit.length) { fullPair = { targets: [a, b], hit }; break; } } if (fullPair) break; }
if (fullPair) {
  p.state.multi = fullPair.targets.map(n => IDX.get(n)); p.state.dview = 'merge'; p.renderDetail();
  const h = g('detail').innerHTML;
  t(`目标 ${fullPair.targets.join('+')}：出现「★ 能一次克制全部 2 个」`, h.includes('能一次克制全部 2 个'));
  t('全克系别都被列出', fullPair.hit.every(n => boldNames(h).includes(p.withS(n))), fullPair.hit.join('、'));
}
// 找一组「只能克两个」的三目标，验证次优档位
let tri = null;
outer:
for (const a of T) for (const b of T) for (const c of T) {
  if (a === b || b === c || a === c) continue;
  const ts = [a, b, c];
  const three = T.filter(x => !ts.includes(x) && ts.every(t => CA(x).has(t)));
  const two = T.filter(x => !ts.includes(x) && ts.filter(t => CA(x).has(t)).length === 2);
  if (!three.length && two.length) { tri = { targets: ts, two }; break outer; }
}
if (tri) {
  p.state.multi = tri.targets.map(n => IDX.get(n)); p.state.dview = 'merge'; p.renderDetail();
  const h = g('detail').innerHTML;
  t(`目标 ${tri.targets.join('+')}：出现「能克制其中 2 个」`, h.includes('能克制其中 2 个'));
  t('只能克两个的系别被列出', tri.two.every(n => boldNames(h).includes(p.withS(n))), tri.two.join('、'));
}
g('dclear').handlers.click[0]();
t('清空多选生效', p.state.multi.length === 0);
p.select(A, false); p.select(A, false);
t('再点一次取消该系别', p.state.multi.length === 0);
p.select(A, true, 'set');
t('下拉/矩阵式选择是替换而非累加', p.state.multi.length === 1 && p.state.multi[0] === A);
location.search = '?dv=merge&ms=' + encodeURIComponent(pairN.join(','));
p.readURL(); p.renderDetail();
t('链接参数能恢复多选与视图', p.state.multi.length === 2 && p.state.dview === 'merge', `${p.state.multi.length} / ${p.state.dview}`);
location.search = ''; p.state.multi = []; p.state.dview = 'single'; p.renderChips(); p.renderDetail();

// ---- 面板收放 ----
t('两个方案面板是可收放的 details', [g('duoPanel'), g('teamPanel')].every(el => el && el.handlers.toggle));
t('默认折叠', g('duoPanel').open === false && g('teamPanel').open === false);
p.state.b1 = IDX.get('草'); p.state.b2 = IDX.get('电'); p.renderDuoPanels();
t('折叠时摘要显示散队最优', /最优：.+（-?\d+ 分）/.test(g('duoSum').textContent), g('duoSum').textContent);
t('折叠时摘要显示推荐体系队', /推荐 .+（-?\d+ 分）/.test(g('teamSum').textContent), g('teamSum').textContent);
const sumBefore = g('duoSum').textContent;
p.state.b2 = IDX.get('数码'); p.renderDuoPanels();
t('换 Boss 后摘要会更新', g('duoSum').textContent !== sumBefore, g('duoSum').textContent);
g('duoPanel').open = true;
g('duoPanel').handlers.toggle[0]();
let foldSaved = {};
try { foldSaved = JSON.parse(localStorage.getItem('aola.fold') || '{}'); } catch (e) { }
t('展开状态会记住', foldSaved.duo === 1, JSON.stringify(foldSaved));
g('duoPanel').open = false;
p.bindFold();
t('重进页面按记忆恢复（此时记忆为展开）', g('duoPanel').open === true);
store.set('aola.fold', JSON.stringify({ duo: 0, teams: 0 })); p.bindFold();
t('记忆为折叠时恢复折叠', g('duoPanel').open === false && g('teamPanel').open === false);
store.set('aola.fold', JSON.stringify({})); p.bindFold();
p.state.b1 = IDX.get('草'); p.state.b2 = IDX.get('电'); p.renderDuoPanels();

// ---- 说明区 ----
const n = g('notes').innerHTML;
t('说明区含规则', (src.来源.rules || []).some(r => n.includes(r.slice(0, 8))) || n.includes('倍'));
t('说明区含自检', n.includes('通过') || n.includes('一致'));
t('说明区含单侧关系说明', n.includes('单侧关系'));
t('说明区含来源', n.includes('来源'));

console.log('渲染测试通过 ' + ok.length + ' 项');
for (const o of ok) console.log('  [OK] ' + o);
if (fail.length) { console.log('失败 ' + fail.length + ' 项'); for (const f of fail) console.log('  [FAIL] ' + f); process.exitCode = 1; }
else console.log('全部通过 ✔');
