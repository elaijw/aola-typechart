/* 解析游戏亚比数据行（逗号分隔），按列对齐输出，自动标出"每行都不同"的列
   用法：node scrape/parse_row.js "<行1>" "<行2>" ...
   或：node scrape/parse_row.js --file rows.txt   （每行一条数据段） */
const fs = require('fs');
const args = process.argv.slice(2);
let rows = [];
if (args[0] === '--file') {
  rows = fs.readFileSync(args[1], 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
} else {
  rows = args;
}
if (!rows.length) {
  console.log('用法: node scrape/parse_row.js "<数据行1>" "<数据行2>" …');
  process.exit(0);
}
/* 去掉行首尾的引号/逗号噪声，再按逗号切分（保留引号内内容） */
function split(line) {
  /* 这格式里引号只是分隔符噪声：先去掉所有双引号，再按逗号切 */
  return line.replace(/"/g, '').split(',').map(x => x.trim());
}
const cols = rows.map(split);
const maxLen = Math.max(...cols.map(c => c.length));
console.log(`共 ${rows.length} 行，最长 ${maxLen} 列\n`);

/* 找出各行的名字（第 2 列通常是名字）与差异列 */
const names = cols.map(c => c[1] || `行${cols.indexOf(c) + 1}`);
const diffCols = [];
for (let i = 0; i < maxLen; i++) {
  const vals = cols.map(c => c[i] ?? '');
  if (new Set(vals).size > 1) diffCols.push(i);
}
console.log('=== 每行都不同的列（候选：体系/系别/性格/品质等）===');
console.log('  列号: ' + diffCols.join(', ') + `（共 ${diffCols.length} / ${maxLen}）\n`);

/* 逐列输出差异列的值，便于比对 */
for (const i of diffCols) {
  const vals = cols.map((c, k) => `${names[k]}=${(c[i] ?? '').slice(0, 40)}`);
  console.log(`  [${String(i).padStart(2)}] ` + vals.join('  |  '));
}

/* 完整对齐表（前 40 列，避免刷屏） */
console.log('\n=== 前 40 列对齐表 ===');
for (let i = 0; i < Math.min(maxLen, 40); i++) {
  const vals = cols.map(c => (c[i] ?? '').slice(0, 18));
  console.log(`  ${String(i).padStart(2)}: ` + vals.join(' | '));
}
