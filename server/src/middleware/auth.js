import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/index.js';

export function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) return res.status(401).json({ error: 'Authentication required' });
  try {
    const p = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
    req.user = { id: p.sub, name: p.name, role: p.role };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// The role is re-read from the database, so a demoted admin loses access immediately.
export async function requireAdmin(req, res, next) {
  const user = await User.findById(req.user.id, { role: 1 }).lean();
  if (user?.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
  next();
}
