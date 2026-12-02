/**
 * Server side of custom Company Defense: questions written by Gemini for ONE company the user
 * described, optionally tied to the user's own (redacted) resume claims.
 *
 * Grounding: the prompt contains only the company name/description the user typed, the role and
 * seniority they chose, and resume lines they actually have. The model is told not to add facts
 * about the company that are not in the description, and not to invent candidate experience.
 * If Gemini is unavailable the caller gets a GeminiError with a specific, safe reason.
 */
import { generateWithGemini, extractJson, GeminiError } from './geminiClient.js';
import { validateCompanyInput } from './companyPrepService.js';

const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const BASED_ON = ['description', 'resume', 'role'];

export class CompanyInputError extends Error {
  constructor(message, fields = {}) {
    super(message);
    this.name = 'CompanyInputError';
    this.code = 'BAD_INPUT';
    this.fields = fields;
  }
}

/** Validates and trims the request body. Throws CompanyInputError with a user-safe message. */
export function normalizeCompanyInput(body = {}) {
  const checked = validateCompanyInput({ name: body.companyName, description: body.companyDescription, role: body.role });
  if (!checked.ok) {
    throw new CompanyInputError(Object.values(checked.errors).join(' '), checked.errors);
  }
  const claims = (Array.isArray(body.claims) ? body.claims : []).map((c) => clip(c, 300)).filter((c) => c.length >= 15).slice(0, 6);
  const count = Math.max(3, Math.min(12, Number.parseInt(body.count, 10) || 8));
  return {
    name: checked.value.name,
    description: checked.value.description,
    role: checked.value.role,
    targetSeniority: clip(body.targetSeniority, 80),
    claims,
    count
  };
}

export function buildCompanyQuestionPrompt(input) {
  const lines = [
    'You are an interviewer preparing a candidate for an interview at ONE specific company.',
    'The ONLY facts you may use about the company are in the description below, which the candidate wrote.',
    'Do not add products, numbers, culture claims, or interview-process claims about the company that are not in that description.',
    'Do not assume anything about the candidate beyond the resume lines given. Never invent experience.',
    '',
    `Company name: ${input.name}`,
    'Company description (written by the candidate):',
    '"""',
    input.description,
    '"""',
    `Role being interviewed for: ${input.role || 'not stated'}`,
    `Seniority the candidate is targeting: ${input.targetSeniority || 'not stated'}`
  ];
  if (input.claims.length) {
    lines.push('', 'Lines from the candidate\'s resume (real):', ...input.claims.map((c) => `- ${c}`));
  } else {
    lines.push('', 'No resume lines were provided, so do not write questions about the candidate\'s past work.');
  }
  lines.push(
    '',
    `Write exactly ${input.count} interview questions that test fit for THIS company as described${input.claims.length ? ', mixing company-focused questions with questions that probe the resume lines against what the company values' : ''}.`,
    'Return ONLY a JSON array. Each item: {"question": string, "category": string, "basedOn": "description"|"resume"|"role", "reason": string}.',
    '"reason" is one sentence naming the part of the description (or resume line) the question follows from.'
  );
  return lines.join('\n');
}

/** Keeps only well-formed questions; throws BAD_RESPONSE if nothing usable is left. */
export function normalizeCompanyQuestions(raw, count, hasClaims = true) {
  const arr = Array.isArray(raw) ? raw : Array.isArray(raw?.questions) ? raw.questions : [];
  const out = [];
  const seen = new Set();
  for (const item of arr) {
    const text = clip(item?.question, 500);
    if (text.length < 15 || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    let basedOn = BASED_ON.includes(String(item?.basedOn).toLowerCase()) ? String(item.basedOn).toLowerCase() : 'description';
    if (basedOn === 'resume' && !hasClaims) basedOn = 'description';
    out.push({
      type: basedOn === 'resume' ? 'claim' : 'company',
      category: clip(item?.category, 60) || 'Company fit',
      basedOn,
      text,
      reason: clip(item?.reason, 240)
    });
    if (out.length >= count) break;
  }
  if (out.length === 0) {
    throw new GeminiError('BAD_RESPONSE', 'Gemini replied, but not in a usable format. Please try again.');
  }
  return out;
}

export async function generateCompanyQuestions(body) {
  const input = normalizeCompanyInput(body);
  const { text, model } = await generateWithGemini({ prompt: buildCompanyQuestionPrompt(input), json: true, temperature: 0.4 });
  const questions = normalizeCompanyQuestions(extractJson(text), input.count, input.claims.length > 0);
  return { questions, model, source: 'gemini' };
}
