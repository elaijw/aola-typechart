/* 体系标注：按技能文本给 连击/携击/爆发/反击/超限/蓄力 打分归类
const ROOT = process.env.AOLA_WEB || 'C:/DSH/01_奥拉星页游资料站/站点/web';
   输入：scrape/超系光启亚比.json
   输出：scrape/体系标注.json、scrape/体系标注报告.txt、scrape/体系标注.csv
   规则集中在 RULES，方便按你的经验调整。 */
const fs = require('fs');
const DIR = ROOT + '/scrape';
const doc = JSON.parse(fs.readFileSync(DIR + '/超系光启亚比.json', 'utf8'));
const pets = doc.亚比.filter(p => (p.技能 || []).length);

/* ---------- 规则：词 → 体系 加权 ---------- */
const RULES = {
  连击: [
    { re: /连击/g, w: 3, tag: '连击' },
    { re: /攻击目标(\d+)[-~～]?(\d+)?次/g, w: 2, tag: '多段攻击' },
    { re: /攻击(\d+)[-~～]?(\d+)?次/g, w: 1.5, tag: '多段攻击' },
    { re: /连续攻击/g, w: 2, tag: '连续攻击' },
    { re: /追击/g, w: 2, tag: '追击' }
  ],
  携击: [
    { re: /携击/g, w: 5, tag: '携击' },
    { re: /携带同名技能|携带技能为|激活其同名技能|激活其☆|立即激活/g, w: 5, tag: '携带协同技能' },
    { re: /友方亚比/g, w: 1, tag: '友方协同' },
    { re: /协同|搭档|同伴|队友|随行|助战|一起攻击|共同攻击/g, w: 2, tag: '协同' },
    { re: /我方目标/g, w: 1, tag: '增益我方' },
    { re: /附带攻击|追加攻击/g, w: 2, tag: '追加攻击' }
  ],
  爆发: [
    { re: /爆发/g, w: 3, tag: '爆发' },
    { re: /暴击/g, w: 1, tag: '暴击' },
    { re: /(\d+)倍伤害/g, w: 3, tag: '倍率伤害' },
    { re: /秒杀|一击|翻倍/g, w: 2, tag: '高爆发' },
    { re: /体力比例越低|已损失体力百分比/g, w: 0.8, tag: '斩杀机制' }
  ],
  反击: [
    { re: /反击/g, w: 4, tag: '反击' },
    { re: /反弹|反伤/g, w: 3, tag: '反弹' },
    { re: /受到攻击技能后/g, w: 2, tag: '受击触发' },
    { re: /返还|以彼之道/g, w: 2, tag: '伤害返还' }
  ],
  超限: [
    { re: /超限/g, w: 6, tag: '超限' },
    { re: /突破伤害上限|突破上限至|伤害上限至\d/g, w: 6, tag: '突破伤害上限' },
    { re: /破限|突破上限|上限提升/g, w: 2, tag: '突破上限' },
    { re: /极限/g, w: 1.5, tag: '极限' }
  ],
  蓄力: [
    { re: /蓄力/g, w: 4, tag: '蓄力' },
    { re: /充能|蓄能|储能/g, w: 3, tag: '充能' },
    { re: /层数|叠加|累计/g, w: 1.5, tag: '叠加层数' },
    { re: /每回合末获得/g, w: 1, tag: '持续积累' }
  ]
};

function score(p) {
  const text = (p.技能 || []).map(s => `${s.名字} ${s.描述 || ''}`).join(' ') + ' ' + (p.简介 || '');
  const res = {};
  for (const [sys, rules] of Object.entries(RULES)) {
    let s = 0; const ev = [];
    for (const r of rules) {
      const hits = [...text.matchAll(r.re)];
      if (!hits.length) continue;
      // 多段攻击：只有 ≥2 段才算
      let n = hits.length;
      if (r.tag === '多段攻击') n = hits.filter(h => +h[1] >= 2).length;
      if (!n) continue;
      s += Math.min(n, 3) * r.w;
      ev.push(`${r.tag}×${n}`);
    }
    res[sys] = { score: +s.toFixed(1), ev };
  }
  const ranked = Object.entries(res).sort((a, b) => b[1].score - a[1].score);
  const [topSys, top] = ranked[0];
  const second = ranked[1] ? ranked[1][1].score : 0;
  const margin = top.score - second;
  const sys = top.score >= 3 ? topSys : '未分类';
  const conf = top.score >= 9 && margin >= 3 ? '高' : top.score >= 5 ? '中' : '低';
  return { 体系: sys, 得分: top.score, 次高: second, 置信度: sys === '未分类' ? '—' : conf, 证据: top.ev.join('、'), 全部: Object.fromEntries(ranked.map(([k, v]) => [k, v.score])) };
}

