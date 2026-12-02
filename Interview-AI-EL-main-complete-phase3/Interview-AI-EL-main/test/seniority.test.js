import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  LEVELS, parseSeniority, rankFromYears, yearsFromText, extractRequiredLevel, compareLevels, requiredProficiency
} from '../src/services/seniority.js';
import { EXPERIENCE_LEVELS } from '../src/data/companyRolePresets.js';

describe('Seniority (item 16): standard bands and custom entries', () => {
  it('keeps the five standard bands in sync with the existing dropdown values', () => {
    assert.deepEqual(LEVELS.map((l) => l.value), EXPERIENCE_LEVELS.map((l) => l.value));
  });

  it('parses a standard band exactly', () => {
    const s = parseSeniority('Senior (5-8 yrs)');
    assert.equal(s.rank, 3);
    assert.equal(s.custom, false);
    assert.equal(s.basis, 'standard');
  });

  it('maps a custom title to a band and says how', () => {
    const s = parseSeniority('Tech Lead');
    assert.equal(s.custom, true);
    assert.equal(s.rank, 3);
    assert.equal(s.basis, 'keyword');
    assert.match(s.note, /Tech Lead/);
  });

  it('lets explicit years beat a title', () => {
    assert.equal(parseSeniority({ label: 'Senior Engineer', years: 2 }).rank, 1);
    assert.equal(parseSeniority('Tech Lead (9 years)').rank, 4);
    assert.equal(parseSeniority('7 years').rank, 3);
  });

  it('never guesses: an unrecognised title has no rank and is reported as such', () => {
    const s = parseSeniority('Chief Happiness Wizard');
    assert.equal(s.rank, null);
    assert.equal(s.basis, 'unrecognised');
    assert.match(s.note, /could not be mapped/);
    assert.equal(requiredProficiency(s), null);
  });

  it('treats empty values as "not set"', () => {
    assert.equal(parseSeniority(''), null);
    assert.equal(parseSeniority(null), null);
    assert.equal(parseSeniority(undefined), null);
    assert.equal(rankFromYears(null), null);
    assert.equal(rankFromYears(''), null);
    assert.equal(rankFromYears(-3), null);
    assert.equal(rankFromYears(0), 0);
  });

  it('reads years from free text', () => {
    assert.equal(yearsFromText('3-5 years of experience'), 3);
    assert.equal(yearsFromText('5+ years'), 5);
    assert.equal(yearsFromText('minimum of 8 yrs'), 8);
    assert.equal(yearsFromText('no numbers here'), null);
  });

  it('reads what a posting asks for: years first, then title words, else nothing', () => {
    const byYears = extractRequiredLevel('We need 6+ years of experience building APIs.', 'Backend Engineer');
    assert.equal(byYears.rank, 3);
    assert.equal(byYears.basis, 'years');
    const byTitle = extractRequiredLevel('Join our team and build things together with a friendly crew.', 'Junior Developer');
    assert.equal(byTitle.rank, 1);
    assert.equal(byTitle.basis, 'title');
    assert.equal(extractRequiredLevel('Join our team and build things together with a friendly crew.', 'Developer'), null);
  });

  it('compares a target with what the job asks for, in 35-point steps', () => {
    const req = (rank) => ({ rank, level: LEVELS[rank], evidence: 'test' });
    assert.equal(compareLevels('Senior (5-8 yrs)', req(3)).score, 100);
    assert.equal(compareLevels('Mid-Level (3-5 yrs)', req(3)).score, 65);
    assert.equal(compareLevels('Mid-Level (3-5 yrs)', req(3)).relation, 'stretch');
    assert.equal(compareLevels('Entry-Level (0-1 yrs)', req(3)).score, 0);
    assert.equal(compareLevels('Staff / Principal (8+ yrs)', req(2)).relation, 'above');
  });

  it('returns "unknown" (no score) when either side is missing', () => {
    assert.equal(compareLevels(null, { rank: 3, level: LEVELS[3], evidence: 'x' }).score, null);
    assert.equal(compareLevels('Senior (5-8 yrs)', null).score, null);
    assert.equal(compareLevels('gibberish', { rank: 3, level: LEVELS[3], evidence: 'x' }).relation, 'unknown');
  });

  it('does not read seniority from words that merely start like a level word', () => {
    // "internal" is not "intern", "architecture" is not "architect", "staffing" is not "staff"
    assert.equal(extractRequiredLevel('We build internal tools for the staffing industry and care about architecture.', 'Developer'), null);
    assert.equal(extractRequiredLevel('Join the team.', 'Internal Tools Developer'), null);
    assert.equal(parseSeniority('Staffing Systems Engineer').rank, null);
    assert.equal(parseSeniority('Software Architecture Lead').rank, 3);
  });

  it('uses the title, not body sentences, when the posting gives no years', () => {
    assert.equal(extractRequiredLevel('You will lead a team of designers and work with senior stakeholders on every release.', 'Product Designer'), null);
  });
});
