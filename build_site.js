const ROOT = process.env.AOLA_WEB || 'C:/DSH/01_奥拉星页游资料站/站点/web';
// 读取标准数据 → 生成网页数据 → 注入模板 → 写出 index.html，并做往返校验。
const fs = require('fs');
const DIR = ROOT + '';
const src = JSON.parse(fs.readFileSync(DIR + '/系别克制表.json', 'utf8'));
const tmpl = fs.readFileSync(DIR + '/site_template.html', 'utf8');

/* 1) 系别顺序：按数据里的分组顺序（未分组的接在最后） */
const all = Object.keys(src.系别);
const groupsIn = Array.isArray(src.分组) && src.分组.length ? src.分组.map(g => ({ name: g.名称, names: g.系别.filter(n => all.includes(n)) })) : [{ name: '系别', names: all }];
const grouped = new Set(groupsIn.flatMap(g => g.names));
const rest = all.filter(n => !grouped.has(n));
if (rest.length) groupsIn.push({ name: '其他', names: rest });
const T = groupsIn.flatMap(g => g.names);
const IDX = new Map(T.map((n, i) => [n, i]));
if (T.length !== all.length) throw new Error(`分组覆盖不全：分组里 ${T.length} 个，数据里 ${all.length} 个`);
let from = 0;
const GROUPS = groupsIn.map(g => { const o = { name: g.name, from, to: from + g.names.length }; from = o.to; return o; });

/* 2) 拼音（全拼 + 首字母），供搜索 */
const PY_BASE = {
  数码: ['shuma', 'sm'], 草: ['cao', 'c'], 水: ['shui', 's'], 火: ['huo', 'h'], 土: ['tu', 't'],
  电: ['dian', 'd'], 光: ['guang', 'g'], 暗: ['an', 'a'], 龙: ['long', 'l'], 上古: ['shanggu', 'sg'],
  圣灵: ['shengling', 'sl'], 王: ['wang', 'w'], 完全: ['wanquan', 'wq'], 乾坤: ['qiankun', 'qk'],
  神: ['shen', 's'], 时空: ['shikong', 'sk'], 神秘: ['shenmi', 'sm'], 湮灭: ['yanmie', 'ym'],
  仙灵: ['xianling', 'xl'], 暗星: ['anxing', 'ax'], 虚境: ['xujing', 'xj'], 永恒: ['yongheng', 'yh'],
  神兵: ['shenbing', 'sb'], 格斗: ['gedou', 'gd'], 飞行: ['feixing', 'fx'], 生命: ['shengming', 'sm'],
  不朽: ['buxiu', 'bx'], 逆上古: ['nishanggu', 'nsg'], 逆光: ['niguang', 'ng'], 逆王: ['niwang', 'nw'],
  // 旧的页游系别名（保留，便于以后重建旧数据）
  木: ['mu', 'm'], 冰: ['bing', 'b'], 暗黑: ['anhei', 'ah'], 光明: ['guangming', 'gm'],
  机械: ['jixie', 'jx'], 爬行: ['paxing', 'px']
};
const PY = T.map(n => {
  if (PY_BASE[n]) return PY_BASE[n][0] + ' ' + PY_BASE[n][1];
  if (/^超/.test(n) && PY_BASE[n.slice(1)]) return 'chao' + PY_BASE[n.slice(1)][0] + ' c' + PY_BASE[n.slice(1)][1];
  return n + ' ' + n;
});

/* 3) 关系（索引形式） */
const K = ['克制', '弱效', '被克制', '被弱效'];
const R = [], A = [], AB = [], F = [];
for (const n of T) {
  const r = src.系别[n];
  R.push(K.map(k => r[k].map(x => {
    if (!IDX.has(x)) throw new Error(`${n} 的 ${k} 里有未知系别：${x}`);
    return IDX.get(x);
  })));
  A.push(r.绝对克制.map(x => IDX.get(x)));
  AB.push(r.绝对被克制.map(x => IDX.get(x)));
  F.push(r.frame);
  // 自检：清单里不该出现自己
  for (let k = 0; k < 4; k++) if (R[R.length - 1][k].includes(IDX.get(n))) throw new Error(`${n} 的 ${K[k]} 里出现了自己`);
  if (A[A.length - 1].includes(IDX.get(n))) throw new Error(`${n} 的绝对克制里出现了自己`);
}

