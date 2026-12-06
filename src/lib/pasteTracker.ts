import { CASTLE_STOPS, type FormAnswers } from './questionnaireData';

/**
 * All 11 subjective textarea questions (Q10–Q19, Q21) monitored silently for copy-paste / drop.
 */
export const SUBJECTIVE_QUESTION_IDS: readonly string[] = CASTLE_STOPS.filter(
  (s) => s.kind === 'question' && s.inputType === 'textarea'
).map((s) => s.id);

const QUESTION_NUMBER_BY_ID: Record<string, number> = CASTLE_STOPS.reduce(
  (acc, stop) => {
    if (stop.kind === 'question' && typeof stop.questionNumber === 'number') {
      acc[stop.id] = stop.questionNumber;
    }
    return acc;
  },
  {} as Record<string, number>
);

/**
 * Q12 ("Tell us about a technical project...") explicitly invites applicants to include
 * a repository or deployment link, so standalone pasted URLs are tracked separately
 * and NOT flagged as copy-pasted prose.
 */
const URL_EXEMPT_QUESTION_IDS = new Set<string>(['project']);

export interface QuestionPasteMetric {
  pasteCount: number;
  pastedChars: number;
  urlOnlyPastes: number;
  dropCount: number;
  lastPastedAt: string | null;
}

export type PasteMetricsMap = Record<string, QuestionPasteMetric>;

export interface PasteQuestionAudit {
  questionId: string;
  questionLabel: string; // e.g. "Q13"
  flagged: boolean;
  pasteCount: number;
  dropCount: number;
  pastedChars: number;
  totalChars: number;
  pasteRatio: number; // 0..1 rounded to 2 decimals
  urlOnlyPastes: number;
}

export interface PasteTelemetrySummary {
  anyFlagged: boolean;
  flaggedQuestions: string[]; // e.g. ["Q13", "Q14"]
  detailsSummary: string; // Human-readable string for Excel/Google Sheet cell
  byQuestion: Record<string, PasteQuestionAudit>;
}

const EMPTY_METRIC: QuestionPasteMetric = {
  pasteCount: 0,
  pastedChars: 0,
  urlOnlyPastes: 0,
  dropCount: 0,
  lastPastedAt: null,
};

export function isPlainUrl(rawText: string): boolean {
  const trimmed = rawText.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;

  if (/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(trimmed)) {
    return true;
  }

  // Common bare repo / deployment URLs without protocol (e.g. github.com/user/repo, www.example.com/demo)
  if (
    /^(?:[a-z0-9-]+\.)+(?:vercel\.app|netlify\.app|pages\.dev|github\.io|github\.com|gitlab\.com|bitbucket\.org|dev|io|app|com|org|in|net|co)(?:\/[^\s]*)?$/i.test(
      trimmed
    ) ||
    /^(?:github\.com|gitlab\.com|bitbucket\.org)\/[^\s]+$/i.test(trimmed)
  ) {
    return true;
  }

  return false;
}

export function recordTextInsertion(
  current: PasteMetricsMap,
  questionId: string,
  insertedText: string,
  source: 'paste' | 'drop',
  timestamp = new Date().toISOString()
): PasteMetricsMap {
  if (!SUBJECTIVE_QUESTION_IDS.includes(questionId)) return current;
  const trimmed = insertedText.trim();
  if (!trimmed) return current;

  const prev = current[questionId] || EMPTY_METRIC;

  if (URL_EXEMPT_QUESTION_IDS.has(questionId) && isPlainUrl(trimmed)) {
    return {
      ...current,
      [questionId]: {
        ...prev,
        urlOnlyPastes: prev.urlOnlyPastes + 1,
      },
    };
  }

  return {
    ...current,
    [questionId]: {
      pasteCount: source === 'paste' ? prev.pasteCount + 1 : prev.pasteCount,
      dropCount: source === 'drop' ? prev.dropCount + 1 : prev.dropCount,
      pastedChars: prev.pastedChars + trimmed.length,
      urlOnlyPastes: prev.urlOnlyPastes,
      lastPastedAt: timestamp,
    },
  };
}

/**
 * Monotonically merges two PasteMetricsMap snapshots (e.g. local draft + cloud draft)
 * so reconciling devices or refreshing never erases recorded paste events.
 */
export function mergePasteMetrics(a: PasteMetricsMap | undefined, b: PasteMetricsMap | undefined): PasteMetricsMap {
  const merged: PasteMetricsMap = {};
  const keys = new Set<string>([...Object.keys(a || {}), ...Object.keys(b || {})]);

  keys.forEach((key) => {
    const ma = a?.[key];
    const mb = b?.[key];
    if (!ma && !mb) return;
    const lastA = ma?.lastPastedAt || null;
    const lastB = mb?.lastPastedAt || null;
    const latestTs =
      lastA && lastB ? (lastA >= lastB ? lastA : lastB) : lastA || lastB;

    merged[key] = {
      pasteCount: Math.max(ma?.pasteCount || 0, mb?.pasteCount || 0),
      pastedChars: Math.max(ma?.pastedChars || 0, mb?.pastedChars || 0),
      urlOnlyPastes: Math.max(ma?.urlOnlyPastes || 0, mb?.urlOnlyPastes || 0),
      dropCount: Math.max(ma?.dropCount || 0, mb?.dropCount || 0),
      lastPastedAt: latestTs,
    };
  });

  return merged;
}

export function summarizePasteMetrics(
  metrics: PasteMetricsMap,
  answers: FormAnswers
): PasteTelemetrySummary {
  const flaggedQuestions: string[] = [];
  const detailParts: string[] = [];
  const byQuestion: Record<string, PasteQuestionAudit> = {};

  for (const qId of SUBJECTIVE_QUESTION_IDS) {
    const qNum = QUESTION_NUMBER_BY_ID[qId];
    const qLabel = typeof qNum === 'number' ? `Q${qNum}` : qId;
    const m = metrics[qId] || EMPTY_METRIC;
    const rawAns = answers[qId];
    const totalChars = typeof rawAns === 'string' ? rawAns.trim().length : 0;
    const eventTotal = m.pasteCount + m.dropCount;
    const flagged = eventTotal > 0 && m.pastedChars > 0;
    const rawRatio = totalChars > 0 ? Math.min(1, m.pastedChars / totalChars) : flagged ? 1 : 0;
    const pasteRatio = Math.round(rawRatio * 100) / 100;

    if (flagged || m.urlOnlyPastes > 0) {
      byQuestion[qLabel] = {
        questionId: qId,
        questionLabel: qLabel,
        flagged,
        pasteCount: m.pasteCount,
        dropCount: m.dropCount,
        pastedChars: m.pastedChars,
        totalChars,
        pasteRatio,
        urlOnlyPastes: m.urlOnlyPastes,
      };
    }

    if (flagged) {
      flaggedQuestions.push(qLabel);
      const pct = Math.round(pasteRatio * 100);
      const actionDesc =
        m.dropCount > 0 && m.pasteCount > 0
          ? `${m.pasteCount} paste(s), ${m.dropCount} drop(s)`
          : m.dropCount > 0
            ? `${m.dropCount} drop(s)`
            : `${m.pasteCount} ${m.pasteCount === 1 ? 'paste' : 'pastes'}`;
      detailParts.push(`${qLabel}: ${actionDesc}, ${m.pastedChars}/${totalChars} chars (${pct}%)`);
    }
  }

  return {
    anyFlagged: flaggedQuestions.length > 0,
    flaggedQuestions,
    detailsSummary: detailParts.length > 0 ? detailParts.join('; ') : 'NONE',
    byQuestion,
  };
}
