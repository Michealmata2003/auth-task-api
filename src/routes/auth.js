import { Router } from 'express';
import bcrypt from 'bcryptjs';
import db from '../db.js';
import { signToken, requireAuth } from '../auth.js';

const router = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isStr = (v) => typeof v === 'string';
// Compared against when the email is unknown, so login timing doesn't reveal registered emails
const DUMMY_HASH = bcrypt.hashSync('dummy-password', 10);

router.post('/register', (req, res) => {
  const { name, email, password } = req.body || {};
  const cleanName = isStr(name) ? name.trim() : '';
  const cleanEmail = isStr(email) ? email.trim().toLowerCase() : '';

  if (!cleanName || cleanName.length > 100) return res.status(400).json({ error: 'Name is required (max 100 characters)' });
  if (!EMAIL_RE.test(cleanEmail) || cleanEmail.length > 254) return res.status(400).json({ error: 'Valid email is required' });
  // bcrypt only uses the first 72 bytes, so cap the length instead of silently truncating
  if (!isStr(password) || password.length < 8 || Buffer.byteLength(password) > 72)
    return res.status(400).json({ error: 'Password must be 8 to 72 characters' });

  try {
    const hash = bcrypt.hashSync(password, 10);
    const info = db
      .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
      .run(cleanName, cleanEmail, hash);
    const user = { id: info.lastInsertRowid, name: cleanName, email: cleanEmail };
    res.status(201).json({ token: signToken(user), user });
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') return res.status(409).json({ error: 'Email already registered' });
    throw err;
  }
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = isStr(email) ? email.trim().toLowerCase() : '';
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);
  const ok = bcrypt.compareSync(isStr(password) ? password : '', row ? row.password_hash : DUMMY_HASH);
  if (!row || !ok) return res.status(401).json({ error: 'Invalid email or password' });
  const user = { id: row.id, name: row.name, email: row.email };
  res.json({ token: signToken(user), user });
});

router.get('/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT id, name, email, created_at FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

export default router;