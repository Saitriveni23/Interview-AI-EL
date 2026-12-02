import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Zap,
  Users,
  Globe,
  ChevronRight,
  Sparkles,
  BarChart2,
  Cpu,
  Layers,
  Star,
  CheckCircle,
  PencilLine,
  AlertTriangle,
  Info
} from 'lucide-react';
import * as store from '../services/userStorage.js';
import {
  validateCompanyInput,
  buildOfflineCompanyQuestions,
  generateCompanyQuestions,
  MIN_DESCRIPTION_WORDS
} from '../services/companyPrepService.js';

// ── Built-in company style profiles ──────────────────────────────────────────
// These are GENERAL summaries of how each company is commonly described to interview. They are
// templates for practice, not an official or current question list, and teams/roles differ.
const COMPANY_CONFIG = {
  Google: {
    label: 'Google',
    accent: '#4285f4',
    accentBg: 'rgba(66,133,244,0.08)',
    accentBorder: 'rgba(66,133,244,0.25)',
    emoji: '🔵',
    icon: <Globe className="w-4 h-4" />,
    tagline: 'Deep Technical Accuracy · Algorithm Excellence · Scale',
    style: 'Deep technical depth, algorithmic correctness, and mathematical rigour. Expect "Why not X instead?" and "Prove the complexity." Interviewers want to see that you deeply understand the internals, not just the surface API.',
    questionStyle: [
      'Prove the time/space complexity of your approach.',
      'Why did you choose this algorithm over a simpler brute-force?',
      'How does this scale to 1 billion records?',
      'What would break this design and how would you detect it?',
      'Walk me through your most algorithmic solution ever shipped.'
    ],
    generateFromClaim: (claim) => [
      `From your claim "${claim}" — what is the asymptotic complexity of the core algorithm, and can you derive it rigorously?`,
      `Google reviewers ask: for the ${claim} system, what distributed consistency model did you use and why (CAP theorem tradeoffs)?`,
      `Describe the exact data structure that made "${claim}" efficient at scale — why not a simpler alternative?`,
      `What failure scenario would bring down "${claim}", and how would your on-call engineer detect it in production?`
    ]
  },
  Amazon: {
    label: 'Amazon',
    accent: '#ff9900',
    accentBg: 'rgba(255,153,0,0.08)',
    accentBorder: 'rgba(255,153,0,0.25)',
    emoji: '🟡',
    icon: <BarChart2 className="w-4 h-4" />,
    tagline: 'STAR Format · Leadership Principles · Metric-Heavy',
    style: 'Amazon is STAR-method and Leadership Principles (LP) focused. Every answer must be tied to a measurable outcome and an LP (Ownership, Dive Deep, Bias for Action, etc.). Numbers, impact, and customer obsession are mandatory.',
    questionStyle: [
      'Give me a STAR example for Ownership on this project.',
      'What was the exact customer impact — in numbers?',
      'Tell me about a time you dived deep when others stopped at surface level.',
      'What would you do differently to Bias for Action on this initiative?',
      'How does this deliverable tie back to customer obsession?'
    ],
    generateFromClaim: (claim) => [
      `STAR format required — tell me about a time you showed Ownership related to "${claim}": exact situation, your actions, measurable result.`,
      `Amazon LP "Dive Deep": what was the root cause you discovered for the core problem in "${claim}" that your team missed?`,
      `Give me the exact metric: what was the customer impact (in numbers) of "${claim}"? How was it measured?`,
      `"Bias for Action" check: how did you make a key decision for "${claim}" with incomplete data, and what was the outcome?`
    ]
  },
  Microsoft: {
    label: 'Microsoft',
    accent: '#00a4ef',
    accentBg: 'rgba(0,164,239,0.08)',
    accentBorder: 'rgba(0,164,239,0.25)',
    emoji: '🔷',
    icon: <Layers className="w-4 h-4" />,
    tagline: 'Collaborative Problem-Solving · System Design · Growth Mindset',
    style: 'Microsoft values collaborative, empathetic problem-solving and growth mindset. System design questions are broad and holistic. Expect "How would you work with another team?" and "What did you learn from failure?"',
    questionStyle: [
      'Walk me through your system design decision-making process.',
      'How did you collaborate across teams to deliver this?',
      'What did you learn from a failure on this project?',
      'How would you mentor a junior engineer to replicate your approach?',
      'How did you handle technical debt while moving fast?'
    ],
    generateFromClaim: (claim) => [
      `System design walkthrough for "${claim}": draw the full architecture — services, data stores, APIs, caches, and failure boundaries.`,
      `Microsoft values growth mindset: what failed during "${claim}" and what did you change as a result?`,
      `Cross-team collaboration: for "${claim}", how did you align stakeholders from different orgs or domains?`,
      `Technical debt question: what shortcuts were taken in "${claim}" and what's your plan to pay them back?`
    ]
  },
  Meta: {
    label: 'Meta',
    accent: '#1877f2',
    accentBg: 'rgba(24,119,242,0.08)',
    accentBorder: 'rgba(24,119,242,0.25)',
    emoji: '🔵',
    icon: <Users className="w-4 h-4" />,
    tagline: 'Billions of Users · Speed of Iteration · Data-Driven',
    style: 'Meta pushes scale (billions of users) and velocity. Expect "How does this run at Meta scale?" and "What would you ship in 2 weeks?" Data-driven decisions, A/B testing culture, and product-engineering alignment are key.',
    questionStyle: [
      'How would this scale to serve 3 billion users simultaneously?',
      'What would you ship as an MVP in two weeks?',
      'How would you A/B test this feature and what metric defines success?',
      'What is the latency target and how do you enforce it at this scale?',
      'How does this feature align with engagement metrics?'
    ],
    generateFromClaim: (claim) => [
      `Meta scale question: how would you redesign "${claim}" to serve 3 billion concurrent users globally? What fundamentally changes?`,
      `Ship velocity: what is the minimum viable version of "${claim}" you could ship in 2 weeks? What would you cut?`,
      `A/B testing culture: for "${claim}", how would you measure success — what is the primary metric and guardrail metric?`,
      `Data-driven: what data did you use to make the core product decision in "${claim}" and what would change your mind?`
    ]
  },
  Apple: {
    label: 'Apple',
    accent: '#888888',
    accentBg: 'rgba(136,136,136,0.08)',
    accentBorder: 'rgba(136,136,136,0.25)',
    emoji: '⚫',
    icon: <Star className="w-4 h-4" />,
    tagline: 'Detail & Craft · User Experience · Engineering Excellence',
    style: 'Apple is obsessive about craft, design quality, and user experience even in backend engineering. Interviewers ask about edge cases, accessibility, privacy, and polish. "What would the user see when this fails?" is common.',
    questionStyle: [
      'What happens to the user experience when this feature partially fails?',
      'Walk me through the edge cases you handled.',
      'How did you approach accessibility in this component?',
      'What privacy or data handling considerations did you make?',
      'How did you ensure the experience felt native and polished?'
    ],
    generateFromClaim: (claim) => [
      `Apple craft question: for "${claim}", what is the user experience when it partially fails — what does the user see and feel?`,
      `Edge case deep-dive for "${claim}": list the top 5 edge cases you handled and explain how each one was tested.`,
      `Privacy-first engineering: for "${claim}", what user data is handled, how is it stored, and how is it protected?`,
      `Polish and detail: what was the most subtle UX or quality improvement you made to "${claim}" that most engineers would have shipped without?`
    ]
  },
  Netflix: {
    label: 'Netflix',
    accent: '#e50914',
    accentBg: 'rgba(229,9,20,0.08)',
    accentBorder: 'rgba(229,9,20,0.25)',
    emoji: '🔴',
    icon: <Zap className="w-4 h-4" />,
    tagline: 'Freedom & Responsibility · Chaos Engineering · High Performance',
    style: 'Netflix values senior engineers who own their decisions end-to-end, embrace chaos engineering, and have strong judgement. Expect questions about resilience, context-not-control leadership, and global streaming scale.',
    questionStyle: [
      'How did you ensure resilience when a dependency went down?',
      'What would happen to your service during a Chaos Monkey event?',
      'Describe a time you made a high-stakes technical call autonomously.',
      'How did you handle global latency requirements across regions?',
      'What is your process for on-call incident response?'
    ],
    generateFromClaim: (claim) => [
      `Netflix chaos engineering: for "${claim}", what happens when a downstream dependency randomly fails mid-request? How do you degrade gracefully?`,
      `Resilience question: how did you ensure "${claim}" had no single point of failure, and how did you test it?`,
      `Freedom & Responsibility: what is the most autonomous, high-stakes technical decision you made building "${claim}", and what data informed it?`,
      `Global scale: for "${claim}", how did you handle latency requirements across multiple geographic regions and CDN layers?`
    ]
  },
  Startup: {
    label: 'Startup',
    accent: '#7c3aed',
    accentBg: 'rgba(124,58,237,0.08)',
    accentBorder: 'rgba(124,58,237,0.25)',
    emoji: '🚀',
    icon: <Cpu className="w-4 h-4" />,
    tagline: 'Full-Stack Ownership · Move Fast · Generalist Depth',
    style: 'Startup interviews test breadth, ownership, and adaptability. You may be asked to wear multiple hats — backend, infra, and product thinking. Speed of shipping and pragmatic tradeoffs matter more than perfect architecture.',
    questionStyle: [
      'What would you build in your first 30 days?',
      'Tell me about a time you owned a feature end-to-end, solo.',
      'How did you balance technical debt vs. speed of shipping?',
      'Describe your approach to on-call and incident response without an SRE team.',
      'What is the cheapest, fastest solution you would ship first?'
    ],
    generateFromClaim: (claim) => [
      `Startup ownership: for "${claim}", what parts did you build end-to-end solo, and what did you have to learn on the fly?`,
      `Pragmatic tradeoffs: in "${claim}", what technical debt did you intentionally take on to ship faster, and what is the repayment plan?`,
      `Full-stack depth: for "${claim}", can you trace the complete request lifecycle from user action to database and back?`,
      `Generalist test: if your team lost its designer tomorrow, how would you maintain the UX quality of "${claim}" while also shipping features?`
    ]
  }
};

