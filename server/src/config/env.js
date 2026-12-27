const num = (v, d) => (v === undefined || v === '' ? d : Number(v));
const production = process.env.NODE_ENV === 'production';

if (production && !process.env.JWT_SECRET) throw new Error('JWT_SECRET is required in production');
if (production && !process.env.MONGODB_URI) throw new Error('MONGODB_URI is required in production');

export const env = {
  port: num(process.env.PORT, 4000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/krikbuzz',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  redisUrl: process.env.REDIS_URL || '',
  adminEmail: process.env.ADMIN_EMAIL || '',
  adminPassword: process.env.ADMIN_PASSWORD || '',
  simAutostart: process.env.SIM_AUTOSTART !== 'false',
  ballMs: Math.min(num(process.env.BALL_INTERVAL_MS, 2500), 2900),
  inningsBreakMs: Math.min(num(process.env.INNINGS_BREAK_MS, 2800), 2800), // never a gap near 3s
  oversPerInnings: num(process.env.OVERS_PER_INNINGS, 20),
  groqKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
  geminiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  cricketDataKey: process.env.CRICKET_DATA_API_KEY || '',
  rapidApiKey: process.env.RAPIDAPI_KEY || '',
  commentaryPerMin: num(process.env.LLM_COMMENTARY_PER_MIN, 4),
  commentaryPerDay: num(process.env.LLM_COMMENTARY_PER_DAY, 500),
};
