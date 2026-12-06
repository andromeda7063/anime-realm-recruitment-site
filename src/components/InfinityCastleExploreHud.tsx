'use client';

import { memo } from 'react';
import {
  CASTLE_SECTIONS,
  CASTLE_STOPS,
  type CastleSectionId,
} from '@/lib/questionnaireData';

interface InfinityCastleExploreHudProps {
  visible: boolean;
  currentSectionId: CastleSectionId;
  isInSectionJump: boolean;
  jumpToSection: CastleSectionId | null;
  castleProgress: number;
  onJumpToStop: (stopIndex: number) => void;
  onExitCastle: () => void;
  onOpenSignIn: () => void;
}

const SPINE_SECTIONS: CastleSectionId[] = ['intro', 'A', 'B', 'C', 'D', 'submit'];

const FIRST_STOP_BY_SECTION: Record<CastleSectionId, number> = SPINE_SECTIONS.reduce(
  (acc, sec) => {
    const found = CASTLE_STOPS.find((s) => s.sectionId === sec);
    acc[sec] = found ? found.index : 0;
    return acc;
  },
  {} as Record<CastleSectionId, number>
);

function InfinityCastleExploreHud({
  visible,
  currentSectionId,
  isInSectionJump,
  jumpToSection,
  castleProgress,
  onJumpToStop,
  onExitCastle,
  onOpenSignIn,
}: InfinityCastleExploreHudProps) {
  if (!visible) return null;

  const currentSectionMeta = CASTLE_SECTIONS[currentSectionId];
  const jumpTargetMeta = jumpToSection ? CASTLE_SECTIONS[jumpToSection] : null;

  return (
    <>
      {/* TOP-RIGHT EXPLORE HUD: Current Wing Pill + Sign In CTA + Surface Ascent */}
      <div className="fixed top-4 right-4 sm:top-5 sm:right-5 z-40 flex flex-wrap items-center justify-end gap-2 sm:gap-2.5">
        <div className="px-2.5 py-1.5 sm:px-3.5 sm:py-2 bg-[#fbf1dc] text-[#211613] border-[2.5px] border-[#211613] shadow-[4px_4px_0px_#080305] flex items-center gap-2.5 select-none">
          <span
            className="w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center font-serif font-bold text-xs sm:text-sm text-[#fff6e6] border-[2px] border-[#211613]"
            style={{ backgroundColor: currentSectionMeta.accentHex }}
          >
            {currentSectionMeta.kanji}
          </span>
          <div className="flex flex-col leading-none">
            <span className="font-mono-tech text-[9px] sm:text-[10px] font-bold tracking-[0.15em] uppercase text-[#c93828]">
              EXPLORE TOUR
            </span>
            <span className="font-mono-tech text-[10px] sm:text-[11px] font-bold tracking-[0.08em] text-[#211613] uppercase mt-0.5">
              {currentSectionMeta.corridorName}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSignIn}
          className="h-11 px-3 sm:px-4 bg-[#c93828] hover:bg-[#e0462e] text-[#fff8eb] border-[2.5px] border-[#fbf1dc] shadow-[4px_4px_0px_#060204] font-mono-tech text-[10px] sm:text-[11px] font-bold tracking-[0.14em] uppercase transition-colors cursor-pointer active:translate-y-0.5"
        >
          SIGN IN TO APPLY
        </button>

        <button
          type="button"
          onClick={onExitCastle}
          title="Ascend back to Sakura Street"
          className="h-11 px-3 sm:px-3.5 bg-[#180b0d] text-[#fbf1dc] hover:bg-[#edb8c4] hover:text-[#211613] border-[2.5px] border-[#fbf1dc] shadow-[4px_4px_0px_#060204] font-mono-tech text-[10px] sm:text-[11px] font-bold tracking-[0.14em] uppercase transition-colors cursor-pointer active:translate-y-0.5"
        >
          SURFACE ↑
        </button>
      </div>

      {/* RIGHT-EDGE WING-ONLY TOUR SPINE (No question ticks or form counts!) */}
      <nav
        aria-label="Explore Infinity Castle Wings"
        className="hidden md:flex fixed right-4 top-1/2 -translate-y-1/2 z-30 flex-col items-end gap-1.5 select-none"
      >
        <div className="bg-[#120709]/95 border-[2.5px] border-[#fbf1dc] shadow-[5px_5px_0px_#060204] p-2 flex flex-col gap-1.5">
          {SPINE_SECTIONS.map((secId) => {
            const meta = CASTLE_SECTIONS[secId];
            const isActive = currentSectionId === secId;
            return (
              <button
                key={secId}
                type="button"
                onClick={() => onJumpToStop(FIRST_STOP_BY_SECTION[secId])}
                aria-current={isActive ? 'step' : undefined}
                title={`Fly to ${meta.corridorName}`}
                className={`group flex items-center justify-end gap-2 px-2 py-1 border-2 transition-all cursor-pointer ${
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
                      : 'bg-[#221114] text-[#faeed8] border-[#faeed8]/35 group-hover:border-[#f4b459]'
                  }`}
                  style={isActive ? { backgroundColor: meta.accentHex } : undefined}
                >
                  {meta.kanji}
                </span>
              </button>
            );
          })}

          <div className="mt-1 pt-1.5 border-t border-[#faeed8]/20 px-1.5 text-right font-mono-tech text-[8.5px] tracking-[0.14em] uppercase text-[#f4b459]">
            PREVIEW MODE
          </div>
        </div>
      </nav>

      {/* BOTTOM-LEFT PREVIEW NOTICE PILL */}
      <div className="fixed bottom-5 left-4 sm:left-5 z-30 pointer-events-auto">
        <button
          type="button"
          onClick={onOpenSignIn}
          className="px-3.5 py-2 bg-[#120709]/92 hover:bg-[#241014] text-[#fbf1dc] border-2 border-[#f4b459] shadow-[4px_4px_0px_#060204] flex items-center gap-2.5 cursor-pointer transition-colors"
        >
          <span className="w-2 h-2 rounded-full bg-[#f4b459]" aria-hidden="true" />
          <span className="font-mono-tech text-[10px] font-bold uppercase tracking-[0.14em]">
            EXPLORE MODE · SIGN IN WITH @VITSTUDENT.AC.IN TO APPLY
          </span>
        </button>
      </div>

      {/* BIG CAMERA JUMP CINEMATIC TICKER */}
      <div
        className="fixed bottom-16 sm:bottom-8 left-1/2 -translate-x-1/2 z-30 pointer-events-none transition-all duration-300"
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
              <span className="font-mono-tech text-[10px] font-bold tracking-[0.2em] text-[#8c3d28] uppercase">
                {jumpTargetMeta.corridorName}
              </span>
              <span className="font-display text-sm sm:text-base tracking-wide text-[#211613] uppercase">
                {jumpTargetMeta.motifLabel}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* INITIAL SCROLL PROMPT AT CASTLE ENTRANCE */}
      <div
        className={`${castleProgress < 0.018 ? 'scroll-prompt-anim' : '-translate-x-1/2'} fixed bottom-16 sm:bottom-6 left-1/2 z-30 pointer-events-none transition-opacity duration-300`}
        style={{ opacity: castleProgress < 0.018 ? 1 : 0 }}
      >
        <div className="bg-[#fbf1dc] text-[#211613] border-[2.5px] border-[#211613] shadow-[4px_4px_0px_#d94832] px-4 py-1.5 rounded-full flex items-center gap-2">
          <span className="font-mono-tech text-[11px] font-bold tracking-[0.18em] uppercase whitespace-nowrap">
            SCROLL TO EXPLORE THE CASTLE ↓
          </span>
        </div>
      </div>
    </>
  );
}

export default memo(InfinityCastleExploreHud);
