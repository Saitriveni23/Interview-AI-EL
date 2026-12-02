/**
 * Seniority / experience handling shared by the uploader, job matching (CareerOps),
 * the JD importer, the skills view and the interview generator.
 *
 * The app has always offered five standard bands (see EXPERIENCE_LEVELS in
 * data/companyRolePresets.js). This module keeps those, and adds a CUSTOM level:
 * the user can type their own title ("Tech Lead", "Principal") and/or a number of years.
 * Everything downstream reads the same parsed shape, so a custom choice is applied
 * consistently instead of being silently replaced by "Mid-Level".
 *
 * Pure functions, no DOM/Node APIs — usable in the browser and on the server.
 *
 * Honest-data rule: if a string cannot be mapped to a band, `rank` is null and callers must
 * treat the seniority as "not specified" (and say so), never guess a band.
 */

/** Standard bands, lowest to highest. `value` must equal EXPERIENCE_LEVELS[].value (tested). */
export const LEVELS = [
  { rank: 0, key: 'entry', name: 'Entry-Level', value: 'Entry-Level (0-1 yrs)', minYears: 0, maxYears: 1, proficiency: 'Beginner' },
  { rank: 1, key: 'junior', name: 'Junior', value: 'Junior (1-3 yrs)', minYears: 1, maxYears: 3, proficiency: 'Intermediate' },
  { rank: 2, key: 'mid', name: 'Mid-Level', value: 'Mid-Level (3-5 yrs)', minYears: 3, maxYears: 5, proficiency: 'Intermediate+' },
  { rank: 3, key: 'senior', name: 'Senior', value: 'Senior (5-8 yrs)', minYears: 5, maxYears: 8, proficiency: 'Advanced' },
  { rank: 4, key: 'staff', name: 'Staff / Principal', value: 'Staff / Principal (8+ yrs)', minYears: 8, maxYears: null, proficiency: 'Expert' }
];

/** Sentinel used by <select> controls for "I'll type my own". */
export const CUSTOM_LEVEL_VALUE = '__custom__';

export function rankFromYears(years) {
  if (years === null || years === undefined || years === '') return null;
  const y = Number(years);
  if (!Number.isFinite(y) || y < 0) return null;
  if (y < 1) return 0;
  if (y < 3) return 1;
  if (y < 5) return 2;
  if (y < 8) return 3;
  return 4;
}

// Order matters: the first rule that matches wins ("Sr. Staff Engineer" -> staff).
const KEYWORD_RULES = [
  { rank: 4, re: /\b(staff|principal|distinguished|fellow|architect|director|head of|vp|vice president)\b/i },
  { rank: 3, re: /\b(senior|sr\.?|lead|manager)\b/i },
  { rank: 2, re: /\b(mid[\s-]?level|mid|intermediate|level\s*(ii|2)|sde\s*(ii|2))\b/i },
  { rank: 1, re: /\b(junior|jr\.?|associate|level\s*(i|1)|sde\s*(i|1))\b/i },
  { rank: 0, re: /\b(entry|intern(ship)?|graduate|fresher|trainee|new\s*grad|apprentice)\b/i }
];

export function rankFromKeywords(text) {
  const t = String(text || '');
  for (const rule of KEYWORD_RULES) {
    if (rule.re.test(t)) return rule.rank;
  }
  return null;
}

const YEARS_RANGE = /(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:-|–|—|to)\s*(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)/i;
const YEARS_PLUS = /(\d{1,2}(?:\.\d)?)\s*\+\s*(?:years?|yrs?)/i;
const YEARS_PLAIN = /(?:at least|minimum(?: of)?|min\.?|over|more than)?\s*(\d{1,2}(?:\.\d)?)\s*(?:years?|yrs?)\b/i;

/** First years-of-experience figure in a free-text string (lower bound of a range), or null. */
export function yearsFromText(text) {
  const t = String(text || '');
  const range = t.match(YEARS_RANGE);
  if (range) return Number(range[1]);
  const plus = t.match(YEARS_PLUS);
  if (plus) return Number(plus[1]);
  const plain = t.match(YEARS_PLAIN);
  if (plain) return Number(plain[1]);
  return null;
}

/**
 * Normalises whatever the UI holds into one shape.
 *
 * @param {string|{label?:string, years?:number|string}|null} input
 *   - one of the standard `value` strings
 *   - free text: "Tech Lead", "7 years", "Tech Lead (7 yrs)"
 *   - an object { label, years } from the custom form
 * @returns {null | {
 *   label: string,        // what to show the user
 *   value: string,        // what to send to the server / store (round-trips through this function)
 *   years: number|null,   // explicit years if known
 *   rank: number|null,    // 0-4 band, or null when it could not be mapped
 *   level: object|null,   // the LEVELS entry for rank
 *   custom: boolean,
 *   basis: 'standard'|'years'|'keyword'|'unrecognised',
 *   note: string          // plain-language explanation of the mapping
 * }}
 */
