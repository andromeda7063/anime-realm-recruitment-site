'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { initSakuraScene, type SakuraSceneController } from '@/lib/sakuraScene';

const QUESTIONNAIRE_URL = "https://forms.gle/example-anime-club-tech";

export default function SakuraStreetLander() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<SakuraSceneController | null>(null);
  const [theme, setTheme] = useState<'day' | 'night'>('day');
  const [petalsOn, setPetalsOn] = useState(true);
  const [progress, setProgress] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (!canvasRef.current) return;
    const ctrl = initSakuraScene(THREE, canvasRef.current, {
      onProgress: (p) => setProgress(p),
      onApplyClick: () => setModalOpen(true),
    });
    controllerRef.current = ctrl;
    return () => {
      ctrl.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    document.body.setAttribute('data-theme', theme);
    controllerRef.current?.applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    controllerRef.current?.setPetals(petalsOn);
  }, [petalsOn]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const pct = Math.round(progress * 100);
  const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });

  return (
    <>
      <canvas ref={canvasRef} id="sceneCanvas" className="fixed inset-0 w-full h-full block z-0" />
      <div className="comic-frame" aria-hidden="true" />

      <header className="fixed top-0 left-0 right-0 h-[52px] bg-[#0e0e0e] text-white z-40 border-b-2 border-[#0e0e0e] px-3 sm:px-5 flex items-center justify-between gap-2 select-none">
        <button type="button" onClick={scrollToTop} className="flex items-center gap-2 sm:gap-2.5 group shrink-0 cursor-pointer">
          <span className="w-4 h-4 sm:w-6 sm:h-6 rounded-full bg-white inline-block group-hover:bg-[#ff94de] transition-colors" />
          <span className="font-display text-base sm:text-xl tracking-tight leading-none">anime club</span>
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2.5">
          <div className="flex items-center border border-white/30 bg-white/5 rounded-sm p-0.5 font-mono-tech text-[10px] font-bold tracking-wider">
            <button type="button" onClick={() => setTheme('day')} className={`px-2 py-1 rounded-[2px] cursor-pointer whitespace-nowrap transition-colors ${theme === 'day' ? 'bg-[#ff94de] text-[#0e0e0e]' : 'text-neutral-200 hover:bg-white/15'}`}>
              <span className="hidden sm:inline">DAY · </span>RISO
            </button>
            <button type="button" onClick={() => setTheme('night')} className={`px-2 py-1 rounded-[2px] cursor-pointer whitespace-nowrap transition-colors ${theme === 'night' ? 'bg-[#ff9ee5] text-[#0e0e0e]' : 'text-neutral-200 hover:bg-white/15'}`}>
              NIGHT
            </button>
          </div>

          <button
            type="button"
            onClick={() => setPetalsOn((v) => !v)}
            className={`px-2 sm:px-2.5 py-1 border border-white/30 bg-white/10 hover:bg-[#ff94de] hover:text-[#0e0e0e] hover:border-[#ff94de] rounded-[2px] font-mono-tech text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${petalsOn ? '' : 'opacity-55'}`}
          >
            <span className="hidden sm:inline">PETALS: </span>{petalsOn ? "ON" : "OFF"}
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 font-mono-tech text-[10px] tracking-widest text-neutral-300 pl-0.5">
            <div className="hidden sm:block w-14 lg:w-20 h-1.5 bg-white/15 rounded-full overflow-hidden">
              <div className="h-full bg-[#ff94de] transition-[width] duration-75" style={{ width: `${pct}%` }} />
            </div>
            <span className="w-7 sm:w-8 text-right text-[#ff94de] font-bold">{pct}%</span>
          </div>
        </div>
      </header>

      <div
        className="scroll-prompt-anim fixed bottom-6 left-1/2 z-30 pointer-events-none transition-opacity duration-300"
        style={{ opacity: progress > 0.03 ? 0 : 1 }}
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
        style={{ opacity: progress > 0.85 ? 1 : 0, pointerEvents: progress > 0.85 ? "auto" : "none" }}
        className="fixed bottom-5 right-5 z-30 manga-tag px-4 py-2 rounded-full font-mono-tech text-[11px] font-bold tracking-[0.15em] uppercase whitespace-nowrap hover:bg-[#ff94de] hover:text-[#1b2248] transition-all duration-300 cursor-pointer"
      >
        BACK TO TOP ↑
      </button>

      {modalOpen && (
        <div
          id="applyModal"
          role="dialog"
          aria-modal="true"
          onClick={(e) => { if (e.target === e.currentTarget) setModalOpen(false); }}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="manga-panel max-w-md w-full p-6 sm:p-8 rounded-[2px] text-left">
            <div className="flex items-center justify-between mb-3">
              <span className="px-2.5 py-0.5 bg-[#ff94de] text-[#1b2248] border-2 border-[#1b2248] font-mono-tech text-[10px] font-bold uppercase tracking-widest">
                TECH TEAM // RECRUITMENT
              </span>
              <button type="button" onClick={() => setModalOpen(false)} className="font-mono-tech text-lg font-bold leading-none px-1.5 hover:text-[#ff94de] cursor-pointer" aria-label="Close modal">
                ✕
              </button>
            </div>
            <h3 className="font-display text-2xl sm:text-3xl uppercase leading-tight mb-2">
              OPENING QUESTIONNAIRE
            </h3>
            <p className="font-mono-tech text-xs sm:text-sm leading-relaxed opacity-85 mb-6">
              You&apos;re heading to the Anime Club Tech Team scouting questionnaire. Tell us what you love building—web, tools, 3D, design, or systems!
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <a
                href={QUESTIONNAIRE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 text-center px-5 py-2.5 bg-[#ff94de] hover:bg-[#ff73d4] text-[#1b2248] border-2 border-[#1b2248] shadow-[4px_4px_0px_#1b2248] font-mono-tech text-xs font-bold uppercase tracking-wider transition-transform active:translate-y-0.5"
              >
                PROCEED TO FORM →
              </a>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-5 py-2.5 bg-transparent hover:bg-black/10 border-2 border-current font-mono-tech text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                CLOSE
              </button>
            </div>
          </div>
        </div>
      )}

      <div id="scrollTrack" aria-hidden="true" />
    </>
  );
}
