import React, { useEffect, useState, useCallback, useRef, Suspense } from "react";
import { Brain, User, FlaskConical, ChevronLeft, Download, Save, Trophy, TrendingUp, AlertCircle, CheckCircle, Clock, Mic, MicOff, Volume2, VolumeX, Sparkles, Printer, ShieldCheck, Zap, Flame, Layers, MessageCircle, HelpCircle } from 'lucide-react';

const VoiceInterviewMode = React.lazy(() => import('./VoiceInterviewMode.jsx'));
const CodeSandbox = React.lazy(() => import('./CodeSandbox.jsx'));
import {
  INTERVIEW_PERSONALITIES,
  INTERVIEW_TYPES,
  DIFFICULTY_LEVELS,
  analyzeAnswerQuality,
  calculateNextDifficulty,
  generateContextualFollowUp,
  generateAdaptiveQuestion
} from '../services/adaptiveInterviewerService.js';
import * as store from '../services/userStorage.js';

// ==========================================
// 1. LOCAL TECHNICAL QUESTION BANK
// ==========================================

const questionBank = {
  react: [
    {
      difficulty: "Beginner",
      question: "What is the difference between props and state in React?"
    },
    {
      difficulty: "Intermediate",
      question: "What is the purpose of useEffect in React?"
    },
    {
      difficulty: "Advanced",
      question: "How does React reconciliation work?"
    }
  ],

  python: [
    {
      difficulty: "Beginner",
      question: "What is the difference between a list and a tuple in Python?"
    },
    {
      difficulty: "Intermediate",
      question: "What are decorators in Python?"
    },
    {
      difficulty: "Advanced",
      question: "What is the Global Interpreter Lock in Python?"
    }
  ],

  javascript: [
    {
      difficulty: "Beginner",
      question: "What is the difference between let, const, and var?"
    },
    {
      difficulty: "Intermediate",
      question: "What is asynchronous programming in JavaScript?"
    },
    {
      difficulty: "Advanced",
      question: "Explain the JavaScript event loop."
    }
  ],

  sql: [
    {
      difficulty: "Beginner",
      question: "What is a primary key in SQL?"
    },
    {
      difficulty: "Intermediate",
      question: "What is the difference between INNER JOIN and LEFT JOIN?"
    },
    {
      difficulty: "Advanced",
      question: "How can you optimize a slow SQL query?"
    }
  ],

  java: [
    {
      difficulty: "Beginner",
      question: "What is inheritance in Java?"
    },
    {
      difficulty: "Intermediate",
      question: "What is the difference between an abstract class and an interface?"
    },
    {
      difficulty: "Advanced",
      question: "How does garbage collection work in Java?"
    }
  ],

  c: [
    {
      difficulty: "Beginner",
      question: "What is the difference between a variable and a constant in C?"
    },
    {
      difficulty: "Intermediate",
      question: "What is a pointer in C programming?"
    },
    {
      difficulty: "Advanced",
      question: "Explain dynamic memory allocation using malloc and free."
    }
  ]
};

// ==========================================
// 2. DEFAULT TECHNICAL QUESTIONS
// ==========================================

const defaultTechnicalQuestions = [
  {
    skill: "Programming",
    difficulty: "Beginner",
    question: "What is the difference between a compiler and an interpreter?",
    source: "local",
    category: "Technical"
  },
  {
    skill: "Problem Solving",
    difficulty: "Intermediate",
    question: "How would you find the largest element in an array?",
    source: "local",
    category: "Technical"
  },
  {
    skill: "Software Engineering",
    difficulty: "Intermediate",
    question: "What is the purpose of Git in software development?",
    source: "local",
    category: "Technical"
  },
  {
    skill: "Programming",
    difficulty: "Intermediate",
    question: "Explain the difference between a stack and a queue.",
    source: "local",
    category: "Technical"
  }
];

// ==========================================
// 3. BEHAVIORAL QUESTIONS
// ==========================================

const behavioralQuestions = [
  {
    skill: "Communication",
    difficulty: "Intermediate",
    question:
      "Tell me about a challenging project you worked on. What difficulties did you face, and how did you overcome them?",
    source: "local",
    category: "Behavioral"
  },
  {
    skill: "Teamwork",
    difficulty: "Intermediate",
    question:
      "Describe a situation where you disagreed with a team member. How did you handle the situation?",
    source: "local",
    category: "Behavioral"
  }
];

// ==========================================
// 4. SITUATIONAL QUESTION
// ==========================================

const situationalQuestions = [
  {
    skill: "Problem Solving",
    difficulty: "Intermediate",
    question:
      "Imagine your application suddenly stops working just before an important demonstration. What steps would you take to identify and resolve the problem?",
    source: "local",
    category: "Situational"
  }
];

// ==========================================
// 5. SEPARATE KNOWN AND UNKNOWN SKILLS
// ==========================================

function separateSkills(candidateSkills = []) {
  const localQuestions = [];
  const unknownSkills = [];

  const skills = Array.isArray(candidateSkills)
    ? candidateSkills
    : [];

  const uniqueSkills = [
    ...new Set(
      skills
        .map((skill) => String(skill).trim())
        .filter(Boolean)
    )
  ];

  for (const skill of uniqueSkills) {
    const skillName = skill.toLowerCase();

    if (questionBank[skillName]) {
      questionBank[skillName].forEach((item) => {
        localQuestions.push({
          skill,
          difficulty: item.difficulty,
          question: item.question,
          source: "local",
          category: "Technical"
        });
      });
    } else {
      unknownSkills.push(skill);
    }
  }

  return {
    localQuestions,
    unknownSkills
  };
}

// Resume-based questions use actual resume excerpts, never invented experience.
// The extracted lines are only question context, not proof of experience.
function buildResumeQuestions(resumeText = "") {
  const lines = String(resumeText)
    .split(/\r?\n|[•●]/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length >= 25 && line.length <= 350);

  const candidates = lines.filter((line) =>
    /\b(project|internship|intern|developed|built|implemented|designed|created|led|research|hackathon|experience|achievement|application|system|website|model)\b/i.test(line) &&
    !/^(name|email|phone|address|contact|objective|summary)\s*:/i.test(line)
  );
  const unique = [...new Set(candidates.map((line) => line.toLowerCase()))]
    .map((lower) => candidates.find((line) => line.toLowerCase() === lower));
  const selected = unique.slice(0, 2);
  const questions = selected.map((claim, index) => ({
    category: "Resume-Based",
    skill: "Resume Experience",
    difficulty: "Intermediate",
    source: "resume",
    resumeClaim: claim,
    question: index === 0
      ? `Your resume mentions: "${claim}". Explain what you personally contributed, the tools you used, and the outcome.`
      : `Your resume mentions: "${claim}". Describe the technical decisions, challenges, and your specific role.`
  }));
  while (questions.length < 2) {
    questions.push({
      category: "Resume-Based",
      skill: "Project Reflection",
      difficulty: "Intermediate",
      source: "general",
      resumeClaim: "",
      question: questions.length === 0
        ? "Describe a project, internship, or learning activity you completed. What did you personally contribute?"
        : "Describe a technical challenge you faced in a project or learning activity and how you approached it."
    });
  }
  return questions;
}

// ==========================================
// ROLE-TARGETED QUESTIONS
// Generates role/company-specific questions
// so the mock interview reflects the actual
// target job, not just the candidate's skills.
// ==========================================

function buildRoleTargetedQuestions(targetInfo) {
  if (!targetInfo?.role || targetInfo.role === 'Software Engineer') return [];
  const { role, company, experienceLevel } = targetInfo;
  const companyCtx = company && company !== 'Target Company' ? ` at ${company}` : '';
  const levelCtx = experienceLevel ? ` (${experienceLevel})` : '';
  return [
    {
      skill: role,
      difficulty: 'Intermediate',
      question: `As a candidate for the ${role} position${companyCtx}${levelCtx}, describe how you would approach designing and shipping a new feature — from requirement gathering through to production deployment. What tools, processes, and practices would you follow?`,
      source: 'role-targeted',
      category: 'Technical'
    }
  ];
}

// ==========================================
// 6. SELECT EXACTLY 7 QUESTIONS
// ==========================================

function buildInterviewQuestions(
  localQuestions = [],
  geminiQuestions = [],
  redactedResumeText = "",
  roleTargetedQuestions = []
) {
  const technicalQuestions = [];
  const usedQuestions = new Set();

  function addQuestion(item) {
    if (!item || typeof item.question !== "string") {
      return;
    }

    const questionText = item.question.trim();

    if (!questionText) {
      return;
    }

    const questionKey = questionText.toLowerCase();

    if (usedQuestions.has(questionKey)) {
      return;
    }

    if (technicalQuestions.length >= 3) {
      return;
    }

    usedQuestions.add(questionKey);

    technicalQuestions.push({
      ...item,
      question: questionText,
      category: "Technical"
    });
  }

  // Role-targeted questions take first priority so they appear
  // in the interview regardless of local question bank coverage.
  roleTargetedQuestions.forEach(addQuestion);

  localQuestions.forEach(addQuestion);

  geminiQuestions.forEach(addQuestion);

  defaultTechnicalQuestions.forEach(addQuestion);

  return [
    ...technicalQuestions,
    behavioralQuestions[0],
    situationalQuestions[0],
    ...buildResumeQuestions(redactedResumeText)
  ];
}

