import { describe, expect, it } from 'bun:test';
import {
  CASTLE_JUMPS,
  CASTLE_STOPS,
  TOTAL_QUESTIONS,
  getAnsweredQuestionCount,
  getMissingRequiredStops,
  isQuestionAnswered,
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
    expect(allRequired.length).toBe(17);
    expect(getMissingRequiredStops({}).length).toBe(17);

    const requiredAnswers: FormAnswers = {};
    for (const stop of allRequired) {
      requiredAnswers[stop.id] = stop.inputType === 'checkboxes' ? ['Frontend Development'] : 'Valid answer';
    }
    expect(getMissingRequiredStops(requiredAnswers)).toEqual([]);
    expect(getAnsweredQuestionCount(requiredAnswers)).toBe(17);

    // Optional fields do not affect missingRequired but do increment answeredCount
    requiredAnswers.github = 'https://github.com/tanjiro';
    requiredAnswers.anythingElse = 'Huge anime fan!';
    expect(getMissingRequiredStops(requiredAnswers)).toEqual([]);
    expect(getAnsweredQuestionCount(requiredAnswers)).toBe(19);
  });
});