const rows = pets.map(p => {
  const r = score(p);
  return {
    名字: p.名字, 系别: (p.超系 || []).join('+'), 页面系别: (p.页面系别 || []).join('+'),
    光启: !!p.光启, 战力: p.巅峰战斗力 ?? null, 技能数: p.技能数 || 0,
    体系: r.体系, 置信度: r.置信度, 得分: r.得分, 次高: r.次高, 证据: r.证据, 各项得分: r.全部,
    技能名: (p.技能 || []).map(s => s.名字).join(' / ')
  };
});

const stat = (arr, f) => { const m = new Map(); for (const x of arr) m.set(f(x), (m.get(f(x)) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
const out = {
  说明: '体系标注（连击/携击/爆发/反击/超限/蓄力）：按技能文本关键词加权打分推断。官网没有显式体系字段，因此这是推断值，附置信度与证据，可按经验修正。规则见 RULES。',
  生成时间: new Date().toISOString(),
  规模: {
    亚比数: rows.length,
    已分类: rows.filter(r => r.体系 !== '未分类').length,
    高置信: rows.filter(r => r.置信度 === '高').length,
    中置信: rows.filter(r => r.置信度 === '中').length,
    低置信: rows.filter(r => r.置信度 === '低').length,
    未分类: rows.filter(r => r.体系 === '未分类').length,
    光启亚比: rows.filter(r => r.光启).length
  },
  体系分布: Object.fromEntries(stat(rows, r => r.体系)),
  光启体系分布: Object.fromEntries(stat(rows.filter(r => r.光启), r => r.体系)),
  亚比: rows
};
fs.writeFileSync(DIR + '/体系标注.json', JSON.stringify(out, null, 1), 'utf8');

/* CSV */
const esc = s => '"' + String(s ?? '').replace(/"/g, '""') + '"';
const csv = [['名字', '官方系别', '页面系别', '光启', '战力', '体系', '置信度', '得分', '次高', '证据', '技能名'].map(esc).join(',')];
for (const r of rows) csv.push([r.名字, r.系别, r.页面系别, r.光启 ? '是' : '', r.战力 ?? '', r.体系, r.置信度, r.得分, r.次高, r.证据, r.技能名].map(esc).join(','));
fs.writeFileSync(DIR + '/体系标注.csv', '\uFEFF' + csv.join('\r\n'), 'utf8');

/* 报告 */
const L = [];
L.push('超系 + 光启 亚比：体系标注报告');
L.push('生成时间：' + out.生成时间);
L.push('');
L.push('================ 规模 ================');
for (const [k, v] of Object.entries(out.规模)) L.push(`  ${k}: ${v}`);
L.push('');
L.push('================ 体系分布（全部）================');
for (const [k, v] of Object.entries(out.体系分布)) L.push(`  ${k}: ${v}`);
L.push('');
L.push('================ 光启亚比的体系分布 ================');
for (const [k, v] of Object.entries(out.光启体系分布)) L.push(`  ${k}: ${v}`);
L.push('');
L.push('================ 各体系样本（各 6 只）================');
for (const sys of ['连击', '携击', '爆发', '反击', '超限', '蓄力', '未分类']) {
  const arr = rows.filter(r => r.体系 === sys).slice(0, 6);
  L.push(`  【${sys}】` + arr.map(r => `${r.名字}(${r.证据 || '无'})`).join('、') || '（无）');
}
L.push('');
L.push('================ 注意 ================');
L.push('  官网/客户端都没有「体系」字段，以上是按技能文本推断，置信度低的部分建议人工确认。');
L.push('  「超限」在官网文本里几乎没有出现 → 该体系基本标不出来，需要游戏内标签校准。');
fs.writeFileSync(DIR + '/体系标注报告.txt', L.join('\n'), 'utf8');
console.log(L.slice(0, 22).join('\n'));
