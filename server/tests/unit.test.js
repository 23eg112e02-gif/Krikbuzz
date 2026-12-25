import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize, formatOvers, runRate, pointsFor, bucketFor } from '../src/services/scoring.js';
import { newInnings, nextState, applyDelivery, randomDelivery } from '../src/simulator/engine.js';
import { commentaryIsGrounded } from '../src/services/ai/guard.js';
import { ruleIntent } from '../src/services/ai/ask.js';
import { localAbuse } from '../src/services/ai/moderation.js';

test('overs and run rate', () => {
  assert.equal(formatOvers(0), '0.0');
  assert.equal(formatOvers(17), '2.5');
  assert.equal(runRate(0, 0), 0);
  assert.equal(runRate(9, 6), 9);
});

test('bucket points', () => {
  assert.equal(bucketFor(5), '0-5');
  assert.equal(bucketFor(11), '11+');
  assert.equal(pointsFor('6-10', 6), 10);
  assert.equal(pointsFor('0-5', 8), 3);
  assert.equal(pointsFor('0-5', 15), 0);
});

test('per-ball score snapshot equals a recount of the balls, over many innings', () => {
  let s = newInnings(), balls = [], seed = 7;
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 3000; i++) {
    if (s.done) { s = nextState(s); balls = []; }
    const r = applyDelivery(s, randomDelivery(rng), 20);
    s = r.state; balls.push(r.ball);
    const { target, ...snap } = r.ball.score;
    assert.deepEqual(snap, summarize(balls));
  }
});

test('wide and no-ball add runs but not a legal ball', () => {
  const { ball } = applyDelivery(newInnings(), { extraType: 'wide', runsBatter: 0, extras: 1, wicket: false }, 20);
  assert.equal(ball.score.runs, 1);
  assert.equal(ball.score.legalBalls, 0);
});

test('commentary guard rejects invented facts', () => {
  const ball = { batter: 'Arjun Rao', bowler: 'Ajay Pillai', runsBatter: 4, totalRuns: 4, wicket: false };
  assert.ok(commentaryIsGrounded('Arjun Rao drives Pillai for four!', ball));
  assert.ok(!commentaryIsGrounded('Rao brings up 50 with that four.', ball));
  assert.ok(!commentaryIsGrounded('Rao brings up his fifty with a four.', ball));
  assert.ok(!commentaryIsGrounded('SIX from Rao!', ball));
  assert.ok(!commentaryIsGrounded('Rao is bowled!', ball));
  assert.ok(!commentaryIsGrounded('Farhan Sheikh watches it go.', ball));
});

test('ask intents are conservative', () => {
  assert.equal(ruleIntent('Who is the top scorer?').intent, 'top_scorer');
  assert.equal(ruleIntent("What's the score?").intent, 'score');
  assert.equal(ruleIntent('How many wickets have fallen?').intent, 'wickets');
  assert.equal(ruleIntent('How many runs has Arjun Rao scored?').intent, 'batter_runs');
  assert.equal(ruleIntent('How many runs has Kohli scored?'), null);
  assert.equal(ruleIntent('How many runs off spin?'), null);
});

test('moderation fallback', () => {
  for (const bad of ['you chutiya', 'f u c k off', 'FUUUCK', 'b!tch', 'go die', 'kys']) assert.ok(localAbuse(bad), bad);
  for (const ok of ['what a shot!', 'Scunthorpe fans here', 'that was a die-hard effort', 'I need 1 4 and a 6']) assert.ok(!localAbuse(ok), ok);
});
