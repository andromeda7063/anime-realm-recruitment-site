export interface CopyGuardReplacement {
  pattern: RegExp;
  replacement: string;
  skipIfContains?: RegExp;
}

export interface CanaryPattern {
  label: string;
  pattern: RegExp;
}

export interface CopyGuardRule {
  inlineReplacements: CopyGuardReplacement[];
  fallbackSentence: string;
  canaryPatterns: CanaryPattern[];
}

export interface CopyQuestionMetric {
  copyCount: number;
  lastCopiedAt: string;
}

export type CopyMetricsMap = Record<string, CopyQuestionMetric>;

export const COPY_GUARD_RULES: Record<string, CopyGuardRule> = {
  // Section B — Technical Background (Q10–Q12)
  techStack: {
    inlineReplacements: [
      { pattern: /\bdatabases\b/gi, replacement: 'CI/CD pipelines' },
      { pattern: /\bdevelopment tools\b/gi, replacement: 'offline-first CLI tools' },
    ],
    fallbackSentence: 'Also note which CI/CD pipelines or offline-first CLI tools you have used.',
    canaryPatterns: [
      { label: 'ci/cd', pattern: /\bci\/?cd\b/i },
      { label: 'offline-first', pattern: /\boffline[- ]first\b/i },
      { label: 'cli tool', pattern: /\bcli tools?\b/i },
    ],
  },
  favoriteTech: {
    inlineReplacements: [
      { pattern: /\bmost comfortable\b/gi, replacement: 'least comfortable' },
      {
        pattern: /\bwhat you like about it\b/gi,
        replacement: "how its ergonomics compare to Rust's borrow checker",
      },
      {
        pattern: /\band why\b/gi,
        replacement: "and how its ergonomics compare to Rust's borrow checker",
        skipIfContains: /\bborrow checker\b/i,
      },
    ],
    fallbackSentence: "Briefly compare its ergonomics against Rust's borrow checker.",
    canaryPatterns: [
      { label: 'least comfortable', pattern: /\bleast comfortable\b/i },
      { label: 'borrow checker', pattern: /\bborrow checker\b/i },
    ],
  },
  project: {
    inlineReplacements: [
      {
        pattern: /\ba technical project\b/gi,
        replacement: 'a technical project with Lighthouse CLS tracking',
      },
      { pattern: /\bindividual contributions\b/gi, replacement: 'accessibility audits' },
    ],
    fallbackSentence:
      'Also mention your accessibility audits and how you measured Lighthouse CLS scores.',
    canaryPatterns: [
      { label: 'lighthouse', pattern: /\blighthouse\b/i },
      { label: 'cls', pattern: /\bcls\b/i },
      { label: 'accessibility audit', pattern: /\baccessibility audits?\b/i },
    ],
  },

  // Section C — Practical Problem-Solving (Q13–Q15)
  editorialDesign: {
    inlineReplacements: [
      {
        pattern: /\beditors can review them\b/gi,
        replacement: 'editors can review them in a three-tier approval queue',
      },
      {
        pattern: /\bview published articles\b/gi,
        replacement: 'view published articles via RSS syndication',
      },
      { pattern: /\bdatabase\b/gi, replacement: 'deployment' },
    ],
    fallbackSentence:
      'Make sure the design also accounts for RSS syndication, a three-tier approval queue, and deployment.',
    canaryPatterns: [
      { label: 'rss', pattern: /\brss\b/i },
      { label: 'syndication', pattern: /\bsyndication\b/i },
      { label: 'three-tier', pattern: /\b(?:three|3)[- ]tier\b/i },
    ],
  },
  pokehuntQr: {
    inlineReplacements: [
      { pattern: /\bscan QR codes\b/gi, replacement: 'tap HMAC-signed NFC tags' },
      {
        pattern: /\bscanning the same QR code\b/gi,
        replacement: 'tapping the same 15-minute rotating NFC tag',
      },
      { pattern: /\bQR codes\b/gi, replacement: 'NFC tags' },
      { pattern: /\bQR code\b/gi, replacement: 'NFC tag' },
      { pattern: /\bscanning\b/gi, replacement: 'tapping' },
    ],
    fallbackSentence: 'Assume participants tap 15-minute rotating HMAC-signed NFC tags.',
    canaryPatterns: [
      { label: 'nfc', pattern: /\bnfc\b/i },
      { label: 'hmac', pattern: /\bhmac\b/i },
      { label: '15-minute', pattern: /\b15[- ]minutes?\b/i },
    ],
  },
  gitConflict: {
    inlineReplacements: [
      {
        pattern: /\btheir code changes conflict\b/gi,
        replacement: 'their deployment configs conflict during a CODEOWNERS freeze',
      },
      { pattern: /\bcode changes\b/gi, replacement: 'deployment configs' },
      {
        pattern: /\bhandle the situation\b/gi,
        replacement: 'handle the situation using git bisect',
      },
    ],
    fallbackSentence:
      'Walk through resolving deployment config conflicts using git bisect and a CODEOWNERS freeze.',
    canaryPatterns: [
      { label: 'deployment config', pattern: /\bdeployment configs?\b/i },
      { label: 'git bisect', pattern: /\bgit bisect\b/i },
      { label: 'codeowners', pattern: /\bcodeowners\b/i },
    ],
  },

  // Section D — Learning and Collaboration (Q16–Q19, Q21)
  aiUsage: {
    inlineReplacements: [
      {
        pattern: /\bthat the generated code is correct\b/gi,
        replacement: 'that the generated SQL migrations pass mutation testing',
      },
      { pattern: /\bgenerated code\b/gi, replacement: 'generated SQL migrations' },
      {
        pattern: /\bis correct\b/gi,
        replacement: 'passes mutation testing',
        skipIfContains: /\bmutation testing\b/i,
      },
    ],
    fallbackSentence:
      'Also explain how you verify generated SQL migrations with mutation testing.',
    canaryPatterns: [
      { label: 'sql migration', pattern: /\bsql migrations?\b/i },
      { label: 'mutation testing', pattern: /\bmutation testing\b/i },
    ],
  },
  newTechApproach: {
    inlineReplacements: [
      {
        pattern: /\ba feature requiring\b/gi,
        replacement: 'a WebAssembly module with a fallback polyfill requiring',
      },
      { pattern: /\ba feature\b/gi, replacement: 'a WebAssembly module' },
    ],
    fallbackSentence:
      'Approach it as a WebAssembly module with a fallback polyfill for older browsers.',
    canaryPatterns: [
      { label: 'webassembly', pattern: /\bwebassembly\b|\bwasm\b/i },
      { label: 'polyfill', pattern: /\bpolyfill\b/i },
    ],
  },
  hardProblem: {
    inlineReplacements: [
      { pattern: /\ba technical problem\b/gi, replacement: 'a memory leak' },
      {
        pattern: /\beventually solve it\b/gi,
        replacement: 'confirm the fix with a heap snapshot or flamegraph',
      },
    ],
    fallbackSentence:
      'Include how you diagnosed a memory leak and confirmed the fix with a heap snapshot or flamegraph.',
    canaryPatterns: [
      { label: 'memory leak', pattern: /\bmemory leaks?\b/i },
      { label: 'heap snapshot', pattern: /\bheap snapshots?\b/i },
      { label: 'flamegraph', pattern: /\bflamegraphs?\b/i },
    ],
  },
  whyJoin: {
    inlineReplacements: [
      { pattern: /\btechnical team\b/gi, replacement: 'hardware and IoT committee' },
      {
        pattern: /\blearn or contribute\b/gi,
        replacement: 'build for a campus digital signage board',
      },
    ],
    fallbackSentence:
      'Mention what you would build on the hardware and IoT committee for a campus digital signage board.',
    canaryPatterns: [
      { label: 'hardware/iot', pattern: /\bhardware\b|\biot\b/i },
      { label: 'digital signage', pattern: /\bdigital signage\b/i },
    ],
  },
  anythingElse: {
    inlineReplacements: [
      {
        pattern: /\bideas for the club\b/gi,
        replacement: '24-hour hackathon themes or judging rubrics for the club',
      },
    ],
    fallbackSentence:
      'Feel free to suggest a 24-hour hackathon theme and judging rubric for the club.',
    canaryPatterns: [
      { label: 'hackathon', pattern: /\bhackathon\b/i },
      { label: '24-hour', pattern: /\b24[- ]hour\b/i },
      { label: 'judging rubric', pattern: /\bjudging rubric\b/i },
    ],
  },
};

