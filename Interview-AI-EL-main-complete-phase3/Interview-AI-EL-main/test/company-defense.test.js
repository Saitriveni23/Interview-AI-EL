import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  validateCompanyInput, buildOfflineCompanyQuestions, detectThemes, generateCompanyQuestions, MIN_DESCRIPTION_WORDS
} from '../src/services/companyPrepService.js';
import {
  normalizeCompanyInput, buildCompanyQuestionPrompt, normalizeCompanyQuestions, CompanyInputError
} from '../src/services/companyQuestionService.js';

const DESC = 'Northwind Freight builds routing software for logistics fleets. We run high-traffic APIs, care about reliability and on-call quality, and put customers first.';
const CLAIMS = [
  'Built a Node.js and PostgreSQL billing service that handled 2 million requests per day',
  'Reduced page load time by 40% by introducing Redis caching in React'
];

describe('Custom company defense (item 18): the form is validated and missing details are explained', () => {
  it('requires a name and a description, with a message for each', () => {
    const r = validateCompanyInput({ name: '', description: '' });
    assert.equal(r.ok, false);
    assert.match(r.errors.name, /company name/i);
    assert.match(r.errors.description, /Describe the company/);
  });

  it('asks for more detail when the description is too thin to tailor anything', () => {
    const r = validateCompanyInput({ name: 'Northwind', description: 'A logistics company' });
    assert.equal(r.ok, false);
    assert.match(r.errors.description, new RegExp(`at least ${MIN_DESCRIPTION_WORDS}`));
    assert.equal(r.errors.name, undefined);
  });

  it('accepts a real name and description and trims them; role is optional', () => {
    const r = validateCompanyInput({ name: '  Northwind Freight ', description: DESC });
    assert.equal(r.ok, true);
    assert.equal(r.value.name, 'Northwind Freight');
    assert.equal(r.value.role, '');
  });

  it('rejects an oversized name or description instead of silently cutting it', () => {
    assert.match(validateCompanyInput({ name: 'x'.repeat(200), description: DESC }).errors.name, /under 80/);
    assert.match(validateCompanyInput({ name: 'Acme', description: 'word '.repeat(1000) }).errors.description, /too long/);
  });
});

describe('Custom company defense (item 18): offline questions use only what the user wrote', () => {
  it('detects themes only from words that are in the description', () => {
    const themes = detectThemes(DESC).map((t) => t.label);
    assert.ok(themes.includes('Scale & performance'));
    assert.ok(themes.includes('Reliability'));
    assert.ok(themes.includes('Customer focus'));
    assert.ok(!themes.includes('Security, privacy & compliance'));
  });

  it('quotes the company by name and the user\'s own words', () => {
    const { questions } = buildOfflineCompanyQuestions({ name: 'Northwind Freight', description: DESC, claims: CLAIMS });
    const all = questions.map((q) => q.text).join('\n');
    assert.match(all, /Northwind Freight/);
    assert.match(all, /routing software for logistics fleets/);
  });

  it('adds resume questions only for real claims, and says so when there are none', () => {
    const withClaims = buildOfflineCompanyQuestions({ name: 'Northwind Freight', description: DESC, claims: CLAIMS });
    assert.equal(withClaims.questions.filter((q) => q.type === 'claim').length, 2);
    assert.ok(withClaims.questions.filter((q) => q.type === 'claim').every((q) => CLAIMS.includes(q.claim)));
    const none = buildOfflineCompanyQuestions({ name: 'Northwind Freight', description: DESC, claims: [] });
    assert.equal(none.questions.filter((q) => q.type === 'claim').length, 0);
    assert.ok(none.notes.some((n) => /No resume claims/.test(n)));
  });

  it('differs for different companies and never contains facts the user did not give', () => {
    const a = buildOfflineCompanyQuestions({ name: 'Northwind Freight', description: DESC, claims: [] });
    const b = buildOfflineCompanyQuestions({ name: 'Lumen Health', description: 'Lumen Health builds patient scheduling software for clinics and takes privacy, compliance and HIPAA audits very seriously.', claims: [] });
    assert.notDeepEqual(a.questions.map((q) => q.text), b.questions.map((q) => q.text));
    assert.ok(b.themes.includes('Security, privacy & compliance'));
    assert.doesNotMatch(JSON.stringify(a), /billion|founded|headquarter|revenue|IPO/i);
  });

  it('tells the user when the description gave nothing to tailor on', () => {
    const r = buildOfflineCompanyQuestions({ name: 'Quiet Co', description: 'Quiet Co is a company located in a building somewhere near a river and a park.', claims: [] });
    assert.deepEqual(r.themes, []);
    assert.ok(r.notes.some((n) => /No specific themes/.test(n)));
  });
});

