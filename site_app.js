/* ---------- 解码 ---------- */
const K = { WIN: 0, WEAK: 1, BEATEN: 2, BEATENWEAK: 3 };
const N = DATA.T.length;
const NAME = i => DATA.T[i];
const IDX = new Map(DATA.T.map((n, i) => [n, i]));
const PY = DATA.PY;
const GROUPS = DATA.GROUPS || [{ name: '系别', from: 0, to: N }];
const META = DATA.META || {};
const list = (i, k) => DATA.R[i][k].map(NAME);
const absOf = i => DATA.A[i].map(NAME);
const absBy = i => DATA.AB[i].map(NAME);
const groupIndex = i => { for (let g = 0; g < GROUPS.length; g++) if (i >= GROUPS[g].from && i < GROUPS[g].to) return g; return 0; };
const groupName = i => (GROUPS[groupIndex(i)] || { name: '系别' }).name;
/* 官网网页版系别徽章（图鉴页 attrIcon PNG） */
const ICON = DATA.ICON || {};
const ico = i => {
  const n = NAME(i), src = ICON[n];
  if (!src) return '';
  const ni = /^逆/.test(n) ? ' is-ni' : '';
  return `<span class="tico-wrap${ni}"><img class="tico" src="${esc(src)}" alt="${esc(n)}" loading="lazy"></span>`;
};

/* ---------- 亚比数据（Boss 名字搜索：名字 → 系别 + 体系）---------- */
const PETS = DATA.PETS || { n: [], t: [], t2: [] };
const PET_N = PETS.n.length;
const SYS = DATA.SYS || [];
const PET_SYS = PETS.sys || [];
/** 亚比体系标签（连击/携击/…）；没有就返回空串 */
const sysTag = p => {
  const i = PET_SYS[p] !== undefined ? PET_SYS[p] : -1;
  return (i >= 0 && SYS[i]) ? `<span class="sys">${esc(SYS[i])}</span>` : '';
};

/* ---------- Boss 名字搜索（输入亚比名 → 自动带出它的系别）---------- */
const EX_PETS = (DATA.PETS && DATA.PETS.ex) || { n: [], ty: [] };
function searchPets(q, cap = 20) {
  q = q.trim();
  const hit = [], ex = [];
  if (!q) return { hit, ex };
  for (let p = 0; p < PET_N && hit.length < cap; p++) if (PETS.n[p].includes(q)) hit.push(p);
  for (let i = 0; i < EX_PETS.n.length && ex.length < cap; i++) if (EX_PETS.n[i].includes(q)) ex.push(i);
  return { hit, ex };
}
/** 界面上显示 Boss 时优先带名字：圣天伊（龙系）＋体系标签 */
function bossLabel(slot) {
  const t = slot === 0 ? state.b1 : state.b2;
  const n = state.bname[slot];
  const pi = state.bidx[slot];
  const head = n ? `${esc(n)}（${ico(t)}${esc(withS(NAME(t)))}）` : `${ico(t)}${esc(withS(NAME(t)))}`;
  return head + (pi != null ? sysTag(pi) : '');
}
function renderBossSug(slot) {
  const box = $('bs' + (slot + 1)), input = $('bq' + (slot + 1));
  if (!box || !input) return;
  const { hit, ex } = searchPets(input.value);
  if (!input.value.trim() || (!hit.length && !ex.length)) { box.hidden = true; box.innerHTML = ''; return; }
  box.innerHTML = hit.map(p => `<button data-boss-pet="${p}" data-slot="${slot}">${esc(PETS.n[p])}${sysTag(p)}<span class="multi">${esc(withS(NAME(PETS.t[p])))}${PETS.t2[p] >= 0 ? '+' + esc(withS(NAME(PETS.t2[p]))) : ''}</span></button>`).join('')
    + ex.map(i => `<button class="no" disabled>${esc(EX_PETS.n[i])}<span class="multi">${esc(EX_PETS.ty[i])}｜原系，现有数据算不了</span></button>`).join('');
  box.hidden = false;
}
function setBossByPet(slot, petIdx) {
  const t = PETS.t[petIdx];
  if (slot === 0) state.b1 = t; else state.b2 = t;
  state.bname[slot] = PETS.n[petIdx];
  state.bidx[slot] = petIdx;
  const input = $('bq' + (slot + 1)), box = $('bs' + (slot + 1));
  if (input) input.value = '';
  if (box) { box.hidden = true; box.innerHTML = ''; }
  buildBossSelects(); renderDuoPanels(); sync();
}

/** 攻方 a 打 受方 d：3 = 绝对克制、2 = 克制、0.5 = 弱效、1 = 平系
 *  绝对克制以数据里显式列出的为准，其次才看克制/弱效。 */
function mult(a, d) {
  if (a === d) return 1;                                    // 同系按平系
  if (DATA.A[a].includes(d)) return 3;
  if (DATA.R[a][K.WIN].includes(d)) return 2;
  if (DATA.R[a][K.WEAK].includes(d)) return 0.5;
  return 1;
}
const fmt = m => m === 3 ? '3 倍 · 绝对克制' : m === 2 ? '2 倍 · 克制' : m === 0.5 ? '0.5 倍 · 弱效' : '1 倍 · 平系';
const cls = m => m === 3 ? 'm3' : m === 2 ? 'm2' : m === 0.5 ? 'm05' : 'm1';
const withS = n => /系$/.test(n) ? n : n + '系';

/* ---------- 状态 ---------- */
const state = { cur: 0, filter: 'all', q: '', atk: 0, def: 1, b1: 0, b2: 1, k: 2, bname: [null, null], bidx: [null, null], multi: [], dview: 'single' };
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const uniq = a => [...new Set(a)];

/* ---------- 渲染 ---------- */
function visible(i) {
  if (state.filter !== 'all' && groupIndex(i) !== +state.filter) return false;
  const q = state.q.trim().toLowerCase();
  if (!q) return true;
  return NAME(i).includes(q) || (PY[i] || '').includes(q);
}
const chipHTML = i => `<button class="chip${(state.multi.length ? state.multi.includes(i) : i === state.cur) ? ' on' : ''}" data-go="${i}">${ico(i)}${esc(withS(NAME(i)))}<span class="px">${esc((PY[i] || '').split(' ')[1] || '')}</span></button>`;

function renderChips() {
  let html = '', total = 0;
  for (let g = 0; g < GROUPS.length; g++) {
    const arr = [];
    for (let i = GROUPS[g].from; i < GROUPS[g].to; i++) if (visible(i)) arr.push(i);
    total += arr.length;
    if (!arr.length) continue;
    html += `<div class="chipgroup"><div class="chiplabel">${esc(GROUPS[g].name)} · ${arr.length}</div><div class="chips" style="margin:0">${arr.map(chipHTML).join('')}</div></div>`;
  }
  $('chips').innerHTML = total ? html : '<span class="empty">没有匹配的系别</span>';
}

