import { SkillExtractor } from './skillExtractor.js';

const skillExtractor = new SkillExtractor();

/**
 * Error with a stable code, so the route/UI can explain exactly what to do.
 */
export class JobParseError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'JobParseError';
    this.code = code;
  }
}

const MIN_JOB_TEXT_CHARS = 60;

/**
 * Parses pasted job-post text into structured fields.
 *
 * Only what is actually IN the pasted text is returned. A field that cannot be found is left
 * empty ('' / []) and listed in `missing`, so the UI can ask the user for it. Nothing is guessed
 * from a URL, nothing is added because of the job title, and no placeholder responsibilities are
 * written. (This app cannot open LinkedIn pages, so a link on its own is rejected.)
 */
export function parseLinkedInJob(rawText, sourceUrl = '') {
  const text = String(rawText || '').trim();
  const looksLikeOnlyAUrl = /^https?:\/\/\S+$/i.test(text) || (!text && Boolean(sourceUrl));
  if (looksLikeOnlyAUrl) {
    throw new JobParseError(
      'URL_ONLY',
      'A link on its own does not contain the job description, and this app cannot open LinkedIn pages. Open the posting, copy the job text, and paste that here.'
    );
  }
  if (text.length < MIN_JOB_TEXT_CHARS) {
    throw new JobParseError(
      'TOO_SHORT',
      `That is too short to be a job post (${text.length} characters). Paste the full text of the posting: title, company, requirements and responsibilities.`
    );
  }

  // Normalize weird Unicode bullets and non-standard spacing into clean standard dashes
  const sanitized = text
    .replace(/[\u2022\u2023\u25E6\u2043\u2219\u25AA\u25AB\u25BA\u2714\u2713\u25CB\u25CF\u25A0\u25A1]/g, '\n- ')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ');

  const cleanText = sanitized.trim();
  const lines = cleanText.split('\n').map((l) => l.trim()).filter(Boolean);

  let title = '';
  let company = '';
  let location = '';
  let experienceLevel = '';

  // Strip common LinkedIn/portal chrome that isn't part of the job post
  const skipPrefixes = [
    'about the job', 'show more', 'show less', 'apply', 'apply now', 'save',
    'report', 'report job', 'posted', 'posted 30+ days ago', 'easy apply',
    'job description', 'full job description', 'overview'
  ];
  const contentLines = lines.filter((l) => !skipPrefixes.includes(l.toLowerCase()));

  const atMatch = contentLines[0]?.match(/^(.+?)\s+(?:at|@)\s+(.+?)(?:\s*[-–|]|\s*$)/i);
  const hiringMatch = contentLines[0]?.match(/^(.+?)\s+(?:is hiring|hiring for)\s+(.+?)(?:\s*[-–|]|\s*$)/i);
  const labelled = (label) => cleanText.match(new RegExp(`^\\s*${label}\\s*[:\\-]\\s*(.+)$`, 'im'))?.[1]?.trim() || '';

  if (atMatch) {
    title = atMatch[1].trim();
    company = atMatch[2].trim();
  } else if (hiringMatch) {
    company = hiringMatch[1].trim();
    title = hiringMatch[2].trim();
  } else {
    // Explicit labels win; otherwise only a short first line is plausibly a title.
    title = labelled('(?:job\\s*title|title|role|position)');
    company = labelled('(?:company|employer|organi[sz]ation)');
    if (!title && contentLines[0] && contentLines[0].length < 80 && !contentLines[0].includes('http') && !/[.:]$/.test(contentLines[0])) {
      title = contentLines[0];
    }
  }

  const locMatch = cleanText.match(/\b(Location|Based in|Workplace):\s*([^\n\r]+)/i);
  if (locMatch) location = locMatch[2].trim();

  const expMatch = cleanText.match(/\b(\d+[+]?\s*(?:-\s*\d+)?\s*(?:years|yrs)\s+(?:of\s+)?experience)\b/i);
  if (expMatch) experienceLevel = expMatch[1];

  // Skills that are literally mentioned in the posting
  const requiredSkills = skillExtractor.detectSkills(cleanText);

  const responsibilities = [];
  for (const line of contentLines) {
    if (/^[•\-*]\s+/.test(line) || /^(Responsibilities|Requirements|What you'll do|Qualifications|You will|You'll):/i.test(line)) {
      const cleaned = line.replace(/^[•\-*]\s+/, '').trim();
      if (cleaned.length > 20 && cleaned.length < 250) responsibilities.push(cleaned);
    }
    if (responsibilities.length >= 6) break;
  }

  const missing = [];
  if (!title) missing.push('title');
  if (!company) missing.push('company');
  if (!requiredSkills.length) missing.push('skills');

  return {
    jobId: `li_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    title,
    company,
    location,
    experienceLevel,
    sourceUrl: sourceUrl || '',
    rawJobDescription: cleanText,
    requiredSkills,
    responsibilities,
    missing,
    parsedAt: new Date().toISOString()
  };
}
