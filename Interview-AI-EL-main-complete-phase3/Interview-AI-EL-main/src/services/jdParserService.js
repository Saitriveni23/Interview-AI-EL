// jdParserService.js — Job Description Parser Service (frontend; parsing needs no LLM)
//
// Honest-data rules for this module:
//  - Everything returned about a posting was read from that posting. A field that is not in the
//    text is null / [] — there are no defaults such as "mid level" or a made-up interview focus.
//  - The resume match is only computed from skills that really came from the user's resume, and
//    is null when the posting names no recognisable skills.
//  - Question generation reports WHERE the questions came from (Gemini, or the generic offline
//    bank) and never pretends one is the other.

import { extractRequiredLevel, compareLevels, parseSeniority } from './seniority.js';

// ─── Tech keyword dictionaries ────────────────────────────────────────────────
const TECH_KEYWORDS = [
  // Languages
  'javascript','typescript','python','java','go','golang','rust','c++','c#','ruby','swift','kotlin','scala','php','r','matlab',
  // Frontend
  'react','vue','angular','next.js','nextjs','nuxt','svelte','redux','mobx','zustand','tailwind','sass','css','html','webpack','vite','babel',
  // Backend
  'node.js','nodejs','express','fastapi','flask','django','spring','rails','graphql','rest','grpc','websocket','microservices','kafka','rabbitmq',
  // Databases
  'sql','postgresql','mysql','mongodb','redis','elasticsearch','dynamodb','cassandra','sqlite','neo4j','firebase',
  // Cloud / DevOps
  'aws','gcp','azure','docker','kubernetes','k8s','terraform','ansible','ci/cd','github actions','jenkins','circleci','nginx','linux',
  // AI / ML
  'machine learning','deep learning','tensorflow','pytorch','scikit-learn','llm','openai','gemini','langchain','pandas','numpy','spark','hadoop',
  // Practices / Misc
  'agile','scrum','tdd','bdd','solid','design patterns','microservices','system design','api','sdk','oauth','jwt','rest api',
];

const EXPERIENCE_SIGNALS = {
  junior: ['0-2 years','1+ year','entry level','junior','new grad','recent graduate','associate','intern'],
  mid: ['2-4 years','3+ years','mid level','mid-level','intermediate','2+ years','3-5 years'],
  senior: ['5+ years','senior','4+ years','4-6 years','5-7 years','experienced','7+ years'],
  lead: ['lead','principal','staff','architect','manager','director','10+ years','8+ years'],
};

const REMOTE_SIGNALS = {
  remote: ['remote','fully remote','work from home','wfh','distributed','100% remote'],
  hybrid: ['hybrid','flexible','2-3 days','part-time remote','partially remote'],
  onsite: ['onsite','on-site','in-office','in office','fully onsite','on site','relocation required'],
};

