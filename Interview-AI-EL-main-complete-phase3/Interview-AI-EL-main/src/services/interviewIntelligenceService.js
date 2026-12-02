import { computeProgress, isCompletedInterview, readinessTier } from './progressService.js';

export const COMPETENCY_DIMENSIONS = [
  { key: 'technical', label: 'Technical Knowledge', icon: 'Code', description: 'Understanding of core languages, runtimes, and frameworks' },
  { key: 'communication', label: 'Communication & Clarity', icon: 'MessageSquare', description: 'Concise, structured delivery and articulation of ideas' },
  { key: 'problemSolving', label: 'Problem Solving & Logic', icon: 'Brain', description: 'Deconstructing ambiguity and structured analytical thought' },
  { key: 'coding', label: 'Coding & Algorithms', icon: 'Terminal', description: 'Algorithmic efficiency, clean code, and data structures' },
  { key: 'systemDesign', label: 'System Design & Scale', icon: 'Layers', description: 'Distributed systems, database tradeoffs, and resilience' },
  { key: 'behavioral', label: 'Behavioral & Leadership', icon: 'Award', description: 'STAR alignment, conflict resolution, and personal ownership' }
];

const CODING_PATTERN = /algorithm|data structure|complexity|big[- ]?o|sorting|array|linked list|tree|graph|dynamic programming|recursion|hash ?map|coding|leetcode/i;

const toPct = (score10) => Math.round(Math.max(0, Math.min(10, Number(score10) || 0)) * 10);

const average = (values) => (values.length ? Math.round(values.reduce((n, v) => n + v, 0) / values.length) : null);

/** A question counts as evidence only if it was actually answered and scored. */
function answeredQuestions(evaluations) {
  const out = [];
  for (const ev of evaluations || []) {
    for (const q of ev.questionEvaluations || []) {
      if (!Number.isFinite(Number(q.score))) continue;
      if (q.assessed === false) continue;
      if (!String(q.answer || '').trim()) continue;
      out.push({ ...q, evaluationDate: ev.date });
    }
  }
  return out;
}

/**
 * Calculates competency metrics from what you really answered.
 *
 * Nothing is estimated: a competency with no scored answers is `null` ("not assessed"), the
 * readiness score is the recency-weighted average of your completed interviews (or `null`),
 * resume match and resume-defense credibility are reported on their own instead of being
 * blended into interview competencies, and the timeline contains only completed interviews.
 */
