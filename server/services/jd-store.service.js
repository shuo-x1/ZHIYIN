import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPool } from './rds.service.js';
import { getLiveJobById, getLiveJobs } from './chinese-jobs.service.js';

const corpusDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../corpus/jds');
let cache = null;

function validateJd(item, file) {
  const required = ['id', 'title', 'company', 'jdText', 'sourceUrl', 'sourceName', 'collectedAt'];
  for (const field of required) {
    if (typeof item[field] !== 'string' || !item[field].trim()) {
      throw new Error(`${file} 缺少有效字段 ${field}`);
    }
  }
  return {
    location: '以来源页面为准',
    salary: '以来源页面为准',
    category: '未分类',
    keywords: [],
    ...item
  };
}

function mergeLiveJobs(stored) {
  const merged = new Map();
  for (const item of getLiveJobs()) merged.set(item.id, item);
  for (const item of stored) merged.set(item.id, item);
  return [...merged.values()].sort((a, b) => String(b.collectedAt).localeCompare(String(a.collectedAt)));
}

export async function loadJds(force = false) {
  if (cache && !force) return mergeLiveJobs(cache);
  const pool = getPool();
  if (pool) {
    const [rows] = await pool.query('SELECT * FROM jds ORDER BY created_at DESC');
    cache = rows.map(row => validateJd({
      id: row.id, title: row.title, company: row.company, location: row.location, salary: row.salary,
      category: row.category, jdText: row.jd_text, keywords: typeof row.keywords === 'string' ? JSON.parse(row.keywords) : row.keywords,
      sourceUrl: row.source_url, sourceName: row.source_name, publishedAt: row.published_at, collectedAt: row.collected_at
    }, 'RDS jds'));
    return mergeLiveJobs(cache);
  }
  let files = [];
  try {
    files = (await readdir(corpusDir)).filter(file => file.endsWith('.json') && file !== 'sources.json');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const groups = await Promise.all(files.map(async file => {
    const parsed = JSON.parse(await readFile(path.join(corpusDir, file), 'utf8'));
    return (Array.isArray(parsed) ? parsed : [parsed]).map(item => validateJd(item, file));
  }));
  cache = groups.flat().sort((a, b) => b.collectedAt.localeCompare(a.collectedAt));
  return mergeLiveJobs(cache);
}

export async function getJdById(id) {
  const liveJob = getLiveJobById(id);
  if (liveJob) return liveJob;
  return (await loadJds()).find(item => item.id === id) || null;
}