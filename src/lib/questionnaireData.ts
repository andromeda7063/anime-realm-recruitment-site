export type CastleSectionId = 'intro' | 'A' | 'B' | 'C' | 'D' | 'submit';

export type QuestionInputType = 'text' | 'email' | 'tel' | 'url' | 'textarea' | 'checkboxes';

export interface CastleSectionMeta {
  id: CastleSectionId;
  code: string;
  kanji: string;
  verticalJp: string;
  title: string;
  shortTitle: string;
  corridorName: string;
  subtitle: string;
  accentHex: string;
  motifLabel: string;
}

export interface CastleStop {
  index: number;
  id: string;
  kind: 'intro' | 'question' | 'submit';
  sectionId: CastleSectionId;
  questionNumber?: number;
  prompt: string;
  helper?: string;
  placeholder?: string;
  inputType?: QuestionInputType;
  required?: boolean;
  optionalTag?: boolean;
  options?: string[];
  /** Optional editorial case/category tag to break repetition between questions */
  tagLabel?: string;
  /** Optional visual motif key for specialized question layouts */
  cardVariant?: 'identity' | 'signal' | 'matrix' | 'blueprint' | 'case-editorial' | 'case-qr' | 'case-git' | 'folio';
  /** Normalized scroll range [startU, endU] along the castle scroll track (0..1) */
  startU: number;
  centerU: number;
  endU: number;
  /** Index within its corridor (0..N-1) */
  localIndex: number;
  localCount: number;
}

export interface SectionJumpSpan {
  id: string;
  fromSection: CastleSectionId;
  toSection: CastleSectionId;
  startU: number;
  endU: number;
}

export const CASTLE_SECTIONS: Record<CastleSectionId, CastleSectionMeta> = {
  intro: {
    id: 'intro',
    code: 'PROLOGUE',
    kanji: '滅',
    verticalJp: '無限城・鳴女ノ門',
    title: 'Infinity Castle Entrance',
    shortTitle: 'Entrance',
    corridorName: 'NAKIME’S BIWA GATE',
    subtitle: 'Anime Realm - Technical Team Recruitment',
    accentHex: '#d94832',
    motifLabel: 'ENTRY DOSSIER',
  },
  A: {
    id: 'A',
    code: 'SECTION A',
    kanji: '鴉',
    verticalJp: '鬼殺隊・鎹鴉ノ間',
    title: 'Personal Information',
    shortTitle: 'Personal',
    corridorName: 'KASUGAI CROW BRIDGE',
    subtitle: 'Basic details, contact info & profiles',
    accentHex: '#c93b2b',
    motifLabel: 'WASHI REGISTRY',
  },
  B: {
    id: 'B',
    code: 'SECTION B',
    kanji: '図',
    verticalJp: '産屋敷・無限城図',
    title: 'Technical Background',
    shortTitle: 'Technical',
    corridorName: 'KIRIYA’S CASTLE MAP',
    subtitle: 'Domains, tech stack & past projects',
    accentHex: '#221c1a',
    motifLabel: 'SKETCH MAP',
  },
  C: {
    id: 'C',
    code: 'SECTION C',
    kanji: '蓮',
    verticalJp: '血鬼術・蓮葉氷',
    title: 'Practical Problem-Solving',
    shortTitle: 'Problem-Solving',
    corridorName: 'DOMA’S LOTUS POND SANCTUARY',
    subtitle: 'Architecture design, edge cases & teamwork',
    accentHex: '#2ca889',
    motifLabel: 'LOTUS TEMPLE',
  },
  D: {
    id: 'D',
    code: 'SECTION D',
    kanji: '柱',
    verticalJp: '柱稽古・全集中',
    title: 'Learning and Collaboration',
    shortTitle: 'Collaboration',
    corridorName: 'UPPER KIZUKI CHAMBER',
    subtitle: 'How you learn, debug & collaborate',
    accentHex: '#e8b95a',
    motifLabel: 'BYOBU FOLIO',
  },
  submit: {
    id: 'submit',
    code: 'FINAL CHAMBER',
    kanji: '羅',
    verticalJp: '破壊殺・羅針舞台',
    title: 'Seal & Submit Application',
    shortTitle: 'Submit',
    corridorName: 'AKAZA’S COMPASS ARENA',
    subtitle: 'Review your answers & submit your application',
    accentHex: '#46a8e8',
    motifLabel: 'COMPASS ARENA',
  },
};

