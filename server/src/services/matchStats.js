import { formatOvers, runRate } from './scoring.js';

export const strikeRate = (runs, balls) =>
  balls === 0 ? 0 : Math.round((runs * 10000) / balls) / 100;

export function chipForBall(ball) {
  if (ball.wicket) return { seq: ball.seq, label: 'W', kind: 'wicket', ballLabel: ball.label };
  if (ball.extraType === 'wide') {
    const label = ball.totalRuns > 1 ? `${ball.totalRuns}Wd` : 'Wd';
    return { seq: ball.seq, label, kind: 'wide', ballLabel: ball.label };
  }
  if (ball.extraType === 'noball') {
    const label = ball.runsBatter > 0 ? `${ball.runsBatter}Nb` : 'Nb';
    return { seq: ball.seq, label, kind: 'noball', ballLabel: ball.label };
  }
  if (ball.runsBatter === 6) return { seq: ball.seq, label: '6', kind: 'six', ballLabel: ball.label };
  if (ball.runsBatter === 4) return { seq: ball.seq, label: '4', kind: 'four', ballLabel: ball.label };
  return {
    seq: ball.seq,
    label: String(ball.runsBatter),
    kind: ball.runsBatter === 0 ? 'dot' : 'run',
    ballLabel: ball.label,
  };
}

export function computeResult(inn1Balls, inn2Balls) {
  const last1 = inn1Balls?.at(-1);
  const last2 = inn2Balls?.at(-1);
  if (!last1 || !last2 || !last2.inningsComplete) return null;

  const inn1Runs = last1.score?.runs ?? inn1Balls.reduce((s, b) => s + b.totalRuns, 0);
  const inn2Runs = last2.score?.runs ?? inn2Balls.reduce((s, b) => s + b.totalRuns, 0);
  const inn2Wickets = last2.score?.wickets ?? inn2Balls.filter((b) => b.wicket).length;
  const team1 = last1.battingTeam;
  const team2 = last2.battingTeam;

  if (inn2Runs > inn1Runs) {
    const wicketsLeft = Math.max(0, 10 - inn2Wickets);
    return {
      winner: team2,
      type: 'wickets',
      margin: wicketsLeft,
      text: `${team2} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`,
    };
  }
  if (inn1Runs > inn2Runs) {
    const runMargin = inn1Runs - inn2Runs;
    return {
      winner: team1,
      type: 'runs',
      margin: runMargin,
      text: `${team1} won by ${runMargin} run${runMargin === 1 ? '' : 's'}`,
    };
  }
  return { winner: null, type: 'tie', margin: 0, text: 'Match tied' };
}

function emptyBatter(name, isNewBatter = false) {
  return { name, runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0, isNewBatter };
}

function emptyBowler(name) {
  return { name, legalBalls: 0, overs: '0.0', runs: 0, wickets: 0, economy: 0 };
}

function finalizeBatter(b) {
  if (!b) return null;
  return { ...b, strikeRate: strikeRate(b.runs, b.balls) };
}

function finalizeBowler(bw) {
  if (!bw) return null;
  return {
    ...bw,
    overs: formatOvers(bw.legalBalls),
    economy: runRate(bw.runs, bw.legalBalls),
  };
}

/**
 * Pure computation of the live scoreboard header from balls of the current game & innings.
 * Follows the exact same strike-rotation, wide, and no-ball rules as simulator/engine.js.
 */