function group(title, cls2, arr, note) {
  const body = arr.length
    ? `<div class="chips" style="margin-top:6px">${arr.map(n => `<button class="chip" data-go="${IDX.get(n)}">${ico(IDX.get(n))}${esc(withS(n))}</button>`).join('')}</div>`
    : '<div class="empty" style="margin-top:4px">—</div>';
  return `<div class="grp ${cls2}"><h3><span class="dot"></span>${title}<span class="gcnt">${arr.length}</span>${note ? ` <span class="multi">${note}</span>` : ''}</h3>${body}</div>`;
}

function renderDetail() {
  const sel = state.multi.length ? state.multi.slice().sort((a, b) => a - b) : [state.cur];
  renderDsel();
  if (state.dview === 'merge' && sel.length > 1) { $('detail').innerHTML = mergeHTML(sel); return; }
  const cards = sel.slice(0, 6).map(i => detailCard(i)).join('');
  $('detail').innerHTML = cards + (sel.length > 6 ? `<p class="multi" style="margin-top:10px">已选 ${sel.length} 个系别，这里只展开前 6 个（可切「共同克制」）。</p>` : '');
}
function detailCard(i) {
  const win = list(i, K.WIN), abs = absOf(i), weak = list(i, K.WEAK);
  const beaten = list(i, K.BEATEN), bw = list(i, K.BEATENWEAK), babs = absBy(i);
  const row = META.rowLabel ? META.rowLabel.replace('%d', DATA.F[i]) + ' · ' : '';
  return `
    <div class="dcard">
    <div class="hero">
      <div class="badge">${ico(i)}<span class="badgesub">${esc(groupName(i))}</span></div>
      <div>
        <h2>${ico(i)}${esc(withS(NAME(i)))}</h2>
        <div class="meta">${row ? `<span>${esc(row.trim())}</span>` : ''}<span>克制 ${win.length}</span><span>绝对克制 ${abs.length}</span><span>弱效 ${weak.length}</span><span>被克制 ${beaten.length}</span><span>被弱效 ${bw.length}</span></div>
      </div>
    </div>
    <div class="dgrid">
      <div class="dcol">
        <div class="dcol-title">进攻 · 我打别人</div>
        ${group('克制', 'g-win', win, '打它 2 倍')}
        ${group('绝对克制', 'g-abs', abs, '打它 3 倍，反击仅 0.5 倍')}
        ${group('弱效', 'g-weak', weak, '打它仅 0.5 倍')}
      </div>
      <div class="dcol">
        <div class="dcol-title">防守 · 别人打我</div>
        ${group('被克制', 'g-beaten', beaten, '受它 2 倍')}
        ${group('被绝对克制', 'g-beatenabs', babs, '受它 3 倍，反击仅 0.5 倍')}
        ${group('被弱效', 'g-beatenweak', bw, '受它仅 0.5 倍')}
      </div>
    </div>
    </div>
  `;
}
function renderDsel() {
  const el = $('dsel'); if (!el) return;
  el.textContent = state.multi.length
    ? `目标（受击方）${state.multi.length} 个：${state.multi.map(i => withS(NAME(i))).join('、')}`
    : `当前：${withS(NAME(state.cur))}（多选几个 = 你要打的 Boss，再切「共同克制」）`;
  const dv = $('dview');
  if (dv) dv.innerHTML = [['single', '逐个详情'], ['merge', '共同克制']].map(([k, l]) => `<button data-v="${k}" class="${state.dview === k ? 'on' : ''}">${l}</button>`).join('');
}
/** 共同克制视图：选中的系别 = 你要打的 Boss（受击方），看「哪个系别能一次克制其中几个」 */
function mergeHTML(sel) {
  const nameOf = i => `${ico(i)}${esc(withS(NAME(i)))}`;
  const N3 = sel.length;
  const rows = [];
  for (const a of DATA.T.map((_, i) => i)) {
    if (sel.includes(a)) continue;
    const hits = sel.map(t => ({ t, m: mult(a, t) }));
    const cnt = hits.filter(h => h.m >= 2).length;          // 能克制几个目标（≥2 倍）
    const cnt3 = hits.filter(h => h.m === 3).length;        // 其中几个是 3 倍
    const danger = sel.filter(t => mult(t, a) >= 2).length; // 会被几个目标反打
    if (!cnt) continue;
    rows.push({ a, hits, cnt, cnt3, danger });
  }
  rows.sort((x, y) => y.cnt - x.cnt || y.cnt3 - x.cnt3 || x.danger - y.danger);
  const line = r => `<div class="chips" style="margin:4px 0 0">${r.hits.map(h => {
    const okk = h.m >= 2;
    return `<span class="chip${okk ? '' : ' dim'}" style="cursor:default">${nameOf(h.t)}<span class="px">${okk ? h.m + '×' : '—'}</span></span>`;
  }).join('')}${r.danger ? `<span class="multi" style="align-self:center">⚠ 会被 ${r.danger} 个目标反打</span>` : ''}</div>`;
  const entry = r => `<div class="cov">
      <div><b>${nameOf(r.a)}</b> <span class="multi">克制 ${r.cnt}/${N3}${r.cnt3 ? `（其中 ${r.cnt3} 个是 3 倍）` : ''}`
      + (r.cnt < N3 ? `　差：${r.hits.filter(h => h.m < 2).map(h => nameOf(h.t)).join('、')}` : '') + `</span></div>${line(r)}</div>`;
  const levels = [];
  for (let k = N3; k >= 1; k--) {
    const arr = rows.filter(r => r.cnt === k);
    if (!arr.length) continue;
    const cap = k >= 2 ? 20 : 12;
    levels.push(`<h3 style="margin:16px 0 0;font-size:14px;color:${k === N3 ? 'var(--beatenweak)' : k >= 2 ? 'var(--accent)' : 'var(--dim)'}">`
      + (k === N3 ? `★ 能一次克制全部 ${N3} 个` : `能克制其中 ${k} 个`) + `　<span class="multi">${arr.length} 个系别</span></h3>`
      + arr.slice(0, cap).map(entry).join('')
      + (arr.length > cap ? `<p class="multi">…还有 ${arr.length - cap} 个（可以再缩小目标范围）</p>` : ''));
  }
  return `<div class="hero">
      <div class="badge">${N3}<br><span class="badgesub">目标</span></div>
      <div><h2>共同克制</h2><div class="meta">要打的目标（受击方）：${sel.map(nameOf).join(' + ')}</div></div>
    </div>
    <p class="multi">下面按「一个系别能克制其中几个」排名：<b>能一次全克的最优</b>，其次是能克 ${N3 - 1} 个、${N3 - 2} 个…；一行里的标签是打每个目标的倍率（<b>—</b> = 打不动）。倍率 <b>3×</b> 即绝对克制。</p>
    ${levels.join('') || '<p class="empty">没有任何系别能克制这些目标</p>'}`;
}

