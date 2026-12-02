/**
 * Progress maths shared by the server (leaderboard, /sessions/progress) and the browser
 * (dashboard, sessions page). Pure functions only — no Node or DOM APIs — so both sides
 * compute exactly the same numbers.
 *
 * Honesty rules: a score only exists when a real, completed interview produced it.
 * "No data yet" is `null`, never a made-up default such as 80 or 82.
 */

const clampPct = (n) => Math.max(0, Math.min(100, n));

export function toScore(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(clampPct(n)) : null;
}

const clip = (value, max) => String(value ?? '').trim().slice(0, max);

/** A session counts toward readiness/leaderboard only when an interview was really completed. */
export function isCompletedInterview(session) {
  return Boolean(session && session.interviewDone && toScore(session.interviewScore) !== null);
}

/**
 * Recency-weighted average of the most recent scores (newest first). The newest result
 * counts the most, so improvement shows up quickly but a single lucky run cannot dominate.
 * @param {number[]} scoresNewestFirst
 * @returns {number|null}
 */
export function recencyWeightedAverage(scoresNewestFirst, window = 5) {
  const scores = (scoresNewestFirst || []).map(toScore).filter((s) => s !== null).slice(0, window);
  if (scores.length === 0) return null;
  let weighted = 0;
  let totalWeight = 0;
  scores.forEach((score, index) => {
    const weight = window - index; // newest = window, then window-1, …
    weighted += score * weight;
    totalWeight += weight;
  });
  return Math.round(weighted / totalWeight);
}

export function readinessTier(score) {
  if (score === null || score === undefined) return 'Not assessed';
  if (score >= 80) return 'Offer Ready';
  if (score >= 65) return 'Competitive';
  if (score >= 40) return 'Developing';
  return 'Needs Practice';
}

const dayKey = (iso) => {
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null;
};

/**
 * Consecutive practice days ending today (or yesterday, so the streak does not drop to 0
 * before the user has had a chance to practise today).
 */
export function practiceStreak(isoDates, now = Date.now()) {
  const days = new Set((isoDates || []).map(dayKey).filter(Boolean));
  if (days.size === 0) return 0;
  const DAY = 24 * 60 * 60 * 1000;
  let cursor = new Date(now).setUTCHours(0, 0, 0, 0);
  if (!days.has(new Date(cursor).toISOString().slice(0, 10))) cursor -= DAY;
  let streak = 0;
  while (days.has(new Date(cursor).toISOString().slice(0, 10))) {
    streak += 1;
    cursor -= DAY;
  }
  return streak;
}

const sortNewestFirst = (sessions) =>
  [...sessions].sort((a, b) =>
    String(b.completedAt || b.date || '').localeCompare(String(a.completedAt || a.date || ''))
  );

/**
 * @param {object[]} sessions  session records as saved by the app
 * @returns {null | {sessionsCompleted:number, readinessScore:number, latestScore:number, bestScore:number, streak:number, lastPracticeDate:string, tier:string}}
 */
export function computeProgress(sessions, now = Date.now()) {
  const completed = sortNewestFirst((sessions || []).filter(isCompletedInterview));
  if (completed.length === 0) return null;
  const scores = completed.map((s) => toScore(s.interviewScore));
  const readinessScore = recencyWeightedAverage(scores);
  return {
    sessionsCompleted: completed.length,
    readinessScore,
    latestScore: scores[0],
    bestScore: Math.max(...scores),
    streak: practiceStreak(completed.map((s) => s.completedAt || s.date), now),
    lastPracticeDate: completed[0].completedAt || completed[0].date || null,
    tier: readinessTier(readinessScore)
  };
}

