import React, { useState } from 'react';
import { computeProgress, readinessTier, isCompletedInterview, skillProficiency } from '../services/progressService.js';
import {
  FileText,
  Award,
  TrendingUp,
  Plus,
  ChevronRight,
  BarChart2,
  Calendar,
  PlayCircle,
  BookOpen,
  X
} from 'lucide-react';

// ── Skill Heatmap ─────────────────────────────────────────────
// Colours come from answers you actually gave. Topics you have not been tested on stay grey.
const HEATMAP_TOPICS = [
  'React', 'Node.js', 'System Design', 'Algorithms',
  'SQL', 'TypeScript', 'AWS', 'Docker',
  'Caching', 'Databases', 'APIs', 'Testing'
];

function proficiencyColor(pct) {
  if (pct === null) return { bg: 'bg-slate-800', border: 'border-slate-700', label: 'Not tested yet' };
  if (pct < 40)  return { bg: 'bg-red-500/70',    border: 'border-red-500/40',    label: 'Needs Work' };
  if (pct < 60)  return { bg: 'bg-orange-500/70',  border: 'border-orange-500/40', label: 'Developing' };
  if (pct < 75)  return { bg: 'bg-yellow-500/70',  border: 'border-yellow-500/40', label: 'Fair' };
  if (pct < 90)  return { bg: 'bg-green-500/70',   border: 'border-green-500/40',  label: 'Good' };
  return             { bg: 'bg-emerald-500/70', border: 'border-emerald-500/40', label: 'Strong' };
}

const daysAgo = (iso) => {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.round((Date.now() - t) / 86400000));
};