export function computeHeader(inningsBalls, { maxOvers = 20, target = null } = {}) {
  if (!inningsBalls || !inningsBalls.length) {
    return {
      striker: null,
      nonStriker: null,
      bowler: null,
      thisOver: [],
      overNumber: 1,
      partnership: { runs: 0, balls: 0 },
      lastWicket: null,
      currentRunRate: 0,
      requiredRate: null,
      runsNeeded: target,
      ballsRemaining: target !== null ? maxOvers * 6 : null,
      chaseText: target !== null ? `Need ${target} runs off ${maxOvers * 6} balls` : null,
    };
  }

  const batters = new Map();
  const bowlers = new Map();
  let legalBalls = 0;
  let strikerName = null;
  let nonStrikerName = null;
  let partnershipRuns = 0;
  let partnershipBalls = 0;
  let lastWicket = null;

  for (const b of inningsBalls) {
    const isLegal = b.isLegal !== undefined ? b.isLegal : !b.extraType;
    const isWide = b.extraType === 'wide';

    if (b.batter && !batters.has(b.batter)) batters.set(b.batter, emptyBatter(b.batter));
    if (b.nonStriker && !batters.has(b.nonStriker)) batters.set(b.nonStriker, emptyBatter(b.nonStriker));
    if (b.bowler && !bowlers.has(b.bowler)) bowlers.set(b.bowler, emptyBowler(b.bowler));

    strikerName = b.batter ?? strikerName;
    nonStrikerName = b.nonStriker ?? nonStrikerName;

    const bat = b.batter ? batters.get(b.batter) : null;
    if (bat) {
      bat.runs += b.runsBatter;
      if (!isWide) bat.balls += 1;
      if (b.runsBatter === 4) bat.fours += 1;
      if (b.runsBatter === 6) bat.sixes += 1;
    }

    const bowl = b.bowler ? bowlers.get(b.bowler) : null;
    if (bowl) {
      bowl.runs += b.totalRuns;
      if (isLegal) bowl.legalBalls += 1;
      if (b.wicket) bowl.wickets += 1;
    }

    legalBalls += isLegal ? 1 : 0;
    const overComplete = isLegal && legalBalls % 6 === 0;
    const wicketsNow = b.score?.wickets ?? 0;

    if (b.wicket) {
      lastWicket = {
        batter: b.batter,
        bowler: b.bowler,
        runs: b.score?.runs ?? 0,
        wickets: wicketsNow,
        label: b.label,
        batterRuns: bat?.runs ?? 0,
        batterBalls: bat?.balls ?? 0,
      };
      partnershipRuns = 0;
      partnershipBalls = 0;
      if (wicketsNow < 10) {
        strikerName = '__NEW_BATTER__';
      }
    } else {
      partnershipRuns += b.totalRuns;
      if (!isWide) partnershipBalls += 1;
    }

    // Match engine.js order: replace dismissed striker, then odd runs swap, then over end swap.
    if (b.runsBatter % 2 === 1) [strikerName, nonStrikerName] = [nonStrikerName, strikerName];
    if (overComplete) [strikerName, nonStrikerName] = [nonStrikerName, strikerName];
  }

  const last = inningsBalls.at(-1);
  const resolvedBatter = (name) => {
    if (!name) return null;
    if (name === '__NEW_BATTER__') return emptyBatter('New batter', true);
    return finalizeBatter(batters.get(name));
  };

  const currentOverNum = last.over;
  const thisOver = inningsBalls
    .filter((b) => b.over === currentOverNum)
    .map(chipForBall);

  const effectiveTarget = last.score?.target ?? target;
  const totalRuns = last.score?.runs ?? inningsBalls.reduce((s, b) => s + b.totalRuns, 0);
  const currentRunRate = runRate(totalRuns, legalBalls);

  let requiredRate = null;
  let runsNeeded = null;
  let ballsRemaining = null;
  let chaseText = null;
  if (effectiveTarget !== null && effectiveTarget !== undefined) {
    runsNeeded = Math.max(0, effectiveTarget - totalRuns);
    ballsRemaining = Math.max(0, maxOvers * 6 - legalBalls);
    requiredRate = ballsRemaining > 0 && runsNeeded > 0 ? runRate(runsNeeded, ballsRemaining) : 0;
    if (runsNeeded <= 0) {
      chaseText = 'Target reached';
    } else if (ballsRemaining === 0 || (last.score?.wickets ?? 0) >= 10) {
      chaseText = `Fell short by ${runsNeeded - 1} run${runsNeeded - 1 === 1 ? '' : 's'}`;
    } else {
      chaseText = `Need ${runsNeeded} run${runsNeeded === 1 ? '' : 's'} off ${ballsRemaining} ball${ballsRemaining === 1 ? '' : 's'}`;
    }
  }

  return {
    striker: resolvedBatter(strikerName),
    nonStriker: resolvedBatter(nonStrikerName),
    bowler: finalizeBowler(last.bowler ? bowlers.get(last.bowler) : null),
    thisOver,
    overNumber: currentOverNum,
    partnership: { runs: partnershipRuns, balls: partnershipBalls },
    lastWicket,
    currentRunRate,
    requiredRate,
    runsNeeded,
    ballsRemaining,
    chaseText,
  };
}

