import { Router } from 'express';
import db from '../db.js';
import { requireAuth } from '../auth.js';

const router = Router();
router.use(requireAuth);

const STATUSES = ['todo', 'in_progress', 'done'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s; // rejects 2026-02-31
}

function validate(body, partial = false) {
  const errors = [];
  if (!partial || body.title !== undefined) {
    if (typeof body.title !== 'string' || !body.title.trim()) errors.push('title is required and must be a non-empty string');
    else if (body.title.length > 200) errors.push('title must be at most 200 characters');
  }
  if (body.description !== undefined && (typeof body.description !== 'string' || body.description.length > 2000))
    errors.push('description must be a string of at most 2000 characters');
  if (body.status !== undefined && !STATUSES.includes(body.status)) errors.push(`status must be one of ${STATUSES.join(', ')}`);
  if (body.priority !== undefined && ![1, 2, 3].includes(body.priority)) errors.push('priority must be the number 1, 2 or 3');
  if (body.due_date !== undefined && body.due_date !== null && !isValidDate(body.due_date))
    errors.push('due_date must be a valid date in YYYY-MM-DD format');
  return errors;
}

// GET /api/tasks?status=todo&q=report&page=1&limit=10
router.get('/', (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 10));
  const where = ['user_id = ?'];
  const params = [req.user.id];

  const status = typeof req.query.status === 'string' ? req.query.status : '';
  if (status) {
    if (!STATUSES.includes(status)) return res.status(400).json({ error: `status must be one of ${STATUSES.join(', ')}` });
    where.push('status = ?');
    params.push(status);
  }

  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`; // escape LIKE wildcards
    where.push("(title LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\')");
    params.push(like, like);
  }

  const clause = where.join(' AND ');
  const total = db.prepare(`SELECT COUNT(*) AS n FROM tasks WHERE ${clause}`).get(...params).n;
  const items = db
    .prepare(`SELECT * FROM tasks WHERE ${clause} ORDER BY priority ASC, due_date IS NULL, due_date ASC, id DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, (page - 1) * limit);
  res.json({ items, page, limit, total, pages: Math.ceil(total / limit) });
});

router.post('/', (req, res) => {
  const errors = validate(req.body || {});
  if (errors.length) return res.status(400).json({ errors });
  const { title, description = '', status = 'todo', priority = 2, due_date = null } = req.body;
  const info = db
    .prepare('INSERT INTO tasks (user_id, title, description, status, priority, due_date) VALUES (?, ?, ?, ?, ?, ?)')
    .run(req.user.id, title.trim(), description, status, priority, due_date);
  res.status(201).json(db.prepare('SELECT * FROM tasks WHERE id = ?').get(info.lastInsertRowid));
});

function findOwned(req, res) {
  const task = db.prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!task) res.status(404).json({ error: 'Task not found' });
  return task;
}

router.get('/:id', (req, res) => {
  const task = findOwned(req, res);
  if (task) res.json(task);
});

router.patch('/:id', (req, res) => {
  const task = findOwned(req, res);
  if (!task) return;
  const errors = validate(req.body || {}, true);
  if (errors.length) return res.status(400).json({ errors });
  const next = { ...task, ...req.body };
  db.prepare(
    `UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, due_date = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(String(next.title).trim(), next.description, next.status, next.priority, next.due_date, task.id);
  res.json(db.prepare('SELECT * FROM tasks WHERE id = ?').get(task.id));
});

router.delete('/:id', (req, res) => {
  const task = findOwned(req, res);
  if (!task) return;
  db.prepare('DELETE FROM tasks WHERE id = ?').run(task.id);
  res.status(204).end();
});

export default router;