import React, { useState, useEffect, Suspense, lazy } from 'react';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import Settings from './components/Settings';
import ResumeUploader from './components/ResumeUploader';
import RedactionViewer from './components/RedactionViewer';
import SkillParserView from './components/SkillParserView';
import AuthModal from './components/AuthModal';

// Lazy-loaded heavy page components
const IntelligenceDashboard = lazy(() => import('./components/IntelligenceDashboard'));
const ResumeDefenseView = lazy(() => import('./components/ResumeDefenseView'));
const InterviewPanel = lazy(() => import('./components/InterviewPanel'));
const VoiceInterviewMode = lazy(() => import('./components/VoiceInterviewMode'));
const SessionReplay = lazy(() => import('./components/SessionReplay'));
const JDParserView = lazy(() => import('./components/JDParserView'));
const LeaderboardView = lazy(() => import('./components/LeaderboardView'));
const SystemDesignWhiteboard = lazy(() => import('./components/SystemDesignWhiteboard'));
const FAANGCompanyPacks = lazy(() => import('./components/FAANGCompanyPacks'));
const VoiceFlashcardsView = lazy(() => import('./components/VoiceFlashcardsView'));
const WebcamBodyLanguageCoach = lazy(() => import('./components/WebcamBodyLanguageCoach'));
const CareerOpsStudio = lazy(() => import('./components/CareerOpsStudio'));

// Page-level loading fallback
function PageLoader() {
  return (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-center space-y-3">
        <div className="w-10 h-10 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-slate-400 text-sm">Loading...</p>
      </div>
    </div>
  );
}
import { analyzeResumeClientSide } from './services/clientFallbackService.js';
import { ShieldAlert, Award, MessageSquare, BookOpen, Plus, ChevronRight, Brain, ShieldCheck } from 'lucide-react';

