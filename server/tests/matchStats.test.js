import test from 'node:test';
import assert from 'node:assert/strict';
import { applyDelivery, newInnings, nextState, randomDelivery, TEAMS } from '../src/simulator/engine.js';
import { buildGraphData, buildScorecard, computeHeader, computeResult } from '../src/services/matchStats.js';

function play(deliveries, { maxOvers = 20, cycle = 1, innings = 1, target = null } = {}) {
  let s = newInnings(cycle, innings, target);
  const balls = [];
  deliveries.forEach((d, i) => {
    const res = applyDelivery(s, d, maxOvers);
    s = res.state;
    balls.push({ ...res.ball, seq: i + 1 });
  });
  return { state: s, balls };
}

test('computeHeader tracks striker/non-striker stats, wides, no-balls, and strike rotation', () => {
  const { balls } = play([
    { extraType: 'wide', runsBatter: 0, extras: 1, wicket: false },   // Wd -> not ball faced, not legal
    { extraType: 'noball', runsBatter: 4, extras: 1, wicket: false }, // 4Nb -> ball faced, 4 runs, not legal
    { extraType: null, runsBatter: 1, extras: 0, wicket: false },     // odd run -> strike swaps
    { extraType: null, runsBatter: 6, extras: 0, wicket: false },     // non-striker hits 6
  ]);
  const h = computeHeader(balls, { maxOvers: 20 });
  // After ball 4: Vikram Sen (non-striker originally) is on strike with 6(1), Arjun Rao has 5(2) (4 + 1, wide not faced)
  assert.equal(h.striker.name, 'Vikram Sen');
  assert.equal(h.striker.runs, 6);
  assert.equal(h.striker.balls, 1);
  assert.equal(h.striker.sixes, 1);
  assert.equal(h.striker.strikeRate, 600);

  assert.equal(h.nonStriker.name, 'Arjun Rao');
  assert.equal(h.nonStriker.runs, 5);
  assert.equal(h.nonStriker.balls, 2);
  assert.equal(h.nonStriker.fours, 1);
  assert.equal(h.nonStriker.strikeRate, 250);

  assert.equal(h.bowler.overs, '0.2');
  assert.equal(h.bowler.runs, 13);
  assert.equal(h.bowler.wickets, 0);
  assert.equal(h.bowler.economy, 39);
  assert.deepEqual(h.thisOver.map((c) => c.label), ['Wd', '4Nb', '1', '6']);
  assert.deepEqual(h.partnership, { runs: 13, balls: 3 });
});

test('computeHeader shows New batter immediately after a wicket until next ball names them', () => {
  const { balls } = play([
    { extraType: null, runsBatter: 4, extras: 0, wicket: false },
    { extraType: null, runsBatter: 0, extras: 0, wicket: true },
  ]);
  const afterWicket = computeHeader(balls, { maxOvers: 20 });
  assert.equal(afterWicket.striker.name, 'New batter');
  assert.equal(afterWicket.striker.isNewBatter, true);
  assert.equal(afterWicket.lastWicket.batter, 'Arjun Rao');
  assert.equal(afterWicket.lastWicket.wickets, 1);
  assert.equal(afterWicket.lastWicket.runs, 4);
  assert.deepEqual(afterWicket.partnership, { runs: 0, balls: 0 });

  // Next ball names Nikhil Varma
  const next = play([
    { extraType: null, runsBatter: 4, extras: 0, wicket: false },
    { extraType: null, runsBatter: 0, extras: 0, wicket: true },
    { extraType: null, runsBatter: 2, extras: 0, wicket: false },
  ]);
  const afterNext = computeHeader(next.balls, { maxOvers: 20 });
  assert.equal(afterNext.striker.name, 'Nikhil Varma');
  assert.equal(afterNext.striker.runs, 2);
  assert.equal(afterNext.striker.balls, 1);
  assert.deepEqual(afterNext.partnership, { runs: 2, balls: 1 });
});

test('computeHeader rotates strike at over end and puts New batter at non-striker end on last-ball wicket', () => {
  const { balls } = play([
    { extraType: null, runsBatter: 0, extras: 0, wicket: false },
    { extraType: null, runsBatter: 0, extras: 0, wicket: false },
    { extraType: null, runsBatter: 0, extras: 0, wicket: false },
    { extraType: null, runsBatter: 0, extras: 0, wicket: false },
    { extraType: null, runsBatter: 0, extras: 0, wicket: false },
    { extraType: null, runsBatter: 0, extras: 0, wicket: true },
  ]);
  const h = computeHeader(balls, { maxOvers: 20 });
  assert.equal(h.striker.name, 'Vikram Sen');
  assert.equal(h.nonStriker.name, 'New batter');
  assert.equal(h.bowler.overs, '1.0');
  assert.equal(h.bowler.wickets, 1);
});

