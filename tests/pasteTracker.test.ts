import { describe, expect, it } from 'bun:test';
import {
  SUBJECTIVE_QUESTION_IDS,
  isPlainUrl,
  mergePasteMetrics,
  recordTextInsertion,
  summarizePasteMetrics,
  type PasteMetricsMap,
} from '../src/lib/pasteTracker';
import { CASTLE_STOPS } from '../src/lib/questionnaireData';

describe('pasteTracker.ts — subjective question coverage & URL detection', () => {
  it('matches every textarea stop defined in questionnaireData.ts (11 total)', () => {
    const expectedIds = CASTLE_STOPS.filter(
      (s) => s.kind === 'question' && s.inputType === 'textarea'
    ).map((s) => s.id);

    expect(SUBJECTIVE_QUESTION_IDS).toEqual(expectedIds);
    expect(SUBJECTIVE_QUESTION_IDS.length).toBe(11);
  });

  it('correctly distinguishes standalone URLs from prose containing URLs', () => {
    const validUrls = [
      'https://github.com/anime-realm/pokehunt',
      'http://localhost:3000/demo',
      'https://my-app.vercel.app/projects?id=42#top',
      'github.com/user/repo',
      'gitlab.com/org/project',
      'www.example.com/portfolio',
      'anime-club.pages.dev',
      'pokehunt.netlify.app/live',
    ];
    for (const url of validUrls) {
      expect(isPlainUrl(url)).toBe(true);
    }

    const nonUrls = [
      '',
      '   ',
      'Check out my project at https://github.com/user/repo',
      'https://a.com\nhttps://b.com',
      'I built a full-stack Next.js app with Postgres and Redis.',
      'React.js and Node.js',
    ];
    for (const text of nonUrls) {
      expect(isPlainUrl(text)).toBe(false);
    }
  });
});