function emptyCardBatter(name, status = 'yet to bat') {
  return { name, status, dismissal: '', runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0 };
}

/**
 * Pure scorecard builder over balls of the current game.
 * Returns one innings object per innings played, verified against ball.score totals.
 */
export function buildScorecard(gameBalls, { teams = [] } = {}) {
  if (!gameBalls || !gameBalls.length) return null;

  const game = gameBalls[0].cycle ?? 1;
  const byInnings = new Map();
  for (const b of gameBalls) {
    const inn = b.innings ?? 1;
    if (!byInnings.has(inn)) byInnings.set(inn, []);
    byInnings.get(inn).push(b);
  }

  const inningsList = [];
  for (const inn of [...byInnings.keys()].sort((a, b) => a - b)) {
    const balls = byInnings.get(inn);
    const last = balls.at(-1);
    const battingTeam = last.battingTeam;
    const bowlingTeam = last.bowlingTeam;

    const battingOrder = [];
    const batters = new Map();
    const ensureBatter = (name) => {
      if (!name) return null;
      if (!batters.has(name)) {
        batters.set(name, emptyCardBatter(name, 'not out'));
        battingOrder.push(name);
      }
      return batters.get(name);
    };

    const bowlerOrder = [];
    const bowlers = new Map();
    const ensureBowler = (name) => {
      if (!name) return null;
      if (!bowlers.has(name)) {
        bowlers.set(name, {
          name,
          legalBalls: 0,
          maidens: 0,
          runs: 0,
          wickets: 0,
          wides: 0,
          noBalls: 0,
        });
        bowlerOrder.push(name);
      }
      return bowlers.get(name);
    };

    const extras = { total: 0, wides: 0, noBalls: 0 };
    const fallOfWickets = [];
    const partnerships = [];
    let currentPart = null;
    let overRuns = 0;
    let overLegal = 0;
    let totalRuns = 0;
    let totalWickets = 0;
    let totalLegalBalls = 0;

    for (const b of balls) {
      const isLegal = b.isLegal !== undefined ? b.isLegal : !b.extraType;
      const isWide = b.extraType === 'wide';
      const isNoBall = b.extraType === 'noball';

      const bat = ensureBatter(b.batter);
      ensureBatter(b.nonStriker);
      const bowl = ensureBowler(b.bowler);

      if (!currentPart) {
        currentPart = {
          batter1: b.batter,
          batter2: b.nonStriker,
          runs: 0,
          balls: 0,
          wicketNumber: null,
        };
      }

      if (bat) {
        bat.runs += b.runsBatter;
        if (!isWide) bat.balls += 1;
        if (b.runsBatter === 4) bat.fours += 1;
        if (b.runsBatter === 6) bat.sixes += 1;
      }

      if (bowl) {
        bowl.runs += b.totalRuns;
        if (isLegal) bowl.legalBalls += 1;
        if (b.wicket) bowl.wickets += 1;
        if (isWide) bowl.wides += 1;
        if (isNoBall) bowl.noBalls += 1;
      }

      extras.total += b.extras;
      if (isWide) extras.wides += b.extras;
      if (isNoBall) extras.noBalls += b.extras;

      totalRuns += b.totalRuns;
      if (isLegal) {
        totalLegalBalls += 1;
        overLegal += 1;
      }
      overRuns += b.totalRuns;

      currentPart.runs += b.totalRuns;
      if (!isWide) currentPart.balls += 1;

      if (b.wicket) {
        totalWickets += 1;
        if (bat) {
          bat.status = 'out';
          bat.dismissal = b.bowler ? `b ${b.bowler}` : 'out';
        }
        fallOfWickets.push({
          wicket: totalWickets,
          runs: totalRuns,
          over: b.label,
          batter: b.batter,
        });
        currentPart.wicketNumber = totalWickets;
        partnerships.push(currentPart);
        currentPart = null;
      }

      if (isLegal && overLegal === 6) {
        if (bowl && overRuns === 0) bowl.maidens += 1;
        overRuns = 0;
        overLegal = 0;
      }
    }

    if (currentPart) partnerships.push(currentPart);

    const batting = battingOrder.map((name) => {
      const b = batters.get(name);
      return {
        ...b,
        strikeRate: strikeRate(b.runs, b.balls),
      };
    });

    const bowling = bowlerOrder.map((name) => {
      const bw = bowlers.get(name);
      return {
        name: bw.name,
        overs: formatOvers(bw.legalBalls),
        maidens: bw.maidens,
        runs: bw.runs,
        wickets: bw.wickets,
        economy: runRate(bw.runs, bw.legalBalls),
        wides: bw.wides,
        noBalls: bw.noBalls,
      };
    });

    const teamRoster = Array.isArray(teams)
      ? teams.find((t) => (typeof t === 'object' ? t.name === battingTeam : false))?.players ?? []
      : [];
    const yetToBat = teamRoster.filter((p) => !batters.has(p));

    inningsList.push({
      innings: inn,
      battingTeam,
      bowlingTeam,
      batting,
      bowling,
      extras,
      total: {
        runs: totalRuns,
        wickets: totalWickets,
        legalBalls: totalLegalBalls,
        overs: formatOvers(totalLegalBalls),
        runRate: runRate(totalRuns, totalLegalBalls),
        target: last.score?.target ?? null,
      },
      fallOfWickets,
      partnerships,
      yetToBat,
    });
  }

  return { game, innings: inningsList };
}

