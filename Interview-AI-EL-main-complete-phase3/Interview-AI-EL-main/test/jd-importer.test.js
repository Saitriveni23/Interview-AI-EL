import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  parseJobDescription, matchResumeToJD, validateJobDescriptionText, generateJDQuestions, generateTemplateQuestions, JDInputError, MIN_JD_WORDS
} from '../src/services/jdParserService.js';
import {
  normalizeJdQuestionInput, buildJdQuestionPrompt, normalizeQuestions, JdQuestionInputError
} from '../src/services/jdQuestionService.js';
import { parseLinkedInJob, JobParseError } from '../src/services/linkedInService.js';

const JD_A = `Senior Backend Engineer at Acme Cloud
Remote (US)

About the role
We are looking for a senior engineer to own our payments platform.

Requirements
- 6+ years of experience building backend services
- Strong Node.js, PostgreSQL and Kafka
- Experience with Kubernetes and AWS

Nice to have
- GraphQL

Responsibilities
- Design and run high-throughput services
- Mentor engineers`;

const JD_B = `Junior Frontend Developer at Beta Labs
Hybrid, Austin

Requirements
- 1+ years of experience with React and TypeScript
- HTML, CSS and accessibility basics

Nice to have
- Figma

Responsibilities
- Build user interface components
- Fix bugs reported by our design team`;

describe('JD importer (item 19): input validation', () => {
  it('rejects empty and too-short input with a message that says what to do', () => {
    assert.match(validateJobDescriptionText(''), /Paste a job description or upload/);
    assert.match(validateJobDescriptionText('Backend engineer wanted'), new RegExp(`at least ${MIN_JD_WORDS} words`));
    assert.equal(validateJobDescriptionText(JD_A), '');
  });

  it('parseJobDescription throws JDInputError instead of returning an empty or fake result', () => {
    assert.throws(() => parseJobDescription('too short'), JDInputError);
  });
});

describe('JD importer (item 19): parsing reads what is in the text', () => {
  it('extracts role, company, skills and the level the posting asks for', () => {
    const jd = parseJobDescription(JD_A);
    assert.match(jd.role, /Senior Backend Engineer/);
    assert.match(jd.company, /Acme Cloud/);
    for (const skill of ['Node.js', 'PostgreSQL', 'Kafka']) {
      assert.ok(jd.requiredSkills.some((s) => s.toLowerCase() === skill.toLowerCase()), `missing ${skill}: ${jd.requiredSkills}`);
    }
    assert.equal(jd.requiredLevel.rank, 3);
    assert.equal(jd.requiredLevel.years, 6);
    assert.equal(jd.remotePolicy, 'remote');
  });

  it('returns different results for different postings', () => {
    const a = parseJobDescription(JD_A);
    const b = parseJobDescription(JD_B);
    assert.notDeepEqual(a.requiredSkills, b.requiredSkills);
    assert.notEqual(a.requiredLevel.rank, b.requiredLevel.rank);
    assert.ok(b.requiredSkills.some((s) => /react/i.test(s)));
    assert.ok(!b.requiredSkills.some((s) => /kafka/i.test(s)));
  });

  it('does not make up fields the posting does not contain', () => {
    const bare = parseJobDescription('We are a small team that builds internal tools and we need someone who enjoys solving problems with a wide range of technologies every day.');
    assert.equal(bare.remotePolicy, null);
    assert.equal(bare.salaryRange, null);
    assert.equal(bare.requiredLevel, null);
    assert.deepEqual(bare.requiredSkills, []);
    assert.deepEqual(bare.interviewFocus, []);
  });
});

describe('JD importer (items 11, 16): resume match is computed and transparent', () => {
  const jd = parseJobDescription(JD_A);

  it('depends on the resume skills', () => {
    const strong = matchResumeToJD(['Node.js', 'PostgreSQL', 'Kafka', 'Kubernetes', 'AWS'], jd);
    const weak = matchResumeToJD(['Photoshop'], jd);
    assert.ok(strong.matchScore > weak.matchScore);
    assert.deepEqual(weak.matched, []);
    assert.ok(weak.missing.length > 0);
  });

  it('depends on the posting', () => {
    const skills = ['React', 'TypeScript', 'CSS'];
    assert.ok(matchResumeToJD(skills, parseJobDescription(JD_B)).matchScore > matchResumeToJD(skills, jd).matchScore);
  });

  it('is 100% skills when no target seniority is set, and 80/20 when it is', () => {
    const skills = ['Node.js', 'PostgreSQL'];
    const without = matchResumeToJD(skills, jd, null);
    assert.equal(without.breakdown.seniorityUsed, false);
    assert.deepEqual(without.breakdown.weights, { skills: 100, seniority: 0 });
    const withSen = matchResumeToJD(skills, jd, 'Mid-Level (3-5 yrs)');
    assert.equal(withSen.breakdown.seniorityUsed, true);
    assert.deepEqual(withSen.breakdown.weights, { skills: 80, seniority: 20 });
    const expected = Math.round((0.8 * (without.breakdown.skillsSharePct / 100) + 0.2 * 0.65) * 100);
    assert.equal(withSen.matchScore, expected);
    assert.match(withSen.seniority.message, /stretch/i);
  });

  it('has no score (null, not 70) when the posting names no recognisable skills', () => {
    const empty = parseJobDescription('We are a small team that builds internal tools and we need someone who enjoys solving problems with a wide range of technologies every day.');
    assert.equal(matchResumeToJD(['Node.js'], empty).matchScore, null);
  });
});

