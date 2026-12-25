// Pure match engine: (state, delivery) -> (state, ball). No database, no clock.
import { formatOvers, runRate } from '../services/scoring.js';

// Fictional teams and players, so no real person or brand is imitated.
export const TEAMS = [
  { name: 'Hyderabad Hawks', players: ['Arjun Rao', 'Vikram Sen', 'Nikhil Varma', 'Kabir Das', 'Rohan Iyer', 'Sameer Khan', 'Dev Malhotra', 'Harish Babu', 'Imran Ali', 'Tarun Goud', 'Yash Reddy'] },
  { name: 'Mumbai Mariners', players: ['Aditya Kulkarni', 'Farhan Sheikh', 'Pranav Joshi', 'Rahul Menon', 'Siddharth Jain', 'Manav Shah', 'Karan Bhatt', 'Ajay Pillai', 'Naveen Kumar', 'Suraj Patil', 'Vivek Nair'] },
];
const BOWLERS = [6, 7, 8, 9, 10];

export function newInnings(cycle = 1, innings = 1, target = null) {
  return { cycle, innings, target, runs: 0, wickets: 0, legalBalls: 0, striker: 0, nonStriker: 1, nextBat: 2, done: false };
}

export const nextState = (s) =>
  s.innings === 1 ? newInnings(s.cycle, 2, s.runs + 1) : newInnings(s.cycle + 1, 1, null);

export function randomDelivery(rng = Math.random) {
  const r = rng();
  if (r < 0.04) return { extraType: 'wide', runsBatter: 0, extras: 1, wicket: false };
  const bat = () => { const x = rng(); return x < 0.34 ? 0 : x < 0.68 ? 1 : x < 0.8 ? 2 : x < 0.82 ? 3 : x < 0.93 ? 4 : x < 0.931 ? 5 : 6; };
  if (r < 0.06) return { extraType: 'noball', runsBatter: bat(), extras: 1, wicket: false };
  if (r < 0.11) return { extraType: null, runsBatter: 0, extras: 0, wicket: true };
  return { extraType: null, runsBatter: bat(), extras: 0, wicket: false };
}

export function applyDelivery(s, d, maxOvers) {
  const batting = TEAMS[(s.innings - 1) % 2], bowling = TEAMS[s.innings % 2];
  const isLegal = !d.extraType;
  const completed = Math.floor(s.legalBalls / 6);
  const totalRuns = d.runsBatter + d.extras;
  const runs = s.runs + totalRuns;
  const wickets = s.wickets + (d.wicket ? 1 : 0);
  const legalBalls = s.legalBalls + (isLegal ? 1 : 0);
  const overComplete = isLegal && legalBalls % 6 === 0;
  const done = wickets >= 10 || legalBalls >= maxOvers * 6 || (s.target !== null && runs >= s.target);

  let { striker, nonStriker, nextBat } = s;
  const ball = {
    cycle: s.cycle, innings: s.innings,
    over: completed + 1,
    ballInOver: (s.legalBalls % 6) + 1,
    label: `${completed}.${(s.legalBalls % 6) + 1}`,
    battingTeam: batting.name, bowlingTeam: bowling.name,
    batter: batting.players[striker], nonStriker: batting.players[nonStriker],
    bowler: bowling.players[BOWLERS[completed % BOWLERS.length]],
    runsBatter: d.runsBatter, extras: d.extras, extraType: d.extraType ?? null, totalRuns,
    wicket: d.wicket, isLegal, overComplete: overComplete || done, inningsComplete: done,
    score: { runs, wickets, legalBalls, overs: formatOvers(legalBalls), runRate: runRate(runs, legalBalls), target: s.target },
  };

  if (d.wicket && wickets < 10) { striker = nextBat; nextBat += 1; }
  if (d.runsBatter % 2 === 1) [striker, nonStriker] = [nonStriker, striker];
  if (overComplete) [striker, nonStriker] = [nonStriker, striker];

  return { state: { ...s, runs, wickets, legalBalls, striker, nonStriker, nextBat, done }, ball };
}
