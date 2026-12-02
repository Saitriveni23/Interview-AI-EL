/**
 * Company-specific interview prep (Company Defense Mode).
 *
 * Two kinds of company:
 *  - a built-in style profile (Google, Amazon, ...): a GENERAL summary of how the company is
 *    commonly described to interview. It is a template, not an official or current question list.
 *  - a CUSTOM company the user describes (name + description). Questions for it are written by
 *    Gemini from exactly that text (server route /api/resume/company-questions), or — only when
 *    the user chooses it after an AI failure — assembled offline from keywords in their description.
 *
 * This file has no Node-only imports so the browser and the server can share the validation.
 *
 * Honest-data rules: no resume claims are ever invented (no claims -> no claim questions), and
 * nothing is said about the company beyond what the user wrote.
 */

export const MIN_DESCRIPTION_WORDS = 8;
export const MAX_NAME_CHARS = 80;
export const MAX_DESCRIPTION_CHARS = 3000;

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const wordCount = (s) => (String(s ?? '').match(/\S+/g) || []).length;

/**
 * Validates what the user typed in the custom company form.
 * @returns {{ok:true, value:{name:string, description:string, role:string}} |
 *           {ok:false, errors:{name?:string, description?:string}}}
 */
export function validateCompanyInput({ name = '', description = '', role = '' } = {}) {
  const errors = {};
  const n = clean(name);
  const d = String(description ?? '').trim();
  if (!n) {
    errors.name = 'Enter the company name.';
  } else if (n.length < 2) {
    errors.name = 'The company name is too short.';
  } else if (n.length > MAX_NAME_CHARS) {
    errors.name = `Keep the company name under ${MAX_NAME_CHARS} characters.`;
  }
  const words = wordCount(d);
  if (!d) {
    errors.description = 'Describe the company (what it does, its values or culture, its tech, how it interviews). The questions can only be tailored to what you write here.';
  } else if (words < MIN_DESCRIPTION_WORDS) {
    errors.description = `Add a little more detail: ${words} word${words === 1 ? '' : 's'} is not enough to tailor questions (at least ${MIN_DESCRIPTION_WORDS}).`;
  } else if (d.length > MAX_DESCRIPTION_CHARS) {
    errors.description = `The description is too long (limit ${MAX_DESCRIPTION_CHARS} characters). Keep the parts that matter for interviewing.`;
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { name: n, description: d, role: clean(role).slice(0, 100) } };
}

/** First `n` words of the user's own description, for quoting back to them. */
function snippet(text, n = 14) {
  const w = String(text || '').trim().split(/\s+/).slice(0, n).join(' ');
  return w.length < String(text || '').trim().length ? `${w}…` : w;
}

// Keyword -> theme. A theme is only used when its words really appear in the user's description.
const THEMES = [
  {
    key: 'scale', label: 'Scale & performance', re: /\b(scal(e|es|ing|able)|millions?|billions?|high[- ]traffic|throughput|latency|performance|large[- ]scale|distributed)\b/i,
    questions: (c) => [`${c} operates at the scale you described. Walk me through a system you built or improved for load or latency: what was the bottleneck, and how did you measure the improvement?`]
  },
  {
    key: 'reliability', label: 'Reliability', re: /\b(reliab\w*|uptime|availability|incident|on[- ]call|sre|resilien\w*|mission[- ]critical|outage)\b/i,
    questions: (c) => [`Reliability matters at ${c}. Tell me about an incident you handled: how it was detected, what you did first, and what changed afterwards.`]
  },
  {
    key: 'customer', label: 'Customer focus', re: /\b(customers?|users?|clients?|user experience|ux|product[- ]led|consumer)\b/i,
    questions: (c) => [`${c} puts customers or users first. Describe a time you changed a technical decision because of what users needed. What evidence did you use?`]
  },
  {
    key: 'security', label: 'Security, privacy & compliance', re: /\b(security|privacy|compliance|regulat\w*|fintech|banking|payments?|health(care)?|hipaa|gdpr|pci|audit)\b/i,
    questions: (c) => [`${c} works in an area with security or compliance demands. How have you handled sensitive data or a regulatory requirement in a past project?`]
  },
  {
    key: 'data', label: 'Data & machine learning', re: /\b(data|analytics|machine learning|ml|ai|models?|pipelines?|warehouse)\b/i,
    questions: (c) => [`Data is central to ${c}. Describe a data or ML pipeline you owned: how you validated its output and what went wrong at least once.`]
  },
  {
    key: 'ownership', label: 'Ownership & speed', re: /\b(startup|early[- ]stage|fast[- ]paced|move fast|ship\w*|ownership|autonom\w*|small team|scrappy)\b/i,
    questions: (c) => [`${c} values ownership and speed. Tell me about something you owned end to end with little guidance, and a trade-off you made to ship on time.`]
  },
  {
    key: 'collab', label: 'Collaboration', re: /\b(collaborat\w*|cross[- ]functional|teamwork|remote|distributed team|mentor\w*|inclusive)\b/i,
    questions: (c) => [`Collaboration is part of how ${c} works. Describe a disagreement with a teammate or another team, and how you reached a decision.`]
  },
  {
    key: 'open', label: 'Open source & community', re: /\b(open[- ]source|community|developer experience|devrel|sdk|api platform)\b/i,
    questions: (c) => [`${c} has a developer or open-source angle. What have you contributed to, or what API or tool did you build for other developers?`]
  }
];

