import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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
