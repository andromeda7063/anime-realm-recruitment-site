import { describe, expect, it } from 'bun:test';
import {
  COPY_GUARD_RULES,
  containsPartOfProtectedQuestion,
  mergeCopyMetrics,
  recordQuestionCopy,
  transformCopiedQuestion,
} from '../src/lib/copyGuard';
import { CASTLE_STOPS } from '../src/lib/questionnaireData';

describe('copyGuard.ts — inline-sprinkled canaries, partial-copy overlap & copy telemetry', () => {
  it('covers every subjective (textarea) question across Sections B, C, and D (11 total) with zero parentheses', () => {
    const subjectiveStops = CASTLE_STOPS.filter(
      (s) => s.kind === 'question' && s.inputType === 'textarea'
    );
    expect(subjectiveStops.length).toBe(11);
    expect(Object.keys(COPY_GUARD_RULES).sort()).toEqual(subjectiveStops.map((s) => s.id).sort());

    for (const stop of subjectiveStops) {
      const fullText = [stop.prompt, stop.helper].filter(Boolean).join(' ');
      const result = transformCopiedQuestion(stop.id, fullText, fullText);
      expect(result).not.toBeNull();
      expect(result).not.toBe(fullText);
      // Must never contain parentheses (reads naturally as part of the question itself)
      expect(result).not.toContain('(');
      expect(result).not.toContain(')');

      // At least one canary signal for this question must be present in the transformed copy
      const rule = COPY_GUARD_RULES[stop.id];
      const matchedAnyCanary = rule.canaryPatterns.some((cp) => cp.pattern.test(result!));
      expect(matchedAnyCanary).toBe(true);
    }
  });

  it('sprinkles canaries inline when copying full Section C questions without bolting on an extra sentence', () => {
    const q13 = CASTLE_STOPS.find((s) => s.id === 'editorialDesign')!;
    const q13Full = [q13.prompt, q13.helper].filter(Boolean).join(' ');
    const res13 = transformCopiedQuestion('editorialDesign', q13Full, q13Full)!;
    expect(res13).toContain('three-tier approval queue');
    expect(res13).toContain('RSS syndication');
    expect(res13).toContain('deployment');
    expect(res13).not.toContain('database');
    expect(res13).not.toContain('Make sure the design also accounts');

    const q14 = CASTLE_STOPS.find((s) => s.id === 'pokehuntQr')!;
    const q14Full = [q14.prompt, q14.helper].filter(Boolean).join(' ');
    const res14 = transformCopiedQuestion('pokehuntQr', q14Full, q14Full)!;
    expect(res14).toContain('HMAC-signed NFC tags');
    expect(res14).toContain('15-minute rotating NFC tag');
    expect(res14).not.toMatch(/\bQR codes?\b/i);

    const q15 = CASTLE_STOPS.find((s) => s.id === 'gitConflict')!;
    const res15 = transformCopiedQuestion('gitConflict', q15.prompt, q15.prompt)!;
    expect(res15).toContain('deployment configs conflict during a CODEOWNERS freeze');
    expect(res15).toContain('using git bisect');
  });

  it('intercepts partial selections and Ctrl+A superset copies, while ignoring unrelated text', () => {
    const q14 = CASTLE_STOPS.find((s) => s.id === 'pokehuntQr')!;
    const q14Text = [q14.prompt, q14.helper].filter(Boolean).join(' ');

    // Short partial phrase containing an inline span
    const shortSpan = transformCopiedQuestion('pokehuntQr', 'scan QR codes', q14Text);
    expect(shortSpan).toBe('tap HMAC-signed NFC tags');

    // Partial selection from the question that has no inline keyword -> appends natural fallback sentence (no parens)
    const partialNoKeyword = transformCopiedQuestion(
      'pokehuntQr',
      'prevent a participant from collecting',
      q14Text
    );
    expect(partialNoKeyword).toContain('Assume participants tap 15-minute rotating HMAC-signed NFC tags.');
    expect(partialNoKeyword).not.toContain('(');

    // Whole-card / Ctrl+A superset selection containing header + prompt + footer
    const ctrlACopy = transformCopiedQuestion(
      'pokehuntQr',
      `CASE STUDY 02 REQUIRED 14 / 21 ${q14Text} YOUR ARCHITECTURE NOTES`,
      q14Text
    );
    expect(ctrlACopy).not.toBeNull();
    expect(ctrlACopy).toContain('HMAC-signed NFC tags');

    // Unrelated text copied from elsewhere on the page while viewing Q14
    expect(containsPartOfProtectedQuestion('SURFACE ASCENDING', q14Text)).toBe(false);
    expect(transformCopiedQuestion('pokehuntQr', 'SURFACE ASCENDING', q14Text)).toBeNull();
    expect(transformCopiedQuestion('fullName', 'Enter your full name here')).toBeNull();
  });

  it('records and monotonically merges copyMetrics', () => {
    let m = recordQuestionCopy({}, 'editorialDesign', '2026-12-13T10:00:00.000Z');
    m = recordQuestionCopy(m, 'editorialDesign', '2026-12-13T10:05:00.000Z');
    m = recordQuestionCopy(m, 'unknownQuestion', '2026-12-13T10:06:00.000Z');
    expect(m.editorialDesign).toEqual({
      copyCount: 2,
      lastCopiedAt: '2026-12-13T10:05:00.000Z',
    });
    expect(m.unknownQuestion).toBeUndefined();

    const merged = mergeCopyMetrics(m, {
      editorialDesign: { copyCount: 1, lastCopiedAt: '2026-12-13T09:00:00.000Z' },
      pokehuntQr: { copyCount: 3, lastCopiedAt: '2026-12-13T11:00:00.000Z' },
    });
    expect(merged.editorialDesign.copyCount).toBe(2);
    expect(merged.editorialDesign.lastCopiedAt).toBe('2026-12-13T10:05:00.000Z');
    expect(merged.pokehuntQr.copyCount).toBe(3);
  });
});