describe('JD importer (item 19): the Generate button talks to the server and reports honestly', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });
  const jd = parseJobDescription(JD_A);
  const jsonResponse = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body });

  it('awaits the server and returns its questions with the model that wrote them', async () => {
    let sent;
    globalThis.fetch = async (url, init) => {
      sent = { url, body: JSON.parse(init.body) };
      return jsonResponse(200, { success: true, source: 'gemini', model: 'test-model', questions: [{ question: 'How would you design the payments ledger?', category: 'System Design', difficulty: 'hard', reason: 'x' }] });
    };
    const res = await generateJDQuestions(jd, { jobDescription: JD_A, seniority: 'Senior (5-8 yrs)' });
    assert.equal(res.ok, true);
    assert.equal(res.source, 'gemini');
    assert.equal(res.model, 'test-model');
    assert.equal(sent.url, '/api/resume/jd-questions');
    assert.equal(sent.body.jobDescription, JD_A);
    assert.equal(sent.body.targetSeniority, 'Senior (5-8 yrs)');
    assert.ok(sent.body.requiredSkills.length > 0);
  });

  it('turns a missing API key into an honest error, not silent success', async () => {
    globalThis.fetch = async () => jsonResponse(503, { success: false, code: 'NO_API_KEY', error: 'Gemini is not configured. Add GEMINI_API_KEY to the server .env.' });
    const res = await generateJDQuestions(jd, { jobDescription: JD_A });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'NO_API_KEY');
    assert.match(res.error, /GEMINI_API_KEY/);
    assert.equal(res.canUseTemplates, true);
  });

  it('reports an unreachable server', async () => {
    globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
    const res = await generateJDQuestions(jd, { jobDescription: JD_A });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'NETWORK');
    assert.match(res.error, /npm run server/);
  });

  it('treats an empty reply from the server as a failure', async () => {
    globalThis.fetch = async () => jsonResponse(200, { success: true, questions: [] });
    assert.equal((await generateJDQuestions(jd, {})).ok, false);
  });

  it('keeps offline questions separate and labelled as the generic bank', () => {
    const res = generateTemplateQuestions(jd, 6, 'Senior (5-8 yrs)');
    assert.equal(res.source, 'template');
    assert.ok(res.questions.length > 0 && res.questions.length <= 6);
  });
});

describe('JD importer (item 19): the server-side question service', () => {
  it('rejects a request with neither a job description nor skills', () => {
    assert.throws(() => normalizeJdQuestionInput({ jobDescription: 'short' }), JdQuestionInputError);
  });

  it('builds a prompt from the posting only and tells the model not to assume more', () => {
    const input = normalizeJdQuestionInput({ jobDescription: JD_A, role: 'Senior Backend Engineer', company: 'Acme Cloud', requiredSkills: ['Node.js'], targetSeniority: 'Senior (5-8 yrs)' });
    const prompt = buildJdQuestionPrompt(input);
    assert.match(prompt, /Acme Cloud/);
    assert.match(prompt, /payments platform/);
    assert.match(prompt, /Do not assume anything/);
    assert.match(prompt, /Senior \(5-8 yrs\)/);
  });

  it('keeps only well-formed, de-duplicated questions and errors when none are usable', () => {
    const q = normalizeQuestions([
      { question: 'Explain how you would shard the payments ledger.', category: 'System Design', difficulty: 'HARD', reason: 'Scale' },
      { question: 'Explain how you would shard the payments ledger.' },
      { question: 'short' }
    ], 8);
    assert.equal(q.length, 1);
    assert.equal(q[0].difficulty, 'hard');
    assert.throws(() => normalizeQuestions([{ question: 'x' }], 8), (e) => e.code === 'BAD_RESPONSE');
  });
});