/**
 * Pure per-over runs, wickets, and cumulative worm progression for the current game.
 * Contains strictly factual ball aggregates (no win probability).
 */
export function buildGraphData(gameBalls, { maxOvers = 20 } = {}) {
  if (!gameBalls || !gameBalls.length) return { game: null, oversPerInnings: maxOvers, innings: [] };
  const game = gameBalls[0].cycle ?? 1;
  const byInnings = new Map();
  for (const b of gameBalls) {
    const inn = b.innings ?? 1;
    if (!byInnings.has(inn)) byInnings.set(inn, { innings: inn, team: b.battingTeam, overMap: new Map() });
    const entry = byInnings.get(inn);
    entry.team = b.battingTeam ?? entry.team;
    if (!entry.overMap.has(b.over)) {
      entry.overMap.set(b.over, { over: b.over, runs: 0, wickets: 0, cumulativeRuns: 0 });
    }
    const ov = entry.overMap.get(b.over);
    ov.runs += b.totalRuns ?? 0;
    if (b.wicket) ov.wickets += 1;
  }

  const innings = [...byInnings.values()]
    .sort((a, b) => a.innings - b.innings)
    .map((entry) => {
      let running = 0;
      const overs = [...entry.overMap.values()]
        .sort((a, b) => a.over - b.over)
        .map((ov) => {
          running += ov.runs;
          return { ...ov, cumulativeRuns: running };
        });
      return { innings: entry.innings, team: entry.team, overs };
    });

  return { game, oversPerInnings: maxOvers, innings };
}