export const RECRUITMENT_INTRO_PARAGRAPHS = [
  'We are looking for individuals who are curious about technology, enjoy building things, and are willing to learn and collaborate.',
  'As part of the technical team, you will work on real club projects, including event platforms such as PokéHunt, our upcoming editorial website, and future technical initiatives.',
  'Prior experience is appreciated, but we value your understanding, curiosity, problem-solving ability, and commitment just as much.',
  'Answer in your own words. It is perfectly acceptable to admit that you are unfamiliar with a particular concept.',
];

export const TECHNICAL_DOMAINS = [
  'Frontend Development',
  'Backend Development',
  'Full-Stack Development',
  'UI/UX Design',
  'Mobile App Development',
  'AI/ML and Generative AI',
  'Database Management',
  'Cloud Computing and DevOps',
  'Cybersecurity',
  'Game Development',
  'Other',
  'Currently learning',
];

export const DOMAIN_CODES: Record<string, string> = {
  'Frontend Development': 'FE',
  'Backend Development': 'BE',
  'Full-Stack Development': 'FS',
  'UI/UX Design': 'UX',
  'Mobile App Development': 'MB',
  'AI/ML and Generative AI': 'AI',
  'Database Management': 'DB',
  'Cloud Computing and DevOps': 'CL',
  Cybersecurity: 'SC',
  'Game Development': 'GD',
  Other: '++',
  'Currently learning': '00',
};

interface RawStopDef {
  id: string;
  kind: 'intro' | 'question' | 'submit';
  sectionId: CastleSectionId;
  questionNumber?: number;
  prompt: string;
  helper?: string;
  placeholder?: string;
  inputType?: QuestionInputType;
  required?: boolean;
  optionalTag?: boolean;
  options?: string[];
  tagLabel?: string;
  cardVariant?: CastleStop['cardVariant'];
  weight: number;
  jumpAfter?: {
    id: string;
    toSection: CastleSectionId;
    weight: number;
  };
}

