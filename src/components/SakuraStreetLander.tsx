'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  initSakuraScene,
  type CastleFrameState,
  type SakuraSceneController,
  type SceneMode,
} from '@/lib/sakuraScene';
import { CASTLE_JUMPS, CASTLE_STOPS, type CastleSectionId } from '@/lib/questionnaireData';
import InfinityCastleForm from './InfinityCastleForm';

const LOGO_SRC: string | null = null;

export default function SakuraStreetLander() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<SakuraSceneController | null>(null);
  const cardContainerRef = useRef<HTMLDivElement | null>(null);

  const [theme, setTheme] = useState<'day' | 'night'>('day');
  const [petalsOn] = useState(true);
  const [showScrollPrompt, setShowScrollPrompt] = useState(true);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [sceneMode, setSceneMode] = useState<SceneMode>('overworld');
  const [logoLoaded, setLogoLoaded] = useState(false);
  const [logoError, setLogoError] = useState(false);

  // Discrete Castle UI state (only updates when stop/section/jump transitions occur, never 60fps!)
  const [activeStopIndex, setActiveStopIndex] = useState(0);
  const [currentSectionId, setCurrentSectionId] = useState<CastleSectionId>('intro');
  const [isInSectionJump, setIsInSectionJump] = useState(false);
  const [jumpToSection, setJumpToSection] = useState<CastleSectionId | null>(null);
  const [castleScrollStarted, setCastleScrollStarted] = useState(false);

  const lastCastleStateRef = useRef<{
    stopIdx: number;
    secId: CastleSectionId;
    jumping: boolean;
    jumpTo: CastleSectionId | null;
    started: boolean;
  }>({
    stopIdx: 0,
    secId: 'intro',
    jumping: false,
    jumpTo: null,
    started: false,
  });

  const lastDomStyleRef = useRef<{
    hidden: boolean;
    opacity: string;
    scale: string;
    ty: string;
    pointerEvents: string;
    maskActive: boolean;
    maskRadius: string;
  }>({
    hidden: false,
    opacity: '',
    scale: '',
    ty: '',
    pointerEvents: '',
    maskActive: false,
    maskRadius: '',
  });

  const handleCastleFrame = useCallback((state: CastleFrameState) => {
    // 1. Update discrete React state only on transitions
    const prev = lastCastleStateRef.current;
    const started = state.progress >= 0.018;

    if (prev.stopIdx !== state.activeStopIndex) {
      prev.stopIdx = state.activeStopIndex;
      setActiveStopIndex(state.activeStopIndex);
    }
    if (prev.secId !== state.currentSectionId) {
      prev.secId = state.currentSectionId;
      setCurrentSectionId(state.currentSectionId);
    }
    if (prev.jumping !== state.isInSectionJump) {
      prev.jumping = state.isInSectionJump;
      setIsInSectionJump(state.isInSectionJump);
    }
    if (prev.jumpTo !== state.jumpToSection) {
      prev.jumpTo = state.jumpToSection;
      setJumpToSection(state.jumpToSection);
    }
    if (prev.started !== started) {
      prev.started = started;
      setCastleScrollStarted(started);
    }

    // 2. Drive 60fps overworld-style depth pop-in & true 45-degree halftone alpha-mask dissolve directly on DOM
    const lastDom = lastDomStyleRef.current;
    const el = cardContainerRef.current;
    if (el) {
      const isHidden = state.activeStopIndex < 0 || state.isInSectionJump;
      if (isHidden) {
        if (!lastDom.hidden) {
          lastDom.hidden = true;
          if (lastDom.opacity !== '0') {
            lastDom.opacity = '0';
            el.style.opacity = '0';
          }
          if (lastDom.pointerEvents !== 'none') {
            lastDom.pointerEvents = 'none';
            el.style.pointerEvents = 'none';
          }
          if (lastDom.ty !== '20.0' || lastDom.scale !== '0.8400') {
            lastDom.ty = '20.0';
            lastDom.scale = '0.8400';
            el.style.transform = 'translate3d(0px, 20px, 0px) scale(0.84)';
          }
          if (lastDom.maskActive) {
            lastDom.maskActive = false;
            lastDom.maskRadius = '';
            el.classList.remove('castle-halftone-mask-active');
            el.style.removeProperty('--ht-r');
          }
        }
      } else {
        const d = state.activeDissolve;
        const depth = state.activeDepthProgress; // -1 approaching, 0 focused, +1 exiting past camera
        const scaleNum = depth < 0 ? 1 + depth * 0.22 : 1 + depth * 0.16;
        const tyNum = -depth * 24;
        // Match Surface textHalftoneFrag fade curve: dots stay crisp while shrinking, then fade smoothly
        const fadeT = Math.max(0, Math.min(1, (d - 0.32) / 0.68));
        const smoothFade = fadeT * fadeT * (3 - 2 * fadeT);
        const opacityNum = Math.max(0, Math.min(1, 1 - smoothFade));

        const opacityStr = opacityNum.toFixed(3);
        const tyStr = tyNum.toFixed(1);
        const scaleStr = scaleNum.toFixed(4);
        const pointerEventsStr = d < 0.35 ? 'auto' : 'none';
        const shouldMask = d > 0.008 && d < 0.995;

        lastDom.hidden = false;
        if (lastDom.opacity !== opacityStr) {
          lastDom.opacity = opacityStr;
          el.style.opacity = opacityStr;
        }
        if (lastDom.ty !== tyStr || lastDom.scale !== scaleStr) {
          lastDom.ty = tyStr;
          lastDom.scale = scaleStr;
          el.style.transform = `translate3d(0px, ${tyStr}px, 0px) scale(${scaleStr})`;
        }
        if (lastDom.pointerEvents !== pointerEventsStr) {
          lastDom.pointerEvents = pointerEventsStr;
          el.style.pointerEvents = pointerEventsStr;
        }
        if (shouldMask) {
          if (!lastDom.maskActive) {
            lastDom.maskActive = true;
            el.classList.add('castle-halftone-mask-active');
          }
          const radiusStr = `${Math.max(0, (1 - d) * 5.2).toFixed(2)}px`;
          if (lastDom.maskRadius !== radiusStr) {
            lastDom.maskRadius = radiusStr;
            el.style.setProperty('--ht-r', radiusStr);
          }
        } else if (lastDom.maskActive) {
          lastDom.maskActive = false;
          lastDom.maskRadius = '';
          el.classList.remove('castle-halftone-mask-active');
          el.style.removeProperty('--ht-r');
        }
      }
    }
  }, []);

  useEffect(() => {
    if (!canvasRef.current) return;
    const ctrl = initSakuraScene(THREE, canvasRef.current, {
      onOverworldThresholds: ({ showScrollPrompt: sp, showBackToTop: bt }) => {
        setShowScrollPrompt(sp);
        setShowBackToTop(bt);
      },
      onApplyClick: () => {
        controllerRef.current?.enterCastle();
      },
      onModeChange: (mode) => {
        setSceneMode(mode);
        if (mode === 'castle') {
          lastCastleStateRef.current = {
            stopIdx: 0,
            secId: 'intro',
            jumping: false,
            jumpTo: null,
            started: false,
          };
          lastDomStyleRef.current = {
            hidden: false,
            opacity: '',
            scale: '',
            ty: '',
            pointerEvents: '',
            maskActive: false,
            maskRadius: '',
          };
          setActiveStopIndex(0);
          setCurrentSectionId('intro');
          setIsInSectionJump(false);
          setJumpToSection(null);
          setCastleScrollStarted(false);
        }
      },
      onCastleFrame: handleCastleFrame,
    });
    controllerRef.current = ctrl;
    return () => {
      ctrl.dispose();
      controllerRef.current = null;
    };
  }, [handleCastleFrame]);

  const prevModeRef = useRef<SceneMode>('overworld');

  // Sync scroll position & track height cleanly right after React commits mode change
  useEffect(() => {
    const prevMode = prevModeRef.current;
    prevModeRef.current = sceneMode;

    if (sceneMode === 'castle') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      controllerRef.current?.syncScrollNow(true);
    } else if (sceneMode === 'overworld' && prevMode === 'ascending') {
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo({ top: maxScroll, behavior: 'instant' as ScrollBehavior });
      controllerRef.current?.syncScrollNow(true);
    }
  }, [sceneMode]);

  // Sync document data-theme cleanly between Overworld (day/night) and Infinity Castle (dark castle)
  useEffect(() => {
    if (sceneMode === 'castle' || sceneMode === 'descending') {
      document.body.setAttribute('data-theme', 'castle');
    } else {
      document.body.setAttribute('data-theme', theme);
    }
    controllerRef.current?.applyTheme(theme);
  }, [theme, sceneMode]);

  useEffect(() => {
    controllerRef.current?.setPetals(petalsOn);
  }, [petalsOn]);

  // Lock Castle 3D camera/scroll while an input inside the form is focused (mobile virtual keyboard safety)
  useEffect(() => {
    if (sceneMode !== 'castle') {
      controllerRef.current?.setFormFocused(false);
      return;
    }

    let rafId: number | null = null;
    const cancelPending = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const isCastleInput = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') return false;
      const container = cardContainerRef.current;
      return Boolean(container && container.contains(target));
    };

    const handleFocusIn = (e: FocusEvent) => {
      cancelPending();
      controllerRef.current?.setFormFocused(isCastleInput(e.target ?? document.activeElement));
    };

    const handleFocusOut = (e: FocusEvent) => {
      cancelPending();
      if (isCastleInput(e.relatedTarget)) {
        controllerRef.current?.setFormFocused(true);
        return;
      }
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        controllerRef.current?.setFormFocused(isCastleInput(document.activeElement));
      });
    };

    controllerRef.current?.setFormFocused(isCastleInput(document.activeElement));
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    return () => {
      cancelPending();
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      controllerRef.current?.setFormFocused(false);
    };
  }, [sceneMode]);

  const releaseMobileFormFocus = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      const tag = document.activeElement.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        document.activeElement.blur();
      }
    }
    controllerRef.current?.setFormFocused(false);
  }, []);

  const scrollToTop = useCallback(() => {
    releaseMobileFormFocus();
    if (controllerRef.current) {
      controllerRef.current.scrollToProgress(0, 950);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [releaseMobileFormFocus]);

  const handleJumpToStop = useCallback(
    (stopIndex: number) => {
      const clampedIdx = Math.max(0, Math.min(CASTLE_STOPS.length - 1, stopIndex));
      const stop = CASTLE_STOPS[clampedIdx];
      if (!stop) return;

      releaseMobileFormFocus();

      const prevIdx = lastCastleStateRef.current.stopIdx;
      const prevStop =
        prevIdx >= 0 && prevIdx < CASTLE_STOPS.length ? CASTLE_STOPS[prevIdx] : null;
      const isAdjacent = prevStop !== null && Math.abs(clampedIdx - prevIdx) === 1;
      const minU = prevStop ? Math.min(prevStop.centerU, stop.centerU) : 0;
      const maxU = prevStop ? Math.max(prevStop.centerU, stop.centerU) : 0;
      const crossesJump =
        prevStop !== null &&
        CASTLE_JUMPS.some((j) => j.startU >= minU - 0.0001 && j.endU <= maxU + 0.0001);

      let durationMs = 780;
      if (isAdjacent && crossesJump) {
        durationMs = 1650;
      } else if (!isAdjacent) {
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const currentU = window.scrollY / maxScroll;
        const distU = Math.abs(stop.centerU - currentU);
        durationMs = Math.round(750 + Math.min(1, distU * 2.2) * 700);
      }

      if (controllerRef.current) {
        controllerRef.current.scrollToProgress(stop.centerU, durationMs);
      } else {
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        window.scrollTo({
          top: Math.round(stop.centerU * maxScroll),
          behavior: 'smooth',
        });
      }
    },
    [releaseMobileFormFocus]
  );

  const handleExitCastle = useCallback(() => {
    controllerRef.current?.exitCastle();
  }, []);

  const isOverworld = sceneMode === 'overworld';
  const isCastle = sceneMode === 'castle';
  const isTransitioning = sceneMode === 'descending' || sceneMode === 'ascending';

  return (
    <>
      <canvas ref={canvasRef} id="sceneCanvas" className="z-0" />
      <div className="comic-frame" aria-hidden="true" />

      {/* TOP-LEFT CLUB LOGO BUTTON (Scrolls to top of current realm) */}
      <button
        type="button"
        onClick={scrollToTop}
        aria-label={isCastle ? 'Back to Castle Entrance' : 'Back to top'}
        title={isCastle ? 'Back to Castle Entrance' : 'Back to top'}
        className="fixed top-4 left-4 sm:top-5 sm:left-5 z-40 w-11 h-11 sm:w-12 sm:h-12 rounded-full manga-tag overflow-hidden flex items-center justify-center cursor-pointer hover:scale-105 active:translate-y-0.5"
      >
        {LOGO_SRC && !logoError && (
          <img
            src={LOGO_SRC}
            alt="Logo"
            onLoad={() => setLogoLoaded(true)}
            onError={() => setLogoError(true)}
            className={`w-full h-full object-cover transition-opacity duration-200 ${logoLoaded ? 'opacity-100' : 'opacity-0 absolute inset-0'}`}
          />
        )}
        {(!LOGO_SRC || !logoLoaded) && (
          <span
            aria-hidden="true"
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-dashed border-current opacity-35 pointer-events-none"
          />
        )}
      </button>

      {/* OVERWORLD THEME TOGGLE (Shown in Overworld only — Castle is locked to Dark Infinity Castle theme) */}
      {isOverworld && (
        <button
          type="button"
          onClick={() => setTheme((t) => (t === 'day' ? 'night' : 'day'))}
          aria-label={theme === 'day' ? 'Switch to night mode' : 'Switch to day mode'}
          aria-pressed={theme === 'night'}
          title={theme === 'day' ? 'Switch to Night mode' : 'Switch to Day mode'}
          className="fixed top-4 right-4 sm:top-5 sm:right-5 z-40 h-11 sm:h-12 p-1 rounded-full manga-tag flex items-center gap-1 cursor-pointer select-none hover:scale-[1.03] active:translate-y-0.5"
        >
          <span
            aria-hidden="true"
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-colors duration-200 ${
              theme === 'day'
                ? 'bg-[var(--pink)] text-[#27292e]'
                : 'opacity-50'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-[18px] sm:h-[18px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="4.2" fill={theme === 'day' ? 'currentColor' : 'none'} />
              <line x1="12" y1="2.2" x2="12" y2="4.6" />
              <line x1="12" y1="19.4" x2="12" y2="21.8" />
              <line x1="2.2" y1="12" x2="4.6" y2="12" />
              <line x1="19.4" y1="12" x2="21.8" y2="12" />
              <line x1="5.07" y1="5.07" x2="6.77" y2="6.77" />
              <line x1="17.23" y1="17.23" x2="18.93" y2="18.93" />
              <line x1="18.93" y1="5.07" x2="17.23" y2="6.77" />
              <line x1="6.77" y1="17.23" x2="5.07" y2="18.93" />
            </svg>
          </span>
          <span
            aria-hidden="true"
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-colors duration-200 ${
              theme === 'night'
                ? 'bg-[var(--pink)] text-[#27292e]'
                : 'opacity-50'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-[18px] sm:h-[18px]" fill={theme === 'night' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />
            </svg>
          </span>
        </button>
      )}

      {/* OVERWORLD SCROLL PROMPTS */}
      {isOverworld && (
        <>
          <div
            className="scroll-prompt-anim fixed bottom-6 left-1/2 z-30 pointer-events-none transition-opacity duration-300"
            style={{ opacity: showScrollPrompt ? 1 : 0 }}
          >
            <div className="manga-tag px-4 py-1.5 rounded-full flex items-center gap-2">
              <span className="font-mono-tech text-[11px] font-bold tracking-[0.18em] uppercase whitespace-nowrap">
                SCROLL TO WALK ↓
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={scrollToTop}
            style={{ opacity: showBackToTop ? 1 : 0, pointerEvents: showBackToTop ? 'auto' : 'none' }}
            className="fixed bottom-5 right-5 z-30 manga-tag px-4 py-2 rounded-full font-mono-tech text-[11px] font-bold tracking-[0.15em] uppercase whitespace-nowrap hover:bg-[var(--pink)] hover:text-[#27292e] transition-all duration-300 cursor-pointer"
          >
            BACK TO TOP ↑
          </button>
        </>
      )}

      {/* BIWA TRANSITION RADIAL VEIL (smoothly masks the exact street-to-shaft handoff!) */}
      {isTransitioning && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-30 pointer-events-none"
          style={{
            opacity: 'var(--biwa-veil, 0)' as unknown as number,
            background:
              'radial-gradient(circle at 50% 52%, rgba(255, 178, 78, 0.34) 0%, rgba(128, 34, 22, 0.72) 48%, rgba(16, 6, 8, 0.96) 88%)',
          }}
        />
      )}

      {/* CINEMATIC DESCENT / ASCENT BANNER */}
      <div
        className={`fixed bottom-8 left-1/2 -translate-x-1/2 z-40 pointer-events-none transition-all duration-500 ease-out ${
          isTransitioning ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
        }`}
      >
        <div className="bg-[#fbf1dc] text-[#211613] border-[3px] border-[#211613] shadow-[6px_6px_0px_#080305] px-5 py-2.5 flex items-center gap-3">
          <span className="castle-hanko-ink w-7 h-7 text-sm">
            {sceneMode === 'ascending' ? '桜' : '城'}
          </span>
          <span className="font-mono-tech text-[11px] font-bold tracking-[0.18em] uppercase text-[#211613]">
            {sceneMode === 'ascending'
              ? 'ASCENDING TO SAKURA STREET...'
              : 'DESCENDING INTO INFINITY CASTLE...'}
          </span>
        </div>
      </div>

      {/* INFINITY CASTLE SCROLL-DRIVEN QUESTIONNAIRE */}
      <InfinityCastleForm
        visible={isCastle}
        activeStopIndex={activeStopIndex}
        currentSectionId={currentSectionId}
        isInSectionJump={isInSectionJump}
        jumpToSection={jumpToSection}
        castleProgress={castleScrollStarted ? 0.05 : 0}
        cardContainerRef={cardContainerRef}
        onJumpToStop={handleJumpToStop}
        onExitCastle={handleExitCastle}
      />

      <div id="scrollTrack" className={isCastle ? 'castle-track' : ''} aria-hidden="true" />
    </>
  );
}
