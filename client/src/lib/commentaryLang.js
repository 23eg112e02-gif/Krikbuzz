import { readStorage, writeStorage } from './storage.js';

const LANG_KEY = 'krikbuzz-lang';
export const COMMENTARY_LANGUAGES = [
  { code: 'en', label: 'EN', aria: 'English commentary' },
  { code: 'te', label: 'తెలుగు', aria: 'Telugu commentary' },
  { code: 'hi', label: 'हिंदी', aria: 'Hindi commentary' },
];

export function readCommentaryLang() {
  const saved = readStorage(LANG_KEY, 'en');
  return COMMENTARY_LANGUAGES.some((l) => l.code === saved) ? saved : 'en';
}

export function writeCommentaryLang(lang) {
  const safe = COMMENTARY_LANGUAGES.some((l) => l.code === lang) ? lang : 'en';
  writeStorage(LANG_KEY, safe);
  return safe;
}

export function formatCommentaryLine(ball, lang = 'en') {
  const batter = ball.batter || 'Batter';
  const bowler = ball.bowler || 'Bowler';
  const seq = Number.isInteger(ball.seq) ? ball.seq : 0;
  const pick = (list) => list[Math.abs(seq) % list.length];

  if (lang === 'te') {
    if (ball.wicket) {
      return pick([
        `వికెట్! ${bowler} బౌలింగ్‌లో ${batter} అవుట్.`,
        `${batter} పెవిలియన్ బాట పట్టారు. ${bowler}కు వికెట్!`,
      ]);
    }
    if (ball.extraType === 'wide') return `${bowler} వైడ్ బంతి వేశారు, అదనంగా ${ball.totalRuns} పరుగు.`;
    if (ball.extraType === 'noball') return `${bowler} నో-బాల్ వేశారు, ${ball.totalRuns} పరుగులు వచ్చాయి.`;
    if (ball.runsBatter === 6) {
      return pick([
        `సిక్స్! ${batter}, ${bowler} బంతిని భారీ సిక్సర్ కొట్టారు.`,
        `అద్భుతమైన షాట్! ${batter} బ్యాట్ నుంచి సిక్స్.`,
      ]);
    }
    if (ball.runsBatter === 4) {
      return pick([
        `ఫోర్! ${batter} గ్యాప్‌లో బౌండరీ కొట్టారు.`,
        `${bowler} బంతిని ${batter} నాలుగు పరుగులకు పంపారు.`,
      ]);
    }
    if (ball.runsBatter === 0) return pick([`డాట్ బాల్. ${bowler} మంచి బంతి వేశారు.`, `పరుగు రాలేదు, ${bowler} కట్టుదిట్టంగా బౌలింగ్ చేస్తున్నారు.`]);
    return `${bowler} బౌలింగ్‌లో ${batter} ${ball.runsBatter} పరుగు${ball.runsBatter === 1 ? '' : 'లు'} తీశారు.`;
  }

  if (lang === 'hi') {
    if (ball.wicket) {
      return pick([
        `विकेट! ${bowler} ने ${batter} को आउट किया।`,
        `विकेट! ${batter} को वापस लौटना होगा, ${bowler} को सफलता!`,
      ]);
    }
    if (ball.extraType === 'wide') return `${bowler} की वाइड गेंद, ${ball.totalRuns} अतिरिक्त रन।`;
    if (ball.extraType === 'noball') return `${bowler} की नो-बॉल, कुल ${ball.totalRuns} रन जुड़े।`;
    if (ball.runsBatter === 6) {
      return pick([
        `छक्का! ${batter} ने ${bowler} की गेंद पर शानदार छक्का जड़ा।`,
        `बड़ा शॉट! ${batter} के बल्ले से छक्का।`,
      ]);
    }
    if (ball.runsBatter === 4) {
      return pick([
        `चौका! ${batter} ने ${bowler} की गेंद पर बेहतरीन चौका मारा।`,
        `गैप में शानदार शॉट, ${batter} को चार रन।`,
      ]);
    }
    if (ball.runsBatter === 0) return pick([`डॉट बॉल। ${bowler} की सधी हुई गेंद।`, `कोई रन नहीं, ${bowler} का बढ़िया ओवर।`]);
    return `${bowler} की गेंद पर ${batter} ने ${ball.runsBatter} रन लिए।`;
  }

  // English uses the server's grounded live/template commentary when present.
  const existing = ball.liveCommentary?.text || ball.commentary?.text;
  if (existing) return existing;
  if (ball.wicket) return `OUT! ${bowler} removes ${batter}.`;
  if (ball.extraType === 'wide') return `Wide from ${bowler}, ${ball.totalRuns} extra run.`;
  if (ball.extraType === 'noball') return `No-ball from ${bowler}; ${ball.totalRuns} added.`;
  if (ball.runsBatter === 6) return `SIX! ${batter} launches ${bowler} into the stands.`;
  if (ball.runsBatter === 4) return `FOUR! ${batter} finds the gap off ${bowler}.`;
  if (ball.runsBatter === 0) return `Dot ball. ${bowler} keeps ${batter} quiet.`;
  return `${batter} takes ${ball.runsBatter} off ${bowler}.`;
}
