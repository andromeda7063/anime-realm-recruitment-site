'use client';

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type RefObject,
} from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  MoveRight,
  Shuffle,
} from 'lucide-react';
import {
  CASTLE_SECTIONS,
  CASTLE_STOPS,
  DOMAIN_CODES,
  MAX_NAME_LENGTH,
  RECRUITMENT_INTRO_PARAGRAPHS,
  TOTAL_QUESTIONS,
  getAnsweredQuestionCount,
  getInvalidStops,
  getMissingRequiredStops,
  isQuestionAnswered,
  validateFieldAnswer,
  type CastleSectionId,
  type CastleStop,
  type FormAnswers,
} from '@/lib/questionnaireData';
import {
  extractVitProfileDefaults,
  isTokenFresh,
  type AuthUser,
} from '@/lib/auth';
import {
  mergePasteMetrics,
  recordTextInsertion,
  summarizePasteMetrics,
  type PasteMetricsMap,
} from '@/lib/pasteTracker';
import {
  COPY_GUARD_RULES,
  mergeCopyMetrics,
  recordQuestionCopy,
  transformCopiedQuestion,
  type CopyMetricsMap,
} from '@/lib/copyGuard';
import {
  getAppsScriptEndpoint,
  loadCloudProgress,
  saveCloudDraft,
  submitApplicationToCloud,
  type SyncPayloadData,
} from '@/lib/appsScriptClient';

const STORAGE_KEY_PREFIX = 'anime_realm_tech_recruitment_v3:';
const LEGACY_STORAGE_KEY = 'anime_realm_tech_recruitment_v1';