function renderPair() {
  const m = mult(state.atk, state.def), back = mult(state.def, state.atk);
  $('pair').innerHTML = `${ico(state.atk)}${esc(withS(NAME(state.atk)))} → ${ico(state.def)}${esc(withS(NAME(state.def)))}：<b class="${cls(m)}">${fmt(m)}</b>`
    + `<span class="multi"><br>反向 ${ico(state.def)}${esc(withS(NAME(state.def)))} → ${ico(state.atk)}${esc(withS(NAME(state.atk)))}：<span class="${cls(back)}">${fmt(back)}</span></span>`;
}


function renderNotes() {
  const li = (arr, empty) => (arr && arr.length) ? arr.map(x => `<li>${esc(typeof x === 'string' ? x : JSON.stringify(x))}</li>`).join('') : `<li>${empty || '—'}</li>`;
  const cap = (arr, n) => (arr && arr.length > n) ? arr.slice(0, n).concat([`…共 ${arr.length} 条，完整清单见数据校验报告`]) : (arr || []);
  const src = META.src || {};
  const srcLine = src.page
    ? `<li>来源页面：<a href="${esc(src.page)}" target="_blank" rel="noopener">${esc(src.page)}</a></li>`
    : `<li>来源：${esc(src.note || '用户提供')}</li>`;
  $('notes').innerHTML = `
    <h3>快速上手</h3>
    <ul>
      <li>Boss 可以直接<b>搜名字</b>（例如「圣天伊」），也可以从下拉里选系别 → 顶部立刻出推荐。</li>
      <li>下面的「系别详情」区可以<b>多选系别</b>：多选的这几个 = 你要打的 Boss（受击方），再切「共同克制」→ 按「一个系别能一次克制其中几个」排名。</li>
      <li>下面是「散队方案」（不限体系的最优组合）和「体系队」（固定打手 + 另一系别）；<b>灰色</b> = 你没有的系别。</li>
      <li>亚比库来自<b>游戏数据包</b>（H5 客户端，每周四晚发包更新）：名字 → 精确系别（含双系），并带<b>体系标签</b>（连击/携击/反击/蓄力/爆发/超限）；搜 Boss 时标签会一起显示，方便直接对体系队。<b>原系</b>亚比（火/水/光明/暗黑…）不在页面的超系克制口径内，搜索时会标注出来。</li>
      <li>体系标签<b>只显示游戏数据里明确标注的</b>（记录第 91 列 CM）；没标注就是空，<b>不做任何推断</b>。</li>
    </ul>
    <h3>这张表怎么读</h3>
    每个系有三档结果，攻守各一张名单：
    <table>
      <tr><th>栏位</th><th>含义</th><th>伤害</th></tr>
      <tr><td>克制</td><td>我打这些系</td><td>2 倍</td></tr>
      <tr><td>绝对克制</td><td>我打这些系（对方反击只有 0.5 倍）</td><td>3 倍</td></tr>
      <tr><td>弱效</td><td>我打这些系没伤害</td><td>0.5 倍</td></tr>
      <tr><td>被克制 / 被绝对克制 / 被弱效</td><td>这些系打我时的对应结果</td><td>2 / 3 / 0.5 倍</td></tr>
    </table>
    <h3>规则</h3>
    <ul>${li(META.rules)}</ul>
    <h3>数据自检</h3>
    <ul>${li(META.check)}</ul>
    <h3>单侧关系（只在进攻或防守一侧列出，已合并保留）</h3>
    <p>共 ${(META.singleSided || []).length} 条。合并规则：一对关系只要任一侧写了就算成立；进攻侧优先用于「攻方 → 受方」的倍率计算。</p>
    <ul>${li(cap((META.singleSided || []).map(x => `${x.关系} = ${x.倍率} 倍（只有${x.只有}那一侧写了）`), 12))}</ul>
    <h3>进攻 / 防守 不一致明细</h3>
    <ul>${li(cap(META.oneSided || [], 12))}</ul>
    <h3>版面里出现「自己」的条目（按平系处理，未计入关系）</h3>
    <ul>${li(META.selfEntries)}</ul>
    <h3>来源与说明</h3>
    <ul>
      ${srcLine}
      <li>版面：${esc(src.layout || '—')}</li>
      <li>系别数：${N}（${GROUPS.map(g => esc(g.name) + ' ' + (g.to - g.from)).join('、')}）</li>
    </ul>
  `;
}