const COMPANY_KEYS = Object.keys(COMPANY_CONFIG);

const CUSTOM_KEY = '__custom__';
const CUSTOM_ACCENT = { accent: '#14b8a6', accentBg: 'rgba(20,184,166,0.08)', accentBorder: 'rgba(20,184,166,0.25)' };

const IDLE = { status: 'idle', questions: [], source: '', model: '', error: '', code: '', canUseOffline: false, notes: [], themes: [], company: '' };

// ── Component ────────────────────────────────────────────────────────────────
export default function CompanyDefenseMode({
  resumeClaims = [],
  targetRole = '',
  seniority = '',
  onNavigate,
  onStartDefense
}) {
  const savedCustom = store.get('company-defense-custom', null) || {};
  const [selectedCompany, setSelectedCompany] = useState(savedCustom.name || savedCustom.description ? CUSTOM_KEY : 'Google');
  const [custom, setCustom] = useState({
    name: savedCustom.name || '',
    description: savedCustom.description || '',
    role: savedCustom.role || targetRole || ''
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [gen, setGen] = useState(IDLE);
  const abortRef = useRef(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const isCustom = selectedCompany === CUSTOM_KEY;
  const preset = isCustom ? null : COMPANY_CONFIG[selectedCompany];
  const theme = isCustom ? CUSTOM_ACCENT : preset;
  const companyLabel = isCustom ? (custom.name.trim() || 'your company') : preset.label;
  const claims = (Array.isArray(resumeClaims) ? resumeClaims : []).filter((c) => typeof c === 'string' && c.trim());

  const reset = () => {
    abortRef.current?.abort();
    setGen(IDLE);
  };

  const handleSelect = (key) => {
    setSelectedCompany(key);
    setFieldErrors({});
    reset();
  };

  const updateCustom = (field, value) => {
    setCustom((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  // Built-in profile: style questions, plus claim questions ONLY for real resume claims.
  const handlePreparePreset = () => {
    const questions = preset.questionStyle.map((q) => ({ type: 'style', text: q }));
    for (const claim of claims.slice(0, 3)) {
      for (const q of preset.generateFromClaim(claim)) questions.push({ type: 'claim', text: q, claim });
    }
    setGen({ ...IDLE, status: 'ready', questions, source: 'template', company: preset.label });
    onStartDefense?.(selectedCompany, questions);
  };

  const handleGenerateCustom = async () => {
    const checked = validateCompanyInput(custom);
    if (!checked.ok) {
      setFieldErrors(checked.errors);
      return;
    }
    setFieldErrors({});
    store.set('company-defense-custom', custom);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setGen({ ...IDLE, status: 'loading', company: checked.value.name });
    const result = await generateCompanyQuestions({
      name: checked.value.name,
      description: checked.value.description,
      role: checked.value.role,
      seniority,
      claims: claims.slice(0, 6),
      signal: controller.signal
    });
    if (controller.signal.aborted) return;
    if (result.ok) {
      setGen({ ...IDLE, status: 'ready', questions: result.questions, source: result.source, model: result.model, company: checked.value.name });
      onStartDefense?.(checked.value.name, result.questions);
    } else {
      setGen({ ...IDLE, status: 'error', error: result.error, code: result.code, canUseOffline: result.canUseOffline, company: checked.value.name });
    }
  };

  const handleUseOffline = () => {
    const checked = validateCompanyInput(custom);
    if (!checked.ok) {
      setFieldErrors(checked.errors);
      return;
    }
    const built = buildOfflineCompanyQuestions({ ...checked.value, claims });
    setGen({ ...IDLE, status: 'ready', questions: built.questions, source: 'offline', notes: built.notes, themes: built.themes, company: checked.value.name });
    onStartDefense?.(checked.value.name, built.questions);
  };

  const styleQs = gen.questions.filter((q) => q.type === 'style');
  const companyQs = gen.questions.filter((q) => q.type === 'company');
  const claimQs = gen.questions.filter((q) => q.type === 'claim');
  const loading = gen.status === 'loading';

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 space-y-5" data-testid="company-defense">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Building2 className="w-5 h-5 text-slate-300" />
        <h3 className="text-sm font-bold text-white">Company Defense Mode</h3>
        <span className="text-[10px] text-slate-500 ml-auto">Pick a built-in style or describe your own company</span>
      </div>

      {/* Company selector */}
      <div>
        <label className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-2">
          Select Target Company
        </label>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {COMPANY_KEYS.map((key) => {
            const cfg = COMPANY_CONFIG[key];
            const isActive = selectedCompany === key;
            return (
              <button
                type="button"
                key={key}
                onClick={() => handleSelect(key)}
                className={`flex flex-col items-center gap-1 px-2 py-2.5 rounded-xl border text-[10px] font-bold transition ${
                  isActive
                    ? 'border-current text-white shadow-lg'
                    : 'border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200 bg-slate-900/50'
                }`}
                style={isActive ? { borderColor: cfg.accent, background: cfg.accentBg, color: cfg.accent } : {}}
              >
                <span className="text-base">{cfg.emoji}</span>
                <span>{cfg.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            data-testid="company-custom-tab"
            onClick={() => handleSelect(CUSTOM_KEY)}
            className={`flex flex-col items-center gap-1 px-2 py-2.5 rounded-xl border text-[10px] font-bold transition ${
              isCustom
                ? 'border-current text-white shadow-lg'
                : 'border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200 bg-slate-900/50'
            }`}
            style={isCustom ? { borderColor: CUSTOM_ACCENT.accent, background: CUSTOM_ACCENT.accentBg, color: CUSTOM_ACCENT.accent } : {}}
          >
            <span className="text-base"><PencilLine className="w-4 h-4 mx-auto" /></span>
            <span>Custom</span>
          </button>
        </div>
      </div>

      {/* Details card */}
      <div className="rounded-xl border p-4 space-y-3" style={{ background: theme.accentBg, borderColor: theme.accentBorder }}>
        {isCustom ? (
          <div data-testid="company-custom-form" className="space-y-3">
            <div className="flex items-center gap-2">
              <span style={{ color: theme.accent }}><PencilLine className="w-4 h-4" /></span>
              <span className="text-sm font-bold text-white">Your company</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Tell us about the company. Questions are written from what you enter here (and your resume, when one is analysed), so the more specific you are, the better they fit.
            </p>

            <div>
              <label htmlFor="company-name" className="block text-[11px] font-semibold text-slate-300 mb-1">Company name *</label>
              <input
                id="company-name"
                data-testid="company-name"
                type="text"
                value={custom.name}
                onChange={(e) => updateCustom('name', e.target.value)}
                maxLength={120}
                placeholder="e.g. the name of the company you are interviewing with"
                aria-invalid={Boolean(fieldErrors.name)}
                className="w-full bg-slate-950 border border-slate-700 focus:border-teal-500 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder-slate-600 outline-none"
              />
              {fieldErrors.name && <p role="alert" data-testid="company-name-error" className="text-[11px] text-rose-300 mt-1">{fieldErrors.name}</p>}
            </div>

            <div>
              <label htmlFor="company-desc" className="block text-[11px] font-semibold text-slate-300 mb-1">Company description *</label>
              <textarea
                id="company-desc"
                data-testid="company-desc"
                rows={4}
                value={custom.description}
                onChange={(e) => updateCustom('description', e.target.value)}
                placeholder="What the company does, its products, values or culture, tech stack, and anything you know about how it interviews..."
                aria-invalid={Boolean(fieldErrors.description)}
                className="w-full bg-slate-950 border border-slate-700 focus:border-teal-500 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder-slate-600 outline-none leading-relaxed"
              />
              <div className="flex items-start justify-between gap-3 mt-1">
                {fieldErrors.description
                  ? <p role="alert" data-testid="company-desc-error" className="text-[11px] text-rose-300">{fieldErrors.description}</p>
                  : <p className="text-[11px] text-slate-500">At least {MIN_DESCRIPTION_WORDS} words. Only what you write here is used as facts about the company.</p>}
                <span className="text-[11px] text-slate-500 whitespace-nowrap">{(custom.description.match(/\S+/g) || []).length} words</span>
              </div>
            </div>

            <div>
              <label htmlFor="company-role" className="block text-[11px] font-semibold text-slate-300 mb-1">Role you are interviewing for (optional)</label>
              <input
                id="company-role"
                data-testid="company-role"
                type="text"
                value={custom.role}
                onChange={(e) => updateCustom('role', e.target.value)}
                maxLength={100}
                placeholder="e.g. Backend Engineer"
                className="w-full bg-slate-950 border border-slate-700 focus:border-teal-500 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder-slate-600 outline-none"
              />
            </div>

            <p className="text-[11px] text-slate-400" data-testid="company-context-note">
              {claims.length > 0
                ? `Your resume's ${Math.min(claims.length, 6)} strongest claim${Math.min(claims.length, 6) === 1 ? '' : 's'} will be used for resume-specific questions.`
                : 'No resume claims are available, so only company-focused questions will be written. Upload a resume to add questions about your own experience.'}
              {seniority ? ` Target seniority: ${seniority}.` : ''}
            </p>

            <button
              type="button"
              data-testid="company-generate"
              onClick={handleGenerateCustom}
              disabled={loading}
              className="w-full mt-1 py-2.5 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-2 transition disabled:opacity-50"
              style={{ background: theme.accent }}
            >
              {loading ? (
                <><span className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" /> Writing questions for {companyLabel}…</>
              ) : (
                <><Sparkles className="w-3.5 h-3.5" /> Generate questions for {companyLabel}</>
              )}
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <span style={{ color: preset.accent }}>{preset.icon}</span>
              <span className="text-sm font-bold text-white">{preset.label} Interview Style</span>
              <span
                className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full border"
                style={{ color: preset.accent, borderColor: preset.accentBorder, background: preset.accentBg }}
              >
                {preset.tagline.split('·')[0].trim()}
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{preset.style}</p>
            <p className="text-[11px] text-slate-400 flex items-start gap-1.5" data-testid="preset-disclaimer">
              <Info className="w-3 h-3 mt-0.5 flex-shrink-0" />
              <span>A general summary of how {preset.label} is commonly described to interview, not an official or current question list. Teams and roles differ. Use <strong>Custom</strong> to describe a specific company.</span>
            </p>

            <div className="pt-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Common Question Themes:</span>
              <ul className="mt-2 space-y-1.5">
                {preset.questionStyle.slice(0, 3).map((q, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs text-slate-300">
                    <ChevronRight className="w-3 h-3 flex-shrink-0 mt-0.5" style={{ color: preset.accent }} />
                    {q}
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={handlePreparePreset}
              className="w-full mt-2 py-2.5 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-2 transition"
              style={{ background: preset.accent }}
            >
              <Sparkles className="w-3.5 h-3.5" /> Prepare for {preset.label} Interview
            </button>
          </>
        )}
      </div>

      {/* AI error + explicit offline option */}
      {gen.status === 'error' && (
        <div role="alert" data-testid="company-ai-error" className="text-xs text-rose-200 bg-rose-500/10 border border-rose-500/30 rounded-xl px-4 py-3 space-y-2">
          <p className="flex items-start gap-2"><AlertTriangle className="w-4 h-4 mt-px flex-shrink-0 text-rose-400" /><span>{gen.error}</span></p>
          {gen.canUseOffline && (
            <div className="pl-6 space-y-1.5">
              <p className="text-slate-400">You can retry, or build questions offline from keywords in your description. Offline questions are less specific than AI-written ones.</p>
              <button type="button" data-testid="company-use-offline" onClick={handleUseOffline} className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg border border-slate-700 font-semibold">
                Build offline questions
              </button>
            </div>
          )}
        </div>
      )}

      {/* Generated questions */}
      {gen.status === 'ready' && gen.questions.length > 0 && (
        <div className="space-y-3" data-testid="company-questions">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-bold text-white">
              {gen.questions.length} question{gen.questions.length === 1 ? '' : 's'} for {gen.company}
            </span>
          </div>

          <p data-testid="company-source-note" className={`text-[11px] rounded-lg px-3 py-2 border ${gen.source === 'gemini' ? 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30' : 'text-amber-200 bg-amber-500/10 border-amber-500/30'}`}>
            {gen.source === 'gemini' && `Written by Gemini${gen.model ? ` (${gen.model})` : ''} from the description you entered${claimQs.length ? ' and your resume' : ''}. Nothing else is assumed about ${gen.company}.`}
            {gen.source === 'offline' && `Built offline from keywords in your description${gen.themes.length ? ` (${gen.themes.join(', ')})` : ''}. These are simpler than AI-written questions.`}
            {gen.source === 'template' && `General ${gen.company}-style practice questions. They follow a common reputation of the company, not an official list.`}
          </p>

          {gen.notes.map((n, i) => (
            <p key={i} data-testid="company-note" className="text-[11px] text-slate-400 flex items-start gap-1.5"><Info className="w-3 h-3 mt-0.5 flex-shrink-0" />{n}</p>
          ))}

          {gen.source === 'template' && claims.length === 0 && (
            <p data-testid="no-claims-note" className="text-[11px] text-slate-400 flex items-start gap-1.5 flex-wrap">
              <Info className="w-3 h-3 mt-0.5 flex-shrink-0" />
              <span>No resume claims are available, so there are no questions about your own experience. Upload a resume to add them.</span>
              {onNavigate && (
                <button type="button" onClick={() => onNavigate('upload')} className="px-2 py-0.5 rounded-md bg-indigo-600/20 border border-indigo-500/40 text-indigo-300 font-semibold">Upload resume</button>
              )}
            </p>
          )}

          {styleQs.length > 0 && (
            <div className="space-y-2">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">General {gen.company} style</span>
              {styleQs.map((q, i) => (
                <div key={i} className="bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 leading-relaxed">
                  <span className="font-bold mr-2 text-[10px] font-mono" style={{ color: theme.accent }}>Q{i + 1}</span>
                  {q.text}
                </div>
              ))}
            </div>
          )}

          {companyQs.length > 0 && (
            <div className="space-y-2">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">About {gen.company}</span>
              {companyQs.map((q, i) => (
                <div key={i} className="bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 leading-relaxed space-y-1">
                  <div>
                    <span className="font-bold mr-2 text-[10px] font-mono" style={{ color: theme.accent }}>Q{i + 1}</span>
                    {q.category && <span className="mr-2 text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">{q.category}</span>}
                    {q.text}
                  </div>
                  {q.reason && <p className="text-[11px] text-slate-500 italic">Why: {q.reason}</p>}
                </div>
              ))}
            </div>
          )}

          {claimQs.length > 0 && (
            <div className="space-y-2">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Your resume · {gen.company} lens</span>
              {claimQs.map((q, i) => (
                <div key={i} className="rounded-xl border p-3 text-xs leading-relaxed space-y-1" style={{ background: theme.accentBg, borderColor: theme.accentBorder }}>
                  <div><span className="mr-2">🎯</span><span className="text-slate-200">{q.text}</span></div>
                  {q.reason && <p className="text-[11px] text-slate-500 italic">Why: {q.reason}</p>}
                </div>
              ))}
            </div>
          )}

          <div className="text-center pt-1">
            <span className="text-[11px] text-slate-500">Use these to rehearse your answers out loud, or switch to Cross-Examination to defend your resume claims.</span>
          </div>
        </div>
      )}

      {/* Empty state */}
      {gen.status === 'idle' && !isCustom && (
        <div className="text-center py-2 text-slate-500 text-xs">
          {claims.length === 0
            ? 'No resume has been analysed yet, so only general style questions are available. Upload a resume to add claim-specific questions.'
            : `Click "Prepare for ${companyLabel} Interview" to generate practice questions from your ${Math.min(claims.length, 3)} strongest resume claims.`}
        </div>
      )}
    </div>
  );
}