// ==========================================
// DEMONSTRATION DATA — NOT AN AI ASSESSMENT
// ==========================================
const DEMO_RUBRICS = {
  Technical: [
    ["Technical Correctness", 4], ["Conceptual Understanding", 2],
    ["Completeness", 2], ["Example or Application", 1], ["Clarity", 1]
  ],
  Behavioral: [
    ["Relevant Situation", 2], ["Personal Responsibility", 2],
    ["Actions Taken", 3], ["Outcome and Learning", 2], ["Clarity", 1]
  ],
  Situational: [
    ["Problem Identification", 2], ["Proposed Actions", 3],
    ["Reasoning", 2], ["Practicality", 2], ["Clarity", 1]
  ],
  "Resume-Based": [
    ["Technical Explanation", 3], ["Personal Contribution", 3],
    ["Decisions and Challenges", 2], ["Outcome and Learning", 1], ["Clarity", 1]
  ]
};

function buildDemoEvaluation(answers) {
  // These scores are illustrative and DO NOT depend on the user's answers.
  const sampleScores = [8, 7, 8, 7, 8, 6, 7];
  const questionEvaluations = answers.map((item, index) => {
    let remaining = sampleScores[index] ?? 7;
    const rubricBreakdown = DEMO_RUBRICS[item.category].map(([label, maxScore], criterionIndex) => {
      const score = Math.min(maxScore, remaining);
      remaining -= score;
      return {
        key: `${criterionIndex}`,
        label,
        score,
        maxScore,
        explanation: "Illustrative criterion score for interface demonstration only."
      };
    });
    return {
      questionNumber: index + 1,
      category: item.category,
      question: item.question,
      answer: item.answer,
      score: sampleScores[index] ?? 7,
      rubricBreakdown,
      feedback: "Sample feedback: This is a demonstration of how Gemini feedback will appear.",
      improvement: "Sample suggestion: Include a specific example and explain your reasoning."
    };
  });
  const categoryScores = {};
  for (const category of ["Technical", "Behavioral", "Situational", "Resume-Based"]) {
    const selected = questionEvaluations.filter((q) => q.category === category);
    categoryScores[category] = selected.length
      ? Math.round(selected.reduce((sum, q) => sum + q.score, 0) / selected.length * 10) / 10
      : null;
  }
  return {
    status: "completed",
    source: "demo",
    overallScore: Math.round(questionEvaluations.reduce((sum, q) => sum + q.score, 0) / questionEvaluations.length * 10) / 10,
    categoryScores,
    questionEvaluations,
    strengths: ["Sample strength: Clear communication"],
    improvementAreas: ["Sample improvement area: More detailed examples"],
    recommendations: ["Sample recommendation: Practise explaining technical decisions"],
    summary: "DEMO DATA ONLY: Scores and comments are predefined examples, not an assessment of these answers.",
    resumeConsistency: {
      status: "DEMO_SAMPLE",
      findings: answers.filter((item) => item.category === "Resume-Based").map((item) => ({
        questionNumber: item.questionNumber,
        claimExcerpt: item.answer.slice(0, 200),
        status: "NOT_EVALUATED_DEMO",
        resumeEvidence: "",
        note: "Demo preview only. No Gemini comparison or evidence validation was performed."
      }))
    }
  };
}

// ==========================================
// 7. MAIN INTERVIEW COMPONENT
// ==========================================

