/**
 * Answer-quality gate and offline grader, shared by the browser and the server.
 *
 * Why this exists
 * ---------------
 * Several features awarded points before looking at what the user actually wrote:
 * Bar Raiser packs started at 75%, Voice Flashcards floored at 40%, and the offline
 * interview evaluator printed fixed "strengths" no matter what was typed. Typing "k"
 * could therefore earn a good-looking score.
 *
 * Rules enforced here
 * -------------------
 *  1. `assessAnswer` decides whether a response is substantive at all. Empty, filler,
 *     keyboard-mash, repetitive and one-word responses are NOT substantive.
 *  2. A non-substantive response always scores 0 — there is no floor and no base score.
 *  3. The offline grader is a transparent heuristic. It can never award full marks
 *     (it cannot verify correctness) and every result it produces is labelled as an
 *     offline estimate by the caller.
 *  4. Strengths are only ever derived from criteria the answer really satisfied.
 *
 * Pure functions, no Node/DOM APIs.
 */

// ---------------------------------------------------------------------------
// Rubrics (single source of truth — the server imports these too)
// ---------------------------------------------------------------------------

export const MARKING_RUBRICS = {
  Technical: [
    { key: 'correctness', label: 'Technical Correctness', maxScore: 4 },
    { key: 'understanding', label: 'Conceptual Understanding', maxScore: 2 },
    { key: 'completeness', label: 'Completeness', maxScore: 2 },
    { key: 'example', label: 'Example or Application', maxScore: 1 },
    { key: 'clarity', label: 'Clarity', maxScore: 1 }
  ],
  Behavioral: [
    { key: 'situation', label: 'Relevant Situation', maxScore: 2 },
    { key: 'responsibility', label: 'Personal Responsibility', maxScore: 2 },
    { key: 'actions', label: 'Actions Taken', maxScore: 3 },
    { key: 'outcome', label: 'Outcome and Learning', maxScore: 2 },
    { key: 'clarity', label: 'Clarity', maxScore: 1 }
  ],
  Situational: [
    { key: 'problem', label: 'Problem Identification', maxScore: 2 },
    { key: 'actions', label: 'Proposed Actions', maxScore: 3 },
    { key: 'reasoning', label: 'Reasoning', maxScore: 2 },
    { key: 'practicality', label: 'Practicality', maxScore: 2 },
    { key: 'clarity', label: 'Clarity', maxScore: 1 }
  ],
  'Resume-Based': [
    { key: 'technical', label: 'Technical Explanation', maxScore: 3 },
    { key: 'contribution', label: 'Personal Contribution', maxScore: 3 },
    { key: 'decisions', label: 'Decisions and Challenges', maxScore: 2 },
    { key: 'outcome', label: 'Outcome and Learning', maxScore: 1 },
    { key: 'clarity', label: 'Clarity', maxScore: 1 }
  ],
  'System Design': [
    { key: 'requirements', label: 'Requirements and Scope', maxScore: 2 },
    { key: 'architecture', label: 'Architecture and Components', maxScore: 3 },
    { key: 'scalability', label: 'Scalability and Trade-offs', maxScore: 3 },
    { key: 'reliability', label: 'Reliability and Data', maxScore: 1 },
    { key: 'clarity', label: 'Clarity', maxScore: 1 }
  ],
  HR: [
    { key: 'motivation', label: 'Motivation and Fit', maxScore: 3 },
    { key: 'awareness', label: 'Self-Awareness', maxScore: 2 },
    { key: 'roleUnderstanding', label: 'Role Understanding', maxScore: 2 },
    { key: 'professionalism', label: 'Professionalism', maxScore: 2 },
    { key: 'clarity', label: 'Clarity', maxScore: 1 }
  ]
};

export const ALL_CATEGORIES = Object.keys(MARKING_RUBRICS);

/** The offline grader cannot verify correctness, so it never awards more than this (out of 10). */
export const OFFLINE_MAX_SCORE = 8;

// ---------------------------------------------------------------------------
// Tokenising helpers
// ---------------------------------------------------------------------------

