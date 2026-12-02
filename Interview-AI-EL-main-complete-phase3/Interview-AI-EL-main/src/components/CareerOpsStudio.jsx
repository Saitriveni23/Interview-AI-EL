import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Sparkles,
  ShieldCheck,
  CheckCircle,
  XCircle,
  Clock,
  DollarSign,
  FileText,
  UserCheck,
  Mail,
  Copy,
  Check,
  TrendingUp,
  Target,
  Zap,
  Award,
  Trash2,
  Plus,
  Info,
  AlertTriangle
} from 'lucide-react';
import {
  evaluateJobOffer,
  generateTailoredCV,
  generateCoverLetter,
  generateOutreachNotes,
  draftNoteForContact,
  diagnoseFunnelGaps
} from '../services/careerOpsService.js';
import * as userStore from '../services/userStorage.js';
import SeniorityPicker from './SeniorityPicker';

// EXAMPLE postings (fictional companies) that only fill the box so you can see how the tool reads
// a posting. They are scored against YOUR resume only, are marked as examples on screen, and
// cannot be added to the tracker. They contain no contact details.
const SAMPLE_ROLES = [
  {
    label: 'Example: Senior Full Stack (TS / React / Node)',
    text: `Company: Example Payments
Role: Senior Full Stack Engineer
Location: Remote
Compensation: $175,000 - $225,000 base

About the Role:
We are looking for a Senior Full Stack Engineer to lead our checkout experience.

Responsibilities:
- Build web services using TypeScript, React, and Node.js.
- Design low-latency APIs with PostgreSQL and Redis caching.

Qualifications:
- 5+ years of software engineering experience.
- Strong proficiency in TypeScript, React, and backend API design.
- Hands-on experience with relational databases such as PostgreSQL.

Nice to have:
- Experience with Kafka and Docker.`
  },
  {
    label: 'Example: ML Engineer (no sponsorship)',
    text: `Company: Example Data Labs
Role: Machine Learning Engineer
Requirements:
- Python, TensorFlow or PyTorch, and Machine Learning fundamentals.
- Experience with Kubernetes and AWS.
- US Citizens or Green Card holders only. No visa sponsorship provided.`
  }
];

const STATUSES = ['Evaluated', 'Applied', 'Interviewing', 'Offer', 'Rejected', 'Skipped'];
const MAX_TRACKED = 50;

const statusClass = (status) =>
  status === 'Applied' || status === 'Interviewing' || status === 'Offer'
    ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400'
    : 'bg-slate-800 text-slate-400';