/* 4) 往返校验：解码回来必须与源数据逐条一致 */
let checked = 0;
for (let i = 0; i < T.length; i++) {
  for (let k = 0; k < 4; k++) {
    const back = R[i][k].map(j => T[j]).slice().sort().join(',');
    const want = src.系别[T[i]][K[k]].slice().sort().join(',');
    if (back !== want) throw new Error(`往返不一致 ${T[i]}.${K[k]}\n back=${back}\n want=${want}`);
    checked += R[i][k].length;
  }
  for (const [arr, key] of [[A[i], '绝对克制'], [AB[i], '绝对被克制']]) {
    if (arr.map(j => T[j]).sort().join(',') !== src.系别[T[i]][key].slice().sort().join(',')) throw new Error(`往返不一致 ${T[i]}.${key}`);
    checked += arr.length;
  }
}

/* 5) 网页元信息 */
const S = src.来源 || {};const selfCheck = Object.entries(src.自检 || {}).map(([k, v]) => `${k}：${v}`);
const tagline = [S.game || '系别克制', `${T.length} 个系别`, `${src.关系.length} 条关系`, '官网网页版图标', S.page ? '官网克制矩阵' : (S.note || '')].filter(Boolean).join(' · ');
const ICON = JSON.parse(fs.readFileSync(DIR + '/icons_web/map.json', 'utf8'));
const ICON_DIR = 'icons_web/';
for (const n of T) if (!ICON[n] || !fs.existsSync(DIR + '/' + ICON_DIR + n + '.png')) throw new Error('缺少官网网页版图标：' + n);
const DATA = {
  T, PY, R, A, AB, F, GROUPS,
  ICON: Object.fromEntries(T.map(n => [n, ICON_DIR + n + '.png'])),
  ICON_SRC: { page: 'http://aola.100bt.com/tujian/<id>.html', note: '官网网页版图鉴系别徽章（51×52 PNG），逆系沿用对应原系徽章并加「逆」标记', matrix: S.panel || '' },
  META: {
    tagline,
    rowLabel: S.panel ? '官网表第 %d 帧' : '',
    footer: '克制关系取自官网 H5 最新倍率表 pmAttDefTableMap（2026-12-24 版）；图标取自官网网页版图鉴系别徽章。若与游戏内不一致请以游戏为准',
    rules: S.rules || [],
    check: selfCheck,
    oneSided: src.单侧条目 || [],
    singleSided: src.单侧关系 || [],
    selfEntries: src.同系条目 || [],
    src: { page: S.page || '', layout: S.layout || '', note: S.note || '' },
    built: new Date().toISOString()
  }
};

/* 6) 亚比数据（游戏数据口径：超系 + 光启，带体系；缺失时回退官网数据） */
const SYS_LIST = ['连击', '携击', '反击', '蓄力', '爆发', '超限'];
const TO_PAGE = {
  超火: '火', 超水: '水', 超木: '草', 超电: '电', 超土: '土', 超光: '光', 超暗: '暗', 超龙: '龙',
  超上古: '上古', 超圣灵: '圣灵', 超王: '王', 超神系: '神', 超时空系: '时空', 超神秘系: '神秘',
  超神兵系: '神兵', 超飞行系: '飞行', 超格斗系: '格斗', 超数码: '数码', 超乾坤系: '乾坤',
  完全系: '完全', 湮灭系: '湮灭', 仙灵系: '仙灵', 黯星系: '暗星', 虚境系: '虚境', 永恒系: '永恒',
  生命系: '生命', 不朽系: '不朽'
};
const yd = JSON.parse(fs.readFileSync(DIR + '/scrape/官网亚比.json', 'utf8'));
const petAll = yd.亚比 || [];
let gameDoc = null;
try { gameDoc = JSON.parse(fs.readFileSync(DIR + '/scrape/游戏亚比-最终.json', 'utf8')); } catch (e) { gameDoc = null; }