const STOPWORDS = new Set((
  'a an and are as at be been being but by can could did do does for from had has have how i if in into is it its ' +
  'me my of on or our should so than that the their them then there these they this to us was we were what when ' +
  'where which while who why will with would you your about explain describe tell walk through please between ' +
  'difference way use used using give example discuss'
).split(' '));

export function tokenize(text) {
  return String(text ?? '').toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'+#.-]*/gu) || [];
}

const lettersOnly = (word) => word.replace(/[^\p{L}]/gu, '');

const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const KEYBOARD_RUNS = [...KEYBOARD_ROWS, ...KEYBOARD_ROWS.map((r) => [...r].reverse().join(''))];

/** True for tokens such as "asdfgh", "qwerty", "jjjjjj", "xkcdpqz". */
export function looksLikeKeyboardMash(rawWord) {
  const word = lettersOnly(String(rawWord).toLowerCase());
  if (word.length < 4) return false;
  if (!/^[a-z]+$/.test(word)) return false; // only judge plain Latin tokens
  if (/^(.)\1{3,}$/.test(word)) return true; // aaaa
  for (let i = 0; i + 4 <= word.length; i += 1) {
    const chunk = word.slice(i, i + 4);
    if (KEYBOARD_RUNS.some((row) => row.includes(chunk))) return true; // asdf, qwer, ...
  }
  const vowels = (word.match(/[aeiouy]/g) || []).length;
  if (word.length >= 5 && vowels / word.length < 0.15) return true; // "xkcdpqz"
  if (/[^aeiouy]{6,}/.test(word)) return true; // implausible consonant run
  return false;
}

const FILLER_PHRASES = new Set([
  'k', 'ok', 'okay', 'kk', 'yes', 'no', 'yeah', 'nope', 'hi', 'hello', 'hey', 'test', 'testing', 'asdf', 'qwerty',
  'blah', 'blah blah', 'random', 'whatever', 'xyz', 'abc', 'lol', 'idk', 'dunno', 'na', 'n/a', 'none', 'nothing',
  'skip', 'pass', 'next', 'done', 'fine', 'good', 'sure', 'maybe', 'dont know', "don't know", 'i dont know',
  "i don't know", 'no idea', 'i have no idea', 'not sure', 'i am not sure', "i'm not sure", 'nothing to say',
  'lorem ipsum', 'lorem ipsum dolor sit amet'
]);