export default function CareerOpsStudio({
  candidateCV = '',
  targetInfo = null,
  candidateName = '',
  seniority = '',
  onSeniorityChange,
  isSample = false,
  onStartInterview,
  onNavigate
}) {
  const [jobInput, setJobInput] = useState('');
  const [jobUrl, setJobUrl] = useState('');
  const [evaluatedText, setEvaluatedText] = useState('');
  const [isExampleJob, setIsExampleJob] = useState(false);
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [signAs, setSignAs] = useState(candidateName || '');
  const [overrideSkip, setOverrideSkip] = useState(false);
  const [activeTab, setActiveTab] = useState('eval'); // 'eval' | 'cv' | 'cover' | 'contacto' | 'tracker'
  const [coverAngle, setCoverAngle] = useState('impact');
  const [copiedKey, setCopiedKey] = useState(null);
  const [trackerList, setTrackerList] = useState(() => userStore.get('careerops-tracker', []) || []);
  const [myContacts, setMyContacts] = useState(() => userStore.get('careerops-contacts', []) || []);
  const [contactForm, setContactForm] = useState({ name: '', role: '', email: '', linkedin: '', notes: '' });
  const [contactError, setContactError] = useState('');

  // The evaluation is derived from what is on screen, so changing the target seniority or the resume
  // updates the score immediately and it can never disagree with its own inputs.
  const evaluation = useMemo(
    () => (evaluatedText.trim() ? evaluateJobOffer({ jobText: evaluatedText, jobUrl, candidateCV, targetSeniority: seniority || null }) : null),
    [evaluatedText, jobUrl, candidateCV, seniority]
  );

  const hasCV = candidateCV.trim().length > 0;

  const saveTracker = (next) => {
    setTrackerList(next);
    userStore.set('careerops-tracker', next);
  };

  const handleRunEvaluation = (textToEvaluate = jobInput, { example = false } = {}) => {
    if (!String(textToEvaluate).trim()) return;
    const result = evaluateJobOffer({ jobText: textToEvaluate, jobUrl, candidateCV, targetSeniority: seniority || null });
    setEvaluatedText(textToEvaluate);
    setIsExampleJob(example);
    setCompany(result?.company || '');
    setRole(result?.role || '');
    setOverrideSkip(false);
    setActiveTab('eval');
  };

  const handleCopy = (text, key) => {
    try { navigator.clipboard.writeText(text); } catch (_) { /* clipboard may be blocked */ }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // Drafts use the (editable) company and role, the resume's own matched skills, and the signed-in user's name.
  const view = useMemo(() => (evaluation ? { ...evaluation, company, role } : null), [evaluation, company, role]);
  const tailoredCV = useMemo(() => (view ? generateTailoredCV(candidateCV, view) : null), [view, candidateCV]);
  const evidenceLine = view?.storyPrompts?.find((s) => s.evidence)?.evidence || '';
  const coverLetter = useMemo(() => (view
    ? generateCoverLetter({ candidateName: signAs, company, role, angle: coverAngle, matchedSkills: view.matchedSkills, evidenceLine })
    : null), [view, signAs, company, role, coverAngle, evidenceLine]);
  const outreach = useMemo(() => (view
    ? generateOutreachNotes({ candidateName: signAs, role, company, matchedSkills: view.matchedSkills })
    : null), [view, signAs, role, company]);

  // Contacts: only people the posting names, plus the ones this user added themselves.
  const postingContacts = view?.contacts || [];
  const contactDrafts = useMemo(() => {
    if (!view) return [];
    const all = [
      ...postingContacts.map((c) => ({ ...c, origin: 'posting' })),
      ...myContacts.map((c) => ({ ...c, label: c.role || 'Contact', origin: 'user' }))
    ];
    return all.map((c) => ({ contact: c, ...draftNoteForContact({ contact: c, candidateName: signAs, role, company, matchedSkills: view.matchedSkills }) }));
  }, [view, postingContacts, myContacts, signAs, role, company]);

  const saveContacts = (next) => {
    setMyContacts(next);
    userStore.set('careerops-contacts', next);
  };

  const handleAddContact = (e) => {
    e.preventDefault();
    const name = contactForm.name.trim();
    const email = contactForm.email.trim();
    const linkedin = contactForm.linkedin.trim();
    if (!name) return setContactError('Enter the person’s name.');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return setContactError('That email address does not look valid.');
    if (linkedin && !/^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[\w%-]+\/?/i.test(linkedin)) return setContactError('Use a LinkedIn profile link (linkedin.com/in/…).');
    if (!email && !linkedin) return setContactError('Add an email address or a LinkedIn profile link so there is a way to reach them.');
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.slice(0, 80),
      role: contactForm.role.trim().slice(0, 80),
      email: email.slice(0, 120),
      linkedin: linkedin.slice(0, 200),
      notes: contactForm.notes.trim().slice(0, 300),
      company: company || '',
      addedAt: new Date().toISOString()
    };
    saveContacts([entry, ...myContacts].slice(0, 100));
    setContactForm({ name: '', role: '', email: '', linkedin: '', notes: '' });
    setContactError('');
  };
  const gapDiagnosis = useMemo(() => diagnoseFunnelGaps(trackerList), [trackerList]);

  const addToTracker = () => {
    if (!evaluation || isExampleJob) return;
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      company: company || 'Unknown company',
      role: role || 'Unknown role',
      score: evaluation.score,
      isWorthIt: evaluation.isWorthIt,
      missing: evaluation.missingSkills,
      status: evaluation.isWorthIt === false && !overrideSkip ? 'Skipped' : 'Evaluated',
      seniority: seniority || '',
      date: new Date().toISOString()
    };
    saveTracker([entry, ...trackerList].slice(0, MAX_TRACKED));
    setActiveTab('tracker');
  };

  const worth = evaluation && (evaluation.isWorthIt || overrideSkip);
  const scored = evaluation && evaluation.score !== null;

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-6xl mx-auto p-4 sm:p-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 bg-emerald-500/20 border border-emerald-500/30 rounded-xl text-emerald-400">
                <Briefcase className="w-5 h-5" />
              </span>
              <h1 className="text-2xl font-bold text-white tracking-tight">CareerOps Job Pipeline</h1>
            </div>
            <p className="text-slate-400 text-sm mt-1">
              Paste a job. It reads the requirements, compares them with your resume, and drafts materials from what your resume really says. You decide.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-slate-500 font-medium">Try a fictional example:</span>
            {SAMPLE_ROLES.map((sample) => (
              <button
                type="button"
                key={sample.label}
                onClick={() => { setJobInput(sample.text); handleRunEvaluation(sample.text, { example: true }); }}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg border border-slate-700 transition"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>

        {!hasCV && (
          <div role="status" className="bg-amber-950/30 border border-amber-500/30 text-amber-200 text-xs rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <span>
              There is no resume yet, so postings can be read but not scored, and CV, cover-letter and outreach drafts cannot be written from your experience.
            </span>
            {onNavigate && (
              <button type="button" onClick={() => onNavigate('upload')} className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 font-semibold">
                Upload your resume
              </button>
            )}
          </div>
        )}

        {hasCV && isSample && (
          <div role="note" data-testid="careerops-sample-note" className="bg-amber-950/30 border border-amber-500/30 text-amber-200 text-xs rounded-xl p-3">
            Your current resume analysis is the built-in <strong>fictional sample</strong>, so scores and drafts below describe that sample, not you. Upload your own resume for real results.
          </div>
        )}

        {/* Input Box */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <label htmlFor="careerops-jd" className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Paste job description or requirements
            </label>
            <span className="text-[11px] text-slate-500">
              {hasCV ? `Compared with your resume${targetInfo?.role ? ` (${targetInfo.role})` : ''}` : 'No resume loaded'}
            </span>
          </div>

          <textarea
            id="careerops-jd"
            value={jobInput}
            onChange={(e) => setJobInput(e.target.value)}
            placeholder="Paste the full posting here: role, responsibilities, requirements, compensation…"
            rows={6}
            className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl p-3 text-xs text-slate-200 focus:outline-none transition leading-relaxed font-sans"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <SeniorityPicker
              value={seniority}
              onChange={onSeniorityChange}
              label="Seniority you are targeting"
              idPrefix="careerops-seniority"
            />
            <p className="text-[11px] text-slate-500 self-end leading-snug">
              Used for the seniority part of the fit score: it is compared with the level the posting asks for (years of experience or title). Leave it unset to score on skills alone.
            </p>
          </div>

          <input
            type="url"
            value={jobUrl}
            onChange={(e) => setJobUrl(e.target.value)}
            placeholder="Optional: link to the posting (for your own reference; it is not fetched)"
            aria-label="Job posting link"
            className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none"
          />

          <div className="flex items-center justify-between flex-wrap gap-3">
            <span className="text-xs text-slate-500">
              {jobInput.length > 0 ? `${jobInput.split(/\s+/).filter(Boolean).length} words entered` : 'Ready for job post input'}
            </span>
            <button
              type="button"
              onClick={() => handleRunEvaluation()}
              disabled={!jobInput.trim()}
              className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-indigo-600 hover:from-emerald-500 hover:to-indigo-500 disabled:opacity-40 text-white text-xs font-bold rounded-xl transition shadow-lg flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              Evaluate role
            </button>
          </div>
        </div>

        {/* Evaluation & Output Arena */}
        {evaluation && (
          <div className="space-y-6">
            {isExampleJob && (
              <div role="note" data-testid="example-job-note" className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-2.5">
                <strong>Fictional example posting.</strong> The score shows how <em>your</em> resume matches this made-up text. It is not a real job and cannot be added to the tracker.
              </div>
            )}

            {/* Verdict banner */}
            <div className={`p-6 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl ${
              !scored
                ? 'bg-slate-900 border-slate-700'
                : worth
                  ? 'bg-gradient-to-r from-emerald-950/40 via-teal-950/20 to-slate-900 border-emerald-500/40'
                  : 'bg-gradient-to-r from-rose-950/40 via-amber-950/20 to-slate-900 border-rose-500/40'
            }`}>
              <div className="space-y-2">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className={`text-2xl font-black font-mono px-3 py-1 rounded-xl border ${
                    !scored ? 'bg-slate-800 text-slate-400 border-slate-700'
                      : worth ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                        : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                  }`}>
                    {scored ? `${Number(evaluation.score).toFixed(1)} / 5.0` : '— / 5.0'}
                  </span>
                  <span className="text-lg font-bold text-white">{overrideSkip ? 'APPLYING ANYWAY (your call)' : evaluation.verdict}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
                  {overrideSkip ? 'Override applied. The drafts below use only what your resume contains.' : evaluation.verdictReason}
                </p>
                {evaluation.scoreExplanation && <p className="text-[11px] text-slate-500 max-w-2xl">{evaluation.scoreExplanation}</p>}
              </div>

              <div className="flex flex-col gap-2 self-start md:self-auto">
                {scored && evaluation.isWorthIt === false && !overrideSkip && (
                  <button type="button" onClick={() => setOverrideSkip(true)} className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl border border-slate-700 transition whitespace-nowrap">
                    Apply anyway →
                  </button>
                )}
                <button type="button" onClick={addToTracker} disabled={isExampleJob} title={isExampleJob ? 'Example postings cannot be tracked' : 'Save this evaluation to your tracker'} className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 text-xs font-bold rounded-xl border border-slate-700 transition whitespace-nowrap flex items-center gap-1.5 justify-center">
                  <Plus className="w-3.5 h-3.5" /> Add to tracker
                </button>
              </div>
            </div>

            {/* Company / role used in the drafts */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="text-[11px] text-slate-400 space-y-1 block">
                Company (used in drafts)
                <input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Not found in the posting — type it" className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500" />
              </label>
              <label className="text-[11px] text-slate-400 space-y-1 block">
                Role (used in drafts)
                <input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Not found in the posting — type it" className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500" />
              </label>
              <label className="text-[11px] text-slate-400 space-y-1 block">
                Sign drafts as
                <input value={signAs} onChange={(e) => setSignAs(e.target.value)} placeholder="Your name (left as [Your name] if empty)" className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500" />
              </label>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3 flex-wrap">
              {[
                { id: 'eval', label: '1. Evaluation', icon: Award },
                { id: 'cv', label: '2. Tailored CV', icon: FileText },
                { id: 'cover', label: '3. Cover Letter', icon: Mail },
                { id: 'contacto', label: '4. Who to Contact', icon: UserCheck },
                { id: 'tracker', label: `5. Tracker & Gaps (${trackerList.length})`, icon: TrendingUp }
              ].map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    type="button"
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 ${
                      activeTab === tab.id
                        ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                        : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: Evaluation */}
            {activeTab === 'eval' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 bg-slate-900 rounded-xl border border-slate-800 space-y-1.5">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-cyan-400" /> Posting status (from the text)
                    </span>
                    <div className="text-xs"><span className="font-bold text-slate-200">{evaluation.livenessStatus}</span> <span className="text-slate-400">— {evaluation.livenessNotes}</span></div>
                  </div>
                  <div className="p-4 bg-slate-900 rounded-xl border border-slate-800 space-y-1.5">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" /> Work authorisation signal
                    </span>
                    <div className="text-xs">
                      <span className={`font-bold ${evaluation.workAuthSignal.blocked ? 'text-rose-400' : 'text-emerald-400'}`}>
                        {evaluation.workAuthSignal.blocked ? '⚠️ Restriction mentioned' : '✓ None found'}
                      </span>{' '}
                      <span className="text-slate-400">— {evaluation.workAuthSignal.message}</span>
                    </div>
                  </div>
                  <div className="p-4 bg-slate-900 rounded-xl border border-slate-800 space-y-1.5">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 text-purple-400" /> Seniority in the posting
                    </span>
                    <span className="text-xs font-bold text-white block">{evaluation.level}</span>
                    {evaluation.requiredLevel?.evidence && <span className="text-[11px] text-slate-500 block">From the posting: “{evaluation.requiredLevel.evidence}”</span>}
                    <span data-testid="seniority-comparison" className={`text-[11px] block ${evaluation.seniorityComparison?.relation === 'aligned' ? 'text-emerald-400' : evaluation.seniorityComparison?.relation === 'unknown' ? 'text-slate-500' : 'text-amber-300'}`}>{evaluation.seniorityComparison?.message}</span>
                  </div>
                  <div className="p-4 bg-slate-900 rounded-xl border border-slate-800 space-y-1.5">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <DollarSign className="w-3.5 h-3.5 text-amber-400" /> Compensation
                    </span>
                    <span className="text-xs font-bold text-amber-300 font-mono block">{evaluation.compBenchmark}</span>
                  </div>
                </div>

                {evaluation.scoreBreakdown?.length > 0 && (
                  <div data-testid="score-breakdown" className="p-5 bg-slate-900 rounded-2xl border border-slate-800 space-y-3">
                    <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2"><Info className="w-4 h-4 text-indigo-400" /> How this score was calculated</h3>
                    <p className="text-[11px] text-slate-400">{evaluation.scoreExplanation}</p>
                    <div className="space-y-2.5">
                      {evaluation.scoreBreakdown.map((part) => (
                        <div key={part.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-200">{part.label} <span className="text-slate-500 font-normal">· weight {part.weightPct}%</span></span>
                            <span className="font-mono text-indigo-300">{part.sharePct === null ? 'not used' : `${part.sharePct}%`}</span>
                          </div>
                          <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                            <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${part.sharePct ?? 0}%` }} />
                          </div>
                          <p className="text-[11px] text-slate-500 leading-snug">{part.detail}</p>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-500 border-t border-slate-800 pt-2">
                      Based on: the posting you pasted ({evaluation.basis.postingWords} words, {evaluation.basis.requirementsFound} requirements recognised), your resume ({evaluation.basis.resumeWords} words){evaluation.basis.targetSeniority ? `, and your target seniority (${evaluation.basis.targetSeniority})` : ', with no target seniority set'}. Skills are matched by name; this does not judge how well you know them.
                    </p>
                  </div>
                )}

                <div className="p-5 bg-slate-900 rounded-2xl border border-slate-800 space-y-3">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">Requirements found in this posting</h3>
                  {evaluation.requirementsAnalysis.length === 0 ? (
                    <p className="text-xs text-slate-500">No recognisable skills were found. Paste the full posting including its requirements.</p>
                  ) : (
                    <div className="space-y-2">
                      {evaluation.requirementsAnalysis.map((req) => (
                        <div key={req.name} className="p-3 bg-slate-950 rounded-xl border border-slate-800/80 flex items-center justify-between text-xs gap-3">
                          <div className="flex items-center gap-2.5">
                            {!hasCV ? <span className="w-4 h-4 rounded-full border border-slate-600 shrink-0" />
                              : req.matched ? <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" /> : <XCircle className="w-4 h-4 text-rose-400 shrink-0" />}
                            <div>
                              <span className={`font-semibold ${req.matched ? 'text-slate-200' : 'text-slate-400'}`}>{req.name}</span>
                              <span className="text-[10px] text-slate-500 block">{req.provenanceLabel} · {req.weight} priority</span>
                            </div>
                          </div>
                          {hasCV && (
                            <span className={`text-[10px] font-mono px-2 py-0.5 rounded ${req.matched ? 'bg-emerald-500/10 text-emerald-300' : 'bg-rose-500/10 text-rose-300'}`}>
                              {req.matched ? 'On your resume' : 'Not on your resume'}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-5 bg-slate-900 rounded-2xl border border-slate-800 space-y-3">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-400" />
                    STAR+R story prompts for your matched skills
                  </h3>
                  {evaluation.storyPrompts.length === 0 ? (
                    <p className="text-xs text-slate-500">Story prompts appear once some of the posting's requirements are found on your resume.</p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {evaluation.storyPrompts.map((story) => (
                        <div key={story.requirement} className="p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-2 text-xs">
                          <span className="font-bold text-indigo-300 block">{story.requirement}</span>
                          {story.evidence && <p className="text-[11px] text-slate-400 italic">From your resume: “{story.evidence}”</p>}
                          <ul className="space-y-1 text-slate-300 text-[11px] leading-relaxed list-disc list-inside">
                            <li><strong className="text-slate-400">Situation:</strong> {story.prompts.situation}</li>
                            <li><strong className="text-slate-400">Action:</strong> {story.prompts.action}</li>
                            <li><strong className="text-emerald-400">Result:</strong> {story.prompts.result}</li>
                            <li><strong className="text-purple-400">Reflection:</strong> {story.prompts.reflection}</li>
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}
                  {onStartInterview && (
                    <button type="button" onClick={onStartInterview} className="text-xs text-indigo-400 hover:text-indigo-300 underline underline-offset-2">
                      Practise telling these stories in a mock interview →
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: Tailored CV */}
            {activeTab === 'cv' && (
              tailoredCV ? (
                <div className="p-6 bg-slate-900 rounded-2xl border border-slate-800 space-y-5">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3 gap-3 flex-wrap">
                    <div>
                      <h3 className="text-sm font-bold text-white">Resume focus for this role</h3>
                      <span className="text-[11px] text-emerald-400 flex items-center gap-1 mt-0.5">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {tailoredCV.verifiedFacts.provenanceStatus} ({tailoredCV.verifiedFacts.factsUtilized} of {tailoredCV.verifiedFacts.totalOriginalFacts} resume lines used)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(`${tailoredCV.headline}\n\n${tailoredCV.summary}\n\n${tailoredCV.tailoredBullets.map((b) => `- ${b}`).join('\n')}`, 'cv')}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 transition flex items-center gap-1.5"
                    >
                      {copiedKey === 'cv' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'cv' ? 'Copied' : 'Copy all'}</span>
                    </button>
                  </div>

                  <div className="p-5 bg-slate-950 rounded-xl border border-slate-800 space-y-4 text-xs">
                    <div>
                      <span className="text-slate-400 font-mono text-[10px] uppercase block">Headline</span>
                      <h4 className="text-sm font-bold text-white mt-0.5">{tailoredCV.headline}</h4>
                    </div>
                    <div>
                      <span className="text-slate-400 font-mono text-[10px] uppercase block">Summary</span>
                      <p className="text-slate-300 leading-relaxed mt-0.5">{tailoredCV.summary}</p>
                    </div>
                    <div>
                      <span className="text-slate-400 font-mono text-[10px] uppercase block mb-1.5">Your most relevant resume lines (unchanged)</span>
                      {tailoredCV.tailoredBullets.length === 0 ? (
                        <p className="text-slate-500">No line on your resume mentions the skills this posting asks for.</p>
                      ) : (
                        <ul className="space-y-2 text-slate-300 list-disc list-inside">
                          {tailoredCV.tailoredBullets.map((b) => <li key={b} className="leading-relaxed">{b}</li>)}
                        </ul>
                      )}
                    </div>
                    {tailoredCV.gapsNotToClaim.length > 0 && (
                      <div className="text-amber-300 bg-amber-950/30 border border-amber-500/20 rounded-lg p-3">
                        Not on your resume, so not included: {tailoredCV.gapsNotToClaim.join(', ')}. Only add these if you genuinely have the experience.
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-6 bg-slate-900 rounded-2xl border border-slate-800 text-xs text-slate-400">
                  A tailored CV can only be built from your own resume. Upload it first.
                </div>
              )
            )}

            {/* TAB 3: Cover letter */}
            {activeTab === 'cover' && coverLetter && (
              <div className="p-6 bg-slate-900 rounded-2xl border border-slate-800 space-y-5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3 flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400">Angle:</span>
                    {['impact', 'technical', 'culture'].map((a) => (
                      <button
                        type="button"
                        key={a}
                        onClick={() => setCoverAngle(a)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition ${coverAngle === a ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'}`}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(coverLetter.content, 'cover')}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 transition flex items-center gap-1.5"
                  >
                    {copiedKey === 'cover' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'cover' ? 'Copied' : 'Copy letter'}</span>
                  </button>
                </div>
                {coverLetter.hasPlaceholders && (
                  <p className="text-[11px] text-amber-300">Text in [square brackets] is something only you can fill in — it is left blank on purpose rather than invented.</p>
                )}
                <div className="p-5 bg-slate-950 rounded-xl border border-slate-800 text-xs space-y-3 leading-relaxed whitespace-pre-line text-slate-200">
                  {coverLetter.content}
                </div>
              </div>
            )}

            {/* TAB 4: Who to contact */}
            {activeTab === 'contacto' && outreach && (
              <div className="space-y-4" data-testid="contacts-tab">
                <div className="p-3 bg-indigo-950/40 border border-indigo-500/20 rounded-xl text-xs text-slate-300 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-indigo-400 shrink-0" />
                  <span><strong>Drafts only.</strong> Nothing is sent or looked up for you. Names below come only from the posting you pasted or from contacts you added yourself; messages are signed with {signAs ? `“${signAs}”` : '[Your name]'} and mention only skills found on your resume.</span>
                </div>

                {/* A. Named in the posting */}
                <div className="p-5 bg-slate-900 rounded-2xl border border-slate-800 space-y-3">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">Named in this posting</h3>
                  {postingContacts.length === 0 ? (
                    <p data-testid="no-posting-contacts" className="text-xs text-slate-400 leading-relaxed">
                      This posting does not name a recruiter, hiring manager or contact email, so there is no one to show. Nobody is guessed or looked up. Check the company’s careers page, or add someone you actually know below.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {postingContacts.map((c, i) => (
                        <li key={`${c.email || c.linkedin || c.name}-${i}`} className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-xs space-y-0.5">
                          <span className="font-bold text-slate-200">{c.name || c.label}</span>
                          {c.name && <span className="text-slate-500"> · {c.label}</span>}
                          {c.email && <span className="block text-indigo-300 font-mono">{c.email}</span>}
                          {c.linkedin && <span className="block text-indigo-300 font-mono break-all">{c.linkedin}</span>}
                          <span className="block text-[11px] text-slate-500">Source: written in the posting — “{c.evidence}”</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* B. Contacts the user added */}
                <div className="p-5 bg-slate-900 rounded-2xl border border-slate-800 space-y-3">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">Your contacts</h3>
                  {myContacts.length === 0 ? (
                    <p className="text-xs text-slate-500">You have not added anyone. Only people you add appear here, and they are saved to your account alone.</p>
                  ) : (
                    <ul className="space-y-2">
                      {myContacts.map((c) => (
                        <li key={c.id} className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-xs flex items-start justify-between gap-3">
                          <div className="space-y-0.5">
                            <span className="font-bold text-slate-200">{c.name}</span>
                            {c.role && <span className="text-slate-500"> · {c.role}</span>}
                            {c.email && <span className="block text-indigo-300 font-mono">{c.email}</span>}
                            {c.linkedin && <span className="block text-indigo-300 font-mono break-all">{c.linkedin}</span>}
                            {c.notes && <span className="block text-[11px] text-slate-400">{c.notes}</span>}
                            <span className="block text-[11px] text-slate-500">Added by you on {new Date(c.addedAt).toLocaleDateString()}</span>
                          </div>
                          <button type="button" aria-label={`Remove ${c.name}`} onClick={() => saveContacts(myContacts.filter((x) => x.id !== c.id))} className="text-slate-600 hover:text-red-400 transition">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <form onSubmit={handleAddContact} className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-800" data-testid="add-contact-form">
                    <input value={contactForm.name} onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })} placeholder="Name *" aria-label="Contact name" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500" />
                    <input value={contactForm.role} onChange={(e) => setContactForm({ ...contactForm, role: e.target.value })} placeholder="Their role (e.g. Recruiter)" aria-label="Contact role" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500" />
                    <input value={contactForm.email} onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })} placeholder="Email address" aria-label="Contact email" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500" />
                    <input value={contactForm.linkedin} onChange={(e) => setContactForm({ ...contactForm, linkedin: e.target.value })} placeholder="LinkedIn profile link" aria-label="Contact LinkedIn" className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500" />
                    <input value={contactForm.notes} onChange={(e) => setContactForm({ ...contactForm, notes: e.target.value })} placeholder="Notes (how you know them)" aria-label="Contact notes" className="sm:col-span-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-indigo-500" />
                    <div className="sm:col-span-2 flex items-center justify-between gap-3">
                      <span role="alert" className="text-[11px] text-rose-300">{contactError}</span>
                      <button type="submit" className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl border border-slate-700 transition flex items-center gap-1.5"><Plus className="w-3.5 h-3.5" /> Add contact</button>
                    </div>
                  </form>
                </div>

                {/* C. Message drafts for those people */}
                {contactDrafts.length > 0 && (
                  <div className="space-y-3" data-testid="contact-drafts">
                    <h3 className="text-xs font-bold text-white uppercase tracking-wider">Message drafts for these contacts</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {contactDrafts.map(({ contact, note }, i) => (
                        <div key={`${contact.id || contact.email || contact.linkedin || contact.name}-${i}`} className="p-4 bg-slate-900 rounded-xl border border-slate-800 space-y-2 text-xs flex flex-col justify-between">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-white">To: {contact.name || contact.label}</span>
                              <span className="text-[10px] text-slate-500 font-mono">{note.length}/300</span>
                            </div>
                            <span className="text-[10px] text-slate-500 block">{contact.origin === 'posting' ? 'Named in the posting' : 'Added by you'}</span>
                            <p className="text-slate-300 leading-relaxed">{note}</p>
                          </div>
                          <button type="button" onClick={() => handleCopy(note, `c-${i}`)} className="mt-2 w-full py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-700 rounded-lg text-slate-300 text-xs font-semibold transition">
                            {copiedKey === `c-${i}` ? '✓ Copied' : 'Copy note'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* D. Generic templates, clearly not tied to a person */}
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider">Templates (not tied to any person)</h3>
                  <p className="text-[11px] text-slate-500">Use these if you find someone to write to. They contain no name, because none is known.</p>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {[
                      { key: 'hm', title: 'Hiring manager note', text: outreach.hiringManagerNote },
                      { key: 'rec', title: 'Recruiter note', text: outreach.recruiterNote },
                      { key: 'peer', title: 'Engineering peer note', text: outreach.peerEngineerNote }
                    ].map(({ key, title, text }) => (
                      <div key={key} className="p-4 bg-slate-900 rounded-xl border border-slate-800 space-y-2 text-xs flex flex-col justify-between">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-white">{title}</span>
                            <span className="text-[10px] text-slate-500 font-mono">{text.length}/300</span>
                          </div>
                          <p className="text-slate-300 leading-relaxed">{text}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(text, key)}
                          className="mt-2 w-full py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-700 rounded-lg text-slate-300 text-xs font-semibold transition"
                        >
                          {copiedKey === key ? '✓ Copied' : 'Copy note'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: Tracker & gaps */}
            {activeTab === 'tracker' && (
              <div className="space-y-4">
                <div className="p-5 bg-gradient-to-r from-indigo-950/40 via-purple-950/20 to-slate-900 border border-indigo-500/30 rounded-2xl space-y-2">
                  <span className="text-xs font-bold text-indigo-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-amber-400" />
                    Gap diagnosis across the roles you tracked
                  </span>
                  <p className="text-xs text-slate-300 leading-relaxed">{gapDiagnosis.recommendation}</p>
                  {gapDiagnosis.topGaps.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {gapDiagnosis.topGaps.map((gap) => (
                        <span key={gap.skill} className="px-2.5 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs font-mono">
                          {gap.skill} — missing in {gap.roles} roles
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Every row here was added by you. “Fit” is the score from the evaluation at the time you added it (skills match plus seniority alignment, see the Evaluation tab). New rows start as “Skipped” when the score is below 4.0 and as “Evaluated” otherwise; change the status whenever it changes. Gaps are the skills missing from your resume in those evaluations.
                </p>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
                  <div className="p-4 border-b border-slate-800 flex items-center justify-between">
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">Tracked roles ({trackerList.length})</h4>
                    {gapDiagnosis.skipRate !== null && <span className="text-xs text-slate-500 font-mono">Skip rate: {gapDiagnosis.skipRate}%</span>}
                  </div>

                  {trackerList.length === 0 ? (
                    <p className="p-6 text-xs text-slate-500">Nothing tracked yet. Evaluate a role and press “Add to tracker”.</p>
                  ) : (
                    <table className="w-full text-left text-xs min-w-[560px]">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                          <th className="py-3 px-4">Role & company</th>
                          <th className="py-3 px-4 text-center">Fit</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Added</th>
                          <th className="py-3 px-2"><span className="sr-only">Remove</span></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {trackerList.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-800/30 transition">
                            <td className="py-3 px-4">
                              <span className="text-slate-200 font-bold block">{item.role}</span>
                              <span className="text-[11px] text-slate-500">@ {item.company}</span>
                            </td>
                            <td className="py-3 px-4 text-center font-mono font-bold text-indigo-400">{item.score !== null && item.score !== undefined ? `${Number(item.score).toFixed(1)}/5.0` : '—'}</td>
                            <td className="py-3 px-4">
                              <select
                                aria-label={`Status for ${item.role}`}
                                value={item.status}
                                onChange={(e) => saveTracker(trackerList.map((t) => (t.id === item.id ? { ...t, status: e.target.value } : t)))}
                                className={`px-2 py-1 rounded-full text-[10px] font-semibold bg-transparent focus:outline-none ${statusClass(item.status)}`}
                              >
                                {STATUSES.map((s) => <option key={s} value={s} className="bg-slate-900 text-slate-200">{s}</option>)}
                              </select>
                            </td>
                            <td className="py-3 px-4 text-right text-slate-500 font-mono text-[11px]">{new Date(item.date).toLocaleDateString()}</td>
                            <td className="py-3 px-2">
                              <button type="button" aria-label={`Remove ${item.role}`} onClick={() => saveTracker(trackerList.filter((t) => t.id !== item.id))} className="text-slate-600 hover:text-red-400 transition">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
