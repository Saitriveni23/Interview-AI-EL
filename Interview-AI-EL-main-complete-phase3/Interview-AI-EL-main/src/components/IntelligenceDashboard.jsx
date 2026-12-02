import React, { useMemo } from 'react';
import {
  Brain,
  Award,
  TrendingUp,
  Target,
  ArrowRight,
  BarChart2,
  CheckCircle,
  AlertTriangle,
  Zap,
  PlayCircle,
  ShieldCheck
} from 'lucide-react';
import {
  COMPETENCY_DIMENSIONS,
  calculateIntelligenceMetrics,
  getRadarPolygonPoints
} from '../services/interviewIntelligenceService.js';

const tone = (score) => (score >= 80 ? 'good' : score >= 65 ? 'ok' : 'low');
const TEXT_TONE = { good: 'text-emerald-400', ok: 'text-indigo-400', low: 'text-amber-400' };
const BAR_TONE = {
  good: 'bg-gradient-to-r from-emerald-500 to-teal-400',
  ok: 'bg-gradient-to-r from-indigo-500 to-indigo-400',
  low: 'bg-gradient-to-r from-amber-500 to-amber-400'
};

/**
 * Intelligence Radar.
 *
 * Everything here is measured from the signed-in account's own scored answers. A competency
 * nobody has answered a question for shows as "Not assessed" (never a default percentage),
 * the readiness gauge stays empty until an interview has been completed, and the timeline
 * lists only completed interviews.
 */
