import React, { useState } from 'react';
import {
  FileText,
  Award,
  TrendingUp,
  Plus,
  ChevronRight,
  BarChart2,
  Calendar,
  Crosshair,
  CheckCircle,
  PlayCircle,
  BookOpen,
  X
} from 'lucide-react';

// ── Skill Heatmap ─────────────────────────────────────────────
const HEATMAP_TOPICS = [
  'React', 'Node.js', 'System Design', 'Algorithms',
  'SQL', 'TypeScript', 'AWS', 'Docker',
  'Caching', 'Databases', 'APIs', 'Testing'
];

function proficiencyColor(pct) {
  if (pct < 40)  return { bg: 'bg-red-500/70',    border: 'border-red-500/40',    label: 'Needs Work' };
  if (pct < 60)  return { bg: 'bg-orange-500/70',  border: 'border-orange-500/40', label: 'Developing' };
  if (pct < 75)  return { bg: 'bg-yellow-500/70',  border: 'border-yellow-500/40', label: 'Fair' };
  if (pct < 90)  return { bg: 'bg-green-500/70',   border: 'border-green-500/40',  label: 'Good' };
  return             { bg: 'bg-emerald-500/70', border: 'border-emerald-500/40', label: 'Expert' };
}

function SkillHeatmap({ onPractice }) {
  const [modalTopic, setModalTopic] = useState(null);
  // deterministic pseudo-proficiency per topic
  const topicPct = (t) => ((t.charCodeAt(0) * 7 + t.length * 13) % 71) + 20;
  const topicDays = (t) => ((t.charCodeAt(1) || 5) * 3) % 21 + 1;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
      <h3 className="text-sm font-bold text-white flex items-center gap-2">
        <BarChart2 className="w-4 h-4 text-purple-400" />
        Skill Proficiency Heatmap
      </h3>
      <div className="grid grid-cols-6 gap-2">
        {HEATMAP_TOPICS.map((topic) => {
          const pct = topicPct(topic);
          const days = topicDays(topic);
          const { bg, border, label } = proficiencyColor(pct);
          return (
            <button
              key={topic}
              title={`${topic}: ${pct}% — ${label}\nLast tested: ${days} days ago`}
              onClick={() => setModalTopic({ topic, pct, days, label })}
              className={`relative group ${bg} border ${border} rounded-xl p-2 text-center transition hover:scale-105 hover:brightness-125`}
            >
              <p className="text-[9px] font-semibold text-white leading-tight truncate">{topic}</p>
              <p className="text-[8px] text-white/70 mt-0.5">{pct}%</p>
              <span className="absolute -top-7 left-1/2 -translate-x-1/2 bg-slate-800 border border-slate-700 text-white text-[9px] px-2 py-1 rounded-lg opacity-0 group-hover:opacity-100 transition whitespace-nowrap z-10 pointer-events-none">
                Last tested: {days}d ago
              </span>
            </button>
          );
        })}
      </div>
      {/* Legend */}
      <div className="flex items-center gap-3 text-[9px] text-slate-500 flex-wrap">
        {[['<40%','bg-red-500/70'],['40-60%','bg-orange-500/70'],['60-75%','bg-yellow-500/70'],['75-90%','bg-green-500/70'],['90%+','bg-emerald-500/70']].map(([l,c])=>(
          <span key={l} className="flex items-center gap-1"><span className={`w-2.5 h-2.5 rounded ${c}`}/>{l}</span>
        ))}
      </div>

      {/* Practice Modal */}
      {modalTopic && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setModalTopic(null)}>
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-7 max-w-sm w-full mx-4 shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-white font-bold text-lg">{modalTopic.topic}</h4>
              <button onClick={() => setModalTopic(null)} className="text-slate-500 hover:text-white transition"><X className="w-4 h-4"/></button>
            </div>
            <div className={`inline-block px-3 py-1 rounded-full text-xs font-semibold mb-4 ${proficiencyColor(modalTopic.pct).bg} text-white`}>
              {modalTopic.label} — {modalTopic.pct}%
            </div>
            <p className="text-slate-400 text-sm mb-2">Last tested <span className="text-indigo-400 font-semibold">{modalTopic.days} days ago</span></p>
            <div className="h-2 bg-slate-800 rounded-full overflow-hidden mb-5">
              <div className={`h-full rounded-full ${proficiencyColor(modalTopic.pct).bg}`} style={{ width: `${modalTopic.pct}%` }} />
            </div>
            <button
              onClick={() => { setModalTopic(null); onPractice && onPractice(modalTopic.topic); }}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-xl transition"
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
function ReadinessGauge({ score = null }) {
  const valid = score !== null && score !== undefined && Number.isFinite(Number(score));
  const value = valid ? Math.max(0, Math.min(100, Number(score))) : 0;
  const angle = Math.PI - value / 100 * Math.PI;
  const x = 90 + 70 * Math.cos(angle), y = 90 - 70 * Math.sin(angle);
  const tier = value >= 80 ? 'Offer Ready' : value >= 60 ? 'Competitive' : 'Developing';
  return <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col items-center">
    <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2"><Award className="w-4 h-4 text-amber-400" />Interview Readiness Score</h3>
    <svg viewBox="0 0 180 112" className="w-full max-w-[220px] h-auto" role="img" aria-label={valid ? 'Interview readiness ' + value + ' percent' : 'No readiness score yet'}>
      <path d="M 20 90 A 70 70 0 0 0 160 90" fill="none" stroke="#1e293b" strokeWidth="12" strokeLinecap="round" />
      {valid && value > 0 && <path d={'M 20 90 A 70 70 0 0 0 ' + x + ' ' + y} fill="none" stroke={value >= 80 ? '#22c55e' : value >= 60 ? '#eab308' : '#f97316'} strokeWidth="12" strokeLinecap="round" />}
      <text x="90" y="70" textAnchor="middle" fill="white" fontSize="22" fontWeight="bold">{valid ? value + '%' : '—'}</text>
      <text x="90" y="86" textAnchor="middle" fill="#94a3b8" fontSize="8">{valid ? tier : 'Complete an interview to see your score'}</text>
      <text x="15" y="108" fill="#64748b" fontSize="8">0</text><text x="155" y="108" fill="#64748b" fontSize="8">100</text>
    </svg>
  </div>;
}

function WeeklyProgressChart({ sessions = [] }) {
  const points = [...sessions].filter(s => s.kind === 'interview' && s.status === 'Completed' && s.score != null && Number.isFinite(Number(s.score))).slice(0,7).reverse().map(s => ({ label:new Date(s.date).toLocaleDateString(undefined,{weekday:'short'}), score:Math.max(0,Math.min(100,Number(s.score))) }));
  return <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3">
    <div className="flex items-center justify-between"><h3 className="text-sm font-bold text-white flex items-center gap-2"><TrendingUp className="w-4 h-4 text-indigo-400" />Interview Progress</h3><span className="text-[10px] text-slate-400">Completed interviews only</span></div>
    {!points.length ? <div className="h-36 flex items-center justify-center text-center text-xs text-slate-500">Complete an interview to see your progress here.</div> :
      <svg viewBox="0 0 320 150" className="w-full h-auto" role="img" aria-label="Readiness scores from completed interviews">
        {[0,25,50,75,100].map(v => { const yy=12+(100-v)*1.05; return <g key={v}><line x1="30" x2="312" y1={yy} y2={yy} stroke="#1e293b"/><text x="25" y={yy+3} textAnchor="end" fill="#64748b" fontSize="8">{v}</text></g>; })}
        {points.length>1 && <polyline points={points.map((p,n)=>{const xx=34+n/(points.length-1)*274,yy=12+(100-p.score)*1.05;return xx+','+yy}).join(' ')} fill="none" stroke="#6366f1" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/>}
        {points.map((p,n)=>{const xx=points.length===1?171:34+n/(points.length-1)*274,yy=12+(100-p.score)*1.05;return <g key={n}><title>{p.label+': '+p.score+'%'}</title><circle cx={xx} cy={yy} r="4" fill="#6366f1" stroke="#0f172a" strokeWidth="1.5"/><text x={xx} y="137" textAnchor="middle" fill="#94a3b8" fontSize="8">{p.label}</text></g>})}
      </svg>}
  </div>;
}

export default function Dashboard({ onNavigate, parseResult, sessions = [] }) {
  const analyses=sessions.filter(s=>s.kind==='analysis');
  const interviews=sessions.filter(s=>s.kind==='interview'&&s.status==='Completed');
  const latest=analyses[0];
  const gaps=parseResult?.deltaAnalysis?.missingSkills?.length?parseResult.deltaAnalysis.missingSkills.slice(0,5):(latest?.missingSkills||[]).slice(0,5);
  const latestInterview=interviews.find(s=>s.score!=null&&Number.isFinite(Number(s.score)));
  const stats=[
    {label:'Total Sessions',value:analyses.length+interviews.length,icon:FileText,textColor:'text-indigo-400',bgColor:'bg-indigo-500/10',borderColor:'border-indigo-500/20'},
    {label:'Analyses Done',value:analyses.length,icon:BarChart2,textColor:'text-emerald-400',bgColor:'bg-emerald-500/10',borderColor:'border-emerald-500/20'},
    {label:'Interviews Done',value:interviews.length,icon:Award,textColor:'text-amber-400',bgColor:'bg-amber-500/10',borderColor:'border-amber-500/20'}
  ];
  const quickActions=[
    {step:'1',label:'Upload Resume',desc:'PDF or paste text',icon:FileText,page:'upload',color:'indigo'},
    {step:'2',label:'AI Analysis',desc:'Skill gap detection',icon:BarChart2,page:'upload',color:'emerald'},
    {step:'3',label:'Practice Interview',desc:'AI mock session',icon:PlayCircle,page:'interview',color:'amber'},
    {step:'4',label:'Improve & Grow',desc:'Curated study plan',icon:TrendingUp,page:'upload',color:'purple'}
  ];

  const actionColors = {
    indigo: { icon: 'text-indigo-400', bg: 'bg-indigo-500/10', border: 'border-indigo-500/20' },
    emerald: { icon: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20' },
    amber: { icon: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20' },
    purple: { icon: 'text-purple-400', bg: 'bg-purple-500/10', border: 'border-purple-500/20' },
  };

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-6xl mx-auto p-8 space-y-6">

        {/* ── Hero Card ── */}
        <div className="bg-gradient-to-br from-indigo-600 via-indigo-700 to-purple-800 rounded-2xl p-8 shadow-2xl shadow-indigo-600/20 relative overflow-hidden">
          {/* Decorative glow */}
          <div
            className="absolute right-0 top-0 w-80 h-80 opacity-10 pointer-events-none"
            style={{ background: 'radial-gradient(circle at 70% 30%, white, transparent 60%)' }}
          />
          <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <p className="text-indigo-200 text-xs font-semibold uppercase tracking-wider mb-2">Welcome to</p>
              <h1 className="text-3xl font-bold text-white mb-3 leading-tight">
                Your AI-Powered<br />Interview Companion
              </h1>
              <p className="text-indigo-200 text-sm max-w-md leading-relaxed">
                Upload your resume, select a target role, get personalised gap analysis,
                curated study materials, and AI mock interviews.
              </p>
            </div>
            <button
              onClick={() => onNavigate(parseResult ? 'interview' : 'upload')}
              className="flex items-center gap-2 bg-white text-indigo-700 font-bold px-6 py-3 rounded-xl hover:bg-indigo-50 transition shadow-lg text-sm flex-shrink-0"
            >
              <Plus className="w-4 h-4" />
              Start New Interview
            </button>
          </div>
        </div>

        {/* ── Analytics Row: Gauge + Weekly Chart ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <ReadinessGauge score={latestInterview?.score ?? null} />
          <div className="lg:col-span-2">
            <WeeklyProgressChart sessions={sessions} />
          </div>
        </div>

        {/* ── Skill Heatmap ── */}
        {/* Topic-level scores are not collected; do not show invented proficiency data. */}

        {/* ── Quick Stats ── */}
        <div className="grid grid-cols-3 gap-4">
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
              <button
                onClick={() => onNavigate('upload')}
                className="text-[11px] text-indigo-400 hover:text-indigo-300 transition"
              >
                View All →
              </button>
            </div>
            {gaps.length ? <ul className="space-y-3">{gaps.map(skill => <li key={skill} className="flex justify-between border-b border-slate-800 pb-2"><span className="text-slate-300 text-sm">{skill}</span><span className="text-amber-400 text-xs">Gap identified</span></li>)}</ul> : <p className="text-slate-500 text-sm">Upload a resume and run an analysis to see your skill gaps.</p>}
          </div>

          {/* Recent Sessions table */}
          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-indigo-400" />
                Recent Sessions
              </h3>
              <button
                onClick={() => onNavigate('sessions')}
                className="text-[11px] text-indigo-400 hover:text-indigo-300 transition"
              >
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
                      <th className="pb-3 font-semibold pr-4">Status</th>
                      <th className="pb-3 font-semibold pr-4">Score</th>
                      <th className="pb-3 font-semibold"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.slice(0, 5).map((session, i) => (
                      <tr key={i} className="border-t border-slate-800/80">
                        <td className="py-3 text-slate-400 pr-4">
                          {new Date(session.date).toLocaleDateString()}
                        </td>
                        <td className="py-3 text-slate-200 font-medium pr-4">
                          {session.targetRole || '—'}
                        </td>
                        <td className="py-3 text-slate-400 pr-4">
                          {session.company || '—'}
                        </td>
                        <td className="py-3 pr-4">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                            {session.status || 'Analyzed'}
                          </span>
                        </td>
                        <td className="py-3 font-mono text-indigo-400 font-bold pr-4">
                          {session.score != null ? `${session.score}%` : '—'}
                        </td>
                        <td className="py-3">
                          <button
                            onClick={() => onNavigate('upload')}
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

