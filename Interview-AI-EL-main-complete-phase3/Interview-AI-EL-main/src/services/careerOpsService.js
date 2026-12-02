/**
 * CareerOps Pipeline & Job Intelligence Service
 *
 * Everything here is computed from what the user supplies — the job posting text, their own
 * resume text and (optionally) the seniority they are targeting — and nothing else:
 *
 *  - Requirements are read out of THE POSTING (not a fixed list), weighted by where they appear
 *    (required section = high, preferred = low, otherwise medium).
 *  - The fit score is 1 + 4 × fit, where fit = 80% skills match (weighted share of the posting's
 *    requirements that appear on the resume) + 20% seniority alignment (target level vs the level
 *    the posting asks for). If either seniority is unknown, fit is the skills match alone and the
 *    result says so. Different postings therefore give different scores, and every part of the
 *    number is returned in `scoreBreakdown` so the screen can show it.
 *  - Contacts are only names/emails/profile links that are literally written in the posting (or
 *    that the user adds). Nobody is looked up, guessed or invented.
 *  - The tailored CV only re-orders and re-uses lines that already exist in the resume.
 *  - The cover letter and outreach notes only mention skills found on the resume and never
 *    state numbers, employers or achievements that the resume does not contain. Anything the
 *    tool cannot know is left as a [placeholder] for the person to fill in.
 *  - Nothing is sent anywhere; these are drafts for the user to review.
 *
 * Pure functions (no DOM / network), shared with the unit tests.
 */

import { SkillExtractor } from './skillExtractor.js';
import { extractRequiredLevel, compareLevels, parseSeniority } from './seniority.js';

const extractor = new SkillExtractor();

