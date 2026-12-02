import React, { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import Settings from './components/Settings';
import ResumeUploader from './components/ResumeUploader';
import RedactionViewer from './components/RedactionViewer';
import SkillParserView from './components/SkillParserView';
import AuthModal from './components/AuthModal';
import ErrorBoundary from './components/ErrorBoundary';
import * as store from './services/userStorage.js';
import { clearDraft } from './services/uploaderDraft.js';
import { interviewScoreFromEvaluation, communicationFromEvaluation } from './services/progressService.js';
import { parseSeniority } from './services/seniority.js';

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
                  {['Date', 'Target Role', 'Company', 'Status', 'Score', ''].map(h => (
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
                      {s.interviewDone && s.interviewScore != null
                        ? <span title="Interview score (0-100)">{s.interviewScore}<span className="text-slate-500 font-normal text-[10px]"> interview</span></span>
                        : s.score != null ? <span title="Resume-to-job match">{s.score}%<span className="text-slate-500 font-normal text-[10px]"> match</span></span> : '—'}
                    </td>
                    <td className="px-6 py-4">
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
        )}
      </div>
    </div>
  );
}

// ============================================================
// Upload + Results Page
// ============================================================
function UploadPage({
  seniority = '',
  onSeniorityChange,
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
  evaluations = [],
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
        <ResumeUploader onParse={onParse} isLoading={isLoading} seniority={seniority} onSeniorityChange={onSeniorityChange} />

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
                candidateSkills={[]}
                redactedResumeText=""
                onEvaluationComplete={onInterviewComplete}
              />
            </Suspense>
          </div>
        )}

        {/* Results section — shown after parsing */}
        {parseResult && (
          <div className="space-y-6">
            {parseResult.isSample && (
              <div role="note" data-testid="sample-results-banner" className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-2.5">
                <strong>Sample data.</strong> These results come from the built-in fictional resume, not from you. They are not saved to your account or the leaderboard.
              </div>
            )}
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
                jobDescriptionSource={parseResult.jobDescriptionSource || ''}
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
                    onEvaluationComplete={onInterviewComplete}
                  />
                </Suspense>
              </div>
            )}

            {activeResultTab === 'intelligence' && (
              <Suspense fallback={<PageLoader />}>
                <IntelligenceDashboard
                  sessions={sessions}
                  interviewEvaluations={evaluations}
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
function InterviewPage({ parseResult, onNavigate, drillPreset = null, onInterviewComplete }) {
  // Without an analysed resume this is generic practice for a default target — no skills are assumed.
  const targetInfo = drillPreset?.targetInfo || parseResult?.targetInfo || { company: 'Google', role: 'Full Stack Developer' };
  const candidateSkills = parseResult?.candidateProfile?.skills || [];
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
            onEvaluationComplete={onInterviewComplete}
          />
        </Suspense>
      </div>
    </div>
  );
}

// ============================================================
// ROOT APP
// ============================================================
function AppShell({ auth, notice, onAuthChanged, onLogout }) {
  const [activePage, setActivePage] = useState('dashboard');
  const [activeResultTab, setActiveResultTab] = useState('redaction');
  const [parseResult, setParseResult] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [drillPreset, setDrillPreset] = useState(null);
  const [analysisId, setAnalysisId] = useState(0);
  const currentUser = auth?.user || null;

  // Everything below is read from identity-scoped storage (see services/userStorage.js), so one
  // person's resume analysis, sessions and reports can never appear for another account.
  const [defenseReport, setDefenseReport] = useState(() => store.get('defense-report', null));

  const handleDefenseReportGenerated = (rep) => {
    setDefenseReport(rep);
    store.set('defense-report', rep);
  };

  const handleStartTargetedPractice = (drill) => {
    setDrillPreset(drill);
    setActivePage('interview');
  };

  // Theme is a property of this browser, not of a person.
  const [darkMode, setDarkMode] = useState(() => store.get('dark-mode', true));

  useEffect(() => {
    if (darkMode) {
      document.body.classList.remove('light-mode');
    } else {
      document.body.classList.add('light-mode');
    }
  }, [darkMode]);

  const handleToggleDarkMode = (val) => {
    setDarkMode(val);
    store.set('dark-mode', val);
  };

  const [sessions, setSessions] = useState(() => store.get('sessions', []) || []);
  // Per-question evaluations of completed interviews: the only source of the skill heatmap.
  const [evaluations, setEvaluations] = useState(() => store.get('evaluations', []) || []);
  // Refs hold the latest lists so a completed interview is recorded exactly once, outside state updaters.
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const evaluationsRef = useRef(evaluations);
  evaluationsRef.current = evaluations;
  // One target seniority for the whole app (resume form, CareerOps scoring, JD importer matching).
  const [targetSeniority, setTargetSeniority] = useState(() => store.get('target-seniority', '') || '');
  const handleSeniorityChange = useCallback((value) => {
    setTargetSeniority(value || '');
    store.set('target-seniority', value || '');
  }, []);
  const [settings, setSettings] = useState(() => store.get('settings', {}) || {});
  const handleChangeSettings = (patch) => {
    const next = { ...(store.get('settings', {}) || {}), ...patch };
    store.set('settings', next);
    setSettings(next);
  };
  const [savedSession, setSavedSession] = useState(() => store.get('session', null));
  const [authModal, setAuthModal] = useState({ open: false, mode: 'login' });
  const openAuth = (mode = 'login') => setAuthModal({ open: true, mode });

  // ── Save a new analysis record ──
  const saveSessionRecord = (data) => {
    const record = {
      id: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date: new Date().toISOString(),
      targetRole: data.targetInfo?.role || data.deltaAnalysis?.targetRole || '',
      company: data.targetInfo?.company || data.deltaAnalysis?.targetCompany || '',
      status: 'Analyzed',
      score: data.deltaAnalysis?.matchPercentage ?? null,
      missingSkills: data.deltaAnalysis?.missingSkills || [],
      interviewDone: false
    };
    const updated = [record, ...sessions].slice(0, 30);
    setSessions(updated);
    store.set('sessions', updated);
  };

  // ── A completed interview (called by InterviewPanel once an evaluation exists) ──
  // This is the only thing that creates a score on the leaderboard: a real evaluation of real
  // answers. Demo/sample evaluations are never recorded.
  const handleInterviewComplete = useCallback(({ evaluation, targetInfo, category }) => {
    if (!evaluation || evaluation.source === 'demo' || evaluation.status === 'unavailable') return;
    const interviewScore = interviewScoreFromEvaluation(evaluation);
    if (interviewScore === null) return;
    const answered = (evaluation.questionEvaluations || []).filter((q) => String(q.answer || '').trim()).length;
    if (answered < 1) return;
    const completedAt = new Date().toISOString();
    const record = {
      id: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date: completedAt,
      completedAt,
      targetRole: targetInfo?.role || '',
      company: targetInfo?.company || '',
      category: category || '',
      status: 'Interviewed',
      score: null,
      missingSkills: [],
      interviewDone: true,
      interviewScore,
      communicationScore: communicationFromEvaluation(evaluation),
      scoreBasis: evaluation.source === 'ai' || evaluation.source === 'gemini' ? 'ai' : 'offline-estimate',
      answeredCount: answered,
      questions: (evaluation.questionEvaluations || []).map((q) => q.question),
      answers: (evaluation.questionEvaluations || []).map((q) => q.answer),
      scores: (evaluation.questionEvaluations || []).map((q) => Math.round((Number(q.score) || 0) * 10))
    };
    // Re-evaluating the same set of answers must not count twice.
    const prevSessions = sessionsRef.current;
    const dup = prevSessions.some((s) => s.interviewDone && s.answers && JSON.stringify(s.answers) === JSON.stringify(record.answers));
    if (dup) return;
    const updatedSessions = [record, ...prevSessions].slice(0, 30);
    sessionsRef.current = updatedSessions;
    setSessions(updatedSessions);
    store.set('sessions', updatedSessions);

    // Keep the per-skill detail of the same interview (clipped so the synced document stays small).
    const evalRecord = {
      id: `eval_${record.id}`,
      sessionId: record.id,
      date: completedAt,
      source: evaluation.source || 'unknown',
      overallScore: evaluation.overallScore,
      questionEvaluations: (evaluation.questionEvaluations || []).map((q) => ({
        category: q.category,
        skill: q.skill,
        answer: String(q.answer || '').slice(0, 1500),
        score: q.score,
        assessed: q.assessed
      }))
    };
    const updatedEvaluations = [evalRecord, ...evaluationsRef.current].slice(0, 15);
    evaluationsRef.current = updatedEvaluations;
    setEvaluations(updatedEvaluations);
    store.set('evaluations', updatedEvaluations);
  }, []);

  // ── Resume upload handler ──
  // Resolves to { ok: true } or { ok: false, error } so the form can show the problem inline.
  const handleParseResume = async (formData) => {
    setIsLoading(true);
    try {
      let data = null;
      let serverError = null;

      // 1. Ask the server. A definite "no" from it (bad file, empty text) is shown as-is.
      try {
        const response = await fetch('/api/resume/parse-and-redact', { method: 'POST', body: formData });
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const body = await response.json();
          if (response.ok && body.success) data = body;
          else serverError = body.error || `The server could not analyse this resume (HTTP ${response.status}).`;
        }
      } catch (netErr) {
        console.warn('Backend unreachable, using the in-browser engine:', netErr);
      }

      if (serverError) return { ok: false, error: serverError };

      // 2. Server unreachable: analyse the text we actually have, in the browser. If we do not
      //    have any text, say so — never analyse a made-up placeholder resume.
      if (!data) {
        const rawText = String(formData.get('resumeText') || '');
        if (!rawText.trim()) {
          return {
            ok: false,
            error: 'The server could not be reached and no resume text has been read yet. Start the backend (npm run server), or paste your resume text and try again.'
          };
        }
        data = await analyzeResumeClientSide({
          rawText,
          targetCompany: formData.get('targetCompany') || '',
          targetRole: formData.get('targetRole') || '',
          experienceLevel: formData.get('experienceLevel') || '',
          jobDescription: formData.get('jobDescription') || ''
        });
      }

      if (data && data.success) {
        // A run on the built-in fictional resume is shown, but never saved to the account's history.
        const isSample = formData.get('isSample') === 'true';
        const result = isSample ? { ...data, isSample: true } : data;
        setParseResult(result);
        setAnalysisId((n) => n + 1);
        setActivePage('upload');
        if (!isSample) saveSessionRecord(result);
        return { ok: true };
      }
      return { ok: false, error: data?.error || 'The resume could not be analysed.' };
    } catch (error) {
      console.error('Error executing resume analysis:', error);
      return { ok: false, error: `The resume could not be analysed: ${error.message}` };
    } finally {
      setIsLoading(false);
    }
  };

  // ── Session restore / dismiss ──
  const handleDismissSession = () => {
    setSavedSession(null);
    store.remove('session');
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
    // A drill preset belongs to the click that created it; navigating anywhere else (including the
    // sidebar's Interview link) starts from the user's own resume target again.
    setDrillPreset(null);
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
            evaluations={evaluations}
            userName={currentUser?.name || ''}
            onStartInterview={() => setActivePage('interview')}
            onPracticeTopic={(topic) => handleStartTargetedPractice({ presetType: 'Custom', difficulty: 'Intermediate', label: `Focused practice: ${topic}`, topic })}
          />
        );

      case 'sessions':
        return (
          <SessionsPage
            sessions={sessions}
            onNavigate={handleNavigate}
          />
        );

      case 'settings':
        return (
          <Settings
            darkMode={darkMode}
            onToggleDarkMode={handleToggleDarkMode}
            currentUser={currentUser}
            onOpenAuth={() => openAuth('login')}
            onLogout={onLogout}
          />
        );

      case 'interview':
        return (
          <InterviewPage
            parseResult={parseResult}
            onNavigate={handleNavigate}
            drillPreset={drillPreset}
            onInterviewComplete={handleInterviewComplete}
          />
        );

      case 'defense':
        return (
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 max-w-7xl mx-auto w-full">
            <Suspense fallback={<PageLoader />}>
              <ResumeDefenseView
                resumeText={parseResult?.redactedText || ''}
                targetInfo={parseResult?.targetInfo || null}
                seniority={targetSeniority}
                onReportGenerated={handleDefenseReportGenerated}
                onNavigateToIntelligence={() => handleNavigate('intelligence')}
                onNavigate={handleNavigate}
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
                interviewEvaluations={evaluations}
                resumeDefenseReport={defenseReport}
                deltaAnalysis={parseResult?.deltaAnalysis || null}
                onStartTargetedPractice={handleStartTargetedPractice}
                onStartInterview={() => setActivePage('interview')}
                onNavigate={handleNavigate}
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

      case 'replay': {
        // Replay only ever shows an interview this account actually completed.
        const replayable = sessions.find((x) => x.interviewDone && Array.isArray(x.questions) && x.questions.length > 0);
        return (
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 max-w-5xl mx-auto w-full">
            {replayable ? (
              <Suspense fallback={<PageLoader />}>
                <SessionReplay session={replayable} onClose={() => setActivePage('sessions')} />
              </Suspense>
            ) : (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-3">
                <h2 className="text-lg font-bold text-white">No interview to replay yet</h2>
                <p className="text-sm text-slate-400 max-w-md mx-auto">
                  Replay shows the questions, your answers and the scores from an interview you completed.
                  Finish a mock interview and it will appear here.
                </p>
                <button
                  type="button"
                  onClick={() => setActivePage('interview')}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl transition"
                >
                  Start a mock interview
                </button>
              </div>
            )}
          </div>
        );
      }

      case 'jdparser':
        return (
          <Suspense fallback={<PageLoader />}>
            <JDParserView
              resumeSkills={parseResult?.candidateProfile?.skills || []}
              hasResume={Boolean(parseResult?.candidateProfile)}
              isSample={Boolean(parseResult?.isSample)}
              seniority={targetSeniority}
              onSeniorityChange={handleSeniorityChange}
              onStartInterview={(jd) => {
                // Practise against THIS posting: its role/company and the seniority the user chose
                // drive the interview, instead of the resume's target or a default.
                const parsedLevel = parseSeniority(targetSeniority);
                const difficulty = parsedLevel && parsedLevel.rank !== null
                  ? (parsedLevel.rank <= 1 ? 'Beginner' : parsedLevel.rank === 2 ? 'Intermediate' : 'Advanced')
                  : 'Intermediate';
                setDrillPreset({
                  category: 'Technical',
                  difficulty,
                  label: [jd.role, jd.company].filter(Boolean).join(' @ '),
                  targetInfo: {
                    role: jd.role || parseResult?.targetInfo?.role || 'Software Engineer',
                    company: jd.company || '',
                    experienceLevel: targetSeniority || ''
                  }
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
              settings={settings}
              onChangeSettings={handleChangeSettings}
              onOpenAuth={openAuth}
              onStartInterview={() => setActivePage('interview')}
            />
          </Suspense>
        );

      case 'careerops':
        return (
          <Suspense fallback={<PageLoader />}>
            <CareerOpsStudio
              candidateCV={parseResult?.redactedText || ''}
              targetInfo={parseResult?.targetInfo || null}
              candidateName={currentUser?.name || ''}
              seniority={targetSeniority}
              onSeniorityChange={handleSeniorityChange}
              isSample={Boolean(parseResult?.isSample)}
              onNavigate={handleNavigate}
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
            seniority={targetSeniority}
            onSeniorityChange={handleSeniorityChange}
            parseResult={parseResult}
            isLoading={isLoading}
            onParse={handleParseResume}
            onReset={() => {
              setParseResult(null);
              setSavedSession(null);
              store.remove('session');
              clearDraft();
            }}
            savedSession={savedSession}
            onDismissSession={handleDismissSession}
            onRestoreSession={handleRestoreSession}
            activeResultTab={activeResultTab}
            setActiveResultTab={setActiveResultTab}
            defenseReport={defenseReport}
            onReportGenerated={handleDefenseReportGenerated}
            sessions={sessions}
            evaluations={evaluations}
            onStartTargetedPractice={handleStartTargetedPractice}
            onInterviewComplete={handleInterviewComplete}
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
        onOpenAuth={() => openAuth('login')}
        onLogout={onLogout}
      />
      <div className="flex-1 flex flex-col min-w-0">
        {notice && (
          <div role="status" className="px-4 py-2 text-xs bg-amber-500/10 border-b border-amber-500/30 text-amber-200">
            {notice}
          </div>
        )}
        <ErrorBoundary label="This page">
          {renderPage()}
        </ErrorBoundary>
      </div>

      {/* Account Login & Registration Modal */}
      <AuthModal
        isOpen={authModal.open}
        initialMode={authModal.mode}
        onClose={() => setAuthModal((m) => ({ ...m, open: false }))}
        onAuthSuccess={onAuthChanged}
      />
    </div>
  );
}

// ============================================================
// ROOT APP — decides WHO is using the app before showing anything
// ============================================================
export default function App() {
  const [boot, setBoot] = useState({ ready: false, auth: null, notice: '', version: 0 });

  const expire = useCallback(() => {
    store.clearAuth();
    store.setIdentity(null);
    setBoot((b) => ({ ready: true, auth: null, notice: 'Your session expired. Please sign in again to see your saved progress.', version: b.version + 1 }));
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = store.loadAuth();
      if (!saved) {
        store.setIdentity(null, { onExpired: expire });
        if (!cancelled) setBoot({ ready: true, auth: null, notice: '', version: 0 });
        return;
      }
      // A token is only trusted after the server confirms it and the account still exists.
      try {
        const res = await fetch('/api/resume/auth/me', { headers: { Authorization: `Bearer ${saved.token}` } });
        if (res.status === 401) {
          store.clearAuth();
          store.setIdentity(null, { onExpired: expire });
          if (!cancelled) setBoot({ ready: true, auth: null, notice: 'Your session expired. Please sign in again.', version: 0 });
          return;
        }
        const body = res.ok ? await res.json() : null;
        const user = body?.user || saved.user;
        store.setIdentity({ user, token: saved.token }, { onExpired: expire });
        await store.pull();
        if (!cancelled) {
          setBoot({
            ready: true,
            auth: { user, token: saved.token },
            notice: res.ok ? '' : 'The server is having trouble, so recent changes may not be saved to your account yet.',
            version: 0
          });
        }
      } catch (_) {
        // Server unreachable: keep working from this browser's copy of the account, and say so.
        store.setIdentity(saved, { onExpired: expire });
        if (!cancelled) setBoot({ ready: true, auth: saved, notice: 'The server could not be reached. You are working from the copy saved in this browser, and changes will not reach your account until it is back.', version: 0 });
      }
    })();
    return () => { cancelled = true; };
  }, [expire]);

  const handleAuthChanged = useCallback(async ({ user, token }) => {
    await store.flush(); // finish saving whoever was active
    store.setIdentity({ user, token }, { onExpired: expire });
    const pulled = await store.pull();
    setBoot((b) => ({
      ready: true,
      auth: { user, token },
      notice: pulled.ok ? '' : 'You are signed in, but your saved progress could not be loaded right now.',
      version: b.version + 1
    }));
  }, [expire]);

  const handleLogout = useCallback(async () => {
    await store.flush();
    const unsaved = store.getSyncState().status === 'error';
    if (!unsaved) store.clearLocal(); // the account's copy lives on the server; do not leave it in a shared browser
    store.clearAuth();
    store.setIdentity(null, { onExpired: expire });
    setBoot((b) => ({
      ready: true,
      auth: null,
      notice: unsaved ? 'You were signed out, but some recent changes could not be saved to your account.' : '',
      version: b.version + 1
    }));
  }, [expire]);

  if (!boot.ready) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="w-10 h-10 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" aria-label="Loading" />
      </div>
    );
  }

  return (
    <ErrorBoundary label="The app">
      <AppShell
        key={`${store.identityFor(boot.auth?.user)}:${boot.version}`}
        auth={boot.auth}
        notice={boot.notice}
        onAuthChanged={handleAuthChanged}
        onLogout={handleLogout}
      />
    </ErrorBoundary>
  );
}