export function calculateIntelligenceMetrics({
  sessions = [],
  interviewEvaluations = [],
  resumeDefenseReport = null,
  deltaAnalysis = null
} = {}) {
  const questions = answeredQuestions(interviewEvaluations);
  const byCategory = (...cats) => questions.filter((q) => cats.includes(q.category));

  const technicalQs = byCategory('Technical');
  const clarity = [];
  for (const q of questions) {
    const c = (q.rubricBreakdown || []).find((x) => x.key === 'clarity' && Number(x.maxScore) > 0);
    if (c) clarity.push((Math.max(0, Math.min(Number(c.maxScore), Number(c.score) || 0)) / Number(c.maxScore)) * 100);
  }
  const reasoning = [];
  for (const q of questions) {
    const r = (q.rubricBreakdown || []).find((x) => ['reasoning', 'decisions', 'scalability'].includes(x.key) && Number(x.maxScore) > 0);
    if (r) reasoning.push((Math.max(0, Math.min(Number(r.maxScore), Number(r.score) || 0)) / Number(r.maxScore)) * 100);
  }

  const samples = {
    technical: technicalQs.length,
    communication: clarity.length,
    problemSolving: reasoning.length,
    coding: technicalQs.filter((q) => CODING_PATTERN.test(`${q.skill} ${q.question}`)).length,
    systemDesign: byCategory('System Design').length,
    behavioral: byCategory('Behavioral', 'Situational', 'HR').length
  };

  const competencies = {
    technical: average(technicalQs.map((q) => toPct(q.score))),
    communication: average(clarity),
    problemSolving: average(reasoning),
    coding: average(technicalQs.filter((q) => CODING_PATTERN.test(`${q.skill} ${q.question}`)).map((q) => toPct(q.score))),
    systemDesign: average(byCategory('System Design').map((q) => toPct(q.score))),
    behavioral: average(byCategory('Behavioral', 'Situational', 'HR').map((q) => toPct(q.score)))
  };

  const assessed = Object.entries(competencies).filter(([, v]) => v !== null);
  const labelOf = (k) => COMPETENCY_DIMENSIONS.find((d) => d.key === k)?.label || k;
  const ranked = assessed.sort((a, b) => b[1] - a[1]);
  const strengths = ranked.filter(([, v]) => v >= 70).slice(0, 3).map(([key, score]) => ({ key, label: labelOf(key), score }));
  const weaknesses = [...ranked].reverse().filter(([, v]) => v < 70).slice(0, 3).map(([key, score]) => ({ key, label: labelOf(key), score }));
  const notAssessed = Object.keys(competencies).filter((k) => competencies[k] === null).map((k) => ({ key: k, label: labelOf(k) }));

  const progress = computeProgress(sessions);
  const readinessScore = progress ? progress.readinessScore : null;

  const timeline = sessions
    .filter(isCompletedInterview)
    .sort((a, b) => String(a.completedAt || a.date).localeCompare(String(b.completedAt || b.date)))
    .slice(-7)
    .map((s, idx) => ({
      id: s.id || `sess_${idx}`,
      date: new Date(s.completedAt || s.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      score: s.interviewScore,
      role: s.targetRole || 'Practice interview'
    }));

  const rawCredibility = resumeDefenseReport?.overallCredibilityScore;
  const credibility = rawCredibility === null || rawCredibility === undefined || rawCredibility === '' ? NaN : Number(rawCredibility);
  const rawMatch = deltaAnalysis?.matchPercentage;
  const match = rawMatch === null || rawMatch === undefined || rawMatch === '' ? NaN : Number(rawMatch);

  return {
    competencies,
    samples,
    readinessScore,
    readinessTier: readinessTier(readinessScore),
    strengths,
    weaknesses,
    notAssessed,
    timeline,
    resumeMatch: Number.isFinite(match) ? Math.round(match) : null,
    resumeCredibility: Number.isFinite(credibility) ? Math.round(credibility) : null,
    drills: generateTargetedPracticeDrills(weaknesses, deltaAnalysis?.missingSkills || [], { hasData: assessed.length > 0 }),
    interviewsCompleted: progress ? progress.sessionsCompleted : 0,
    lastUpdated: new Date().toISOString()
  };
}

/**
 * Generates actionable targeted training drills based on weak competencies.
 */
export function generateTargetedPracticeDrills(weaknesses = [], missingSkills = [], { hasData = true } = {}) {
  const drills = [];
  const weakKeys = new Set(weaknesses.map(w => w.key));

  if (weakKeys.has('systemDesign')) {
    drills.push({
      id: 'drill_sd_1',
      title: 'Distributed Caching & Invalidation Drill',
      competency: 'System Design & Scale',
      duration: '8 mins',
      focus: 'Explain write-through vs write-back caching and Thundering Herd mitigation.',
      actionType: 'interview',
      presetType: 'System Design'
    });
  }

  if (weakKeys.has('behavioral') || weakKeys.has('communication')) {
    drills.push({
      id: 'drill_beh_1',
      title: 'STAR Method Conflict Resolution Rehearsal',
      competency: 'Behavioral & Leadership',
      duration: '5 mins',
      focus: 'Frame a technical disagreement with clear Situation, Task, Action, and Quantifiable Result.',
      actionType: 'interview',
      presetType: 'Behavioral'
    });
  }

  if (weakKeys.has('coding')) {
    drills.push({
      id: 'drill_coding_1',
      title: 'Data Structures & Algorithmic Efficiency Drill',
      competency: 'Coding & Algorithms',
      duration: '7 mins',
      focus: 'Optimize time and space complexity with clean data structure selections.',
      actionType: 'interview',
      presetType: 'Technical'
    });
  }

  if (weakKeys.has('technical')) {
    drills.push({
      id: 'drill_tech_1',
      title: 'Core Runtime & API Performance Drill',
      competency: 'Technical Knowledge',
      duration: '6 mins',
      focus: 'Practice articulating failure modes and scaling limits in core frameworks.',
      actionType: 'interview',
      presetType: 'Technical'
    });
  }

  if (Array.isArray(missingSkills) && missingSkills.length > 0) {
    missingSkills.slice(0, 2).forEach((skill, idx) => {
      drills.push({
        id: `drill_gap_${idx}`,
        title: `Target Gap: ${skill} Deep Dive`,
        competency: 'Technical Knowledge',
        duration: '5 mins',
        focus: `Bridge resume requirement gap for ${skill} with targeted architectural questions.`,
        actionType: 'interview',
        presetType: 'Technical'
      });
    });
  }

  if (drills.length === 0) {
    drills.push(hasData ? {
      id: 'drill_maintain_1',
      title: 'Mixed practice to keep your edge',
      competency: 'All areas',
      duration: '10 mins',
      focus: 'Nothing is below the threshold. Keep practising across categories so scores stay current.',
      actionType: 'interview',
      presetType: 'All'
    } : {
      id: 'drill_baseline_1',
      title: 'Take your first scored interview',
      competency: 'All areas',
      duration: '10 mins',
      focus: 'Your competencies cannot be measured until you answer some questions. Complete one interview and generate its evaluation.',
      actionType: 'interview',
      presetType: 'All'
    });
  }

  return drills;
}

/**
 * Mathematical polar coordinate calculations for rendering clean SVG spider/radar charts.
 */
export function getRadarPolygonPoints(competencies, centerX, centerY, radius) {
  const keys = ['technical', 'communication', 'problemSolving', 'coding', 'systemDesign', 'behavioral'];
  const total = keys.length;
  const points = [];

  for (let i = 0; i < total; i++) {
    const angle = (Math.PI * 2 / total) * i - Math.PI / 2;
    const score = (Number.isFinite(competencies[keys[i]]) ? competencies[keys[i]] : 0) / 100;
    const r = radius * score;
    const x = centerX + r * Math.cos(angle);
    const y = centerY + r * Math.sin(angle);
    points.push(`${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`);
  }

  return points.join(' ');
}