const FOCUS_ICONS = {
  'System Design': '🏗️',
  'Data Structures & Algorithms': '🧮',
  'Frontend Engineering': '🎨',
  'Backend Engineering': '⚙️',
  'Cloud & Infrastructure': '☁️',
  'Machine Learning': '🤖',
  'Database Design': '🗄️',
  'Behavioral': '🗣️',
  'DevOps & CI/CD': '🔄',
  'Security': '🔒',
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function normalizeText(text) {
  return text.toLowerCase().replace(/[^a-z0-9\s.#+]/g, ' ').replace(/\s+/g, ' ').trim();
}

// Every heading we look for, so a section ends where ANY other known section starts. Without this,
// a "Nice to have" list that follows "Requirements" was read as part of the requirements.
const ALL_SECTION_HEADINGS = [
  'required skills', 'requirements', 'must have', 'qualifications', 'what you bring', 'what we require', 'minimum qualifications',
  'preferred', 'nice to have', 'bonus', 'plus', 'desired', 'additional qualifications',
  'responsibilities', 'what you will do', "what you'll do", 'duties', 'your role', 'key responsibilities', 'day to day',
  'about you', 'education', 'experience required', 'background'
];

function extractSection(text, headings) {
  const lines = text.split('\n');
  const results = [];
  let capturing = false;
  const headingPattern = new RegExp(`^(${headings.join('|')})`, 'i');
  const otherHeading = new RegExp(`^(${ALL_SECTION_HEADINGS.filter((h) => !headings.includes(h)).join('|')})\\b`, 'i');
  const nextSectionPattern = /^[A-Z][A-Za-z\s]{3,30}:?\s*$/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (headingPattern.test(line)) {
      capturing = true;
      continue;
    }
    if (capturing) {
      // A short heading-like line that opens a different known section ends this one.
      if (line.length < 50 && !/[.!?]$/.test(line) && otherHeading.test(line)) break;
      if (nextSectionPattern.test(line) && line.length < 50 && i > 0) {
        // Likely a new section heading
        const isKnownHeading = /required|preferred|qualifications|responsibilities|experience|skills|about|benefits|perks|compensation|salary|location|work/i.test(line);
        if (isKnownHeading) break;
      }
      if (line) results.push(line.replace(/^[-•*✓→]\s*/, '').trim());
    }
  }
  // >= 3 so one-word bullets such as "AWS", "SQL" or "Figma" are kept (a bare "> 5" dropped them).
  return results.filter(l => l.length >= 3 && l.length < 300);
}

const ROLE_NOUN = /\b(developer|engineer|architect|designer|manager|lead|analyst|scientist|consultant|administrator|specialist|programmer|devops|sre|director|intern)\b/i;

/** First non-empty line, when it reads like a title line ("Senior Backend Engineer at Acme"). */
function firstTitleLine(text) {
  const line = String(text).split(/\r?\n/).map((l) => l.trim()).find(Boolean) || '';
  if (!line || line.length > 120 || /[.!?]$/.test(line) || !ROLE_NOUN.test(line)) return null;
  const at = line.match(/^(.{3,80}?)\s+(?:at|@)\s+([^,|\u2013\u2014\n(]{2,60})/i);
  if (at && ROLE_NOUN.test(at[1])) return { role: at[1].trim(), company: at[2].trim() };
  const dash = line.match(/^(.{3,80}?)\s+[-\u2013\u2014|]\s+([^\n]{2,60})$/);
  if (dash && ROLE_NOUN.test(dash[1])) return { role: dash[1].trim(), company: '' };
  if (line.length <= 80 && ROLE_NOUN.test(line)) return { role: line, company: '' };
  return null;
}

function extractRole(text) {
  // Explicit labels win, then a title line at the top, then "we are looking for ...".
  const labelled = [
    /job\s*title\s*[:\-\u2013]\s*([^\n]+)/i,
    /position\s*[:\-\u2013]\s*([^\n]+)/i,
    /role\s*[:\-\u2013]\s*([^\n]+)/i
  ];
  for (const p of labelled) {
    const m = text.match(p);
    if (m) return m[1].trim().replace(/\s+/g, ' ');
  }
  const top = firstTitleLine(text);
  if (top) return top.role.replace(/\s+/g, ' ');
  const looking = text.match(/we(?:'re| are) (?:looking for|hiring|seeking) (?:an? )?([^\n.]{5,80})/i);
  if (looking) {
    // "a senior engineer to own our platform" -> "senior engineer"
    const phrase = looking[1].split(/\s+(?:to|who|with|that|for|in|and)\s+/i)[0].trim();
    if (phrase.length >= 5) return phrase.replace(/\s+/g, ' ');
  }
  const m = text.match(/^([\w\s]+(?:developer|engineer|architect|designer|manager|lead|analyst|scientist|consultant))/im);
  return m ? m[1].trim().replace(/\s+/g, ' ') : '';
}

function extractCompany(text) {
  const labelled = text.match(/company\s*[:\-\u2013]\s*([^\n]+)/i);
  if (labelled) return labelled[1].trim();
  const top = firstTitleLine(text);
  if (top && top.company) return top.company;
  const patterns = [
    /at\s+([A-Z][a-zA-Z0-9&.\s]{1,30})\s*,/,
    /join\s+([A-Z][a-zA-Z0-9&.\s]{1,30})\s+(?:as|team)/i,
    /^([A-Z][a-zA-Z0-9&.\s]{1,30})\s+is\s+(?:looking|hiring|seeking)/m,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return m[1].trim();
  }
  return '';
}

function extractSalary(text) {
  const m = text.match(/\$[\d,]+\s*(?:[-–]\s*\$[\d,]+)?\s*(?:\/\s*(?:yr|year|annually|month|mo|hr|hour))?/i)
    || text.match(/(?:salary|compensation|pay)\s*[:\-–]\s*([^\n]+)/i);
  return m ? m[0].trim() : null;
}

function extractSkillsFromSection(sectionText) {
  if (!sectionText) return [];
  const norm = normalizeText(sectionText);
  return TECH_KEYWORDS.filter(kw => {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`).test(norm);
  });
}

function detectRemotePolicy(text) {
  const norm = normalizeText(text);
  for (const [policy, signals] of Object.entries(REMOTE_SIGNALS)) {
    if (signals.some(s => norm.includes(s))) return policy;
  }
  return null;
}

function extractKeywords(text, topN = 15) {
  const norm = normalizeText(text);
  const freq = {};
  for (const kw of TECH_KEYWORDS) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matches = norm.match(new RegExp(`\\b${escaped}\\b`, 'g'));
    if (matches) freq[kw] = (freq[kw] || 0) + matches.length;
  }
  return Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([kw]) => kw);
}

function predictInterviewFocus(requiredSkills, keywords, role) {
  const focus = [];
  const all = [...requiredSkills, ...keywords].map(s => s.toLowerCase());
  const roleLower = (role || '').toLowerCase();

  const checks = [
    { label: 'System Design', signals: ['system design','microservices','distributed','architecture','scalab'] },
    { label: 'Data Structures & Algorithms', signals: ['algorithm','leetcode','data structures','dynamic programming','graph','tree'] },
    { label: 'Frontend Engineering', signals: ['react','vue','angular','css','html','ui','ux','frontend','next.js','svelte'] },
    { label: 'Backend Engineering', signals: ['node','express','spring','django','api','rest','grpc','backend','server'] },
    { label: 'Cloud & Infrastructure', signals: ['aws','gcp','azure','docker','kubernetes','terraform','cloud','devops','infrastructure'] },
    { label: 'Machine Learning', signals: ['machine learning','deep learning','tensorflow','pytorch','ml','ai','nlp','llm','data science'] },
    { label: 'Database Design', signals: ['sql','postgresql','mysql','mongodb','database','redis','nosql','schema'] },
    { label: 'DevOps & CI/CD', signals: ['ci/cd','jenkins','github actions','docker','kubernetes','deployment','pipeline'] },
    { label: 'Security', signals: ['security','oauth','jwt','encryption','vulnerability','penetration','auth'] },
    { label: 'Behavioral', signals: ['leadership','communication','teamwork','collaboration','agile','scrum','cross-functional'] },
  ];

  for (const { label, signals } of checks) {
    if (signals.some(sig => all.some(a => a.includes(sig)) || roleLower.includes(sig))) {
      focus.push(label);
    }
  }

  // No signals in the posting -> no prediction (the UI says so) rather than a canned list.
  return [...new Set(focus)].slice(0, 5);
}

// ─── Main parse function ───────────────────────────────────────────────────────

/**
 * parseJobDescription(jdText)
 * Parses raw JD text → structured object
 */
export class JDInputError extends Error {
  constructor(message) {
    super(message);
    this.name = 'JDInputError';
  }
}

export const MIN_JD_WORDS = 15;

export function validateJobDescriptionText(jdText) {
  const text = typeof jdText === 'string' ? jdText.trim() : '';
  if (!text) return 'Paste a job description or upload a file first.';
  const words = (text.match(/\S+/g) || []).length;
  if (words < MIN_JD_WORDS) {
    return `That is only ${words} word${words === 1 ? '' : 's'}. Paste the full job description (at least ${MIN_JD_WORDS} words) so skills and requirements can be read from it.`;
  }
  return '';
}

export function parseJobDescription(jdText) {
  const problem = validateJobDescriptionText(jdText);
  if (problem) throw new JDInputError(problem);

  const text = jdText.trim();
  const norm = normalizeText(text);

  // Role + Company
  const role = extractRole(text);
  const company = extractCompany(text);

  // Sections
  const reqSection = extractSection(text, ['required skills','requirements','must have','qualifications','what you bring','what we require','minimum qualifications']);
  const prefSection = extractSection(text, ['preferred','nice to have','bonus','plus','desired','additional qualifications']);
  const respSection = extractSection(text, ['responsibilities','what you will do','what you\'ll do','duties','your role','key responsibilities','day to day']);
  const qualSection = extractSection(text, ['qualifications','about you','education','experience required','background']);

  // Extract tech skills from sections + full text
  const requiredSkillsFromSection = extractSkillsFromSection(reqSection.join(' '));
  const preferredSkillsFromSection = extractSkillsFromSection(prefSection.join(' '));
  const allKeywords = extractKeywords(text);

  // Merge: required = from requirements section + top keywords not in preferred
  const preferredSet = new Set(preferredSkillsFromSection.map(s => s.toLowerCase()));
  const requiredSkills = [...new Set([
    ...requiredSkillsFromSection,
    // preferredSet is lower-case, so compare lower-cased (a nice-to-have like "GraphQL" must not also count as required)
    ...allKeywords.filter(k => !preferredSet.has(String(k).toLowerCase()))
  ])].slice(0, 15);
  const preferredSkills = [...new Set(preferredSkillsFromSection)].slice(0, 10);

  const requiredLevel = extractRequiredLevel(text, role);
  const salaryRange = extractSalary(text);
  const remotePolicy = detectRemotePolicy(text);
  const keywords = allKeywords;
  const interviewFocus = predictInterviewFocus(requiredSkills, keywords, role);

  return {
    role,
    company,
    requiredSkills,
    preferredSkills,
    responsibilities: respSection.slice(0, 10),
    qualifications: qualSection.slice(0, 8),
    requiredLevel: requiredLevel
      ? { name: requiredLevel.level.name, rank: requiredLevel.rank, years: requiredLevel.years, evidence: requiredLevel.evidence, basis: requiredLevel.basis }
      : null,
    salaryRange,
    remotePolicy,
    keywords,
    interviewFocus,
  };
}

// ─── Resume Match ─────────────────────────────────────────────────────────────

/**
 * matchResumeToJD(resumeSkills, jdParsed, targetSeniority?)
 *
 * Skills part: required skills count 2×, preferred 1× (share of weighted points found in the
 * resume's skills). Seniority part (only when BOTH a target level and the posting's level are
 * known): alignment of the two, see seniority.compareLevels. When both parts exist the score is
 * 80% skills + 20% seniority, exactly as in CareerOps; otherwise it is the skills share alone.
 * Returns matchScore null when the posting names no recognisable skills.
 */
export function matchResumeToJD(resumeSkills = [], jdParsed = {}, targetSeniority = null) {
  const candidateNorm = resumeSkills.map(s => String(s).toLowerCase().trim()).filter(Boolean);
  const required = jdParsed.requiredSkills || [];
  const preferred = jdParsed.preferredSkills || [];
  const allJD = [...new Set([...required, ...preferred])];
  const has = (skill) => candidateNorm.some(cs => cs === skill.toLowerCase() || (cs.length > 2 && skill.length > 2 && (cs.includes(skill.toLowerCase()) || skill.toLowerCase().includes(cs))));

  const matched = allJD.filter(has);
  const missing = required.filter(skill => !has(skill));

  const reqMatched = matched.filter(s => required.includes(s)).length;
  const prefMatched = matched.filter(s => preferred.includes(s)).length;
  const maxPoints = required.length * 2 + preferred.length;
  const skillsShare = maxPoints > 0 ? (reqMatched * 2 + prefMatched) / maxPoints : null;

  const target = targetSeniority ? (typeof targetSeniority === 'object' ? targetSeniority : parseSeniority(targetSeniority)) : null;
  const seniority = compareLevels(target, jdParsed.requiredLevel ? { rank: jdParsed.requiredLevel.rank, level: { name: jdParsed.requiredLevel.name }, evidence: jdParsed.requiredLevel.evidence } : null);
  const useSeniority = seniority.score !== null && skillsShare !== null;

  let matchScore = null;
  if (skillsShare !== null) {
    const fit = useSeniority ? 0.8 * skillsShare + 0.2 * (seniority.score / 100) : skillsShare;
    matchScore = Math.min(100, Math.max(0, Math.round(fit * 100)));
  }

  const suggestions = missing.slice(0, 5).map(skill => {
    const learningMap = {
      'react': 'Build projects with React Hooks + Context API',
      'typescript': 'Complete TypeScript Handbook + add TS to existing projects',
      'aws': 'Get AWS Cloud Practitioner certification',
      'docker': 'Containerize a personal project using Docker + Compose',
      'kubernetes': 'Follow the official Kubernetes interactive tutorial',
      'python': 'Complete Python for Everybody course on Coursera',
      'graphql': 'Build a GraphQL API with Apollo Server',
      'postgresql': 'Practice SQL queries on PostgreSQL with pgExercises.com',
      'machine learning': 'Take Andrew Ng\'s ML Specialization on Coursera',
      'system design': 'Study Designing Data-Intensive Applications (DDIA)',
    };
    return learningMap[skill.toLowerCase()] || `Study and practice ${skill} with hands-on projects`;
  });

  return {
    matchScore,
    matched,
    missing,
    suggestions,
    seniority,
    breakdown: {
      skillsSharePct: skillsShare === null ? null : Math.round(skillsShare * 100),
      skillsDetail: skillsShare === null
        ? 'No recognisable skills were found in the posting, so there is nothing to match.'
        : `${reqMatched} of ${required.length} required and ${prefMatched} of ${preferred.length} preferred skills are on your resume (required count 2×, preferred 1×).`,
      seniorityUsed: useSeniority,
      seniorityPct: useSeniority ? seniority.score : null,
      weights: useSeniority ? { skills: 80, seniority: 20 } : { skills: 100, seniority: 0 }
    }
  };
}

// ─── JD-based question generation ────────────────────────────────────────────

/**
 * generateJDQuestions — asks the server (Gemini) for questions written from THIS job description.
 *
 * Resolves to { ok:true, source:'gemini', model, questions } or
 *             { ok:false, code, error, canUseTemplates:true }.
 * It never substitutes the offline bank by itself: the caller decides, and labels the result.
 */
export async function generateJDQuestions(jdParsed, { count = 8, seniority = '', jobDescription = '', signal } = {}) {
  let response;
  try {
    response = await fetch('/api/resume/jd-questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: jdParsed.role || '',
        company: jdParsed.company || '',
        requiredSkills: jdParsed.requiredSkills || [],
        preferredSkills: jdParsed.preferredSkills || [],
        interviewFocus: jdParsed.interviewFocus || [],
        responsibilities: jdParsed.responsibilities || [],
        requiredLevel: jdParsed.requiredLevel || null,
        targetSeniority: seniority || '',
        jobDescription,
        count
      }),
      signal
    });
  } catch (err) {
    if (err?.name === 'AbortError') return { ok: false, code: 'ABORTED', error: 'Cancelled.', canUseTemplates: false };
    return { ok: false, code: 'NETWORK', error: 'The server could not be reached, so AI questions could not be generated. Start it with npm run server, then try again.', canUseTemplates: true };
  }

  const isJson = (response.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await response.json().catch(() => null) : null;
  if (response.ok && data?.success && Array.isArray(data.questions) && data.questions.length > 0) {
    return { ok: true, source: data.source || 'gemini', model: data.model || '', questions: data.questions };
  }
  return {
    ok: false,
    code: data?.code || `HTTP_${response.status}`,
    error: data?.error || `The question service did not respond correctly (HTTP ${response.status}).`,
    canUseTemplates: true
  };
}

/**
 * Offline fallback: GENERIC practice questions picked by the skills / focus areas found in the
 * posting. They are not written for the posting; callers must label them as such.
 */
export function generateTemplateQuestions(jdParsed, count = 8, targetSeniority = '') {
  const target = targetSeniority ? parseSeniority(targetSeniority) : null;
  const rank = target && target.rank !== null ? target.rank : (jdParsed.requiredLevel ? jdParsed.requiredLevel.rank : null);
  const level = rank === null ? 'mid' : rank <= 1 ? 'junior' : rank >= 3 ? 'senior' : 'mid';
  const questions = generateDeterministicQuestions({ ...jdParsed, experienceLevel: level }, count);
  return { ok: true, source: 'template', questions };
}

function generateDeterministicQuestions(jdParsed, count) {
  const skills = jdParsed.requiredSkills || [];
  const focus = jdParsed.interviewFocus || ['Behavioral', 'System Design'];
  const level = jdParsed.experienceLevel || 'mid';

  const questionBank = {
    'System Design': [
      { question: 'Design a scalable URL shortening service. Walk through your architecture choices.', difficulty: 'hard', reason: 'Tests distributed systems thinking and scalability awareness.' },
      { question: 'How would you design a notification system that handles millions of users?', difficulty: 'hard', reason: 'Evaluates knowledge of queues, pub/sub, and reliability.' },
      { question: 'Explain how you would architect a real-time chat application.', difficulty: 'medium', reason: 'Checks WebSocket/event-driven architecture knowledge.' },
    ],
    'Data Structures & Algorithms': [
      { question: 'Given an array of integers, find the longest subarray with sum equal to k.', difficulty: 'medium', reason: 'Tests sliding window and prefix sum techniques.' },
      { question: 'Implement a LRU (Least Recently Used) cache with O(1) operations.', difficulty: 'hard', reason: 'Classic problem testing LinkedList + HashMap combination.' },
      { question: 'Find the shortest path in a weighted graph using Dijkstra\'s algorithm.', difficulty: 'hard', reason: 'Tests graph traversal and priority queue knowledge.' },
    ],
    'Frontend Engineering': [
      { question: 'Explain the React reconciliation algorithm and virtual DOM diffing.', difficulty: 'medium', reason: 'Core React internals question for frontend roles.' },
      { question: 'How would you optimize a React application suffering from performance issues?', difficulty: 'medium', reason: 'Tests real-world debugging and optimization skills.' },
      { question: 'Implement a custom debounce function and explain when you\'d use it.', difficulty: 'easy', reason: 'Common frontend utility question testing JavaScript fundamentals.' },
    ],
    'Backend Engineering': [
      { question: 'How do you handle database connection pooling in a high-traffic Node.js API?', difficulty: 'medium', reason: 'Tests backend performance and scalability awareness.' },
      { question: 'Explain the differences between REST, GraphQL, and gRPC — when would you use each?', difficulty: 'medium', reason: 'API design question relevant to backend engineers.' },
      { question: 'How would you implement rate limiting in an Express.js application?', difficulty: 'medium', reason: 'Common security and reliability pattern for APIs.' },
    ],
    'Cloud & Infrastructure': [
      { question: 'Walk me through deploying a containerized application to Kubernetes with zero downtime.', difficulty: 'hard', reason: 'Tests cloud deployment and orchestration expertise.' },
      { question: 'How would you design a CI/CD pipeline for a microservices architecture?', difficulty: 'medium', reason: 'Evaluates DevOps practices and automation knowledge.' },
      { question: 'Explain the difference between horizontal and vertical scaling with examples.', difficulty: 'easy', reason: 'Fundamental cloud architecture concept for all roles.' },
    ],
    'Machine Learning': [
      { question: 'Explain overfitting and describe three techniques to prevent it.', difficulty: 'medium', reason: 'Core ML concept applicable to any ML engineering role.' },
      { question: 'How would you evaluate the performance of a classification model?', difficulty: 'easy', reason: 'Tests understanding of ML metrics and evaluation methodology.' },
      { question: 'Describe your experience with feature engineering — give a concrete example.', difficulty: 'medium', reason: 'Practical ML workflow knowledge assessment.' },
    ],
    'Database Design': [
      { question: 'When would you choose a NoSQL database over a relational database?', difficulty: 'easy', reason: 'Fundamental database selection decision-making question.' },
      { question: 'Explain database indexing — how do you decide what to index?', difficulty: 'medium', reason: 'Performance optimization knowledge for database-heavy roles.' },
      { question: 'How would you handle database migrations in a live production system?', difficulty: 'hard', reason: 'Tests zero-downtime deployment and schema evolution skills.' },
    ],
    'Behavioral': [
      { question: 'Tell me about a time you had to debug a critical production issue under pressure.', difficulty: 'medium', reason: 'Assesses problem-solving, calm under pressure, and communication.' },
      { question: `Describe a project where you had to learn ${skills[0] || 'a new technology'} quickly. How did you approach it?`, difficulty: 'easy', reason: 'Tests learning agility and self-directed growth.' },
      { question: 'Give an example of a technical disagreement with a colleague — how did you resolve it?', difficulty: 'medium', reason: 'Evaluates collaboration and conflict resolution skills.' },
    ],
    'DevOps & CI/CD': [
      { question: 'How do you ensure rollback capabilities in your deployment pipeline?', difficulty: 'medium', reason: 'Tests production reliability and deployment best practices.' },
      { question: 'Explain blue-green deployments and when you would use them.', difficulty: 'medium', reason: 'Common deployment strategy for high-availability systems.' },
    ],
    'Security': [
      { question: 'How do you prevent SQL injection in a web application?', difficulty: 'easy', reason: 'Basic security hygiene question for any backend role.' },
      { question: 'Explain how JWT authentication works and what its vulnerabilities are.', difficulty: 'medium', reason: 'Modern auth mechanism knowledge assessment.' },
    ],
  };

  const selected = [];
  const usedFocus = [...focus];
  if (!usedFocus.includes('Behavioral')) usedFocus.push('Behavioral');

  // Build skill-specific question
  if (skills.length > 0) {
    selected.push({
      question: `This role requires ${skills[0]}. Walk me through the most complex project you've built using it.`,
      category: skills[0],
      difficulty: level === 'junior' ? 'easy' : level === 'senior' || level === 'lead' ? 'hard' : 'medium',
      reason: `Checks depth with ${skills[0]}, the first skill the posting asks for.`,
    });
  }

  // Pull from focus areas
  for (const area of usedFocus) {
    if (selected.length >= count) break;
    const bank = questionBank[area] || [];
    for (const q of bank) {
      if (selected.length >= count) break;
      selected.push({ ...q, category: area });
    }
  }

  // If still need more, pull from remaining banks
  if (selected.length < count) {
    for (const [cat, bank] of Object.entries(questionBank)) {
      if (selected.length >= count) break;
      for (const q of bank) {
        if (selected.length >= count) break;
        if (!selected.find(s => s.question === q.question)) {
          selected.push({ ...q, category: cat });
        }
      }
    }
  }

  return selected.slice(0, count);
}