// ==========================================
// MODE SELECTION SCREEN COMPONENT
// ==========================================
function ModeSelectionScreen({
  targetInfo,
  onSelectMode,
  selectedPersonality = 'professional',
  onSelectPersonality,
  selectedCategory = 'All',
  onSelectCategory
}) {
  const modes = [
    {
      id: 'ai-mock',
      icon: Brain,
      iconColor: 'text-indigo-400',
      iconBg: 'bg-indigo-500/10',
      borderColor: 'border-indigo-500/30',
      hoverBorder: 'hover:border-indigo-500/60',
      title: 'AI Mock Interview',
      description: 'Full adaptive interview with technical, behavioral, situational, and resume-based questions powered by AI.',
      badge: 'Recommended',
      badgeColor: 'bg-indigo-600 text-white',
      duration: '~20 min',
    },
    {
      id: 'role-specific',
      icon: User,
      iconColor: 'text-emerald-400',
      iconBg: 'bg-emerald-500/10',
      borderColor: 'border-emerald-500/30',
      hoverBorder: 'hover:border-emerald-500/60',
      title: 'Role Specific Questions',
      description: 'Curated questions tailored to your target role and company. Focused on domain expertise and cultural fit.',
      badge: 'Focused',
      badgeColor: 'bg-emerald-600 text-white',
      duration: '~15 min',
    },
    {
      id: 'technical',
      icon: FlaskConical,
      iconColor: 'text-violet-400',
      iconBg: 'bg-violet-500/10',
      borderColor: 'border-violet-500/30',
      hoverBorder: 'hover:border-violet-500/60',
      title: 'Technical Round',
      description: 'Deep-dive technical questions covering algorithms, data structures, system design, and coding concepts.',
      badge: 'Advanced',
      badgeColor: 'bg-violet-600 text-white',
      duration: '~25 min',
    },
  ];

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-white space-y-8">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold mb-2">Configure Adaptive AI Interview</h2>
        {targetInfo?.company && (
          <p className="text-slate-400 text-sm">
            Simulating interview bar for <span className="text-indigo-300 font-semibold">{targetInfo.role || 'Software Engineer'}</span> at <span className="text-indigo-300 font-semibold">{targetInfo.company}</span>
          </p>
        )}
        {!targetInfo?.company && (
          <p className="text-slate-400 text-sm">Select interviewer personality, round focus, and preparation mode</p>
        )}
      </div>

      {/* 1. Interviewer Personality Selector */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
            <span>Interviewer AI Persona</span>
            <span className="text-slate-500 font-normal">({Object.keys(INTERVIEW_PERSONALITIES).length} personalities available)</span>
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {Object.entries(INTERVIEW_PERSONALITIES).map(([pId, p]) => {
            const isSelected = selectedPersonality === pId;
            return (
              <button
                key={pId}
                type="button"
                onClick={() => onSelectPersonality && onSelectPersonality(pId)}
                className={`p-3.5 rounded-xl border text-left transition relative flex flex-col justify-between gap-2 ${
                  isSelected
                    ? 'bg-indigo-950/80 border-indigo-500 ring-2 ring-indigo-500/30'
                    : 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800 hover:border-slate-600'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span className="text-xs font-bold text-white leading-tight">{p.name.split('&')[0]}</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded font-mono font-semibold bg-slate-800 text-indigo-300 border border-slate-700">
                      {p.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">{p.description}</p>
                </div>
                {isSelected && (
                  <div className="flex items-center gap-1 text-[10px] text-indigo-400 font-semibold mt-1">
                    <CheckCircle className="w-3 h-3" />
                    <span>Active Persona</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Round Category Focus */}
      <div className="space-y-3">
        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">
          Round Focus / Category
        </label>
        <div className="flex flex-wrap gap-2">
          {['All', ...INTERVIEW_TYPES].map((cat) => {
            const isCatActive = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onSelectCategory && onSelectCategory(cat)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border transition ${
                  isCatActive
                    ? 'bg-indigo-600 border-indigo-500 text-white shadow-md shadow-indigo-600/30'
                    : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {cat === 'All' ? '🎯 Full Comprehensive Mix' : cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Mode cards */}
      <div className="space-y-3">
        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">
          Choose Practice Mode
        </label>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {modes.map((mode) => {
            const Icon = mode.icon;
            return (
              <div
                key={mode.id}
                className={`relative bg-slate-800/50 border ${mode.borderColor} ${mode.hoverBorder} rounded-2xl p-6 flex flex-col gap-4 transition-all cursor-pointer group`}
                onClick={() => onSelectMode(mode.id)}
              >
                {/* Badge */}
                <span className={`absolute top-4 right-4 text-[10px] font-bold px-2 py-0.5 rounded-full ${mode.badgeColor}`}>
                  {mode.badge}
                </span>

                {/* Icon */}
                <div className={`w-12 h-12 rounded-xl ${mode.iconBg} flex items-center justify-center`}>
                  <Icon className={`w-6 h-6 ${mode.iconColor}`} />
                </div>

                {/* Content */}
                <div className="flex-1">
                  <h3 className="font-bold text-white mb-2">{mode.title}</h3>
                  <p className="text-slate-400 text-sm leading-relaxed">{mode.description}</p>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-700">
                  <span className="text-xs text-slate-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {mode.duration}
                  </span>
                  <button
                    onClick={(e) => { e.stopPropagation(); onSelectMode(mode.id); }}
                    className={`text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-700 group-hover:bg-indigo-600 text-slate-300 group-hover:text-white transition`}
                  >
                    Start Interview →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tips */}
      <div className="bg-slate-800/40 border border-slate-700 rounded-xl p-4 text-sm text-slate-400 flex items-center gap-3">
        <Sparkles className="w-5 h-5 text-indigo-400 shrink-0" />
        <p className="text-xs leading-relaxed">
          <strong className="text-indigo-300">Adaptive AI active:</strong> Your interviewer will evaluate answer depth, dynamically raise or lower difficulty, and generate real-time follow-up challenges to test your technical decisions.
        </p>
      </div>
    </div>
  );
}

// ==========================================
// STAR Method Real-time Assessment Helper
// ==========================================
function analyzeSTAR(text) {
  if (!text || text.length < 15) return null;
  const lower = text.toLowerCase();
  const s = /(at|in|when|during|project|team|client|company|system|faced|situation)/i.test(lower);
  const t = /(task|goal|needed to|had to|objective|challenge|assigned|responsible|requirements)/i.test(lower);
  const a = /(i implemented|i built|i designed|i created|i resolved|i optimized|i led|i developed|i refactored|i wrote|we built)/i.test(lower);
  const r = /(result|increased|decreased|improved|reduced|percent|%|saved|boosted|achieved|delivered|metrics|latency)/i.test(lower);
  return { s, t, a, r, count: [s, t, a, r].filter(Boolean).length };
}

// ==========================================
// Intelligent Client-Side Evaluation Engine (Fallback when cloud LLM is unconfigured/cold)
// ==========================================
function isGibberishOrMeaningless(text, question) {
  if (!text || text.trim().length < 5) return true;
  const clean = text.trim();
  const lower = clean.toLowerCase();

  // Common random phrases or admissions of not knowing
  const randomPhrases = [
    'asdf', 'qwerty', 'random', 'blah', 'test', 'dont know', "don't know",
    'no idea', 'idk', 'nothing', 'na', 'n/a', 'skip', 'pass', 'whatever',
    'xyz', 'abc', 'hello', 'hi'
  ];

  if (randomPhrases.includes(lower)) return true;

  // Excessive repetition (e.g. "aaaaaaa", "asdfasdf", "test test test")
  if (/^(.)\1{4,}/.test(clean)) return true; // repeated single char
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= 2 && words.every(w => randomPhrases.includes(w.toLowerCase()))) return true;

  // Repetitive word spam (e.g. "python python python")
  if (words.length >= 3) {
    const unique = new Set(words.map(w => w.toLowerCase()));
    if (unique.size === 1) return true;
  }

  // Extreme ratio of non-alphabetic noise
  const alphaChars = clean.replace(/[^a-zA-Z]/g, '').length;
  if (clean.length >= 8 && alphaChars / clean.length < 0.35) return true;

  return false;
}

// OFFLINE ESTIMATE — used only when the user explicitly chooses it because the AI service is not
// available. It scores answer length and a few keywords. It is NOT an AI assessment and every
// screen that shows it says so (source: "offline-estimate").
function buildIntelligentClientEvaluation(answers, redactedResumeText = '', targetInfo = {}) {
  const role = targetInfo?.role || 'the target role';
  const company = targetInfo?.company || 'the target company';

  const questionEvaluations = answers.map((item, index) => {
    const text = (item.answer || '').trim();
    const wordCount = text.split(/\s+/).filter(Boolean).length;
    const lower = text.toLowerCase();

    // STRICT GIBBERISH / RANDOM STUFF DETECTION (Addresses Evaluator Issue #4)
    if (isGibberishOrMeaningless(text, item.question)) {
      const rubrics = DEMO_RUBRICS[item.category] || DEMO_RUBRICS.Technical;
      const rubricBreakdown = rubrics.map(([label, maxScore], criterionIndex) => ({
        key: `${criterionIndex}`,
        label,
        score: 0,
        maxScore,
        explanation: `No credit awarded: response was identified as random, irrelevant, or non-responsive.`
      }));

      return {
        questionNumber: index + 1,
        category: item.category,
        question: item.question,
        answer: item.answer,
        score: 0,
        rubricBreakdown,
        feedback: `Zero score: Answer provided does not address the question and contains meaningless or random text.`,
        improvement: `Answer technical and behavioral questions using relevant domain concepts, architectural examples, or the STAR framework.`
      };
    }

    // Meaningful answer grading based on substance & domain terms
    let baseScore = 4; // Start from honest base
    if (wordCount >= 40) baseScore += 2;
    else if (wordCount >= 20) baseScore += 1;
    else if (wordCount < 8) baseScore -= 1;

    let specificFeedback = '';
    let improvement = '';

    if (item.category === 'Technical') {
      const hasTechTerms = /(api|component|state|hook|async|await|database|sql|nosql|query|performance|cache|latency|scale|docker|architecture|algorithm|complexity|o\(|function|class|index|rest|crud|schema|endpoint)/i.test(lower);
      if (hasTechTerms) baseScore += 2;
      else baseScore -= 1;

      specificFeedback = hasTechTerms
        ? `Strong technical articulation. You demonstrated clear architectural and domain understanding suitable for ${role} benchmarks at ${company}.`
        : `Answer lacks core technical depth or domain keywords for ${role}.`;
      improvement = `Deepen code-level specifics by detailing error handling, edge cases, or asymptotic time/space complexity.`;
    } else if (item.category === 'Behavioral') {
      const star = analyzeSTAR(text);
      if (star && star.count >= 3) baseScore += 2;
      else if (star && star.count >= 2) baseScore += 1;
      else baseScore -= 1;

      specificFeedback = star && star.count >= 3
        ? `Excellent STAR structure! Clearly outlined the situation, specific actions taken, and measurable impact.`
        : `Answer could be strengthened by explicitly outlining your specific Action taken and quantifiable Result.`;
      improvement = `Adopt the STAR framework explicitly: define the Situation, your specific Task, individual Actions taken, and quantifiable Results achieved.`;
    } else if (item.category === 'Situational') {
      const hasProblemSolving = /(first|analyze|investigate|collaborate|communicate|prioritize|trade-off|monitor|root cause|mitigat)/i.test(lower);
      if (hasProblemSolving) baseScore += 2;
      specificFeedback = hasProblemSolving
        ? `Demonstrates mature engineering judgment and structured troubleshooting under realistic workplace conditions.`
        : `Consider mentioning structured debugging steps, monitoring metrics, and root cause mitigation strategies.`;
      improvement = `Highlight stakeholder communication and proactive preventive measures alongside immediate technical fixes.`;
    } else {
      // Resume-Based
      const hasSpecifics = /(project|built|team|designed|implemented|stack|system|lead|metric|users|feature)/i.test(lower);
      if (hasSpecifics) baseScore += 2;
      specificFeedback = hasSpecifics
        ? `Good ownership demonstrated regarding your project contributions and architectural decisions.`
        : `Provide more specific technical metrics and personal ownership regarding your project experience.`;
      improvement = `Tie your project decisions back to business outcomes and technical metrics you personally influenced.`;
    }

    const finalScore = Math.max(1, Math.min(10, baseScore));

    // Rubric breakdown proportional to score
    let remaining = finalScore;
    const rubrics = DEMO_RUBRICS[item.category] || DEMO_RUBRICS.Technical;
    const rubricBreakdown = rubrics.map(([label, maxScore], criterionIndex) => {
      const cScore = Math.min(maxScore, Math.max(0, Math.round((remaining / (rubrics.length * 2)) * maxScore)));
      remaining = Math.max(0, remaining - cScore);
      return {
        key: `${criterionIndex}`,
        label,
        score: Math.min(maxScore, cScore),
        maxScore,
        explanation: cScore > 0
          ? `Demonstrated competent proficiency in ${label.toLowerCase()} aligning with ${company} standards.`
          : `Insufficient technical evidence provided for ${label.toLowerCase()}.`
      };
    });

    return {
      questionNumber: index + 1,
      category: item.category,
      question: item.question,
      answer: item.answer,
      score: finalScore,
      rubricBreakdown,
      feedback: specificFeedback,
      improvement
    };
  });

  const categoryScores = {};
  for (const category of ["Technical", "Behavioral", "Situational", "Resume-Based"]) {
    const selected = questionEvaluations.filter((q) => q.category === category);
    categoryScores[category] = selected.length
      ? Math.round(selected.reduce((sum, q) => sum + q.score, 0) / selected.length * 10) / 10
      : null;
  }

  const overallScore = Math.round(
    questionEvaluations.reduce((sum, q) => sum + q.score, 0) / questionEvaluations.length * 10
  ) / 10;

  // Resume consistency check (keyword overlap only)
  const resumeLower = (redactedResumeText || '').toLowerCase();
  const hasResume = Boolean(redactedResumeText && redactedResumeText.trim());
  const findings = answers
    .filter((item) => item.category === "Resume-Based")
    .map((item) => {
      const ansLower = (item.answer || '').toLowerCase();
      const words = ansLower.split(/\s+/).filter(w => w.length > 4);
      const matched = hasResume ? words.filter(w => resumeLower.includes(w)) : [];
      const isSupported = hasResume && matched.length >= 2;
      return {
        questionNumber: item.questionNumber,
        claimExcerpt: item.answer.slice(0, 150) + (item.answer.length > 150 ? '...' : ''),
        status: isSupported ? 'SUPPORTED' : 'INSUFFICIENT_EVIDENCE',
        resumeEvidence: isSupported ? `Words from your answer that also appear in your resume: ${matched.slice(0, 4).join(', ')}` : '',
        note: !hasResume
          ? 'No resume was analysed in this session, so this answer could not be compared with one.'
          : isSupported
          ? 'Several words in this answer also appear in your resume (keyword overlap only).'
          : 'Fewer than two words from this answer were found in your resume.'
      };
    });

  // Feedback derived from the scores above — no praise or advice that does not depend on the answers.
  const categoriesWithScores = Object.entries(categoryScores).filter(([, v]) => v !== null);
  const strongest = [...categoriesWithScores].sort((a, b) => b[1] - a[1])[0];
  const weakest = [...categoriesWithScores].sort((a, b) => a[1] - b[1])[0];
  const lowQuestions = questionEvaluations.filter((q) => q.score <= 5).slice(0, 3);

  return {
    status: "completed",
    source: "offline-estimate",
    notice: 'Offline estimate: scored from answer length and a few keywords, not by an AI model. Treat it as a rough guide.',
    overallScore,
    categoryScores,
    questionEvaluations,
    strengths: strongest && strongest[1] >= 6
      ? [`Your ${strongest[0]} answers scored highest (${strongest[1]}/10 on this estimate).`]
      : [],
    improvementAreas: [
      ...(weakest && weakest[1] < 7 ? [`${weakest[0]} answers scored lowest (${weakest[1]}/10 on this estimate).`] : []),
      ...lowQuestions.map((q) => `Question ${q.questionNumber} (${q.category}): ${q.improvement}`)
    ],
    recommendations: lowQuestions.map((q) => q.improvement).filter((v, i, a) => a.indexOf(v) === i),
    summary: `Offline estimate for ${answers.length} answered question${answers.length === 1 ? '' : 's'} for ${role} at ${company}: ${overallScore}/10. This is based on answer length and keywords only.`,
    resumeConsistency: {
      status: !findings.length ? 'NOT_CHECKED' : findings.every(f => f.status === 'SUPPORTED') ? 'CONSISTENT' : 'INSUFFICIENT_EVIDENCE',
      findings
    }
  };
}

export default function InterviewPanel({
  targetInfo,
  candidateSkills = [],
  redactedResumeText = "",
  drillPreset = null,
  onEvaluationComplete = null
}) {
  // Mode selection — null means show mode picker
  const [interviewMode, setInterviewMode] = useState(drillPreset ? 'ai-mock' : null);
  const [selectedPersonality, setSelectedPersonality] = useState(drillPreset?.suggestedPersonality || 'professional');
  const [selectedCategory, setSelectedCategory] = useState(drillPreset?.presetType || 'All');
  const [currentDifficulty, setCurrentDifficulty] = useState(drillPreset?.difficulty || 'Intermediate');

  const [followUpQuestion, setFollowUpQuestion] = useState(null);
  const [isGeneratingFollowUp, setIsGeneratingFollowUp] = useState(false);
  const [followUpAnswer, setFollowUpAnswer] = useState("");

  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answer, setAnswer] = useState("");
  const [answers, setAnswers] = useState([]);
  const [completed, setCompleted] = useState(false);

  // AI evaluation states
  const [evaluation, setEvaluation] = useState(null);
  const [evaluating, setEvaluating] = useState(false);
  const [evaluationError, setEvaluationError] = useState("");
  const [reportSaved, setReportSaved] = useState(false);

  // Tell the app when a real evaluation of real answers exists, so progress and the leaderboard
  // are based on completed interviews only. Demo output and "unavailable" are never reported.
  useEffect(() => {
    if (!evaluation || evaluation.status !== "completed" || evaluation.source === "demo") return;
    if (typeof onEvaluationComplete === "function") {
      onEvaluationComplete({ evaluation, targetInfo, category: selectedCategory });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evaluation]);

  // Voice AI States
  const [isListening, setIsListening] = useState(false);
  const [isSpeakingQuestion, setIsSpeakingQuestion] = useState(false);
  const [isCodeEditorOpen, setIsCodeEditorOpen] = useState(false);
  const recognitionRef = useRef(null);

  // Stop speech when component unmounts or question changes
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch (_) {}
      }
    };
  }, []);

  // Text-to-Speech: AI Interviewer speaks the question
  const toggleSpeakQuestion = (text) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      alert('Speech synthesis is not supported in your browser.');
      return;
    }

    if (isSpeakingQuestion) {
      window.speechSynthesis.cancel();
      setIsSpeakingQuestion(false);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.95;
    utterance.pitch = 1.0;
    utterance.onend = () => setIsSpeakingQuestion(false);
    utterance.onerror = () => setIsSpeakingQuestion(false);
    setIsSpeakingQuestion(true);
    window.speechSynthesis.speak(utterance);
  };

  // Speech-to-Text: Microphone voice answering
  const toggleListening = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Speech recognition is not supported in this browser. Please use Chrome, Safari, or Edge.');
      return;
    }

    if (isListening) {
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch (_) {}
      }
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.lang = 'en-US';

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event) => {
        let currentTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          currentTranscript += event.results[i][0].transcript;
        }
        if (currentTranscript.trim()) {
          setAnswer((prev) => {
            const separator = prev && !prev.endsWith(' ') ? ' ' : '';
            return prev + separator + currentTranscript.trim();
          });
        }
      };

      recognition.onerror = (err) => {
        console.warn('Speech recognition error:', err);
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (e) {
      console.warn('Speech recognition start failed:', e);
      setIsListening(false);
    }
  };

  const skillsKey = JSON.stringify(
    Array.isArray(candidateSkills) ? candidateSkills : []
  );

  // ==========================================
  // 8. LOAD INTERVIEW QUESTIONS (triggered once mode is chosen)
  // ==========================================

  useEffect(() => {
    if (!interviewMode) return; // Don't load until mode is picked
    const controller = new AbortController();

    async function loadQuestions() {
      setLoading(true);
      setError("");

      setCurrentQuestion(0);
      setAnswer("");
      setAnswers([]);
      setCompleted(false);

      setEvaluation(null);
      setEvaluationError("");
      setEvaluating(false);

      const skills = JSON.parse(skillsKey);

      const {
        localQuestions,
        unknownSkills
      } = separateSkills(skills);

      let geminiQuestions = [];

      if (
        unknownSkills.length > 0 &&
        localQuestions.length < 3
      ) {
        try {
          const response = await fetch(
            "/api/resume/generate-questions",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json"
              },
              body: JSON.stringify({
                skills: unknownSkills
              }),
              signal: controller.signal
            }
          );

          if (!response.ok) {
            throw new Error(
              `Gemini question request failed: ${response.status}`
            );
          }

          const data = await response.json();

          if (
            !data.success ||
            !Array.isArray(data.questions)
          ) {
            throw new Error(
              "Invalid questions received from Gemini."
            );
          }

          geminiQuestions = data.questions
            .filter(
              (item) =>
                item &&
                typeof item.question === "string" &&
                item.question.trim()
            )
            .map((item) => ({
              skill:
                item.skill ||
                unknownSkills[0] ||
                "Technical",
              difficulty:
                item.difficulty ||
                "Intermediate",
              question: item.question,
              source: "gemini",
              category: "Technical"
            }));

        } catch (err) {
          if (controller.signal.aborted) {
            return;
          }

          // Handled: the interview continues with the local question bank and the user is told so below.
          console.warn(
            "Gemini question generation failed:",
            err
          );

          setError(
            "Gemini questions are temporarily unavailable. " +
            "Your interview will continue using the local question bank."
          );
        }
      }

      if (controller.signal.aborted) {
        return;
      }

      const finalQuestions = buildInterviewQuestions(
        localQuestions,
        geminiQuestions,
        redactedResumeText,
        buildRoleTargetedQuestions(targetInfo)
      );

      setQuestions(finalQuestions);
      setLoading(false);
    }

    loadQuestions();

    return () => {
      controller.abort();
    };
  }, [skillsKey, redactedResumeText, interviewMode]);

  // ==========================================
  // 9. HANDLE NEXT QUESTION
  // ==========================================

  const handleNext = () => {
    if (!answer.trim()) {
      alert(
        "Please enter your answer before continuing."
      );
      return;
    }

    const question = questions[currentQuestion];
    const quality = analyzeAnswerQuality(answer.trim(), question.question);
    const nextDiff = calculateNextDifficulty(currentDifficulty, quality.quality);
    setCurrentDifficulty(nextDiff);

    const finalAnswer = answer.trim() + (followUpAnswer.trim() ? `\n[Follow-Up Defense]: ${followUpAnswer.trim()}` : '');

    const updatedAnswers = [
      ...answers,
      {
        questionNumber: currentQuestion + 1,
        category: question.category,
        skill: question.skill,
        difficulty: currentDifficulty,
        question: question.question,
        answer: finalAnswer,
        source: question.source,
        resumeClaim: question.resumeClaim || "",
        qualityAnalysis: quality,
        followUp: followUpQuestion ? { question: followUpQuestion.question, answer: followUpAnswer.trim() } : null
      }
    ];

    setAnswers(updatedAnswers);
    setAnswer("");
    setFollowUpQuestion(null);
    setFollowUpAnswer("");

    if (currentQuestion < questions.length - 1) {
      setCurrentQuestion(currentQuestion + 1);
    } else {
      setCompleted(true);
    }
  };

  // ==========================================
  // 10. AI EVALUATION
  // ==========================================

  // When the AI service cannot be used we say why and let the user choose: retry, or an
  // explicitly-labelled offline estimate. Nothing is substituted silently.
  const markUnavailable = (reason, message) => {
    setEvaluation({ status: "unavailable", reason, message });
  };

  const handleEvaluate = async () => {
    if (evaluating || !completed) {
      return;
    }

    setEvaluating(true);
    setEvaluationError("");

    try {
      const response = await fetch(
        "/api/resume/evaluate-interview",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            answers,
            redactedResumeText
          })
        }
      );

      const responseText = await response.text();

      let data;
      try {
        data = JSON.parse(responseText);
      } catch {
        markUnavailable("server", "The server did not return a usable response. Make sure it is running (npm run server), then retry.");
        return;
      }

      // The backend reports that the Gemini key is missing or the service refused the request
      if (data?.evaluation?.status === "unavailable") {
        markUnavailable("ai-not-configured", data.evaluation.message || "The AI evaluation service is not configured on this server (no GEMINI_API_KEY).");
        return;
      }

      if (!response.ok || !data.success || !data.evaluation) {
        markUnavailable("server-error", data?.error || `The evaluation request failed (HTTP ${response.status}). Please retry.`);
        return;
      }

      setEvaluation(data.evaluation);

    } catch (err) {
      markUnavailable("network", "The server could not be reached, so the AI evaluation could not run. Check that it is running, then retry.");
    } finally {
      setEvaluating(false);
    }
  };

  const handleOfflineEstimate = () => {
    setEvaluation(buildIntelligentClientEvaluation(answers, redactedResumeText, targetInfo));
    setEvaluationError("");
  };

  const handleDemoEvaluation = () => {
    if (!completed || answers.length !== 7) return;
    setEvaluation(buildDemoEvaluation(answers));
    setEvaluationError("");
  };

  // ==========================================
  // 11. RESTART INTERVIEW
  // ==========================================

  const restartInterview = () => {
    setCurrentQuestion(0);
    setAnswer("");
    setAnswers([]);
    setCompleted(false);
    setEvaluation(null);
    setEvaluationError("");
    setEvaluating(false);
    setInterviewMode(null); // Return to mode selection
  };

  // ==========================================
  // 12. LOADING SCREEN
  // ==========================================

  // Show mode selection screen first
  if (!interviewMode) {
    return (
      <ModeSelectionScreen
        targetInfo={targetInfo}
        selectedPersonality={selectedPersonality}
        onSelectPersonality={setSelectedPersonality}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        onSelectMode={(mode) => {
          setInterviewMode(mode);
        }}
      />
    );
  }

  if (loading) {
    return (
      <div className="bg-slate-900 p-8 rounded-2xl border border-slate-800 text-white">

        <h2 className="text-2xl font-bold mb-4">
          Preparing Your Interview...
        </h2>

        <p className="text-indigo-400">
          Selecting technical, behavioral, situational, and resume-based questions.
        </p>

      </div>
    );
  }

  // ==========================================
  // 13. INTERVIEW USER INTERFACE
  // ==========================================

  return (
    <div className="bg-slate-900 p-8 rounded-2xl border border-slate-800 text-white">

      <div className="flex items-center justify-between mb-2">
        <h2 className="text-2xl font-bold flex items-center gap-2 flex-wrap">
          <span>Adaptive AI Mock Interview</span>
          {targetInfo?.company && (
            <span className="text-indigo-400 font-normal text-lg">
              • {targetInfo.role || 'Software Engineer'} @ {targetInfo.company}
            </span>
          )}
        </h2>
        <button
          onClick={() => setInterviewMode(null)}
          className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 transition"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Change Mode</span>
        </button>
      </div>

      <p className="text-slate-400 mb-6 text-sm">
        Complete 7 interview questions customized for {targetInfo?.company ? `${targetInfo.company} hiring benchmarks` : 'technical hiring evaluations'}, covering technical depth, behavioral scenarios, and resume verification.
      </p>

      {/* QUESTION GENERATION WARNING */}

      {error && (
        <div className="bg-amber-950/30 border border-amber-700 rounded-xl p-4 mb-6">
          <p className="text-amber-400">
            {error}
          </p>
        </div>
      )}

      {/* ====================================== */}
      {/* INTERVIEW QUESTIONS */}
      {/* ====================================== */}

      {!completed && questions.length > 0 ? (
        <>

          {/* QUESTION PROGRESS */}

          <div className="mb-6">

            <p className="text-indigo-400 mb-3">
              Question {currentQuestion + 1} of {questions.length}
            </p>

            <div className="w-full bg-slate-800 rounded-full h-2">

              <div
                className="bg-indigo-500 h-2 rounded-full transition-all duration-300"
                style={{
                  width: `${
                    ((currentQuestion + 1) / questions.length) * 100
                  }%`
                }}
              />

            </div>

          </div>

          {/* QUESTION CATEGORY */}

          <div className="flex flex-wrap gap-2.5 mb-5 items-center">
            <span className="bg-indigo-950 text-indigo-300 px-3 py-1.5 rounded-lg text-xs font-semibold border border-indigo-500/30">
              {questions[currentQuestion].category}
            </span>

            <span className="bg-slate-800 text-slate-300 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-700">
              Skill: {questions[currentQuestion].skill}
            </span>

            {/* Dynamic Difficulty Badge */}
            <span className={`px-3 py-1.5 rounded-lg text-xs font-bold font-mono border ${
              currentDifficulty === 'Staff'
                ? 'bg-purple-950/80 text-purple-300 border-purple-500/40'
                : currentDifficulty === 'Advanced'
                  ? 'bg-amber-950/80 text-amber-300 border-amber-500/40'
                  : currentDifficulty === 'Intermediate'
                    ? 'bg-blue-950/80 text-blue-300 border-blue-500/40'
                    : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}>
              ⚡ Dynamic Difficulty: {currentDifficulty}
            </span>

            {/* Interviewer Persona Badge */}
            <span className="bg-slate-800/80 text-indigo-300 px-3 py-1.5 rounded-lg text-xs font-medium border border-indigo-500/20 flex items-center gap-1.5">
              <span>Persona:</span>
              <strong className="text-white">{INTERVIEW_PERSONALITIES[selectedPersonality]?.name.split('&')[0]}</strong>
              <span className="text-[10px] text-slate-400">({INTERVIEW_PERSONALITIES[selectedPersonality]?.badge})</span>
            </span>
          </div>

          {/* QUESTION SOURCE */}

          <p className="text-sm text-emerald-400 mb-4">
            Source:{" "}
            {questions[currentQuestion].source === "gemini"
              ? "Gemini AI"
              : questions[currentQuestion].source === "resume"
                 ? "Your Redacted Resume"
                 : questions[currentQuestion].source === "general"
                   ? "General Reflection"
                   : questions[currentQuestion].source === "role-targeted"
                     ? `Role-Targeted (${targetInfo?.role || 'Engineering'})`
                     : "Local Question Bank"}
          </p>

          {/* QUESTION */}
          <div className="flex items-start justify-between gap-4 mb-6">
            <h3 className="text-xl font-semibold leading-relaxed">
              {questions[currentQuestion].question}
            </h3>
            <button
              type="button"
              onClick={() => toggleSpeakQuestion(questions[currentQuestion].question)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition ${
                isSpeakingQuestion
                  ? 'bg-amber-600/30 text-amber-300 border border-amber-500/40 animate-pulse'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
              }`}
              title="Listen to AI interviewer speak this question"
            >
              {isSpeakingQuestion ? (
                <>
                  <VolumeX className="w-3.5 h-3.5 text-amber-400" />
                  <span>Stop Speaking</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-indigo-400" />
                  <span>🔊 Read Aloud</span>
                </>
              )}
            </button>
          </div>

          {/* ANSWER INPUT & VOICE RECORDING CONTROLS */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-400">
                Your Answer
              </label>

              <div className="flex items-center gap-2">
                {/* Code Sandbox Toggle Button */}
                <button
                  type="button"
                  onClick={() => setIsCodeEditorOpen(!isCodeEditorOpen)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                    isCodeEditorOpen
                      ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/20'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                  }`}
                >
                  <span>💻 {isCodeEditorOpen ? 'Text Mode' : 'Code Sandbox'}</span>
                </button>

                {/* Voice Answer Button */}
                <button
                  type="button"
                  onClick={toggleListening}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                    isListening
                      ? 'bg-red-500 text-white animate-pulse shadow-lg shadow-red-500/30'
                      : 'bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-300'
                  }`}
                >
                  {isListening ? (
                    <>
                      <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                      <Mic className="w-3.5 h-3.5" />
                      <span>Listening... Speak now</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5" />
                      <span>🎙️ Answer with Voice</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {isCodeEditorOpen ? (
              <Suspense fallback={<div className="p-4 text-xs text-slate-400">Loading Code Sandbox...</div>}>
                <CodeSandbox
                  question={questions[currentQuestion]?.question}
                  onSubmit={({ code, language, passed, failed, timeMs }) => {
                    setAnswer(`// Solution (${language}) - Passed: ${passed}, Failed: ${failed} (${timeMs}ms)\n\n${code}`);
                    setIsCodeEditorOpen(false);
                  }}
                  onSkip={() => setIsCodeEditorOpen(false)}
                />
              </Suspense>
            ) : (
              <textarea
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder={isListening ? "Listening to your voice... Speak clearly into your microphone." : "Type your answer here or click 'Answer with Voice'..."}
                rows={6}
                className={`w-full p-4 rounded-xl bg-slate-950 border ${
                  isListening ? 'border-red-500/60 ring-2 ring-red-500/20' : 'border-slate-700'
                } text-white focus:outline-none focus:border-indigo-500 transition`}
              />
            )}

            {/* Live Answer Quality Indicator */}
            {(() => {
              if (!answer || answer.trim().length < 8) return null;
              const quality = analyzeAnswerQuality(answer, questions[currentQuestion]?.question);
              const qualityConfig = {
                strong: { bg: 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300', label: 'Strong & Detailed' },
                vague: { bg: 'bg-amber-950/60 border-amber-500/40 text-amber-300', label: 'Vague / High-Level' },
                incomplete: { bg: 'bg-orange-950/60 border-orange-500/40 text-orange-300', label: 'Incomplete' },
                incorrect: { bg: 'bg-red-950/60 border-red-500/40 text-red-300', label: 'Needs Depth / Review' }
              };
              const cfg = qualityConfig[quality.quality] || qualityConfig.vague;
              return (
                <div className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${cfg.bg}`}>
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span><strong>Answer Depth:</strong> {cfg.label} — {quality.feedback}</span>
                  </div>
                  {quality.indicators?.length > 0 && (
                    <span className="font-mono text-[10px] text-slate-400">
                      Signals: {quality.indicators.slice(0, 3).join(', ')}
                    </span>
                  )}
                </div>
              );
            })()}

            {/* AI Contextual Follow-Up Trigger */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={isGeneratingFollowUp || !answer.trim() || answer.trim().length < 15}
                onClick={async () => {
                  setIsGeneratingFollowUp(true);
                  try {
                    const curQ = questions[currentQuestion];
                    const res = await generateContextualFollowUp({
                      question: curQ.question,
                      answer: answer.trim(),
                      personality: selectedPersonality,
                      category: curQ.category || 'Technical'
                    });
                    setFollowUpQuestion(res);
                  } catch (err) {
                    console.warn("Follow-up error:", err);
                  } finally {
                    setIsGeneratingFollowUp(false);
                  }
                }}
                className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-indigo-950/80 hover:bg-indigo-900 border border-indigo-500/40 text-indigo-300 text-xs font-semibold transition disabled:opacity-50"
              >
                <Brain className="w-3.5 h-3.5 text-indigo-400" />
                <span>{isGeneratingFollowUp ? 'AI Interviewer Analyzing...' : '⚡ Probe Technical Decisions (AI Follow-Up)'}</span>
              </button>
              <span className="text-[11px] text-slate-500">Generates contextual cross-examination based on what you typed</span>
            </div>

            {/* AI Follow-Up Question Card */}
            {followUpQuestion && (
              <div className="bg-indigo-950/60 border border-indigo-500/40 rounded-xl p-4 space-y-3 animate-fade-in">
                <div className="flex items-center justify-between text-xs font-bold text-indigo-300">
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-indigo-400" />
                    Interviewer Cross-Examination ({INTERVIEW_PERSONALITIES[selectedPersonality]?.name.split('&')[0]})
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-900 text-indigo-200 border border-indigo-500/30 font-mono">
                    {followUpQuestion.type}
                  </span>
                </div>
                <p className="text-sm text-white font-medium italic">"{followUpQuestion.question}"</p>
                {followUpQuestion.reasoning && (
                  <p className="text-xs text-slate-400">Context: {followUpQuestion.reasoning}</p>
                )}
                <div>
                  <textarea
                    value={followUpAnswer}
                    onChange={(e) => setFollowUpAnswer(e.target.value)}
                    placeholder="Defend your architectural choice or explain your technical decision..."
                    rows={3}
                    className="w-full p-3 rounded-lg bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-indigo-500 transition"
                  />
                </div>
              </div>
            )}

            {/* STAR Framework Real-time Assessment Coach */}
            {(() => {
              const star = analyzeSTAR(answer);
              if (!star) return null;
              return (
                <div className="bg-slate-800/40 border border-slate-700 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                    <span className="font-semibold text-slate-200">STAR Method Real-Time Alignment:</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span className={`px-2 py-0.5 rounded ${star.s ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-slate-800 text-slate-500'}`}>
                      S: Situation {star.s ? '✓' : '—'}
                    </span>
                    <span className={`px-2 py-0.5 rounded ${star.t ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-slate-800 text-slate-500'}`}>
                      T: Task {star.t ? '✓' : '—'}
                    </span>
                    <span className={`px-2 py-0.5 rounded ${star.a ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-slate-800 text-slate-500'}`}>
                      A: Action {star.a ? '✓' : '—'}
                    </span>
                    <span className={`px-2 py-0.5 rounded ${star.r ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'}`}>
                      R: Result {star.r ? '✓' : '(add % / metrics)'}
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* NEXT BUTTON */}
          <button
            onClick={handleNext}
            className="mt-5 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 rounded-xl font-semibold"
          >
            {currentQuestion === questions.length - 1
              ? "Finish Interview"
              : "Next Question"}
          </button>

        </>

      ) : completed ? (

        // ======================================
        // INTERVIEW COMPLETION SCREEN
        // ======================================

        <>

          {/* ====================================== */}
          {/* PRE-EVALUATION TRIGGER & REPORT BANNER */}
          {/* ====================================== */}
          {evaluation?.status !== "completed" && (
            <div className="space-y-6 mb-6">
              <div className="bg-gradient-to-r from-emerald-950/40 to-slate-900 border border-emerald-500/30 rounded-2xl p-6 sm:p-8">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                  <div>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold mb-3">
                      <CheckCircle className="w-3.5 h-3.5" />
                      All {answers.length} Questions Answered
                    </div>
                    <h3 className="text-2xl font-bold text-white mb-2">
                      Ready for AI Performance Evaluation
                    </h3>
                    <p className="text-slate-400 text-sm max-w-xl">
                      Your responses across Technical, Behavioral, and Resume-Based questions have been recorded. Generate your score report, rubric feedback, and 3-week study roadmap.
                    </p>
                  </div>

                  <button
                    onClick={handleEvaluate}
                    disabled={evaluating}
                    className="px-6 py-3.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl font-bold text-sm shadow-xl shadow-indigo-600/30 transition flex items-center gap-2 flex-shrink-0 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {evaluating
                        ? "Evaluating Answers..."
                        : evaluation?.status === "unavailable"
                        ? "Retry AI Evaluation"
                        : "Generate AI Evaluation & Report"}
                    </span>
                  </button>
                </div>

                {evaluationError && (
                  <p className="text-amber-400 mt-4 text-xs font-medium" role="alert">
                    {evaluationError}
                  </p>
                )}
              </div>

              {/* Review Recorded Answers (Collapsible) */}
              <details className="group bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden transition">
                <summary className="px-6 py-4 cursor-pointer font-semibold text-sm text-slate-300 hover:text-white flex items-center justify-between select-none">
                  <span>Review Your Recorded Answers ({answers.length})</span>
                  <span className="text-xs text-indigo-400 group-open:rotate-180 transition-transform">▼</span>
                </summary>
                <div className="p-6 pt-2 space-y-4 border-t border-slate-800/60">
                  {answers.map((item, index) => (
                    <div key={index} className="bg-slate-950 border border-slate-800 rounded-xl p-4">
                      <p className="text-indigo-400 text-xs font-semibold mb-1">
                        Question {item.questionNumber} • {item.category}
                      </p>
                      <h4 className="font-semibold text-white text-sm mb-2">{item.question}</h4>
                      <p className="text-slate-300 text-xs whitespace-pre-wrap leading-relaxed">{item.answer}</p>
                    </div>
                  ))}
                </div>
              </details>
            </div>
          )}

          {/* ====================================== */}
          {/* GEMINI UNAVAILABLE MESSAGE */}
          {/* ====================================== */}

          {evaluation?.status === "unavailable" && (
            <div role="alert" data-testid="evaluation-unavailable" className="bg-amber-950/30 border border-amber-500/40 rounded-2xl p-6 mb-6">
              <h3 className="text-lg font-bold text-amber-300 mb-2">
                AI evaluation is not available right now
              </h3>
              <p className="text-slate-300 text-sm mb-2 leading-relaxed">
                {evaluation.message || "The AI evaluation service could not be used."}
              </p>
              <p className="text-slate-400 text-xs mb-4 leading-relaxed">
                Your answers are kept only while you stay on this page, so do not leave it yet. You can retry once the problem is fixed. Alternatively you can generate an <strong>offline estimate</strong>: it only looks at answer length and a few keywords, it is clearly labelled as an estimate, and it is not an AI assessment.
              </p>
              <button
                type="button"
                onClick={handleOfflineEstimate}
                className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Generate offline estimate instead</span>
              </button>
            </div>
          )}

          {/* ====================================== */}
          {/* FINAL REPORT - ONLY IF COMPLETED */}
          {/* ====================================== */}

          {evaluation?.status === "completed" && (

            <div className="space-y-6 mb-6">

              {/* ======================================================== */}
              {/* SCREEN 6: REDESIGNED INTERVIEW RESULTS & STUDY PLAN      */}
              {/* ======================================================== */}
              <div className="space-y-6 mb-8">
                {/* Top Success Banner */}
                <div className="bg-gradient-to-r from-emerald-950/60 to-slate-900 border border-emerald-500/40 rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
                      <CheckCircle className="w-6 h-6 text-emerald-400" />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-white flex items-center gap-2">
                        Interview Completed!
                        {evaluation.source === "demo" && (
                          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300">
                            Demo Mode
                          </span>
                        )}
                        {evaluation.source === "offline-estimate" && (
                          <span data-testid="estimate-badge" className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300">
                            Offline estimate
                          </span>
                        )}
                      </h3>
                      <p className="text-slate-400 text-sm mt-0.5">
                        {evaluation.source === "offline-estimate"
                          ? evaluation.notice
                          : evaluation.source === "demo"
                          ? "This is a demonstration with illustrative scores that do not depend on your answers."
                          : "Here's your performance summary and question rubric breakdown."}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <button
                      onClick={() => {
                        window.print();
                      }}
                      className="flex items-center gap-2 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-indigo-600/20 transition"
                      title="Print or Save as PDF"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print / PDF</span>
                    </button>
                    <button
                      onClick={() => {
                        const reportText = `INTERVIEW PERFORMANCE REPORT
Role: ${targetInfo?.role || 'Software Engineer'}
Company: ${targetInfo?.company || 'Target Company'}
Date: ${new Date().toLocaleDateString()}
Overall Score: ${evaluation.overallScore}/10 (${evaluation.source === 'demo' ? 'Demo Mode' : evaluation.source === 'offline-estimate' ? 'Offline estimate, not AI' : 'AI evaluated'})

CATEGORY BREAKDOWN:
- Technical: ${evaluation.categoryScores?.Technical ?? '—'}/10
- Behavioral: ${evaluation.categoryScores?.Behavioral ?? '—'}/10
- Situational: ${evaluation.categoryScores?.Situational ?? '—'}/10
- Resume-Based: ${evaluation.categoryScores?.['Resume-Based'] ?? '—'}/10

SUMMARY:
${evaluation.summary || 'Completed 7 adaptive interview questions.'}

STRENGTHS:
${(evaluation.strengths || []).map(s => `- ${s}`).join('\n')}

AREAS FOR IMPROVEMENT:
${(evaluation.improvementAreas || []).map(a => `- ${a}`).join('\n')}

RECOMMENDATIONS:
${(evaluation.recommendations || []).map(r => `- ${r}`).join('\n')}

QUESTION-WISE FEEDBACK:
${(evaluation.questionEvaluations || []).map(q => `
Q${q.questionNumber} [${q.category}] - Score: ${q.score}/10
Question: ${q.question}
Answer: ${q.answer}
Feedback: ${q.feedback}
Improvement: ${q.improvement}
`).join('\n')}`;

                        const blob = new Blob([reportText], { type: 'text/plain' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `interview-report-${(targetInfo?.role || 'candidate').toLowerCase().replace(/\s+/g, '-')}.txt`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="flex items-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download .txt</span>
                    </button>
                    <button
                      onClick={() => {
                        // Saved to this account (or this browser when signed out), never to a shared list.
                        const savedReports = store.get('saved-reports', []) || [];
                        savedReports.unshift({
                          date: new Date().toISOString(),
                          role: targetInfo?.role || '',
                          company: targetInfo?.company || '',
                          score: evaluation.overallScore,
                          source: evaluation.source,
                          evaluation
                        });
                        store.set('saved-reports', savedReports.slice(0, 10));
                        setReportSaved(true);
                        setTimeout(() => setReportSaved(false), 3000);
                      }}
                      className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold transition"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{reportSaved ? 'Saved' : 'Save report'}</span>
                    </button>
                  </div>
                </div>

                {/* 3-Column Highlights Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Card 1: Overall Score & Metrics */}
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <h4 className="text-sm font-bold text-white flex items-center gap-2">
                          <Trophy className="w-4 h-4 text-amber-400" />
                          Overall Score
                        </h4>
                        <span className="text-[11px] text-slate-400">Scale 0 - 10</span>
                      </div>

                      {/* Donut Score Visual */}
                      <div className="flex items-center justify-center my-4">
                        <div className="relative w-32 h-32 flex items-center justify-center">
                          <svg className="w-32 h-32 transform -rotate-90" viewBox="0 0 100 100">
                            <circle
                              cx="50"
                              cy="50"
                              r="40"
                              stroke="#1e293b"
                              strokeWidth="10"
                              fill="transparent"
                            />
                            <circle
                              cx="50"
                              cy="50"
                              r="40"
                              stroke={evaluation.overallScore >= 7.5 ? "#10b981" : evaluation.overallScore >= 5 ? "#6366f1" : "#f59e0b"}
                              strokeWidth="10"
                              strokeDasharray={`${Math.PI * 80}`}
                              strokeDashoffset={`${Math.PI * 80 * (1 - Math.min(10, evaluation.overallScore || 0) / 10)}`}
                              strokeLinecap="round"
                              fill="transparent"
                              className="transition-all duration-1000 ease-out"
                            />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                            <span className="text-3xl font-extrabold text-white font-mono">
                              {evaluation.overallScore}
                            </span>
                            <span className="text-[11px] text-slate-400 font-medium">/ 10</span>
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-center text-slate-400 mb-6">
                        {evaluation.source === "demo" ? "Predefined sample benchmark" : evaluation.source === "offline-estimate" ? "Estimated from answer length and keywords" : "Evaluated against the rubric for each question"}
                      </p>

                      {/* Sub-metrics */}
                      <div className="space-y-3 pt-2 border-t border-slate-800">
                        {[
                          { label: 'Technical Depth', val: evaluation.categoryScores?.Technical ?? null, max: 10, color: 'bg-indigo-500' },
                          { label: 'Behavioral & STAR', val: evaluation.categoryScores?.Behavioral ?? null, max: 10, color: 'bg-emerald-500' },
                          { label: 'Problem Solving', val: evaluation.categoryScores?.Situational ?? null, max: 10, color: 'bg-violet-500' },
                          { label: 'Resume Evidence', val: evaluation.categoryScores?.['Resume-Based'] ?? null, max: 10, color: 'bg-amber-500' },
                        ].map((metric) => (
                          <div key={metric.label} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="text-slate-400">{metric.label}</span>
                              <span className="font-semibold text-slate-200 font-mono">{metric.val === null ? 'Not asked' : `${metric.val}/10`}</span>
                            </div>
                            <div className="w-full bg-slate-800 rounded-full h-1.5">
                              <div
                                className={`h-1.5 rounded-full ${metric.color}`}
                                style={{ width: `${metric.val === null ? 0 : Math.min(100, (metric.val / metric.max) * 100)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Card 2: Detailed Feedback */}
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-white flex items-center gap-2">
                          <TrendingUp className="w-4 h-4 text-emerald-400" />
                          Detailed Feedback
                        </h4>
                        <span className="text-[11px] text-indigo-400 font-medium">Key Highlights</span>
                      </div>

                      {/* Strengths */}
                      <div>
                        <h5 className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5 mb-2">
                          <CheckCircle className="w-3.5 h-3.5" />
                          Top Strengths
                        </h5>
                        <ul className="space-y-1.5">
                          {!evaluation.strengths?.length && (
                            <li className="text-xs text-slate-500 italic">No standout strengths were identified in this evaluation.</li>
                          )}
                          {(evaluation.strengths || []).map((str, idx) => (
                            <li key={idx} className="text-xs text-slate-300 flex items-start gap-2 bg-emerald-950/20 border border-emerald-500/20 rounded-lg p-2.5">
                              <span className="text-emerald-400 font-bold shrink-0">✓</span>
                              <span>{str}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Areas for Improvement */}
                      <div>
                        <h5 className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5 mb-2">
                          <AlertCircle className="w-3.5 h-3.5" />
                          Areas to Improve
                        </h5>
                        <ul className="space-y-1.5">
                          {!evaluation.improvementAreas?.length && (
                            <li className="text-xs text-slate-500 italic">No specific improvement areas were returned.</li>
                          )}
                          {(evaluation.improvementAreas || []).map((area, idx) => (
                            <li key={idx} className="text-xs text-slate-300 flex items-start gap-2 bg-amber-950/20 border border-amber-500/20 rounded-lg p-2.5">
                              <span className="text-amber-400 font-bold shrink-0">!</span>
                              <span>{area}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  {/* Card 3: Personalized Study Plan */}
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-white flex items-center gap-2">
                          <Brain className="w-4 h-4 text-indigo-400" />
                          Personalized Study Plan
                        </h4>
                        <span className="text-[11px] text-slate-400">3-Week Strategy</span>
                      </div>

                      <div className="space-y-3">
                        <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-3.5">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-bold text-indigo-300">Week 1: Core System & Tech Stack</span>
                            <span className="text-[10px] bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded font-mono">Foundations</span>
                          </div>
                          <p className="text-xs text-slate-400 leading-relaxed">
                            Deep dive into missing requirements: System design tradeoffs, concurrency, and target company architecture.
                          </p>
                        </div>

                        <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-3.5">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-bold text-emerald-300">Week 2: Cloud, APIs & Production</span>
                            <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded font-mono">Application</span>
                          </div>
                          <p className="text-xs text-slate-400 leading-relaxed">
                            Practice with real deployment scenarios: Docker, Kubernetes, AWS microservices, and database tuning.
                          </p>
                        </div>

                        <div className="bg-slate-800/60 border border-slate-700 rounded-xl p-3.5">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-xs font-bold text-amber-300">Week 3: STAR Drills & Mock Rounds</span>
                            <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded font-mono">Mastery</span>
                          </div>
                          <p className="text-xs text-slate-400 leading-relaxed">
                            Simulate 3+ full timed interviews with rigorous follow-up questions and behavioral leadership stories.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* QUESTION-WISE FEEDBACK */}

              <h3 className="text-xl font-semibold">
                Question-wise AI Feedback
              </h3>

              {evaluation.questionEvaluations?.map((item) => (

                <div
                  key={item.questionNumber}
                  className="bg-slate-950 border border-slate-800 rounded-xl p-5"
                >

                  <p className="text-indigo-400">
                    Question {item.questionNumber}
                    {" — "}
                    {item.category}
                    {" — "}
                    {item.score}/10
                  </p>

                  <h4 className="font-semibold mt-2">
                    {item.question}
                  </h4>

                {/* CRITERION-WISE MARKS */}

{Array.isArray(item.rubricBreakdown) &&
  item.rubricBreakdown.length > 0 && (

    <div className="mt-4 mb-4 rounded-xl border border-slate-700 bg-slate-900 p-4">

      <h5 className="font-semibold text-indigo-300 mb-3">
        Marking Breakdown
      </h5>

      <div className="space-y-3">

        {item.rubricBreakdown.map((criterion) => (

          <div
            key={criterion.key}
            className="border-b border-slate-800 pb-2"
          >

            <div className="flex justify-between gap-4">

              <span className="text-slate-200">
                {criterion.label}
              </span>

              <span className="font-semibold text-indigo-300">
                {criterion.score}/{criterion.maxScore}
              </span>

            </div>

            {criterion.explanation && (
              <p className="text-sm text-slate-400 mt-1">
                {criterion.explanation}
              </p>
            )}

          </div>

        ))}

      </div>

    </div>

)}

{/* EXISTING FEEDBACK */}

<p className="mt-3 text-slate-300">
  <strong>Feedback:</strong> {item.feedback}
</p>

<p className="mt-2 text-slate-300">
  <strong>Improve:</strong> {item.improvement}
</p>

                 

                </div>

              ))}

              {/* STRENGTHS AND RECOMMENDATIONS */}

              {[
                ["Strengths", evaluation.strengths],
                ["Areas for Improvement", evaluation.improvementAreas],
                ["Recommendations", evaluation.recommendations]
              ].map(([title, items]) => (

                Array.isArray(items) && items.length > 0 && (

                  <div
                    key={title}
                    className="bg-slate-950 border border-slate-800 rounded-xl p-5"
                  >

                    <h4 className="font-semibold text-indigo-300 mb-2">
                      {title}
                    </h4>

                    <ul className="list-disc pl-5 space-y-2 text-slate-300">

                      {items.map((item, index) => (
                        <li key={index}>
                          {item}
                        </li>
                      ))}

                    </ul>

                  </div>

                )

              ))}

              {/* RESUME CONSISTENCY */}

              {evaluation.resumeConsistency && (

                <div className="bg-slate-950 border border-slate-800 rounded-xl p-5">

                  <h4 className="font-semibold text-indigo-300 mb-3">
                    Layer 2: Resume Consistency Review
                  </h4>

                  <p className="text-slate-400 mb-3">
                    Status: {evaluation.resumeConsistency.status}
                  </p>

                  {evaluation.resumeConsistency.findings?.length > 0 ? (

                    <div className="space-y-4">

                      {evaluation.resumeConsistency.findings.map(
                        (finding, index) => (

                          <div
                            key={index}
                            className="border border-slate-700 rounded-lg p-4"
                          >

                            <p className="text-slate-300">
                              <strong>{evaluation.source === "demo" ? "Answer excerpt:" : "Claim:"}</strong>{" "}
                              {finding.claimExcerpt}
                            </p>

                            <p className="text-slate-300 mt-2">
                              <strong>Status:</strong>{" "}
                              {finding.status}
                            </p>

                            {/* Resume evidence */}
<div className="mt-3">
  <p className="text-sm font-semibold text-indigo-300 mb-2">
    Resume Evidence:
  </p>

  {finding.resumeEvidence ? (
    <div className="bg-emerald-950/30 border border-emerald-800 rounded-lg p-3">
      <p className="text-emerald-200 text-sm whitespace-pre-wrap">
        {finding.resumeEvidence}
      </p>
    </div>
  ) : (
    <p className="text-amber-300 text-sm">
      {evaluation.source === "demo" ? "Not checked in Demo Mode." : "No matching resume evidence was identified."}
    </p>
  )}
</div>

{/* AI explanation */}
<div className="mt-3">
  <p className="text-sm font-semibold text-indigo-300 mb-2">
    {evaluation.source === "demo" ? "Demo explanation:" : evaluation.source === "offline-estimate" ? "Note:" : "AI Explanation:"}
  </p>

  <p className="text-slate-300 text-sm">
    {finding.note || "No explanation available."}
  </p>
</div>


                          </div>

                        )
                      )}

                    </div>

                  ) : (

                    <p className="text-slate-400">
                      No resume consistency findings are available.
                    </p>

                  )}

                  <p className="text-amber-300 text-sm mt-4">
                    {evaluation.source === "demo"
                      ? "Demo preview only: no resume consistency check was performed."
                      : "This is a text-based consistency check, not independent factual verification."}
                  </p>

                </div>

              )}

              <p className="text-sm text-slate-400">
                AI-generated interview scores are intended for
                preparation and feedback, not as the sole basis
                for hiring decisions.
              </p>

            </div>

          )}

          {/* ====================================== */}
          {/* RESTART BUTTON */}
          {/* ====================================== */}

          <button
            onClick={restartInterview}
            className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 rounded-xl font-semibold"
          >
            Restart Interview
          </button>

        </>

      ) : (

        <p className="text-slate-400">
          No interview questions are available.
        </p>

      )}

    </div>
  );
}