export function detectThemes(description) {
  const text = String(description || '');
  return THEMES.filter((t) => t.re.test(text)).map((t) => ({ key: t.key, label: t.label }));
}

/**
 * OFFLINE questions for a custom company. Built from keywords in the user's description and from
 * the user's real resume claims. Less specific than AI-written questions, and labelled as such.
 *
 * @returns {{questions:Array, themes:string[], notes:string[]}}
 */
export function buildOfflineCompanyQuestions({ name, description, role = '', claims = [] } = {}, max = 10) {
  const company = clean(name) || 'this company';
  const questions = [];
  const notes = [];

  questions.push({
    type: 'company',
    category: 'Motivation',
    basedOn: 'description',
    text: `You described ${company} as: "${snippet(description)}". Why does that appeal to you, and which part of your background fits it best?`
  });

  const themes = THEMES.filter((t) => t.re.test(String(description || '')));
  for (const t of themes) {
    for (const q of t.questions(company)) {
      questions.push({ type: 'company', category: t.label, basedOn: 'description', text: q });
    }
  }
  if (themes.length === 0) {
    notes.push('No specific themes (scale, reliability, security, customers, ...) were recognised in the description. Add more detail about what the company does and values to get more specific questions.');
  }

  if (role) {
    questions.push({
      type: 'company',
      category: 'Role',
      basedOn: 'role',
      text: `As a ${role} at ${company}, what would you want to accomplish in your first 90 days, based on what you know about the company?`
    });
  }

  const realClaims = (Array.isArray(claims) ? claims : []).map(clean).filter(Boolean).slice(0, 3);
  if (realClaims.length === 0) {
    notes.push('No resume claims are available, so no questions about your own experience were added. Upload a resume to include them.');
  }
  for (const claim of realClaims) {
    questions.push({
      type: 'claim',
      category: 'Resume',
      basedOn: 'resume',
      claim,
      text: `From your resume: "${claim}". How does that experience prepare you for ${company}, and what would you do differently there?`
    });
  }

  return { questions: questions.slice(0, max), themes: themes.map((t) => t.label), notes };
}

/**
 * Asks the server (Gemini) for questions written from the user's company description.
 * Resolves to { ok:true, source:'gemini', model, questions } or { ok:false, code, error, canUseOffline }.
 * It never substitutes offline questions on its own.
 */
export async function generateCompanyQuestions({ name, description, role = '', seniority = '', claims = [], count = 8, signal, fetchImpl } = {}) {
  const doFetch = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!doFetch) return { ok: false, code: 'NETWORK', error: 'This environment cannot reach the server.', canUseOffline: true };
  let response;
  try {
    response = await doFetch('/api/resume/company-questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyName: name, companyDescription: description, role, targetSeniority: seniority, claims, count }),
      signal
    });
  } catch (err) {
    if (err?.name === 'AbortError') return { ok: false, code: 'ABORTED', error: 'Cancelled.', canUseOffline: false };
    return { ok: false, code: 'NETWORK', error: 'The server could not be reached, so AI questions could not be generated. Start it with npm run server, then try again.', canUseOffline: true };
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
    canUseOffline: data?.code !== 'BAD_INPUT'
  };
}
