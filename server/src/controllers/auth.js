import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/index.js';

const COST = 12;
const DUMMY = bcrypt.hashSync('not-a-real-password', COST);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const session = (u) => ({
  token: jwt.sign({ name: u.name, role: u.role }, env.jwtSecret, { subject: String(u._id), expiresIn: '7d', algorithm: 'HS256' }),
  user: { id: String(u._id), name: u.name, email: u.email, role: u.role }, // never passwordHash
});
const str = (v) => (typeof v === 'string' ? v : ''); // blocks {"$ne":null} style injection

export async function signup(req, res) {
  const email = str(req.body?.email).trim().toLowerCase();
  const password = str(req.body?.password);
  const name = str(req.body?.name).trim();
  if (!EMAIL.test(email) || !name || name.length > 40 || password.length < 6 || Buffer.byteLength(password) > 72) {
    return res.status(400).json({ error: 'Valid email, name (1-40) and password (6-72) required' });
  }
  try {
    const user = await User.create({ email, name, passwordHash: await bcrypt.hash(password, COST), role: 'fan' });
    res.status(201).json(session(user));
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: 'Email already registered' });
    throw e;
  }
}

export async function login(req, res) {
  const user = await User.findOne({ email: str(req.body?.email).trim().toLowerCase() }).lean();
  const ok = await bcrypt.compare(str(req.body?.password), user?.passwordHash ?? DUMMY);
  if (!user || !ok) return res.status(401).json({ error: 'Invalid email or password' });
  res.json(session(user));
}

// Public demo login listed in the README so evaluators can try fan features. Fan role only.
export async function seedDemoFan() {
  await User.updateOne(
    { email: 'fan@krikbuzz.demo' },
    { $set: { role: 'fan', passwordHash: await bcrypt.hash('fan-demo-123', COST) }, $setOnInsert: { name: 'Demo Fan' } },
    { upsert: true },
  );
}

export async function seedAdmin() {
  if (!env.adminEmail || !env.adminPassword) return;
  await User.updateOne(
    { email: env.adminEmail.toLowerCase() },
    { $set: { role: 'admin', passwordHash: await bcrypt.hash(env.adminPassword, COST) }, $setOnInsert: { name: 'Admin' } },
    { upsert: true },
  );
}