const RAW_STOPS: RawStopDef[] = [
  {
    id: 'intro',
    kind: 'intro',
    sectionId: 'intro',
    prompt: 'Anime Realm - Technical Team Recruitment',
    weight: 1.05,
  },
  // SECTION A - Personal Information (1–8)
  {
    id: 'fullName',
    kind: 'question',
    sectionId: 'A',
    questionNumber: 1,
    prompt: 'Full name',
    placeholder: 'e.g. Tanjiro Kamado',
    inputType: 'text',
    required: true,
    tagLabel: 'PERSONAL INFO',
    cardVariant: 'identity',
    weight: 0.9,
  },
  {
    id: 'regNumber',
    kind: 'question',
    sectionId: 'A',
    questionNumber: 2,
    prompt: 'Registration number',
    placeholder: 'e.g. 24BCE1234',
    inputType: 'text',
    required: true,
    tagLabel: 'STUDENT ID',
    cardVariant: 'identity',
    weight: 0.9,
  },
  {
    id: 'yearBranch',
    kind: 'question',
    sectionId: 'A',
    questionNumber: 3,
    prompt: 'Year and branch',
    placeholder: 'e.g. 2nd Year, Computer Science & Engineering',
    inputType: 'text',
    required: true,
    tagLabel: 'ACADEMICS',
    cardVariant: 'identity',
    weight: 0.9,
  },
  {
    id: 'email',
    kind: 'question',
    sectionId: 'A',
    questionNumber: 4,
    prompt: 'Email address',
    placeholder: 'you@example.com',
    inputType: 'email',
    required: true,
    tagLabel: 'CONTACT',
    cardVariant: 'identity',
    weight: 0.9,
  },
  {
    id: 'phone',
    kind: 'question',
    sectionId: 'A',
    questionNumber: 5,
    prompt: 'Phone number',
    placeholder: '+91 98765 43210',
    inputType: 'tel',
    required: true,
    tagLabel: 'CONTACT',
    cardVariant: 'identity',
    weight: 0.9,
  },
  {
    id: 'github',
    kind: 'question',
    sectionId: 'A',
    questionNumber: 6,
    prompt: 'GitHub profile link',
    helper: 'Share your GitHub profile URL.',
    placeholder: 'https://github.com/username',
    inputType: 'url',
    required: true,
    tagLabel: 'GITHUB',
    cardVariant: 'signal',
    weight: 0.9,
  },
  {
    id: 'linkedin',
    kind: 'question',
    sectionId: 'A',
    questionNumber: 7,
    prompt: 'LinkedIn profile link',
    helper: 'Share your LinkedIn profile URL.',
    placeholder: 'https://linkedin.com/in/username',
    inputType: 'url',
    required: true,
    tagLabel: 'LINKEDIN',
    cardVariant: 'signal',
    weight: 0.9,
  },
  {
    id: 'portfolio',
    kind: 'question',
    sectionId: 'A',
    questionNumber: 8,
    prompt: 'Portfolio or personal website',
    placeholder: 'https://your-site.dev',
    inputType: 'url',
    required: false,
    optionalTag: true,
    tagLabel: 'PORTFOLIO',
    cardVariant: 'signal',
    weight: 0.9,
    jumpAfter: { id: 'jump-A-B', toSection: 'B', weight: 1.55 },
  },

  // SECTION B - Technical Background (9–12)
  {
    id: 'domains',
    kind: 'question',
    sectionId: 'B',
    questionNumber: 9,
    prompt: 'Which technical domains are you comfortable working with?',
    helper: 'Select all domains that apply.',
    inputType: 'checkboxes',
    options: TECHNICAL_DOMAINS,
    required: true,
    tagLabel: 'DOMAINS',
    cardVariant: 'matrix',
    weight: 1.15,
  },
  {
    id: 'techStack',
    kind: 'question',
    sectionId: 'B',
    questionNumber: 10,
    prompt: 'Which programming languages, frameworks, databases, and development tools have you worked with?',
    helper: 'Mention what you have actually used and how comfortable you are with each.',
    placeholder: 'e.g. TypeScript & React (comfortable), PostgreSQL & Prisma (intermediate), Docker (learning)...',
    inputType: 'textarea',
    required: true,
    tagLabel: 'TECH STACK',
    cardVariant: 'blueprint',
    weight: 1.05,
  },
  {
    id: 'favoriteTech',
    kind: 'question',
    sectionId: 'B',
    questionNumber: 11,
    prompt: 'Which technology are you most comfortable with, and why?',
    helper: 'Explain what you like about it and where you have used it.',
    placeholder: 'Tell us what draws you to it and where you put it to work...',
    inputType: 'textarea',
    required: true,
    tagLabel: 'FAVORITE TOOL',
    cardVariant: 'blueprint',
    weight: 1.05,
  },
  {
    id: 'project',
    kind: 'question',
    sectionId: 'B',
    questionNumber: 12,
    prompt: 'Tell us about a technical project you have worked on.',
    helper: 'What problem did it solve, what technologies did you use, and what were your individual contributions? Include a repository or deployment link if available.',
    placeholder: 'Describe the problem, stack, your role, and any repo/live link...',
    inputType: 'textarea',
    required: true,
    tagLabel: 'PROJECTS',
    cardVariant: 'blueprint',
    weight: 1.05,
    jumpAfter: { id: 'jump-B-C', toSection: 'C', weight: 1.55 },
  },

  // SECTION C - Practical Problem-Solving (13–15)
  {
    id: 'editorialDesign',
    kind: 'question',
    sectionId: 'C',
    questionNumber: 13,
    prompt: 'Imagine we are building an editorial website for Anime Realm where writers can submit articles, editors can review them, and readers can view published articles.',
    helper: 'How would you approach building this website? Think about the pages, features, database, user roles, and technologies you might use. You are not expected to provide a complete implementation.',
    placeholder: 'Sketch out your pages, roles (writer/editor/reader), schema, and tech choices...',
    inputType: 'textarea',
    required: true,
    tagLabel: 'CASE STUDY 01',
    cardVariant: 'case-editorial',
    weight: 1.1,
  },
  {
    id: 'pokehuntQr',
    kind: 'question',
    sectionId: 'C',
    questionNumber: 14,
    prompt: 'In PokéHunt, participants scan QR codes to collect Pokémon. How would you prevent a participant from collecting the same Pokémon repeatedly by scanning the same QR code?',
    helper: 'Explain your approach.',
    placeholder: 'Walk us through how you would track scans, enforce uniqueness, and prevent tampering...',
    inputType: 'textarea',
    required: true,
    tagLabel: 'CASE STUDY 02',
    cardVariant: 'case-qr',
    weight: 1.1,
  },
  {
    id: 'gitConflict',
    kind: 'question',
    sectionId: 'C',
    questionNumber: 15,
    prompt: 'Suppose two developers are working on the same project and their code changes conflict. How would you handle the situation?',
    placeholder: 'Explain your workflow for resolving conflicts safely and communicating with teammates...',
    inputType: 'textarea',
    required: true,
    tagLabel: 'CASE STUDY 03',
    cardVariant: 'case-git',
    weight: 1.05,
    jumpAfter: { id: 'jump-C-D', toSection: 'D', weight: 1.55 },
  },

  // SECTION D - Learning and Collaboration (16–21)
  {
    id: 'aiUsage',
    kind: 'question',
    sectionId: 'D',
    questionNumber: 16,
    prompt: 'How do you use AI tools such as ChatGPT, Claude, Gemini, or coding assistants while developing projects? How do you verify that the generated code is correct?',
    placeholder: 'Share how you integrate AI into your workflow and how you test/review its output...',
    inputType: 'textarea',
    required: true,
    tagLabel: 'AI & WORKFLOW',
    cardVariant: 'folio',
    weight: 1.05,
  },
  {
    id: 'newTechApproach',
    kind: 'question',
    sectionId: 'D',
    questionNumber: 17,
    prompt: 'If you were assigned a feature requiring a technology you have never used before, how would you approach it?',
    placeholder: 'How do you ramp up, prototype, and ask for help when needed?',
    inputType: 'textarea',
    required: true,
    tagLabel: 'LEARNING',
    cardVariant: 'folio',
    weight: 1.0,
  },
  {
    id: 'hardProblem',
    kind: 'question',
    sectionId: 'D',
    questionNumber: 18,
    prompt: 'Tell us about a technical problem you struggled with. How did you eventually solve it?',
    placeholder: 'Describe the bug or blocker, what you tried, and what finally cracked it...',
    inputType: 'textarea',
    required: true,
    tagLabel: 'DEBUGGING',
    cardVariant: 'folio',
    weight: 1.0,
  },
  {
    id: 'whyJoin',
    kind: 'question',
    sectionId: 'D',
    questionNumber: 19,
    prompt: "Why do you want to join Anime Realm's technical team, and what would you like to learn or contribute?",
    placeholder: 'Tell us what excites you about building for the club...',
    inputType: 'textarea',
    required: true,
    tagLabel: 'MOTIVATION',
    cardVariant: 'folio',
    weight: 1.0,
  },
  {
    id: 'weeklyTime',
    kind: 'question',
    sectionId: 'D',
    questionNumber: 20,
    prompt: 'How much time can you realistically dedicate to club projects each week?',
    placeholder: 'e.g. 5–7 hours per week (more during event weeks)',
    inputType: 'text',
    required: true,
    tagLabel: 'AVAILABILITY',
    cardVariant: 'folio',
    weight: 0.95,
  },
  {
    id: 'anythingElse',
    kind: 'question',
    sectionId: 'D',
    questionNumber: 21,
    prompt: 'Is there anything else you would like us to know about your technical interests, experience, or ideas for the club?',
    placeholder: 'Wild ideas, side quests, favorite anime, or anything else...',
    inputType: 'textarea',
    required: false,
    optionalTag: true,
    tagLabel: 'ADDITIONAL NOTES',
    cardVariant: 'folio',
    weight: 1.0,
    jumpAfter: { id: 'jump-D-submit', toSection: 'submit', weight: 1.45 },
  },

  // FINAL CHAMBER - Submit
  {
    id: 'submit',
    kind: 'submit',
    sectionId: 'submit',
    prompt: 'Ready to Seal Your Application?',
    weight: 1.15,
  },
];