const pid = n => { if (!IDX.has(n)) throw new Error('亚比数据里有未知系别：' + n); return IDX.get(n); };
const pets = [];
if (gameDoc && gameDoc.亚比 && gameDoc.亚比.length) {
  for (const r of gameDoc.亚比) {
    const types = (r.系别 || []).map(t => TO_PAGE[t]).filter(t => t && IDX.has(t));
    if (!types.length) continue;
    const si = SYS_LIST.indexOf(r.体系);
    pets.push({ n: r.名字, t: pid(types[0]), t2: types[1] !== undefined ? pid(types[1]) : -1, sys: si >= 0 ? si : -1 });
  }
}
const useGame = pets.length > 0;
if (!useGame) {
  const petList = petAll.filter(x => x.用户系别 && x.用户系别.length);
  for (const x of petList) pets.push({ n: x.名字, t: pid(x.用户系别[0]), t2: x.用户系别[1] !== undefined ? pid(x.用户系别[1]) : -1, sys: -1 });
}
DATA.SYS = SYS_LIST;
DATA.PETS = {
  n: pets.map(p => p.n),
  t: pets.map(p => p.t),
  t2: pets.map(p => p.t2),
  sys: pets.map(p => p.sys)
};
if (DATA.PETS.t2.some(i => i >= T.length)) throw new Error('副系索引越界');
if (DATA.PETS.sys.some(i => i >= SYS_LIST.length)) throw new Error('体系索引越界');
const exList = petAll.filter(x => !(x.用户系别 && x.用户系别.length));
DATA.PETS.ex = { n: exList.map(x => x.名字), ty: exList.map(x => (x.系别.length ? x.系别.join('+') : '系别未标注')) };
/* 数据时间（页面上展示） */
if (DATA.META) {
  DATA.META.dataCrawled = (yd.来源 && yd.来源.抓取时间) || '';
  DATA.META.gameCrawled = (gameDoc && gameDoc.来源 && gameDoc.来源.抓取时间) || '';
  DATA.META.petsSource = useGame ? 'game' : 'web';
  DATA.META.petsCount = pets.length;
  DATA.META.sysCount = pets.filter(p => p.sys >= 0).length;
}

/* 7) 每周解包（发包对比：本周改了什么 / 新增亚比 / 体系新增） */
let weekly = null;
try { weekly = JSON.parse(fs.readFileSync(DIR + '/scrape/每周解包.json', 'utf8')); } catch (e) { weekly = null; }
if (weekly) {
  const nameOfId = new Map();
  for (const r of (gameDoc && gameDoc.亚比) || []) nameOfId.set(r.id, r.名字);
  /* 发包资源里的编号是 jinglingId，用官网图鉴数据补名字 */
  const jlName = new Map();
  for (const p of petAll) if (p.jinglingId) jlName.set(+p.jinglingId, p.名字);
  const wk = weekly.本周发包 || {};
  DATA.WEEKLY = {
    生成时间: weekly.生成时间 || '',
    本周版本: weekly.本周版本 || '',
    上一版本: weekly.上一版本 || '',
    统计: weekly.统计 || {},
    发包时间戳: wk.时间戳 || 0,
    发包文件数: wk.文件数 || 0,
    活动资源: (wk.活动资源 || []).slice(0, 12).map(a => (typeof a === 'string' ? { 名称: a, 目录: a, 子目录: '' } : { 名称: a.名称 || '', 目录: a.目录 || '', 子目录: a.子目录 || '' })),
    新增亚比资源: (wk.新增亚比资源 || []).slice(0, 12).map(x => (typeof x === 'string' || typeof x === 'number'
      ? { id: +x, 名字: nameOfId.get(+x) || jlName.get(+x) || '', 系别: '', 体系: '', 系统: '' }
      : { id: x.id, 名字: x.名字 || nameOfId.get(x.id) || jlName.get(x.id) || '', 系别: x.系别 || '', 体系: x.体系 || '', 系统: x.系统 || '' })),
    新增亚比: (weekly.新增亚比 || []).slice(0, 20).map(x => ({ 名字: x.名字, 系别: x.系别 || x.系别码 || '', 体系: x.体系 || '', 系统: x.系统 || '' })),
    体系新增: (weekly.体系新增 || []).slice(0, 20),
    新技能名: (weekly.新技能名 || []).slice(0, 10).map(x => x.名字).filter(Boolean),
    新活动: (weekly.新活动 || []).slice(0, 12),
    历史: weekly.历史 || []
  };
}

