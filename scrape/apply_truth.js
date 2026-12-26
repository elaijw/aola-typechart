/* 用户人工确认（2026-11-02）的体系标签写入标注结果
const ROOT = process.env.AOLA_WEB || 'C:/DSH/01_奥拉星页游资料站/站点/web';
   - 基准：用户点名的具体亚比形态 → 置信度「人工确认」
   - 同族形态：继承同一体系，但标「同族推定」，不与确认数据混淆 */
const fs = require('fs');
const DIR = ROOT + '/scrape';

/* 用户点名的形态（名字已对齐到官网写法） */
const EXACT = {
  '花火庆典-圣羽女皇': '超限',
  '赤月巡夜-艾琳': '超限',
  '喵屿栖浪-森林女皇': '携击',
  '自然之母神-盖亚': '携击',
  '晓谕众生之辉-真理之后': '反击',
  '造化之祖神-女娲': '反击',
  '纪元初光之回响-圣天伊': '连击',
  '雪域圣主-冰雪女皇': '连击',
  '无尽轮回之圣律-梅比乌斯': '蓄力',
  '天幕巡狩-尤尼梅特': '蓄力'
};
/* 族名 → 体系（同族形态继承） */
const FAMILY = {
  '圣羽女皇': '超限', '赤月巡夜-艾琳': '超限',
  '森林女皇': '携击', '自然之母神-盖亚': '携击',
  '真理之后': '反击', '造化之祖神-女娲': '反击',
  '纪元初光之回响-圣天伊': '连击', '冰雪女皇': '连击',
  '梅比乌斯': '蓄力', '尤尼梅特': '蓄力'
};

const g = JSON.parse(fs.readFileSync(DIR + '/体系标注.json', 'utf8'));
let exactN = 0, famN = 0;
for (const r of g.亚比) {
  const e = EXACT[r.名字];
  if (e) { r.体系原推断 = r.体系; r.体系 = e; r.置信度 = '人工确认'; r.来源 = '人工确认'; exactN++; continue; }
  const key = Object.keys(FAMILY).find(k => r.名字.includes(k));
  if (key) { r.体系原推断 = r.体系; r.体系 = FAMILY[key]; r.置信度 = '同族推定'; r.来源 = '人工确认(同族)'; famN++; continue; }
  r.来源 = r.来源 || '推断';
}
const tally = a => { const m = new Map(); for (const x of a) m.set(x, (m.get(x) || 0) + 1); return Object.fromEntries([...m.entries()].sort((a, b) => b[1] - a[1])); };
g.规模.人工确认 = exactN;
g.规模.同族推定 = famN;
g.体系分布 = tally(g.亚比.map(x => x.体系));
g.光启体系分布 = tally(g.亚比.filter(x => x.光启).map(x => x.体系));
g.人工确认清单 = Object.entries(EXACT).map(([k, v]) => `${k}=${v}`);
fs.writeFileSync(DIR + '/体系标注.json', JSON.stringify(g, null, 1), 'utf8');

const esc = s => '"' + String(s ?? '').replace(/"/g, '""') + '"';
const head = ['名字', '官方系别', '页面系别', '光启', '战力', '体系', '置信度', '来源', '得分', '次高', '证据', '技能名'];
const csv = [head.map(esc).join(',')];
for (const r of g.亚比) csv.push([r.名字, r.系别, r.页面系别, r.光启 ? '是' : '', r.战力 ?? '', r.体系, r.置信度, r.来源 || '', r.得分, r.次高, r.证据, r.技能名].map(esc).join(','));
fs.writeFileSync(DIR + '/体系标注.csv', '﻿' + csv.join('\r\n'), 'utf8');

console.log(`人工确认 ${exactN} 条，同族推定 ${famN} 条`);
console.log('体系分布：' + JSON.stringify(g.体系分布));
console.log('\n人工确认明细：');
for (const r of g.亚比.filter(x => x.来源 === '人工确认')) console.log(`  ${r.名字} → ${r.体系}（原推断 ${r.体系原推断}）`);
