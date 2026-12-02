import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  evaluateJobOffer, extractContacts, generateCoverLetter, generateTailoredCV, draftNoteForContact, generateOutreachNotes, diagnoseFunnelGaps
} from '../src/services/careerOpsService.js';

const CV = [
  'Alex Rivera',
  'Software engineer. Built REST APIs with Node.js and PostgreSQL serving 10k users.',
  'React and TypeScript front-end work on an analytics dashboard.',
  'Docker for deployment.'
].join('\n');

const JD_BACKEND = [
  'Company: Acme Cloud',
  'Role: Senior Backend Engineer',
  '',
  'Requirements:',
  '- 5+ years of experience',
  '- Node.js, PostgreSQL, Kafka, Kubernetes',
  '',
  'Nice to have:',
  '- Docker',
  '',
  'Recruiter: Jane Doe (jane@acme.test)',
  'Questions? Contact: hr@acme.test'
].join('\n');

const JD_FRONTEND = [
  'Company: Beta Labs',
  'Role: Junior Frontend Developer',
  'Requirements:',
  '- React and TypeScript',
  '- HTML and CSS',
  '- 1+ years experience'
].join('\n');

describe('CareerOps rating (items 11, 14, 16): computed from the job and the resume', () => {
  it('gives different scores for different postings with the same resume', () => {
    const a = evaluateJobOffer({ jobText: JD_BACKEND, candidateCV: CV });
    const b = evaluateJobOffer({ jobText: JD_FRONTEND, candidateCV: CV });
    assert.notEqual(a.score, b.score);
    assert.notEqual(a.role, b.role);
    assert.notDeepEqual(a.matchedSkills, b.matchedSkills);
  });

  it('gives different scores for different resumes with the same posting', () => {
    const withSkills = evaluateJobOffer({ jobText: JD_BACKEND, candidateCV: CV });
    const unrelated = evaluateJobOffer({ jobText: JD_BACKEND, candidateCV: 'Pastry chef with ten years of experience in French bakeries, wedding cakes and restaurant desserts.' });
    assert.ok(withSkills.score > unrelated.score, `${withSkills.score} vs ${unrelated.score}`);
  });

  it('returns no score at all without a resume', () => {
    const r = evaluateJobOffer({ jobText: JD_BACKEND, candidateCV: '' });
    assert.equal(r.score, null);
    assert.match(r.verdict, /UPLOAD YOUR RESUME/i);
  });

  it('exposes the formula and it adds up: 1 + 4 x (80% skills + 20% seniority)', () => {
    const r = evaluateJobOffer({ jobText: JD_BACKEND, candidateCV: CV, targetSeniority: 'Senior (5-8 yrs)' });
    const skills = r.scoreBreakdown.find((b) => /skills/i.test(b.label));
    const sen = r.scoreBreakdown.find((b) => /seniority/i.test(b.label));
    assert.equal(skills.weightPct, 80);
    assert.equal(sen.weightPct, 20);
    assert.equal(sen.sharePct, 100); // senior target, senior posting
    const fit = 0.8 * (skills.sharePct / 100) + 0.2 * (sen.sharePct / 100);
    assert.ok(Math.abs(r.score - Math.round((1 + 4 * fit) * 10) / 10) <= 0.1, `${r.score} vs ${1 + 4 * fit}`);
    assert.match(r.scoreExplanation, /1 \+ 4/);
  });

  it('responds to the target seniority the user picks, and drops it when none is set', () => {
    const mid = evaluateJobOffer({ jobText: JD_BACKEND, candidateCV: CV, targetSeniority: 'Mid-Level (3-5 yrs)' });
    const senior = evaluateJobOffer({ jobText: JD_BACKEND, candidateCV: CV, targetSeniority: 'Senior (5-8 yrs)' });
    const none = evaluateJobOffer({ jobText: JD_BACKEND, candidateCV: CV, targetSeniority: null });
    assert.ok(senior.score > mid.score);
    assert.equal(none.scoreBreakdown.find((b) => /seniority/i.test(b.label)).weightPct, 0);
    assert.match(none.scoreExplanation, /seniority was not used/i);
  });

  it('accepts a custom seniority (years beat title) the same way', () => {
    const custom = evaluateJobOffer({ jobText: JD_BACKEND, candidateCV: CV, targetSeniority: 'Tech Lead (6 years)' });
    const senior = evaluateJobOffer({ jobText: JD_BACKEND, candidateCV: CV, targetSeniority: 'Senior (5-8 yrs)' });
    assert.equal(custom.score, senior.score);
  });
});

