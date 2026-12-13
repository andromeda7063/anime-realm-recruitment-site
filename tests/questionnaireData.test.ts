import { describe, expect, it } from 'bun:test';
import {
  CASTLE_JUMPS,
  CASTLE_STOPS,
  TOTAL_QUESTIONS,
  getAnsweredQuestionCount,
  getInvalidStops,
  getMissingRequiredStops,
  isQuestionAnswered,
  validateFieldAnswer,
  type FormAnswers,
} from '../src/lib/questionnaireData';

describe('questionnaireData.ts — timeline & validation invariants', () => {
  it('maintains strictly monotonic [0, 1] scroll timeline with intro at 0 and submit at 1', () => {
    expect(TOTAL_QUESTIONS).toBe(21);
    expect(CASTLE_STOPS.length).toBe(23); // intro + 21 questions + submit
    expect(CASTLE_STOPS[0].kind).toBe('intro');
    expect(CASTLE_STOPS[0].centerU).toBe(0);
    expect(CASTLE_STOPS[CASTLE_STOPS.length - 1].kind).toBe('submit');
    expect(CASTLE_STOPS[CASTLE_STOPS.length - 1].centerU).toBe(1);

    for (let i = 0; i < CASTLE_STOPS.length; i++) {
      const s = CASTLE_STOPS[i];
      expect(s.startU).toBeGreaterThanOrEqual(0);
      expect(s.endU).toBeLessThanOrEqual(1.000001);
      expect(s.startU).toBeLessThan(s.endU);
      if (i > 0) {
        expect(s.startU).toBeGreaterThanOrEqual(CASTLE_STOPS[i - 1].endU - 1e-9);
        expect(s.centerU).toBeGreaterThan(CASTLE_STOPS[i - 1].centerU);
      }
    }

    expect(CASTLE_JUMPS.map((j) => `${j.fromSection}->${j.toSection}`)).toEqual([
      'A->B',
      'B->C',
      'C->D',
      'D->submit',
    ]);
  });

  it('evaluates answered state accurately for text, checkboxes, intro, and submit', () => {
    const introStop = CASTLE_STOPS[0];
    const fullNameStop = CASTLE_STOPS.find((s) => s.id === 'fullName')!;
    const domainsStop = CASTLE_STOPS.find((s) => s.id === 'domains')!;

    expect(isQuestionAnswered(introStop, {})).toBe(true);
    expect(isQuestionAnswered(fullNameStop, {})).toBe(false);
    expect(isQuestionAnswered(fullNameStop, { fullName: '   ' })).toBe(false);
    expect(isQuestionAnswered(fullNameStop, { fullName: 'Tanjiro' })).toBe(true);

    expect(isQuestionAnswered(domainsStop, {})).toBe(false);
    expect(isQuestionAnswered(domainsStop, { domains: [] })).toBe(false);
    expect(isQuestionAnswered(domainsStop, { domains: 'Frontend Development' })).toBe(false);
    expect(isQuestionAnswered(domainsStop, { domains: ['Frontend Development'] })).toBe(true);
  });

  it('computes missing required stops and answered counts across partial and complete drafts', () => {
    expect(getAnsweredQuestionCount({})).toBe(0);
    const allRequired = CASTLE_STOPS.filter((s) => s.kind === 'question' && s.required);
    expect(allRequired.length).toBe(19);
    expect(getMissingRequiredStops({}).length).toBe(19);

    const requiredAnswers: FormAnswers = {};
    for (const stop of allRequired) {
      requiredAnswers[stop.id] = stop.inputType === 'checkboxes' ? ['Frontend Development'] : 'Valid answer';
    }
    expect(getMissingRequiredStops(requiredAnswers)).toEqual([]);
    expect(getAnsweredQuestionCount(requiredAnswers)).toBe(19);

    // Optional fields do not affect missingRequired but do increment answeredCount
    requiredAnswers.portfolio = 'https://tanjiro.dev';
    requiredAnswers.anythingElse = 'Huge anime fan!';
    expect(getMissingRequiredStops(requiredAnswers)).toEqual([]);
    expect(getAnsweredQuestionCount(requiredAnswers)).toBe(21);
  });

  it('validates name length, YYXXXNNNN student ID, email, and phone formats while stripping spaces', () => {
    // Name <= 100 chars (ignoring leading/trailing spaces)
    expect(validateFieldAnswer('fullName', 'Tanjiro Kamado')).toBeNull();
    expect(validateFieldAnswer('fullName', `  ${'a'.repeat(100)}  `)).toBeNull();
    expect(validateFieldAnswer('fullName', 'a'.repeat(101))).not.toBeNull();

    // Student ID: YYXXXNNNN
    expect(validateFieldAnswer('regNumber', '24BLC1120')).toBeNull();
    expect(validateFieldAnswer('regNumber', '  24blc1120  ')).toBeNull();
    expect(validateFieldAnswer('regNumber', '24BL1120')).not.toBeNull();
    expect(validateFieldAnswer('regNumber', '2024BLC1120')).not.toBeNull();
    expect(validateFieldAnswer('regNumber', '24BLC112')).not.toBeNull();

    // Email (ignoring trailing spaces)
    expect(validateFieldAnswer('email', 'student@vitstudent.ac.in   ')).toBeNull();
    expect(validateFieldAnswer('email', 'not-an-email')).not.toBeNull();
    expect(validateFieldAnswer('email', 'foo@bar')).not.toBeNull();

    // Phone (all acceptable formats, 7–15 digits)
    expect(validateFieldAnswer('phone', '+91 98765 43210  ')).toBeNull();
    expect(validateFieldAnswer('phone', '9876543210')).toBeNull();
    expect(validateFieldAnswer('phone', '(555) 123-4567')).toBeNull();
    expect(validateFieldAnswer('phone', '+1-800-555-0199')).toBeNull();
    expect(validateFieldAnswer('phone', '12345')).not.toBeNull();
    expect(validateFieldAnswer('phone', '98765abcde')).not.toBeNull();

    // getInvalidStops aggregates invalid fields
    const invalid = getInvalidStops({
      fullName: 'a'.repeat(105),
      regNumber: 'BADID',
      email: 'bad-email',
      phone: '123',
    });
    expect(invalid.map((x) => x.stop.id)).toEqual(['fullName', 'regNumber', 'email', 'phone']);
  });
});
