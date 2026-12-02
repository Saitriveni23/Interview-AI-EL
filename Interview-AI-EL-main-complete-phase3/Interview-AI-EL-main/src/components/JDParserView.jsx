import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileSearch,
  Sparkles,
  CheckCircle,
  AlertCircle,
  AlertTriangle,
  Briefcase,
  Building,
  Clock,
  Globe,
  Tag,
  Target,
  PlayCircle,
  Copy,
  Check,
  Info
} from 'lucide-react';
import {
  parseJobDescription,
  matchResumeToJD,
  generateJDQuestions,
  generateTemplateQuestions,
  validateJobDescriptionText
} from '../services/jdParserService.js';
import { extractFile, ACCEPT_ATTRIBUTE, SUPPORTED_LABEL } from '../services/clientExtraction.js';
import SeniorityPicker from './SeniorityPicker';

// FICTIONAL example postings (made-up companies). They only fill the box so the importer can be tried;
// the result is labelled as an example and is never saved.
const SAMPLE_JDS = [
  {
    label: 'Example: Senior Full Stack (fictional)',
    text: `Job Title: Senior Full Stack Engineer
Company: TechCorp
Location: San Francisco, CA (Hybrid: 2 days in office)
Experience: 5+ years of full-stack engineering experience

About the Role:
We are looking for a Senior Full Stack Engineer to lead the architecture and development of our customer analytics platform. You will design scalable microservices and build responsive frontend web applications.

Responsibilities:
- Architect and develop high-throughput APIs using Node.js, Express, and TypeScript.
- Build clean, accessible, and performant user interfaces using React, Next.js, and Tailwind CSS.
- Optimize complex database queries and schema designs with PostgreSQL and Redis caching.
- Deploy and monitor distributed services on AWS (ECS, Lambda, S3, CloudFront) using Terraform and GitHub Actions.
- Mentor junior engineers and champion clean code, TDD, and agile methodologies.

Required Qualifications:
- 5+ years building production full-stack web applications.
- Strong proficiency in TypeScript, React, Node.js, and modern JavaScript (ES6+).
- Experience with relational databases like PostgreSQL and in-memory caches like Redis.
- Solid understanding of REST APIs, GraphQL, and microservice architecture.
- Hands-on experience with Docker and AWS cloud infrastructure.

Preferred Qualifications:
- Experience with Kafka or RabbitMQ event streaming.
- Knowledge of system design for applications serving 1M+ active users.
- Familiarity with CI/CD automation and Jest/Playwright unit testing.`
  },
  {
    label: 'Example: Backend Engineer (fictional)',
    text: `Job Title: Backend Systems Engineer
Company: DistributedCloud
Location: 100% Remote (US/Canada)
Experience: 3-5 years backend development

We are seeking a Backend Engineer to scale our distributed cloud storage layer.

Requirements:
- 3+ years experience with Go, Python, or Node.js in backend production environments.
- Deep expertise in SQL and NoSQL databases (PostgreSQL, MongoDB, DynamoDB).
- Hands-on experience with Kubernetes, Docker, and cloud deployments on GCP or AWS.
- Strong knowledge of concurrency, caching patterns, and API security (OAuth, JWT).`
  }
];

