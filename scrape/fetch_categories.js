/* 抓官网亚比的「系别分类」：45 个系别码各查一次，得到 亚比 → 官方系别
const ROOT = process.env.AOLA_WEB || 'C:/DSH/01_奥拉星页游资料站/站点/web';
   接口：http://service.100bt.com/article/queryListByCids.jsonp?cids=<码>&callback=cb
   输出：官网亚比-系别.json、官网亚比-系别报告.txt */
const fs = require('fs');
const DIR = ROOT + '/scrape';

/* 系别码（从官网 亚比大全 的筛选按钮解析得到；已剔除 全部/传奇/星辉/光启/字母 等非系别分类） */
const TYPES = {
  9510: '火', 9650: '水', 9920: '冰', 9880: '机械', 9520: '木', 9930: '土', 9900: '数码', 9840: '上古',
  9850: '爬行', 9910: '电', 9860: '飞行', 9890: '神秘', 9830: '格斗', 9820: '暗黑', 9810: '光明', 15509: '龙',
  10467: '圣灵', 12430: '神兵', 12830: '王',
  22667: '超火', 22668: '超水', 22669: '超木', 22670: '超龙', 22671: '超电', 22672: '超土', 22673: '超光',
  22674: '超暗', 22675: '超数码', 22676: '超上古', 22677: '超圣灵', 22678: '超王', 22884: '完全系', 23022: '超乾坤系',
  24021: '超神系', 24217: '超时空系', 24238: '超神秘系', 24305: '湮灭系', 24374: '仙灵系', 24375: '黯星系',
  24439: '虚境系', 24454: '永恒系', 24456: '超神兵系', 24457: '超飞行系', 24458: '超格斗系', 24460: '不朽系', 24459: '生命系'
};
const EXTRA = { 16490: '双系别', 22999: '传奇亚比', 24304: '星辉', 24453: '光启亚比', 23106: '异次元', 20614: '超系&神迹' };

const dec = b => { let t = new TextDecoder('utf-8').decode(b); if ((t.match(/\uFFFD/g) || []).length > 5) t = new TextDecoder('gb18030').decode(b); return t; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function query(code) {
  const u = `http://service.100bt.com/article/queryListByCids.jsonp?cids=${code}&callback=cb`;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'http://aola.100bt.com/yabi/yabidaquan.html' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const t = dec(Buffer.from(await r.arrayBuffer()));
      const m = t.match(/^[^(]*\(([\s\S]*)\)\s*;?\s*$/);
      const j = JSON.parse(m ? m[1] : t);
      if (!j || !j.res || j.res.code < 0) throw new Error('接口返回错误 ' + JSON.stringify(j && j.res));
      return j.data || [];
    } catch (e) { if (i === 3) throw e; await sleep(800 * (i + 1)); }
  }
}

const pick = (item) => {
  const fm = item.fieldMap || {};
  const tj = fm.tjlink || item.link || '';
  const tid = (tj.match(/tujian\/(\d+)\.html/) || [])[1];
  return {
    articleId: item.articleId,
    name: (item.imgTitle || item.articleTitle || item.seoTitle || '').replace(/^奥拉星/, '').trim(),
    tujianId: tid ? +tid : null,
    img: item.imgUrl || fm.indexImg || '',
    uploadTime: item.uploadTime || ''
  };
};

(async () => {
  /* 1) 全部（基准名单） */
  const all = await query(13000);
  const pets = new Map();
  for (const it of all) {
    const p = pick(it);
    if (!p.name) continue;
    if (!pets.has(p.articleId)) pets.set(p.articleId, { ...p, 系别: [], 分类: [] });
  }
  console.log(`基准名单（全部亚比）：${pets.size} 只`);
  await sleep(300);

  /* 2) 45 个系别 + 6 个附加分类 */
  const countByType = {};
  const jobs = [...Object.entries(TYPES).map(([c, n]) => [c, n, 'type']), ...Object.entries(EXTRA).map(([c, n]) => [c, n, 'extra'])];
  let done = 0;
  for (const [code, name, kind] of jobs) {
    try {
      const data = await query(code);
      countByType[name] = data.length;
      for (const it of data) {
        const p = pick(it);
        if (!p.name) continue;
        let rec = pets.get(p.articleId);
        if (!rec) { rec = { ...p, 系别: [], 分类: [] }; pets.set(p.articleId, rec); }   // 不在全量名单里的补进来
        if (kind === 'type') { if (!rec.系别.includes(name)) rec.系别.push(name); }
        else if (!rec.分类.includes(name)) rec.分类.push(name);
      }
      done++;
      if (done % 8 === 0) console.log(`  已查 ${done}/${jobs.length}`);
    } catch (e) { console.log(`  [失败] ${name}(${code}): ${e.message}`); }
    await sleep(260);
  }

  const list = [...pets.values()].sort((a, b) => (b.uploadTime > a.uploadTime ? 1 : -1));
  const withType = list.filter(p => p.系别.length);
  const noType = list.filter(p => !p.系别.length);
  const multi = list.filter(p => p.系别.length > 1);

  const doc = {
    说明: '官网（aola.100bt.com）亚比名单与系别。系别来源：官网 亚比大全 的系别筛选接口 queryListByCids.jsonp（每个系别码查一次，故系别为官方口径）。',
    来源: {
      名单接口: 'http://service.100bt.com/article/queryListByCids.jsonp?cids=13000',
      系别接口: 'http://service.100bt.com/article/queryListByCids.jsonp?cids=<系别码>',
      页面: 'http://aola.100bt.com/yabi/yabidaquan.html',
      抓取时间: new Date().toISOString()
    },
    规模: {
      亚比总数: list.length,
      有系别的: withType.length,
      没有系别的: noType.length,
      多系别: multi.length,
      系别分类数: Object.keys(TYPES).length
    },
    系别码表: Object.fromEntries(Object.entries(TYPES).map(([c, n]) => [n, +c])),
    各系别条目数: countByType,
    亚比: list.map(p => ({ 名字: p.name, articleId: p.articleId, tujianId: p.tujianId, 系别: p.系别, 分类: p.分类, 上传时间: p.uploadTime, 图片: p.img }))
  };
  fs.writeFileSync(DIR + '/官网亚比-系别.json', JSON.stringify(doc, null, 1), 'utf8');

  const L = [];
  L.push(`官网亚比总数：${list.length}`);
  L.push(`有官方系别：${withType.length}；没有：${noType.length}；多系别：${multi.length}`);
  L.push('');
  L.push('--- 各系别条目数 ---');
  for (const [k, v] of Object.entries(countByType).sort((a, b) => b[1] - a[1])) L.push(`  ${k}: ${v}`);
  L.push('');
  L.push('--- 多系别亚比（前 30）---');
  for (const p of multi.slice(0, 30)) L.push(`  ${p.名字}: ${p.系别.join(' + ')}`);
  L.push('');
  L.push('--- 没有系别的（前 20）---');
  for (const p of noType.slice(0, 20)) L.push(`  ${p.名字}（${p.uploadTime.slice(0, 10)}）${p.分类.join('/')}`);
  fs.writeFileSync(DIR + '/官网亚比-系别报告.txt', L.join('\n'), 'utf8');
  console.log(`\n完成：${list.length} 只，其中有系别 ${withType.length}，多系别 ${multi.length}，没有系别 ${noType.length}`);
})().catch(e => { console.log('失败：' + e.message); process.exitCode = 1; });
