import { Router } from 'express';
import { asyncHandler, requireText, success } from '../utils/http.js';
import { getPool } from '../services/rds.service.js';

const router = Router();
const profiles = new Map();

router.get('/:userId', asyncHandler(async (req, res) => {
  const pool = getPool();
  if (pool) {
    const [rows] = await pool.query('SELECT * FROM profiles WHERE user_id = ?', [req.params.userId]);
    const row = rows[0];
    return success(res, row ? { userId: row.user_id, targetCategory: row.target_category, targetRole: row.target_role, targetCity: row.target_city, salaryRange: row.salary_range, skills: row.skills, projects: row.projects, experience: row.experience, exclusions: row.exclusions, updatedAt: row.updated_at } : null);
  }
  success(res, profiles.get(req.params.userId) || null);
}));

router.post('/', asyncHandler(async (req, res) => {
  const userId = requireText(req.body.userId, '用户标识', 100);
  const displayName = requireText(req.body.displayName, '称呼', 50);
  const targetRole = requireText(req.body.targetRole, '目标岗位', 100);
  const profile = {
    userId,
    displayName,
    targetCategory: String(req.body.targetCategory || '').trim(),
    targetRole,
    targetCity: String(req.body.targetCity || '').trim(),
    salaryRange: String(req.body.salaryRange || '不限').trim(),
    skills: String(req.body.skills || '').trim(),
    projects: String(req.body.projects || '').trim(),
    experience: String(req.body.experience || '').trim(),
    exclusions: String(req.body.exclusions || '').trim(),
    updatedAt: new Date().toISOString()
  };
  profiles.set(userId, profile);
  const pool = getPool();
  if (pool) {
    await pool.query('INSERT INTO users (id, display_name) VALUES (?, ?) ON DUPLICATE KEY UPDATE display_name = VALUES(display_name)', [userId, displayName]);
    await pool.query(`INSERT INTO profiles (user_id, target_category, target_role, target_city, salary_range, skills, projects, experience, exclusions)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE target_category = VALUES(target_category), target_role = VALUES(target_role), target_city = VALUES(target_city),
      salary_range = VALUES(salary_range), skills = VALUES(skills), projects = VALUES(projects), experience = VALUES(experience), exclusions = VALUES(exclusions)`,
      [userId, profile.targetCategory, targetRole, profile.targetCity, profile.salaryRange, profile.skills, profile.projects, profile.experience, profile.exclusions]);
  }
  success(res, profile, '职业档案已保存');
}));

export default router;