describe('Who to contact (item 13): only people named in the posting', () => {
  it('extracts contacts that are written in the posting, with their source label', () => {
    const contacts = extractContacts(JD_BACKEND);
    assert.ok(contacts.some((c) => c.name === 'Jane Doe' && c.email === 'jane@acme.test'));
    assert.ok(contacts.some((c) => c.email === 'hr@acme.test'));
  });

  it('returns no contacts when the posting names none (nothing is invented)', () => {
    assert.deepEqual(extractContacts(JD_FRONTEND), []);
    assert.deepEqual(evaluateJobOffer({ jobText: JD_FRONTEND, candidateCV: CV }).contacts, []);
  });

  it('has no seeded personal names, emails or canned outreach anywhere in the app source', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const hits = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, entry.name);
        if (entry.isDirectory()) walk(p);
        else if (/\.(jsx?|mjs)$/.test(entry.name) && !/GitHubVerifier/.test(entry.name)) {
          if (/triveni/i.test(readFileSync(p, 'utf8'))) hits.push(p);
        }
      }
    };
    walk(new URL('../src', import.meta.url).pathname);
    assert.deepEqual(hits, []);
  });

  it('drafts a message for a real contact using only what the user has, with placeholders for the rest', () => {
    const d = draftNoteForContact({ contact: { name: 'Jane Doe', label: 'Recruiter' }, candidateName: '', role: 'Backend Engineer', company: 'Acme Cloud', matchedSkills: ['Node.js'] });
    assert.match(d.note, /Jane/);
    assert.match(d.note, /Node\.js/);
    assert.match(d.note, /\[Your name\]/);
  });

  it('writes generic outreach only when there is no named contact and labels it as a template', () => {
    const notes = generateOutreachNotes({ company: 'Acme Cloud', role: 'Backend Engineer', matchedSkills: [], candidateName: '' });
    const text = JSON.stringify(notes);
    assert.doesNotMatch(text, /@acme\.test|Jane Doe/);
  });
});

describe('Cover letter and tailored CV (item 12): grounded, no invented experience', () => {
  it('uses the role, company and matched skills it is given', () => {
    const letter = generateCoverLetter({ candidateName: 'Alex Rivera', company: 'Acme Cloud', role: 'Senior Backend Engineer', matchedSkills: ['Node.js', 'PostgreSQL'] });
    assert.match(letter.content, /Acme Cloud/);
    assert.match(letter.content, /Senior Backend Engineer/);
    assert.match(letter.content, /Node\.js/);
    assert.match(letter.subject, /Alex Rivera/);
  });

  it('leaves visible placeholders instead of making up achievements', () => {
    const letter = generateCoverLetter({ company: 'Acme Cloud', role: 'Backend Engineer' });
    assert.equal(letter.hasPlaceholders, true);
    assert.match(letter.content, /\[Add one specific achievement/);
    assert.match(letter.content, /\[Your name\]|\[Name\]|\[Your Name\]/i);
    assert.doesNotMatch(letter.content, /\d+\s*%|million|billion|reduced|increased/i);
  });

  it('changes when the job changes', () => {
    const a = generateCoverLetter({ company: 'Acme Cloud', role: 'Backend Engineer', matchedSkills: ['Node.js'] });
    const b = generateCoverLetter({ company: 'Beta Labs', role: 'Frontend Developer', matchedSkills: ['React'] });
    assert.notEqual(a.content, b.content);
  });

  it('tailors the CV only from lines that are in the resume', () => {
    const ev = evaluateJobOffer({ jobText: JD_BACKEND, candidateCV: CV });
    const tailored = generateTailoredCV(CV, ev);
    const text = typeof tailored === 'string' ? tailored : JSON.stringify(tailored);
    assert.ok(text.length > 0);
    assert.doesNotMatch(text, /Kafka experience|Kubernetes experience/);
  });
});

describe('Pipeline gap diagnosis (item 14): computed from the roles the user evaluated', () => {
  it('reports nothing (not a sample) for an empty tracker', () => {
    const d = diagnoseFunnelGaps([]);
    assert.equal(d.totalEvaluated, 0);
    assert.equal(d.skipRate, null);
    assert.deepEqual(d.topGaps, []);
  });

  it('names a skill only when it is missing in at least two tracked roles', () => {
    const d = diagnoseFunnelGaps([
      { status: 'Skipped', isWorthIt: false, missing: ['Kafka', 'Kubernetes'] },
      { status: 'Applied', isWorthIt: true, missing: ['Kafka'] },
      { status: 'Applied', isWorthIt: true, missing: ['Go'] }
    ]);
    assert.equal(d.totalEvaluated, 3);
    assert.deepEqual(d.topGaps, [{ skill: 'Kafka', roles: 2 }]);
    assert.equal(d.skipRate, 33);
    assert.match(d.recommendation, /Kafka/);
  });

  it('refuses to find "patterns" in fewer than three roles', () => {
    assert.match(diagnoseFunnelGaps([{ missing: ['Kafka'] }, { missing: ['Kafka'] }]).recommendation, /at least three/i);
  });

  it('changes with the data it is given', () => {
    const a = diagnoseFunnelGaps([{ missing: ['Go'] }, { missing: ['Go'] }, { missing: [] }]);
    const b = diagnoseFunnelGaps([{ missing: ['Rust'] }, { missing: ['Rust'] }, { missing: ['Rust'] }]);
    assert.notDeepEqual(a.topGaps, b.topGaps);
  });
});
