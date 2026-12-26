/* 同步奥拉星 H5 客户端的亚比数据（每周四晚发包更新）
   来源：http://aola.100bt.com/h5/version.json（清单）+ data/pmdatalist.json（亚比总表，约 26MB）
   产出：scrape/游戏亚比-最终.json / .csv / 报告.txt / 游戏数据版本.json
   用法：node fetch_h5.js [--no-csv] */
const fs = require('fs');
const path = require('path');

const DIR = path.resolve(__dirname);
const CACHE = DIR + '/缓存';
const H5 = 'http://aola.100bt.com/h5/';
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120 Safari/537.36', Referer: H5 };
const NO_CSV = process.argv.includes('--no-csv');
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* 系别码表（原系 1~22 由官网投票反推；超系 23~47 已知） */
const TYPES = {
  1: '格斗', 2: '飞行', 4: '爬行', 5: '土', 7: '数码', 8: '机械', 9: '火', 10: '水', 11: '木', 12: '电',
  13: '神秘', 14: '冰', 15: '上古', 16: '暗黑', 18: '光明', 19: '龙', 20: '圣灵', 21: '神兵', 22: '王',
  23: '超数码', 24: '超木', 25: '超水', 26: '超火', 27: '超土', 28: '超电', 29: '超光', 30: '超暗', 31: '超龙',
  32: '超上古', 33: '超圣灵', 34: '超王', 35: '完全系', 36: '超乾坤系', 37: '超神系', 38: '超时空系', 39: '超神秘系',
  40: '湮灭系', 41: '仙灵系', 42: '黯星系', 43: '虚境系', 44: '永恒系', 45: '超神兵系', 46: '超格斗系', 47: '超飞行系',
  48: '未知系48', 49: '未知系49', 50: '未知系50', 51: '未知系51', 52: '未知系52', 3: '未知系3', 6: '未知系6', 17: '未知系17'
};
const SUPER_RE = /^(超|完全系|湮灭系|仙灵系|黯星系|虚境系|永恒系|生命系|不朽系)/;
const SYS = ['连击', '携击', '反击', '蓄力', '爆发', '超限'];

/* 用户人工确认（见 scrape/apply_truth.js 说明；同族继承） */
const USER_FAM = {
  '圣羽女皇': '超限', '赤月巡夜-艾琳': '超限',
  '森林女皇': '携击', '自然之母神-盖亚': '携击',
  '真理之后': '反击', '造化之祖神-女娲': '反击',
  '纪元初光之回响-圣天伊': '连击', '冰雪女皇': '连击',
  '梅比乌斯': '蓄力', '尤尼梅特': '蓄力'
};

const tname = c => TYPES[c] || ('码' + c);
const famOf = n => {
  const s = String(n); let best = s, bestIdx = -1;
  for (const c of ['-', '·', '－']) { const i = s.lastIndexOf(c); if (i > bestIdx) { bestIdx = i; best = s.slice(i + 1); } }
  return best.trim();
};

async function getJson(url, desc) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: UA });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      console.log(`  ${desc} ${(buf.length / 1048576).toFixed(1)} MB`);
      return JSON.parse(buf.toString('utf8'));
    } catch (e) { if (i === 2) throw e; await sleep(1200 * (i + 1)); }
  }
}

