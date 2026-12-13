import { describe, expect, it } from 'bun:test';
import {
  CASTLE_STOPS,
  MAX_NAME_LENGTH,
  TOTAL_QUESTIONS,
  getAnsweredQuestionCount,
  getInvalidStops,
  getMissingRequiredStops,
  validateFieldAnswer,
  type FormAnswers,
} from '../src/lib/questionnaireData';
import {
  extractVitProfileDefaults,
  isTokenFresh,
  validateVitCredential,
} from '../src/lib/auth';
import { COPY_GUARD_RULES, transformCopiedQuestion } from '../src/lib/copyGuard';
import {
  recordTextInsertion,
  summarizePasteMetrics,
} from '../src/lib/pasteTracker';
import {
  UTILITY_POLE_CONFIG,
  buildOverheadHazards,
  getMinPuffClearance,
  resolvePuffClearance,
} from '../src/lib/sakuraClearance';

function makeUnsignedJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.sig`;
}

describe('Boundary Value Analysis (BVA) — Field Validation', () => {
  describe('fullName (1..100 characters after trim)', () => {
    it('accepts empty/whitespace (handled by required check), 1, 99, and exact 100 chars', () => {
      expect(validateFieldAnswer('fullName', '')).toBeNull();
      expect(validateFieldAnswer('fullName', '     ')).toBeNull();
      expect(validateFieldAnswer('fullName', 'A')).toBeNull();
      expect(validateFieldAnswer('fullName', 'a'.repeat(MAX_NAME_LENGTH - 1))).toBeNull();
      expect(validateFieldAnswer('fullName', 'a'.repeat(MAX_NAME_LENGTH))).toBeNull();
      // Exact 100 chars surrounded by leading/trailing whitespace must pass after trim
      expect(validateFieldAnswer('fullName', `   ${'a'.repeat(MAX_NAME_LENGTH)}   `)).toBeNull();
    });

    it('rejects 101 chars and longer, even with surrounding whitespace', () => {
      expect(validateFieldAnswer('fullName', 'a'.repeat(MAX_NAME_LENGTH + 1))).not.toBeNull();
      expect(validateFieldAnswer('fullName', `  ${'a'.repeat(MAX_NAME_LENGTH + 1)}  `)).not.toBeNull();
      expect(validateFieldAnswer('fullName', 'a'.repeat(250))).not.toBeNull();
    });
  });

  describe('regNumber (exact YYXXXNNNN 9-char pattern)', () => {
    it('accepts exact boundary values (00AAA0000, 99ZZZ9999, mixed case, trimmed)', () => {
      expect(validateFieldAnswer('regNumber', '00AAA0000')).toBeNull();
      expect(validateFieldAnswer('regNumber', '99ZZZ9999')).toBeNull();
      expect(validateFieldAnswer('regNumber', '24BLC1120')).toBeNull();
      expect(validateFieldAnswer('regNumber', '24blc1120')).toBeNull();
      expect(validateFieldAnswer('regNumber', '  24BlC1120  ')).toBeNull();
    });

    it('rejects off-by-one lengths (8 and 10 chars) and wrong character classes at each position', () => {
      // 8 chars (1 short in YY, XXX, or NNNN)
      expect(validateFieldAnswer('regNumber', '4BLC1120')).not.toBeNull();
      expect(validateFieldAnswer('regNumber', '24BL1120')).not.toBeNull();
      expect(validateFieldAnswer('regNumber', '24BLC112')).not.toBeNull();

      // 10 chars (1 extra in YY, XXX, or NNNN)
      expect(validateFieldAnswer('regNumber', '224BLC1120')).not.toBeNull();
      expect(validateFieldAnswer('regNumber', '24BLCC1120')).not.toBeNull();
      expect(validateFieldAnswer('regNumber', '24BLC11200')).not.toBeNull();

      // Wrong char class at boundaries
      expect(validateFieldAnswer('regNumber', 'A4BLC1120')).not.toBeNull();
      expect(validateFieldAnswer('regNumber', '2ABLC1120')).not.toBeNull();
      expect(validateFieldAnswer('regNumber', '241LC1120')).not.toBeNull();
      expect(validateFieldAnswer('regNumber', '24B1C1120')).not.toBeNull();
      expect(validateFieldAnswer('regNumber', '24BL11120')).not.toBeNull();
      expect(validateFieldAnswer('regNumber', '24BLC112A')).not.toBeNull();
      expect(validateFieldAnswer('regNumber', '24-BLC-1120')).not.toBeNull();
    });
  });

  describe('email (local@domain.tld with >= 2-char TLD, trimmed)', () => {
    it('accepts minimal valid emails and strips leading/trailing whitespace', () => {
      expect(validateFieldAnswer('email', 'a@b.co')).toBeNull();
      expect(validateFieldAnswer('email', '  a@b.co  ')).toBeNull();
      expect(validateFieldAnswer('email', 'first.last+tag@vitstudent.ac.in   ')).toBeNull();
    });

    it('rejects 1-char TLD, missing parts, internal spaces, and double @', () => {
      expect(validateFieldAnswer('email', 'a@b.c')).not.toBeNull();
      expect(validateFieldAnswer('email', '@b.co')).not.toBeNull();
      expect(validateFieldAnswer('email', 'a@.co')).not.toBeNull();
      expect(validateFieldAnswer('email', 'a@b.')).not.toBeNull();
      expect(validateFieldAnswer('email', 'a b@c.co')).not.toBeNull();
      expect(validateFieldAnswer('email', 'a@@b.co')).not.toBeNull();
      expect(validateFieldAnswer('email', 'plainaddress')).not.toBeNull();
    });
  });

  describe('phone (7..15 digits with standard separators, trimmed)', () => {
    it('accepts exact digit count boundaries: 7, 8, 10, 14, and 15 digits across formats', () => {
      expect(validateFieldAnswer('phone', '1234567')).toBeNull(); // 7 (min)
      expect(validateFieldAnswer('phone', '12345678')).toBeNull(); // 8 (min + 1)
      expect(validateFieldAnswer('phone', '9876543210')).toBeNull(); // 10
      expect(validateFieldAnswer('phone', '+91 98765 43210  ')).toBeNull(); // 12 + spaces
      expect(validateFieldAnswer('phone', '(555) 123-4567')).toBeNull(); // 10 + parens/hyphen
      expect(validateFieldAnswer('phone', '+1.800.555.0199')).toBeNull(); // 11 + dots
      expect(validateFieldAnswer('phone', '+12345678901234')).toBeNull(); // 14 (max - 1)
      expect(validateFieldAnswer('phone', '+123456789012345')).toBeNull(); // 15 (max)
    });

    it('rejects 6 digits (min - 1), 16 digits (max + 1), and illegal characters', () => {
      expect(validateFieldAnswer('phone', '123456')).not.toBeNull(); // 6
      expect(validateFieldAnswer('phone', '123-456')).not.toBeNull(); // 6 with hyphen
      expect(validateFieldAnswer('phone', '+1234567890123456')).not.toBeNull(); // 16
      expect(validateFieldAnswer('phone', '987654321a')).not.toBeNull(); // letter
      expect(validateFieldAnswer('phone', '98765+43210')).not.toBeNull(); // + in middle
      expect(validateFieldAnswer('phone', '98765#43210')).not.toBeNull(); // illegal symbol
    });
  });

  describe('getInvalidStops & getMissingRequiredStops combined boundaries', () => {
    it('reports 0 answered & all 19 required missing for empty form, and 0 missing + 0 invalid for complete valid form', () => {
      expect(getAnsweredQuestionCount({})).toBe(0);
      expect(getMissingRequiredStops({}).length).toBe(19);
      expect(getInvalidStops({})).toEqual([]);

      const validFull: FormAnswers = {};
      for (const stop of CASTLE_STOPS) {
        if (stop.kind !== 'question') continue;
        if (stop.id === 'fullName') validFull[stop.id] = 'a'.repeat(100);
        else if (stop.id === 'regNumber') validFull[stop.id] = '24BLC1120';
        else if (stop.id === 'email') validFull[stop.id] = 'dev@vitstudent.ac.in';
        else if (stop.id === 'phone') validFull[stop.id] = '+91 98765 43210';
        else if (stop.inputType === 'checkboxes') validFull[stop.id] = ['Frontend Development'];
        else validFull[stop.id] = 'Valid response';
      }

      expect(getAnsweredQuestionCount(validFull)).toBe(TOTAL_QUESTIONS);
      expect(getMissingRequiredStops(validFull)).toEqual([]);
      expect(getInvalidStops(validFull)).toEqual([]);
    });
  });
});

describe('Boundary Value Analysis (BVA) — Auth & Token Freshness', () => {
  it('enforces exact exp === nowSec boundary (expired) vs exp === nowSec + 1 (valid)', () => {
    const nowSec = 1_700_000_000;
    const base = {
      sub: 'u1',
      email: 'student@vitstudent.ac.in',
      email_verified: true,
      hd: 'vitstudent.ac.in',
      name: 'STUDENT 24BCE1234',
    };

    expect(validateVitCredential(makeUnsignedJwt({ ...base, exp: nowSec - 1 }), nowSec).ok).toBe(false);
    expect(validateVitCredential(makeUnsignedJwt({ ...base, exp: nowSec }), nowSec).ok).toBe(false);
    expect(validateVitCredential(makeUnsignedJwt({ ...base, exp: nowSec + 1 }), nowSec).ok).toBe(true);
  });

  it('enforces exact bufferSeconds boundary in isTokenFresh', () => {
    const nowSec = Math.floor(Date.now() / 1000);
    expect(isTokenFresh({ exp: nowSec + 59 }, 60)).toBe(false);
    expect(isTokenFresh({ exp: nowSec + 60 }, 60)).toBe(false);
    expect(isTokenFresh({ exp: nowSec + 61 }, 60)).toBe(true);
    expect(isTokenFresh({ exp: nowSec }, 0)).toBe(false);
    expect(isTokenFresh({ exp: nowSec + 1 }, 0)).toBe(true);
  });

  it('extracts VIT reg number only on exact 9-char YYXXXNNNN suffix', () => {
    expect(extractVitProfileDefaults('TANJIRO KAMADO 24BLC1120')).toEqual({
      fullName: 'Tanjiro Kamado',
      regNumber: '24BLC1120',
    });
    // 8-char and 10-char suffixes should not be falsely extracted as regNumber
    expect(extractVitProfileDefaults('TANJIRO 24BLC112').regNumber).toBe('');
    expect(extractVitProfileDefaults('TANJIRO 24BLC11200').regNumber).toBe('');
  });
});

describe('Boundary Value Analysis (BVA) — Copy-Guard (Overlap & Legacy 12-char Cutoff)', () => {
  it('enforces exact 3-char (null) vs 4-char (transformed) overlap boundary when questionText is provided', () => {
    const q13Prompt =
      'Imagine we are building an editorial website for Anime Realm where writers can submit articles, editors can review them, and readers can view published articles.';

    // 3 chars -> below MIN_OVERLAP_LENGTH (4) -> null
    expect(transformCopiedQuestion('editorialDesign', 'web', q13Prompt)).toBeNull();
    // 4 chars matching substring -> transformed
    expect(transformCopiedQuestion('editorialDesign', 'webs', q13Prompt)).not.toBeNull();
    // 50 chars of unrelated text -> null
    expect(
      transformCopiedQuestion(
        'editorialDesign',
        'completely unrelated navigation sidebar footer label text',
        q13Prompt
      )
    ).toBeNull();
  });

  it('enforces exact 11-char (null) vs 12-char (transformed) fallback boundary when questionText is omitted', () => {
    const elevenChars = 'a'.repeat(11);
    const twelveChars = 'a'.repeat(12);

    for (const id of Object.keys(COPY_GUARD_RULES)) {
      expect(transformCopiedQuestion(id, elevenChars)).toBeNull();
      expect(transformCopiedQuestion(id, `    ${elevenChars}    `)).toBeNull();

      const atBoundary = transformCopiedQuestion(id, twelveChars);
      expect(atBoundary).not.toBeNull();
      expect(atBoundary).toContain(COPY_GUARD_RULES[id].fallbackSentence);
    }
  });

  it('respects word boundaries so substrings like "subdatabase" are not corrupted', () => {
    const res = transformCopiedQuestion('editorialDesign', 'Consider subdatabase architecture carefully.');
    expect(res).not.toBeNull();
    expect(res).toContain('subdatabase');
    expect(res).not.toContain('subdeployment');
  });
});

describe('Boundary Value Analysis (BVA) — Paste Tracker', () => {
  it('ignores 0-char / whitespace pastes, flags 1-char pastes, and clamps ratio at [0, 1]', () => {
    let map = recordTextInsertion({}, 'editorialDesign', '   \n\t  ', 'paste');
    expect(map.editorialDesign).toBeUndefined();

    // 1-char paste is the minimum non-empty insertion
    map = recordTextInsertion(map, 'editorialDesign', 'x', 'paste');
    expect(map.editorialDesign?.pasteCount).toBe(1);
    expect(summarizePasteMetrics(map, { editorialDesign: 'x' }).anyFlagged).toBe(true);

    // Pasted 100 chars, user later trimmed answer down to 20 chars -> ratio clamps to 1.0
    map = recordTextInsertion(map, 'editorialDesign', 'a'.repeat(100), 'paste');
    const summaryOver = summarizePasteMetrics(map, { editorialDesign: 'a'.repeat(20) });
    expect(summaryOver.byQuestion.Q13.pasteRatio).toBe(1);

    // Exact match: pasted 101 chars, total 101 chars -> ratio = 1.0
    const summaryExact = summarizePasteMetrics(map, { editorialDesign: 'a'.repeat(101) });
    expect(summaryExact.byQuestion.Q13.pasteRatio).toBe(1);

    // Pasted 101 chars, total 202 chars -> ratio = 0.5
    const summaryHalf = summarizePasteMetrics(map, { editorialDesign: 'a'.repeat(202) });
    expect(summaryHalf.byQuestion.Q13.pasteRatio).toBe(0.5);
  });
});

describe('Boundary Value Analysis (BVA) — 3D Sakura Overhead Clearance', () => {
  const { hazards, cableCurves } = buildOverheadHazards(UTILITY_POLE_CONFIG);

  it('handles zero-distance singularities (puff dead-center on a wire or pole axis) without NaN', () => {
    // Dead-center on first power line midpoint
    const c0 = cableCurves[0];
    const midX = (c0.p0.x + c0.p2.x) * 0.5;
    const midZ = (c0.p0.z + c0.p2.z) * 0.5;
    const onWire = resolvePuffClearance({ x: midX, y: c0.minY, z: midZ }, 1.0, 0.8, 1.0, hazards, 0.25);
    expect(Number.isFinite(onWire.x)).toBe(true);
    expect(Number.isFinite(onWire.y)).toBe(true);
    expect(Number.isFinite(onWire.z)).toBe(true);
    expect(onWire.adjusted).toBe(true);
    expect(getMinPuffClearance(onWire, onWire.sx, onWire.sy, onWire.sz, hazards).minClearance).toBeGreaterThanOrEqual(0.24);

    // Dead-center on pole 0 vertical shaft (dx === 0, dz === 0)
    const pole0Z = UTILITY_POLE_CONFIG.poleZList[0];
    const onPole = resolvePuffClearance(
      { x: UTILITY_POLE_CONFIG.xOffset, y: 4.0, z: pole0Z },
      0.9,
      0.7,
      0.9,
      hazards,
      0.25
    );
    expect(Number.isFinite(onPole.x)).toBe(true);
    expect(Number.isFinite(onPole.y)).toBe(true);
    expect(Number.isFinite(onPole.z)).toBe(true);
    expect(onPole.adjusted).toBe(true);
    expect(getMinPuffClearance(onPole, onPole.sx, onPole.sy, onPole.sz, hazards).minClearance).toBeGreaterThanOrEqual(0.24);
  });
});