// Build normalized [0, 1] scroll timeline
function buildTimeline(): { stops: CastleStop[]; jumps: SectionJumpSpan[] } {
  let totalWeight = 0;
  for (const s of RAW_STOPS) {
    totalWeight += s.weight;
    if (s.jumpAfter) totalWeight += s.jumpAfter.weight;
  }

  // Count stops per sectionId (for local corridor progression)
  const sectionCounts: Record<string, number> = {};
  for (const s of RAW_STOPS) {
    sectionCounts[s.sectionId] = (sectionCounts[s.sectionId] || 0) + 1;
  }
  const sectionRunning: Record<string, number> = {};

  const stops: CastleStop[] = [];
  const jumps: SectionJumpSpan[] = [];
  let cursor = 0;

  RAW_STOPS.forEach((raw, index) => {
    const startU = cursor / totalWeight;
    cursor += raw.weight;
    const endU = cursor / totalWeight;
    // First stop starts right at 0 so Intro is crisp immediately upon landing in the Castle;
    // Final stop peaks cleanly at 1.0 so scrolling all the way down locks onto Submit.
    const centerU =
      index === 0
        ? 0.0
        : index === RAW_STOPS.length - 1
          ? 1.0
          : (startU + endU) * 0.5;

    const localIndex = sectionRunning[raw.sectionId] || 0;
    sectionRunning[raw.sectionId] = localIndex + 1;

    stops.push({
      index,
      id: raw.id,
      kind: raw.kind,
      sectionId: raw.sectionId,
      questionNumber: raw.questionNumber,
      prompt: raw.prompt,
      helper: raw.helper,
      placeholder: raw.placeholder,
      inputType: raw.inputType,
      required: raw.required,
      optionalTag: raw.optionalTag,
      options: raw.options,
      tagLabel: raw.tagLabel,
      cardVariant: raw.cardVariant,
      startU,
      centerU,
      endU,
      localIndex,
      localCount: sectionCounts[raw.sectionId],
    });

    if (raw.jumpAfter) {
      const jStart = cursor / totalWeight;
      cursor += raw.jumpAfter.weight;
      const jEnd = cursor / totalWeight;
      jumps.push({
        id: raw.jumpAfter.id,
        fromSection: raw.sectionId,
        toSection: raw.jumpAfter.toSection,
        startU: jStart,
        endU: jEnd,
      });
    }
  });

  return { stops, jumps };
}

