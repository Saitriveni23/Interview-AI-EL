/**
 * Shared Gemini access: key detection, a model fallback chain and *specific* error reasons.
 *
 * Why this exists: question generation used to call one hard-coded preview model and
 * collapse every failure (no key, retired model, quota, malformed JSON) into the same
 * "Unable to generate interview questions", so the UI could only say "unavailable".
 * Now each failure keeps its reason, and the UI can tell the user exactly what to fix.
 *
 * The API key is read from the environment only and is never logged or returned.
 */

import { GoogleGenAI } from '@google/genai';

/** Models are tried in order; set GEMINI_MODEL to pin your own first choice. */
export function getModelChain() {
  const chain = [
    process.env.GEMINI_MODEL,
    'gemini-flash-latest',
    'gemini-2.5-flash',
    'gemini-3-flash-preview'
  ]
    .map((m) => (m || '').trim())
    .filter(Boolean);
  return [...new Set(chain)];
}

export function isGeminiConfigured() {
  return Boolean((process.env.GEMINI_API_KEY || '').trim());
}

export class GeminiError extends Error {
  /** @param {'NO_API_KEY'|'INVALID_KEY'|'QUOTA'|'MODEL_UNAVAILABLE'|'BAD_RESPONSE'|'NETWORK'|'UNKNOWN'} code */
  constructor(code, message, cause) {
    super(message);
    this.name = 'GeminiError';
    this.code = code;
    if (cause) this.cause = cause;
  }
}

const MESSAGES = {
  NO_API_KEY: 'Gemini is not configured: GEMINI_API_KEY is missing from the server environment (.env).',
  INVALID_KEY: 'Gemini rejected the API key. Check that GEMINI_API_KEY is correct and the Gemini API is enabled for it.',
  QUOTA: 'The Gemini API quota or rate limit was reached. Try again in a minute, or check your plan and quota.',
  MODEL_UNAVAILABLE: 'None of the configured Gemini models is available to this key. Set GEMINI_MODEL to a model you can use.',
  BAD_RESPONSE: 'Gemini replied, but not in a usable format. Please try again.',
  NETWORK: 'The server could not reach the Gemini API. Check its internet connection.',
  UNKNOWN: 'Gemini could not generate this right now.'
};

export function classifyGeminiError(err) {
  if (err instanceof GeminiError) return err.code;
  const text = `${err?.status ?? ''} ${err?.code ?? ''} ${err?.message ?? ''}`.toLowerCase();
  if (/api key|api_key|permission_denied|unauthenticated|\b401\b|\b403\b/.test(text)) return 'INVALID_KEY';
  if (/quota|rate limit|resource_exhausted|\b429\b/.test(text)) return 'QUOTA';
  if (/\b404\b|not.?found|not supported|is not found for api version/.test(text)) return 'MODEL_UNAVAILABLE';
  if (/enotfound|econnrefused|econnreset|etimedout|fetch failed|network|socket/.test(text)) return 'NETWORK';
  return 'UNKNOWN';
}

/** A short, user-facing reason that is safe to show in the UI (never contains the key). */
export function describeGeminiError(err) {
  const code = classifyGeminiError(err);
  return { code, message: MESSAGES[code] || MESSAGES.UNKNOWN };
}

/** Pulls a JSON value out of a model reply, tolerating ```json fences and stray prose. */
export function extractJson(text) {
  const raw = String(text ?? '').trim();
  if (!raw) throw new GeminiError('BAD_RESPONSE', MESSAGES.BAD_RESPONSE);
  const unfenced = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    return JSON.parse(unfenced);
  } catch (_) {
    const start = unfenced.search(/[\[{]/);
    const end = Math.max(unfenced.lastIndexOf(']'), unfenced.lastIndexOf('}'));
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(unfenced.slice(start, end + 1));
      } catch (_) {
        /* fall through */
      }
    }
    throw new GeminiError('BAD_RESPONSE', MESSAGES.BAD_RESPONSE);
  }
}

/**
 * Runs a prompt through the model chain and returns the first usable reply.
 * @returns {Promise<{ text: string, model: string }>}
 */
export async function generateWithGemini({ prompt, json = false, temperature, signal } = {}) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) throw new GeminiError('NO_API_KEY', MESSAGES.NO_API_KEY);

  const ai = new GoogleGenAI({ apiKey });
  let lastError = null;

  for (const model of getModelChain()) {
    try {
      const config = {};
      if (json) config.responseMimeType = 'application/json';
      if (typeof temperature === 'number') config.temperature = temperature;
      const response = await ai.models.generateContent({ model, contents: prompt, config, ...(signal ? { signal } : {}) });
      const text = response?.text;
      if (!text) throw new GeminiError('BAD_RESPONSE', MESSAGES.BAD_RESPONSE);
      return { text, model };
    } catch (err) {
      lastError = err;
      const code = classifyGeminiError(err);
      // A bad key or an exhausted quota will not be fixed by trying another model.
      if (code === 'INVALID_KEY' || code === 'QUOTA' || code === 'NETWORK') break;
      console.warn(`[gemini] ${model} failed (${code}); ${code === 'MODEL_UNAVAILABLE' ? 'trying the next model' : 'giving up on this model'}.`);
    }
  }

  const { code, message } = describeGeminiError(lastError);
  throw new GeminiError(code, message, lastError);
}