/* 8) BOSS 攻略表（scrape/BOSS攻略.csv → 原样上报，渲染在前端） */
const GUIDE_HEAD = ['时间', 'BOSS名称', '系别组合', '机制', '推荐队伍', '挑战规则', '难度', '备注'];
function parseCsv(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some(x => x !== '')) rows.push(row);
      row = [];
    } else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); if (row.some(x => x !== '')) rows.push(row); }
  return rows;
}
let guide = { 列: GUIDE_HEAD, 条目: [], 更新: '' };
try {
  const raw = fs.readFileSync(DIR + '/scrape/BOSS攻略.csv', 'utf8').replace(/^\uFEFF/, '');
  const rows = parseCsv(raw);
  const head = rows.shift() || [];
  const 条目 = rows.map(r => {
    const o = {};
    GUIDE_HEAD.forEach((k, i) => { o[k] = (r[i] || '').trim(); });
    return o;
  }).filter(o => o['BOSS名称']);
  guide = { 列: GUIDE_HEAD, 条目, 更新: new Date().toISOString() };
} catch (e) {
  guide = { 列: GUIDE_HEAD, 条目: [], 更新: '' };
}
DATA.GUIDE = guide;

/* 9) 攻略区：扫描「攻略上传」文件夹里的图片/CSV，复制图片到 publish/攻略/ */
const UP = DIR + '/攻略上传';
const IMG_EXT = /\.(png|jpe?g|webp|gif)$/i;
const GAL = { 图片: [], 表格: [], 说明: '' };
function titleOf(name) {
  return name.replace(/\.[^.]+$/, '').replace(/^\d+[.\-_、\s]*/, '').replace(/[._]/g, ' ').trim();
}
try {
  if (fs.existsSync(UP)) {
    const files = fs.readdirSync(UP).filter(f => !f.startsWith('.') && f !== '说明.txt');
    const outDir = DIR + '/publish/攻略';
    fs.mkdirSync(outDir, { recursive: true });
    for (const f of files.sort()) {
      const src = UP + '/' + f;
      if (IMG_EXT.test(f)) {
        fs.copyFileSync(src, outDir + '/' + f);
        GAL.图片.push({ 文件: '攻略/' + f, 标题: titleOf(f) });
      } else if (/\.csv$/i.test(f)) {
        try {
          const rows = parseCsv(fs.readFileSync(src, 'utf8').replace(/^\uFEFF/, ''));
          const head = rows.shift() || [];
          if (head.some(h => h.includes('BOSS'))) {
            const list = rows.map(r => { const o = {}; GUIDE_HEAD.forEach((k, i) => { o[k] = (r[i] || '').trim(); }); return o; }).filter(o => o['BOSS名称'] || o['系别组合']);
            if (list.length) { GAL.表格.push({ 名称: titleOf(f), 条目: list }); }
          }
        } catch (e) { }
      }
    }
    if (fs.existsSync(UP + '/说明.txt')) GAL.说明 = fs.readFileSync(UP + '/说明.txt', 'utf8').slice(0, 800);
  }
} catch (e) { }
DATA.GALLERY = GAL;

const app = fs.readFileSync(DIR + '/site_app.js', 'utf8') + String.fromCharCode(10) + fs.readFileSync(DIR + '/guide_area.js', 'utf8');
let html = tmpl.replace('/*__DATA__*/', 'const DATA = ' + JSON.stringify(DATA) + ';');
if (html === tmpl) throw new Error('模板数据占位符未替换');
html = html.replace('/*__APP__*/', () => app);            // 用函数替换，避免 $& 等被转义
if (!/function boot\s*\(/.test(html)) throw new Error('应用逻辑注入失败（site_app.js 里没有 boot）');
if (html.includes('/*__APP__*/') || html.includes('/*__DATA__*/')) throw new Error('模板占位符残留');
fs.writeFileSync(DIR + '/index.html', html, 'utf8');
fs.writeFileSync(DIR + '/site_data.json', JSON.stringify(DATA), 'utf8');
console.log(`index.html 已生成：${html.length} 字符 / ${Buffer.byteLength(html)} 字节（数据 ${Buffer.byteLength(JSON.stringify(DATA))} 字节）`);
console.log(`系别 ${T.length}（${GROUPS.map(g => g.name + ' ' + (g.to - g.from)).join('，')}），往返校验 ${checked} 条通过`);
console.log(`亚比库 ${DATA.PETS.n.length} 只 + 原系提示 ${DATA.PETS.ex.n.length} 只（仅用于 Boss 名字搜索）`);