describe('Custom company defense (item 18): the AI route is grounded in the same text', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });
  const jsonResponse = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body });

  it('server input validation matches the form rules', () => {
    assert.throws(() => normalizeCompanyInput({ companyName: 'Northwind', companyDescription: 'too short' }), CompanyInputError);
    const ok = normalizeCompanyInput({ companyName: 'Northwind Freight', companyDescription: DESC, role: 'Backend Engineer', claims: [...CLAIMS, 'tiny'], count: 99 });
    assert.equal(ok.claims.length, 2); // too-short "claims" are dropped
    assert.equal(ok.count, 12); // capped
  });

  it('the prompt contains the description and resume lines, and forbids inventing facts', () => {
    const prompt = buildCompanyQuestionPrompt(normalizeCompanyInput({ companyName: 'Northwind Freight', companyDescription: DESC, claims: CLAIMS, role: 'Backend Engineer', targetSeniority: 'Senior (5-8 yrs)' }));
    assert.match(prompt, /Northwind Freight/);
    assert.match(prompt, /routing software for logistics fleets/);
    assert.match(prompt, /Reduced page load time by 40%/);
    assert.match(prompt, /ONLY facts you may use about the company are in the description/);
    assert.match(prompt, /Never invent experience/);
    assert.match(prompt, /Senior \(5-8 yrs\)/);
  });

  it('tells the model there are no resume lines when none were given', () => {
    const prompt = buildCompanyQuestionPrompt(normalizeCompanyInput({ companyName: 'Northwind Freight', companyDescription: DESC }));
    assert.match(prompt, /No resume lines were provided/);
    assert.doesNotMatch(prompt, /Lines from the candidate/);
  });

  it('normalises model output: drops duplicates and junk, never labels a question "resume" without resume lines', () => {
    const q = normalizeCompanyQuestions([
      { question: 'Why Northwind Freight, and what part of routing software interests you?', basedOn: 'description', category: 'Motivation', reason: 'From the description' },
      { question: 'Why Northwind Freight, and what part of routing software interests you?' },
      { question: 'Tell me about your billing service.', basedOn: 'resume' },
      { question: 'no' }
    ], 8, false);
    assert.equal(q.length, 2);
    assert.ok(q.every((x) => x.basedOn !== 'resume'));
    assert.throws(() => normalizeCompanyQuestions([], 8), (e) => e.code === 'BAD_RESPONSE');
  });

  it('client: sends the description and claims to the server and returns what it wrote', async () => {
    let sent;
    globalThis.fetch = async (url, init) => { sent = { url, body: JSON.parse(init.body) }; return jsonResponse(200, { success: true, source: 'gemini', model: 'm', questions: [{ type: 'company', text: 'Why Northwind Freight?' }] }); };
    const res = await generateCompanyQuestions({ name: 'Northwind Freight', description: DESC, claims: CLAIMS, seniority: 'Senior (5-8 yrs)' });
    assert.equal(res.ok, true);
    assert.equal(sent.url, '/api/resume/company-questions');
    assert.equal(sent.body.companyName, 'Northwind Freight');
    assert.equal(sent.body.companyDescription, DESC);
    assert.deepEqual(sent.body.claims, CLAIMS);
  });

  it('client: surfaces a missing key or an unreachable server as an error, offering offline questions only as a choice', async () => {
    globalThis.fetch = async () => jsonResponse(503, { success: false, code: 'NO_API_KEY', error: 'Gemini is not configured. Add GEMINI_API_KEY to the server .env.' });
    const keyless = await generateCompanyQuestions({ name: 'Northwind Freight', description: DESC });
    assert.equal(keyless.ok, false);
    assert.equal(keyless.code, 'NO_API_KEY');
    assert.equal(keyless.canUseOffline, true);
    assert.equal(keyless.questions, undefined);
    globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
    const down = await generateCompanyQuestions({ name: 'Northwind Freight', description: DESC });
    assert.equal(down.code, 'NETWORK');
    globalThis.fetch = async () => jsonResponse(400, { success: false, code: 'BAD_INPUT', error: 'bad' });
    assert.equal((await generateCompanyQuestions({ name: 'x', description: 'y' })).canUseOffline, false);
  });
});