export function parseSeniority(input) {
  if (input === null || input === undefined) return null;

  let text = '';
  let years = null;
  if (typeof input === 'object') {
    text = String(input.label || '').trim();
    const y = Number(input.years);
    years = input.years !== '' && input.years !== null && input.years !== undefined && Number.isFinite(y) && y >= 0 ? y : null;
  } else {
    text = String(input).trim();
  }
  if (!text && years === null) return null;

  const standard = LEVELS.find((l) => l.value === text);
  if (standard) {
    return {
      label: standard.value,
      value: standard.value,
      years: standard.minYears,
      rank: standard.rank,
      level: standard,
      custom: false,
      basis: 'standard',
      note: `${standard.name} band (${standard.minYears}${standard.maxYears === null ? '+' : `-${standard.maxYears}`} years).`
    };
  }

  const textYears = years === null ? yearsFromText(text) : years;
  const yearRank = rankFromYears(textYears);
  const keywordRank = rankFromKeywords(text);

  // Explicit years beat a title, because "Senior" means different things at different companies.
  let rank = null;
  let basis = 'unrecognised';
  if (yearRank !== null) { rank = yearRank; basis = 'years'; }
  else if (keywordRank !== null) { rank = keywordRank; basis = 'keyword'; }

  const level = rank === null ? null : LEVELS[rank];
  const titleOnly = text
    .replace(/\(?\s*\d{1,2}(?:\.\d)?\s*\+?\s*(?:(?:-|–|—|to)\s*\d{1,2}(?:\.\d)?\s*\+?\s*)?(?:years?|yrs?)\s*\)?/gi, '')
    .replace(/[·,;:\s-]+$/, '')
    .trim();
  const displayLabel = titleOnly && textYears !== null
    ? `${titleOnly} (${textYears} yrs)`
    : titleOnly || (textYears !== null ? `${textYears} yrs` : text);

  let note;
  if (rank === null) {
    note = `"${text}" could not be mapped to a seniority band. Add your years of experience (for example "7 years") so it can be used for matching.`;
  } else if (basis === 'years') {
    note = `${textYears} years of experience falls in the ${level.name} band (${level.minYears}${level.maxYears === null ? '+' : `-${level.maxYears}`} years).`;
  } else {
    note = `"${titleOnly}" is treated as the ${level.name} band. Add years of experience to override this.`;
  }

  return {
    label: displayLabel,
    value: displayLabel,
    years: textYears,
    rank,
    level,
    custom: true,
    basis,
    note
  };
}

/** Proficiency label ("Advanced"...) that the skills view expects the candidate to show. */
export function requiredProficiency(parsedOrString) {
  const parsed = typeof parsedOrString === 'object' && parsedOrString !== null && 'rank' in parsedOrString
    ? parsedOrString
    : parseSeniority(parsedOrString);
  if (!parsed || parsed.rank === null) return null;
  return parsed.level.proficiency;
}

/**
 * What seniority does a job description ask for? Looks at stated years of experience first
 * (the most explicit signal), then at the title words.
 *
 * @returns {null | {years:number|null, rank:number, basis:'years'|'title', evidence:string, level:object}}
 */
export function extractRequiredLevel(jdText, title = '') {
  const text = String(jdText || '');
  if (!text.trim() && !title) return null;

  // Sentence-ish chunks so we can prefer "N years of experience" statements.
  const chunks = text.split(/(?<=[.!?\n])\s+|\n+|[•·●▪-]\s+/).map((c) => c.trim()).filter(Boolean);
  let best = null;
  for (const chunk of chunks) {
    const hasExperience = /experience|exp\b|background|expertise/i.test(chunk);
    const y = yearsFromText(chunk);
    if (y === null || y > 40) continue;
    if (hasExperience) { best = { years: y, evidence: chunk.slice(0, 160) }; break; }
    if (!best) best = { years: y, evidence: chunk.slice(0, 160), weak: true };
  }
  if (best) {
    const rank = rankFromYears(best.years);
    return { years: best.years, rank, basis: 'years', evidence: best.evidence, level: LEVELS[rank] };
  }

  // Title words only: the first line of the text is used when no title was found. Body sentences
  // ("you will lead a team") are not a seniority signal.
  const firstLine = text.split(/\r?\n/).map((l) => l.trim()).find(Boolean) || '';
  const head = String(title || '').trim() || (firstLine.length <= 120 ? firstLine : '');
  const titleRank = head ? rankFromKeywords(head) : null;
  if (titleRank !== null) {
    const m = head.match(KEYWORD_RULES.find((r) => r.rank === titleRank).re);
    return { years: null, rank: titleRank, basis: 'title', evidence: m ? `Title mentions "${m[0].trim()}"` : 'Title keyword', level: LEVELS[titleRank] };
  }
  return null;
}

/**
 * Compare the level the user is targeting with the level the JD asks for.
 * `relation` is 'aligned' | 'stretch' (JD wants more) | 'above' (JD is below the user's target) | 'unknown'.
 * `score` is 0-100 for use in transparent scoring (null when unknown).
 */
export function compareLevels(target, required) {
  const t = target && typeof target === 'object' && 'rank' in target ? target : parseSeniority(target);
  if (!t || t.rank === null) {
    return { relation: 'unknown', delta: null, score: null, message: 'No target seniority selected, so seniority was not part of this score.' };
  }
  if (!required || required.rank === null || required.rank === undefined) {
    return { relation: 'unknown', delta: null, score: null, message: 'The job description does not state a seniority or years of experience, so seniority was not part of this score.' };
  }
  const delta = t.rank - required.rank;
  const reqName = required.level.name;
  const tName = t.level.name;
  if (delta === 0) {
    return { relation: 'aligned', delta, score: 100, message: `Your target level (${tName}) matches what the job asks for (${reqName}).` };
  }
  const score = Math.max(0, 100 - Math.abs(delta) * 35); // 1 band apart = 65, 2 = 30, 3+ = 0
  if (delta < 0) {
    return { relation: 'stretch', delta, score, message: `The job asks for ${reqName}-level experience (${required.evidence}); your target level is ${tName}. This is a stretch role.` };
  }
  return { relation: 'above', delta, score, message: `The job reads as ${reqName}-level; your target level is ${tName}, so the role may sit below what you are aiming for.` };
}

/** Convenience for forms: the select options, ending with the custom option. */
export function levelSelectOptions(experienceLevels = []) {
  return [...experienceLevels.map((l) => ({ value: l.value, label: l.label })), { value: CUSTOM_LEVEL_VALUE, label: 'Custom (enter my own)…' }];
}
