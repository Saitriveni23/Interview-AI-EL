/**
 * Interview questions written from ONE job description, using Gemini.
 *
 * Grounding: the prompt contains only what the user pasted (role, company, skills, text) plus the
 * seniority they chose. The model is told not to assume anything else about the employer or the
 * candidate. If Gemini is not configured or fails, the caller gets a GeminiError with a specific,
 * safe reason — there is no silent substitute here.
 */
import { generateWithGemini, extractJson, GeminiError } from './geminiClient.js';

const MAX_JD_CHARS = 8000;
const DIFFICULTIES = ['easy', 'medium', 'hard'];
const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const list = (v, max = 20, len = 60) => (Array.isArray(v) ? v : []).map((x) => clip(x, len)).filter(Boolean).slice(0, max);

export class JdQuestionInputError extends Error {
  constructor(message) {
    super(message);
    this.name = 'JdQuestionInputError';
    this.code = 'BAD_INPUT';
  }
}

/** Validates and trims the request body. Throws JdQuestionInputError with a user-safe message. */
export function normalizeJdQuestionInput(body = {}) {
  const jobDescription = String(body.jobDescription ?? '').trim().slice(0, MAX_JD_CHARS);
  const requiredSkills = list(body.requiredSkills);
  const preferredSkills = list(body.preferredSkills);
  const words = (jobDescription.match(/\S+/g) || []).length;
  if (words < 15 && requiredSkills.length === 0) {
    throw new JdQuestionInputError('Provide the job description text (at least 15 words) or at least one required skill.');
  }
  const count = Math.max(3, Math.min(12, Number.parseInt(body.count, 10) || 8));
  return {
    role: clip(body.role, 100),
    company: clip(body.company, 100),
    requiredSkills,
    preferredSkills,
    interviewFocus: list(body.interviewFocus, 10, 60),
    responsibilities: list(body.responsibilities, 8, 200),
    requiredLevel: body.requiredLevel && typeof body.requiredLevel === 'object'
      ? { name: clip(body.requiredLevel.name, 40), years: Number.isFinite(Number(body.requiredLevel.years)) ? Number(body.requiredLevel.years) : null }
      : null,
    targetSeniority: clip(body.targetSeniority, 80),
    jobDescription,
    count
  };
}

export function buildJdQuestionPrompt(input) {
  const lines = [
    'You are an experienced interviewer preparing questions for ONE specific job.',
    'Use ONLY the job information below. Do not assume anything about the employer, the product, or the candidate that is not written here.',
    '',
    `Role: ${input.role || 'not stated'}`,
    `Company: ${input.company || 'not stated'}`,
    `Required skills found in the posting: ${input.requiredSkills.join(', ') || 'none recognised'}`,
    `Preferred skills found in the posting: ${input.preferredSkills.join(', ') || 'none recognised'}`,
    `Seniority the posting asks for: ${input.requiredLevel ? `${input.requiredLevel.name}${input.requiredLevel.years ? ` (${input.requiredLevel.years}+ years)` : ''}` : 'not stated'}`,
    `Seniority the candidate is targeting: ${input.targetSeniority || 'not stated'}`
  ];
  if (input.responsibilities.length) lines.push('Responsibilities listed:', ...input.responsibilities.map((r) => `- ${r}`));
  if (input.jobDescription) lines.push('', 'Full job description:', '"""', input.jobDescription, '"""');
  lines.push(
    '',
    `Write exactly ${input.count} interview questions that test what THIS posting asks for. Match difficulty to the seniority above.`,
    'Return ONLY a JSON array. Each item: {"question": string, "category": string, "difficulty": "easy"|"medium"|"hard", "reason": string}.',
    '"reason" is one sentence naming the part of the posting the question tests. Do not invent facts about the company.'
  );
  return lines.join('\n');
}

/** Keeps only well-formed questions; throws BAD_RESPONSE if nothing usable is left. */
export function normalizeQuestions(raw, count) {
  const arr = Array.isArray(raw) ? raw : Array.isArray(raw?.questions) ? raw.questions : [];
  const out = [];
  const seen = new Set();
  for (const item of arr) {
    const question = clip(item?.question, 500);
    if (question.length < 15 || seen.has(question.toLowerCase())) continue;
    seen.add(question.toLowerCase());
    const difficulty = DIFFICULTIES.includes(String(item?.difficulty).toLowerCase()) ? String(item.difficulty).toLowerCase() : 'medium';
    out.push({
      question,
      category: clip(item?.category, 60) || 'General',
      difficulty,
      reason: clip(item?.reason, 240)
    });
    if (out.length >= count) break;
  }
  if (out.length === 0) {
    throw new GeminiError('BAD_RESPONSE', 'Gemini replied, but not in a usable format. Please try again.');
  }
  return out;
}

export async function generateJdQuestions(body) {
  const input = normalizeJdQuestionInput(body);
  const { text, model } = await generateWithGemini({ prompt: buildJdQuestionPrompt(input), json: true, temperature: 0.4 });
  const questions = normalizeQuestions(extractJson(text), input.count);
  return { questions, model, source: 'gemini' };
}