const WEIGHT_POINTS = { High: 3, Medium: 2, Low: 1 };
const PREFERRED_HEADING = /\b(preferred|nice[\s-]to[\s-]have|bonus|a plus|desirable|good to have)\b/i;
const REQUIRED_HEADING = /\b(requirements?|qualifications?|must[\s-]have|required|what you(?:'|’)?ll need|what we(?:'|’)?re looking for|you have|you bring|minimum)\b/i;
const RESPONSIBILITY_HEADING = /\b(responsibilit(?:y|ies)|what you(?:'|’)?ll do|the role|about the role|day[\s-]to[\s-]day|you will)\b/i;

const isHeading = (line) => {
  const t = line.trim();
  return t.length > 0 && t.length <= 70 && (/:\s*$/.test(t) || /^[A-Z][A-Za-z '’&/-]+$/.test(t)) && !/^[-•*]/.test(t);
};

/** Removes list markers so a CV line can be shown or reused as a plain sentence. */
const stripBullet = (line) => line.replace(/^\s*(?:[-•*▪●◦]|\d+[.)])\s*/, '').trim();

function field(text, labels) {
  const re = new RegExp(`^\\s*(?:${labels})\\s*[:\\-–]\\s*(.+)$`, 'im');
  const m = text.match(re);
  return m ? m[1].trim().replace(/\s{2,}/g, ' ').slice(0, 120) : '';
}

/**
 * Reads the posting: company, role, requirements (with weight and where they were found),
 * level, compensation and liveness/work-authorisation cues.
 */
export function parseJobPosting(jobText = '') {
  const text = String(jobText || '');
  const lines = text.split(/\r?\n/);

  let company = field(text, 'Company|Employer|Organization|Organisation');
  let role = field(text, 'Role|Job Title|Title|Position');
  if (!role) {
    const first = lines.map((l) => l.trim()).find(Boolean) || '';
    if (first && first.length <= 90 && !/[.!?]$/.test(first)) role = first;
  }
  if (!company) {
    const at = role.match(/\bat\s+([A-Z][\w&.\- ]{1,40})$/);
    if (at) {
      company = at[1].trim();
      role = role.replace(/\s+at\s+[A-Z][\w&.\- ]{1,40}$/, '').trim();
    }
  }

  // Which section is each line in?
  let section = 'other';
  const mentions = new Map(); // skill -> { required, preferred, other, count }
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (isHeading(line)) {
      if (PREFERRED_HEADING.test(line)) section = 'preferred';
      else if (REQUIRED_HEADING.test(line)) section = 'required';
      else if (RESPONSIBILITY_HEADING.test(line)) section = 'responsibilities';
      else section = 'other';
      continue;
    }
    // Inline cue overrides the section: "Nice to have: Kafka"
    const lineSection = PREFERRED_HEADING.test(line) && line.length < 160 ? 'preferred' : section;
    for (const skill of extractor.detectSkills(line)) {
      const entry = mentions.get(skill) || { required: 0, preferred: 0, other: 0, count: 0 };
      if (lineSection === 'required') entry.required += 1;
      else if (lineSection === 'preferred') entry.preferred += 1;
      else entry.other += 1;
      entry.count += 1;
      mentions.set(skill, entry);
    }
  }

  // The extractor also guesses phrases after "experience with …"; drop fragments such as "Kubernetes And".
  const isFragment = (name) => /\s(?:and|or|with|of|the|in|for|to|a|an)$/i.test(name) || /^(?:and|or|with|of|the)\s/i.test(name);

  const skills = [...mentions.entries()].filter(([name]) => !isFragment(name)).map(([name, m]) => {
    let weight = 'Medium';
    let source = 'Mentioned in the posting';
    if (m.required > 0) { weight = 'High'; source = 'Required / qualifications section'; }
    else if (m.preferred > 0 && m.other === 0) { weight = 'Low'; source = 'Preferred / nice-to-have section'; }
    else if (m.count >= 3) { weight = 'High'; source = `Mentioned ${m.count} times`; }
    return { name, weight, source, count: m.count };
  }).sort((a, b) => WEIGHT_POINTS[b.weight] - WEIGHT_POINTS[a.weight] || b.count - a.count || a.name.localeCompare(b.name));

  // Seniority the posting asks for: stated years first, then title words (shared with the rest of the app).
  const requiredLevel = extractRequiredLevel(text, role);
  const level = requiredLevel
    ? requiredLevel.basis === 'years'
      ? `${requiredLevel.level.name} level — asks for ${requiredLevel.years}${/\+/.test(requiredLevel.evidence) ? '+' : ''} years`
      : `${requiredLevel.level.name} level (from the job title)`
    : 'Not stated in the posting';

  // Compensation: only what the posting itself says.
  const salary = text.match(/(?:[$€£₹]|USD|EUR|GBP|INR)\s?(\d{2,3}(?:[,.]\d{3})*|\d{2,3}\s?[kK])\s*(?:-|–|to)\s*(?:[$€£₹]|USD|EUR|GBP|INR)?\s?(\d{2,3}(?:[,.]\d{3})*|\d{2,3}\s?[kK])/);
  const compensation = salary ? salary[0].trim() : '';

  // Liveness & work authorisation: wording cues only.
  const closed = /(job is closed|no longer accepting applications|position (?:has been )?filled|applications? (?:are )?closed)/i.test(text);
  const repost = /(reposted|30\+ days ago|\d+\s+(?:months?|weeks?) ago)/i.test(text);
  const blocked = /(no\s+(?:visa\s+)?sponsorship|unable to sponsor|will not sponsor|must be a us citizen|us citizens? (?:or|and) (?:green card|permanent resident)|security clearance (?:is )?required|active (?:secret|top secret) clearance)/i.test(text);

  return { company, role, skills, level, requiredLevel, compensation, closed, repost, blocked, contacts: extractContacts(text) };
}

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const LINKEDIN_RE = /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[A-Za-z0-9_%-]+\/?/gi;
const CONTACT_LABEL = /^\s*(?:[-•*]\s*)?(recruiter|recruiting contact|hiring manager|talent acquisition(?: partner| contact)?|point of contact|contact(?: person)?|posted by|reach out to|questions\?? (?:contact|email)|send (?:your )?(?:resume|cv|application)s? to)\s*[:\-–]\s*(.+)$/i;
const NOT_A_NAME = /^(?:us|the team|our team|team|hr|human resources|careers?|jobs?|recruiting|talent|apply|this email|email|n\/a|none)$/i;

/**
 * People/addresses that the posting itself names. Returns [] when it names nobody — the caller
 * must then say that no contact is available rather than suggest one.
 *
 * @returns {{name:string, label:string, email:string, linkedin:string, evidence:string}[]}
 */
export function extractContacts(jobText = '') {
  const lines = String(jobText || '').split(/\r?\n/);
  const found = [];
  const seen = new Set();
  const push = (entry) => {
    const key = (entry.email || entry.linkedin || entry.name).toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    found.push(entry);
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const labelled = line.match(CONTACT_LABEL);
    const emails = line.match(EMAIL_RE) || [];
    const profiles = line.match(LINKEDIN_RE) || [];

    if (labelled) {
      const label = labelled[1].replace(/\s+/g, ' ').trim();
      const rest = labelled[2];
      const email = (rest.match(EMAIL_RE) || [])[0] || '';
      const linkedin = (rest.match(LINKEDIN_RE) || [])[0] || '';
      const name = rest
        .replace(EMAIL_RE, '')
        .replace(LINKEDIN_RE, '')
        .replace(/[<>()|,;]+/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim()
        .replace(/[.:-]+$/, '')
        .trim();
      const looksLikeName = name && name.length <= 60 && !NOT_A_NAME.test(name) && /^[\p{L}][\p{L}'’. -]+$/u.test(name);
      if (looksLikeName || email || linkedin) {
        push({
          name: looksLikeName ? name : '',
          label: label.charAt(0).toUpperCase() + label.slice(1),
          email,
          linkedin,
          evidence: line.slice(0, 200)
        });
      }
      continue;
    }
    // An address or profile written elsewhere in the text, with no label.
    for (const email of emails) push({ name: '', label: 'Email address in the posting', email, linkedin: '', evidence: line.slice(0, 200) });
    for (const linkedin of profiles) push({ name: '', label: 'LinkedIn profile in the posting', email: '', linkedin, evidence: line.slice(0, 200) });
  }
  return found;
}

/**
 * Evaluates a posting against the user's resume.
 * @returns {null|object} null when there is no posting text.
 */
export function evaluateJobOffer({ jobText = '', jobUrl = '', candidateCV = '', targetSeniority = null } = {}) {
  if (!String(jobText).trim() && !String(jobUrl).trim()) return null;

  const posting = parseJobPosting(jobText);
  const hasCV = String(candidateCV || '').trim().length > 0;
  const cvSkills = new Set(extractor.detectSkills(candidateCV || '').map((s) => s.toLowerCase()));

  const requirementsAnalysis = posting.skills.map((s) => ({
    name: s.name,
    weight: s.weight,
    provenanceLabel: s.source,
    matched: hasCV && cvSkills.has(s.name.toLowerCase())
  }));

  const matchedSkills = requirementsAnalysis.filter((r) => r.matched).map((r) => r.name);
  const missingSkills = requirementsAnalysis.filter((r) => !r.matched).map((r) => r.name);

  const totalPoints = requirementsAnalysis.reduce((n, r) => n + WEIGHT_POINTS[r.weight], 0);
  const matchedPoints = requirementsAnalysis.filter((r) => r.matched).reduce((n, r) => n + WEIGHT_POINTS[r.weight], 0);

  let status = 'ok';
  if (!jobText.trim()) status = 'no-posting-text';
  else if (requirementsAnalysis.length === 0) status = 'no-skills';
  else if (!hasCV) status = 'no-cv';

  // Seniority: the level the user is targeting vs the level the posting asks for.
  const target = targetSeniority ? (typeof targetSeniority === 'object' ? targetSeniority : parseSeniority(targetSeniority)) : null;
  const seniorityComparison = compareLevels(target, posting.requiredLevel);
  const useSeniority = seniorityComparison.score !== null;

  const skillsShare = totalPoints > 0 ? matchedPoints / totalPoints : 0;
  const SKILLS_WEIGHT = useSeniority ? 0.8 : 1;
  const SENIORITY_WEIGHT = useSeniority ? 0.2 : 0;
  const fit = status === 'ok'
    ? SKILLS_WEIGHT * skillsShare + SENIORITY_WEIGHT * ((seniorityComparison.score ?? 0) / 100)
    : null;

  const score = fit === null ? null : Math.round((1 + 4 * fit) * 10) / 10;
  const isWorthIt = score === null ? null : score >= 4.0 && !posting.closed;

  const scoreBreakdown = status === 'ok' ? [
    {
      key: 'skills',
      label: 'Skills match',
      weightPct: Math.round(SKILLS_WEIGHT * 100),
      sharePct: Math.round(skillsShare * 100),
      detail: `${matchedSkills.length} of ${requirementsAnalysis.length} requirements are on your resume (${matchedPoints} of ${totalPoints} weighted points; High ×3, Medium ×2, Low ×1).`
    },
    {
      key: 'seniority',
      label: 'Seniority alignment',
      weightPct: Math.round(SENIORITY_WEIGHT * 100),
      sharePct: useSeniority ? seniorityComparison.score : null,
      detail: useSeniority ? seniorityComparison.message : `Not used: ${seniorityComparison.message}`
    }
  ] : [];

  const scoreExplanation = status === 'ok'
    ? `Score = 1 + 4 × fit, where fit = ${useSeniority ? '80% skills match + 20% seniority alignment' : 'the skills match (seniority was not used)'} = ${Math.round(fit * 100)}%.`
    : '';

  // What this evaluation was based on, so the screen can state it.
  const wordsOf = (t) => (String(t || '').match(/\S+/g) || []).length;
  const basis = {
    postingWords: wordsOf(jobText),
    resumeWords: wordsOf(candidateCV),
    requirementsFound: requirementsAnalysis.length,
    targetSeniority: target && target.rank !== null ? target.label : null,
    postingSeniority: posting.requiredLevel ? posting.requiredLevel.evidence : null
  };

  let verdict;
  let verdictReason;
  if (status === 'no-cv') {
    verdict = 'UPLOAD YOUR RESUME TO GET A SCORE';
    verdictReason = 'The requirements below were read from the posting, but there is no resume to compare them with yet, so no fit score is given.';
  } else if (status === 'no-skills') {
    verdict = 'NO REQUIREMENTS RECOGNISED';
    verdictReason = 'No recognisable skills were found in this text. Paste the full description including the requirements section; a score is not guessed.';
  } else if (status === 'no-posting-text') {
    verdict = 'PASTE THE JOB DESCRIPTION';
    verdictReason = 'A link alone cannot be read from here. Paste the posting text to evaluate it.';
  } else if (posting.closed) {
    verdict = 'SKIP (Posting Closed)';
    verdictReason = 'The text says the position is closed or filled.';
  } else if (isWorthIt) {
    verdict = 'APPLY (Worth Your Time)';
    verdictReason = `${matchedSkills.length} of ${requirementsAnalysis.length} requirements are on your resume (${Number(score).toFixed(1)}/5.0).`;
  } else {
    verdict = 'SKIP (Weak Fit)';
    verdictReason = `Only ${matchedSkills.length} of ${requirementsAnalysis.length} requirements are on your resume (${Number(score).toFixed(1)}/5.0, below the 4.0 threshold). Missing: ${missingSkills.slice(0, 5).join(', ') || 'n/a'}.`;
  }
  if (status === 'ok' && posting.blocked) verdictReason += ' The posting also contains a sponsorship / citizenship / clearance restriction.';

  const personalizationAngle = {
    companyFocus: posting.skills.length
      ? `The posting leans on: ${posting.skills.slice(0, 4).map((s) => s.name).join(', ')}.`
      : 'Not enough text to tell.',
    engineeringCulture: 'Read the company’s engineering blog and the rest of the posting for culture signals; none are guessed here.',
    suggestedHook: matchedSkills.length
      ? `Lead with the experience you can show for ${matchedSkills.slice(0, 3).join(', ')} and back it with a real result from your resume.`
      : 'Pick the requirement you are closest to and describe the nearest real experience you have.'
  };

  // Story prompts: STAR+R scaffolds tied to matched requirements. The user supplies the facts.
  const cvLines = cvLinesOf(candidateCV);
  const storyPrompts = requirementsAnalysis
    .filter((r) => r.matched)
    .slice(0, 3)
    .map((r) => {
      const evidence = bestLineFor(cvLines, [r.name]);
      return {
        requirement: r.name,
        evidence: evidence || '',
        prompts: {
          situation: `Where and when did you use ${r.name}? Describe the context in one or two sentences.`,
          action: `What exactly did you do with ${r.name}? Name the decisions you made yourself.`,
          result: 'What changed because of it? Use a real number only if you can defend it.',
          reflection: 'What would you do differently now?'
        }
      };
    });

  return {
    status,
    score,
    isWorthIt,
    verdict,
    verdictReason,
    scoreExplanation,
    scoreBreakdown,
    basis,
    seniorityComparison,
    requiredLevel: posting.requiredLevel ? { name: posting.requiredLevel.level.name, years: posting.requiredLevel.years, evidence: posting.requiredLevel.evidence, basis: posting.requiredLevel.basis } : null,
    contacts: posting.contacts,
    company: posting.company,
    role: posting.role,
    livenessStatus: posting.closed ? 'Closed' : posting.repost ? 'Possible repost' : 'No closing wording found',
    livenessNotes: posting.closed
      ? 'The text says the position is closed or filled.'
      : posting.repost
        ? 'The text has repost / age wording, which can mean a stale posting.'
        : 'Only the pasted text was checked. Confirm on the company site that the role is still open.',
    workAuthSignal: posting.blocked
      ? { blocked: true, message: 'The posting mentions a sponsorship, citizenship or clearance restriction. Check it against your own work authorisation.' }
      : { blocked: false, message: 'No sponsorship / citizenship / clearance restriction wording found in the text.' },
    level: posting.level,
    compBenchmark: posting.compensation || 'Not stated in the posting',
    personalizationAngle,
    requirementsAnalysis,
    matchedSkills,
    missingSkills,
    storyPrompts,
    evaluatedAt: new Date().toISOString()
  };
}

// ---------------------------------------------------------------------------
// Resume-grounded drafts
// ---------------------------------------------------------------------------

function cvLinesOf(candidateCV) {
  return String(candidateCV || '')
    .split(/\r?\n/)
    .map(stripBullet)
    .filter((l) => l.length >= 25 && l.length <= 400 && /[a-z]/i.test(l));
}

function bestLineFor(lines, skillNames) {
  let best = '';
  let bestScore = 0;
  for (const line of lines) {
    const found = new Set(extractor.detectSkills(line).map((s) => s.toLowerCase()));
    const score = skillNames.filter((n) => found.has(n.toLowerCase())).length + (/\d/.test(line) ? 0.25 : 0);
    if (score > bestScore) { best = line; bestScore = score; }
  }
  return bestScore >= 1 ? best : '';
}

/**
 * A job-focused version of the resume that only re-orders and re-uses the resume's own lines.
 * Returns null when there is no resume or no evaluation.
 */
export function generateTailoredCV(candidateCV = '', evaluation = null) {
  if (!String(candidateCV).trim() || !evaluation || !evaluation.requirementsAnalysis) return null;
  const lines = cvLinesOf(candidateCV);
  const wanted = new Map(evaluation.requirementsAnalysis.map((r) => [r.name.toLowerCase(), WEIGHT_POINTS[r.weight]]));

  const scored = lines.map((line, index) => {
    const found = extractor.detectSkills(line);
    const points = found.reduce((n, s) => n + (wanted.get(s.toLowerCase()) || 0), 0);
    return { line, index, points, found };
  });

  const tailoredBullets = scored
    .filter((l) => l.points > 0)
    .sort((a, b) => b.points - a.points || a.index - b.index)
    .slice(0, 8)
    .map((l) => l.line);

  const topSkills = evaluation.matchedSkills.slice(0, 4);
  const role = evaluation.role || 'Candidate';
  return {
    headline: topSkills.length ? `${role} | ${topSkills.join(', ')}` : role,
    summary: topSkills.length
      ? `Applying for ${role}${evaluation.company ? ` at ${evaluation.company}` : ''}. Relevant experience from my resume: ${evaluation.matchedSkills.slice(0, 8).join(', ')}.`
      : `Applying for ${role}${evaluation.company ? ` at ${evaluation.company}` : ''}. None of the posting's recognised requirements appear on my resume yet.`,
    tailoredBullets,
    keywordsToMirror: evaluation.matchedSkills,
    gapsNotToClaim: evaluation.missingSkills,
    verifiedFacts: {
      totalOriginalFacts: lines.length,
      factsUtilized: tailoredBullets.length,
      provenanceStatus: 'Every bullet is copied unchanged from your resume. Nothing was added or invented.'
    }
  };
}

const PLACEHOLDER_NAME = '[Your name]';

const clip300 = (s) => (s.length <= 300 ? s : `${s.slice(0, 297).trimEnd()}…`);

const listSkills = (skills, max = 3) => {
  const s = skills.slice(0, max);
  if (s.length === 0) return '';
  if (s.length === 1) return s[0];
  return `${s.slice(0, -1).join(', ')} and ${s[s.length - 1]}`;
};

/**
 * Cover-letter draft built only from the posting and the resume. The achievement line is a
 * verbatim line from the resume, or a placeholder when none matches.
 */
export function generateCoverLetter({
  candidateName = '',
  company = '',
  role = '',
  angle = 'impact',
  matchedSkills = [],
  evidenceLine = ''
} = {}) {
  const name = String(candidateName).trim() || PLACEHOLDER_NAME;
  const co = String(company).trim() || '[Company]';
  const job = String(role).trim() || '[Role]';
  const skills = listSkills(matchedSkills, 3);
  const skillClause = skills ? `, including ${skills}` : '';
  const evidence = evidenceLine
    ? `One example from my background: ${evidenceLine.replace(/[.\s]+$/, '')}.`
    : '[Add one specific achievement from your own experience here.]';

  const angles = {
    impact: {
      tone: 'Outcome-driven',
      hook: `I am writing to apply for the ${job} position at ${co}. The role matches work I have done${skillClause}.`,
      body: `${evidence} I focus on work that makes a measurable difference and I would like to bring that approach to ${co}.`,
      closer: `I would welcome the chance to discuss how my experience fits what ${co} needs for this role.`
    },
    technical: {
      tone: 'Technical depth',
      hook: `I am applying for the ${job} role at ${co}. My technical background${skills ? ` in ${skills}` : ''} lines up with the requirements in the posting.`,
      body: `${evidence} [Add one sentence on a technical decision you made and why.]`,
      closer: 'I would be glad to go into the technical details in an interview.'
    },
    culture: {
      tone: 'Mission & team fit',
      hook: `I am excited to apply for the ${job} opening at ${co}. [Add one sentence on why this company or team in particular.]`,
      body: `${evidence} I do my best work with people who share context openly and I would like to contribute to that at ${co}.`,
      closer: 'Thank you for your time and consideration.'
    }
  };
  const selected = angles[angle] || angles.impact;
  return {
    angle: selected.tone,
    subject: `Application: ${job} — ${name}`,
    content: `${selected.hook}\n\n${selected.body}\n\n${selected.closer}\n\nSincerely,\n${name}`,
    hasPlaceholders: /\[[^\]]+\]/.test(`${selected.hook}${selected.body}${name}${co}${job}`)
  };
}

/** Short LinkedIn-style notes and a cold email, grounded in the resume. Nothing is sent. */
export function generateOutreachNotes({
  candidateName = '',
  role = '',
  company = '',
  matchedSkills = []
} = {}) {
  const name = String(candidateName).trim() || PLACEHOLDER_NAME;
  const co = String(company).trim() || '[Company]';
  const job = String(role).trim() || '[Role]';
  const skills = listSkills(matchedSkills, 3);
  const background = skills ? `My background includes ${skills}.` : '[One line about your background.]';
  return {
    hiringManagerNote: clip300(`Hi! I'm interested in the ${job} role at ${co}. ${background} Would love to connect and hear what the team is working on. — ${name}`),
    recruiterNote: clip300(`Hi! I saw the ${job} opening at ${co} and I'd like to be considered. ${background} Happy to share my resume. — ${name}`),
    peerEngineerNote: clip300(`Hi! I'm looking at the ${job} role at ${co} and would love to hear what working on the team is like. ${background} — ${name}`),
    coldEmailDraft: {
      subject: `Application: ${job} — ${name}`,
      body: `Hi,\n\nI am applying for the ${job} role at ${co}. ${background}\n\nMy resume is attached for your review. Thank you for your time.\n\nBest regards,\n${name}`,
      attachmentChecklist: ['Resume (PDF)', 'Portfolio or GitHub link, if relevant']
    }
  };
}

/**
 * A message addressed to ONE real contact (named in the posting or added by the user).
 * Greeting uses the contact's first name only when a name exists. Nothing is sent.
 */
export function draftNoteForContact({ contact = {}, candidateName = '', role = '', company = '', matchedSkills = [] } = {}) {
  const name = String(candidateName).trim() || PLACEHOLDER_NAME;
  const co = String(company).trim() || '[Company]';
  const job = String(role).trim() || '[Role]';
  const skills = listSkills(matchedSkills, 3);
  const background = skills ? `My background includes ${skills}.` : '[One line about your background.]';
  const first = String(contact.name || '').trim().split(/\s+/)[0];
  const greeting = first ? `Hi ${first},` : 'Hello,';
  const kind = /recruit|talent/i.test(contact.label || contact.role || '') ? 'recruiting' : /hiring/i.test(contact.label || contact.role || '') ? 'hiring' : '';
  const intro = kind === 'recruiting'
    ? `I saw the ${job} opening at ${co} and I would like to be considered.`
    : `I am interested in the ${job} role at ${co}.`;
  const note = clip300(`${greeting} ${intro} ${background} — ${name}`);
  const email = {
    subject: `Application: ${job} — ${name}`,
    body: `${greeting}\n\n${intro} ${background}\n\nMy resume is attached for your review. Thank you for your time.\n\nBest regards,\n${name}`
  };
  return { note, email };
}

/**
 * Looks across the roles the user evaluated and names the skills that keep being missing.
 * @param {{status?:string, isWorthIt?:boolean|null, missing?:string[]}[]} applications
 */
export function diagnoseFunnelGaps(applications = []) {
  const list = Array.isArray(applications) ? applications : [];
  if (list.length === 0) {
    return { totalEvaluated: 0, skipRate: null, topGaps: [], recommendation: 'Add evaluated roles to the tracker to see which skills keep holding you back.' };
  }
  const skipped = list.filter((a) => a.status === 'Skipped' || a.isWorthIt === false).length;
  const counts = new Map();
  for (const app of list) {
    for (const skill of new Set(app.missing || [])) counts.set(skill, (counts.get(skill) || 0) + 1);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const recurring = ranked.filter(([, n]) => n >= 2).slice(0, 5);
  return {
    totalEvaluated: list.length,
    skipRate: Math.round((skipped / list.length) * 100),
    topGaps: recurring.map(([skill, n]) => ({ skill, roles: n })),
    recommendation: list.length < 3
      ? 'Track at least three roles before looking for patterns.'
      : recurring.length
        ? `${recurring[0][0]} is missing from your resume in ${recurring[0][1]} of the ${list.length} roles you tracked — it is the most useful gap to close.`
        : 'No skill is missing repeatedly across the roles you tracked.'
  };
}
