/* 抓官网亚比详情页（http://aola.100bt.com/tujian/<id>.html）
const ROOT = process.env.AOLA_WEB || 'C:/DSH/01_奥拉星页游资料站/站点/web';
   提取：名字 / 简介 / 获取方式 / 巅峰战斗力 / 属性图标数 / 种族值(zValueDetail) / 技能(skillDetail) / jinglingId
   断点续抓：结果逐行追加到 官网亚比-详情.jsonl，已在文件里的 id 会跳过。 */
const fs = require('fs');
const DIR = ROOT + '/scrape';
const OUT = DIR + '/官网亚比-详情.jsonl';

const doc = JSON.parse(fs.readFileSync(DIR + '/官网亚比-系别.json', 'utf8'));
const pets = doc.亚比.filter(p => p.tujianId || p.articleId);

const done = new Set();
if (fs.existsSync(OUT)) {
  for (const line of fs.readFileSync(OUT, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { const o = JSON.parse(line); if (o && o.id) done.add(o.id); } catch (e) { }
  }
}
/* --refresh=N：把最近 N 只从"已完成"里剔掉，重新抓（新亚比数据会更新） */
const refreshArg = process.argv.find(x => /^--refresh=\d+$/.test(x));
const refreshN = refreshArg ? +refreshArg.split('=')[1] : 0;
if (refreshN > 0) {
  const newest = pets.slice().sort((a, b) => (b.上传时间 || '').localeCompare(a.上传时间 || '')).slice(0, refreshN);
  for (const p of newest) done.delete(p.tujianId || p.articleId);
  console.log(`刷新最近 ${newest.length} 只的详情`);
}
const todo = pets.filter(p => !done.has(p.tujianId || p.articleId));
console.log(`总 ${pets.length}，已完成 ${done.size}，待抓 ${todo.length}`);

const dec = b => { let t = new TextDecoder('utf-8').decode(b); if ((t.match(/\uFFFD/g) || []).length > 5) t = new TextDecoder('gb18030').decode(b); return t; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const txt = s => s ? s.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim() : "";

function parse(html, id) {
  const g = re => { const m = html.match(re); return m ? m[1] : null; };
  const title = txt(g(/<div class="title ove">([\s\S]{1,80}?)<\/div>/));
  const h1 = txt(g(/<h1[^>]*>([\s\S]{1,80}?)<\/h1>/));
  const intro = txt(g(/<div class="intro txt">([\s\S]*?)<\/div>/));
  const getWay = txt(g(/<div class="getWay txt">([\s\S]*?)<\/div>/));
  const power = g(/<div class="power">\s*(-?\d+)\s*<\/div>/);
  const attrIcons = (html.match(/class="attrIcon"/g) || []).length;
  const jid = g(/var\s+jinglingId\s*=\s*'(\d+)'/);
  const zv = g(/var\s+zValueDetail\s*=\s*'([^']*)'/);
  const sk = g(/var\s+skillDetail\s*=\s*'([^']*)'/);
  let zvalue = null, skills = [];
  try { zvalue = zv ? JSON.parse(zv) : null; } catch (e) { }
  try { skills = sk ? JSON.parse(sk) : []; } catch (e) { }
  return {
    id: +id, 名字: title || h1 || '', 简介: intro, 获取方式: getWay,
    巅峰战斗力: power ? +power : null, 属性图标数: attrIcons,
    jinglingId: jid ? +jid : null, 种族值: zvalue,
    技能数: skills.length,
    技能: skills.map(s => ({ 名字: s.name, 类型: s.damageType, 威力: s.damage, 属性码: s.skillAttribute, 描述: (s.skillDesc || '').replace(/\s+/g, " ").trim() })),
    有结构化数据: !!(jid && zv && sk)
  };
}

async function fetchOne(id) {
  const u = `http://aola.100bt.com/tujian/${id}.html`;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return dec(Buffer.from(await r.arrayBuffer()));
    } catch (e) { if (i === 2) throw e; await sleep(700 * (i + 1)); }
  }
}

(async () => {
  const CONC = 8;
  let idx = 0, ok = 0, fail = 0, structured = 0;
  const stream = fs.createWriteStream(OUT, { flags: 'a' });
  async function worker() {
    while (idx < todo.length) {
      const p = todo[idx++];
      const id = p.tujianId || p.articleId;
      try {
        const rec = parse(await fetchOne(id), id);
        rec.官网名 = p.名字;
        if (rec.有结构化数据) structured++;
        stream.write(JSON.stringify(rec) + '\n');
        ok++;
      } catch (e) { fail++; stream.write(JSON.stringify({ id: +id, 错误: e.message, 官网名: p.名字 }) + '\n'); }
      if ((ok + fail) % 100 === 0) console.log(`  进度 ${ok + fail}/${todo.length}（成功 ${ok}，其中结构化 ${structured}，失败 ${fail}）`);
      await sleep(90);
    }
  }
  await Promise.all(Array.from({ length: CONC }, worker));
  stream.end();
  console.log(`完成：成功 ${ok}，失败 ${fail}，有结构化数据 ${structured}`);
})().catch(e => { console.log('失败：' + e.message); process.exitCode = 1; });