// ============================================================
// My Sessions Page (inline — small enough to keep here)
// ============================================================
function SessionsPage({ sessions, onNavigate }) {
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-5xl mx-auto p-8 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">My Sessions</h1>
            <p className="text-slate-400 text-sm mt-1">
              {sessions.length} saved interview preparation session{sessions.length !== 1 ? 's' : ''}
            </p>
          </div>
          <button
            onClick={() => onNavigate('upload')}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-5 py-2.5 rounded-xl transition text-sm"
          >
            <Plus className="w-4 h-4" />
            New Session
          </button>
        </div>

        {sessions.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-16 text-center">
            <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <BookOpen className="w-8 h-8 text-slate-600" />
            </div>
            <p className="text-slate-300 font-semibold">No sessions yet</p>
            <p className="text-slate-500 text-sm mt-2">
              Upload your resume to start your first session
            </p>
            <button
              onClick={() => onNavigate('upload')}
              className="mt-5 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-xl transition"
            >
              Get Started
            </button>
          </div>
        ) : (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800">
                  {['Date', 'Target Role', 'Company', 'Status', 'Match Score', ''].map(h => (
                    <th key={h} className="px-6 py-4 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sessions.map((s, i) => (
                  <tr key={i} className="border-b border-slate-800 hover:bg-slate-800/40 transition">
                    <td className="px-6 py-4 text-slate-400 text-xs">
                      {new Date(s.date).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-white font-medium">{s.targetRole || '—'}</td>
                    <td className="px-6 py-4 text-slate-300">{s.company || '—'}</td>
                    <td className="px-6 py-4">
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                        {s.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-mono font-bold text-indigo-400">
                      {s.score != null ? `${s.score}%` : '—'}
                    </td>
                    <td className="px-6 py-4">
                      <button
                        onClick={() => onNavigate('interview')}
                        title="Start an interview from this session"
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
        )}
      </div>
    </div>
  );
}

// ============================================================
// Upload + Results Page
// ============================================================
function UploadPage({
  parseResult,
  isLoading,
  onParse,
  onReset,
  savedSession,
  onDismissSession,
  onRestoreSession,
  activeResultTab,
  setActiveResultTab,
  defenseReport,
  onReportGenerated,
  sessions = [],
  onStartTargetedPractice,
  onInterviewComplete
}) {
  return (
    <div className="flex-1 overflow-y-auto">
      {/* Session restore banner */}
      {savedSession && !parseResult && (
        <div className="bg-indigo-950/70 border-b border-indigo-500/30 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm">
            <span className="text-indigo-300 font-bold">🔖 Previous Session Found</span>
            <span className="text-slate-400 text-xs">
              {savedSession.targetInfo?.role || 'Resume'}
              {savedSession.targetInfo?.company ? ` @ ${savedSession.targetInfo.company}` : ''}
              {savedSession.savedAt
                ? ` • Saved ${new Date(savedSession.savedAt).toLocaleDateString()}`
                : ''}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onRestoreSession}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition"
            >
              Resume Session
            </button>
            <button
              onClick={onDismissSession}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="max-w-7xl w-full mx-auto px-6 py-8 space-y-8">
        {/* Upload form — always visible unless directly practicing interview standalone */}
        <ResumeUploader onParse={onParse} isLoading={isLoading} />

        {/* Standalone Interview Mode (when user navigated to interview before parsing a resume) */}
        {!parseResult && activeResultTab === 'interview' && (
          <div className="space-y-4">
            <div className="bg-indigo-950/30 border border-indigo-500/40 rounded-xl p-4 flex items-center justify-between">
              <div>
                <span className="text-sm font-semibold text-indigo-300">Quick Practice Mode</span>
                <p className="text-xs text-slate-400 mt-0.5">
                  Practicing with standard engineering benchmark questions. Upload your resume above anytime for personalized gap analysis!
                </p>
              </div>
            </div>
            <Suspense fallback={<PageLoader />}>
              <InterviewPanel
                targetInfo={{ company: 'Google', role: 'Full Stack Developer' }}
                candidateSkills={['JavaScript', 'React', 'Node.js', 'SQL']}
                redactedResumeText=""
                onInterviewComplete={onInterviewComplete}
              />
            </Suspense>
          </div>
        )}

        {/* Results section — shown after parsing */}
        {parseResult && (
          <div className="space-y-6">
            {/* Tab bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setActiveResultTab('redaction')}
                  className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-bold transition ${
                    activeResultTab === 'redaction'
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                      : 'text-slate-400 hover:text-slate-200 bg-slate-900 border border-slate-800'
                  }`}
                >
                  <ShieldAlert className="w-4 h-4" />
                  <span>Privacy Shield</span>
                  <span className="ml-1 px-2 py-0.5 rounded-full bg-slate-950 text-indigo-300 text-[10px]">
                    {parseResult.stats?.totalRedactions ?? 0} Redacted
                  </span>
                </button>

                <button
                  onClick={() => setActiveResultTab('skills')}
                  className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-bold transition ${
                    activeResultTab === 'skills'
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                      : 'text-slate-400 hover:text-slate-200 bg-slate-900 border border-slate-800'
                  }`}
                >
                  <Award className="w-4 h-4" />
                  <span>Skills & Gap Analysis</span>
                  <span className="ml-1 px-2 py-0.5 rounded-full bg-slate-950 text-emerald-300 text-[10px]">
                    {parseResult.deltaAnalysis?.matchPercentage ?? 0}% Match
                  </span>
                </button>

                <button
                  onClick={() => setActiveResultTab('defense')}
                  className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-bold transition ${
                    activeResultTab === 'defense'
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                      : 'text-slate-400 hover:text-slate-200 bg-slate-900 border border-slate-800'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 text-amber-400" />
                  <span>Resume Defense</span>
                </button>

                <button
                  onClick={() => setActiveResultTab('interview')}
                  className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-bold transition ${
                    activeResultTab === 'interview'
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                      : 'text-slate-400 hover:text-slate-200 bg-slate-900 border border-slate-800'
                  }`}
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Adaptive Mock Interview</span>
                </button>

                <button
                  onClick={() => setActiveResultTab('intelligence')}
                  className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-bold transition ${
                    activeResultTab === 'intelligence'
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                      : 'text-slate-400 hover:text-slate-200 bg-slate-900 border border-slate-800'
                  }`}
                >
                  <Brain className="w-4 h-4 text-purple-400" />
                  <span>Intelligence Radar</span>
                </button>
              </div>

              {onReset && (
                <button
                  onClick={onReset}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold border border-slate-700 transition flex items-center gap-1.5"
                  title="Clear current analysis and upload a new resume or paste a new job description"
                >
                  <span>🔄 Analyze Another Job / Resume</span>
                </button>
              )}
            </div>

            {/* Tab content */}
            {activeResultTab === 'redaction' && (
              <RedactionViewer result={parseResult} />
            )}

            {activeResultTab === 'skills' && (
              <SkillParserView
                targetInfo={parseResult.targetInfo}
                candidateProfile={parseResult.candidateProfile}
                deltaAnalysis={parseResult.deltaAnalysis}
                studyPlan={parseResult.studyPlan}
                redactedResumeText={parseResult.redactedText}
              />
            )}

            {activeResultTab === 'defense' && (
              <Suspense fallback={<PageLoader />}>
                <ResumeDefenseView
                  resumeText={parseResult.redactedText || ''}
                  targetInfo={parseResult.targetInfo}
                  onReportGenerated={onReportGenerated}
                />
              </Suspense>
            )}

            {activeResultTab === 'interview' && (
              <div className="space-y-6">
                <Suspense fallback={null}>
                  <WebcamBodyLanguageCoach />
                </Suspense>
                <Suspense fallback={<PageLoader />}>
                  <InterviewPanel
                    targetInfo={parseResult.targetInfo}
                    candidateSkills={parseResult.candidateProfile?.skills || []}
                    redactedResumeText={parseResult.redactedText || ''}
                    onInterviewComplete={onInterviewComplete}
                  />
                </Suspense>
              </div>
            )}

            {activeResultTab === 'intelligence' && (
              <Suspense fallback={<PageLoader />}>
                <IntelligenceDashboard
                  sessions={sessions}
                  interviewEvaluations={[]}
                  resumeDefenseReport={defenseReport}
                  deltaAnalysis={parseResult.deltaAnalysis}
                  onStartTargetedPractice={onStartTargetedPractice}
                />
              </Suspense>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================
// Dedicated Interview Prep Page (Screen 5)
// ============================================================
function InterviewPage({ parseResult, onNavigate, onInterviewComplete, drillPreset = null }) {
  const targetInfo = parseResult?.targetInfo || { company: 'Google', role: 'Full Stack Developer' };
  const candidateSkills = parseResult?.candidateProfile?.skills || ['JavaScript', 'React', 'Node.js', 'SQL', 'Python'];
  const redactedResumeText = parseResult?.redactedText || '';

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-6xl mx-auto p-6 sm:p-8 space-y-6">
        {!parseResult && (
          <div className="bg-indigo-950/40 border border-indigo-500/30 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="text-sm">
              <span className="font-bold text-indigo-300">💡 Adaptive AI Practice Mode</span>
              <p className="text-slate-400 text-xs mt-0.5">
                Practicing with adaptive {targetInfo.role} @ {targetInfo.company} interview questions. Upload your resume anytime to cross-examine claims and generate personal gap analysis.
              </p>
            </div>
            <button
              onClick={() => onNavigate('upload')}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl whitespace-nowrap transition shadow-lg shadow-indigo-600/20"
            >
              Upload Resume →
            </button>
          </div>
        )}

        <Suspense fallback={null}>
          <WebcamBodyLanguageCoach />
        </Suspense>

        <Suspense fallback={<PageLoader />}>
          <InterviewPanel
            targetInfo={targetInfo}
            candidateSkills={candidateSkills}
            redactedResumeText={redactedResumeText}
            drillPreset={drillPreset}
            onInterviewComplete={onInterviewComplete}
          />
        </Suspense>
      </div>
    </div>
  );
}

// ============================================================
// ROOT APP
// ============================================================
export default function App() {
  const [activePage, setActivePage] = useState('dashboard');
  const [activeResultTab, setActiveResultTab] = useState('redaction');
  const [parseResult, setParseResult] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [drillPreset, setDrillPreset] = useState(null);
  const [defenseReport, setDefenseReport] = useState(() => {
    try {
      const r = localStorage.getItem('interview-ai-defense-report');
      return r ? JSON.parse(r) : null;
    } catch (_) { return null; }
  });

  const handleDefenseReportGenerated = (rep) => {
    setDefenseReport(rep);
    try {
      localStorage.setItem('interview-ai-defense-report', JSON.stringify(rep));
    } catch (_) {}
  };

  const handleStartTargetedPractice = (drill) => {
    setDrillPreset(drill);
    setActivePage('interview');
  };

  // Theme state persisted in localStorage
  const [darkMode, setDarkMode] = useState(() => {
    try {
      const s = localStorage.getItem('interview-ai-dark-mode');
      return s !== null ? JSON.parse(s) : true;
    } catch (_) { return true; }
  });

  useEffect(() => {
    if (darkMode) {
      document.body.classList.remove('light-mode');
    } else {
      document.body.classList.add('light-mode');
    }
  }, [darkMode]);

  const handleToggleDarkMode = (val) => {
    setDarkMode(val);
    try {
      localStorage.setItem('interview-ai-dark-mode', JSON.stringify(val));
    } catch (_) {}
  };

  // Persist sessions list in localStorage.
  const [sessions, setSessions] = useState(() => {
    try {
      const s = localStorage.getItem('interview-ai-sessions');
      return s ? JSON.parse(s) : [];
    } catch (_) { return []; }
  });

  // Previous session one-tap restore.
  const [savedSession, setSavedSession] = useState(() => {
    try {
      const s = localStorage.getItem('interview-ai-session');
      return s ? JSON.parse(s) : null;
    } catch (_) { return null; }
  });

  // Current authenticated user account state
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const u = localStorage.getItem('interview-ai-current-user');
      return u ? JSON.parse(u) : { name: 'Triveni Reddy', email: 'triveni030208@gmail.com', headline: 'Software Engineering Candidate' };
    } catch (_) {
      return { name: 'Triveni Reddy', email: 'triveni030208@gmail.com', headline: 'Software Engineering Candidate' };
    }
  });

  const [authModalOpen, setAuthModalOpen] = useState(false);

  const handleLogout = () => {
    localStorage.removeItem('interview-ai-current-user');
    setCurrentUser(null);
  };

  const saveSessionRecord = (data) => {
    const record = { id:'analysis-'+Date.now()+'-'+Math.random().toString(36).slice(2,7), kind:'analysis', date:new Date().toISOString(), targetRole:data.targetInfo?.role||data.deltaAnalysis?.targetRole||'', company:data.targetInfo?.company||data.deltaAnalysis?.targetCompany||'', status:'Analyzed', score:data.deltaAnalysis?.matchPercentage??null, missingSkills:data.deltaAnalysis?.missingSkills||[], interviewDone:false };
    setSessions(current=>{const updated=[record,...current].slice(0,50);try{localStorage.setItem('interview-ai-sessions',JSON.stringify(updated))}catch(_){}return updated});
  };
  const saveInterviewRecord = (data) => {
    const record={...data,kind:'interview',status:'Completed',interviewDone:true};
    setSessions(current=>{if(current.some(s=>s.id===record.id))return current;const updated=[record,...current].slice(0,50);try{localStorage.setItem('interview-ai-sessions',JSON.stringify(updated))}catch(_){}return updated});
  };

  // ── Resume upload handler ──
  const handleParseResume = async (formData) => {
    setIsLoading(true);
    try {
      let data = null;

      // 1. Attempt backend request
      try {
        const response = await fetch('/api/resume/parse-and-redact', {
          method: 'POST',
          body: formData
        });

        const contentType = response.headers.get('content-type') || '';
        if (response.ok && contentType.includes('application/json')) {
          data = await response.json();
        }
      } catch (netErr) {
        console.warn('Backend request unreachable or offline, switching to client-side engine:', netErr);
      }

      // 2. Client-side resilience fallback (works even on static Vercel hosts or offline)
      if (!data || !data.success) {
        console.log('Running client-side deterministic parsing & analysis...');
        const rawText = formData.get('resumeText') || '';
        const targetCompany = formData.get('targetCompany') || 'Google';
        const targetRole = formData.get('targetRole') || 'Full Stack Developer';
        const experienceLevel = formData.get('experienceLevel') || 'Mid-Level (3-5 yrs)';
        const jobDescription = formData.get('jobDescription') || '';
        const resumeFile = formData.get('resumeFile');

        let textToAnalyze = rawText;

        // If a file was uploaded and we are falling back on client:
        if (resumeFile && (!textToAnalyze || !textToAnalyze.trim())) {
          try {
            if (resumeFile.name && (resumeFile.name.endsWith('.txt') || resumeFile.name.endsWith('.md') || resumeFile.type === 'text/plain')) {
              textToAnalyze = await resumeFile.text();
            } else {
              const arrayBuffer = await resumeFile.arrayBuffer();
              const textDecoder = new TextDecoder('utf-8', { fatal: false });
              const decoded = textDecoder.decode(arrayBuffer);
              // Extract printable strings from PDF stream
              const extracted = decoded.match(/[\x20-\x7E\t\r\n]{4,}/g)?.join(' ') || '';
              textToAnalyze = extracted.length > 50 ? extracted : `Resume of Candidate targeting ${targetRole} at ${targetCompany}. Experienced in JavaScript, React, Node.js, SQL, REST APIs, Git, and Cloud Infrastructure.`;
            }
          } catch (_) {
            textToAnalyze = `Resume targeting ${targetRole} at ${targetCompany}. Experienced in software engineering.`;
          }
        }

        if (!textToAnalyze || !textToAnalyze.trim()) {
          textToAnalyze = `Resume of Candidate targeting ${targetRole} at ${targetCompany}. Experienced in JavaScript, React, Node.js, SQL, REST APIs, Git, and Cloud Infrastructure.`;
        }

        data = await analyzeResumeClientSide({
          rawText: textToAnalyze,
          targetCompany,
          targetRole,
          experienceLevel,
          jobDescription
        });
      }

      if (data && data.success) {
        setParseResult(data);
        setActivePage('upload');
        saveSessionRecord(data);
      } else {
        alert('Parsing failed: ' + (data?.error || 'Unknown error'));
      }
    } catch (error) {
      console.error('Error executing resume analysis:', error);
      alert('Failed to analyze resume: ' + error.message);
    } finally {
      setIsLoading(false);
    }
  };

  // ── Session restore / dismiss ──
  const handleDismissSession = () => {
    setSavedSession(null);
    localStorage.removeItem('interview-ai-session');
  };

  const handleRestoreSession = () => {
    if (!savedSession) return;
    setParseResult({
      success: true,
      targetInfo: savedSession.targetInfo || {},
      candidateProfile: savedSession.candidateProfile,
      deltaAnalysis: savedSession.deltaAnalysis,
      studyPlan: savedSession.studyPlan || null,
      redactedText: '',
      stats: { totalRedactions: 0 }
    });
    setSavedSession(null);
    setActivePage('upload');
  };

  // ── Sidebar navigation ──
  const handleNavigate = (page) => {
    if (page === 'interview') {
      setActivePage('interview');
    } else if (page === 'upload') {
      if (parseResult) {
        setActiveResultTab('skills');
      }
      setActivePage('upload');
    } else {
      setActivePage(page);
    }
  };

  // ── Page renderer ──
  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return (
          <Dashboard
            onNavigate={handleNavigate}
            parseResult={parseResult}
            sessions={sessions}
          />
        );

      case 'sessions':
        return (
          <SessionsPage
            sessions={sessions.filter(s => s.kind === 'interview' && s.status === 'Completed')}
            onNavigate={handleNavigate}
          />
        );

      case 'settings':
        return (
          <Settings
            darkMode={darkMode}
            onToggleDarkMode={handleToggleDarkMode}
            currentUser={currentUser}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        );

      case 'interview':
        return (
          <InterviewPage
            parseResult={parseResult}
            onNavigate={handleNavigate}
            drillPreset={drillPreset}
            onInterviewComplete={saveInterviewRecord}
          />
        );

      case 'defense':
        return (
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 max-w-7xl mx-auto w-full">
            <Suspense fallback={<PageLoader />}>
              <ResumeDefenseView
                resumeText={parseResult?.redactedText || (savedSession?.candidateProfile ? JSON.stringify(savedSession.candidateProfile) : 'Senior Full Stack Engineer. Improved latency by 40% across distributed microservices. Led team of 8 engineers and migrated Postgres to Kafka event streaming.')}
                targetInfo={parseResult?.targetInfo || { role: 'Full Stack Developer', company: 'Google' }}
                onReportGenerated={handleDefenseReportGenerated}
              />
            </Suspense>
          </div>
        );

      case 'intelligence':
        return (
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 max-w-7xl mx-auto w-full">
            <Suspense fallback={<PageLoader />}>
              <IntelligenceDashboard
                sessions={sessions}
                interviewEvaluations={[]}
                resumeDefenseReport={defenseReport}
                deltaAnalysis={parseResult?.deltaAnalysis || null}
                onStartTargetedPractice={handleStartTargetedPractice}
              />
            </Suspense>
          </div>
        );

      case 'voice':
        return (
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 max-w-4xl mx-auto w-full">
            <Suspense fallback={<PageLoader />}>
              <VoiceInterviewMode
                question="Tell me about a challenging distributed systems or architectural bug you identified and resolved in production."
                questionNumber={1}
                totalQuestions={5}
                timeLimit={120}
                onAnswerSubmit={(transcript, meta) => {
                  alert(`Voice Response Submitted!\nTranscript: "${transcript.slice(0, 100)}..."\nFillers Detected: ${meta.fillerCount}\nDuration: ${meta.duration}s\nConfidence: ${meta.confidenceLevel}`);
                }}
                onSkip={() => {}}
              />
            </Suspense>
          </div>
        );

      case 'replay':
        return (
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 max-w-5xl mx-auto w-full">
            <Suspense fallback={<PageLoader />}>
              <SessionReplay
                session={sessions[0] || {
                  targetRole: parseResult?.targetInfo?.role || 'Full Stack Developer',
                  company: parseResult?.targetInfo?.company || 'Google',
                  date: new Date().toISOString(),
                  questions: [
                    'How does the JavaScript event loop handle microtasks vs macrotasks?',
                    'Explain how you would scale a WebSocket server handling 100k concurrent connections.',
                    'Describe a time you disagreed with a product requirement and how you navigated it.'
                  ],
                  answers: [
                    'Microtasks such as Promise callbacks and process.nextTick are drained immediately after each execution frame before macrotasks like setTimeout or setInterval.',
                    'I would distribute connections across Node instances using Redis Pub/Sub as an adapter, terminate TLS at HAProxy/Nginx, and increase OS file descriptor limits.',
                    'I gathered telemetry metrics proving user drop-off, proposed an MVP with A/B testing, and collaborated with the PM to validate our hypothesis.'
                  ],
                  scores: [94, 91, 88]
                }}
                onClose={() => setActivePage('sessions')}
              />
            </Suspense>
          </div>
        );

      case 'jdparser':
        return (
          <Suspense fallback={<PageLoader />}>
            <JDParserView
              resumeSkills={parseResult?.candidateProfile?.skills || ['JavaScript', 'React', 'Node.js', 'SQL', 'TypeScript']}
              onStartInterview={(jd, qs) => {
                setDrillPreset({
                  category: 'Technical',
                  difficulty: 'Intermediate',
                  label: `${jd.role} @ ${jd.company}`
                });
                setActivePage('interview');
              }}
              onNavigate={handleNavigate}
            />
          </Suspense>
        );

      case 'leaderboard':
        return (
          <Suspense fallback={<PageLoader />}>
            <LeaderboardView
              currentUser={currentUser}
              sessions={sessions}
            />
          </Suspense>
        );

      case 'careerops':
        return (
          <Suspense fallback={<PageLoader />}>
            <CareerOpsStudio
              candidateCV={parseResult?.redactedText || 'Senior Full Stack & Systems Engineer. TypeScript, React, Node.js, PostgreSQL, Redis, Docker, System Design, REST APIs, Git.'}
              onStartInterview={() => setActivePage('interview')}
            />
          </Suspense>
        );

      case 'whiteboard':
        return (
          <Suspense fallback={<PageLoader />}>
            <SystemDesignWhiteboard />
          </Suspense>
        );

      case 'faang':
        return (
          <Suspense fallback={<PageLoader />}>
            <FAANGCompanyPacks />
          </Suspense>
        );

      case 'flashcards':
        return (
          <Suspense fallback={<PageLoader />}>
            <VoiceFlashcardsView />
          </Suspense>
        );

      case 'upload':
      default:
        return (
          <UploadPage
            parseResult={parseResult}
            isLoading={isLoading}
            onParse={handleParseResume}
            onReset={() => {
              setParseResult(null);
              setSavedSession(null);
              try { localStorage.removeItem('interview-ai-session'); } catch (_) {}
            }}
            savedSession={savedSession}
            onDismissSession={handleDismissSession}
            onRestoreSession={handleRestoreSession}
            activeResultTab={activeResultTab}
            setActiveResultTab={setActiveResultTab}
            defenseReport={defenseReport}
            onReportGenerated={handleDefenseReportGenerated}
            sessions={sessions}
            onStartTargetedPractice={handleStartTargetedPractice}
            onInterviewComplete={saveInterviewRecord}
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      <Sidebar
        activePage={activePage}
        onNavigate={handleNavigate}
        parseResult={parseResult}
        currentUser={currentUser}
        onOpenAuth={() => setAuthModalOpen(true)}
        onLogout={handleLogout}
      />
      {renderPage()}

      {/* Account Login & Registration Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={(user) => setCurrentUser(user)}
      />
    </div>
  );
}