const timeline = buildTimeline();
export const CASTLE_STOPS: CastleStop[] = timeline.stops;
export const CASTLE_JUMPS: SectionJumpSpan[] = timeline.jumps;
export const TOTAL_QUESTIONS = CASTLE_STOPS.filter((s) => s.kind === 'question').length; // 21

export interface FormAnswers {
  [key: string]: string | string[];
}

export const MAX_NAME_LENGTH = 100;
const REG_NUMBER_REGEX = /^\d{2}[A-Za-z]{3}\d{4}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_ALLOWED_CHARS_REGEX = /^\+?[\d\s().-]+$/;

export function validateFieldAnswer(
  stopId: string,
  value: string | string[] | undefined
): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  if (stopId === 'fullName') {
    if (trimmed.length > MAX_NAME_LENGTH) {
      return `Name must be ${MAX_NAME_LENGTH} characters or fewer.`;
    }
    return null;
  }

  if (stopId === 'regNumber') {
    if (!REG_NUMBER_REGEX.test(trimmed)) {
      return 'Enter a valid student ID in YYXXXNNNN format (e.g. 24BLC1120).';
    }
    return null;
  }

  if (stopId === 'email') {
    if (!EMAIL_REGEX.test(trimmed)) {
      return 'Enter a valid email address.';
    }
    return null;
  }

  if (stopId === 'phone') {
    const digits = trimmed.replace(/\D/g, '');
    if (!PHONE_ALLOWED_CHARS_REGEX.test(trimmed) || digits.length < 7 || digits.length > 15) {
      return 'Enter a valid phone number (7–15 digits, e.g. +91 98765 43210).';
    }
    return null;
  }

  return null;
}

export function getInvalidStops(answers: FormAnswers): { stop: CastleStop; error: string }[] {
  const invalid: { stop: CastleStop; error: string }[] = [];
  for (const stop of CASTLE_STOPS) {
    if (stop.kind !== 'question') continue;
    const err = validateFieldAnswer(stop.id, answers[stop.id]);
    if (err) {
      invalid.push({ stop, error: err });
    }
  }
  return invalid;
}

export function isQuestionAnswered(stop: CastleStop, answers: FormAnswers): boolean {
  if (stop.kind !== 'question') return true;
  const val = answers[stop.id];
  if (stop.inputType === 'checkboxes') {
    return Array.isArray(val) && val.length > 0;
  }
  return typeof val === 'string' && val.trim().length > 0;
}

export function getMissingRequiredStops(answers: FormAnswers): CastleStop[] {
  return CASTLE_STOPS.filter((s) => s.kind === 'question' && s.required && !isQuestionAnswered(s, answers));
}

export function getAnsweredQuestionCount(answers: FormAnswers): number {
  return CASTLE_STOPS.filter((s) => s.kind === 'question' && isQuestionAnswered(s, answers)).length;
}
