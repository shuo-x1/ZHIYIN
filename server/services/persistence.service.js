import { getPool } from './rds.service.js';

const memory = {
  applications: new Map(),
  diagnoses: [],
  consultations: new Map(),
  interviews: new Map(),
  resumes: new Map()
};
const HISTORY_LIMIT = 50;

function toSqlDate(value) {
  const date = value ? new Date(value) : new Date();
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  const pad = number => String(number).padStart(2, '0');
  return `${safe.getFullYear()}-${pad(safe.getMonth() + 1)}-${pad(safe.getDate())} ${pad(safe.getHours())}:${pad(safe.getMinutes())}:${pad(safe.getSeconds())}`;
}

function fromSqlDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function toJson(value) {
  if (value === undefined) return null;
  try {
    return JSON.stringify(value);
  } catch {
    return null;
  }
}

function parseJson(value) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function mapApplication(row) {
  return {
    id: row.id,
    jdId: row.jd_id,
    resumeId: row.resume_id || '',
    jobTitle: row.job_title || '',
    status: row.status,
    feedback: row.feedback || '',
    createdAt: fromSqlDate(row.created_at),
    updatedAt: fromSqlDate(row.updated_at)
  };
}

export async function listApplications() {
  const pool = getPool();
  if (!pool) return [...memory.applications.values()];
  const [rows] = await pool.query('SELECT * FROM applications ORDER BY created_at DESC');
  return rows.map(mapApplication);
}

export async function getApplication(id) {
  const cached = memory.applications.get(id);
  if (cached) return cached;
  const pool = getPool();
  if (!pool) return null;
  const [rows] = await pool.query('SELECT * FROM applications WHERE id = ?', [id]);
  const row = rows[0];
  if (!row) return null;
  const item = mapApplication(row);
  memory.applications.set(id, item);
  return item;
}

export async function saveApplication(item) {
  memory.applications.set(item.id, item);
  const pool = getPool();
  if (!pool) return item;
  await pool.query(
    `INSERT INTO applications (id, resume_id, jd_id, job_title, status, feedback, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE job_title = VALUES(job_title), status = VALUES(status), feedback = VALUES(feedback), updated_at = VALUES(updated_at)`,
    [item.id, item.resumeId || null, item.jdId, item.jobTitle || '', item.status, item.feedback || '', toSqlDate(item.createdAt), toSqlDate(item.updatedAt || item.createdAt)]
  );
  return item;
}

export async function saveDiagnosis(record) {
  memory.diagnoses.unshift(record);
  if (memory.diagnoses.length > HISTORY_LIMIT) memory.diagnoses.length = HISTORY_LIMIT;
  const pool = getPool();
  if (!pool) return record;
  await pool.query(
    `INSERT INTO diagnoses (id, resume_id, jd_id, score, gap_json, suggestions_json, result_json, provider, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE score = VALUES(score), result_json = VALUES(result_json)`,
    [record.id, record.resumeId || null, record.jdId || null, Number(record.matchScore) || 0, toJson(record.gaps), toJson(record.suggestions), toJson(record), record.provider || null, toSqlDate(record.createdAt)]
  );
  return record;
}

export async function listDiagnoses(limit = HISTORY_LIMIT) {
  const pool = getPool();
  if (!pool) return memory.diagnoses.slice(0, limit);
  const [rows] = await pool.query('SELECT id, score, result_json, created_at FROM diagnoses ORDER BY created_at DESC LIMIT ?', [Number(limit)]);
  return rows.map(row => {
    const result = parseJson(row.result_json) || {};
    return { ...result, id: row.id, matchScore: Number(row.score), createdAt: fromSqlDate(row.created_at) };
  });
}

export async function saveConsultation(result) {
  memory.consultations.set(result.id, result);
  const pool = getPool();
  if (!pool) return result;
  await pool.query(
    `INSERT INTO consultations (id, diagnosis_id, provider, opinions_json, conflicts_json, decision, diagnosis_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE opinions_json = VALUES(opinions_json), conflicts_json = VALUES(conflicts_json), decision = VALUES(decision)`,
    [result.id, result.diagnosisId || null, result.provider || null, toJson(result.opinions), toJson(result.conflicts), result.decision || '', toJson(result.diagnosis), toSqlDate(result.createdAt)]
  );
  return result;
}

export async function getConsultation(id) {
  const cached = memory.consultations.get(id);
  if (cached) return cached;
  const pool = getPool();
  if (!pool) return null;
  const [rows] = await pool.query('SELECT * FROM consultations WHERE id = ?', [id]);
  const row = rows[0];
  if (!row) return null;
  const result = {
    id: row.id,
    diagnosisId: row.diagnosis_id,
    provider: row.provider,
    opinions: parseJson(row.opinions_json) || [],
    conflicts: parseJson(row.conflicts_json) || [],
    decision: row.decision,
    diagnosis: parseJson(row.diagnosis_json),
    createdAt: fromSqlDate(row.created_at)
  };
  memory.consultations.set(id, result);
  return result;
}

export async function saveInterviewSession(session, { readinessScore = 0 } = {}) {
  memory.interviews.set(session.id, session);
  const pool = getPool();
  if (!pool) return session;
  await pool.query(
    `INSERT INTO interviews (id, status, readiness_score, report_json, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE status = VALUES(status), readiness_score = VALUES(readiness_score), report_json = VALUES(report_json)`,
    [session.id, session.status, Number(readinessScore) || 0, toJson(session), toSqlDate(session.createdAt)]
  );
  return session;
}

export async function loadInterviewSession(id) {
  const cached = memory.interviews.get(id);
  if (cached) return cached;
  const pool = getPool();
  if (!pool) return null;
  const [rows] = await pool.query('SELECT report_json FROM interviews WHERE id = ?', [id]);
  const session = parseJson(rows[0]?.report_json);
  if (!session) return null;
  memory.interviews.set(id, session);
  return session;
}

export async function saveResumeVersion({ userId, versionName, content, targetJdId = null }) {
  const item = {
    id: crypto.randomUUID(),
    userId,
    versionName,
    content,
    targetJdId,
    createdAt: new Date().toISOString()
  };
  memory.resumes.set(item.id, item);
  const pool = getPool();
  if (!pool) return item;
  await pool.query('INSERT INTO users (id, display_name) VALUES (?, ?) ON DUPLICATE KEY UPDATE id = VALUES(id)', [userId, '求职者']);
  await pool.query(
    'INSERT INTO resumes (id, user_id, version_name, content, target_jd_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [item.id, userId, versionName, content, targetJdId || null, toSqlDate(item.createdAt)]
  );
  return item;
}

export async function listResumeVersions(userId, limit = 20) {
  const pool = getPool();
  if (!pool) {
    return [...memory.resumes.values()]
      .filter(item => item.userId === userId)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, limit);
  }
  const [rows] = await pool.query('SELECT * FROM resumes WHERE user_id = ? ORDER BY created_at DESC LIMIT ?', [userId, Number(limit)]);
  return rows.map(row => ({
    id: row.id,
    userId: row.user_id,
    versionName: row.version_name,
    content: row.content,
    targetJdId: row.target_jd_id,
    createdAt: fromSqlDate(row.created_at)
  }));
}