/* ---------- 4v2 双 Boss 方案 ---------- */
// 打分：3 倍 = 3 分，2 倍 = 2 分，平系 = 0 分，弱效 = -2 分（打不动还不如换系）
const POINT = { 3: 3, 2: 2, 1: 0, 0.5: -2 };
/** 在一组候选系别里，挑出打 boss 最划算的那个 */
function bestFor(boss, set) {
  let best = null;
  for (const a of set) {
    const m = mult(a, boss);
    if (!best || POINT[m] > POINT[best.mult] || (POINT[m] === POINT[best.mult] && m > best.mult)) best = { a, mult: m };
  }
  return best;
}
function combinations(arr, k) {
  if (k <= 1) return arr.map(x => [x]);
  const out = [];
  const walk = (start, acc) => {
    if (acc.length === k) { out.push(acc.slice()); return; }
    for (let i = start; i < arr.length; i++) { acc.push(arr[i]); walk(i + 1, acc); acc.pop(); }
  };
  walk(0, []);
  return out;
}
function duoPlans(b1, b2, k, cand) {
  cand = cand || DATA.T.map((_, i) => i);
  const same = b1 === b2;
  const plans = [];
  for (const set of combinations(cand, Math.min(k, cand.length))) {
    const e1 = bestFor(b1, set), e2 = same ? e1 : bestFor(b2, set);
    plans.push({
      set, e1, e2,
      score: same ? POINT[e1.mult] : POINT[e1.mult] + POINT[e2.mult],
      danger: same ? mult(b1, e1.a) : mult(b1, e1.a) + mult(b2, e2.a)
    });
  }
  plans.sort((x, y) => y.score - x.score || x.danger - y.danger);
  return plans;
}
/** 候选系别：固定为全部系别 */
function candidateList() {
  return DATA.T.map((_, i) => i);
}
function renderDuo() {
  const B1 = state.b1, B2 = state.b2, same = B1 === B2;
  const pool = candidateList();
  const inPool = () => true;
  const k = Math.max(1, Math.min(state.k, pool.length));
  const chip = (i, tag) => `<button class="chip${inPool(i) ? '' : ' dim'}" data-go="${i}">${ico(i)}${esc(withS(NAME(i)))}<span class="px">${tag}</span></button>`;
  const all = DATA.T.map((_, i) => i);
  const poolFirst = arr => arr.slice().sort((x, y) => (inPool(y) ? 1 : 0) - (inPool(x) ? 1 : 0));
  const dual = poolFirst(all.filter(i => mult(i, B1) >= 2 && mult(i, B2) >= 2));
  /* 长清单只显示前 12 个，其余用「＋N」，避免展开后过高 */
  const row = (arr, tagOf) => arr.length
    ? arr.slice(0, 12).map(i => chip(i, tagOf(i))).join('') + (arr.length > 12 ? `<span class="multi">＋${arr.length - 12}</span>` : '')
    : '<span class="empty">（无）</span>';
  const plans = duoPlans(B1, B2, k, pool).slice(0, 3);
  const bossBlock = (b, label, slot) => {
    const w3 = poolFirst(all.filter(i => mult(i, b) === 3));
    const w2 = poolFirst(all.filter(i => mult(i, b) === 2));
    const bad = all.filter(i => mult(b, i) >= 2);
    const cold = !pool.some(i => mult(i, b) >= 2);
    return `<div class="grp g-win" style="margin-top:16px">
      <h3 style="display:flex;align-items:center;gap:4px"><span class="dot"></span>${label}：${slot === undefined ? ico(b) + esc(withS(NAME(b))) : bossLabel(slot)}</h3>
      ${cold ? `<p class="warnline">⚠️ 你的打手池里没有能克制它的系别（最高只有 1 倍），建议换个系别或补一只。</p>` : ''}
      <div class="multi">打它是 3 倍（灰色的表示你没有）：</div>
      <div class="chips" style="margin:5px 0 10px">${row(w3, () => '3×')}</div>
      <div class="multi">打它是 2 倍（灰色的表示你没有）：</div>
      <div class="chips" style="margin:5px 0 10px">${row(w2, () => '2×')}</div>
      <div class="multi">⚠️ 用这些系别打它会被反打（它打你 2~3 倍）：</div>
      <div class="chips" style="margin:5px 0 0">${row(bad, i => mult(b, i) + '×')}</div>
    </div>`;
  };
  const planLine = (b, e, label) => `${label} ${ico(b)}<b>${esc(withS(NAME(b)))}</b>：用 ${ico(e.a)}${esc(withS(NAME(e.a)))} 打 = <span class="${cls(e.mult)}">${e.mult}×</span>，它反打你 <span class="${cls(mult(b, e.a))}">${mult(b, e.a)}×</span>`;
  $('duo').innerHTML = `
    ${same ? '<p class="warnline">两个 Boss 选了同一个系别，下面按单个 Boss 计算。</p>' : ''}
    <h3 style="margin:14px 0 6px;font-size:14px;color:var(--win)">一个系通吃两个 Boss</h3>
    <div class="chips" style="margin:0">${dual.length ? row(dual, i => mult(i, B1) + '/' + mult(i, B2)) : '<span class="empty">没有能同时克制两个 Boss 的系别</span>'}</div>
    <h3 style="margin:18px 0 4px;font-size:14px;color:var(--accent)">推荐组合（带 ${k} 个系别）</h3>
    <div class="multi">打分：3 倍 3 分、2 倍 2 分、平系 0 分、弱效 -2 分；同分时优先「被 Boss 反打更少」的组合。</div>
    ${plans.length ? plans.map((p, idx) => `<div class="plan">
      <div><b>${idx + 1}. ${p.set.map(i => ico(i) + esc(withS(NAME(i)))).join(' + ')}</b> <span class="multi">— 合计 ${p.score} 分</span></div>
      <div class="multi" style="margin-top:5px">${planLine(B1, p.e1, 'Boss 1')}${same ? '' : '<br>' + planLine(B2, p.e2, 'Boss 2')}</div>
    </div>`).join('') : '<p class="warnline">池子里的系别不够，请减少「带几个系」的数量，或再多勾几个打手。</p>'}
    ${bossBlock(B1, 'Boss 1', 0)}
    ${same ? '' : bossBlock(B2, 'Boss 2', 1)}
  `;
}

