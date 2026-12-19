'use client';

import { memo } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { type CastleSectionId } from '@/lib/questionnaireData';

interface InfinityCastleExploreHudProps {
  visible: boolean;
  currentSectionId?: CastleSectionId;
  isInSectionJump?: boolean;
  jumpToSection?: CastleSectionId | null;
  castleProgress: number;
  onJumpToStop?: (stopIndex: number) => void;
  onExitCastle: () => void;
  onOpenSignIn: () => void;
}

function InfinityCastleExploreHud({
  visible,
  castleProgress,
  onExitCastle,
  onOpenSignIn,
}: InfinityCastleExploreHudProps) {
  if (!visible) return null;

  return (
    <>
      {/* TOP-RIGHT EXPLORE HUD: Sign In CTA + Surface Ascent */}
      <div className="fixed top-4 right-4 sm:top-5 sm:right-5 z-40 flex flex-wrap items-center justify-end gap-2 sm:gap-2.5">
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
          className="h-11 px-3 sm:px-3.5 bg-[#180b0d] text-[#fbf1dc] hover:bg-[#edb8c4] hover:text-[#211613] border-[2.5px] border-[#fbf1dc] shadow-[4px_4px_0px_#060204] font-mono-tech text-[10px] sm:text-[11px] font-bold tracking-[0.14em] uppercase transition-colors cursor-pointer active:translate-y-0.5 inline-flex items-center justify-center gap-1.5"
        >
          SURFACE
          <ArrowUp className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
        </button>
      </div>

      {/* INITIAL SCROLL PROMPT AT CASTLE ENTRANCE */}
      <div
        className={`${castleProgress < 0.018 ? 'scroll-prompt-right-anim' : ''} fixed bottom-5 right-5 z-30 pointer-events-none transition-opacity duration-300`}
        style={{ opacity: castleProgress < 0.018 ? 1 : 0 }}
      >
        <div className="bg-[#fbf1dc] text-[#211613] border-[2.5px] border-[#211613] shadow-[4px_4px_0px_#d94832] px-4 py-1.5 rounded-full flex items-center gap-2">
          <span className="font-mono-tech text-[11px] font-bold tracking-[0.18em] uppercase whitespace-nowrap inline-flex items-center gap-1.5">
            SCROLL TO EXPLORE THE CASTLE
            <ArrowDown className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
          </span>
        </div>
      </div>
    </>
  );
}

export default memo(InfinityCastleExploreHud);
