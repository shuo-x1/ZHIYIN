import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncChineseJobs } from '../server/services/chinese-jobs.service.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const keywords = ['后端开发', '前端开发', '产品经理', '设计', '运营', '数据分析', '测试', '销售'];
const jobs = new Map();
const sourceNames = new Set();

for (const keyword of keywords) {
  const result = await syncChineseJobs(keyword, 6);
  for (const job of result.items) {
    jobs.set(job.id, job);
    sourceNames.add(job.sourceName);
  }
}

if (!jobs.size) throw new Error('中文岗位来源当前没有可导入数据，未生成替代岗位');
await mkdir(path.join(root, 'corpus/jds'), { recursive: true });
await mkdir(path.join(root, 'server/sql'), { recursive: true });
const snapshot = [...jobs.values()];
await writeFile(path.join(root, 'corpus/jds/chinese-jobs.json'), JSON.stringify(snapshot, null, 2) + '\n');

function sqlString(value) {
  if (value === null || value === undefined) return 'NULL';
  return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
}

const rows = snapshot.map(job => `(${['id','title','company','location','salary','category','jdText','sourceUrl','sourceName','publishedAt','collectedAt'].map(field => sqlString(job[field])).join(', ')}, ${sqlString(JSON.stringify(job.keywords))})`);
await writeFile(path.join(root, 'server/sql/seed.chinese-jobs.sql'), `INSERT INTO jds (id, title, company, location, salary, category, jd_text, source_url, source_name, published_at, collected_at, keywords)\nVALUES\n${rows.join(',\n')}\nON DUPLICATE KEY UPDATE title = VALUES(title), jd_text = VALUES(jd_text), collected_at = VALUES(collected_at), keywords = VALUES(keywords);\n`);
console.log(`已导入 ${jobs.size} 个中文岗位，来源：${[...sourceNames].join('、')}`);
console.log(snapshot.map(job => `${job.title} | ${job.sourceName} | ${job.location} | ${job.sourceUrl}`).join('\n'));