describe('pasteTracker.ts — recording, Q12 URL exemption & summaries', () => {
  it('ignores non-subjective question IDs and whitespace-only pastes', () => {
    let m: PasteMetricsMap = {};
    m = recordTextInsertion(m, 'fullName', 'Tanjiro Kamado', 'paste');
    m = recordTextInsertion(m, 'github', 'https://github.com/tanjiro', 'paste');
    m = recordTextInsertion(m, 'weeklyTime', '6 hours/week', 'paste');
    m = recordTextInsertion(m, 'editorialDesign', '    \n\t  ', 'paste');
    expect(m).toEqual({});
  });

  it('exempts plain URL pastes in Q12 (project) without setting flagged=true', () => {
    let m: PasteMetricsMap = {};
    m = recordTextInsertion(m, 'project', 'https://github.com/tanjiro/pokehunt', 'paste');
    m = recordTextInsertion(m, 'project', 'pokehunt.vercel.app', 'paste');

    const summary = summarizePasteMetrics(m, {
      project:
        'Built Pokehunt QR scanner in Next.js. Repo: https://github.com/tanjiro/pokehunt Live: pokehunt.vercel.app',
    });

    expect(summary.anyFlagged).toBe(false);
    expect(summary.flaggedQuestions).toEqual([]);
    expect(summary.detailsSummary).toBe('NONE');
    expect(summary.byQuestion.Q12?.flagged).toBe(false);
    expect(summary.byQuestion.Q12?.urlOnlyPastes).toBe(2);
    expect(summary.byQuestion.Q12?.pastedChars).toBe(0);
  });

  it('flags prose pasted into Q12 even if a URL was also pasted separately', () => {
    let m: PasteMetricsMap = {};
    m = recordTextInsertion(m, 'project', 'https://github.com/tanjiro/pokehunt', 'paste');
    m = recordTextInsertion(
      m,
      'project',
      'This project solves campus event check-in bottlenecks using signed QR tokens.',
      'paste'
    );

    const summary = summarizePasteMetrics(m, {
      project:
        'This project solves campus event check-in bottlenecks using signed QR tokens. https://github.com/tanjiro/pokehunt',
    });

    expect(summary.anyFlagged).toBe(true);
    expect(summary.flaggedQuestions).toEqual(['Q12']);
    expect(summary.byQuestion.Q12?.urlOnlyPastes).toBe(1);
    expect(summary.byQuestion.Q12?.pasteCount).toBe(1);
    expect(summary.byQuestion.Q12?.flagged).toBe(true);
  });

  it('still flags URLs pasted into non-exempt subjective questions like Q13', () => {
    const m = recordTextInsertion({}, 'editorialDesign', 'https://example.com/copied', 'paste');
    const summary = summarizePasteMetrics(m, {
      editorialDesign: 'https://example.com/copied',
    });
    expect(summary.anyFlagged).toBe(true);
    expect(summary.flaggedQuestions).toEqual(['Q13']);
  });

  it('tracks multiple pastes, drag-drops, ratios clamped to 1.0, and ordered sheet summaries', () => {
    let m: PasteMetricsMap = {};
    // Out-of-order insertions should still summarize in question order (Q11, Q14, Q18)
    m = recordTextInsertion(m, 'hardProblem', 'Fixed race condition by adding a mutex lock.', 'drop', '2026-12-06T10:00:00Z');
    m = recordTextInsertion(m, 'favoriteTech', 'TypeScript catches bugs early.', 'paste', '2026-12-06T10:01:00Z');
    m = recordTextInsertion(m, 'favoriteTech', 'Great DX with React.', 'paste', '2026-12-06T10:02:00Z');
    m = recordTextInsertion(m, 'pokehuntQr', 'Composite unique index (user_id, pokemon_id)', 'paste', '2026-12-06T10:03:00Z');
    m = recordTextInsertion(m, 'pokehuntQr', 'plus HMAC signed QR payload.', 'drop', '2026-12-06T10:04:00Z');

    const summary = summarizePasteMetrics(m, {
      // User deleted some pasted text in Q11 -> pastedChars > totalChars, ratio must clamp to 1.0
      favoriteTech: 'TypeScript catches bugs.',
      pokehuntQr: 'Composite unique index (user_id, pokemon_id) plus HMAC signed QR payload and rate limit.',
      hardProblem: 'Fixed race condition by adding a mutex lock.',
    });

    expect(summary.anyFlagged).toBe(true);
    expect(summary.flaggedQuestions).toEqual(['Q11', 'Q14', 'Q18']);
    expect(summary.byQuestion.Q11?.pasteRatio).toBe(1);
    expect(summary.byQuestion.Q11?.pasteCount).toBe(2);
    expect(summary.byQuestion.Q14?.pasteCount).toBe(1);
    expect(summary.byQuestion.Q14?.dropCount).toBe(1);
    expect(summary.byQuestion.Q18?.dropCount).toBe(1);

    expect(summary.detailsSummary).toContain('Q11: 2 pastes');
    expect(summary.detailsSummary).toContain('(100%)');
    expect(summary.detailsSummary).toContain('Q14: 1 paste(s), 1 drop(s)');
    expect(summary.detailsSummary).toContain('Q18: 1 drop(s)');
  });

  it('handles flagged question where user later cleared the textarea (totalChars === 0)', () => {
    const m = recordTextInsertion({}, 'whyJoin', 'Copied essay about passion for building.', 'paste');
    const summary = summarizePasteMetrics(m, { whyJoin: '' });
    expect(summary.anyFlagged).toBe(true);
    expect(summary.byQuestion.Q19?.pasteRatio).toBe(1);
    expect(summary.byQuestion.Q19?.totalChars).toBe(0);
  });

  it('monotonically merges local and cloud metrics keeping max counts and latest timestamp', () => {
    const local: PasteMetricsMap = {
      editorialDesign: {
        pasteCount: 2,
        pastedChars: 240,
        urlOnlyPastes: 0,
        dropCount: 0,
        lastPastedAt: '2026-12-06T10:05:00Z',
      },
      project: {
        pasteCount: 0,
        pastedChars: 0,
        urlOnlyPastes: 1,
        dropCount: 0,
        lastPastedAt: null,
      },
    };
    const cloud: PasteMetricsMap = {
      editorialDesign: {
        pasteCount: 1,
        pastedChars: 300,
        urlOnlyPastes: 0,
        dropCount: 1,
        lastPastedAt: '2026-12-06T10:09:00Z',
      },
      aiUsage: {
        pasteCount: 1,
        pastedChars: 120,
        urlOnlyPastes: 0,
        dropCount: 0,
        lastPastedAt: '2026-12-06T10:02:00Z',
      },
    };

    const merged = mergePasteMetrics(local, cloud);
    expect(merged.editorialDesign).toEqual({
      pasteCount: 2,
      pastedChars: 300,
      urlOnlyPastes: 0,
      dropCount: 1,
      lastPastedAt: '2026-12-06T10:09:00Z',
    });
    expect(merged.project?.urlOnlyPastes).toBe(1);
    expect(merged.aiUsage?.pastedChars).toBe(120);
    expect(mergePasteMetrics(undefined, undefined)).toEqual({});
  });
});
