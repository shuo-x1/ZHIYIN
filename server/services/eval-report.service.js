import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const reportPath = path.resolve(__dirname, '../../docs/eval-report.json');
const TTL = 5 * 60 * 1000;

let cache = null;
let cachedAt = 0;

export async function loadEvalReport() {
  if (cache && Date.now() - cachedAt < TTL) return cache;
  try {
    const raw = await readFile(reportPath, 'utf8');
    cache = JSON.parse(raw);
    cachedAt = Date.now();
    return cache;
  } catch {
    return null;
  }
}