function getBackendStorageScope(endpoint: string): string {
  const trimmed = endpoint.trim();
  if (!trimmed) return 'local';
  const match = trimmed.match(/\/macros\/s\/([^/]+)/);
  if (match && match[1]) return match[1].slice(0, 16);
  let hash = 0;
  for (let i = 0; i < trimmed.length; i++) {
    hash = ((hash << 5) - hash + trimmed.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}
const INITIAL_CARD_CONTAINER_STYLE = {
  opacity: 0,
  pointerEvents: 'none' as const,
};

type CloudSyncStatus = 'idle' | 'loading' | 'syncing' | 'saved' | 'local' | 'reauth' | 'error';

interface PersistedLocalDraft {
  answers: FormAnswers;
  otherDomainText: string;
  pasteMetrics: PasteMetricsMap;
  copyMetrics?: CopyMetricsMap;
  firstOpenedAt?: string | null;
  updatedAt: string | null;
  submittedAt: string | null;
}

interface InfinityCastleFormProps {
  visible: boolean;
  authUser: AuthUser;
  activeStopIndex: number;
  currentSectionId: CastleSectionId;
  isInSectionJump: boolean;
  jumpToSection: CastleSectionId | null;
  castleProgress: number;
  cardContainerRef: RefObject<HTMLDivElement | null>;
  onJumpToStop: (stopIndex: number) => void;
  onExitCastle: () => void;
  onRequireReauth: () => void;
}

const SPINE_SECTIONS: CastleSectionId[] = ['intro', 'A', 'B', 'C', 'D', 'submit'];
const FOUR_WINGS: CastleSectionId[] = ['A', 'B', 'C', 'D'];

const FIRST_STOP_BY_SECTION: Record<CastleSectionId, number> = SPINE_SECTIONS.reduce(
  (acc, sec) => {
    const found = CASTLE_STOPS.find((s) => s.sectionId === sec);
    acc[sec] = found ? found.index : 0;
    return acc;
  },
  {} as Record<CastleSectionId, number>
);

const STOPS_BY_SECTION: Record<CastleSectionId, CastleStop[]> = SPINE_SECTIONS.reduce(
  (acc, sec) => {
    acc[sec] = CASTLE_STOPS.filter((s) => s.sectionId === sec);
    return acc;
  },
  {} as Record<CastleSectionId, CastleStop[]>
);

const QUESTIONS_BY_SECTION: Record<CastleSectionId, CastleStop[]> = SPINE_SECTIONS.reduce(
  (acc, sec) => {
    acc[sec] = STOPS_BY_SECTION[sec].filter((s) => s.kind === 'question');
    return acc;
  },
  {} as Record<CastleSectionId, CastleStop[]>
);

interface CastleSpineNavProps {
  currentSectionId: CastleSectionId;
  activeStopIndex: number;
  answeredCount: number;
  answeredSignature: string;
  onJumpToStop: (stopIndex: number) => void;
}

const CastleSpineNav = memo(function CastleSpineNav({
  currentSectionId,
  activeStopIndex,
  answeredCount,
  answeredSignature,
  onJumpToStop,
}: CastleSpineNavProps) {
  return (
    <nav
      aria-label="Questionnaire Sections"
      className="hidden md:flex fixed right-4 top-1/2 -translate-y-1/2 z-30 flex-col items-end gap-1.5 select-none"
    >
      <div className="bg-[#120709]/95 border-[2.5px] border-[#fbf1dc] shadow-[5px_5px_0px_#060204] p-2 flex flex-col gap-1.5">
        {SPINE_SECTIONS.map((secId) => {
          const meta = CASTLE_SECTIONS[secId];
          const isActive = currentSectionId === secId;
          const secQuestions = QUESTIONS_BY_SECTION[secId];
          const secAnswered = secQuestions.filter((s) => answeredSignature[s.index] === '1').length;
          const allSecDone = secQuestions.length > 0 && secAnswered === secQuestions.length;

          return (
            <div key={secId} className="flex flex-col items-end">
              <button
                type="button"
                onClick={() => onJumpToStop(FIRST_STOP_BY_SECTION[secId])}
                aria-current={isActive ? 'step' : undefined}
                title={`Fly to ${meta.title}`}
                className={`group flex items-center gap-2 px-2 py-1 border-2 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#fbf1dc] text-[#211613] border-[#211613] shadow-[2px_2px_0px_#d94832]'
                    : 'bg-transparent text-[#faeed8]/75 border-transparent hover:border-[#faeed8]/40 hover:text-[#fff6e6]'
                }`}
              >
                <span className="font-mono-tech text-[9.5px] font-bold tracking-[0.14em] uppercase">
                  {meta.shortTitle}
                </span>
                <span
                  className={`w-6 h-6 flex items-center justify-center font-serif font-bold text-xs border transition-transform ${
                    isActive
                      ? 'text-[#fff6e6] border-[#211613] scale-105'
                      : allSecDone
                        ? 'bg-[#c93828] text-[#fff6e6] border-[#faeed8]/70'
                        : 'bg-[#221114] text-[#faeed8] border-[#faeed8]/35 group-hover:border-[#f4b459]'
                  }`}
                  style={isActive ? { backgroundColor: meta.accentHex } : undefined}
                >
                  {meta.kanji}
                </span>
              </button>

              {/* Expandable clickable question ticks inside the active wing */}
              {isActive && secQuestions.length > 0 && (
                <div className="flex items-center justify-end flex-wrap gap-1 pt-1.5 pb-1 pr-1 max-w-[116px]">
                  {secQuestions.map((qs) => {
                    const isCurQ = activeStopIndex === qs.index;
                    const isDone = answeredSignature[qs.index] === '1';
                    return (
                      <button
                        key={qs.id}
                        type="button"
                        onClick={() => onJumpToStop(qs.index)}
                        title={`Q${qs.questionNumber}: ${qs.prompt}`}
                        aria-label={`Jump to Question ${qs.questionNumber}`}
                        className={`w-3.5 h-3.5 border transition-all cursor-pointer flex items-center justify-center font-mono-tech text-[7px] font-bold ${
                          isCurQ
                            ? 'bg-[#f4b459] text-[#14080a] border-[#fff6e6] scale-125'
                            : isDone
                              ? 'bg-[#c93828] text-[#fff6e6] border-[#faeed8]/70'
                              : 'bg-[#1a0c0e] text-[#faeed8]/50 border-[#faeed8]/35 hover:border-[#f4b459]'
                        }`}
                      >
                        {isCurQ ? '•' : ''}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        <div className="mt-1 pt-1.5 border-t border-[#faeed8]/20 px-1.5 flex items-center justify-between gap-2 font-mono-tech text-[9px] text-[#faeed8]/75">
          <span>DOSSIER</span>
          <strong className="text-[#f4b459]">
            {answeredCount}/{TOTAL_QUESTIONS}
          </strong>
        </div>
      </div>
    </nav>
  );
});

/** Compact bespoke schematic badge for Section C's 3 Practical Problem-Solving Case Studies (Doma's Lotus Temple) */
const TrialSchematicStrip = memo(function TrialSchematicStrip({ variant }: { variant: CastleStop['cardVariant'] }) {
  if (variant === 'case-editorial') {
    return (
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 px-3 py-2 bg-[#0b2026] border-2 border-[#7ce6c8]/50 font-mono-tech text-[10px] sm:text-[11px] uppercase tracking-[0.12em]">
        <span className="px-2 py-0.5 bg-[#faf3e4] text-[#08161a] font-bold">WRITER</span>
        <MoveRight className="w-4 h-4 text-[#7ce6c8] shrink-0" strokeWidth={2.5} aria-hidden="true" />
        <span className="px-2 py-0.5 bg-[#f06834] text-[#fff8ec] font-bold">EDITOR REVIEW</span>
        <MoveRight className="w-4 h-4 text-[#7ce6c8] shrink-0" strokeWidth={2.5} aria-hidden="true" />
        <span className="px-2 py-0.5 bg-[#7ce6c8] text-[#08161a] font-bold">READER FEED</span>
      </div>
    );
  }
  if (variant === 'case-qr') {
    return (
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 px-3 py-2 bg-[#0b2026] border-2 border-[#7ce6c8]/50 font-mono-tech text-[10px] sm:text-[11px] uppercase tracking-[0.12em]">
        <span className="px-2 py-0.5 bg-[#faf3e4] text-[#08161a] font-bold">[ QR SCAN ]</span>
        <MoveRight className="w-4 h-4 text-[#7ce6c8] shrink-0" strokeWidth={2.5} aria-hidden="true" />
        <span className="px-2 py-0.5 bg-[#f06834] text-[#fff8ec] font-bold">USER × POKÉMON LOCK</span>
        <MoveRight className="w-4 h-4 text-[#7ce6c8] shrink-0" strokeWidth={2.5} aria-hidden="true" />
        <span className="px-2 py-0.5 border border-[#a6ddff] text-[#a6ddff] font-bold">1× CLAIM</span>
      </div>
    );
  }
  if (variant === 'case-git') {
    return (
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 px-3 py-2 bg-[#0b2026] border-2 border-[#7ce6c8]/50 font-mono-tech text-[10px] sm:text-[11px] uppercase tracking-[0.12em]">
        <span className="px-2 py-0.5 bg-[#faf3e4] text-[#08161a] font-bold">DEV A</span>
        <span className="inline-flex items-center gap-1 text-[#f06834] font-bold">
          <Shuffle className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
          CONFLICT
          <Shuffle className="w-3.5 h-3.5 shrink-0 -scale-x-100" strokeWidth={2.5} aria-hidden="true" />
        </span>
        <span className="px-2 py-0.5 bg-[#faf3e4] text-[#08161a] font-bold">DEV B</span>
        <MoveRight className="w-4 h-4 text-[#7ce6c8] shrink-0" strokeWidth={2.5} aria-hidden="true" />
        <span className="px-2 py-0.5 bg-[#7ce6c8] text-[#08161a] font-bold">CLEAN MERGE</span>
      </div>
    );
  }
  return null;
});

/** Architectural compass & pencil-crosshair corner watermark for Wing II Sketch Map cards */
const SketchCrosshairSVG = memo(function SketchCrosshairSVG() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 120"
      className="absolute top-1 right-1 w-24 h-24 opacity-20 pointer-events-none text-[#181312]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
    >
      <circle cx="68" cy="52" r="34" strokeDasharray="5 4" />
      <circle cx="68" cy="52" r="18" />
      <path d="M68 8 V96 M24 52 H112 M44 28 L92 76 M92 28 L44 76" />
    </svg>
  );
});

/** 12-Point Snowflake Compass Needle (破壊殺・羅針) crest for Akaza's Final Arena */
const AkazaCompassSVG = memo(function AkazaCompassSVG() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 120"
      className="absolute -right-4 -top-4 w-32 h-32 opacity-25 pointer-events-none text-[#72c8ff]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
    >
      <circle cx="60" cy="60" r="46" />
      <circle cx="60" cy="60" r="34" strokeDasharray="4 3" />
      <circle cx="60" cy="60" r="14" />
      {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
        <line
          key={deg}
          x1="60"
          y1="60"
          x2={60 + Math.cos((deg * Math.PI) / 180) * (deg % 60 === 0 ? 54 : 42)}
          y2={60 + Math.sin((deg * Math.PI) / 180) * (deg % 60 === 0 ? 54 : 42)}
        />
      ))}
    </svg>
  );
});

/** Subtle SVG Seigaiha (wave) ribbon for Wing IV Gold-Leaf Byobu cards */
const SeigaihaBandSVG = memo(function SeigaihaBandSVG() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 28"
      preserveAspectRatio="none"
      className="w-full h-5 opacity-30 pointer-events-none text-[#e8c26b]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
    >
      <defs>
        <pattern id="seigaiha-pat" width="40" height="24" patternUnits="userSpaceOnUse">
          <path d="M0 24 A20 20 0 0 1 40 24 M6 24 A14 14 0 0 1 34 24 M12 24 A8 8 0 0 1 28 24" />
          <path d="M-20 12 A20 20 0 0 1 20 12 M20 12 A20 20 0 0 1 60 12" />
        </pattern>
      </defs>
      <rect width="400" height="28" fill="url(#seigaiha-pat)" />
    </svg>
  );
});

function InfinityCastleForm({
  visible,
  authUser,
  activeStopIndex,
  currentSectionId,
  isInSectionJump,
  jumpToSection,
  castleProgress,
  cardContainerRef,
  onJumpToStop,
  onExitCastle,
  onRequireReauth,
}: InfinityCastleFormProps) {
  const [answers, setAnswers] = useState<FormAnswers>({});
  const [otherDomainText, setOtherDomainText] = useState('');
  const [pasteMetrics, setPasteMetrics] = useState<PasteMetricsMap>({});
  const [copyMetrics, setCopyMetrics] = useState<CopyMetricsMap>({});
  const [firstOpenedAt, setFirstOpenedAt] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showMissingAlert, setShowMissingAlert] = useState(false);
  const [copiedReceipt, setCopiedReceipt] = useState(false);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('idle');

  const cloudEndpoint = authUser.isDevOverride ? '' : getAppsScriptEndpoint();
  const hasCloudEndpoint = Boolean(cloudEndpoint);
  const storageKey = `${STORAGE_KEY_PREFIX}${getBackendStorageScope(cloudEndpoint)}:${authUser.email.toLowerCase()}`;

  const panelScrollRef = useRef<HTMLDivElement | null>(null);
  const hydratedRef = useRef(false);
  const userDirtyRef = useRef(false);
  const hasPendingLocalSaveRef = useRef(false);
  const hasPendingCloudSyncRef = useRef(false);
  const localSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cloudSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastUpdatedAtRef = useRef<string | null>(null);
  const lastHandledPasteRef = useRef<{ questionId: string; ts: number }>({ questionId: '', ts: 0 });
  const authUserRef = useRef<AuthUser>(authUser);
  authUserRef.current = authUser;

  const latestDraftRef = useRef<PersistedLocalDraft>({
    answers,
    otherDomainText,
    pasteMetrics,
    copyMetrics,
    firstOpenedAt,
    updatedAt: lastUpdatedAtRef.current,
    submittedAt,
  });
  latestDraftRef.current = {
    answers,
    otherDomainText,
    pasteMetrics,
    copyMetrics,
    firstOpenedAt,
    updatedAt: lastUpdatedAtRef.current,
    submittedAt,
  };

  const applyVitDefaultsIfEmpty = useCallback((base: FormAnswers, user: AuthUser): FormAnswers => {
    const defaults = extractVitProfileDefaults(user.name);
    const next = { ...base };
    if (!next.email || (typeof next.email === 'string' && !next.email.trim())) {
      next.email = user.email;
    }
    if ((!next.fullName || (typeof next.fullName === 'string' && !next.fullName.trim())) && defaults.fullName) {
      next.fullName = defaults.fullName;
    }
    if ((!next.regNumber || (typeof next.regNumber === 'string' && !next.regNumber.trim())) && defaults.regNumber) {
      next.regNumber = defaults.regNumber;
    }
    return next;
  }, []);

  const buildSyncPayload = useCallback(
    (snapshot: PersistedLocalDraft): SyncPayloadData => {
      const updatedAt = snapshot.updatedAt || new Date().toISOString();
      return {
        answers: snapshot.answers,
        otherDomainText: snapshot.otherDomainText,
        answeredCount: getAnsweredQuestionCount(snapshot.answers),
        pasteMetrics: snapshot.pasteMetrics,
        pasteSummary: summarizePasteMetrics(snapshot.pasteMetrics, snapshot.answers),
        copyMetrics: snapshot.copyMetrics || {},
        firstOpenedAt: snapshot.firstOpenedAt || null,
        updatedAt,
      };
    },
    []
  );

  const flushLocalDraftNow = useCallback(
    (keyOverride?: string) => {
      if (localSaveTimerRef.current !== null) {
        clearTimeout(localSaveTimerRef.current);
        localSaveTimerRef.current = null;
      }
      if (!hydratedRef.current || !hasPendingLocalSaveRef.current) return;
      hasPendingLocalSaveRef.current = false;
      try {
        window.localStorage.setItem(keyOverride || storageKey, JSON.stringify(latestDraftRef.current));
      } catch {
        // Ignore storage errors
      }
    },
    [storageKey]
  );

  const flushCloudDraftNow = useCallback(
    async (options?: { keepalive?: boolean }) => {
      if (cloudSyncTimerRef.current !== null) {
        clearTimeout(cloudSyncTimerRef.current);
        cloudSyncTimerRef.current = null;
      }
      if (!hasCloudEndpoint || !hydratedRef.current || !hasPendingCloudSyncRef.current) return;

      const curUser = authUserRef.current;
      if (!isTokenFresh(curUser, 15)) {
        setSyncStatus('reauth');
        return;
      }

      hasPendingCloudSyncRef.current = false;
      if (!options?.keepalive) {
        setSyncStatus('syncing');
      }

      const res = await saveCloudDraft(
        curUser.idToken,
        buildSyncPayload(latestDraftRef.current),
        options
      );

      if (options?.keepalive) return;

      if (res.ok) {
        lastUpdatedAtRef.current = res.data.updatedAt;
        setSyncStatus('saved');
      } else if (res.error.code === 'AUTH_EXPIRED') {
        hasPendingCloudSyncRef.current = true;
        setSyncStatus('reauth');
        onRequireReauth();
      } else if (res.error.code === 'UNCONFIGURED') {
        setSyncStatus('local');
      } else {
        hasPendingCloudSyncRef.current = true;
        setSyncStatus('error');
      }
    },
    [buildSyncPayload, hasCloudEndpoint, onRequireReauth]
  );

  // Hydrate per-account localStorage draft + pull cloud draft from Google Sheets on user sign-in
  useEffect(() => {
    let cancelled = false;
    hydratedRef.current = false;
    userDirtyRef.current = false;
    hasPendingLocalSaveRef.current = false;
    hasPendingCloudSyncRef.current = false;

    let localDraft: PersistedLocalDraft = {
      answers: {},
      otherDomainText: '',
      pasteMetrics: {},
      copyMetrics: {},
      firstOpenedAt: null,
      updatedAt: null,
      submittedAt: null,
    };

    try {
      const raw = hasCloudEndpoint
        ? window.localStorage.getItem(storageKey)
        : window.localStorage.getItem(storageKey) ||
          window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (parsed.answers && typeof parsed.answers === 'object') {
            localDraft.answers = parsed.answers;
          }
          if (typeof parsed.otherDomainText === 'string') {
            localDraft.otherDomainText = parsed.otherDomainText;
          }
          if (parsed.pasteMetrics && typeof parsed.pasteMetrics === 'object') {
            localDraft.pasteMetrics = parsed.pasteMetrics;
          }
          if (parsed.copyMetrics && typeof parsed.copyMetrics === 'object') {
            localDraft.copyMetrics = parsed.copyMetrics;
          }
          if (typeof parsed.firstOpenedAt === 'string' && parsed.firstOpenedAt) {
            localDraft.firstOpenedAt = parsed.firstOpenedAt;
          }
          if (typeof parsed.updatedAt === 'string') {
            localDraft.updatedAt = parsed.updatedAt;
          }
          if (typeof parsed.submittedAt === 'string') {
            localDraft.submittedAt = parsed.submittedAt;
          }
        }
      }
    } catch {
      // Ignore storage errors
    }

    const hydratedOpenedAt = localDraft.firstOpenedAt || new Date().toISOString();
    const hydratedAnswers = applyVitDefaultsIfEmpty(localDraft.answers, authUserRef.current);
    localDraft = { ...localDraft, answers: hydratedAnswers, firstOpenedAt: hydratedOpenedAt };
    lastUpdatedAtRef.current = localDraft.updatedAt;

    setAnswers(localDraft.answers);
    setOtherDomainText(localDraft.otherDomainText);
    setPasteMetrics(localDraft.pasteMetrics);
    setCopyMetrics(localDraft.copyMetrics || {});
    setFirstOpenedAt(hydratedOpenedAt);
    setSubmittedAt(localDraft.submittedAt);
    hydratedRef.current = true;

    if (!hasCloudEndpoint) {
      setSyncStatus('local');
      return;
    }

    setSyncStatus('loading');
    loadCloudProgress(authUserRef.current.idToken).then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        if (res.error.code === 'AUTH_EXPIRED') {
          setSyncStatus('reauth');
          onRequireReauth();
        } else if (res.error.code === 'UNCONFIGURED') {
          setSyncStatus('local');
        } else {
          setSyncStatus('error');
        }
        return;
      }

      const cloud = res.data;
      if (!cloud.found) {
        // Authoritative backend has no row for this account (e.g. new Google Sheet / cleared test row):
        // if localStorage had a previously submitted draft, wipe it back to fresh VIT defaults.
        if (latestDraftRef.current.submittedAt) {
          const freshAnswers = applyVitDefaultsIfEmpty({}, authUserRef.current);
          const freshOpened = new Date().toISOString();
          lastUpdatedAtRef.current = null;
          setAnswers(freshAnswers);
          setOtherDomainText('');
          setPasteMetrics({});
          setCopyMetrics({});
          setFirstOpenedAt(freshOpened);
          setSubmittedAt(null);
          latestDraftRef.current = {
            answers: freshAnswers,
            otherDomainText: '',
            pasteMetrics: {},
            copyMetrics: {},
            firstOpenedAt: freshOpened,
            updatedAt: null,
            submittedAt: null,
          };
          try {
            window.localStorage.removeItem(storageKey);
          } catch {
            // ignore
          }
        }
        setSyncStatus('saved');
        return;
      }

      const mergedPaste = mergePasteMetrics(
        latestDraftRef.current.pasteMetrics,
        cloud.pasteMetrics
      );
      const mergedCopy = mergeCopyMetrics(
        latestDraftRef.current.copyMetrics,
        cloud.copyMetrics
      );
      const localOpened = latestDraftRef.current.firstOpenedAt || '';
      const cloudOpened = cloud.firstOpenedAt || '';
      const earliestOpened =
        localOpened && cloudOpened
          ? localOpened <= cloudOpened
            ? localOpened
            : cloudOpened
          : cloudOpened || localOpened || new Date().toISOString();

      const localTs = latestDraftRef.current.updatedAt || '';
      const cloudTs = cloud.updatedAt || '';
      const preferCloud = !localTs || (cloudTs && cloudTs >= localTs);
      const authoritativeSubmittedAt = cloud.submittedAt || null;

      if (preferCloud) {
        const reconciledAnswers = applyVitDefaultsIfEmpty(cloud.answers, authUserRef.current);
        lastUpdatedAtRef.current = cloud.updatedAt;
        setAnswers(reconciledAnswers);
        setOtherDomainText(cloud.otherDomainText);
        setPasteMetrics(mergedPaste);
        setCopyMetrics(mergedCopy);
        setFirstOpenedAt(earliestOpened);
        setSubmittedAt(authoritativeSubmittedAt);
        try {
          window.localStorage.setItem(
            storageKey,
            JSON.stringify({
              answers: reconciledAnswers,
              otherDomainText: cloud.otherDomainText,
              pasteMetrics: mergedPaste,
              copyMetrics: mergedCopy,
              firstOpenedAt: earliestOpened,
              updatedAt: cloud.updatedAt,
              submittedAt: authoritativeSubmittedAt,
            } satisfies PersistedLocalDraft)
          );
        } catch {
          // ignore
        }
        setSyncStatus('saved');
      } else {
        // Local edits are newer than cloud: preserve telemetry from both and push local to cloud
        setPasteMetrics(mergedPaste);
        setCopyMetrics(mergedCopy);
        setFirstOpenedAt(earliestOpened);
        setSubmittedAt(authoritativeSubmittedAt);
        hasPendingCloudSyncRef.current = true;
        void flushCloudDraftNow();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    applyVitDefaultsIfEmpty,
    authUser.email,
    flushCloudDraftNow,
    hasCloudEndpoint,
    onRequireReauth,
    storageKey,
  ]);

  // If the user re-authenticates with a fresh token while a sync was pending, retry automatically
  useEffect(() => {
    if (syncStatus === 'reauth' && isTokenFresh(authUser, 15)) {
      if (hasPendingCloudSyncRef.current) {
        void flushCloudDraftNow();
      } else {
        setSyncStatus('saved');
      }
    }
  }, [authUser, flushCloudDraftNow, syncStatus]);

  // Debounced localStorage + cloud auto-save whenever answers, otherDomainText, or pasteMetrics change
  useEffect(() => {
    if (!hydratedRef.current || !userDirtyRef.current) return;
    lastUpdatedAtRef.current = new Date().toISOString();
    latestDraftRef.current.updatedAt = lastUpdatedAtRef.current;

    hasPendingLocalSaveRef.current = true;
    if (localSaveTimerRef.current !== null) {
      clearTimeout(localSaveTimerRef.current);
    }
    localSaveTimerRef.current = setTimeout(() => {
      flushLocalDraftNow();
    }, 400);

    if (hasCloudEndpoint) {
      hasPendingCloudSyncRef.current = true;
      if (cloudSyncTimerRef.current !== null) {
        clearTimeout(cloudSyncTimerRef.current);
      }
      cloudSyncTimerRef.current = setTimeout(() => {
        void flushCloudDraftNow();
      }, 2400);
    }
  }, [answers, otherDomainText, pasteMetrics, copyMetrics, flushCloudDraftNow, flushLocalDraftNow, hasCloudEndpoint]);

  useEffect(() => {
    const handlePageHide = () => {
      flushLocalDraftNow();
      void flushCloudDraftNow({ keepalive: true });
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      flushLocalDraftNow();
      if (cloudSyncTimerRef.current !== null) {
        clearTimeout(cloudSyncTimerRef.current);
        cloudSyncTimerRef.current = null;
      }
    };
  }, [flushCloudDraftNow, flushLocalDraftNow]);

  useEffect(() => {
    if (panelScrollRef.current) {
      panelScrollRef.current.scrollTop = 0;
    }
  }, [activeStopIndex]);

  const activeStop: CastleStop | null =
    activeStopIndex >= 0 && activeStopIndex < CASTLE_STOPS.length
      ? CASTLE_STOPS[activeStopIndex]
      : null;

  // Press Enter on any question (or intro) to advance to the next stop.
  // Shift+Enter inside a <textarea> still inserts a newline; focused buttons/links keep native Enter behavior.
  useEffect(() => {
    if (!visible || !activeStop || isInSectionJump || activeStop.kind === 'submit') return;
    if (activeStop.index >= CASTLE_STOPS.length - 1) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;

      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLButtonElement || activeEl instanceof HTMLAnchorElement) {
        return;
      }
      if (activeEl instanceof HTMLTextAreaElement && e.shiftKey) {
        return;
      }

      e.preventDefault();
      if (
        activeEl instanceof HTMLInputElement &&
        activeStop.kind === 'question' &&
        activeStop.inputType !== 'checkboxes'
      ) {
        const cleaned = activeEl.value.trim();
        const normalized = activeStop.id === 'regNumber' ? cleaned.toUpperCase() : cleaned;
        if (normalized !== activeEl.value) {
          userDirtyRef.current = true;
          setAnswers((prev) => ({ ...prev, [activeStop.id]: normalized }));
        }
      }
      onJumpToStop(activeStop.index + 1);
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [visible, activeStop, isInSectionJump, onJumpToStop]);

  // Document-level copy interception while viewing any protected subjective question.
  // Never intercepts selections inside <textarea> or <input> elements.
  useEffect(() => {
    if (!visible || !activeStop || activeStop.kind !== 'question') return;
    if (!(activeStop.id in COPY_GUARD_RULES)) return;

    const questionId = activeStop.id;
    const questionText = [activeStop.prompt, activeStop.helper].filter(Boolean).join(' ');

    const onDocCopy = (e: globalThis.ClipboardEvent) => {
      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLTextAreaElement || activeEl instanceof HTMLInputElement) {
        return;
      }

      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) return;

      const anchorEl =
        sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement;
      const focusEl =
        sel.focusNode instanceof Element ? sel.focusNode : sel.focusNode?.parentElement;
      if (anchorEl?.closest('textarea, input') || focusEl?.closest('textarea, input')) {
        return;
      }

      const selected = sel.toString();
      const transformed = transformCopiedQuestion(questionId, selected, questionText);
      if (transformed && e.clipboardData) {
        e.preventDefault();
        e.clipboardData.setData('text/plain', transformed);
        userDirtyRef.current = true;
        setCopyMetrics((prev) => recordQuestionCopy(prev, questionId));
      }
    };

    document.addEventListener('copy', onDocCopy);
    return () => {
      document.removeEventListener('copy', onDocCopy);
    };
  }, [visible, activeStop]);

  const missingRequired = useMemo(() => getMissingRequiredStops(answers), [answers]);
  const invalidStops = useMemo(() => getInvalidStops(answers), [answers]);
  const activeFieldError = useMemo(
    () => (activeStop ? validateFieldAnswer(activeStop.id, answers[activeStop.id]) : null),
    [activeStop, answers]
  );
  const answeredCount = useMemo(() => getAnsweredQuestionCount(answers), [answers]);
  const answeredSignature = useMemo(
    () => CASTLE_STOPS.map((s) => (isQuestionAnswered(s, answers) ? '1' : '0')).join(''),
    [answers]
  );
  const requiredTotal = useMemo(
    () => CASTLE_STOPS.filter((s) => s.kind === 'question' && s.required).length,
    []
  );
  const requiredAnswered = requiredTotal - missingRequired.length;

  const wingStats = useMemo(() => {
    return FOUR_WINGS.map((secId) => {
      const stops = STOPS_BY_SECTION[secId];
      const answered = stops.filter((s) => isQuestionAnswered(s, answers)).length;
      const reqMissing = stops.filter((s) => s.required && !isQuestionAnswered(s, answers)).length;
      return {
        secId,
        meta: CASTLE_SECTIONS[secId],
        total: stops.length,
        answered,
        reqMissing,
        firstStopIndex: FIRST_STOP_BY_SECTION[secId],
      };
    });
  }, [answers]);

  const currentSectionMeta = CASTLE_SECTIONS[currentSectionId];
  const jumpTargetMeta = jumpToSection ? CASTLE_SECTIONS[jumpToSection] : null;

  const setFieldValue = (id: string, value: string) => {
    userDirtyRef.current = true;
    setAnswers((prev) => ({ ...prev, [id]: value }));
    if (showMissingAlert) setShowMissingAlert(false);
  };

  // Silent copy-paste / drag-drop telemetry for subjective textareas (Q10–Q19, Q21)
  const recordSilentInsertion = useCallback(
    (questionId: string, insertedText: string, source: 'paste' | 'drop') => {
      const trimmed = insertedText.trim();
      if (!trimmed) return;
      userDirtyRef.current = true;
      lastHandledPasteRef.current = { questionId, ts: performance.now() };
      setPasteMetrics((prev) => recordTextInsertion(prev, questionId, trimmed, source));
    },
    []
  );

  const handleSubjectivePaste = useCallback(
    (questionId: string, e: ClipboardEvent<HTMLTextAreaElement>) => {
      const pasted = e.clipboardData?.getData('text/plain') || '';
      if (pasted) {
        recordSilentInsertion(questionId, pasted, 'paste');
      }
    },
    [recordSilentInsertion]
  );

  const handleSubjectiveDrop = useCallback(
    (questionId: string, e: DragEvent<HTMLTextAreaElement>) => {
      const dropped = e.dataTransfer?.getData('text/plain') || '';
      if (dropped) {
        recordSilentInsertion(questionId, dropped, 'drop');
      }
    },
    [recordSilentInsertion]
  );

  const handleSubjectiveBeforeInput = useCallback(
    (questionId: string, e: FormEvent<HTMLTextAreaElement>) => {
      const nativeEvt = e.nativeEvent as InputEvent | undefined;
      if (!nativeEvt) return;
      const inputType = nativeEvt.inputType;
      if (inputType !== 'insertFromPaste' && inputType !== 'insertFromDrop') return;
      // Avoid double-counting when onPaste / onDrop already handled this exact event
      const last = lastHandledPasteRef.current;
      if (last.questionId === questionId && performance.now() - last.ts < 120) return;

      const text =
        nativeEvt.data ||
        nativeEvt.dataTransfer?.getData('text/plain') ||
        '';
      if (text) {
        recordSilentInsertion(
          questionId,
          text,
          inputType === 'insertFromDrop' ? 'drop' : 'paste'
        );
      }
    },
    [recordSilentInsertion]
  );

  const toggleDomain = (option: string) => {
    userDirtyRef.current = true;
    setAnswers((prev) => {
      const existing = Array.isArray(prev.domains) ? prev.domains : [];
      const next = existing.includes(option)
        ? existing.filter((x) => x !== option)
        : [...existing, option];
      return { ...prev, domains: next };
    });
    if (showMissingAlert) setShowMissingAlert(false);
  };

  const buildReceiptPayload = () => ({
    submittedAt: submittedAt || new Date().toISOString(),
    googleAccount: authUser.email,
    club: 'Anime Realm - Technical Team Recruitment',
    answers: {
      ...answers,
      otherDomainDetail:
        Array.isArray(answers.domains) && answers.domains.includes('Other')
          ? otherDomainText.trim()
          : '',
    },
  });

  const handleSubmit = async () => {
    setSubmitError(null);
    const trimmedAnswers: FormAnswers = {};
    for (const [key, val] of Object.entries(answers)) {
      if (typeof val === 'string') {
        const cleaned = val.trim();
        trimmedAnswers[key] = key === 'regNumber' ? cleaned.toUpperCase() : cleaned;
      } else {
        trimmedAnswers[key] = val;
      }
    }
    setAnswers(trimmedAnswers);
    latestDraftRef.current.answers = trimmedAnswers;

    const currentMissing = getMissingRequiredStops(trimmedAnswers);
    const currentInvalid = getInvalidStops(trimmedAnswers);
    if (currentMissing.length > 0 || currentInvalid.length > 0) {
      setShowMissingAlert(true);
      if (currentInvalid.length > 0 && currentMissing.length === 0) {
        setSubmitError(currentInvalid[0].error);
      }
      return;
    }

    if (hasCloudEndpoint && !isTokenFresh(authUser, 15)) {
      setSyncStatus('reauth');
      setSubmitError('Your Google sign-in session expired. Please re-verify to submit your saved answers.');
      onRequireReauth();
      return;
    }

    // Cancel any pending debounced cloud auto-save so it cannot race with final submission,
    // and ensure localStorage has the latest snapshot before sending to Apps Script.
    if (cloudSyncTimerRef.current !== null) {
      clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = null;
    }
    hasPendingCloudSyncRef.current = false;
    flushLocalDraftNow();

    setSubmitting(true);
    const nowIso = new Date().toISOString();
    lastUpdatedAtRef.current = nowIso;

    try {
      if (hasCloudEndpoint) {
        const res = await submitApplicationToCloud(
          authUser.idToken,
          buildSyncPayload({
            answers: trimmedAnswers,
            otherDomainText,
            pasteMetrics,
            copyMetrics,
            firstOpenedAt,
            updatedAt: nowIso,
            submittedAt,
          })
        );

        if (!res.ok) {
          hasPendingCloudSyncRef.current = true;
          if (res.error.code === 'AUTH_EXPIRED') {
            setSyncStatus('reauth');
            setSubmitError(res.error.message);
            onRequireReauth();
            return;
          }
          setSyncStatus('error');
          throw new Error(res.error.message);
        }

        hasPendingCloudSyncRef.current = false;
        setSyncStatus('saved');
        setSubmittedAt(res.data.submittedAt);
        lastUpdatedAtRef.current = res.data.updatedAt;
        try {
          window.localStorage.setItem(
            storageKey,
            JSON.stringify({
              answers: trimmedAnswers,
              otherDomainText,
              pasteMetrics,
              copyMetrics,
              firstOpenedAt,
              updatedAt: res.data.updatedAt,
              submittedAt: res.data.submittedAt,
            } satisfies PersistedLocalDraft)
          );
        } catch {
          // ignore
        }
      } else {
        await new Promise((r) => setTimeout(r, 420));
        setSubmittedAt(nowIso);
        try {
          window.localStorage.setItem(
            storageKey,
            JSON.stringify({
              answers: trimmedAnswers,
              otherDomainText,
              pasteMetrics,
              copyMetrics,
              firstOpenedAt,
              updatedAt: nowIso,
              submittedAt: nowIso,
            } satisfies PersistedLocalDraft)
          );
        } catch {
          // ignore
        }
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Something went wrong while submitting.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(buildReceiptPayload(), null, 2));
      setCopiedReceipt(true);
      setTimeout(() => setCopiedReceipt(false), 2200);
    } catch {
      // Ignore clipboard permission denial
    }
  };

  if (!visible) return null;

  const activeAnswerStr =
    activeStop && typeof answers[activeStop.id] === 'string'
      ? (answers[activeStop.id] as string)
      : '';
  const activeAnswered = activeStop ? isQuestionAnswered(activeStop, answers) : false;
  const activeWordCount = activeAnswerStr.trim()
    ? activeAnswerStr.trim().split(/\s+/).length
    : 0;
  const selectedDomainsCount = Array.isArray(answers.domains) ? answers.domains.length : 0;

  const wingShellClass = activeStop
    ? `castle-wing-${activeStop.sectionId}`
    : `castle-wing-${currentSectionId}`;

  return (
    <>
      {/* TOP-RIGHT CASTLE HUD: Cloud Sync Status + Wing Stamp Pill + Tactile Surface Ascent Button */}
      <div className="fixed top-4 right-4 sm:top-5 sm:right-5 z-40 flex flex-wrap items-center justify-end gap-2 sm:gap-2.5">
        {syncStatus === 'reauth' ? (
          <button
            type="button"
            onClick={onRequireReauth}
            className="hidden sm:flex h-11 px-3 bg-[#c93828] hover:bg-[#e0462e] text-[#fff8eb] border-[2.5px] border-[#fbf1dc] shadow-[4px_4px_0px_#060204] font-mono-tech text-[10px] font-bold tracking-[0.14em] uppercase items-center gap-1.5 cursor-pointer"
          >
            RE-VERIFY TO SYNC
          </button>
        ) : (
          <div
            title={`Signed in as ${authUser.email}`}
            className="hidden sm:flex h-11 px-3 bg-[#180b0d]/95 text-[#fbf1dc] border-[2.5px] border-[#fbf1dc]/75 shadow-[4px_4px_0px_#060204] font-mono-tech text-[10px] font-bold tracking-[0.12em] uppercase items-center gap-2 select-none"
          >
            <span
              aria-hidden="true"
              className={`w-2 h-2 rounded-full ${
                syncStatus === 'syncing' || syncStatus === 'loading'
                  ? 'bg-[#f4b459] animate-pulse'
                  : syncStatus === 'error'
                    ? 'bg-[#d94832]'
                    : 'bg-[#56d49b]'
              }`}
            />
            <span>
              {syncStatus === 'loading'
                ? 'LOADING DRAFT...'
                : syncStatus === 'syncing'
                  ? 'SAVING...'
                  : syncStatus === 'saved'
                    ? 'CLOUD SAVED'
                    : syncStatus === 'error'
                      ? 'SAVED LOCALLY'
                      : 'AUTO-SAVED'}
            </span>
          </div>
        )}

        <div
          className="px-2.5 py-1.5 sm:px-3.5 sm:py-2 bg-[#fbf1dc] text-[#211613] border-[2.5px] border-[#211613] shadow-[4px_4px_0px_#080305] flex items-center gap-2.5 select-none"
        >
          <span
            className="w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center font-serif font-bold text-xs sm:text-sm text-[#fff6e6] border-[2px] border-[#211613]"
            style={{ backgroundColor: currentSectionMeta.accentHex }}
          >
            {currentSectionMeta.kanji}
          </span>
          <div className="flex flex-col leading-none">
            <span className="font-mono-tech text-[10px] sm:text-[11px] font-bold tracking-[0.08em] text-[#211613] uppercase">
              {currentSectionMeta.shortTitle}
            </span>
            {activeStop?.questionNumber && (
              <span className="font-mono-tech text-[9px] sm:text-[10px] font-bold tracking-[0.12em] uppercase text-[#7b4a34] mt-0.5">
                {`Q${String(activeStop.questionNumber).padStart(2, '0')} / ${TOTAL_QUESTIONS}`}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onExitCastle}
          title="Ascend back to Sakura Street"
          className="h-11 px-3 sm:px-3.5 bg-[#180b0d] text-[#fbf1dc] hover:bg-[#edb8c4] hover:text-[#211613] border-[2.5px] border-[#fbf1dc] shadow-[4px_4px_0px_#060204] font-mono-tech text-[10px] sm:text-[11px] font-bold tracking-[0.14em] uppercase transition-colors cursor-pointer active:translate-y-0.5 inline-flex items-center justify-center gap-1.5"
        >
          SURFACE
          <ArrowUp className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
        </button>
      </div>

      {/* INTERACTIVE RIGHT-EDGE MANGA CHAPTER SPINE (Click any Wing or Question to fly there!) */}
      <CastleSpineNav
        currentSectionId={currentSectionId}
        activeStopIndex={activeStopIndex}
        answeredCount={answeredCount}
        answeredSignature={answeredSignature}
        onJumpToStop={onJumpToStop}
      />

      {/* BIG CAMERA JUMP CINEMATIC TICKER (shown while banking along 3D Bézier flight between Wings) */}
      <div
        className="fixed bottom-8 left-1/2 -translate-x-1/2 z-30 pointer-events-none transition-all duration-300"
        style={{
          opacity: isInSectionJump && jumpTargetMeta ? 1 : 0,
          transform: `translate(-50%, ${isInSectionJump ? '0px' : '12px'})`,
        }}
      >
        {jumpTargetMeta && (
          <div className="bg-[#fbf1dc] text-[#211613] border-[3px] border-[#211613] shadow-[6px_6px_0px_#080305] px-5 py-2.5 flex items-center gap-3.5">
            <span
              className="w-9 h-9 flex items-center justify-center font-serif font-bold text-lg text-[#fff6e6] border-2 border-[#211613] shadow-[2px_2px_0px_#211613]"
              style={{ backgroundColor: jumpTargetMeta.accentHex }}
            >
              {jumpTargetMeta.kanji}
            </span>
            <div className="flex flex-col leading-tight">
              <span className="font-display text-sm sm:text-base tracking-wide text-[#211613] uppercase">
                {jumpTargetMeta.title}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* INITIAL SCROLL PROMPT AT CASTLE ENTRANCE */}
      <div
        className={`${castleProgress < 0.018 ? 'scroll-prompt-right-anim' : ''} fixed bottom-5 right-5 z-30 pointer-events-none transition-opacity duration-300`}
        style={{ opacity: castleProgress < 0.018 ? 1 : 0 }}
      >
        <div className="bg-[#fbf1dc] text-[#211613] border-[2.5px] border-[#211613] shadow-[4px_4px_0px_#d94832] px-4 py-1.5 rounded-full flex items-center gap-2">
          <span className="font-mono-tech text-[11px] font-bold tracking-[0.18em] uppercase whitespace-nowrap inline-flex items-center gap-1.5">
            SCROLL TO TRAVERSE THE CASTLE
            <ArrowDown className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
          </span>
        </div>
      </div>

      {/* FLOATING 3D-SYNCED EDITORIAL MANGA DOSSIER STATION */}
      <div className="fixed inset-0 z-20 flex items-center justify-center p-3.5 sm:p-6 md:pr-44 pointer-events-none">
        <div
          ref={cardContainerRef}
          className="w-full max-w-[660px] will-change-transform"
          style={INITIAL_CARD_CONTAINER_STYLE}
        >
          {activeStop && (
            <div className={`castle-stacked-shell ${wingShellClass}`}>

              {/* =================================================================
                  1. PROLOGUE / INTRO - MANGA COVER SPREAD (echoes Surface Station 1)
                 ================================================================= */}
              {activeStop.kind === 'intro' && (
                <div className="relative bg-[#fbf1dc] text-[#211613] border-[3px] border-[#211613] flex flex-col max-h-[78dvh] sm:max-h-[84dvh] overflow-hidden">
                  {/* Top Crimson Poster Masthead */}
                  <div className="relative bg-[#180c0d] text-[#fbf1dc] px-5 py-4 sm:px-7 sm:py-5 border-b-[3px] border-[#211613] overflow-hidden">
                    <div className="pattern-halftone-gold absolute inset-0 opacity-60 pointer-events-none" />
                    {/* Viewfinder Brackets echoing Surface Station 1 */}
                    <span aria-hidden="true" className="absolute top-2.5 left-2.5 w-3.5 h-3.5 border-t-2 border-l-2 border-[#f4b459]" />
                    <span aria-hidden="true" className="absolute top-2.5 right-2.5 w-3.5 h-3.5 border-t-2 border-r-2 border-[#f4b459]" />
                    <span aria-hidden="true" className="absolute bottom-2.5 left-2.5 w-3.5 h-3.5 border-b-2 border-l-2 border-[#f4b459]" />
                    <span aria-hidden="true" className="absolute bottom-2.5 right-2.5 w-3.5 h-3.5 border-b-2 border-r-2 border-[#f4b459]" />

                    <div className="relative z-10 flex items-start justify-between gap-4">
                      <div>
                        <div className="inline-flex items-center gap-2 px-2.5 py-0.5 bg-[#d94832] text-[#fff7e6] border-2 border-[#fbf1dc] font-mono-tech text-[10px] font-bold uppercase tracking-[0.16em] mb-2.5">
                          <span>[ ANSWER HONESTLY !! ]</span>
                        </div>
                        <h1 className="font-display text-2xl sm:text-4xl uppercase leading-[1.03] tracking-tight text-[#fff7e6]">
                          ANIME REALM -<br />
                          <span className="text-[#f4b459]">TECH TEAM QUESTIONNAIRE</span>
                        </h1>
                      </div>
                      <div className="hidden sm:flex flex-col items-center gap-1 shrink-0">
                        <span className="castle-hanko w-11 h-11 text-xl">{CASTLE_SECTIONS.intro.kanji}</span>
                        <span className="font-mono-tech text-[9px] tracking-[0.2em] text-[#edb8c4] uppercase">
                          {TOTAL_QUESTIONS} Qs
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Washi Manifesto Body + 4-Wing Preview Strip */}
                  <div
                    ref={panelScrollRef}
                    className="relative flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 sm:px-7 sm:py-5 pattern-washi-lines"
                  >
                    <div className="space-y-2.5 font-mono-tech text-xs sm:text-[13px] leading-relaxed text-[#2c1e1a]">
                      {RECRUITMENT_INTRO_PARAGRAPHS.map((para, idx) => (
                        <p
                          key={idx}
                          className={
                            idx === 3
                              ? 'px-3 py-2 bg-[#edb8c4]/45 border-l-4 border-[#c93828] font-bold text-[#1d1210]'
                              : ''
                          }
                        >
                          {para}
                        </p>
                      ))}
                    </div>

                    {/* Clickable 4-Wing Architectural Map Preview */}
                    <div className="mt-4 pt-3.5 border-t-2 border-dashed border-[#211613]/25">
                      <p className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.18em] text-[#7b4a34] mb-2">
                        4 SECTIONS TO COMPLETE (CLICK ANY TO JUMP):
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {wingStats.map((w) => (
                          <button
                            key={w.secId}
                            type="button"
                            onClick={() => onJumpToStop(w.firstStopIndex)}
                            className="text-left p-2 bg-[#fff9ec] hover:bg-[#edb8c4]/45 border-2 border-[#211613] shadow-[2px_2px_0px_#211613] transition-colors cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-1 mb-1">
                              <span
                                className="w-5 h-5 flex items-center justify-center font-serif font-bold text-[11px] text-[#fff6e6] border border-[#211613]"
                                style={{ backgroundColor: w.meta.accentHex }}
                              >
                                {w.meta.kanji}
                              </span>
                              <span className="font-mono-tech text-[9px] font-bold text-[#7b4a34]">
                                {w.answered}/{w.total}
                              </span>
                            </div>
                            <span className="block font-display text-[11px] uppercase leading-tight text-[#211613]">
                              {w.meta.shortTitle}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Pinned Intro Footer */}
                  <div className="shrink-0 px-5 py-3 sm:px-7 sm:py-3.5 bg-[#f2e2c4] border-t-[2.5px] border-[#211613] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-col leading-tight">
                      <span className="font-mono-tech text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.14em] text-[#5e3c2c]">
                        {submittedAt ? 'APPLICATION SUBMITTED · EDITABLE' : 'PROGRESS SAVED AUTOMATICALLY'}
                      </span>
                      <span className="font-mono-tech text-[10px] text-[#7b4a34] mt-0.5 truncate max-w-[260px]">
                        {authUser.email}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onJumpToStop(activeStop.index + 1)}
                      className="px-5 py-2 bg-[#c93828] hover:bg-[#e0462e] text-[#fff8eb] border-[2.5px] border-[#211613] shadow-[4px_4px_0px_#211613] font-display text-xs sm:text-sm uppercase tracking-wider transition-transform active:translate-y-0.5 cursor-pointer inline-flex items-center justify-center gap-2"
                    >
                      START SECTION A
                      <ArrowRight className="w-4 h-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {/* =================================================================
                  2. WING I (SECTION A, Q1–Q8) - WASHI & VERMILION HANKO REGISTRY
                 ================================================================= */}
              {activeStop.kind === 'question' && activeStop.sectionId === 'A' && (
                <div className="relative bg-[#fbf1dc] text-[#211613] border-[3px] border-[#211613] flex max-h-[78dvh] sm:max-h-[84dvh] overflow-hidden">
                  {/* Left Vertical Japanese Spine Rail (breaks rectangular monotony!) */}
                  <div className="hidden sm:flex w-12 shrink-0 bg-[#211613] text-[#fbf1dc] flex-col items-center justify-between py-4 border-r-[3px] border-[#211613] select-none">
                    <span className="castle-hanko w-8 h-8 text-sm">{CASTLE_SECTIONS.A.kanji}</span>
                    <span className="writing-vertical font-serif text-xs tracking-[0.28em] text-[#f4b459] font-bold">
                      {CASTLE_SECTIONS.A.verticalJp}
                    </span>
                    <span className="font-mono-tech text-[10px] font-bold text-[#edb8c4]">
                      {String(activeStop.questionNumber).padStart(2, '0')}
                    </span>
                  </div>

                  {/* Main Washi Registry Card Column */}
                  <div className="flex-1 min-w-0 flex flex-col">
                    {/* Top Registration Strip */}
                    <div className="shrink-0 px-5 py-2.5 sm:px-6 border-b-[2.5px] border-[#211613] flex flex-wrap items-center justify-between gap-2 bg-[#f1e1c2] text-[#211613] pattern-halftone-ink">
                      <div className="flex items-center gap-2">
                        <span className="sm:hidden castle-hanko-ink w-6 h-6 text-xs">{CASTLE_SECTIONS.A.kanji}</span>
                        <span className="font-mono-tech text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.16em] text-[#8e2d20]">
                          {activeStop.tagLabel || 'SECTION A // PERSONAL'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em]">
                        {activeStop.optionalTag ? (
                          <span className="px-2 py-0.5 bg-[#edb8c4] text-[#211613] border border-[#211613]">
                            OPTIONAL
                          </span>
                        ) : activeStop.required ? (
                          <span className="px-2 py-0.5 bg-[#c93828] text-[#fff8eb] border border-[#211613]">
                            REQUIRED
                          </span>
                        ) : null}
                        <span>
                          {String(activeStop.questionNumber).padStart(2, '0')} / {TOTAL_QUESTIONS}
                        </span>
                      </div>
                    </div>

                    {/* Card Body */}
                    <div
                      ref={panelScrollRef}
                      className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7 sm:py-6 pattern-washi-lines"
                    >
                      <div className="flex items-baseline gap-3 mb-2">
                        <span className="font-display text-3xl sm:text-5xl leading-none text-[#c93828] select-none">
                          {String(activeStop.questionNumber).padStart(2, '0')}
                        </span>
                        <label
                          htmlFor={`q-${activeStop.id}`}
                          className="font-display text-xl sm:text-2xl uppercase leading-tight text-[#211613]"
                        >
                          {activeStop.prompt}
                        </label>
                      </div>

                      {activeStop.helper && (
                        <p className="font-mono-tech text-[11px] sm:text-xs leading-relaxed text-[#5e4438] mb-4 pl-1 border-l-2 border-[#c93828]/50 ml-1">
                          {activeStop.helper}
                        </p>
                      )}

                      <div className="mt-4">
                        <input
                          id={`q-${activeStop.id}`}
                          type={activeStop.inputType || 'text'}
                          maxLength={activeStop.id === 'fullName' ? MAX_NAME_LENGTH : undefined}
                          value={activeAnswerStr}
                          onChange={(e) => setFieldValue(activeStop.id, e.target.value)}
                          onBlur={() => {
                            const cleaned = activeAnswerStr.trim();
                            const normalized =
                              activeStop.id === 'regNumber' ? cleaned.toUpperCase() : cleaned;
                            if (normalized !== activeAnswerStr) {
                              setFieldValue(activeStop.id, normalized);
                            }
                          }}
                          placeholder={activeStop.placeholder}
                          aria-invalid={activeFieldError ? true : undefined}
                          className="castle-input-washi"
                        />
                        {activeFieldError && (
                          <p
                            role="alert"
                            className="mt-2 font-mono-tech text-[11px] font-bold text-[#c93828]"
                          >
                            {activeFieldError}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Pinned Washi Footer */}
                    <div className="shrink-0 px-5 py-3 sm:px-7 sm:py-3.5 bg-[#f2e2c4] border-t-[2.5px] border-[#211613] flex items-center justify-between gap-2 font-mono-tech text-[10px] sm:text-[11px] uppercase tracking-[0.14em]">
                      <span className="text-[#6c5244]">
                        {activeAnswered ? '' : 'UNANSWERED'}
                      </span>
                      <div className="flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          onClick={() => onJumpToStop(activeStop.index - 1)}
                          className="px-3 py-1.5 bg-[#fbf1dc] hover:bg-[#211613] hover:text-[#fbf1dc] text-[#211613] border-2 border-[#211613] font-bold transition-colors cursor-pointer active:translate-y-0.5 inline-flex items-center justify-center gap-1.5"
                        >
                          <ArrowLeft className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                          PREV
                        </button>
                        <button
                          type="button"
                          onClick={() => onJumpToStop(activeStop.index + 1)}
                          className="px-4 py-1.5 bg-[#211613] hover:bg-[#c93828] text-[#fbf1dc] border-2 border-[#211613] shadow-[3px_3px_0px_#c93828] font-bold transition-colors cursor-pointer active:translate-y-0.5 inline-flex items-center justify-center gap-1.5"
                        >
                          {activeStop.localIndex === activeStop.localCount - 1
                            ? 'NEXT: SECTION B'
                            : 'NEXT'}
                          <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* =================================================================
                  3. WING II (SECTION B, Q9–Q12) - ARCHITECTURAL SKETCH MAP FOLIO (IMAGE 1!)
                 ================================================================= */}
              {activeStop.kind === 'question' && activeStop.sectionId === 'B' && (
                <div className="relative bg-[#faf4e8] text-[#181312] border-[3px] border-[#181312] flex flex-col max-h-[78dvh] sm:max-h-[84dvh] overflow-hidden pattern-sketch-grid">
                  <SketchCrosshairSVG />

                  {/* Hand-Inked Architectural Map Header Bar */}
                  <div className="relative z-10 shrink-0 px-5 py-2.5 sm:px-6 bg-[#f1e7d5] border-b-[2.5px] border-[#181312] pattern-pencil-hatch flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[10px] sm:text-[11px] uppercase tracking-[0.15em]">
                    <div className="flex items-center gap-2.5 bg-[#faf4e8] px-2.5 py-1 border-2 border-[#181312]">
                      <span className="w-5 h-5 flex items-center justify-center bg-[#181312] text-[#faf4e8] font-serif font-bold text-xs">
                        {CASTLE_SECTIONS.B.kanji}
                      </span>
                      <span className="text-[#181312] font-bold">
                        {activeStop.tagLabel || 'SECTION B // TECHNICAL'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 bg-[#faf4e8] px-2 py-1 border-2 border-[#181312]">
                      <span className="px-1.5 py-0.5 bg-[#c93828] text-[#fff8ec] font-bold text-[9px]">
                        REQUIRED
                      </span>
                      <span className="text-[#181312] font-bold">
                        {String(activeStop.questionNumber).padStart(2, '0')} / {TOTAL_QUESTIONS}
                      </span>
                    </div>
                  </div>

                  {/* Sketch Map Body */}
                  <div
                    ref={panelScrollRef}
                    className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7 sm:py-6"
                  >
                    <div className="flex items-start gap-3.5 mb-3">
                      <div className="shrink-0 w-12 h-12 sm:w-14 sm:h-14 border-[2.5px] border-[#181312] bg-[#fffdf8] flex flex-col items-center justify-center leading-none shadow-[3px_3px_0px_#c93828]">
                        <span className="font-mono-tech text-[8px] font-bold text-[#c93828] tracking-widest">
                          MAP
                        </span>
                        <span className="font-display text-xl sm:text-2xl text-[#181312]">
                          {String(activeStop.questionNumber).padStart(2, '0')}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <label
                          htmlFor={`q-${activeStop.id}`}
                          className="block font-display text-lg sm:text-2xl leading-snug text-[#181312]"
                        >
                          {activeStop.prompt}
                        </label>
                        {activeStop.helper && (
                          <p className="font-mono-tech text-[11px] sm:text-xs leading-relaxed text-[#4f423c] mt-1.5">
                            {activeStop.helper}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Q9 Interactive Ink-Stamp Domain Matrix */}
                    {activeStop.inputType === 'checkboxes' && activeStop.options && (
                      <div className="mt-4">
                        <div className="flex items-center justify-between mb-2 font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#594b45]">
                          <span>PLOT TECHNICAL DOMAINS</span>
                          <span className="px-2 py-0.5 bg-[#181312] text-[#faf4e8] font-bold">
                            {selectedDomainsCount} PLOTTED
                          </span>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                          {activeStop.options.map((opt) => {
                            const selected =
                              Array.isArray(answers.domains) && answers.domains.includes(opt);
                            const code = DOMAIN_CODES[opt] || '++';
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => toggleDomain(opt)}
                                aria-pressed={selected}
                                className={`text-left px-2.5 py-2 border-2 font-mono-tech text-[11px] transition-all cursor-pointer flex items-center gap-2 ${
                                  selected
                                    ? 'bg-[#181312] text-[#faf4e8] border-[#181312] font-bold shadow-[3px_3px_0px_#c93828] -translate-y-0.5'
                                    : 'bg-[#fffdf8] text-[#181312] border-[#181312]/65 hover:border-[#c93828]'
                                }`}
                              >
                                <span
                                  className={`px-1.5 py-0.5 text-[9px] font-bold border leading-none shrink-0 ${
                                    selected
                                      ? 'bg-[#c93828] text-[#fff8ec] border-[#c93828]'
                                      : 'bg-[#f1e7d5] text-[#181312] border-[#181312]'
                                  }`}
                                >
                                  {code}
                                </span>
                                <span className="leading-tight">{opt}</span>
                              </button>
                            );
                          })}
                        </div>

                        {Array.isArray(answers.domains) && answers.domains.includes('Other') && (
                          <input
                            type="text"
                            value={otherDomainText}
                            onChange={(e) => {
                              userDirtyRef.current = true;
                              setOtherDomainText(e.target.value);
                            }}
                            placeholder="Specify other technical domain(s)..."
                            className="castle-input-sketch mt-3"
                          />
                        )}
                      </div>
                    )}

                    {/* Q10–Q12 Architectural Drafting Sheet Textarea */}
                    {activeStop.inputType === 'textarea' && (
                      <div className="mt-4">
                        <textarea
                          id={`q-${activeStop.id}`}
                          rows={4}
                          value={activeAnswerStr}
                          onChange={(e) => setFieldValue(activeStop.id, e.target.value)}
                          onPaste={(e) => handleSubjectivePaste(activeStop.id, e)}
                          onDrop={(e) => handleSubjectiveDrop(activeStop.id, e)}
                          onBeforeInput={(e) => handleSubjectiveBeforeInput(activeStop.id, e)}
                          placeholder={activeStop.placeholder}
                          className="castle-input-sketch pattern-washi-lines resize-y min-h-[120px] max-h-[240px]"
                        />
                        <div className="mt-1.5 flex justify-end font-mono-tech text-[10px] text-[#594b45] uppercase tracking-[0.14em]">
                          {activeWordCount} {activeWordCount === 1 ? 'WORD' : 'WORDS'} DRAFTED
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Pinned Sketch Map Footer */}
                  <div className="relative z-10 shrink-0 px-5 py-3 sm:px-7 sm:py-3.5 bg-[#f1e7d5] border-t-[2.5px] border-[#181312] flex items-center justify-between gap-2 font-mono-tech text-[10px] sm:text-[11px] uppercase tracking-[0.14em]">
                    <span className="text-[#594b45]">
                      {activeAnswered ? '' : 'UNANSWERED'}
                    </span>
                    <div className="flex items-center gap-2 ml-auto">
                      <button
                        type="button"
                        onClick={() => onJumpToStop(activeStop.index - 1)}
                        className="px-3 py-1.5 bg-[#faf4e8] hover:bg-[#181312] hover:text-[#faf4e8] text-[#181312] border-2 border-[#181312] font-bold transition-colors cursor-pointer active:translate-y-0.5 inline-flex items-center justify-center gap-1.5"
                      >
                        <ArrowLeft className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                        PREV
                      </button>
                      <button
                        type="button"
                        onClick={() => onJumpToStop(activeStop.index + 1)}
                        className="px-4 py-1.5 bg-[#181312] hover:bg-[#c93828] text-[#faf4e8] border-2 border-[#181312] shadow-[3px_3px_0px_#c93828] font-bold transition-colors cursor-pointer active:translate-y-0.5 inline-flex items-center justify-center gap-1.5"
                      >
                        {activeStop.localIndex === activeStop.localCount - 1
                          ? 'NEXT: SECTION C'
                          : 'NEXT'}
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* =================================================================
                  4. WING III (SECTION C, Q13–Q15) - DOMA'S LOTUS TEMPLE CASE SCROLLS (IMAGE 3!)
                 ================================================================= */}
              {activeStop.kind === 'question' && activeStop.sectionId === 'C' && (
                <div className="relative bg-[#07161a] text-[#f4f7f2] border-[3px] border-[#7ce6c8] flex flex-col max-h-[78dvh] sm:max-h-[84dvh] overflow-hidden pattern-lotus-ripple">
                  {/* Luminous Emerald & Temple-Vermilion Header Band */}
                  <div className="shrink-0 px-5 py-3 sm:px-7 bg-gradient-to-r from-[#0a242b] via-[#122e36] to-[#361b18] text-[#fff8ec] border-b-[2.5px] border-[#7ce6c8] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-7 h-7 flex items-center justify-center bg-[#2ca889] text-[#061418] font-serif font-bold text-sm border-2 border-[#fff8ec]">
                        {CASTLE_SECTIONS.C.kanji}
                      </span>
                      <span className="font-display text-xs sm:text-sm uppercase tracking-[0.12em] text-[#e6fff7]">
                        {activeStop.tagLabel || 'LOTUS TEMPLE // CASE STUDY'}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 bg-[#f06834] text-[#fff8ec] border border-[#fff8ec] font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em]">
                      Q{String(activeStop.questionNumber).padStart(2, '0')} / {TOTAL_QUESTIONS}
                    </span>
                  </div>

                  {/* Case Study Body + High-Contrast Parchment Sketchpad Inset */}
                  <div
                    ref={panelScrollRef}
                    className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 sm:px-7 sm:py-5 space-y-3.5"
                  >
                    <TrialSchematicStrip variant={activeStop.cardVariant} />

                    <div>
                      <label
                        htmlFor={`q-${activeStop.id}`}
                        className="block font-display text-base sm:text-xl leading-snug text-[#fffaf0]"
                      >
                        <span className="text-[#7ce6c8] mr-2">CASE {activeStop.localIndex + 1}:</span>
                        {activeStop.prompt}
                      </label>
                      {activeStop.helper && (
                        <p className="font-mono-tech text-[11px] sm:text-xs leading-relaxed text-[#a6ddff] mt-1.5">
                          {activeStop.helper}
                        </p>
                      )}
                    </div>

                    {/* Bright Washi Drafting Pad Inset pinned onto Doma's Lotus Temple Board */}
                    <div className="pt-1">
                      <div className="flex items-center justify-between mb-1.5 font-mono-tech text-[10px] uppercase tracking-[0.16em]">
                        <span className="text-[#7ce6c8] font-bold">YOUR ARCHITECTURE NOTES</span>
                        <span className="text-[#a6ddff]/85">
                          {activeWordCount} {activeWordCount === 1 ? 'WORD' : 'WORDS'}
                        </span>
                      </div>
                      <textarea
                        id={`q-${activeStop.id}`}
                        rows={4}
                        value={activeAnswerStr}
                        onChange={(e) => setFieldValue(activeStop.id, e.target.value)}
                        onPaste={(e) => handleSubjectivePaste(activeStop.id, e)}
                        onDrop={(e) => handleSubjectiveDrop(activeStop.id, e)}
                        onBeforeInput={(e) => handleSubjectiveBeforeInput(activeStop.id, e)}
                        placeholder={activeStop.placeholder}
                        className="castle-input-lotus resize-y min-h-[124px] max-h-[240px]"
                      />
                    </div>
                  </div>

                  {/* Pinned Lotus Temple Footer */}
                  <div className="shrink-0 px-5 py-3 sm:px-7 sm:py-3.5 bg-[#051014] border-t-2 border-[#7ce6c8]/40 flex items-center justify-between gap-2 font-mono-tech text-[10px] sm:text-[11px] uppercase tracking-[0.14em]">
                    <span className="text-[#a6ddff]/65">
                      {activeAnswered ? '' : 'UNANSWERED'}
                    </span>
                    <div className="flex items-center gap-2 ml-auto">
                      <button
                        type="button"
                        onClick={() => onJumpToStop(activeStop.index - 1)}
                        className="px-3 py-1.5 bg-[#0d262e] hover:bg-[#173b46] text-[#e6fff7] border-2 border-[#7ce6c8]/60 font-bold transition-colors cursor-pointer active:translate-y-0.5 inline-flex items-center justify-center gap-1.5"
                      >
                        <ArrowLeft className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                        PREV
                      </button>
                      <button
                        type="button"
                        onClick={() => onJumpToStop(activeStop.index + 1)}
                        className="px-4 py-1.5 bg-[#f06834] hover:bg-[#ff7f4d] text-[#fff8ec] border-2 border-[#fff8ec] shadow-[3px_3px_0px_#38c49e] font-bold transition-colors cursor-pointer active:translate-y-0.5 inline-flex items-center justify-center gap-1.5"
                      >
                        {activeStop.localIndex === activeStop.localCount - 1
                          ? 'NEXT: SECTION D'
                          : 'NEXT CASE'}
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* =================================================================
                  5. WING IV (SECTION D, Q16–Q21) - GOLD-LEAF BYOBU & SAKURA FOLIO
                 ================================================================= */}
              {activeStop.kind === 'question' && activeStop.sectionId === 'D' && (
                <div className="relative bg-[#1b1214] text-[#fbf1dc] border-[3px] border-[#e8c26b] flex flex-col max-h-[78dvh] sm:max-h-[84dvh] overflow-hidden">
                  {/* Decorative Gold Seigaiha Wave Top Crest */}
                  <div className="shrink-0 bg-[#130c0e] border-b-2 border-[#e8c26b]/55">
                    <div className="px-5 pt-3 pb-1.5 sm:px-7 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 flex items-center justify-center bg-[#e8c26b] text-[#1b1214] font-serif font-bold text-sm border-2 border-[#fbf1dc]">
                          {CASTLE_SECTIONS.D.kanji}
                        </span>
                        <span className="font-mono-tech text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.16em] text-[#edb8c4]">
                          {activeStop.tagLabel || 'SECTION D // VISION'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em]">
                        {activeStop.optionalTag ? (
                          <span className="px-2 py-0.5 bg-[#edb8c4]/20 border border-[#edb8c4] text-[#edb8c4]">
                            OPTIONAL
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-[#e8c26b]/18 border border-[#e8c26b] text-[#e8c26b]">
                            REQUIRED
                          </span>
                        )}
                        <span className="text-[#fbf1dc]">
                          {String(activeStop.questionNumber).padStart(2, '0')} / {TOTAL_QUESTIONS}
                        </span>
                      </div>
                    </div>
                    <SeigaihaBandSVG />
                  </div>

                  {/* Folding Byobu Folio Body */}
                  <div
                    ref={panelScrollRef}
                    className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7 sm:py-6"
                  >
                    <div className="border-l-4 border-[#edb8c4] pl-4 mb-4">
                      <span className="block font-mono-tech text-[10px] font-bold uppercase tracking-[0.2em] text-[#e8c26b] mb-1">
                        REFLECTION {activeStop.localIndex + 1} OF {activeStop.localCount}
                      </span>
                      <label
                        htmlFor={`q-${activeStop.id}`}
                        className="block font-display text-lg sm:text-2xl leading-snug text-[#fff8ec]"
                      >
                        {activeStop.prompt}
                      </label>
                    </div>

                    {activeStop.inputType === 'textarea' ? (
                      <textarea
                        id={`q-${activeStop.id}`}
                        rows={4}
                        value={activeAnswerStr}
                        onChange={(e) => setFieldValue(activeStop.id, e.target.value)}
                        onPaste={(e) => handleSubjectivePaste(activeStop.id, e)}
                        onDrop={(e) => handleSubjectiveDrop(activeStop.id, e)}
                        onBeforeInput={(e) => handleSubjectiveBeforeInput(activeStop.id, e)}
                        placeholder={activeStop.placeholder}
                        className="castle-input-folio resize-y min-h-[120px] max-h-[240px]"
                      />
                    ) : (
                      <input
                        id={`q-${activeStop.id}`}
                        type={activeStop.inputType || 'text'}
                        value={activeAnswerStr}
                        onChange={(e) => setFieldValue(activeStop.id, e.target.value)}
                        placeholder={activeStop.placeholder}
                        className="castle-input-folio"
                      />
                    )}
                  </div>

                  {/* Pinned Byobu Footer */}
                  <div className="shrink-0 px-5 py-3 sm:px-7 sm:py-3.5 bg-[#130c0e] border-t-2 border-[#e8c26b]/45 flex items-center justify-between gap-2 font-mono-tech text-[10px] sm:text-[11px] uppercase tracking-[0.14em]">
                    <span className="text-[#fbf1dc]/55">
                      {activeAnswered ? '' : 'UNANSWERED'}
                    </span>
                    <div className="flex items-center gap-2 ml-auto">
                      <button
                        type="button"
                        onClick={() => onJumpToStop(activeStop.index - 1)}
                        className="px-3 py-1.5 bg-[#261a1d] hover:bg-[#382529] text-[#fbf1dc] border-2 border-[#e8c26b]/55 font-bold transition-colors cursor-pointer active:translate-y-0.5 inline-flex items-center justify-center gap-1.5"
                      >
                        <ArrowLeft className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                        PREV
                      </button>
                      <button
                        type="button"
                        onClick={() => onJumpToStop(activeStop.index + 1)}
                        className="px-4 py-1.5 bg-[#edb8c4] hover:bg-[#f6ccd6] text-[#1b1214] border-2 border-[#fbf1dc] shadow-[3px_3px_0px_#e8c26b] font-bold transition-colors cursor-pointer active:translate-y-0.5 inline-flex items-center justify-center gap-1.5"
                      >
                        {activeStop.index === CASTLE_STOPS.length - 2
                          ? 'ENTER COMPASS ARENA'
                          : 'NEXT'}
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* =================================================================
                  6. FINAL CHAMBER - AKAZA'S COMPASS ARENA & DOSSIER DISPATCH (IMAGE 2!)
                 ================================================================= */}
              {activeStop.kind === 'submit' && (
                <div className="relative bg-[#fbf1dc] text-[#1a1418] border-[3px] border-[#101828] flex flex-col max-h-[80dvh] sm:max-h-[85dvh] overflow-hidden">
                  {/* Fire-Above / Ice-Compass-Below Split Masthead */}
                  <div className="relative shrink-0 px-5 py-3.5 sm:px-7 bg-gradient-to-r from-[#2c120a] via-[#131929] to-[#0a1e36] text-[#fbf1dc] border-b-[3px] border-[#52b8f5] flex items-center justify-between gap-3 overflow-hidden">
                    <AkazaCompassSVG />
                    <div className="relative z-10 flex items-center gap-2.5">
                      <span className="w-8 h-8 flex items-center justify-center bg-[#2e8fd6] text-[#fff8ec] font-serif font-bold text-base border-2 border-[#fff8ec] shadow-[2px_2px_0px_#f4943a]">
                        {submittedAt ? '済' : '羅'}
                      </span>
                      <div>
                        <span className="block font-mono-tech text-[9.5px] font-bold tracking-[0.18em] text-[#72c8ff] uppercase">
                          FINAL CHAMBER // AKAZA&apos;S COMPASS ARENA
                        </span>
                        <span className="block font-display text-sm sm:text-base uppercase text-[#fff7e6]">
                          {submittedAt ? 'DISPATCH SEALED' : 'FINAL DOSSIER REVIEW'}
                        </span>
                      </div>
                    </div>
                    <span className="relative z-10 px-2.5 py-1 bg-[#f4943a] text-[#140a08] font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em] border-2 border-[#fff7e6]">
                      {answeredCount}/{TOTAL_QUESTIONS}
                    </span>
                  </div>

                  <div
                    ref={panelScrollRef}
                    className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7 sm:py-6 pattern-washi-lines"
                  >
                    {submittedAt ? (
                      <div className="text-center py-2">
                        <div className="inline-flex items-center justify-center mb-4">
                          <span className="castle-hanko-ink w-16 h-16 text-3xl rotate-[-4deg]">
                            済
                          </span>
                        </div>
                        <p className="font-mono-tech text-[11px] font-bold uppercase tracking-[0.2em] text-[#c93828] mb-1">
                          APPLICATION SEALED // ANIME REALM TECH TEAM
                        </p>
                        <h2 className="font-display text-2xl sm:text-4xl uppercase text-[#211613] mb-3">
                          DISPATCHED INTO THE CASTLE
                        </h2>
                        <p className="font-mono-tech text-xs sm:text-sm text-[#4a342b] max-w-lg mx-auto leading-relaxed mb-6">
                          Thank you
                          {typeof answers.fullName === 'string' && answers.fullName.trim()
                            ? `, ${answers.fullName.trim()}`
                            : ''}
                          ! Your technical recruitment dossier ({answeredCount}/{TOTAL_QUESTIONS}{' '}
                          answered) has been recorded. We&apos;ll reach out via email soon.
                        </p>

                        <div className="flex flex-wrap items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={handleCopySummary}
                            className="px-4 py-2.5 bg-[#fff9ec] hover:bg-[#211613] hover:text-[#fbf1dc] text-[#211613] border-2 border-[#211613] shadow-[3px_3px_0px_#211613] font-mono-tech text-xs font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                          >
                            {copiedReceipt ? 'COPIED JSON ✓' : 'COPY RECEIPT JSON'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSubmittedAt(null)}
                            className="px-4 py-2.5 bg-transparent hover:bg-[#edb8c4]/45 text-[#211613] border-2 border-[#211613] font-mono-tech text-xs font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                          >
                            EDIT ANSWERS
                          </button>
                          <button
                            type="button"
                            onClick={onExitCastle}
                            className="px-5 py-2.5 bg-[#c93828] hover:bg-[#e0462e] text-[#fff8eb] border-2 border-[#211613] shadow-[4px_4px_0px_#211613] font-mono-tech text-xs font-bold uppercase tracking-[0.14em] cursor-pointer inline-flex items-center justify-center gap-1.5"
                          >
                            ASCEND TO SAKURA STREET
                            <ArrowUp className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <h2 className="font-display text-2xl sm:text-3xl uppercase leading-tight text-[#211613] mb-1.5">
                          STAMP &amp; SUBMIT YOUR DOSSIER
                        </h2>
                        <p className="font-mono-tech text-xs text-[#593f34] leading-relaxed mb-4">
                          Inspect all four sections below. Click any section to revisit it, or submit your application when ready.
                        </p>

                        {/* 4-Wing Stamp Breakdown Grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
                          {wingStats.map((w) => {
                            const wingReady = w.reqMissing === 0;
                            return (
                              <button
                                key={w.secId}
                                type="button"
                                onClick={() => onJumpToStop(w.firstStopIndex)}
                                className="text-left p-2.5 bg-[#fff9ec] hover:bg-[#f5e4c4] border-2 border-[#211613] shadow-[3px_3px_0px_#211613] transition-colors cursor-pointer"
                              >
                                <div className="flex items-center justify-between mb-1.5">
                                  <span
                                    className="w-6 h-6 flex items-center justify-center font-serif font-bold text-xs text-[#fff7e6] border border-[#211613]"
                                    style={{ backgroundColor: w.meta.accentHex }}
                                  >
                                    {w.meta.kanji}
                                  </span>
                                  <span
                                    className={`font-mono-tech text-[9px] font-bold px-1.5 py-0.5 border ${
                                      wingReady
                                        ? 'bg-[#211613] text-[#f4b459] border-[#211613]'
                                        : 'bg-[#c93828]/15 text-[#c93828] border-[#c93828]'
                                    }`}
                                  >
                                    {wingReady ? 'OK ✓' : `-${w.reqMissing}`}
                                  </span>
                                </div>
                                <span className="block font-display text-xs uppercase text-[#211613] leading-tight">
                                  {w.meta.shortTitle}
                                </span>
                                <span className="block font-mono-tech text-[10px] text-[#6c4f41] mt-0.5">
                                  {w.answered}/{w.total} filled
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Overall Completion Meter + Missing Required Jump Chips */}
                        <div className="bg-[#fff9ec] border-2 border-[#211613] p-3.5 mb-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech text-xs mb-2">
                            <span>
                              REQUIRED:{' '}
                              <strong className={missingRequired.length === 0 ? 'text-[#2b6b3e]' : 'text-[#c93828]'}>
                                {requiredAnswered} / {requiredTotal}
                              </strong>
                            </span>
                            <span className="text-[#5e4438]">
                              TOTAL: <strong>{answeredCount} / {TOTAL_QUESTIONS}</strong>
                            </span>
                          </div>
                          <div className="w-full h-3 bg-[#e6d5b5] border-2 border-[#211613] overflow-hidden">
                            <div
                              className="h-full bg-[#c93828] transition-all duration-300"
                              style={{ width: `${Math.round((answeredCount / TOTAL_QUESTIONS) * 100)}%` }}
                            />
                          </div>

                          {missingRequired.length > 0 && (
                            <div className="mt-3 pt-2.5 border-t border-dashed border-[#211613]/25">
                              <p
                                className={`font-mono-tech text-[10.5px] uppercase tracking-[0.08em] mb-2 ${
                                  showMissingAlert ? 'text-[#c93828] font-bold' : 'text-[#5e4438]'
                                }`}
                              >
                                {showMissingAlert
                                  ? 'Complete these required stops before sealing (click any to fly there):'
                                  : 'Pending required stops (click to jump):'}
                              </p>
                              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                                {missingRequired.map((ms) => (
                                  <button
                                    key={ms.id}
                                    type="button"
                                    onClick={() => onJumpToStop(ms.index)}
                                    className="px-2 py-1 bg-[#fbf1dc] hover:bg-[#c93828] hover:text-[#fff8eb] text-[#211613] border border-[#211613] font-mono-tech text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                                  >
                                    Q{String(ms.questionNumber).padStart(2, '0')} · {ms.sectionId}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          {invalidStops.length > 0 && (
                            <div className="mt-3 pt-2.5 border-t border-dashed border-[#c93828]/45">
                              <p className="font-mono-tech text-[10.5px] uppercase tracking-[0.08em] mb-2 text-[#c93828] font-bold">
                                Fix invalid fields (click to jump):
                              </p>
                              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                                {invalidStops.map(({ stop, error }) => (
                                  <button
                                    key={stop.id}
                                    type="button"
                                    title={error}
                                    onClick={() => onJumpToStop(stop.index)}
                                    className="px-2 py-1 bg-[#c93828] hover:bg-[#211613] text-[#fff8eb] border border-[#211613] font-mono-tech text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                                  >
                                    Q{String(stop.questionNumber).padStart(2, '0')} · {stop.tagLabel || stop.sectionId}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {submitError && (
                          <p className="mb-4 font-mono-tech text-xs text-[#fff8eb] bg-[#c93828] border-2 border-[#211613] px-3 py-2">
                            {submitError}
                          </p>
                        )}

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                          <button
                            type="button"
                            onClick={() => onJumpToStop(activeStop.index - 1)}
                            className="px-4 py-3 bg-[#fff9ec] hover:bg-[#211613] hover:text-[#fbf1dc] text-[#211613] border-2 border-[#211613] font-mono-tech text-xs font-bold uppercase tracking-[0.14em] transition-colors active:translate-y-0.5 cursor-pointer inline-flex items-center justify-center gap-1.5"
                          >
                            <ArrowLeft className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                            PREV
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={handleSubmit}
                            className="flex-1 px-6 py-3 bg-[#c93828] hover:bg-[#e0462e] disabled:opacity-60 text-[#fff8eb] border-[3px] border-[#211613] shadow-[5px_5px_0px_#211613] font-display text-base sm:text-lg uppercase tracking-wider transition-transform active:translate-y-0.5 cursor-pointer inline-flex items-center justify-center gap-2"
                          >
                            {submitting ? (
                              'SEALING DOSSIER...'
                            ) : (
                              <>
                                STAMP &amp; SUBMIT APPLICATION
                                <ArrowRight className="w-4 h-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export default memo(InfinityCastleForm);