const normalisePhrase = (text) => String(text ?? '').toLowerCase().replace(/[^\p{L}\p{N}'/ ]+/gu, ' ').replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------------------
// Substance gate
// ---------------------------------------------------------------------------

/**
 * Decide whether a response is a real attempt at answering.
 * @returns {{ substantive: boolean, reason: null|'empty'|'too_short'|'filler'|'gibberish'|'repetitive',
 *             message: string, wordCount: number, uniqueRatio: number }}
 */
export function assessAnswer(text) {
  const raw = String(text ?? '');
  const trimmed = raw.trim();
  const tokens = tokenize(trimmed);
  const wordCount = tokens.length;
  const unique = new Set(tokens);
  const uniqueRatio = wordCount ? unique.size / wordCount : 0;

  const result = (reason, message) => ({ substantive: reason === null, reason, message, wordCount, uniqueRatio });

  if (!trimmed) return result('empty', 'No answer was provided.');

  // Code submissions from the sandbox: judge by the code, not by prose rules.
  if (/^\/\/ Solution \(/.test(trimmed)) {
    const body = trimmed.split('\n').slice(1).join('\n').trim();
    return body.length >= 20
      ? result(null, '')
      : result('too_short', 'The code submission was empty or too short to evaluate.');
  }

  const phrase = normalisePhrase(trimmed);
  if (FILLER_PHRASES.has(phrase)) {
    return result('filler', 'This is a filler or "I don\'t know" response, so it earns no credit.');
  }

  const letters = lettersOnly(trimmed).length;
  if (letters < 6 || wordCount < 3) {
    return result('too_short', 'The answer is too short to evaluate. Write at least a full sentence.');
  }

  const mashTokens = tokens.filter(looksLikeKeyboardMash).length;
  if (mashTokens / wordCount >= 0.4) {
    return result('gibberish', 'The text looks like random keystrokes rather than an answer.');
  }

  const alpha = letters / Math.max(1, trimmed.replace(/\s/g, '').length);
  if (trimmed.length >= 8 && alpha < 0.4) {
    return result('gibberish', 'The text is mostly symbols or numbers rather than an answer.');
  }

  if (wordCount >= 4 && uniqueRatio < 0.45) {
    return result('repetitive', 'The same words are repeated; this does not answer the question.');
  }

  const fillerWords = tokens.filter((t) => FILLER_PHRASES.has(t)).length;
  if (wordCount >= 3 && fillerWords / wordCount >= 0.75) {
    return result('filler', 'This is a filler response, so it earns no credit.');
  }

  return result(null, '');
}

// ---------------------------------------------------------------------------
// Relevance and signal extraction
// ---------------------------------------------------------------------------

const contentWords = (text) => tokenize(text).filter((w) => w.length > 3 && !STOPWORDS.has(w));
const stem = (w) => w.slice(0, 5);

/** Share of the question's content words (prefix-matched) that the answer touches, 0..1. */
export function relevanceToQuestion(answer, question) {
  const wanted = [...new Set(contentWords(question).map(stem))];
  if (wanted.length === 0) return 0.5; // nothing to compare with — neutral
  const have = new Set(contentWords(answer).map(stem));
  const hit = wanted.filter((w) => have.has(w)).length;
  return Math.min(1, hit / Math.min(wanted.length, 6));
}

const TECH_TERMS = /\b(api|apis|component|state|hook|async|await|promise|database|sql|nosql|query|queries|index|indexes|performance|cache|caching|latency|throughput|scale|scaling|docker|container|kubernetes|architecture|algorithm|complexity|big-?o|function|class|object|thread|process|memory|stack|queue|heap|tree|graph|hash|map|array|list|pointer|recursion|iteration|rest|http|https|crud|schema|endpoint|server|client|browser|frontend|backend|network|protocol|tcp|latency|load balanc\w+|shard\w*|replica\w*|partition\w*|consisten\w+|availab\w+|transaction|lock|mutex|deadlock|concurren\w+|race condition|garbage|compil\w+|interpret\w+|runtime|event loop|test\w*|ci\/cd|deploy\w*|git|branch|merge|refactor\w*|inherit\w*|polymorph\w*|encapsulat\w*|abstract\w*|interface|immutab\w+|virtual dom|render\w*|reconcil\w+|decorator|generator|closure|scope|callback|microservice\w*|monolith|message|kafka|rabbitmq|redis|cdn|dns|oauth|jwt|token|encrypt\w*|hash\w*|authenticat\w+|authoriz\w+)\b/gi;
const EXAMPLE_MARKERS = /\b(for example|for instance|e\.g\.|such as|like when|in my project|in a project|at my|in one case|one time|once,|when i)\b/i;
const REASONING_MARKERS = /\b(because|therefore|so that|since|which means|as a result|trade-?offs?|however|whereas|instead of|rather than|depends on|in order to|this allows|this ensures|otherwise)\b/gi;
const OWNERSHIP = /\b(i (?:led|built|designed|implemented|created|developed|wrote|decided|proposed|owned|fixed|resolved|optimi[sz]ed|refactored|analy[sz]ed|organi[sz]ed|coordinated|delivered|launched|migrated|mentored)|my (?:role|responsibility|contribution|task|job)|i was responsible|i took)\b/i;
const METRIC = /\b\d+(?:[.,]\d+)?\s*(?:%|percent|x\b|ms\b|seconds?|minutes?|hours?|days?|weeks?|users?|requests?|k\b|m\b|million|thousand|dollars?|\$|engineers?|people|members?)|\$\s?\d/i;
const RESULT_WORDS = /\b(result(?:ed)?|outcome|improved|reduced|decreased|increased|saved|delivered|achieved|shipped|launched|boosted|cut|grew|learned|lesson)\b/i;
const SITUATION_WORDS = /\b(when|during|while|at\b|in my|our team|the team|project|client|company|situation|context|faced|deadline|conflict|disagree\w*)\b/i;
const TASK_WORDS = /\b(task|goal|needed to|had to|objective|challenge|assigned|responsible|requirement\w*|asked to)\b/i;
const PROBLEM_WORDS = /\b(identify|investigate|diagnos\w+|reproduce|root cause|logs?|metrics?|monitor\w*|symptom\w*|scope|impact|isolate|check\w*|analy[sz]e)\b/i;
const ACTION_VERBS = /\b(first|then|next|finally|rollback|roll back|fix|patch|escalate|communicate|notify|prioriti[sz]e|delegate|document|test|verify|mitigate|restart|revert|collaborate|plan)\b/gi;
const PRACTICAL_WORDS = /\b(stakeholders?|rollback|roll back|monitor\w*|alert\w*|test\w*|postmortem|post-mortem|prevent\w*|communicat\w+|timeline|prioriti[sz]e|risk|mitigat\w+|document\w*)\b/i;
const SD_REQUIREMENTS = /\b(requirements?|assum\w+|users?|qps|rps|traffic|read[- ]heavy|write[- ]heavy|functional|non-functional|constraints?|estimate\w*|capacity)\b/i;
const SD_COMPONENTS = /\b(load balancer|cache|queue|database|api gateway|gateway|service|worker|cdn|shard\w*|replica\w*|storage|index|broker|proxy|microservice\w*|client|server)\b/gi;
const SD_SCALE = /\b(scale|scaling|horizontal|vertical|latency|throughput|bottleneck|partition\w*|shard\w*|replica\w*|trade-?offs?|consisten\w+|availab\w+|cap theorem|eventual|sharding|replication)\b/gi;
const SD_RELIABILITY = /\b(failure|fail\w*|retry|retries|backup|redundan\w+|failover|monitor\w*|durab\w+|idempoten\w+|circuit breaker|timeout)\b/i;
const HR_MOTIVATION = /\b(excited|interested|passion\w*|motivat\w+|opportunity|mission|product|growth|learn\w*|impact|culture|because i|i want|i would like|align\w*)\b/gi;
const HR_AWARENESS = /\b(strength|weakness|improv\w+|feedback|learned|grow\w*|mistake|goal|aspire|develop\w*)\b/gi;
const HR_ROLE = /\b(role|responsibilit\w+|team|company|position|skills?|experience|contribute|fit)\b/gi;

const countMatches = (text, re) => (text.match(re) || []).length;

export function extractSignals(answer, question = '') {
  const text = String(answer ?? '');
  const lower = text.toLowerCase();
  const tokens = tokenize(text);
  const sentences = text.split(/[.!?]+\s|\n+/).map((s) => s.trim()).filter(Boolean);
  const star = {
    s: SITUATION_WORDS.test(lower),
    t: TASK_WORDS.test(lower),
    a: OWNERSHIP.test(lower),
    r: RESULT_WORDS.test(lower) || METRIC.test(lower)
  };
  return {
    wordCount: tokens.length,
    sentenceCount: sentences.length,
    avgSentenceLength: sentences.length ? tokens.length / sentences.length : tokens.length,
    relevance: relevanceToQuestion(text, question),
    techTerms: new Set((lower.match(TECH_TERMS) || []).map((t) => t.toLowerCase())).size,
    hasExample: EXAMPLE_MARKERS.test(lower),
    hasMetric: METRIC.test(lower),
    hasOwnership: OWNERSHIP.test(lower),
    firstPerson: countMatches(lower, /\b(?:i|my|me|we|our)\b/g),
    reasoning: countMatches(lower, REASONING_MARKERS),
    actionVerbs: countMatches(lower, ACTION_VERBS),
    problemWords: PROBLEM_WORDS.test(lower),
    practicalWords: PRACTICAL_WORDS.test(lower),
    star,
    starCount: Object.values(star).filter(Boolean).length,
    sd: {
      requirements: SD_REQUIREMENTS.test(lower),
      components: new Set((lower.match(SD_COMPONENTS) || [])).size,
      scale: new Set((lower.match(SD_SCALE) || [])).size,
      reliability: SD_RELIABILITY.test(lower)
    },
    hr: {
      motivation: countMatches(lower, HR_MOTIVATION),
      awareness: countMatches(lower, HR_AWARENESS),
      role: countMatches(lower, HR_ROLE)
    }
  };
}

const clamp01 = (n) => Math.max(0, Math.min(1, n));
const half = (n) => Math.round(n * 2) / 2;

function criterionFractions(category, s) {
  const structure = s.sentenceCount >= 2 && s.avgSentenceLength >= 4 && s.avgSentenceLength <= 40 ? 1 : s.wordCount >= 8 ? 0.5 : 0;
  const depth = clamp01(s.wordCount / 60);
  switch (category) {
    case 'Behavioral':
      return {
        situation: (s.star.s ? 0.6 : 0) + (s.star.t ? 0.4 : 0),
        responsibility: s.hasOwnership ? 1 : s.firstPerson >= 2 ? 0.4 : 0,
        actions: clamp01((s.star.a ? 0.6 : 0) + clamp01(s.actionVerbs / 4) * 0.4) * (s.wordCount >= 20 ? 1 : 0.5),
        outcome: (s.star.r ? 0.6 : 0) + (s.hasMetric ? 0.4 : 0),
        clarity: structure
      };
    case 'Situational':
      return {
        problem: s.problemWords ? 1 : 0,
        actions: clamp01(s.actionVerbs / 4),
        reasoning: clamp01(s.reasoning / 2),
        practicality: s.practicalWords ? 1 : 0,
        clarity: structure
      };
    case 'Resume-Based':
      return {
        technical: clamp01(s.techTerms / 3) * 0.6 + clamp01(s.relevance) * 0.4,
        contribution: s.hasOwnership ? 1 : 0,
        decisions: clamp01(s.reasoning / 2) * 0.6 + (s.hasExample ? 0.4 : 0),
        outcome: s.hasMetric ? 1 : s.star.r ? 0.7 : 0,
        clarity: structure
      };
    case 'System Design':
      return {
        requirements: s.sd.requirements ? 1 : 0,
        architecture: clamp01(s.sd.components / 4),
        scalability: clamp01(s.sd.scale / 3),
        reliability: s.sd.reliability ? 1 : 0,
        clarity: structure
      };
    case 'HR':
      return {
        motivation: clamp01(s.hr.motivation / 3),
        awareness: clamp01(s.hr.awareness / 2),
        roleUnderstanding: clamp01(s.hr.role / 3),
        professionalism: depth >= 0.3 ? 1 : 0.5,
        clarity: structure
      };
    case 'Technical':
    default:
      return {
        correctness: clamp01(s.techTerms / 3) * 0.6 + clamp01(s.relevance) * 0.4,
        understanding: clamp01(s.reasoning / 2) * 0.6 + depth * 0.4,
        completeness: depth,
        example: s.hasExample ? 1 : 0,
        clarity: structure
      };
  }
}

function feedbackFor(category, passedLabels, missedLabels, score) {
  const strong = passedLabels.length ? `Covered: ${passedLabels.join(', ')}.` : '';
  const gaps = missedLabels.length ? `Missing or weak: ${missedLabels.join(', ')}.` : '';
  const tone = score >= 6 ? 'A reasonable answer.' : score >= 3 ? 'A partial answer.' : 'A very thin answer.';
  return `${tone} ${strong} ${gaps}`.replace(/\s+/g, ' ').trim();
}

const IMPROVEMENT_BY_CATEGORY = {
  Technical: 'Name the specific mechanism, give a concrete example, and mention a trade-off or edge case.',
  Behavioral: 'Use STAR explicitly: the Situation, your Task, the Actions you personally took, and a measurable Result.',
  Situational: 'Walk through first diagnosis, then the fix, then how you would communicate and prevent a repeat.',
  'Resume-Based': 'State what you personally built, the key decision you made and why, and the measurable outcome.',
  'System Design': 'Start with requirements and scale estimates, then components, then bottlenecks, failure handling and trade-offs.',
  HR: 'Connect your motivation to this specific role and company, and back it with one concrete example.'
};

/**
 * Offline (no-AI) grade for a single answer.
 * @returns {{ score:number, assessed:boolean, reason:string|null, rubricBreakdown:object[], feedback:string, improvement:string, signals:object, passedCriteria:string[], missedCriteria:string[] }}
 */
export function gradeAnswerOffline({ question = '', answer = '', category = 'Technical' } = {}) {
  const rubric = MARKING_RUBRICS[category] || MARKING_RUBRICS.Technical;
  const quality = assessAnswer(answer);

  if (!quality.substantive) {
    return {
      score: 0,
      assessed: false,
      reason: quality.reason,
      rubricBreakdown: rubric.map((c) => ({ key: c.key, label: c.label, score: 0, maxScore: c.maxScore, explanation: 'No credit: the response did not attempt this question.' })),
      feedback: `No score awarded. ${quality.message}`,
      improvement: IMPROVEMENT_BY_CATEGORY[category] || IMPROVEMENT_BY_CATEGORY.Technical,
      signals: { wordCount: quality.wordCount },
      passedCriteria: [],
      missedCriteria: rubric.map((c) => c.label)
    };
  }

  // Sandbox submissions carry their own evidence: how many tests passed.
  const codeMatch = /^\/\/ Solution \(([^)]*)\) - Passed: (\d+), Failed: (\d+)/.exec(String(answer).trim());
  if (codeMatch) {
    const passed = Number(codeMatch[2]);
    const failed = Number(codeMatch[3]);
    const total = passed + failed;
    const ratio = total > 0 ? passed / total : 0;
    const score = half(Math.min(OFFLINE_MAX_SCORE, ratio * 10));
    return {
      score,
      assessed: total > 0,
      reason: total > 0 ? null : 'no_tests',
      rubricBreakdown: rubric.map((c, i) => ({
        key: c.key, label: c.label, maxScore: c.maxScore,
        score: i === 0 ? half(Math.min(c.maxScore, ratio * c.maxScore)) : 0,
        explanation: i === 0 ? `${passed} of ${total} test cases passed in the sandbox.` : 'Not assessable offline for a code submission.'
      })),
      feedback: total > 0 ? `${passed} of ${total} sandbox test cases passed.` : 'No test results were attached to this code submission.',
      improvement: 'Explain your approach, its time and space complexity, and the edge cases you considered.',
      signals: { wordCount: quality.wordCount, code: true },
      passedCriteria: ratio >= 0.75 ? ['Test cases'] : [],
      missedCriteria: ratio < 0.75 ? ['Test cases'] : []
    };
  }

  const signals = extractSignals(answer, question);
  const fractions = criterionFractions(category, signals);

  // A fluent answer that never touches the question cannot score well.
  const offTopicPenalty = signals.relevance < 0.15 && category !== 'Behavioral' && category !== 'HR' ? 0.35 : 1;

  let breakdown = rubric.map((c) => {
    const frac = clamp01(fractions[c.key] ?? 0) * offTopicPenalty;
    return { key: c.key, label: c.label, maxScore: c.maxScore, score: half(frac * c.maxScore), frac };
  });

  let total = breakdown.reduce((sum, c) => sum + c.score, 0);
  if (total > OFFLINE_MAX_SCORE) {
    const scale = OFFLINE_MAX_SCORE / total;
    breakdown = breakdown.map((c) => ({ ...c, score: half(c.score * scale) }));
    total = breakdown.reduce((sum, c) => sum + c.score, 0);
  }
  total = Math.round(total * 10) / 10;

  const passed = breakdown.filter((c) => c.frac >= 0.6).map((c) => c.label);
  const missed = breakdown.filter((c) => c.frac < 0.4).map((c) => c.label);

  return {
    score: total,
    assessed: true,
    reason: null,
    rubricBreakdown: breakdown.map(({ frac, ...c }) => ({
      ...c,
      explanation: frac >= 0.6 ? 'Evidence of this criterion was found in the answer.' : frac >= 0.3 ? 'Partly shown.' : 'Little or no evidence in the answer.'
    })),
    feedback: feedbackFor(category, passed, missed, total),
    improvement: IMPROVEMENT_BY_CATEGORY[category] || IMPROVEMENT_BY_CATEGORY.Technical,
    signals,
    passedCriteria: passed,
    missedCriteria: missed
  };
}

const avg = (values) => (values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null);

/**
 * Builds the whole offline evaluation object (same shape the server returns).
 * Strengths are only emitted for criteria that answers genuinely satisfied.
 */
export function buildOfflineEvaluation(answers = [], { role = '', company = '' } = {}) {
  const questionEvaluations = answers.map((item, index) => {
    const graded = gradeAnswerOffline({ question: item.question, answer: item.answer, category: item.category });
    return {
      questionNumber: item.questionNumber ?? index + 1,
      category: item.category,
      skill: item.skill || '',
      question: item.question,
      answer: item.answer,
      score: graded.score,
      assessed: graded.assessed,
      rubricBreakdown: graded.rubricBreakdown,
      feedback: graded.feedback,
      improvement: graded.improvement,
      passedCriteria: graded.passedCriteria,
      missedCriteria: graded.missedCriteria
    };
  });

  const overallScore = avg(questionEvaluations.map((q) => q.score));
  const categoryScores = {};
  for (const category of new Set([...ALL_CATEGORIES.slice(0, 4), ...questionEvaluations.map((q) => q.category)])) {
    const inCategory = questionEvaluations.filter((q) => q.category === category);
    categoryScores[category] = inCategory.length ? avg(inCategory.map((q) => q.score)) : null;
  }

  const answered = questionEvaluations.filter((q) => q.assessed);
  const skipped = questionEvaluations.length - answered.length;

  // Strengths: only from questions that scored well, naming the criteria actually met.
  const strengths = questionEvaluations
    .filter((q) => q.assessed && q.score >= 6 && q.passedCriteria.length)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((q) => `${q.category} (Q${q.questionNumber}, ${q.score}/10): ${q.passedCriteria.slice(0, 3).join(', ')}.`);

  const improvementAreas = [];
  if (skipped > 0) {
    improvementAreas.push(`${skipped} of ${questionEvaluations.length} answers were empty, filler or not a real attempt and received no credit.`);
  }
  questionEvaluations
    .filter((q) => q.assessed && q.missedCriteria.length)
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .forEach((q) => improvementAreas.push(`${q.category} (Q${q.questionNumber}): strengthen ${q.missedCriteria.slice(0, 3).join(', ').toLowerCase()}.`));

  const recommendations = [...new Set(
    questionEvaluations.filter((q) => q.score < 7).map((q) => IMPROVEMENT_BY_CATEGORY[q.category]).filter(Boolean)
  )].slice(0, 3);

  const target = [role, company].filter(Boolean).join(' at ');
  const summary = answered.length === 0
    ? 'None of the answers contained a real attempt, so no score could be awarded. Write full sentences that address each question.'
    : `Offline estimate across ${questionEvaluations.length} question${questionEvaluations.length === 1 ? '' : 's'}${target ? ` for ${target}` : ''}: ${overallScore}/10. ` +
      'This comes from a keyword-and-structure heuristic, not from an AI reading your answers, so treat it as a rough guide.';

  return {
    status: 'completed',
    source: 'offline-heuristic',
    overallScore,
    categoryScores,
    questionEvaluations,
    strengths,
    improvementAreas,
    recommendations,
    summary,
    notice: 'Offline estimate: the AI evaluator was not available, so these scores come from a simple heuristic.'
  };
}