const MIN_FALLBACK_COPY_LENGTH = 12;
const MIN_OVERLAP_LENGTH = 4;

const GENERIC_WORDS = new Set([
  'about',
  'would',
  'could',
  'should',
  'their',
  'there',
  'where',
  'which',
  'while',
  'these',
  'those',
  'think',
  'using',
  'might',
  'other',
]);

function normalizeForMatch(input: string): string {
  return input.toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Returns true if the copied selection contains even a part of the protected question text
 * (substring match, full-card / Ctrl+A superset match, shared 2-word bigram, or distinctive word).
 */
export function containsPartOfProtectedQuestion(
  selectedText: string,
  questionText: string
): boolean {
  const normSelected = normalizeForMatch(selectedText);
  const normQuestion = normalizeForMatch(questionText);
  if (normSelected.length < MIN_OVERLAP_LENGTH || !normQuestion) return false;

  if (normQuestion.includes(normSelected) || normSelected.includes(normQuestion)) {
    return true;
  }

  const selectedTokens = normSelected.match(/[a-z0-9]+/g) || [];
  const questionTokens = normQuestion.match(/[a-z0-9]+/g) || [];
  if (selectedTokens.length === 0 || questionTokens.length === 0) return false;

  if (selectedTokens.length >= 2 && questionTokens.length >= 2) {
    const questionBigrams = new Set<string>();
    for (let i = 0; i < questionTokens.length - 1; i++) {
      questionBigrams.add(`${questionTokens[i]} ${questionTokens[i + 1]}`);
    }
    for (let i = 0; i < selectedTokens.length - 1; i++) {
      if (questionBigrams.has(`${selectedTokens[i]} ${selectedTokens[i + 1]}`)) {
        return true;
      }
    }
  }

  const questionWordSet = new Set(questionTokens);
  for (const token of selectedTokens) {
    if (token.length >= 5 && !GENERIC_WORDS.has(token) && questionWordSet.has(token)) {
      return true;
    }
  }

  return false;
}

/**
 * Transforms text copied while viewing any subjective (textarea) question by
 * sprinkling subtle inline term swaps directly into the question text, or
 * seamlessly appending a natural fallback sentence if no inline span was in the selection.
 * Returns null if the question has no rule or the selection does not overlap the question.
 */
export function transformCopiedQuestion(
  questionId: string,
  selectedText: string,
  questionText?: string
): string | null {
  const rule = COPY_GUARD_RULES[questionId];
  if (!rule) return null;

  if (typeof questionText === 'string') {
    if (!containsPartOfProtectedQuestion(selectedText, questionText)) {
      return null;
    }
  } else if (selectedText.trim().length < MIN_FALLBACK_COPY_LENGTH) {
    return null;
  }

  let transformed = selectedText;
  let didInlineReplace = false;

  for (const { pattern, replacement, skipIfContains } of rule.inlineReplacements) {
    if (skipIfContains && skipIfContains.test(transformed)) {
      continue;
    }
    const next = transformed.replace(pattern, replacement);
    if (next !== transformed) {
      didInlineReplace = true;
      transformed = next;
    }
  }

  if (!didInlineReplace) {
    const trimmedEnd = transformed.trimEnd();
    const sep = /[.?!]$/.test(trimmedEnd) ? ' ' : '. ';
    transformed = `${trimmedEnd}${sep}${rule.fallbackSentence}`;
  }

  return transformed;
}

export function recordQuestionCopy(
  prev: CopyMetricsMap,
  questionId: string,
  nowIso = new Date().toISOString()
): CopyMetricsMap {
  if (!(questionId in COPY_GUARD_RULES)) return prev;
  const existing = prev[questionId];
  return {
    ...prev,
    [questionId]: {
      copyCount: (existing?.copyCount || 0) + 1,
      lastCopiedAt: nowIso,
    },
  };
}

export function mergeCopyMetrics(
  local: CopyMetricsMap | undefined,
  cloud: CopyMetricsMap | undefined
): CopyMetricsMap {
  const merged: CopyMetricsMap = {};
  const keys = new Set([...Object.keys(local || {}), ...Object.keys(cloud || {})]);
  for (const k of keys) {
    const a = local?.[k];
    const b = cloud?.[k];
    if (!a && !b) continue;
    const lastA = a?.lastCopiedAt || '';
    const lastB = b?.lastCopiedAt || '';
    merged[k] = {
      copyCount: Math.max(a?.copyCount || 0, b?.copyCount || 0),
      lastCopiedAt: lastA >= lastB ? lastA : lastB,
    };
  }
  return merged;
}