export default function JDParserView({
  resumeSkills = [],
  hasResume = false,
  isSample = false,
  seniority = '',
  onSeniorityChange,
  onStartInterview,
  onNavigate
}) {
  const [jdText, setJdText] = useState('');
  const [fileState, setFileState] = useState({ status: 'idle' }); // idle | reading | ready | error
  const [inputError, setInputError] = useState('');
  const [parsedJD, setParsedJD] = useState(null);
  const [analyzedText, setAnalyzedText] = useState('');
  const [isExample, setIsExample] = useState(false);
  const [gen, setGen] = useState({ status: 'idle', questions: [], source: '', model: '', error: '', code: '', canUseTemplates: false });
  const [copied, setCopied] = useState(false);
  const abortRef = useRef(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  // The match is derived, so it always reflects the current resume and target seniority.
  const matchResult = useMemo(
    () => (parsedJD && hasResume && resumeSkills.length > 0 ? matchResumeToJD(resumeSkills, parsedJD, seniority || null) : null),
    [parsedJD, hasResume, resumeSkills, seniority]
  );

  const resetGeneration = () => {
    abortRef.current?.abort();
    setGen({ status: 'idle', questions: [], source: '', model: '', error: '', code: '', canUseTemplates: false });
  };

  const handleFile = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setInputError('');
    setFileState({ status: 'reading', name: file.name });
    const result = await extractFile(file, { kind: 'jd' });
    if (result.ok) {
      setJdText(result.text);
      setFileState({ status: 'ready', name: file.name, words: result.words, warnings: result.warnings });
    } else {
      setFileState({ status: 'error', name: file.name, error: result.error });
    }
  };

  const handleParse = (textToParse = jdText, { example = false } = {}) => {
    const problem = validateJobDescriptionText(textToParse);
    if (problem) {
      setInputError(problem);
      return;
    }
    try {
      const parsed = parseJobDescription(textToParse);
      setInputError('');
      setParsedJD(parsed);
      setAnalyzedText(textToParse);
      setIsExample(example);
      resetGeneration();
    } catch (err) {
      setInputError(err.message || 'The job description could not be read.');
    }
  };

  const handleLoadSample = (sample) => {
    setJdText(sample.text);
    setFileState({ status: 'idle' });
    handleParse(sample.text, { example: true });
  };

  const handleGenerateQuestions = async () => {
    if (!parsedJD || gen.status === 'loading') return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setGen({ status: 'loading', questions: [], source: '', model: '', error: '', code: '', canUseTemplates: false });
    const result = await generateJDQuestions(parsedJD, { count: 8, seniority, jobDescription: analyzedText, signal: controller.signal });
    if (controller.signal.aborted) return;
    if (result.ok) {
      setGen({ status: 'ready', questions: result.questions, source: result.source, model: result.model, error: '', code: '', canUseTemplates: false });
    } else {
      setGen({ status: 'error', questions: [], source: '', model: '', error: result.error, code: result.code, canUseTemplates: result.canUseTemplates });
    }
  };

  const handleUseTemplates = () => {
    if (!parsedJD) return;
    const result = generateTemplateQuestions(parsedJD, 8, seniority);
    setGen({ status: 'ready', questions: result.questions, source: 'template', model: '', error: '', code: '', canUseTemplates: false });
  };

  const handleCopyQuestions = () => {
    if (gen.questions.length === 0) return;
    const text = gen.questions
      .map((q, i) => `${i + 1}. [${q.category} - ${q.difficulty}] ${q.question}\n   Reason: ${q.reason}`)
      .join('\n\n');
    try { navigator.clipboard.writeText(text); } catch (_) { /* clipboard may be blocked */ }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const wordCount = jdText.split(/\s+/).filter(Boolean).length;

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-6xl mx-auto p-6 sm:p-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-2 bg-indigo-600/20 border border-indigo-500/30 rounded-xl text-indigo-400">
                <FileSearch className="w-5 h-5" />
              </span>
              <h1 className="text-2xl font-bold text-white tracking-tight">Job Description Importer</h1>
            </div>
            <p className="text-slate-400 text-sm mt-1">
              Paste or upload a job post to extract its requirements, see how your resume matches, and generate interview questions for that job.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-slate-500 font-medium">Try a fictional example:</span>
            {SAMPLE_JDS.map((sample, idx) => (
              <button
                type="button"
                key={idx}
                onClick={() => handleLoadSample(sample)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg border border-slate-700 transition"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>

        {/* Input Area */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <label htmlFor="jd-text" className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Job description text
            </label>
            <label className="text-xs text-indigo-400 hover:text-indigo-300 cursor-pointer font-medium">
              📎 Upload a file ({SUPPORTED_LABEL})
              <input type="file" accept={ACCEPT_ATTRIBUTE} onChange={handleFile} className="hidden" data-testid="jd-importer-file" />
            </label>
          </div>
          {fileState.status === 'reading' && (
            <p role="status" className="text-xs text-indigo-300 flex items-center gap-2">
              <span className="w-3 h-3 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
              Reading {fileState.name}…
            </p>
          )}
          {fileState.status === 'ready' && (
            <p role="status" data-testid="jd-file-ready" className="text-xs text-emerald-400">
              ✓ Read {fileState.words} words from {fileState.name}. Review the text, then analyse it.
            </p>
          )}
          {fileState.status === 'error' && (
            <p role="alert" data-testid="jd-file-error" className="text-xs text-rose-300 flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 mt-px flex-shrink-0" />
              <span>{fileState.name}: {fileState.error}</span>
            </p>
          )}
          <textarea
            id="jd-text"
            value={jdText}
            onChange={(e) => { setJdText(e.target.value); if (inputError) setInputError(''); }}
            placeholder="Paste the full job description here (role, responsibilities, requirements, tech stack)..."
            rows={7}
            className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl p-4 text-sm text-slate-200 placeholder-slate-600 focus:outline-none transition font-sans leading-relaxed"
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <SeniorityPicker value={seniority} onChange={onSeniorityChange} label="Seniority you are targeting (optional)" idPrefix="jd-seniority" />
            <p className="text-[11px] text-slate-500 self-end leading-snug">
              When set, it is compared with the level the posting asks for and counts for 20% of the match score; the same setting is used in CareerOps and your resume analysis.
            </p>
          </div>
          {inputError && (
            <div role="alert" data-testid="jd-input-error" className="flex items-start gap-2 text-xs text-rose-200 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2.5">
              <AlertTriangle className="w-4 h-4 mt-px flex-shrink-0 text-rose-400" />
              <span>{inputError}</span>
            </div>
          )}
          <div className="flex items-center justify-between flex-wrap gap-3">
            <span className="text-xs text-slate-500">
              {jdText.length > 0 ? `${wordCount} words entered` : 'Nothing entered yet'}
            </span>
            <button
              type="button"
              onClick={() => handleParse()}
              disabled={fileState.status === 'reading'}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-bold rounded-xl transition shadow-lg shadow-indigo-600/20 flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              Analyze job description
            </button>
          </div>
        </div>

        {/* Parsed Result Display */}
        {parsedJD && (
          <div className="space-y-6" data-testid="jd-result">
            {isExample && (
              <div role="note" data-testid="jd-example-note" className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-2.5">
                <strong>Fictional example.</strong> This text was made up to demonstrate the importer. Paste a real posting to get results for a real job.
              </div>
            )}
            <div role="status" className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-2.5" data-testid="jd-analyzed-note">
              ✓ Read {parsedJD.requiredSkills.length} required and {parsedJD.preferredSkills.length} preferred skill{parsedJD.requiredSkills.length + parsedJD.preferredSkills.length === 1 ? '' : 's'} from {analyzedText.split(/\s+/).filter(Boolean).length} words of text.
            </div>

            {/* Role Header Banner */}
            <div className="bg-gradient-to-r from-indigo-950/40 via-purple-950/20 to-slate-900 border border-indigo-500/30 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-center gap-3 flex-wrap">
                  <h2 className="text-xl font-bold text-white flex items-center gap-2">
                    <Briefcase className="w-5 h-5 text-indigo-400" />
                    {parsedJD.role || <span className="text-slate-400 font-normal">Role title not found in the text</span>}
                  </h2>
                  <span className="text-slate-400 text-sm flex items-center gap-1">
                    <Building className="w-4 h-4 text-slate-500" />
                    {parsedJD.company || 'Company not found in the text'}
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 font-semibold flex items-center gap-1" title={parsedJD.requiredLevel?.evidence || ''}>
                    <Clock className="w-3.5 h-3.5" />
                    {parsedJD.requiredLevel
                      ? `${parsedJD.requiredLevel.name} level${parsedJD.requiredLevel.years ? ` · ${parsedJD.requiredLevel.years}+ yrs` : ''}`
                      : 'Seniority not stated'}
                  </span>
                  {parsedJD.remotePolicy && (
                    <span className="px-2.5 py-1 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-400 font-semibold capitalize flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5" />
                      {parsedJD.remotePolicy}
                    </span>
                  )}
                  {parsedJD.salaryRange && (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-semibold font-mono">
                      {parsedJD.salaryRange}
                    </span>
                  )}
                </div>
              </div>

              {onStartInterview && (
                <button
                  type="button"
                  onClick={() => onStartInterview({ ...parsedJD, experienceLevel: seniority }, gen.questions)}
                  className="px-5 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold rounded-xl transition shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 shrink-0"
                >
                  <PlayCircle className="w-4 h-4" />
                  Practice interview for this role →
                </button>
              )}
            </div>

            {/* Resume Match Benchmark */}
            {!matchResult && (
              <div data-testid="no-resume-note" className="bg-slate-900 border border-slate-800 rounded-2xl p-5 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-3">
                <span>
                  {hasResume
                    ? 'Your resume analysis did not contain any skills, so there is nothing to match against this posting.'
                    : 'No resume has been analysed yet, so no match score is shown. Upload your resume to compare it with this job.'}
                </span>
                {onNavigate && !hasResume && (
                  <button type="button" onClick={() => onNavigate('upload')} className="px-3 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 font-semibold">
                    Upload your resume
                  </button>
                )}
              </div>
            )}
            {matchResult && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4" data-testid="jd-match">
                {isSample && (
                  <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-1.5">This match uses the built-in fictional sample resume, not yours.</p>
                )}
                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center">
                      <span className="text-lg font-bold font-mono text-indigo-400">
                        {matchResult.matchScore === null ? '—' : `${matchResult.matchScore}%`}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">Your resume match</h3>
                      <p className="text-xs text-slate-400">
                        Compared your {resumeSkills.length} resume skills with {parsedJD.requiredSkills.length} required and {parsedJD.preferredSkills.length} preferred skills in the posting.
                      </p>
                    </div>
                  </div>
                  {matchResult.matchScore !== null && (
                    <span className={`text-xs font-bold px-3 py-1.5 rounded-xl border ${
                      matchResult.matchScore >= 75
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                        : matchResult.matchScore >= 50
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                        : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                    }`}>
                      {matchResult.matchScore >= 75 ? 'Strong match' : matchResult.matchScore >= 50 ? 'Moderate match' : 'High skill gap'}
                    </span>
                  )}
                </div>

                <div className="text-[11px] text-slate-400 space-y-1 bg-slate-950/60 border border-slate-800 rounded-xl p-3" data-testid="jd-match-basis">
                  <p className="flex items-start gap-1.5"><Info className="w-3 h-3 mt-0.5 flex-shrink-0 text-indigo-400" /><span><strong className="text-slate-300">How this is calculated:</strong> {matchResult.breakdown.weights.skills}% skills{matchResult.breakdown.seniorityUsed ? ' + 20% seniority alignment' : ''}.</span></p>
                  <p>Skills: {matchResult.breakdown.skillsDetail}</p>
                  <p>Seniority: {matchResult.seniority.message}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-emerald-400">
                      <span className="flex items-center gap-1.5">
                        <CheckCircle className="w-4 h-4" />
                        Matched requirements ({matchResult.matched.length})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {matchResult.matched.map((skill, i) => (
                        <span key={i} className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-mono">
                          {skill}
                        </span>
                      ))}
                      {matchResult.matched.length === 0 && (
                        <span className="text-xs text-slate-500 italic">No overlaps found</span>
                      )}
                    </div>
                  </div>

                  <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-amber-400">
                      <span className="flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4" />
                        Skill gaps ({matchResult.missing.length})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {matchResult.missing.map((skill, i) => (
                        <span key={i} className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs font-mono">
                          {skill}
                        </span>
                      ))}
                      {matchResult.missing.length === 0 && (
                        <span className="text-xs text-emerald-400 italic">Every required skill is on your resume</span>
                      )}
                    </div>
                  </div>
                </div>

                {matchResult.suggestions && matchResult.suggestions.length > 0 && (
                  <div className="p-3 bg-indigo-950/30 border border-indigo-500/20 rounded-xl text-xs space-y-1">
                    <span className="font-semibold text-indigo-300">Ideas for closing the gaps:</span>
                    <ul className="list-disc list-inside text-slate-300 space-y-0.5">
                      {matchResult.suggestions.map((sug, i) => (
                        <li key={i}>{sug}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Skills & Interview Focus 2-column layout */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                  <Tag className="w-4 h-4 text-indigo-400" />
                  Skills found in the posting
                </h3>

                <div className="space-y-3 text-xs">
                  <div>
                    <span className="block text-slate-400 font-semibold mb-1.5">
                      Core required skills ({parsedJD.requiredSkills.length}):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {parsedJD.requiredSkills.map((s, i) => (
                        <span key={i} className="px-2.5 py-1 bg-indigo-950/60 border border-indigo-500/30 rounded-lg text-indigo-300 font-mono text-xs font-medium">
                          {s}
                        </span>
                      ))}
                      {parsedJD.requiredSkills.length === 0 && (
                        <span className="text-slate-500 italic">No recognisable skills were found. Paste the full description including its requirements section.</span>
                      )}
                    </div>
                  </div>

                  {parsedJD.preferredSkills && parsedJD.preferredSkills.length > 0 && (
                    <div>
                      <span className="block text-slate-400 font-semibold mb-1.5">
                        Preferred / nice-to-have skills ({parsedJD.preferredSkills.length}):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {parsedJD.preferredSkills.map((s, i) => (
                          <span key={i} className="px-2.5 py-1 bg-purple-950/60 border border-purple-500/30 rounded-lg text-purple-300 font-mono text-xs font-medium">
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                  <Target className="w-4 h-4 text-emerald-400" />
                  Likely interview focus areas
                </h3>
                {parsedJD.interviewFocus.length === 0 ? (
                  <p className="text-xs text-slate-500 leading-relaxed">No focus areas could be inferred because the posting names no recognisable skills.</p>
                ) : (
                  <>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Inferred from the skills and keywords in this posting (an estimate, not inside information about the interviewers):
                    </p>
                    <div className="space-y-2">
                      {parsedJD.interviewFocus.map((focus, i) => (
                        <div key={i} className="p-3 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-200">{focus}</span>
                          <span className="text-[11px] text-indigo-400 font-mono">#{i + 1}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* JD-Generated Questions Section */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4" data-testid="jd-questions">
              <div className="flex items-center justify-between flex-wrap gap-3 border-b border-slate-800 pb-4">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-400" />
                    Interview questions for this job description
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Written by Gemini from the text above. Requires the server and a GEMINI_API_KEY.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {gen.questions.length > 0 && (
                    <button
                      type="button"
                      onClick={handleCopyQuestions}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg border border-slate-700 transition flex items-center gap-1.5"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? 'Copied!' : 'Copy all'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleGenerateQuestions}
                    disabled={gen.status === 'loading'}
                    data-testid="generate-questions"
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition flex items-center gap-2"
                  >
                    {gen.status === 'loading' ? 'Generating questions…' : gen.status === 'ready' ? 'Generate again' : 'Generate questions'}
                  </button>
                </div>
              </div>

              {gen.status === 'loading' && (
                <p role="status" className="text-xs text-indigo-300 flex items-center gap-2">
                  <span className="w-3 h-3 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
                  Asking Gemini to write questions for this posting… this can take up to a minute.
                </p>
              )}

              {gen.status === 'error' && (
                <div role="alert" data-testid="gen-error" className="text-xs text-rose-200 bg-rose-500/10 border border-rose-500/30 rounded-xl px-4 py-3 space-y-2">
                  <p className="flex items-start gap-2"><AlertTriangle className="w-4 h-4 mt-px flex-shrink-0 text-rose-400" /><span>{gen.error}</span></p>
                  {gen.canUseTemplates && (
                    <div className="pl-6 space-y-1.5">
                      <p className="text-slate-400">You can retry, or use the generic offline question bank instead. Those questions are chosen by the skills in this posting but are not written for it.</p>
                      <button type="button" onClick={handleUseTemplates} data-testid="use-templates" className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 font-semibold">
                        Use the offline question bank
                      </button>
                    </div>
                  )}
                </div>
              )}

              {gen.status === 'ready' && (
                <div className="space-y-3">
                  <p role="status" data-testid="gen-success" className={`text-xs rounded-xl px-3 py-2 border ${gen.source === 'gemini' ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30' : 'text-amber-200 bg-amber-500/10 border-amber-500/30'}`}>
                    {gen.source === 'gemini'
                      ? `✓ ${gen.questions.length} questions written by Gemini${gen.model ? ` (${gen.model})` : ''} from this job description.`
                      : `${gen.questions.length} generic practice questions from the offline bank, picked by the skills in this posting. They are not written for this specific job.`}
                  </p>
                  {gen.questions.map((q, i) => (
                    <div key={i} className="p-4 bg-slate-950 rounded-xl border border-slate-800/80 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="px-2 py-0.5 rounded-md bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 font-semibold font-mono">
                          {q.category} · {q.difficulty}
                        </span>
                        <span className="text-[11px] text-slate-500">Question {i + 1}</span>
                      </div>
                      <p className="text-sm text-slate-100 font-medium leading-relaxed">
                        {q.question}
                      </p>
                      {q.reason && (
                        <p className="text-xs text-slate-400 italic">
                          Why it is asked: {q.reason}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
