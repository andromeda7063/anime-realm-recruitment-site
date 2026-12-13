import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  UTILITY_POLE_CONFIG,
  buildOverheadHazards,
  getMinPuffClearance,
  resolvePuffClearance,
} from '../src/lib/sakuraClearance';

const sakuraSceneSrc = readFileSync(
  join(import.meta.dir, '..', 'src', 'lib', 'sakuraScene.js'),
  'utf8',
);

describe('sakuraScene.js — sakura tree archetypes & theme palettes', () => {
  it('defines all six sculpted low-poly sakura tree archetypes', () => {
    const archetypes = [
      'someiArch',
      'bonsaiSweep',
      'shidareVeil',
      'yaezakuraCrown',
      'twinTrunk',
      'yamazakuraSpire',
    ];

    for (const name of archetypes) {
      expect(sakuraSceneSrc).toContain(`${name}:`);
      expect(sakuraSceneSrc).toContain(`archetype: '${name}'`);
    }
  });

  it('includes day and night theme uniforms for all three sakura blossom tones', () => {
    const paletteKeys = [
      'sakuraHighlight',
      'sakuraMid',
      'sakuraShadow',
      'sakuraPaleHighlight',
      'sakuraPaleMid',
      'sakuraPaleShadow',
      'sakuraDeepHighlight',
      'sakuraDeepMid',
      'sakuraDeepShadow',
    ];

    for (const key of paletteKeys) {
      const matches = sakuraSceneSrc.match(new RegExp(`\\b${key}:`, 'g')) ?? [];
      expect(matches.length).toBeGreaterThanOrEqual(2);
    }

    expect(sakuraSceneSrc).toContain('sakuraPaleMat');
    expect(sakuraSceneSrc).toContain('sakuraDeepMat');
  });

  it('uses sculpted dodecahedron + icosahedron puff geometry and spline limbs', () => {
    expect(sakuraSceneSrc).toContain('createSculptedSakuraGeo');
    expect(sakuraSceneSrc).toContain('DodecahedronGeometry(1, 0)');
    expect(sakuraSceneSrc).toContain('IcosahedronGeometry(1, 1)');
    expect(sakuraSceneSrc).toContain('addSplineLimb');
    expect(sakuraSceneSrc).toContain('addBillowingCloud');
    expect(sakuraSceneSrc).toContain('addWeepingCascade');
  });
});

