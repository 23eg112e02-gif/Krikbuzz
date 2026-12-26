import mongoose from 'mongoose';
const { Schema, model } = mongoose;

export const User = model('User', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 40 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['fan', 'admin'], default: 'fan' },
}, { timestamps: true }));

export const Match = model('Match', new Schema({
  matchId: { type: String, required: true, unique: true },
  provider: String,
  providerMatchId: String,
  status: { type: String, default: 'live' },
  teams: { type: [String], default: [] },
  cycle: { type: Number, default: 1 },          // the demo loops; each loop is one game
  innings: { type: Number, default: 1 },
  battingTeam: String,
  bowlingTeam: String,
  score: { type: Object, default: () => ({ runs: 0, wickets: 0, legalBalls: 0, overs: '0.0', runRate: 0, target: null }) },
  startedOver: { type: Number, default: 0 },    // highest over that has had a delivery
  inningsComplete: { type: Boolean, default: false },
  inningsBreak: { type: Boolean, default: false },
  result: { type: Object, default: null },
  lastSeq: { type: Number, default: 0 },
}, { minimize: false }));

const ballSchema = new Schema({
  matchId: { type: String, required: true },
  seq: { type: Number, required: true },
  sourceEventId: String,
  cycle: Number, innings: Number,
  over: Number,          // 1-based over number (first over = 1)
  ballInOver: Number,    // legal ball 1..6 (a wide/no-ball repeats the number)
  label: String,         // cricket notation, e.g. "0.1"
  battingTeam: String, bowlingTeam: String,
  batter: String, nonStriker: String, bowler: String,
  runsBatter: Number, extras: Number, extraType: { type: String, default: null }, totalRuns: Number,
  wicket: Boolean, isLegal: Boolean,
  overComplete: Boolean, inningsComplete: Boolean,
  score: Object,         // scorecard AFTER this ball, so clients never have to add up
  commentary: { text: { type: String, default: '' }, status: { type: String, default: 'pending' }, source: { type: String, default: null } },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false });
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index(
  { matchId: 1, sourceEventId: 1 },
  { unique: true, partialFilterExpression: { sourceEventId: { $type: 'string' } } },
);
ballSchema.index({ matchId: 1, cycle: 1, innings: 1, over: 1 });
export const Ball = model('Ball', ballSchema);

const predictionSchema = new Schema({
  matchId: String,
  userId: { type: Schema.Types.ObjectId, ref: 'User' },
  cycle: Number, innings: Number, over: Number,
  bucket: { type: String, enum: ['0-5', '6-10', '11+'] },
  status: { type: String, enum: ['locked', 'scored', 'void'], default: 'locked' },
  actualRuns: Number,
  points: { type: Number, default: 0 },
}, { timestamps: true });
// `cycle` matters: without it a looping match would reject everyone's next-game predictions as duplicates.
predictionSchema.index({ matchId: 1, cycle: 1, userId: 1, innings: 1, over: 1 }, { unique: true });
predictionSchema.index({ matchId: 1, status: 1 });
export const Prediction = model('Prediction', predictionSchema);

const chatSchema = new Schema({
  matchId: String,
  userId: { type: Schema.Types.ObjectId, ref: 'User' },
  name: String,
  text: String,
  moderationStatus: { type: String, default: 'approved' },
}, { timestamps: true });
chatSchema.index({ matchId: 1, createdAt: -1 });
export const ChatMessage = model('ChatMessage', chatSchema);

export const Summary = model('Summary', new Schema({
  matchId: String, cycle: Number, innings: Number, headline: String, highlights: [String],
}, { timestamps: true }).index({ matchId: 1, cycle: 1, innings: 1 }, { unique: true }));

export const Lease = model('Lease', new Schema({ _id: String, owner: String, expiresAt: Date }, { versionKey: false }));

const cricketDataCacheSchema = new Schema({
  _id: String,
  provider: { type: String, enum: ['cricketdata', 'rapidapi'], required: true },
  resourceType: { type: String, enum: ['players', 'player', 'career-stats', 'series-stats', 'scorecard'], required: true },
  payload: { type: Schema.Types.Mixed, required: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true, versionKey: false });
cricketDataCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const CricketDataCache = model('CricketDataCache', cricketDataCacheSchema);
