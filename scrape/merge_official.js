/* 合并：官网系别分类（官网亚比-系别.json）+ 详情页数据（官网亚比-详情.jsonl）
const ROOT = process.env.AOLA_WEB || 'C:/DSH/01_奥拉星页游资料站/站点/web';
   产出：官网亚比.json（最终交付）、官网亚比报告.txt
   附带：用「唯一技能属性码 + 官方系别」的亚比反推 属性码→系别 对照，给没打系别标签的亚比补系别。 */
const fs = require('fs');
const DIR = ROOT + '/scrape';

const cat = JSON.parse(fs.readFileSync(DIR + '/官网亚比-系别.json', 'utf8'));
const details = new Map();
if (fs.existsSync(DIR + '/官网亚比-详情.jsonl')) {
  for (const line of fs.readFileSync(DIR + '/官网亚比-详情.jsonl', 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { const o = JSON.parse(line); if (o && o.id) details.set(o.id, o); } catch (e) { }
  }
}

/* 官方系别 → 用户（页面）系别口径：超系 27 系 + 逆系 3；原系没有对应 */
const toUser = (t) => {
  const map = {
    超火: '火', 超水: '水', 超木: '草', 超电: '电', 超土: '土', 超光: '光', 超暗: '暗', 超龙: '龙',
    超上古: '上古', 超圣灵: '圣灵', 超王: '王', 超神系: '神', 超时空系: '时空', 超神秘系: '神秘', 超神兵系: '神兵',
    超飞行系: '飞行', 超格斗系: '格斗', 超数码: '数码', 超乾坤系: '乾坤',
    完全系: '完全', 湮灭系: '湮灭', 仙灵系: '仙灵', 黯星系: '暗星', 虚境系: '虚境', 永恒系: '永恒', 生命系: '生命', 不朽系: '不朽'
  };
  return map[t] || null;
};

/* ---- 1) 属性码 → 系别（23~47 共 25 个，正好对应 25 个超系；用「唯一码」干净样本校验）---- */
const CODE_TYPE = {
  23: '超数码', 24: '超木', 25: '超水', 26: '超火', 27: '超土', 28: '超电', 29: '超光', 30: '超暗', 31: '超龙',
  32: '超上古', 33: '超圣灵', 34: '超王', 35: '完全系', 36: '超乾坤系', 37: '超神系', 38: '超时空系', 39: '超神秘系',
  40: '湮灭系', 41: '仙灵系', 42: '黯星系', 43: '虚境系', 44: '永恒系', 45: '超神兵系', 46: '超格斗系', 47: '超飞行系'
};
/* 校验：只用「一只亚比只有唯一属性码」的干净样本，统计每个码对应的官方系别 */
const codeVotes = new Map();
for (const p of cat.亚比) {
  const d = details.get(p.tujianId || p.articleId);
  if (!d || !d.有结构化数据 || !d.技能) continue;
  const codes = [...new Set(d.技能.map(s => s.属性码).filter(x => x != null && x > 0))];
  if (codes.length !== 1 || p.系别.length !== 1) continue;
  const code = codes[0];
  if (!codeVotes.has(code)) codeVotes.set(code, new Map());
  const m = codeVotes.get(code);
  m.set(p.系别[0], (m.get(p.系别[0]) || 0) + 1);
}
const codeMap = new Map();
for (const [code, name] of Object.entries(CODE_TYPE)) {
  const votes = codeVotes.get(+code) || new Map();
  const total = [...votes.values()].reduce((a, b) => a + b, 0);
  const agree = votes.get(name) || 0;
  codeMap.set(+code, { 系别: name, 票数: agree, 总票: total, 一致: total === 0 || agree === total });
}

/* ---- 1b) 同技能码组推断：技能属性码集合完全相同的「兄弟亚比」互相印证 ---- */
const setVotes = new Map();   // codeSet -> { types: Map(系别->n), fams: Set(族名) }
const famOf = n => { const a = String(n || '').split(/[-·．·]/); return a[a.length - 1].trim(); };
const codeSetOf = (d) => {
  if (!d || !d.有结构化数据 || !d.技能) return null;
  const codes = [...new Set(d.技能.map(s => s.属性码).filter(x => x >= 23 && x <= 47))].sort((a, b) => a - b);
  return codes.length ? codes.join(',') : null;
};
for (const p of cat.亚比) {
  if (p.系别.length !== 1) continue;
  const key = codeSetOf(details.get(p.tujianId || p.articleId));
  if (!key) continue;
  if (!setVotes.has(key)) setVotes.set(key, { types: new Map(), fams: new Set() });
  const info = setVotes.get(key);
  info.types.set(p.系别[0], (info.types.get(p.系别[0]) || 0) + 1);
  info.fams.add(famOf(p.名字));
}

/* ---- 2) 合并每只亚比 ---- */
const out = cat.亚比.map(p => {
  const d = details.get(p.tujianId || p.articleId) || {};
  let 系别 = [...p.系别];
  let 系别来源 = 系别.length ? '官网系别分类' : '';
  if (!系别.length && d.有结构化数据 && d.技能 && d.技能.length) {
    const codes = [...new Set(d.技能.map(s => s.属性码).filter(x => x >= 23 && x <= 47))];
    if (codes.length === 1 && codeMap.has(codes[0])) { 系别 = [codeMap.get(codes[0]).系别]; 系别来源 = '由技能属性码推断'; }
    if (!系别.length) {
      const key = codeSetOf(d);
      const info = key && setVotes.get(key);
      if (info) {
        const tot = [...info.types.values()].reduce((a, b) => a + b, 0);
        const top = [...info.types.entries()].sort((a, b) => b[1] - a[1])[0];
        const sameFam = info.fams.has(famOf(p.名字));
        if (tot >= 2 ? top[1] / tot >= 0.75 : (tot === 1 && sameFam)) { 系别 = [top[0]]; 系别来源 = '由同技能码族推断'; }
      }
    }
  }
  return {
    名字: p.名字, tujianId: p.tujianId, articleId: p.articleId,
    系别, 系别来源: 系别来源 || '无',
    用户系别: [...new Set(系别.map(toUser).filter(Boolean))],
    原系: 系别.filter(t => !toUser(t)),
    分类: p.分类, 上传时间: p.上传时间, 图片: p.图片,
    种族值: d.种族值 || null, 巅峰战斗力: d.巅峰战斗力 ?? null,
    简介: d.简介 || '', 获取方式: d.获取方式 || '',
    jinglingId: d.jinglingId ?? null, 属性图标数: d.属性图标数 ?? null,
    技能数: d.技能数 ?? 0, 技能: d.技能 || [],
    有结构化数据: !!d.有结构化数据
  };
});

const stat = (arr, f) => { const m = new Map(); for (const x of arr) m.set(f(x), (m.get(f(x)) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
const withType = out.filter(p => p.系别.length);
const withUser = out.filter(p => p.用户系别.length);
const struct = out.filter(p => p.有结构化数据);
const invoked = out.filter(p => p.系别来源 === '由技能属性码推断');

const final = {
  说明: '官网（aola.100bt.com）亚比信息：名单 + 官方系别 + 种族值 + 技能 + 简介/获取方式/战力。',
  来源: {
    名单与系别: 'http://service.100bt.com/article/queryListByCids.jsonp?cids=<系别码>（官网 亚比大全 的系别筛选接口）',
    详情页: 'http://aola.100bt.com/tujian/<id>.html',
    抓取时间: new Date().toISOString()
  },
  口径提醒: '「系别」是官网口径（超系带“超”字，如 超火；原系不带，如 火）。「用户系别」是把超系折算成页面用的 27 系命名（超木→草 等）；原系亚比在现有克制表里没有对应，单列在「原系」。',
  规模: {
    亚比总数: out.length,
    有官网系别: withType.length,
    能对上页面系别: withUser.length,
    多系别: out.filter(p => p.系别.length > 1).length,
    有结构化数据: struct.length,
    由技能属性码推断系别: invoked.length
  },
  属性码对照: Object.fromEntries([...codeMap.entries()].map(([c, v]) => [c, v.系别])),
  亚比: out
};
fs.writeFileSync(DIR + '/官网亚比.json', JSON.stringify(final, null, 1), 'utf8');

const L = [];
L.push(`官网亚比总数：${out.length}`);
L.push(`有官网系别：${withType.length}（其中多系别 ${out.filter(p => p.系别.length > 1).length}）；能对上页面 27 系：${withUser.length}；无系别：${out.length - withType.length}`);
L.push(`有结构化数据（种族值+技能）：${struct.length}；由技能属性码推断出系别：${invoked.length}`);
L.push('');
L.push('--- 官网系别分布 ---');
for (const [k, v] of stat(withType.flatMap(p => p.系别), t => t)) L.push(`  ${k}: ${v}`);
L.push('');
L.push('--- 页面系别（27 系）分布 ---');
for (const [k, v] of stat(withUser.flatMap(p => p.用户系别), t => t)) L.push(`  ${k}: ${v}`);
L.push('');
L.push('--- 属性码 → 系别（由干净样本反推）---');
for (const [c, v] of codeMap) L.push(`  ${String(c).padStart(3)} → ${v.系别}（${v.票数}/${v.总票}）`);
L.push('');
L.push('--- 样本（有结构化数据的 5 只）---');
for (const p of struct.slice(0, 5)) {
  L.push(`  ${p.名字}｜${p.系别.join('+') || '无'}｜战力 ${p.巅峰战斗力}｜种族值 ${p.种族值 ? Object.entries(p.种族值).map(([k, v]) => k + ':' + v).join(' ') : '-'}｜技能 ${p.技能数}`);
}
fs.writeFileSync(DIR + '/官网亚比报告.txt', L.join('\n'), 'utf8');

/* ---- CSV（Excel 直接打开；BOM 保证中文不乱码）---- */
const esc = s => '"' + String(s == null ? '' : s).replace(/"/g, '""').replace(/[\r\n]+/g, ' ') + '"';
const head = ['名字', '官网系别', '页面系别', '原系', '系别来源', '巅峰战斗力', 'hp', 'attack', 'defence', 'sAttack', 'sDefence', 'speed', '技能数', '分类', '上传时间', 'tujianId', '简介', '获取方式', '链接'];
const csv = [head.map(esc).join(',')];
for (const p of out) {
  const z = p.种族值 || {};
  csv.push([
    p.名字, p.系别.join('+'), p.用户系别.join('+'), p.原系.join('+'), p.系别来源, p.巅峰战斗力 ?? '',
    z.hp ?? '', z.attack ?? '', z.defence ?? '', z.sAttack ?? '', z.sDefence ?? '', z.speed ?? '',
    p.技能数, p.分类.join('/'), p.上传时间, p.tujianId ?? '',
    p.简介, p.获取方式, p.tujianId ? `http://aola.100bt.com/tujian/${p.tujianId}.html` : ''
  ].map(esc).join(','));
}
fs.writeFileSync(DIR + '/官网亚比.csv', '\uFEFF' + csv.join('\r\n'), 'utf8');

/* ---- 皮肤类条目统计（页面接入时可能要过滤）---- */
const skins = out.filter(p => /皮肤|璀璨版|至臻/.test(p.名字));
console.log(`\nCSV 已生成：${out.length} 行；疑似皮肤/至臻条目 ${skins.length} 条`);
console.log(L.slice(0, 8).join('\n'));