/** "Alex Morgan" -> "Alex M." — only a first name and an initial are ever shown to others. */
export function publicDisplayName(name) {
  const parts = clip(name, 100).split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Candidate';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

/**
 * The public leaderboard row for one account, or `null` when the account should not be
 * listed (opted out, or no completed interview yet).
 */
export function buildLeaderboardRow({ userId, name, sessions, settings }, now = Date.now()) {
  if (settings && settings.leaderboardVisible === false) return null;
  const list = Array.isArray(sessions) ? sessions : [];
  const progress = computeProgress(list, now);
  if (!progress) return null;
  const completed = sortNewestFirst(list.filter(isCompletedInterview));
  const latest = completed[0];
  // How the ranked interviews were scored: 'ai' (Gemini rubric), 'estimate' (offline keyword/length
  // estimate, used when the AI service was unavailable) or 'mixed'. Shown next to the score so an
  // estimate is never presented as an AI assessment.
  const estimates = completed.filter((s) => s.scoreBasis === 'offline-estimate').length;
  const basis = estimates === 0 ? 'ai' : estimates === completed.length ? 'estimate' : 'mixed';
  return {
    userId,
    name: publicDisplayName(name),
    role: clip(latest.targetRole, 80) || 'Not specified',
    company: clip(latest.company, 80) || 'Not specified',
    score: progress.readinessScore,
    basis,
    sessions: progress.sessionsCompleted,
    streak: progress.streak
  };
}

/** Whitelists and bounds the fields of a session record coming from a client. */
export function sanitizeSessionRecord(input = {}) {
  const idOk = typeof input.id === 'string' && /^[A-Za-z0-9_.-]{1,80}$/.test(input.id);
  const id = idOk ? input.id : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const interviewScore = toScore(input.interviewScore);
  const interviewDone = Boolean(input.interviewDone) && interviewScore !== null;
  const asIso = (v) => (v && Number.isFinite(new Date(v).getTime()) ? new Date(v).toISOString() : null);
  return {
    id,
    date: asIso(input.date) || new Date().toISOString(),
    completedAt: interviewDone ? asIso(input.completedAt) || new Date().toISOString() : null,
    targetRole: clip(input.targetRole, 100),
    company: clip(input.company, 100),
    category: clip(input.category, 40),
    status: clip(input.status, 40) || 'Analyzed',
    score: toScore(input.score),
    missingSkills: Array.isArray(input.missingSkills) ? input.missingSkills.slice(0, 30).map((s) => clip(s, 60)) : [],
    interviewDone,
    interviewScore: interviewDone ? interviewScore : null,
    communicationScore: interviewDone ? toScore(input.communicationScore) : null,
    scoreBasis: input.scoreBasis === 'offline-estimate' ? 'offline-estimate' : input.scoreBasis === 'ai' ? 'ai' : ''
  };
}

// ---------------------------------------------------------------------------
// Turning an interview evaluation into the numbers the app tracks
// ---------------------------------------------------------------------------

/**
 * Communication score (0-100) measured from the "Clarity" criterion that every rubric
 * contains, summed across all questions. It is an independent measurement — NOT derived
 * from the overall score — so the dashboard's communication line can differ from it.
 * Returns null when no question carried a clarity criterion.
 */
export function communicationFromEvaluation(evaluation) {
  let earned = 0;
  let possible = 0;
  for (const q of evaluation?.questionEvaluations || []) {
    const clarity = (q.rubricBreakdown || []).find((c) => c.key === 'clarity');
    if (!clarity || !Number.isFinite(Number(clarity.maxScore)) || Number(clarity.maxScore) <= 0) continue;
    earned += Math.max(0, Math.min(Number(clarity.maxScore), Number(clarity.score) || 0));
    possible += Number(clarity.maxScore);
  }
  return possible > 0 ? Math.round((earned / possible) * 100) : null;
}

/** 0-10 evaluation score -> 0-100 interview score (null if the evaluation has no score). */
export function interviewScoreFromEvaluation(evaluation) {
  const n = Number(evaluation?.overallScore);
  return Number.isFinite(n) ? toScore(n * 10) : null;
}

/**
 * Per-skill proficiency from evaluated questions: average score (0-100) and when it was last tested.
 * @param {object[]} evaluations stored evaluation records ({date, questionEvaluations:[{skill, score}]})
 */
export function skillProficiency(evaluations) {
  const map = new Map();
  for (const ev of evaluations || []) {
    for (const q of ev.questionEvaluations || []) {
      const skill = String(q.skill || '').trim();
      if (!skill || (q.assessed === false && q.score === 0 && !q.answer)) continue;
      const entry = map.get(skill.toLowerCase()) || { skill, total: 0, count: 0, last: null };
      entry.total += (Number(q.score) || 0) * 10;
      entry.count += 1;
      if (!entry.last || String(ev.date) > String(entry.last)) entry.last = ev.date;
      map.set(skill.toLowerCase(), entry);
    }
  }
  return [...map.values()].map((e) => ({ skill: e.skill, pct: Math.round(e.total / e.count), tests: e.count, lastTested: e.last }));
}
