import type * as THREE from 'three';

export interface SakuraSceneCallbacks {
  onProgress?: (progress: number) => void;
  onApplyClick?: () => void;
}

export interface SakuraSceneController {
  applyTheme: (name: 'day' | 'night') => void;
  setPetals: (enabled: boolean) => void;
  dispose: () => void;
}

export function initSakuraScene(
  threeModule: typeof THREE,
  canvas: HTMLCanvasElement,
  callbacks?: SakuraSceneCallbacks
): SakuraSceneController;