/* ---------- 每周解包（周四发包对比） ---------- */
function renderWeek() {
  const panel = $('weekPanel'), box = $('week'), sum = $('weekSum');
  if (!panel || !box) return;
  const W = DATA.WEEKLY;
  if (!W) { panel.hidden = true; return; }
  panel.hidden = false;
  const fmtTs = ts => {
    if (!ts) return '';
    const s = String(ts); // 20261031022007
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)} ${s.slice(8, 10)}:${s.slice(10, 12)}`;
  };
  const st = W.统计 || {};
  const changed = ['新增亚比', '体系新增', '系别变化', '新增技能', '新增活动'].filter(k => +st[k] > 0);
  if (sum) sum.textContent = W.发包时间戳
    ? `发包 ${fmtTs(W.发包时间戳)}　·　${W.发包文件数} 个文件更新` + (changed.length ? `　·　${changed.map(k => k + ' ' + st[k]).join(' / ')}` : '')
    : '';
  const chips = arr => `<div class="chips" style="margin:6px 0 2px">${arr.map(x => `<span class="chip" style="cursor:default">${esc(x)}</span>`).join('')}</div>`;
  const sec = (title, body) => body ? `<h3 style="margin:14px 0 4px;font-size:13.5px">${title}</h3>${body}` : '';
  const list = W.新增亚比 && W.新增亚比.length
    ? `<ul style="margin:4px 0 0;padding-left:18px">${W.新增亚比.slice(0, 20).map(x => `<li>${esc(x.名字)}${x.系别 ? `　<span class="multi">${esc(x.系别)}</span>` : ''}${x.体系 ? ` <span class="sys">${esc(x.体系)}</span>` : ''}</li>`).join('')}</ul>`
    : '';
  const sysNew = W.体系新增 && W.体系新增.length
    ? `<ul style="margin:4px 0 0;padding-left:18px">${W.体系新增.slice(0, 20).map(x => `<li>${esc(x.名字)} <span class="sys">${esc(x.体系)}</span></li>`).join('')}</ul>`
    : '';
  box.innerHTML = `
    <div class="multi">数据源：游戏客户端发包清单（start.json）+ 亚比总表对比。每周四 22:00 起轮询发包到 23:30，发现新包即抓取并与上一期快照对比。</div>
    ${W.本周版本 ? `<p class="multi" style="margin:6px 0 0">数据包版本 <b>${esc(W.本周版本)}</b>${(W.上一版本 && W.上一版本 === W.本周版本) ? '　（与上一期相同，本周没有新包）' : W.上一版本 ? `　上一期 <b>${esc(W.上一版本)}</b>` : '　（第一期，已建立基线）'}</p>` : ''}
    ${sec('新增活动', W.活动资源 && W.活动资源.length ? W.活动资源.map(a => `<div class="chip" style="cursor:default">${esc(a.名称 || a.目录)}${a.目录 ? `<span class="px" style="margin-left:6px;color:var(--dimmer);font-size:11px">${esc(a.目录)}${a.子目录 ? '/' + esc(a.子目录) : ''}</span>` : ''}</div>`).join('') : '')}
    ${sec('本期新亚比', W.新增亚比资源 && W.新增亚比资源.length ? W.新增亚比资源.map(x => `<div class="chip" style="cursor:default">${esc(x.名字 || '未知亚比')}${x.系别 ? `<span class="px" style="margin-left:6px">${esc(x.系别)}</span>` : ''}${x.体系 ? `<span class="sys" style="margin-left:4px">${esc(x.体系)}</span>` : ''}${x.系统 ? `<span class="px" style="margin-left:4px;color:var(--dimmer);font-size:11px">${esc(x.系统)}</span>` : ''}<span class="px" style="margin-left:6px;color:var(--dimmer);font-size:11px">资源 ${x.id}</span></div>`).join('') : '')}
    ${sec('新增亚比', list)}
    ${sec('体系新增标注', sysNew)}
    ${sec('新增技能', W.新技能名 && W.新技能名.length ? chips(W.新技能名) : '')}
    ${sec('新增活动数据', W.新活动 && W.新活动.length ? chips(W.新活动) : '')}
    ${!list && !sysNew && !(W.新技能名 || []).length ? '<p class="multi" style="margin:8px 0 0">本期没有新增亚比/技能（或这是第一次建立基线，下周起显示与上一期的对比）。</p>' : ''}
    ${W.历史 && W.历史.length ? `<p class="multi" style="margin:10px 0 0">已保存解包历史：${W.历史.map(esc).join('　')}</p>` : ''}`;
}

/* ---------- BOSS 攻略表（scrape/BOSS攻略.csv） ---------- */
const GUIDE = (DATA.GUIDE && DATA.GUIDE.条目) || [];
const gState = { q: '', mech: 'all' };
function renderGuide() {
  const panel = $('guidePanel'), box = $('guide'), sum = $('guideSum');
  if (!panel || !box) return;
  if (!GUIDE.length) { panel.hidden = true; return; }
  panel.hidden = false;
  const mechs = [...new Set(GUIDE.map(g => g.机制).filter(Boolean))];
  const q = gState.q.trim().toLowerCase();
  const rows = GUIDE.filter(g =>
    (gState.mech === 'all' || g.机制 === gState.mech) &&
    (!q || [g.BOSS名称, g.系别组合, g.机制, g.推荐队伍, g.挑战规则, g.备注, g.时间].join(' ').toLowerCase().includes(q)));
  if (sum) sum.textContent = `　${GUIDE.length} 条` + (DATA.GUIDE.更新 ? '　· 更新于 ' + new Date(DATA.GUIDE.更新).toLocaleDateString('zh-CN') : '');
  const cell = g => `<tr>
    <td class="t" data-l="时间">${esc(g.时间 || '')}</td>
    <td class="b" data-l="BOSS">${esc(g.BOSS名称 || '')}</td>
    <td data-l="系别">${String(g.系别组合 || '').split('+').filter(Boolean).map(t => `<span class="gtag">${esc(t)}</span>`).join('')}</td>
    <td data-l="机制">${g.机制 ? `<span class="sys">${esc(g.机制)}</span>` : ''}</td>
    <td data-l="队伍">${esc(g.推荐队伍 || '')}</td>
    <td class="r" data-l="规则">${esc(g.挑战规则 || '（待补）')}</td>
    <td data-l="难度"><span class="diff-${esc(g.难度 || '普通')}">${esc(g.难度 || '普通')}</span></td>
    <td data-l="操作"><button class="gbtn" data-gcfg="${esc(String(g.系别组合 || '').split('+')[0] || '')}">查阵容</button></td>
  </tr>`;
  box.innerHTML = `
    <div class="gfilters">
      <input id="gq" placeholder="搜 BOSS / 系别 / 规则" value="${esc(gState.q)}" autocomplete="off">
      <button data-gm="all" class="${gState.mech === 'all' ? 'on' : ''}">全部 ${GUIDE.length}</button>
      ${mechs.map(m => `<button data-gm="${esc(m)}" class="${gState.mech === m ? 'on' : ''}">${esc(m)} ${GUIDE.filter(x => x.机制 === m).length}</button>`).join('')}
    </div>
    <div class="gwrap"><table class="gtab">
      <thead><tr><th>时间</th><th>BOSS</th><th>系别组合</th><th>机制</th><th>推荐队伍</th><th>挑战规则</th><th>难度</th><th></th></tr></thead>
      <tbody>${rows.map(cell).join('') || '<tr><td colspan="8" class="multi" style="padding:14px 10px">没有匹配的条目</td></tr>'}</tbody>
    </table></div>
    <p class="multi" style="margin:10px 0 0">填表：在 <b>BOSS攻略模板.xlsx</b> 里填写，交给 DSH 导入即可（不用自己跑脚本）。</p>`;
  const qIn = $('gq');
  if (qIn) qIn.addEventListener('input', e => {
    gState.q = e.target.value;
    const pos = e.target.selectionStart;
    renderGuide();
    const q2 = $('gq'); if (q2) { q2.focus(); q2.setSelectionRange(pos, pos); }
  });
  if (box.querySelectorAll) box.querySelectorAll('button[data-gm]').forEach(b => b.addEventListener('click', () => { gState.mech = b.dataset.gm; renderGuide(); }));
  /* 攻略区：图片墙 + 上传说明 */
  const GAL = DATA.GALLERY || { 图片: [], 表格: [], 说明: '' };
  if (GAL.图片 && GAL.图片.length) {
    const gal = document.createElement('div');
    gal.className = 'gal';
    gal.innerHTML = GAL.图片.map(x => `<a href="${esc(x.文件)}" target="_blank" rel="noopener"><img loading="lazy" src="${esc(x.文件)}" alt="${esc(x.标题)}"><span>${esc(x.标题)}</span></a>`).join('');
    box.appendChild(gal);
  }
  const extraTables = (GAL.表格 || []).filter(t => (t.条目 || []).length);
  for (const gt of extraTables) {
    const h = document.createElement('h3');
    h.style.cssText = 'margin:14px 0 4px;font-size:13.5px';
    h.textContent = '上传的攻略：' + (gt.名称 || '');
    box.appendChild(h);
    const wrap = document.createElement('div');
    wrap.className = 'gwrap';
    wrap.innerHTML = `<table class="gtab"><thead><tr><th>时间</th><th>BOSS</th><th>系别组合</th><th>机制</th><th>推荐队伍</th><th>挑战规则</th><th>难度</th><th>备注</th></tr></thead><tbody>${gt.条目.map(g => `<tr><td class="t">${esc(g.时间 || '')}</td><td class="b">${esc(g.BOSS名称 || '')}</td><td>${String(g.系别组合 || '').split('+').filter(Boolean).map(t => `<span class="gtag">${esc(t)}</span>`).join('')}</td><td>${esc(g.机制 || '')}</td><td>${esc(g.推荐队伍 || '')}</td><td class="r">${esc(g.挑战规则 || '')}</td><td>${esc(g.难度 || '')}</td><td>${esc(g.备注 || '')}</td></tr>`).join('')}</tbody></table>`;
    box.appendChild(wrap);
  }
  if (!(GAL.图片 || []).length && !extraTables.length) {
    const e = document.createElement('div');
    e.className = 'gempty';
    e.innerHTML = '攻略区现在是空的。上传方式：把截图 / CSV 丢进本机的 <b>攻略上传</b> 文件夹 → 双击 <b>一键发布.cmd</b> → 这里自动出现。<br>图片文件名就是标题（例：11.13-上古不朽-共血.png）。';
    box.appendChild(e);
  }
  if (box.querySelectorAll) box.querySelectorAll('button[data-gcfg]').forEach(b => b.addEventListener('click', () => {
    const t = b.dataset.gcfg; if (!t) return;
    const ti = IDX.get(t); if (ti === undefined) return;
    state.b1 = ti; state.bname[0] = null; state.bidx[0] = null;
    buildBossSelects(); renderDuoPanels(); sync();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }));
}

/* ---------- 五体系队 ---------- */
// 每队 = 固定打手 + 另一系别（从该队的选项里选一个）；要改队伍配置只改这里。
const TEAMS = [
  { name: '连击队', fixed: '水', options: ['光', '格斗'] },
  { name: '携击队', fixed: '草', options: ['草', '土', '水'] },
  { name: '反击队', fixed: '仙灵', options: ['完全', '土', '时空', '龙'] },
  { name: '蓄力队', fixed: '圣灵', options: ['暗', '仙灵', '永恒', '不朽'] },
  { name: '爆发队', fixed: '神秘', options: ['王', '圣灵', '湮灭'] },
  { name: '超限队', fixed: '电', options: ['神兵', '神秘', '王', '格斗'] },
  /* 蜜蜂队：没有固定打手，条件是「光 + 任意」或「单系通吃」 */
  { name: '蜜蜂队', special: 'bee', desc: '光 + 任意系别，或单系通吃' }
];

function teamRows(team, B1, B2) {
  const same = B1 === B2;
  const all = DATA.T.map((_, i) => i);
  let sets = [];
  if (team.special === 'bee') {
    /* ① 单系通吃：某个系别同时克制两个 Boss */
    for (const t of all) if (mult(t, B1) >= 2 && mult(t, B2) >= 2) sets.push([t]);
    /* ② 光 + 任意：光克一个，另一个交给能克它的系别 */
    const light = IDX.get('光');
    if (light !== undefined) {
      if (mult(light, B1) >= 2) for (const o of all) if (o !== light && mult(o, B2) >= 2) sets.push([light, o]);
      if (mult(light, B2) >= 2) for (const o of all) if (o !== light && mult(o, B1) >= 2) sets.push([light, o]);
    }
    /* 去重；都不满足时也保留 [光] 让它在列表里显示为「不适用」 */
    const seen = new Set();
    sets = sets.filter(s => { const k = s.join(','); if (seen.has(k)) return false; seen.add(k); return true; });
    if (!sets.length && light !== undefined) sets = [[light]];
  } else {
    const fixed = [IDX.get(team.fixed)].filter(i => i !== undefined);
    const opts = [...new Set(team.options.map(n => IDX.get(n)).filter(i => i !== undefined))];
    for (const opt of (opts.length ? opts : [null])) {
      sets.push(opt === null ? fixed.slice() : [...new Set(fixed.concat(opt))]);
    }
  }
  const rows = sets.map(set => {
    if (!set.length) return null;
    const e1 = bestFor(B1, set), e2 = same ? e1 : bestFor(B2, set);
    return {
      opt: null, set, e1, e2,
      score: same ? POINT[e1.mult] : POINT[e1.mult] + POINT[e2.mult],
      danger: same ? mult(B1, e1.a) : mult(B1, e1.a) + mult(B2, e2.a)
    };
  }).filter(Boolean);
  rows.sort((x, y) => y.score - x.score || x.danger - y.danger);
  return rows;
}

const LVL_CLASS = { '完美': 'lvl-perfect', '适用': 'lvl-ok', '勉强': 'lvl-half', '不适用': 'lvl-no' };

/** 某队在当前两个 Boss 下的表现与适用等级 */
function teamStatus(team, B1, B2) {
  const rows = teamRows(team, B1, B2);
  if (!rows.length) return null;
  const best = rows[0], same = B1 === B2;
  const m1 = best.e1.mult, m2 = same ? best.e1.mult : best.e2.mult;
  const level = (m1 >= 3 && m2 >= 3) ? '完美' : (m1 >= 2 && m2 >= 2) ? '适用' : (m1 >= 2 || m2 >= 2) ? '勉强' : '不适用';
  return { team, rows, best, m1, m2, level, score: best.score, danger: best.danger };
}
/** 顶部结论：优先体系队，其次散队 */
function recoData() {
  const B1 = state.b1, B2 = state.b2;
  const st = TEAMS.map(t => teamStatus(t, B1, B2)).filter(Boolean)
    .sort((x, y) => y.score - x.score || x.danger - y.danger);
  const pool = candidateList();
  const free = duoPlans(B1, B2, Math.max(1, Math.min(state.k, pool.length)), pool).slice(0, 3);
  return { st, free, applicable: st.filter(s => s.level === '完美' || s.level === '适用') };
}
function renderReco() {
  const B1 = state.b1, B2 = state.b2, same = B1 === B2;
  const { st, free, applicable } = recoData();
   const nm = i => `${ico(i)}${esc(withS(NAME(i)))}`;
  const ap = applicable[0], f = free[0];
  const out = [];
  out.push(`<div class="big">Boss：<b>${same ? bossLabel(0) : bossLabel(0) + ' + ' + bossLabel(1)}</b> → ` + (ap
    ? `<span class="ok">推荐体系队 <b>${esc(ap.team.name)}</b></span>：<b>${ap.best.set.map(i => nm(i)).join(' + ')}</b>`
    : '<span class="warnline">没有体系队能同时压制这两个 Boss</span>') + '</div>');
  if (ap) {
    const parts = [`Boss 1 ${bossLabel(0)}：${nm(ap.best.e1.a)} ${ap.best.e1.mult}×，反打 ${mult(B1, ap.best.e1.a)}×`];
    if (!same) parts.push(`Boss 2 ${bossLabel(1)}：${nm(ap.best.e2.a)} ${ap.best.e2.mult}×，反打 ${mult(B2, ap.best.e2.a)}×`);
    out.push(`<div class="multi">${parts.join('　｜　')}</div>`);
    const others = applicable.slice(1).map(x => `${esc(x.team.name)}（${x.best.set.map(nm).join(' + ')}）`);
    if (others.length) out.push(`<div class="multi">其它可用体系队：${others.join('、')}</div>`);
  } else {
    const half = st.find(x => x.level === '勉强');
    if (half) out.push(`<div class="multi">最接近的体系队：${esc(half.team.name)}（${half.best.set.map(nm).join(' + ')}）—— 只压得住一个 Boss</div>`);
  }
  if (f) out.push(`<div class="multi">${ap ? (f.score > ap.score ? '散队更优：' : '散队最优：') : '建议散队：'}<b>${f.set.map(i => nm(i)).join(' + ')}</b> —— ${f.score} 分`
    + (same ? '' : `（${nm(f.e1.a)} 打 Boss 1 ${f.e1.mult}×、${nm(f.e2.a)} 打 Boss 2 ${f.e2.mult}×）`) + '</div>');
     
  $('reco').innerHTML = out.join('');
}

function renderTeams() {
  const B1 = state.b1, B2 = state.b2, same = B1 === B2;
  const inPool = () => true;
  const chip = (i, tag) => `<button class="chip${inPool(i) ? '' : ' dim'}" data-go="${i}">${ico(i)}${esc(withS(NAME(i)))}<span class="px">${tag}</span></button>`;
  const mm = (a, b) => `<span class="${cls(mult(a, b))}">${mult(a, b)}×</span>`;
  const line = (b, e, label) => `${label} ${ico(b)}<b>${esc(withS(NAME(b)))}</b>：${ico(e.a)}${esc(withS(NAME(e.a)))} 打 = <span class="${cls(e.mult)}">${e.mult}×</span>，反打你 <span class="${cls(mult(b, e.a))}">${mult(b, e.a)}×</span>`;
  const ranked = TEAMS.map(t => teamStatus(t, B1, B2))
    .filter(Boolean)
    .sort((x, y) => y.score - x.score || x.danger - y.danger);
  $('teams').innerHTML = ranked.map((s, idx) => {
    const { team: t, rows, best } = s;
    const ids = [IDX.get(t.fixed)].concat((t.options || []).map(n => IDX.get(n))).filter((v, i, a) => v !== undefined && a.indexOf(v) === i);
    const table = `<table class="tt"><tr><th>${t.special ? '搭配' : '搭配（固定 + 另一系别）'}</th><th>打 Boss 1</th><th>打 Boss 2</th><th>合计</th></tr>`
      + rows.slice(0, 6).map(r => `<tr class="${r === best ? 'best' : ''}"><td>${r.set.map(i => esc(withS(NAME(i)))).join(' + ')}</td>`
        + `<td>${esc(withS(NAME(r.e1.a)))} ${mm(r.e1.a, B1)}</td>`
        + `<td>${same ? '—' : `${esc(withS(NAME(r.e2.a)))} ${mm(r.e2.a, B2)}`}</td>`
        + `<td>${r.score} 分</td></tr>`).join('') + '</table>';
    return `<div class="grp g-win" style="margin-top:16px">
      <h3><span class="teamrank">${idx + 1}.</span> ${esc(t.name)} <span class="lvl ${LVL_CLASS[s.level]}">${s.level}</span> <span class="multi">${t.special ? '特殊队' : '固定 ' + esc(withS(t.fixed))} ｜ ${best.score} 分</span></h3>
      <div class="multi" style="margin-top:5px">推荐搭配：<b>${best.set.map(i => esc(withS(NAME(i)))).join(' + ')}</b>`
      + (same ? '' : `<br>${line(B1, best.e1, 'Boss 1')}<br>${line(B2, best.e2, 'Boss 2')}`) + (t.special ? `<br><span class="multi">条件：${esc(t.desc)}</span>` : '') + '</div>'
      + `<div class="chips" style="margin:7px 0 0">${ids.map(i => chip(i, '查看')).join('')}</div>`
      + table + '</div>';
  }).join('') || '<p class="empty">没有可用的队伍配置</p>';
}

function renderDuoPanels() { renderDuo(); renderTeams(); renderReco(); setFoldSummary(); }
/** 折叠时在标题上显示关键结论 */
function setFoldSummary() {
  try {
    const pool = candidateList();
    const ph = state.b1 === state.b2 ? [state.b1] : [state.b1, state.b2];
    const k = Math.max(1, Math.min(state.k, Math.max(1, pool.length)));
    const f = duoPlans(state.b1, state.b2, k, pool)[0];
    const ds = $('duoSum');
    if (ds) ds.textContent = f ? `　最优：${f.set.map(i => withS(NAME(i))).join(' + ')}（${f.score} 分）` : '　（池子里没有可用组合）';
    const st = TEAMS.map(t => teamStatus(t, state.b1, state.b2)).filter(Boolean)
      .sort((x, y) => y.score - x.score || x.danger - y.danger)[0];
    const ts = $('teamSum');
    if (ts) ts.textContent = st ? `　推荐 ${st.team.name}（${st.score} 分）` : '';
  } catch (e) { }
}
/** 收放状态记住 */
function bindFold() {
  const KEY = 'aola.fold';
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { }
  [['duoPanel', 'duo'], ['teamPanel', 'teams']].forEach(([id, key]) => {
    const el = $(id); if (!el) return;
    el.open = saved[key] === 1;                       // 默认折叠
    el.addEventListener('toggle', () => {
      try {
        const cur = JSON.parse(localStorage.getItem(KEY) || '{}');
        cur[key] = el.open ? 1 : 0;
        localStorage.setItem(KEY, JSON.stringify(cur));
      } catch (e) { }
    });
  });
}

/* ---------- 交互 ---------- */
function select(i, push, how) {
  state.cur = i;
  if (how === 'set') state.multi = [i];
  else state.multi = state.multi.includes(i) ? state.multi.filter(x => x !== i) : state.multi.concat(i).sort((a, b) => a - b);
  renderChips(); renderDetail();
  if (push !== false) sync();
}
function sync() {
  const p = new URLSearchParams();
  p.set('t', NAME(state.cur)); p.set('a', NAME(state.atk)); p.set('b', NAME(state.def));
  p.set('b1', NAME(state.b1)); p.set('b2', NAME(state.b2)); p.set('k', String(state.k));
  if (state.multi.length) p.set('ms', state.multi.map(i => NAME(i)).join(','));
  if (state.dview !== 'single') p.set('dv', state.dview);
  history.replaceState(null, '', location.pathname + '?' + p.toString());
}
function readURL() {
  const p = new URLSearchParams(location.search);
  const g = k => (IDX.has(p.get(k)) ? IDX.get(p.get(k)) : null);
  const t = g('t'), a = g('a'), b = g('b'), o1 = g('b1'), o2 = g('b2');
  if (t != null) state.cur = t;
  if (a != null) state.atk = a;
  if (b != null) state.def = b;
  if (o1 != null) state.b1 = o1;
  if (o2 != null) state.b2 = o2;
  const kk = parseInt(p.get('k'), 10);
  if (kk >= 1 && kk <= 4) state.k = kk;
  const ms = p.get('ms');
  if (ms) state.multi = [...new Set(ms.split(',').map(x => IDX.get(x.trim())).filter(i => i !== undefined))].sort((a, b) => a - b);
  const dv = p.get('dv');
  if (dv === 'single' || dv === 'merge') state.dview = dv;
}
function buildSelects() {
  const opts = DATA.T.map((t, i) => `<option value="${i}">${esc(withS(t))}</option>`).join('');
  $('atk').innerHTML = opts; $('def').innerHTML = opts;
  $('atk').value = state.atk; $('def').value = state.def;
}
function buildBossSelects() {
  const opts = DATA.T.map((t, i) => `<option value="${i}">${esc(withS(t))}</option>`).join('');
  $('b1').innerHTML = opts; $('b2').innerHTML = opts;
  $('b1').value = state.b1; $('b2').value = state.b2; $('k').value = state.k;
}
function buildFilters() {
  const defs = [{ k: 'all', label: `全部 ${N}` }].concat(GROUPS.map((g, gi) => ({ k: String(gi), label: `${g.name} ${g.to - g.from}` })));
  $('filters').innerHTML = defs.map(d => `<button data-f="${d.k}" class="${state.filter === d.k ? 'on' : ''}">${esc(d.label)}</button>`).join('');
}

function boot() {
  const st = META.built ? new Date(META.built).toLocaleString('zh-CN') : '';
  $('tagline').textContent = META.tagline || '';
  const dc = META.dataCrawled ? new Date(META.dataCrawled).toLocaleString('zh-CN') : '';
  const gc = META.gameCrawled ? new Date(META.gameCrawled).toLocaleString('zh-CN') : '';
  const lib = META.petsCount ? `亚比库 ${META.petsCount} 只${META.sysCount ? '（体系标注 ' + META.sysCount + ' 只）' : ''}` : '';
  $('stamp').textContent = (st ? '页面数据生成于 ' + st : '')
    + (dc ? '　·　亚比数据更新于 ' + dc : '')
    + (lib ? '　·　' + lib : '')
    + (gc ? '　·　游戏数据包 ' + gc : '');
  $('footerNote').textContent = META.footer || '';

  readURL();
  buildSelects(); buildFilters(); buildBossSelects();
  renderChips(); renderDetail(); renderPair(); renderNotes(); renderDuoPanels(); renderWeek(); bindFold();

  $('q').addEventListener('input', e => { state.q = e.target.value; renderChips(); });
  $('q').addEventListener('keydown', e => {
    if (e.key === 'Enter') { for (let i = 0; i < N; i++) if (visible(i)) { select(i); break; } }
    if (e.key === 'Escape') { state.q = ''; e.target.value = ''; renderChips(); }
  });
  $('filters').addEventListener('click', e => {
    const b = e.target.closest('button[data-f]'); if (!b) return;
    state.filter = b.dataset.f; buildFilters(); renderChips();
  });
  $('chips').addEventListener('click', e => { const b = e.target.closest('button[data-go]'); if (b) select(+b.dataset.go); });
  $('dview').addEventListener('click', e => {
    const b = e.target.closest('button[data-v]'); if (!b) return;
    state.dview = b.dataset.v; renderDetail(); sync();
  });
  $('dclear').addEventListener('click', () => { state.multi = []; renderChips(); renderDetail(); sync(); });
  $('detail').addEventListener('click', e => { const b = e.target.closest('button[data-go]'); if (b) select(+b.dataset.go); });
  $('atk').addEventListener('change', e => { state.atk = +e.target.value; renderPair(); sync(); });
  $('def').addEventListener('change', e => { state.def = +e.target.value; renderPair(); sync(); });
  $('b1').addEventListener('change', e => { state.b1 = +e.target.value; state.bname[0] = null; state.bidx[0] = null; renderDuoPanels(); sync(); });
  $('b2').addEventListener('change', e => { state.b2 = +e.target.value; state.bname[1] = null; state.bidx[1] = null; renderDuoPanels(); sync(); });

  /* Boss 名字搜索 */
  [[0, 'bq1', 'bs1'], [1, 'bq2', 'bs2']].forEach(([slot, iid, bid]) => {
    $(iid).addEventListener('input', () => renderBossSug(slot));
    $(iid).addEventListener('focus', () => renderBossSug(slot));
    $(iid).addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        const m = $(bid).innerHTML.match(/data-boss-pet="(\d+)"/);
        if (m) setBossByPet(slot, +m[1]);
      }
      if (e.key === 'Escape') { $(bid).hidden = true; }
    });
    $(bid).addEventListener('click', e => {
      const b = e.target.closest('button[data-boss-pet]'); if (!b) return;
      setBossByPet(+b.dataset.slot, +b.dataset.bossPet);
    });
  });
  $('k').addEventListener('change', e => { state.k = +e.target.value; renderDuoPanels(); sync(); });
  $('duo').addEventListener('click', e => { const b = e.target.closest('button[data-go]'); if (b) select(+b.dataset.go); });
  $('teams').addEventListener('click', e => { const b = e.target.closest('button[data-go]'); if (b) select(+b.dataset.go); });
}

if (typeof document !== 'undefined') boot();