(async () => {
  if (!fs.existsSync(CACHE)) fs.mkdirSync(CACHE, { recursive: true });

  /* 1) 版本清单：判断是否发了新包 */
  console.log('▶ 读取 H5 版本清单 version.json');
  const ver = await getJson(H5 + 'version.json', 'version.json');
  const dataFiles = Object.entries(ver).filter(([k]) => k.startsWith('data/'));
  const stamp = Math.max(...Object.values(ver).map(Number).filter(Number.isFinite));
  console.log(`  文件 ${Object.keys(ver).length} 个，data/ 下 ${dataFiles.length} 个，最新时间戳 ${stamp}`);
  const verInfo = {
    抓取时间: new Date().toISOString(),
    清单文件数: Object.keys(ver).length,
    清单最新时间戳: stamp,
    data文件: Object.fromEntries(dataFiles.map(([k, v]) => [k.replace(/^data\//, ''), v]))
  };

  /* 2) 亚比总表（带本地缓存：版本一致就跳过下载） */
  const cacheFile = CACHE + '/pmdatalist.json';
  const verFile = CACHE + '/pmdatalist.version';
  const wantVer = String(ver['data/pmdatalist.json'] || '');
  let raw = null;
  if (fs.existsSync(cacheFile) && fs.existsSync(verFile) && fs.readFileSync(verFile, 'utf8').trim() === wantVer) {
    console.log(`▶ 亚比总表：本地缓存已是最新（版本 ${wantVer}），跳过下载`);
    raw = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  } else {
    console.log('▶ 下载亚比总表 data/pmdatalist.json');
    const j = await getJson(H5 + 'data/pmdatalist.json', 'pmdatalist.json');
    fs.writeFileSync(cacheFile, JSON.stringify(j), 'utf8');
    fs.writeFileSync(verFile, wantVer, 'utf8');
    raw = j;
  }
  const pm = raw.pmDataMap || {};
  const ids = Object.keys(pm);
  console.log(`  pmDataMap 共 ${ids.length} 只`);
  verInfo.亚比总表版本 = wantVer;

  /* 2.5) 本周发包增量（start.json：本次更新了哪些文件） */
  let startInfo = null;
  try {
    const st = await getJson(H5 + 'start.json', 'start.json');
    const files = st.files || {};
    const ts = Math.max(...Object.values(files).map(Number).filter(Number.isFinite));
    const acts = [...new Set(Object.keys(files).filter(k => k.startsWith('activityres/')).map(k => k.split('/')[1]))];
    startInfo = {
      文件数: Object.keys(files).length,
      时间戳: ts,
      文件: Object.keys(files).slice(0, 30),
      活动资源: acts.map(d => {
        const sub = [...new Set(Object.keys(files).filter(k => k.startsWith('activityres/' + d + '/')).map(k => k.split('/')[2]))].filter(Boolean);
        const main = Object.keys(files).find(k => k.startsWith('activityres/' + d + '/') && /_MainPl\.json$/.test(k))
          || Object.keys(files).find(k => k.startsWith('activityres/' + d + '/') && /\.json$/.test(k)) || '';
        return { 目录: d, 子目录: sub.join('/'), 入口: main };
      }),
      新增亚比资源: [...new Set(Object.keys(files).filter(k => /gqkillbig\d+/.test(k)).map(k => (k.match(/gqkillbig(\d+)/) || [])[1]).filter(Boolean))]
    };
    verInfo.本周发包 = startInfo;
  } catch (e) { console.log('  start.json 读取失败：' + e.message); }

  /* 2.6) 把资源编号换成名字：亚比取 spine 动画里的制作路径；活动取主界面 JSON 里的中文关键词 */
  const getText = async (u) => {
    try {
      const r = await fetch(u, { headers: UA });
      if (!r.ok) return '';
      const b = Buffer.from(await r.arrayBuffer());
      let t = new TextDecoder('utf-8').decode(b);
      if ((t.match(/\uFFFD/g) || []).length > 5) t = new TextDecoder('gb18030').decode(b);
      return t;
    } catch (e) { return ''; }
  };
  const sysShort = v => String(v || '').split(',')[0].split('=')[0].trim();
  const stopWord = /^(活动|赛季|时间|剩余|本周|消耗|获得|奖励|次数|提示|确认|取消|关闭|领取|前往|说明|规则|开始|结束|显示|隐藏|道具|背包|商店|兑换|购买|参加|挑战|进入|返回|全部|其他)$/;
  const NAME_STOP = /^(碎文件|文件|资源|图片|音频|素材|奥拉星宠物制作|未命名|新建|备份)$/;
  async function petNameOfResource(id) {
    const t = await getText(H5 + 'pet/gqkillbigmovie/gqkillbig' + id + '/gqkillbig' + id + '.json');
    const m = t && t.match(/"audio"\s*:\s*"([^"]+)"/);
    if (m) {
      const segs = String(m[1]).split('/').map(x => x.trim()).filter(Boolean);
      for (let i = segs.length - 1; i >= 0; i--) {
        const seg = segs[i].replace(/^[\d.\-_\s]+/, '').trim();
        if (!seg || NAME_STOP.test(seg)) continue;
        if (!/[\u4e00-\u9fa5]/.test(seg)) continue;
        return seg;
      }
    }
    /* 兜底：用亚比表里的 id 查名字 */
    const v = pm[String(id)];
    return v && v[1] ? String(v[1]).trim() : '';
  }
  const ACT_ALIAS = {
    'activity260930/haidilamamanzhan': '理想乡之礼赞（海蒂拉玛）',
    'activity260904/toteseason': '赛季活动（魂器觉醒）'
  };
  let petBases = [];   // 亚比基础名（等 rows 建好后再填）
  async function actNameOf(act) {
    if (!act) return '';
    const key = act.目录 + '/' + act.子目录;
    if (ACT_ALIAS[key]) return ACT_ALIAS[key];
    const t = act.入口 ? await getText(H5 + act.入口) : '';
    if (!t) return '';
    const petHit = petBases.find(n => t.includes(n)) || '';
    const cjk = [...new Set([...t.matchAll(/[\u4e00-\u9fa5]{2,12}/g)].map(m => m[0]))].filter(w => !stopWord.test(w) && !/^(需|可|在|若|当|每|该)/.test(w));
    const kw = cjk.find(w => /(礼赞|专场|赛季|召唤|通行|限定|兑换|签到|副本|觉醒|礼包|祈愿)/.test(w)) || '';
    if (petHit) return kw && kw !== petHit ? petHit + ' · ' + kw : petHit;
    return kw || '';
  }

  /* 3) 组装 */
  const rows = [];
  for (const id of ids) {
    const v = pm[id];
    if (!Array.isArray(v) || !v[1]) continue;
    const c16 = String(v[16] ?? '').trim(), c17 = String(v[17] ?? '').trim();
    const codes = [c16, c17].filter((x, i, a) => x && x !== 'NA' && a.indexOf(x) === i);
    const 系别 = codes.map(tname);
    const cm = String(v[90] ?? '').trim();
    let 体系 = '', 体系来源 = '';
    if (cm) {
      const seg = cm.split('#')[1];
      if (seg !== undefined && seg !== '' && seg !== '-1') {
        const idx = +seg;
        if (SYS[idx]) { 体系 = SYS[idx]; 体系来源 = '游戏数据(CM列)'; }
      }
    }
    rows.push({
      id: +id, 名字: String(v[1]).trim(),
      系别码: codes.join('+'), 系别,
      种族值: [4, 5, 6, 7, 8, 9].map(i => +v[i] || 0),
      品质: String(v[23] ?? '').trim(),
      光启系统: String(v[70] ?? '').trim(),
      体系, 体系来源
    });
  }

  /* 4) 体系：只认明确标注——游戏数据 CM 列 + 用户人工确认；不做同族继承、不做文本推断 */
  for (const r of rows) {
    if (r.体系) continue;
    const uf = Object.keys(USER_FAM).find(k => r.名字.includes(k));
    if (uf) { r.体系 = USER_FAM[uf]; r.体系来源 = '人工确认'; }
  }

  /* 5) 过滤：超系 或 光启系统亚比 */
  const kept = rows.filter(r => r.系别.some(t => SUPER_RE.test(t)) || r.光启系统);
  const cnt = (arr, f) => { const m = new Map(); for (const x of arr) m.set(f(x), (m.get(f(x)) || 0) + 1); return Object.fromEntries([...m.entries()].sort((a, b) => b[1] - a[1])); };

  /* 5.5) 给「本期发包」里的资源编号补名字 + 系统信息（体系同样只取明确标注） */
  petBases = [...new Set(rows.map(r => String(r.名字).split(/[-·－]/).pop().trim()).filter(n => n.length >= 2 && /[\u4e00-\u9fa5]/.test(n)))];
  if (startInfo) {
    const enrichedPets = [];
    for (const x of startInfo.新增亚比资源 || []) {
      const id = typeof x === 'object' ? x.id : +x;
      const 名字 = await petNameOfResource(id);
      const cands = rows.filter(r => 名字 && String(r.名字).includes(名字));
      const ends = cands.filter(r => String(r.名字).endsWith(名字));
      const pool = ends.length ? ends : cands;
      const sysRow = pool.find(r => r.光启系统) || pool[0] || null;
      const exact = pool.find(r => String(r.名字).endsWith(名字) && r.体系);
      enrichedPets.push({ id, 名字, 系别: sysRow ? (sysRow.系别 || []).join('+') : '', 体系: exact ? exact.体系 : '', 系统: sysRow ? sysShort(sysRow.光启系统) : '' });
    }
    startInfo.新增亚比资源 = enrichedPets;
    for (const a of startInfo.活动资源 || []) { a.名称 = await actNameOf(a); }
  }

  const doc = {
    说明: '游戏数据口径的亚比表（H5 客户端 data/pmdatalist.json 的 pmDataMap）。仅保留超系与光启系统亚比。体系只取记录第 91 列(CM)第 2 段的明确标注（+用户人工确认的具体亚比），没有标注就是空，不做推断。',
    来源: { 数据包: H5 + 'data/pmdatalist.json', 清单: H5 + 'version.json', 抓取时间: verInfo.抓取时间 },
    口径: { 系别码表: TYPES, 体系码: { 0: '连击', 1: '携击', 2: '反击', 3: '蓄力', 4: '爆发', 5: '超限' } },
    规模: {
      全部记录: rows.length,
      保留_超系或光启: kept.length,
      有光启系统: kept.filter(r => r.光启系统).length,
      有体系标注: kept.filter(r => r.体系).length,
      游戏数据直接: kept.filter(r => r.体系来源 === '游戏数据(CM列)').length,
      同族继承: kept.filter(r => r.体系来源 === '同族继承(游戏数据)').length,
      人工确认: kept.filter(r => r.体系来源 === '人工确认').length
    },
    体系分布: cnt(kept.filter(r => r.体系), r => r.体系),
    亚比: kept
  };

  fs.writeFileSync(DIR + '/游戏亚比-最终.json', JSON.stringify(doc, null, 1), 'utf8');

  if (!NO_CSV) {
    const esc = s => '"' + String(s ?? '').replace(/"/g, '""') + '"';
    const head = ['名字', '系别码', '系别', 'hp', 'attack', 'defence', 'sAttack', 'sDefence', 'speed', '品质', '光启系统', '体系', '体系来源'];
    const csv = [head.map(esc).join(',')];
    for (const r of kept) csv.push([r.名字, r.系别码, r.系别.join('+'), ...r.种族值, r.品质, r.光启系统, r.体系, r.体系来源].map(esc).join(','));
    fs.writeFileSync(DIR + '/游戏亚比-最终.csv', '\uFEFF' + csv.join('\r\n'), 'utf8');
  }

  const rep = [
    '游戏数据（H5 客户端）亚比表同步报告',
    '抓取时间：' + verInfo.抓取时间,
    '数据包版本：' + (verInfo.data文件['pmdatalist.json'] || ''),
    '',
    ...Object.entries(doc.规模).map(([k, v]) => `  ${k}: ${v}`),
    '',
    '体系分布: ' + JSON.stringify(doc.体系分布)
  ];
  fs.writeFileSync(DIR + '/游戏亚比-最终-报告.txt', rep.join('\n'), 'utf8');
  fs.writeFileSync(DIR + '/游戏数据版本.json', JSON.stringify(verInfo, null, 1), 'utf8');

  /* 6) 每周解包：与上一版快照对比，产出新增内容 */
  const HIST = DIR + '/解包历史';
  if (!fs.existsSync(HIST)) fs.mkdirSync(HIST, { recursive: true });
  const latestPath = HIST + '/latest.json';
  const prev = (() => { try { return JSON.parse(fs.readFileSync(latestPath, 'utf8')); } catch (e) { return null; } })();

  /* 本周快照：亚比 id → 名字/系别/体系/系统；技能 id；活动目录；data 文件版本 */
  const snap = { 版本: wantVer, 时间: verInfo.抓取时间, 亚比: {}, 技能: [], 活动: [], data文件: verInfo.data文件 };
  for (const r of rows) snap.亚比[r.id] = [r.名字, r.系别码, r.体系, r.光启系统];
  const skillIds = new Set();
  for (const t of ['pmSkillMap', 'pmSkillMap1']) {
    const tbl = raw[t];
    if (!tbl) continue;
    for (const k of Object.keys(tbl)) skillIds.add(k);
  }
  snap.技能 = [...skillIds];
  snap.活动 = [...new Set(Object.keys(ver).filter(k => k.startsWith('activityres/')).map(k => k.split('/')[1]))];

  const diff = { 版本: wantVer, 时间: verInfo.抓取时间, 上一版本: prev ? prev.版本 : null, 新亚比: [], 体系新增: [], 系别变化: [], 新技能: 0, 新技能名: [], 新活动: [], data文件变化: {} };
  if (prev) {
    for (const [id, v] of Object.entries(snap.亚比)) {
      const p = prev.亚比[id];
      if (!p) { diff.新亚比.push({ id: +id, 名字: v[0], 系别码: v[1], 系别: String(v[1] || '').split('+').filter(Boolean).map(tname).join('+'), 体系: v[2], 系统: sysShort(v[3]) }); continue; }
      if (p[1] !== v[1]) diff.系别变化.push({ 名字: v[0], 原: p[1], 现: v[1] });
      if (!p[2] && v[2]) diff.体系新增.push({ 名字: v[0], 体系: v[2] });
    }
    const prevSkills = new Set(prev.技能 || []);
    const newSkillIds = snap.技能.filter(k => !prevSkills.has(k));
    diff.新技能 = newSkillIds.length;
    const nameOf = id => {
      for (const t of ['pmSkillMap1', 'pmSkillMap']) {
        const s = raw[t] && raw[t][id];
        if (Array.isArray(s)) { const n = s[3] || s[2] || ''; if (n) return n; }
      }
      return '';
    };
    diff.新技能名 = newSkillIds.slice(0, 20).map(id => ({ id: +id, 名字: nameOf(id) })).filter(x => x.名字);
    const prevAct = new Set(prev.活动 || []);
    diff.新活动 = snap.活动.filter(a => !prevAct.has(a)).slice(0, 30);
    for (const [k, v] of Object.entries(snap.data文件)) {
      const old = prev.data文件 && prev.data文件[k];
      if (old !== undefined && old !== v) diff.data文件变化[k] = { 原: old, 现: v };
    }
  }

  /* 历史：保留最近 8 周 */
  const weekKey = (() => { const d = new Date(); const t = new Date(d); t.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return t.toISOString().slice(0, 10); })();
  fs.writeFileSync(HIST + '/' + weekKey + '.json', JSON.stringify({ 快照: snap, 差异: diff }), 'utf8');
  fs.writeFileSync(latestPath, JSON.stringify(snap), 'utf8');
  const files = fs.readdirSync(HIST).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
  for (const f of files.slice(0, Math.max(0, files.length - 8))) { try { fs.unlinkSync(HIST + '/' + f); } catch (e) { } }

  const weekly = {
    说明: '每周四晚发包后的「解包」对比：新增亚比 / 体系新增标注 / 系别变化 / 新增技能 / 新增活动资源。与上一版快照对比生成。',
    生成时间: verInfo.抓取时间,
    本周版本: wantVer,
    上一版本: diff.上一版本,
    统计: {
      新增亚比: diff.新亚比.length,
      体系新增: diff.体系新增.length,
      系别变化: diff.系别变化.length,
      新增技能: diff.新技能,
      新增活动: diff.新活动.length,
      data文件变化: Object.keys(diff.data文件变化).length
    },
    本周发包: startInfo,
    新增亚比: diff.新亚比.slice(0, 40),
    体系新增: diff.体系新增.slice(0, 40),
    系别变化: diff.系别变化.slice(0, 20),
    新技能名: diff.新技能名,
    新活动: diff.新活动,
    历史: files.slice(-8).map(f => f.replace('.json', ''))
  };
  fs.writeFileSync(DIR + '/每周解包.json', JSON.stringify(weekly, null, 1), 'utf8');
  console.log('\n=== 本周解包 ===');
  console.log('  版本 ' + weekly.本周版本 + '（上一版 ' + (weekly.上一版本 || '无，第一次对比') + '）');
  console.log('  ' + JSON.stringify(weekly.统计));
  if (weekly.新增亚比.length) console.log('  新增亚比示例：' + weekly.新增亚比.slice(0, 8).map(x => x.名字 + (x.体系 ? '(' + x.体系 + ')' : '')).join('、'));
  if (weekly.新活动.length) console.log('  新增活动资源：' + weekly.新活动.slice(0, 6).join('、'));

  console.log(rep.join('\n'));
})().catch(e => { console.error('✘ 失败：' + e.message); process.exitCode = 1; });
