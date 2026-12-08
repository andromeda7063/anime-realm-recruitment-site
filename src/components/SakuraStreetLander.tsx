'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import * as THREE from 'three';
import {
  initSakuraScene,
  type CastleFrameState,
  type SakuraSceneController,
  type SceneMode,
} from '@/lib/sakuraScene';
import { CASTLE_JUMPS, CASTLE_STOPS, type CastleSectionId } from '@/lib/questionnaireData';
import {
  clearStoredAuthUser,
  loadStoredAuthUser,
  saveStoredAuthUser,
  type AuthMode,
  type AuthUser,
} from '@/lib/auth';
import AccessGate, { type AccessGateMode } from './AccessGate';

const InfinityCastleForm = dynamic(() => import('./InfinityCastleForm'), { ssr: false });
const InfinityCastleExploreHud = dynamic(() => import('./InfinityCastleExploreHud'), { ssr: false });

const PHONE_NOTICE_SESSION_KEY = 'anime_realm_phone_notice_dismissed_v1';
const LOGO_SRC = '/club-logo.webp';

export default function SakuraStreetLander() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<SakuraSceneController | null>(null);
  const cardContainerRef = useRef<HTMLDivElement | null>(null);
  const veilRef = useRef<HTMLDivElement | null>(null);
  const introCurtainRef = useRef<HTMLDivElement | null>(null);
  const lastVeilOpacityRef = useRef<string>('');
  const hasSyncedThemeRef = useRef(false);
  const useHalftoneMaskRef = useRef(true);

  const [sceneReady, setSceneReady] = useState(false);
  const [introCurtainDone, setIntroCurtainDone] = useState(false);
  const [theme, setTheme] = useState<'day' | 'night'>('day');
  const [petalsOn] = useState(true);
  const [showScrollPrompt, setShowScrollPrompt] = useState(true);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [sceneMode, setSceneMode] = useState<SceneMode>('overworld');
  const [castleFormMounted, setCastleFormMounted] = useState(false);

  // Access Gate, Phone Recommendation & VIT Google Auth state
  const [gateResolved, setGateResolved] = useState(false);
  const [showPhoneNotice, setShowPhoneNotice] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('gated');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const [reauthModalOpen, setReauthModalOpen] = useState(false);
  const authModeRef = useRef<AuthMode>('gated');
  authModeRef.current = authMode;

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
    rawDissolve: number;
    rawDepth: number;
  }>({
    hidden: false,
    opacity: '',
    scale: '',
    ty: '',
    pointerEvents: '',
    maskActive: false,
    maskRadius: '',
    rawDissolve: -1,
    rawDepth: NaN,
  });

  useEffect(() => {
    const isPhone = window.innerWidth < 768;
    let dismissed = false;
    try {
      dismissed = window.sessionStorage.getItem(PHONE_NOTICE_SESSION_KEY) === '1';
    } catch {
      // Ignore sessionStorage errors
    }

    const storedUser = loadStoredAuthUser();
    if (storedUser) {
      setAuthUser(storedUser);
      setAuthMode('authenticated');
    } else {
      setAuthMode('gated');
    }

    if (isPhone && !dismissed) {
      setShowPhoneNotice(true);
    }

    setGateResolved(true);
  }, []);

  // Auto-dismiss phone recommendation if user widens window / rotates to desktop width
  useEffect(() => {
    if (!showPhoneNotice) return;
    const onResize = () => {
      if (window.innerWidth >= 768) {
        setShowPhoneNotice(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [showPhoneNotice]);

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cores = navigator.hardwareConcurrency ?? 4;
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
    if (reducedMotion || cores <= 2 || mem <= 2) {
      useHalftoneMaskRef.current = false;
    }
  }, []);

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
    if (authModeRef.current === 'explore') return;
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
        if (
          !lastDom.hidden &&
          Math.abs(lastDom.rawDissolve - d) < 0.0005 &&
          Math.abs(lastDom.rawDepth - depth) < 0.0005
        ) {
          return;
        }
        lastDom.rawDissolve = d;
        lastDom.rawDepth = depth;

        const isPhone = window.innerWidth < 768;
        const scaleNum = depth < 0 ? 1 + depth * 0.22 : 1 + depth * 0.16;
        const tyNum = -depth * 24;
        // Desktop matches Surface textHalftoneFrag fade curve; phone fades earlier/faster to show more of the 3D scene
        const fadeStart = isPhone ? 0.06 : 0.32;
        const fadeT = Math.max(0, Math.min(1, (d - fadeStart) / (1 - fadeStart)));
        const smoothFade = fadeT * fadeT * (3 - 2 * fadeT);
        const opacityNum = Math.max(0, Math.min(1, 1 - smoothFade));

        const opacityStr = opacityNum.toFixed(3);
        const tyStr = tyNum.toFixed(1);
        const scaleStr = scaleNum.toFixed(4);
        const pointerEventsStr = d < 0.35 ? 'auto' : 'none';
        const shouldMask = useHalftoneMaskRef.current && d > 0.008 && d < 0.995;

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
          const steppedR = Math.round(Math.max(0, (1 - d) * 5.2) / 0.35) * 0.35;
          const radiusStr = `${steppedR.toFixed(2)}px`;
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
    if (!sceneReady || introCurtainDone) return;
    const el = introCurtainRef.current;
    if (!el) {
      setIntroCurtainDone(true);
      return;
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      setIntroCurtainDone(true);
      return;
    }

    const useMask = useHalftoneMaskRef.current;
    if (useMask) {
      el.classList.add('castle-halftone-mask-active');
      el.style.setProperty('--ht-r', '5.20px');
    }

    const durationMs = 760;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const raw = Math.max(0, Math.min(1, (now - startTime) / durationMs));
      const d = raw * raw * (3 - 2 * raw);

      const fadeT = Math.max(0, Math.min(1, (d - 0.28) / 0.72));
      const smoothFade = fadeT * fadeT * (3 - 2 * fadeT);
      el.style.opacity = Math.max(0, 1 - smoothFade).toFixed(3);

      if (useMask) {
        const steppedR = Math.round(Math.max(0, (1 - d) * 5.2) / 0.35) * 0.35;
        el.style.setProperty('--ht-r', `${steppedR.toFixed(2)}px`);
      }

      if (raw < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setIntroCurtainDone(true);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [sceneReady, introCurtainDone]);

  useEffect(() => {
    if (!canvasRef.current) return;
    const ctrl = initSakuraScene(THREE, canvasRef.current, {
      initialExploreMode: authModeRef.current === 'explore',
      initialInteractionLocked: true,
      onFirstFrame: () => {
        setSceneReady(true);
      },
      onOverworldThresholds: ({ showScrollPrompt: sp, showBackToTop: bt }) => {
        setShowScrollPrompt(sp);
        setShowBackToTop(bt);
      },
      onApplyClick: () => {
        controllerRef.current?.enterCastle();
      },
      onModeChange: (mode) => {
        setSceneMode(mode);
        if (mode === 'descending' || mode === 'castle') {
          setCastleFormMounted(true);
        }
        if (mode === 'descending' || mode === 'ascending') {
          lastVeilOpacityRef.current = '';
        }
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
            rawDissolve: -1,
            rawDepth: NaN,
          };
          setActiveStopIndex(0);
          setCurrentSectionId('intro');
          setIsInSectionJump(false);
          setJumpToSection(null);
          setCastleScrollStarted(false);
        }
      },
      onCastleFrame: handleCastleFrame,
      onVeilOpacity: (opacity: number) => {
        const el = veilRef.current;
        if (!el) return;
        const next = opacity <= 0.001 ? '0' : opacity.toFixed(3);
        if (lastVeilOpacityRef.current !== next) {
          lastVeilOpacityRef.current = next;
          el.style.opacity = next;
        }
      },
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
  }, [theme, sceneMode]);

  // Sync 3D scene theme only when theme changes (skip redundant initial 'day' mount)
  useEffect(() => {
    if (!hasSyncedThemeRef.current) {
      hasSyncedThemeRef.current = true;
      if (theme === 'day') return;
    }
    controllerRef.current?.applyTheme(theme);
  }, [theme]);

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

      const isPhone = window.innerWidth < 768;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const currentU = window.scrollY / maxScroll;
      const prevIdx = lastCastleStateRef.current.stopIdx;
      const prevStop =
        prevIdx >= 0 && prevIdx < CASTLE_STOPS.length ? CASTLE_STOPS[prevIdx] : null;
      const isAdjacent = prevStop !== null && Math.abs(clampedIdx - prevIdx) === 1;
      const fromU = prevStop ? prevStop.centerU : currentU;
      const minU = Math.min(fromU, stop.centerU);
      const maxU = Math.max(fromU, stop.centerU);
      const crossesJump = CASTLE_JUMPS.some(
        (j) => j.startU >= minU - 0.0001 && j.endU <= maxU + 0.0001
      );

      let durationMs = isPhone ? 1500 : 780;
      if (isAdjacent && crossesJump) {
        durationMs = isPhone ? 4300 : 3200;
      } else if (!isAdjacent) {
        const distU = Math.abs(stop.centerU - currentU);
        if (crossesJump) {
          durationMs = isPhone
            ? Math.round(3200 + Math.min(1, distU * 2.0) * 1800)
            : Math.round(2400 + Math.min(1, distU * 2.0) * 1400);
        } else {
          durationMs = isPhone
            ? Math.round(1450 + Math.min(1, distU * 2.2) * 900)
            : Math.round(850 + Math.min(1, distU * 2.2) * 700);
        }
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

  const activeGateMode: AccessGateMode | null = !gateResolved
    ? null
    : showPhoneNotice
      ? 'phone-notice'
      : reauthModalOpen
        ? 'reauth-modal'
        : authMode === 'gated'
          ? 'signin-gate'
          : signInModalOpen
            ? 'signin-modal'
            : null;

  const isInteractionBlocked = !gateResolved || activeGateMode !== null;

  // Sync Explore Mode & Interaction Lock with the 3D scene controller
  useEffect(() => {
    controllerRef.current?.setExploreMode(authMode === 'explore');
  }, [authMode, sceneReady]);

  useEffect(() => {
    controllerRef.current?.setInteractionLocked(isInteractionBlocked);
    if (isInteractionBlocked) {
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
    } else {
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
    }
    return () => {
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
    };
  }, [isInteractionBlocked]);

  const handleDismissPhoneNotice = useCallback(() => {
    try {
      window.sessionStorage.setItem(PHONE_NOTICE_SESSION_KEY, '1');
    } catch {
      // ignore
    }
    setShowPhoneNotice(false);
  }, []);

  const handleAuthenticated = useCallback((user: AuthUser) => {
    saveStoredAuthUser(user);
    setAuthUser(user);
    setAuthMode('authenticated');
    setSignInModalOpen(false);
    setReauthModalOpen(false);
    // Reset DOM style cache so if user signed in inside Infinity Castle, the form card animates in cleanly
    lastDomStyleRef.current = {
      hidden: false,
      opacity: '',
      scale: '',
      ty: '',
      pointerEvents: '',
      maskActive: false,
      maskRadius: '',
      rawDissolve: -1,
      rawDepth: NaN,
    };
    requestAnimationFrame(() => {
      controllerRef.current?.syncScrollNow(true);
    });
  }, []);

  const handleChooseExplore = useCallback(() => {
    setAuthMode('explore');
    setSignInModalOpen(false);
    setReauthModalOpen(false);
  }, []);

  const handleOpenSignInModal = useCallback(() => {
    setSignInModalOpen(true);
  }, []);

  const handleRequireReauth = useCallback(() => {
    setReauthModalOpen(true);
  }, []);

  const handleCloseGateModal = useCallback(() => {
    setSignInModalOpen(false);
    setReauthModalOpen(false);
  }, []);

  const handleSignOut = useCallback(() => {
    clearStoredAuthUser();
    try {
      window.google?.accounts?.id?.disableAutoSelect();
    } catch {
      // ignore
    }
    setAuthUser(null);
    setReauthModalOpen(false);
    setSignInModalOpen(false);
    setAuthMode('gated');
    if (sceneMode === 'castle') {
      controllerRef.current?.exitCastle();
    }
  }, [sceneMode]);

  const handleExitCastle = useCallback(() => {
    controllerRef.current?.exitCastle();
  }, []);

  const isOverworld = sceneMode === 'overworld';
  const isCastle = sceneMode === 'castle';
  const isTransitioning = sceneMode === 'descending' || sceneMode === 'ascending';
  const isExplore = authMode === 'explore';
  const shortUserLabel = authUser
    ? (authUser.name.split(/\s+/)[0] || authUser.email.split('@')[0]).toUpperCase()
    : '';

  return (
    <>
      <canvas ref={canvasRef} id="sceneCanvas" className="z-0" />
      {!introCurtainDone && (
        <div
          ref={introCurtainRef}
          aria-hidden="true"
          className="fixed inset-0 z-50 pointer-events-none bg-[var(--paper)]"
          style={{ opacity: 1 }}
        />
      )}
      <div className="comic-frame" aria-hidden="true" />

      {/* TOP-LEFT CLUB LOGO BUTTON (Scrolls to top of current realm) */}
      <button
        type="button"
        onClick={scrollToTop}
        aria-label={isCastle ? 'Back to Castle Entrance' : 'Back to top'}
        title={isCastle ? 'Back to Castle Entrance' : 'Back to top'}
        className={`fixed top-4 left-4 sm:top-5 sm:left-5 z-40 w-16 h-16 sm:w-20 sm:h-20 bg-transparent border-0 p-0 shadow-none flex items-center justify-center cursor-pointer hover:scale-105 active:translate-y-0.5 transition-opacity duration-700 ${
          sceneReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <span
          aria-hidden="true"
          className="absolute w-[84%] h-[84%] rounded-full bg-white pointer-events-none"
        />
        <img
          src={LOGO_SRC}
          alt="Club Logo"
          className="relative w-full h-full object-contain"
        />
      </button>

      {/* OVERWORLD TOP-RIGHT HUD: Auth / Explore Controls + Day/Night Theme Toggle */}
      {isOverworld && (
        <div
          className={`fixed top-4 right-4 sm:top-5 sm:right-5 z-40 flex items-center gap-2 sm:gap-2.5 transition-opacity duration-700 ${
            sceneReady && !isInteractionBlocked ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          {isExplore && (
            <button
              type="button"
              onClick={handleOpenSignInModal}
              className="h-11 sm:h-12 px-3 sm:px-4 rounded-full bg-[#c93828] hover:bg-[#e0462e] text-[#fff8eb] border-[2.5px] border-[#2c221d] shadow-[4px_4px_0px_#2c221d] font-mono-tech text-[10px] sm:text-[11px] font-bold tracking-[0.14em] uppercase flex items-center gap-2 cursor-pointer active:translate-y-0.5 transition-colors"
            >
              <span className="hidden sm:inline opacity-80">EXPLORE ·</span>
              <span>SIGN IN TO APPLY</span>
            </button>
          )}

          {authMode === 'authenticated' && authUser && (
            <div className="h-11 sm:h-12 pl-3 pr-1.5 rounded-full manga-tag flex items-center gap-2">
              <span
                title={authUser.email}
                className="font-mono-tech text-[10px] sm:text-[11px] font-bold tracking-[0.12em] uppercase max-w-[110px] sm:max-w-[140px] truncate"
              >
                {shortUserLabel}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                title={`Sign out (${authUser.email})`}
                className="h-8 px-2.5 rounded-full bg-[var(--ink)] text-[var(--paper)] hover:bg-[#c93828] hover:text-[#fff8eb] font-mono-tech text-[9.5px] font-bold tracking-[0.12em] uppercase transition-colors cursor-pointer"
              >
                SIGN OUT
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'day' ? 'night' : 'day'))}
            aria-label={theme === 'day' ? 'Switch to night mode' : 'Switch to day mode'}
            aria-pressed={theme === 'night'}
            title={theme === 'day' ? 'Switch to Night mode' : 'Switch to Day mode'}
            className="h-11 sm:h-12 p-1 rounded-full manga-tag flex items-center gap-1 cursor-pointer select-none hover:scale-[1.03] active:translate-y-0.5"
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
        </div>
      )}

      {/* OVERWORLD SCROLL PROMPTS */}
      {isOverworld && (
        <>
          <div
            className={`${showScrollPrompt && sceneReady ? 'scroll-prompt-right-anim' : ''} fixed bottom-5 right-5 z-30 pointer-events-none transition-opacity duration-700`}
            style={{ opacity: showScrollPrompt && sceneReady ? 1 : 0 }}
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
          ref={veilRef}
          aria-hidden="true"
          className="fixed inset-0 z-30 pointer-events-none"
          style={{
            opacity: 0,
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

      {/* INFINITY CASTLE: QUESTIONNAIRE (AUTHENTICATED) OR 3D TOUR HUD (EXPLORE MODE) */}
      {castleFormMounted && authMode === 'authenticated' && authUser && (
        <InfinityCastleForm
          visible={isCastle}
          authUser={authUser}
          activeStopIndex={activeStopIndex}
          currentSectionId={currentSectionId}
          isInSectionJump={isInSectionJump}
          jumpToSection={jumpToSection}
          castleProgress={castleScrollStarted ? 0.05 : 0}
          cardContainerRef={cardContainerRef}
          onJumpToStop={handleJumpToStop}
          onExitCastle={handleExitCastle}
          onRequireReauth={handleRequireReauth}
        />
      )}

      {castleFormMounted && isExplore && (
        <InfinityCastleExploreHud
          visible={isCastle}
          currentSectionId={currentSectionId}
          isInSectionJump={isInSectionJump}
          jumpToSection={jumpToSection}
          castleProgress={castleScrollStarted ? 0.05 : 0}
          onJumpToStop={handleJumpToStop}
          onExitCastle={handleExitCastle}
          onOpenSignIn={handleOpenSignInModal}
        />
      )}

      {/* INITIAL ACCESS GATE / PHONE ADVISORY / SIGN-IN MODAL */}
      {activeGateMode && (
        <AccessGate
          mode={activeGateMode}
          onDismissPhoneNotice={handleDismissPhoneNotice}
          onAuthenticated={handleAuthenticated}
          onChooseExplore={handleChooseExplore}
          onCloseModal={handleCloseGateModal}
        />
      )}

      {/* SITE FOOTER */}
      <footer
        className={`fixed bottom-1.5 left-1/2 -translate-x-1/2 z-30 pointer-events-none transition-opacity duration-700 ${
          sceneReady ? 'opacity-85' : 'opacity-0'
        }`}
      >
        <p className="font-mono-tech text-[10px] sm:text-[11px] tracking-[0.04em] lowercase whitespace-nowrap px-2.5 py-0.5 rounded-full bg-[var(--paper)]/75 text-[var(--ink)] backdrop-blur-sm">
          © anime realm 2026. made with &lt;3 by andromeda and aalu
        </p>
      </footer>

      <div id="scrollTrack" className={isCastle ? 'castle-track' : ''} aria-hidden="true" />
    </>
  );
}