export default function IntelligenceDashboard({
  sessions = [],
  interviewEvaluations = [],
  resumeDefenseReport = null,
  deltaAnalysis = null,
  onStartTargetedPractice,
  onStartInterview,
  onNavigate
}) {
  const metrics = useMemo(
    () => calculateIntelligenceMetrics({ sessions, interviewEvaluations, resumeDefenseReport, deltaAnalysis }),
    [sessions, interviewEvaluations, resumeDefenseReport, deltaAnalysis]
  );

  const radarSize = 280;
  const center = radarSize / 2;
  const radius = 100;
  const polygonPoints = useMemo(
    () => getRadarPolygonPoints(metrics.competencies, center, center, radius),
    [metrics.competencies]
  );

  const assessedCount = COMPETENCY_DIMENSIONS.filter((d) => metrics.competencies[d.key] !== null).length;
  const hasReadiness = metrics.readinessScore !== null && metrics.readinessScore !== undefined;
  const startInterview = () => (onStartInterview ? onStartInterview() : onNavigate && onNavigate('interview'));

  const tierClass =
    metrics.readinessTier === 'Offer Ready'
      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
      : metrics.readinessTier === 'Competitive'
      ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
      : hasReadiness
      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
      : 'bg-slate-800 text-slate-400 border border-slate-700';

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-6xl mx-auto p-6 sm:p-8 space-y-6">

        {/* Header */}
        <div className="bg-gradient-to-br from-indigo-950 via-slate-900 to-purple-950 border border-indigo-500/30 rounded-2xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
          <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 flex items-center gap-1">
                  <Brain className="w-3.5 h-3.5 text-indigo-400" />
                  Intelligence Radar
                </span>
                <span className="text-slate-400 text-xs font-mono">• Measured from your answers</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                Interview Intelligence & Readiness Radar
              </h1>
              <p className="text-slate-300 text-xs sm:text-sm max-w-xl mt-2 leading-relaxed">
                Six competencies, each calculated only from questions you actually answered and had scored. Anything
                you have not been asked yet is shown as “Not assessed” instead of a guess.
              </p>
            </div>

            <div className="bg-slate-950/80 border border-indigo-500/40 rounded-2xl p-5 text-center flex-shrink-0 shadow-lg min-w-[170px]">
              <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">
                Interview Readiness
              </span>
              <div className="flex items-baseline justify-center gap-1">
                <span className={`text-4xl font-black font-mono ${hasReadiness ? 'text-emerald-400' : 'text-slate-600'}`}>
                  {hasReadiness ? metrics.readinessScore : '—'}
                </span>
                {hasReadiness && <span className="text-slate-500 text-sm font-semibold">/100</span>}
              </div>
              <span className={`inline-block mt-2 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${tierClass}`}>
                {hasReadiness ? metrics.readinessTier : 'Not assessed'}
              </span>
              <p className="text-[10px] text-slate-500 mt-2">
                {hasReadiness
                  ? `Across ${metrics.interviewsCompleted} completed interview${metrics.interviewsCompleted === 1 ? '' : 's'}`
                  : 'Complete an interview to get a score'}
              </p>
            </div>
          </div>
        </div>

        {/* Resume signals (kept separate from interview competencies) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Resume ↔ job match</span>
              <span className="text-[11px] text-slate-500">From your latest resume analysis</span>
            </div>
            {metrics.resumeMatch !== null ? (
              <span className={`text-2xl font-black font-mono ${TEXT_TONE[tone(metrics.resumeMatch)]}`}>{metrics.resumeMatch}%</span>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate && onNavigate('upload')}
                className="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 underline underline-offset-2"
              >
                Analyse a resume
              </button>
            )}
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" /> Resume credibility
              </span>
              <span className="text-[11px] text-slate-500">From your Resume Defense session</span>
            </div>
            {metrics.resumeCredibility !== null ? (
              <span className={`text-2xl font-black font-mono ${TEXT_TONE[tone(metrics.resumeCredibility)]}`}>{metrics.resumeCredibility}%</span>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate && onNavigate('defense')}
                className="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 underline underline-offset-2"
              >
                Defend your resume
              </button>
            )}
          </div>
        </div>

        {/* Radar + breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex flex-col items-center justify-between space-y-4">
            <div className="w-full flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                <Target className="w-4 h-4 text-indigo-400" />
                6-Dimension Skill Radar
              </h3>
              <span className="text-[11px] text-slate-500 font-mono">{assessedCount}/6 assessed</span>
            </div>

            <div className="relative flex items-center justify-center py-2">
              <svg width={radarSize} height={radarSize} className="overflow-visible" role="img" aria-label="Competency radar chart">
                {[0.25, 0.5, 0.75, 1.0].map((ring) => (
                  <circle
                    key={ring}
                    cx={center}
                    cy={center}
                    r={radius * ring}
                    fill="none"
                    stroke="#1e293b"
                    strokeWidth="1"
                    strokeDasharray={ring === 1.0 ? 'none' : '3,3'}
                  />
                ))}
                {COMPETENCY_DIMENSIONS.map((dim, i) => {
                  const angle = (Math.PI * 2 / COMPETENCY_DIMENSIONS.length) * i - Math.PI / 2;
                  const x = center + radius * Math.cos(angle);
                  const y = center + radius * Math.sin(angle);
                  const lx = center + (radius + 22) * Math.cos(angle);
                  const ly = center + (radius + 22) * Math.sin(angle);
                  return (
                    <g key={dim.key}>
                      <line x1={center} y1={center} x2={x} y2={y} stroke="#334155" strokeWidth="1" />
                      <text x={lx} y={ly} fill="#94a3b8" fontSize="9" textAnchor="middle" dominantBaseline="middle">
                        {dim.label.split(' ')[0]}
                      </text>
                    </g>
                  );
                })}

                {assessedCount > 0 && (
                  <polygon
                    points={polygonPoints}
                    fill="rgba(99, 102, 241, 0.25)"
                    stroke="#6366f1"
                    strokeWidth="2.5"
                    className="transition-all duration-700"
                  />
                )}

                {/* A dot only where a competency was actually measured */}
                {COMPETENCY_DIMENSIONS.map((dim, i) => {
                  if (metrics.competencies[dim.key] === null) return null;
                  const angle = (Math.PI * 2 / COMPETENCY_DIMENSIONS.length) * i - Math.PI / 2;
                  const r = radius * (metrics.competencies[dim.key] / 100);
                  return (
                    <circle
                      key={dim.key}
                      cx={center + r * Math.cos(angle)}
                      cy={center + r * Math.sin(angle)}
                      r="4"
                      fill="#818cf8"
                      stroke="#1e1b4b"
                      strokeWidth="1.5"
                    />
                  );
                })}
              </svg>
              {assessedCount === 0 && (
                <p className="absolute text-xs text-slate-500 text-center max-w-[150px]">
                  No scored answers yet. The radar fills in as you complete interviews.
                </p>
              )}
            </div>

            <p className="text-[11px] text-slate-500 text-center italic">
              Dots appear only for competencies you have been assessed on.
            </p>
          </div>

          <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                <BarChart2 className="w-4 h-4 text-emerald-400" />
                Competency Breakdown & Performance
              </h3>
              <span className="text-[11px] text-slate-500 font-mono">Scale 0 - 100</span>
            </div>

            <div className="space-y-3.5">
              {COMPETENCY_DIMENSIONS.map((dim) => {
                const score = metrics.competencies[dim.key];
                const samples = metrics.samples?.[dim.key] || 0;
                const measured = score !== null && score !== undefined;
                return (
                  <div key={dim.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-3">
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-200">{dim.label}</span>
                        <span className="text-[10px] text-slate-500 ml-2 hidden sm:inline">{dim.description}</span>
                      </div>
                      {measured ? (
                        <span className={`font-mono font-bold flex-shrink-0 ${TEXT_TONE[tone(score)]}`}>
                          {score}%
                          <span className="ml-1.5 text-[10px] font-normal text-slate-500">
                            {samples} answer{samples === 1 ? '' : 's'}
                          </span>
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] text-slate-500 flex-shrink-0">Not assessed</span>
                      )}
                    </div>
                    <div className="h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                      {measured && (
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${BAR_TONE[tone(score)]}`}
                          style={{ width: `${score}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Strengths / weaknesses + drills */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <Award className="w-4 h-4 text-indigo-400" />
              Diagnosed Strengths & Focus Areas
            </h3>

            {assessedCount === 0 ? (
              <p className="text-xs text-slate-400 leading-relaxed bg-slate-950 border border-slate-800 rounded-xl p-4">
                Nothing has been diagnosed yet because no answers have been scored. Finish an interview and its
                evaluation will populate this section.
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="p-3.5 bg-emerald-950/20 border border-emerald-500/20 rounded-xl space-y-1.5">
                  <span className="font-bold text-emerald-400 flex items-center gap-1">
                    <CheckCircle className="w-3.5 h-3.5" />
                    Key Strengths (70%+):
                  </span>
                  {metrics.strengths.length === 0 ? (
                    <p className="text-slate-400">No competency has reached 70% yet — that is normal early on.</p>
                  ) : (
                    <ul className="space-y-1 text-slate-300">
                      {metrics.strengths.map((s) => (
                        <li key={s.key} className="flex justify-between">
                          <span>• {s.label}</span>
                          <strong className="text-emerald-400 font-mono">{s.score}%</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="p-3.5 bg-rose-950/20 border border-rose-500/20 rounded-xl space-y-1.5">
                  <span className="font-bold text-rose-400 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Focus Here (below 70%):
                  </span>
                  {metrics.weaknesses.length === 0 ? (
                    <p className="text-slate-400">Every assessed competency is at or above 70%.</p>
                  ) : (
                    <ul className="space-y-1 text-slate-300">
                      {metrics.weaknesses.map((w) => (
                        <li key={w.key} className="flex justify-between">
                          <span>• {w.label}</span>
                          <strong className="text-rose-400 font-mono">{w.score}%</strong>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {metrics.notAssessed.length > 0 && (
                  <p className="text-[11px] text-slate-500">
                    Not assessed yet: {metrics.notAssessed.map((n) => n.label).join(', ')}.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-400" />
                Targeted Practice
              </h3>
              <span className="text-[10px] text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 font-bold">
                Next steps
              </span>
            </div>

            <div className="space-y-2.5">
              {metrics.drills.map((drill) => (
                <div
                  key={drill.id}
                  className="p-3.5 bg-slate-950 border border-slate-800 hover:border-indigo-500/40 rounded-xl transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-white">{drill.title}</span>
                      <span className="text-[10px] text-slate-500 font-mono">• {drill.duration}</span>
                    </div>
                    <p className="text-[11px] text-slate-400">{drill.focus}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (onStartTargetedPractice) onStartTargetedPractice({ ...drill, label: drill.title });
                      else if (onNavigate) onNavigate('interview');
                    }}
                    className="flex-shrink-0 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-[11px] transition flex items-center gap-1 shadow-md shadow-indigo-600/20 self-start sm:self-auto"
                  >
                    <span>Start</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Timeline */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-indigo-400" />
              Completed Interviews Over Time
            </h3>
            <span className="text-[11px] text-slate-500 font-mono">
              {metrics.timeline.length} recorded
            </span>
          </div>

          {metrics.timeline.length === 0 ? (
            <div className="text-center py-6 space-y-3">
              <p className="text-sm text-slate-400">No completed interviews yet, so there is no history to chart.</p>
              <button
                type="button"
                onClick={startInterview}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition"
              >
                <PlayCircle className="w-4 h-4" /> Start an interview
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {metrics.timeline.map((entry, idx) => (
                <div key={entry.id || idx} className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-center space-y-1">
                  <span className="text-[10px] text-slate-500 font-mono block">{entry.date}</span>
                  <span className="text-xl font-bold font-mono text-indigo-400 block">{entry.score}%</span>
                  <span className="text-[11px] text-slate-400 truncate block">{entry.role}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