function SkillHeatmap({ evaluations = [], onPractice }) {
  const [modalTopic, setModalTopic] = useState(null);
  const measured = skillProficiency(evaluations);
  const lookup = (topic) => {
    const t = topic.toLowerCase();
    const hits = measured.filter((m) => m.skill.toLowerCase().includes(t) || t.includes(m.skill.toLowerCase()));
    if (hits.length === 0) return null;
    const tests = hits.reduce((n, h) => n + h.tests, 0);
    const pct = Math.round(hits.reduce((sum, h) => sum + h.pct * h.tests, 0) / tests);
    const last = hits.map((h) => h.lastTested).sort().pop();
    return { pct, days: daysAgo(last), tests };
  };
  // Skills you were tested on that are not in the default grid get their own tile.
  const known = new Set(HEATMAP_TOPICS.map((t) => t.toLowerCase()));
  const extra = measured
    .filter((m) => ![...known].some((k) => m.skill.toLowerCase().includes(k) || k.includes(m.skill.toLowerCase())))
    .slice(0, 6)
    .map((m) => m.skill);
  const topics = [...HEATMAP_TOPICS, ...extra];

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
      <h3 className="text-sm font-bold text-white flex items-center gap-2">
        <BarChart2 className="w-4 h-4 text-purple-400" />
        Skill Proficiency Heatmap
      </h3>
      {measured.length === 0 && (
        <p className="text-xs text-slate-500">
          Nothing measured yet. Complete an interview and the topics you were asked about will colour in based on your scores.
        </p>
      )}
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
        {topics.map((topic) => {
          const info = lookup(topic);
          const pct = info ? info.pct : null;
          const { bg, border, label } = proficiencyColor(pct);
          return (
            <button
              key={topic}
              title={info ? `${topic}: ${pct}% — ${label}\nLast tested: ${info.days ?? '?'} day(s) ago` : `${topic}: not tested yet`}
              onClick={() => setModalTopic({ topic, pct, days: info?.days ?? null, label, tests: info?.tests || 0 })}
              className={`relative group ${bg} border ${border} rounded-xl p-2 text-center transition hover:scale-105 hover:brightness-125`}
            >
              <p className="text-[9px] font-semibold text-white leading-tight truncate">{topic}</p>
              <p className="text-[8px] text-white/70 mt-0.5">{pct === null ? '—' : `${pct}%`}</p>
            </button>
          );
        })}
      </div>
      {/* Legend */}
      <div className="flex items-center gap-3 text-[9px] text-slate-500 flex-wrap">
        {[['Not tested','bg-slate-800'],['<40%','bg-red-500/70'],['40-60%','bg-orange-500/70'],['60-75%','bg-yellow-500/70'],['75-90%','bg-green-500/70'],['90%+','bg-emerald-500/70']].map(([l,c])=>(
          <span key={l} className="flex items-center gap-1"><span className={`w-2.5 h-2.5 rounded ${c}`}/>{l}</span>
        ))}
      </div>

      {/* Practice Modal */}
      {modalTopic && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setModalTopic(null)}>
          <div role="dialog" aria-modal="true" className="bg-slate-900 border border-slate-700 rounded-2xl p-7 max-w-sm w-full mx-4 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-white font-bold text-lg">{modalTopic.topic}</h4>
              <button onClick={() => setModalTopic(null)} aria-label="Close" className="text-slate-500 hover:text-white transition"><X className="w-4 h-4"/></button>
            </div>
            <div className={`inline-block px-3 py-1 rounded-full text-xs font-semibold mb-4 ${proficiencyColor(modalTopic.pct).bg} text-white`}>
              {modalTopic.pct === null ? modalTopic.label : `${modalTopic.label} — ${modalTopic.pct}%`}
            </div>
            <p className="text-slate-400 text-sm mb-2">
              {modalTopic.pct === null
                ? 'You have not been asked about this topic in a scored interview yet.'
                : <>Based on {modalTopic.tests} scored answer{modalTopic.tests === 1 ? '' : 's'}, last tested <span className="text-indigo-400 font-semibold">{modalTopic.days === 0 ? 'today' : `${modalTopic.days} day(s) ago`}</span>.</>}
            </p>
            {modalTopic.pct !== null && (
              <div className="h-2 bg-slate-800 rounded-full overflow-hidden mb-5">
                <div className={`h-full rounded-full ${proficiencyColor(modalTopic.pct).bg}`} style={{ width: `${modalTopic.pct}%` }} />
              </div>
            )}
            <button
              onClick={() => { setModalTopic(null); onPractice && onPractice(modalTopic.topic); }}
              className="w-full py-2.5 mt-3 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-xl transition"
            >
              Start Focused Practice →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Readiness Gauge ───────────────────────────────────────────
// `score` is null until at least one interview has been completed and scored.
function ReadinessGauge({ score = null, interviews = 0 }) {
  const hasScore = score !== null && score !== undefined;
  const clamp = hasScore ? Math.max(0, Math.min(100, score)) : 0;
  const r = 70;
  const cx = 90;
  const cy = 90;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const startX = cx + r * Math.cos(toRad(180));
  const startY = cy + r * Math.sin(toRad(180));
  const endAngleDeg = 180 - (clamp / 100) * 180;
  const endX = cx + r * Math.cos(toRad(endAngleDeg));
  const endY = cy + r * Math.sin(toRad(endAngleDeg));
  const largeArc = clamp > 50 ? 1 : 0;
  const colorStop = clamp < 40 ? '#ef4444' : clamp < 65 ? '#f97316' : clamp < 80 ? '#eab308' : '#22c55e';
  const tier = readinessTier(hasScore ? clamp : null);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col items-center">
      <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
        <Award className="w-4 h-4 text-amber-400" />
        Interview Readiness Score
      </h3>
      <svg width="180" height="100" viewBox="0 0 180 100" role="img" aria-label={hasScore ? `Readiness ${clamp} percent, ${tier}` : 'Readiness not assessed yet'}>
        <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`} fill="none" stroke="#1e293b" strokeWidth="12" strokeLinecap="round" />
        {hasScore && clamp > 0 && (
          <path d={`M ${startX} ${startY} A ${r} ${r} 0 ${largeArc} 1 ${endX} ${endY}`} fill="none" stroke={colorStop} strokeWidth="12" strokeLinecap="round" />
        )}
        <text x={cx} y={cy - 4} textAnchor="middle" fill="white" fontSize={hasScore ? 22 : 18} fontWeight="bold">{hasScore ? `${clamp}%` : '—'}</text>
        <text x={cx} y={cy + 14} textAnchor="middle" fill="#94a3b8" fontSize="8">{tier}</text>
      </svg>
      <div className="flex justify-between w-full mt-1 px-2 text-[9px] text-slate-600">
        <span>0</span><span>50</span><span>100</span>
      </div>
      <p className="text-[11px] text-slate-500 text-center mt-3 leading-snug">
        {hasScore
          ? `Recency-weighted average of your last ${Math.min(5, interviews)} scored interview${Math.min(5, interviews) === 1 ? '' : 's'}.`
          : 'Complete and score an interview to get your readiness. It is never estimated for you.'}
      </p>
    </div>
  );
}

// ── Progress Chart ────────────────────────────────────────────
// One point per completed, scored interview. "Communication" is the Clarity criterion measured
// from your answers; it is a separate measurement, not a function of the overall score.
function ProgressChart({ sessions }) {
  const points = sessions
    .filter(isCompletedInterview)
    .sort((a, b) => String(a.completedAt || a.date).localeCompare(String(b.completedAt || b.date)))
    .slice(-7)
    .map((s) => ({
      label: new Date(s.completedAt || s.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      overall: s.interviewScore,
      comm: Number.isFinite(Number(s.communicationScore)) && s.communicationScore !== null ? s.communicationScore : null
    }));

  const W = 320, H = 120, PL = 28, PR = 8, PT = 10, PB = 24;
  const innerW = W - PL - PR;
  const innerH = H - PT - PB;
  const n = points.length;
  const xPos = (i) => PL + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const yPos = (v) => PT + innerH - (v / 100) * innerH;
  const line = (key) => points.map((d, i) => (d[key] === null ? null : `${xPos(i)},${yPos(d[key])}`)).filter(Boolean).join(' ');

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-indigo-400" />
          Interview Progress
        </h3>
        <div className="flex items-center gap-3 text-[10px]">
          <span className="flex items-center gap-1 text-indigo-400"><span className="w-3 h-0.5 bg-indigo-400 rounded inline-block"/>Overall</span>
          <span className="flex items-center gap-1 text-purple-400"><span className="w-3 h-0.5 bg-purple-400 rounded inline-block"/>Communication (clarity)</span>
        </div>
      </div>

      {n === 0 ? (
        <div className="h-[120px] flex items-center justify-center text-center">
          <p className="text-xs text-slate-500 max-w-xs">No completed interviews yet. Finish an interview and generate its evaluation to start your progress line.</p>
        </div>
      ) : (
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} className="overflow-visible" role="img" aria-label="Overall and communication scores over your last interviews">
          {[0, 25, 50, 75, 100].map(v => (
            <g key={v}>
              <line x1={PL} x2={W - PR} y1={yPos(v)} y2={yPos(v)} stroke="#1e293b" strokeWidth="1" />
              <text x={PL - 4} y={yPos(v) + 3} textAnchor="end" fill="#475569" fontSize="7">{v}</text>
            </g>
          ))}
          {n > 1 && <polyline points={line('overall')} fill="none" stroke="#6366f1" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
          {n > 1 && line('comm') && <polyline points={line('comm')} fill="none" stroke="#a855f7" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray="4 2" />}
          {points.map((d, i) => (
            <g key={i}>
              <title>{`${d.label}: Overall ${d.overall}%${d.comm === null ? '' : `, Communication ${d.comm}%`}`}</title>
              <circle cx={xPos(i)} cy={yPos(d.overall)} r="3.5" fill="#6366f1" stroke="#0f172a" strokeWidth="1.5" />
              {d.comm !== null && <circle cx={xPos(i)} cy={yPos(d.comm)} r="3.5" fill="#a855f7" stroke="#0f172a" strokeWidth="1.5" />}
              <text x={xPos(i)} y={H - 4} textAnchor="middle" fill="#64748b" fontSize="7">{d.label}</text>
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}

const normalise = (v) => String(v || '').trim().toLowerCase();

export default function Dashboard({
  onNavigate,
  parseResult,
  sessions = [],
  evaluations = [],
  userName = '',
  onStartInterview,
  onOpenSession,
  onPracticeTopic
}) {
  const progress = computeProgress(sessions);
  const measured = skillProficiency(evaluations);
  const proficiencyOf = (skill) => {
    const key = normalise(skill);
    const hit = measured.find((m) => normalise(m.skill) === key);
    return hit ? hit.pct : null;
  };

  // Skills worth improving: real gaps from the latest analysis, else the weakest skills you were tested on.
  const analysedGaps = (parseResult?.deltaAnalysis?.missingSkills || sessions.find((s) => Array.isArray(s.missingSkills) && s.missingSkills.length)?.missingSkills || [])
    .filter(Boolean)
    .slice(0, 5);
  const weakestMeasured = [...measured].sort((a, b) => a.pct - b.pct).slice(0, 5).map((m) => m.skill);
  const gapSkills = analysedGaps.length ? analysedGaps : weakestMeasured;
  const gapSource = analysedGaps.length ? 'From your latest skill-gap analysis' : weakestMeasured.length ? 'Lowest-scoring skills from your interviews' : '';

  const startInterview = () => (onStartInterview ? onStartInterview() : onNavigate('interview'));
  const openSession = (session) => (onOpenSession ? onOpenSession(session) : onNavigate('sessions'));
  const practice = (topic) => (onPracticeTopic ? onPracticeTopic(topic) : onNavigate('interview'));

  const stats = [
    { label: 'Total Sessions', value: sessions.length, icon: FileText, textColor: 'text-indigo-400', bgColor: 'bg-indigo-500/10', borderColor: 'border-indigo-500/20' },
    { label: 'Analyses Done', value: sessions.filter((s) => s.status === 'Analyzed' || s.score !== null && s.score !== undefined).length, icon: BarChart2, textColor: 'text-emerald-400', bgColor: 'bg-emerald-500/10', borderColor: 'border-emerald-500/20' },
    { label: 'Interviews Done', value: progress ? progress.sessionsCompleted : 0, icon: Award, textColor: 'text-amber-400', bgColor: 'bg-amber-500/10', borderColor: 'border-amber-500/20' },
    { label: 'Practice Streak', value: progress ? `${progress.streak}d` : '0d', icon: TrendingUp, textColor: 'text-purple-400', bgColor: 'bg-purple-500/10', borderColor: 'border-purple-500/20' }
  ];

  const quickActions = [
    { step: '1', label: 'Upload Resume', desc: 'PDF or paste text', icon: FileText, page: 'upload', color: 'indigo' },
    { step: '2', label: 'AI Analysis', desc: 'Skill gap detection', icon: BarChart2, page: 'upload', color: 'emerald' },
    { step: '3', label: 'Practice Interview', desc: 'AI mock session', icon: PlayCircle, page: 'interview', color: 'amber' },
    { step: '4', label: 'Improve & Grow', desc: 'Curated study plan', icon: TrendingUp, page: 'upload', color: 'purple' }
  ];

  const actionColors = {
    indigo: { icon: 'text-indigo-400', bg: 'bg-indigo-500/10', border: 'border-indigo-500/20' },
    emerald: { icon: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
    amber: { icon: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20' },
    purple: { icon: 'text-purple-400', bg: 'bg-purple-500/10', border: 'border-purple-500/20' }
  };

  const firstName = String(userName || '').trim().split(/\s+/)[0];

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-6xl mx-auto p-4 sm:p-8 space-y-6">

        {/* ── Hero Card ── */}
        <div className="bg-gradient-to-br from-indigo-600 via-indigo-700 to-purple-800 rounded-2xl p-6 sm:p-8 shadow-2xl shadow-indigo-600/20 relative overflow-hidden">
          <div
            className="absolute right-0 top-0 w-80 h-80 opacity-10 pointer-events-none"
            style={{ background: 'radial-gradient(circle at 70% 30%, white, transparent 60%)' }}
          />
          <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <p className="text-indigo-200 text-xs font-semibold uppercase tracking-wider mb-2">
                {firstName ? `Welcome back, ${firstName}` : 'Welcome to'}
              </p>
              <h1 className="text-3xl font-bold text-white mb-3 leading-tight">
                Your AI-Powered<br />Interview Companion
              </h1>
              <p className="text-indigo-200 text-sm max-w-md leading-relaxed">
                Upload your resume, select a target role, get personalised gap analysis,
                curated study materials, and AI mock interviews.
              </p>
            </div>
            <button
              type="button"
              onClick={startInterview}
              className="flex items-center gap-2 bg-white text-indigo-700 font-bold px-6 py-3 rounded-xl hover:bg-indigo-50 transition shadow-lg text-sm flex-shrink-0"
            >
              <Plus className="w-4 h-4" />
              Start New Interview
            </button>
          </div>
        </div>

        {/* ── Analytics Row: Gauge + Progress ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <ReadinessGauge score={progress ? progress.readinessScore : null} interviews={progress ? progress.sessionsCompleted : 0} />
          <div className="lg:col-span-2">
            <ProgressChart sessions={sessions} />
          </div>
        </div>

        {/* ── Skill Heatmap ── */}
        <SkillHeatmap evaluations={evaluations} onPractice={practice} />

        {/* ── Quick Stats ── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {stats.map(({ label, value, icon: Icon, textColor, bgColor, borderColor }) => (
            <div key={label} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex items-center gap-4">
              <div className={`p-3 rounded-xl border ${bgColor} ${borderColor}`}>
                <Icon className={`w-5 h-5 ${textColor}`} />
              </div>
              <div>
                <p className="text-2xl font-bold text-white">{value}</p>
                <p className="text-xs text-slate-400 mt-0.5">{label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* ── Top Skills + Recent Sessions ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Top Skills to Improve */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-amber-400" />
                Top Skills to Improve
              </h3>
              <button type="button" onClick={() => onNavigate('upload')} className="text-[11px] text-indigo-400 hover:text-indigo-300 transition">
                View All →
              </button>
            </div>
            {gapSkills.length === 0 ? (
              <p className="text-xs text-slate-500 leading-relaxed">
                Nothing to show yet. Run a skill-gap analysis on your resume against a job description, or complete an interview.
              </p>
            ) : (
              <>
                <p className="text-[10px] text-slate-500">{gapSource}</p>
                <div className="space-y-4">
                  {gapSkills.map((skill) => {
                    const pct = proficiencyOf(skill);
                    return (
                      <div key={skill}>
                        <div className="flex justify-between items-center text-xs mb-1.5">
                          <span className="text-slate-300 font-medium">{skill}</span>
                          <span className="text-slate-500 font-mono">{pct === null ? 'not tested' : `${pct}%`}</span>
                        </div>
                        <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-indigo-600 to-indigo-400 rounded-full transition-all duration-700"
                            style={{ width: `${pct === null ? 0 : pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Recent Sessions table */}
          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-indigo-400" />
                Recent Sessions
              </h3>
              <button type="button" onClick={() => onNavigate('sessions')} className="text-[11px] text-indigo-400 hover:text-indigo-300 transition">
                View All →
              </button>
            </div>

            {sessions.length > 0 ? (
              <div className="overflow-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-slate-500 text-left">
                      <th className="pb-3 font-semibold pr-4">Date</th>
                      <th className="pb-3 font-semibold pr-4">Target Role</th>
                      <th className="pb-3 font-semibold pr-4">Company</th>
                      <th className="pb-3 font-semibold pr-4">Resume match</th>
                      <th className="pb-3 font-semibold pr-4">Interview</th>
                      <th className="pb-3 font-semibold"><span className="sr-only">Open</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.slice(0, 5).map((session, i) => (
                      <tr key={session.id || i} className="border-t border-slate-800/80">
                        <td className="py-3 text-slate-400 pr-4">{new Date(session.date).toLocaleDateString()}</td>
                        <td className="py-3 text-slate-200 font-medium pr-4">{session.targetRole || '—'}</td>
                        <td className="py-3 text-slate-400 pr-4">{session.company || '—'}</td>
                        <td className="py-3 font-mono text-slate-300 pr-4">{session.score !== null && session.score !== undefined ? `${session.score}%` : '—'}</td>
                        <td className="py-3 font-mono text-indigo-400 font-bold pr-4">
                          {isCompletedInterview(session) ? `${session.interviewScore}%` : <span className="text-slate-600 font-normal">not taken</span>}
                        </td>
                        <td className="py-3">
                          <button
                            type="button"
                            onClick={() => openSession(session)}
                            aria-label={`Open session for ${session.targetRole || 'this role'}`}
                            className="text-slate-500 hover:text-indigo-400 transition"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <div className="w-12 h-12 bg-slate-800 rounded-2xl flex items-center justify-center mb-3">
                  <BookOpen className="w-6 h-6 text-slate-600" />
                </div>
                <p className="text-slate-300 text-sm font-medium">No sessions yet</p>
                <p className="text-slate-500 text-xs mt-1">Upload your resume to get started</p>
                <button
                  type="button"
                  onClick={() => onNavigate('upload')}
                  className="mt-4 px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl transition"
                >
                  Start Now
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ── Quick Actions ── */}
        <div>
          <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-4">How it works</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {quickActions.map(({ step, label, desc, icon: Icon, page, color }) => {
              const c = actionColors[color];
              return (
                <button
                  type="button"
                  key={step}
                  onClick={() => onNavigate(page)}
                  className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-2xl p-5 text-left transition group"
                >
                  <div className={`w-10 h-10 rounded-xl ${c.bg} border ${c.border} flex items-center justify-center mb-3`}>
                    <Icon className={`w-5 h-5 ${c.icon}`} />
                  </div>
                  <p className="text-sm font-semibold text-white group-hover:text-indigo-300 transition">{label}</p>
                  <p className="text-xs text-slate-500 mt-1">{desc}</p>
                </button>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
}