describe('LinkedIn / pasted job parser (item 19): no guessing', () => {
  it('rejects a bare link and tiny text with specific codes', () => {
    assert.throws(() => parseLinkedInJob('https://www.linkedin.com/jobs/view/123456789'), (e) => e instanceof JobParseError && e.code === 'URL_ONLY');
    assert.throws(() => parseLinkedInJob('Engineer'), (e) => e.code === 'TOO_SHORT');
  });

  it('reads title and company from the text and never from the URL', () => {
    const r = parseLinkedInJob(JD_A, 'https://www.linkedin.com/jobs/view/987/stripe-staff-engineer');
    assert.equal(r.title, 'Senior Backend Engineer');
    assert.equal(r.company, 'Acme Cloud');
    // the link is kept only as the user's own reference; nothing is derived from it
    assert.equal(r.sourceUrl, 'https://www.linkedin.com/jobs/view/987/stripe-staff-engineer');
    assert.doesNotMatch(JSON.stringify({ ...r, sourceUrl: '' }), /stripe/i);
    assert.ok(!r.requiredSkills.some((s) => /\band$/i.test(s)), `junk skill in ${r.requiredSkills}`);
  });
});

describe('Skill detection does not invent skills from dotted names', () => {
  it('"Node.js" / "Vue.js" do not also report JavaScript', async () => {
    const { SkillExtractor } = await import('../src/services/skillExtractor.js');
    const ex = new SkillExtractor();
    const found = ex.detectSkills('Strong Node.js, PostgreSQL and Kafka. We also use Vue.js and Next.js.');
    assert.ok(found.includes('Node.js'));
    assert.ok(!found.includes('JavaScript'), `JavaScript was invented: ${found.join(', ')}`);
  });

  it('still finds JavaScript when the text really asks for it', async () => {
    const { SkillExtractor } = await import('../src/services/skillExtractor.js');
    const ex = new SkillExtractor();
    for (const text of ['Experience with JavaScript and React', 'Strong JS skills', 'We write plain JS.', 'Node.js and JavaScript']) {
      assert.ok(ex.detectSkills(text).includes('JavaScript'), text);
    }
  });
});

describe('Skills named directly in a posting are recognised', () => {
  it('finds Kafka, Figma and friends, and does not hallucinate them from other words', async () => {
    const { SkillExtractor } = await import('../src/services/skillExtractor.js');
    const ex = new SkillExtractor();
    const found = ex.detectSkills('Strong Node.js, PostgreSQL and Kafka. Nice to have: Figma, gRPC.');
    for (const s of ['Node.js', 'PostgreSQL', 'Kafka', 'Figma', 'gRPC']) assert.ok(found.includes(s), `${s} missing from ${found.join(', ')}`);
    const none = ex.detectSkills('We value kindness, curiosity and clear writing.');
    for (const s of ['Kafka', 'Figma', 'gRPC', 'Cypress']) assert.ok(!none.includes(s), s);
  });
});

describe('A nice-to-have skill is not also counted as required', () => {
  it('GraphQL under "Nice to have" is preferred only', () => {
    const jd = [
      'Senior Backend Engineer at Acme Cloud',
      '',
      'Requirements',
      '- 6+ years of experience building backend services',
      '- Strong Node.js, PostgreSQL and Kafka',
      '- Experience with Kubernetes and AWS',
      '',
      'Nice to have',
      '- GraphQL',
      '',
      'Responsibilities',
      '- Design and run high-throughput services'
    ].join('\n');
    const parsed = parseJobDescription(jd);
    const required = parsed.requiredSkills.map((s) => s.toLowerCase());
    assert.ok(!required.includes('graphql'), `required: ${required.join(', ')}`);
    assert.deepEqual(parsed.preferredSkills.map((s) => s.toLowerCase()), ['graphql']);
    for (const s of ['node.js', 'postgresql', 'kafka', 'kubernetes', 'aws']) assert.ok(required.includes(s), `${s} missing from ${required.join(', ')}`);
  });
});

describe('One-word bullets in a section are not dropped', () => {
  it('"Nice to have - Redis" yields a preferred skill', () => {
    const parsed = parseJobDescription([
      'Junior Frontend Developer at Beta Labs', '', 'Requirements', '- 1+ years of experience with React and TypeScript', '- HTML, CSS and accessibility basics',
      '', 'Nice to have', '- Redis', '', 'Responsibilities', '- Build user interface components'
    ].join('\n'));
    assert.deepEqual(parsed.preferredSkills.map((s) => s.toLowerCase()), ['redis']);
    assert.ok(!parsed.requiredSkills.map((s) => s.toLowerCase()).includes('redis'));
  });
});
