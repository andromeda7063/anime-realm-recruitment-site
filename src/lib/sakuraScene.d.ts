import type * as THREE from 'three';
import type { CastleSectionId } from './questionnaireData';

export type SceneMode = 'overworld' | 'descending' | 'castle' | 'ascending';

export interface CastleFrameState {
  progress: number;
  activeStopIndex: number;
  activeDissolve: number;
  activePhase: 'entering' | 'focused' | 'exiting' | 'idle';
  activeDepthProgress: number;
  currentSectionId: CastleSectionId;
  isInSectionJump: boolean;
  jumpFromSection: CastleSectionId | null;
  jumpToSection: CastleSectionId | null;
  jumpProgress: number;
}

export interface OverworldThresholdState {
  showScrollPrompt: boolean;
  showBackToTop: boolean;
}

export interface SakuraSceneCallbacks {
  onFirstFrame?: () => void;
  onProgress?: (progress: number) => void;
  onOverworldThresholds?: (state: OverworldThresholdState) => void;
  onApplyClick?: () => void;
  onModeChange?: (mode: SceneMode) => void;
  onCastleFrame?: (state: CastleFrameState) => void;
  onVeilOpacity?: (opacity: number) => void;
  initialExploreMode?: boolean;
  initialInteractionLocked?: boolean;
}

export interface SakuraSceneController {
  applyTheme: (name: 'day' | 'night') => void;
  setPetals: (enabled: boolean) => void;
  setFormFocused: (focused: boolean) => void;
  setExploreMode: (enabled: boolean) => void;
  setInteractionLocked: (locked: boolean) => void;
  enterCastle: () => void;
  exitCastle: () => void;
  scrollToProgress: (targetU: number, durationMs?: number) => void;
  syncScrollNow: (snap?: boolean) => void;
  dispose: () => void;
}

export function initSakuraScene(
  threeModule: typeof THREE,
  canvas: HTMLCanvasElement,
  callbacks?: SakuraSceneCallbacks
): SakuraSceneController;