describe('sakuraScene.js — overhead wire & utility pole clearance', () => {
  const { hazards, cableCurves } = buildOverheadHazards(UTILITY_POLE_CONFIG);

  it('wires sakuraClearance into sakuraScene.js', () => {
    expect(sakuraSceneSrc).toContain('UTILITY_POLE_CONFIG');
    expect(sakuraSceneSrc).toContain('buildOverheadHazards');
    expect(sakuraSceneSrc).toContain('resolvePuffClearance');
  });

  it('keeps all 21 sagging power lines strictly above y >= 9.80m', () => {
    expect(cableCurves.length).toBe((UTILITY_POLE_CONFIG.poleZList.length - 1) * 3);
    for (const cable of cableCurves) {
      expect(cable.minY).toBeGreaterThanOrEqual(9.80);
    }
  });

  it('staggers utility poles away from same-side sakura tree trunks and Fumikiri crossing gates', () => {
    // Parse sakuraPockets side + z directly from sakuraScene.js so the test never drifts
    const pocketMatches = [
      ...sakuraSceneSrc.matchAll(/\{\s*side:\s*(-?1),\s*z:\s*(-?\d+(?:\.\d+)?)\s*,/g),
    ];
    expect(pocketMatches.length).toBeGreaterThanOrEqual(12);

    const pockets = pocketMatches.map((m) => ({
      side: Number(m[1]),
      z: Number(m[2]),
    }));

    UTILITY_POLE_CONFIG.poleZList.forEach((poleZ, idx) => {
      const poleSide = idx % 2 === 0 ? 1 : -1;

      // Must clear same-side sakura tree trunks by at least 2.8m in Z
      for (const pk of pockets) {
        if (pk.side === poleSide) {
          expect(Math.abs(poleZ - pk.z)).toBeGreaterThanOrEqual(2.8);
        }
      }

      // Must clear Fumikiri crossing gates at z = -24.5 +/- 2.35
      expect(Math.abs(poleZ - (-24.5 + 2.35))).toBeGreaterThanOrEqual(2.5);
      expect(Math.abs(poleZ - (-24.5 - 2.35))).toBeGreaterThanOrEqual(2.5);
    });
  });

  it('resolves puff collisions against power lines, pole shafts, streetlamps, railway wires, and lantern strings', () => {
    const collidingSamples = [
      // Directly on mid-span sagging power line between pole 0 (+4.02, 49.2) and pole 1 (-4.02, 32.4)
      { x: 0.0, y: 9.85, z: 40.8, sx: 1.1, sy: 0.85, sz: 1.1 },
      // Directly on utility pole 1 shaft (-4.02, 32.4)
      { x: -4.02, y: 6.5, z: 32.4, sx: 1.0, sy: 0.8, sz: 1.0 },
      // Directly on streetlight arm extending inward from pole 2 (+4.02, 15.8)
      { x: 2.8, y: 6.05, z: 15.8, sx: 0.9, sy: 0.75, sz: 0.9 },
      // Directly on Fumikiri railway catenary wire (z = -24.5, y = 5.75)
      { x: -1.5, y: 5.9, z: -24.5, sx: 1.0, sy: 0.8, sz: 1.0 },
      // Directly on destination plaza lantern string (z = -45.5, y = 5.1)
      { x: 2.5, y: 5.1, z: -45.5, sx: 0.85, sy: 0.7, sz: 0.85 },
    ];

    for (const s of collidingSamples) {
      const before = getMinPuffClearance(s, s.sx, s.sy, s.sz, hazards);
      expect(before.minClearance).toBeLessThan(0.25);

      const resolved = resolvePuffClearance(s, s.sx, s.sy, s.sz, hazards, 0.25);
      expect(resolved.adjusted).toBe(true);

      const after = getMinPuffClearance(resolved, resolved.sx, resolved.sy, resolved.sz, hazards);
      expect(after.minClearance).toBeGreaterThanOrEqual(0.24);
    }

    // A puff well inside the open sakura corridor should remain untouched
    const clearPuff = { x: 0.0, y: 7.2, z: 36.8, sx: 1.1, sy: 0.8, sz: 1.1 };
    const untouched = resolvePuffClearance(clearPuff, clearPuff.sx, clearPuff.sy, clearPuff.sz, hazards, 0.25);
    expect(untouched.adjusted).toBe(false);
    expect(untouched.x).toBe(clearPuff.x);
    expect(untouched.y).toBe(clearPuff.y);
    expect(untouched.z).toBe(clearPuff.z);
  });
});

describe('sakuraScene.js — cel-shaded sunset day mode & distant vista', () => {
  it('defines sunset sky, rim, and fog density keys for both day and night themes', () => {
    const sunsetKeys = [
      'skyMid',
      'skyHorizonGlow',
      'horizonHazeColor',
      'sunRimColor',
      'sunBackDir',
      'fogDensity',
    ];
    for (const key of sunsetKeys) {
      const matches = sakuraSceneSrc.match(new RegExp(`\\b${key}:`, 'g')) ?? [];
      expect(matches.length).toBeGreaterThanOrEqual(2);
    }
    expect(sakuraSceneSrc).toContain('bandHi');
    expect(sakuraSceneSrc).toContain('bandMid');
    expect(sakuraSceneSrc).toContain('uSunRimColor');
  });

  it('wires distant horizon vista and day-only sunset atmosphere into theme and visibility controls', () => {
    expect(sakuraSceneSrc).toContain('distantHorizonGroup');
    expect(sakuraSceneSrc).toContain('distantLayerMat');
    expect(sakuraSceneSrc).toContain('distantCloudsGroup');
    expect(sakuraSceneSrc).toContain('sunsetBeamsMesh');
    expect(sakuraSceneSrc).toContain('sunMotesPoints');
    expect(sakuraSceneSrc).toContain('distantBirdsMesh');

    // Wired into applyTheme, setOverworldVisibility, and descent transition
    expect((sakuraSceneSrc.match(/sunsetBeamsMesh\.visible/g) ?? []).length).toBeGreaterThanOrEqual(4);
    expect((sakuraSceneSrc.match(/sunMotesPoints\.visible/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect((sakuraSceneSrc.match(/distantBirdsMesh\.visible/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect((sakuraSceneSrc.match(/distantHorizonGroup\.visible/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });
});