test('computeHeader computes required rate and chase text in innings 2', () => {
  const { balls } = play([
    { extraType: null, runsBatter: 4, extras: 0, wicket: false },
    { extraType: null, runsBatter: 2, extras: 0, wicket: false },
  ], { innings: 2, target: 36, maxOvers: 5 });
  const h = computeHeader(balls, { maxOvers: 5, target: 36 });
  assert.equal(h.runsNeeded, 30);
  assert.equal(h.ballsRemaining, 28);
  assert.equal(h.chaseText, 'Need 30 runs off 28 balls');
  assert.equal(h.requiredRate, Math.round((30 * 600) / 28) / 100);
});

test('computeResult handles win by runs, win by wickets, and tie', () => {
  const inn1 = play([{ extraType: null, runsBatter: 6, extras: 0, wicket: false }, { extraType: null, runsBatter: 6, extras: 0, wicket: false }], { maxOvers: 1, innings: 1 });
  const inn1Done = [{ ...inn1.balls[0] }, { ...inn1.balls[1], inningsComplete: true }];

  // Chase fails by 4 runs
  const failChase = play(Array(6).fill({ extraType: null, runsBatter: 1, extras: 0, wicket: false }), { maxOvers: 1, innings: 2, target: 13 });
  assert.match(computeResult(inn1Done, failChase.balls).text, /Hyderabad Hawks won by 6 runs/);

  // Chase succeeds with 1 wicket down
  const winChase = play([
    { extraType: null, runsBatter: 0, extras: 0, wicket: true },
    { extraType: null, runsBatter: 6, extras: 0, wicket: false },
    { extraType: null, runsBatter: 6, extras: 0, wicket: false },
    { extraType: null, runsBatter: 1, extras: 0, wicket: false },
  ], { maxOvers: 1, innings: 2, target: 13 });
  assert.match(computeResult(inn1Done, winChase.balls).text, /Mumbai Mariners won by 9 wickets/);

  // Tie
  const tieChase = play(Array(6).fill({ extraType: null, runsBatter: 2, extras: 0, wicket: false }), { maxOvers: 1, innings: 2, target: 13 });
  assert.equal(computeResult(inn1Done, tieChase.balls).text, 'Match tied');
});

test('buildScorecard matches ball.score across 3500 simulated deliveries', () => {
  let s = newInnings(1, 1, null);
  let gameBalls = [];
  let seq = 0;
  let seed = 42;
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  for (let i = 0; i < 3500; i++) {
    if (s.done) {
      if (s.innings === 2) gameBalls = [];
      s = nextState(s);
    }
    const r = applyDelivery(s, randomDelivery(rng), 20);
    s = r.state;
    seq += 1;
    const ball = { ...r.ball, seq };
    gameBalls.push(ball);

    if (ball.overComplete || ball.inningsComplete) {
      const card = buildScorecard(gameBalls, { teams: TEAMS });
      const innCard = card.innings.find((x) => x.innings === ball.innings);
      assert.ok(innCard, 'innings scorecard must exist');
      assert.equal(innCard.total.runs, ball.score.runs);
      assert.equal(innCard.total.wickets, ball.score.wickets);
      assert.equal(innCard.total.legalBalls, ball.score.legalBalls);
      assert.equal(innCard.total.overs, ball.score.overs);

      const batterRunsSum = innCard.batting.reduce((acc, b) => acc + b.runs, 0);
      assert.equal(batterRunsSum + innCard.extras.total, ball.score.runs);

      const bowlerRunsSum = innCard.bowling.reduce((acc, bw) => acc + bw.runs, 0);
      assert.equal(bowlerRunsSum, ball.score.runs);

      const bowlerWicketsSum = innCard.bowling.reduce((acc, bw) => acc + bw.wickets, 0);
      assert.equal(bowlerWicketsSum, ball.score.wickets);

      assert.equal(innCard.fallOfWickets.length, ball.score.wickets);
      const partnershipRunsSum = innCard.partnerships.reduce((acc, p) => acc + p.runs, 0);
      assert.equal(partnershipRunsSum, ball.score.runs);

      // No invented dismissal types
      for (const b of innCard.batting) {
        if (b.status === 'out') assert.match(b.dismissal, /^b /);
      }
      // Yet to bat + batted = 11 players
      assert.equal(innCard.batting.length + innCard.yetToBat.length, 11);
    }
  }
});

test('buildGraphData computes runs per over, wickets, and cumulative worm progression', () => {
  const inn1 = play([
    ...Array(6).fill({ extraType: null, runsBatter: 1, extras: 0, wicket: false }), // over 1: 6 runs
    { extraType: null, runsBatter: 4, extras: 0, wicket: false },
    { extraType: null, runsBatter: 0, extras: 0, wicket: true },
    ...Array(4).fill({ extraType: null, runsBatter: 2, extras: 0, wicket: false }), // over 2: 12 runs, 1 wkt
  ], { maxOvers: 2, innings: 1 });
  const data = buildGraphData(inn1.balls, { maxOvers: 2 });
  assert.equal(data.game, 1);
  assert.equal(data.innings.length, 1);
  assert.deepEqual(data.innings[0].overs, [
    { over: 1, runs: 6, wickets: 0, cumulativeRuns: 6 },
    { over: 2, runs: 12, wickets: 1, cumulativeRuns: 18 },
  ]);
});
