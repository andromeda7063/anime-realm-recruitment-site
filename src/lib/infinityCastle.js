// Low-Poly Manga Demon Slayer Infinity Castle 3D Engine Module
// Matches Sakura Street's camera-locked 45-degree halftone shaders, crisp ink EdgesGeometry,
// and zero-shadow-map 60fps architecture — featuring:
//   - Wing I (A): Vermilion Drum Bridge & Torii Gates
//   - Wing II (B): "Take On Me" real-time rotoscope transition into the Movie's Architectural Sketch Map World
//   - Wing III (C): Doma's Eternal Paradise Lotus Pond & Twin-Towered Temple
//   - Wing IV (D): Gold-Leaf Byobu & Sakura Sanctuary Hall
//   - Final Chamber (Submit): Akaza's Open-Air Battle Arena (Fire-Above / Glacial-Blue-Below + Compass Needle)

import { CASTLE_STOPS, CASTLE_JUMPS, CASTLE_SECTIONS } from './questionnaireData';
import { mergeStaticGroup } from './scenePerf';

export const CASTLE_FOG_HEX = 0x14080a;
export const CASTLE_BG_HEX = 0x100608;
export const CASTLE_BASE_Y = -115;

export function buildInfinityCastle(THREE, scene, renderer, helpers) {
  const {
    halftoneGLSL,
    commonVert,
    textHalftoneVert,
    textHalftoneFrag,
    makeSolidHalftoneMat,
    createCanvasTex,
    displayFont,
    monoFont,
    perfTier,
    isDisposedRef,
    maxAnisotropy,
  } = helpers;

  const effectiveAniso =
    typeof maxAnisotropy === 'number' && maxAnisotropy > 0
      ? maxAnisotropy
      : perfTier && typeof perfTier.maxAnisotropy === 'number' && perfTier.maxAnisotropy > 0
        ? perfTier.maxAnisotropy
        : renderer.capabilities.getMaxAnisotropy();

  const castleRoot = new THREE.Group();
  castleRoot.visible = false;
  scene.add(castleRoot);

  // Descent shaft connecting Sakura Street road (y ~ 0, z = -43) down to Infinity Castle (y = -115)
  const descentShaftGroup = new THREE.Group();
  descentShaftGroup.name = 'castle_descentShaft';
  descentShaftGroup.visible = false;
  scene.add(descentShaftGroup);

  // Dynamic animated registries (skipped by mergeStaticGroup via userData.dynamic = true)
  const swayingBanners = [];
  const floatingLotuses = [];
  const slidingPortalGates = [];
  let akazaCompassRing = null;
  let nakimeEyeUniform = null;
  let nakimeEyeOpen = 0;
  const nakimeWorldPos = new THREE.Vector3(8.5, -102.8, -66.0);

  // Named realm groups for clean Biwa-style room scoping (eliminates cross-wing floating stairs & stray roofs!)
  const realmGroups = {
    A: null,
    B: null,
    C: null,
    D: null,
    submit: null,
    atrium: null,
  };
  let visibleWingSet = new Set(['A', 'B', 'atrium']);

  // ---------------------------------------------------------------------------
  // 1. SHARED UNIFORMS & "TAKE ON ME" ROTOSCOPE SKETCH TRANSITION SHADER
  // ---------------------------------------------------------------------------
  const CASTLE_FOG_DENSITY = 0.0096;

  const WING_ATMOSPHERES = {
    intro: {
      topVoid: new THREE.Color(0.06, 0.024, 0.034),
      bottomVoid: new THREE.Color(0.055, 0.02, 0.03),
      horizon: new THREE.Color(0.95, 0.44, 0.16),
      fog: new THREE.Color(0x14080a),
      ember: new THREE.Color(0xffc05c),
      akazaSplit: 0.0,
    },
    A: {
      topVoid: new THREE.Color(0.06, 0.022, 0.032),
      bottomVoid: new THREE.Color(0.055, 0.02, 0.028),
      horizon: new THREE.Color(0.96, 0.44, 0.18),
      fog: new THREE.Color(0x14080a),
      ember: new THREE.Color(0xffc05c),
      akazaSplit: 0.0,
    },
    B: {
      // Bright drafting-paper fog for the Architectural Sketch Map World
      topVoid: new THREE.Color(0.95, 0.92, 0.87),
      bottomVoid: new THREE.Color(0.94, 0.90, 0.85),
      horizon: new THREE.Color(0.96, 0.72, 0.74),
      fog: new THREE.Color(0xf3ebe0),
      ember: new THREE.Color(0x281e1c),
      akazaSplit: 0.0,
    },
    C: {
      // Doma's Eternal Paradise: Midnight indigo-navy sky & glowing teal-emerald mist!
      topVoid: new THREE.Color(0.018, 0.038, 0.075),
      bottomVoid: new THREE.Color(0.025, 0.11, 0.14),
      horizon: new THREE.Color(0.11, 0.34, 0.44),
      fog: new THREE.Color(0x091a24),
      ember: new THREE.Color(0x8ff5dc),
      akazaSplit: 0.0,
    },
    D: {
      // Gold-Leaf Byobu Sanctuary Hall
      topVoid: new THREE.Color(0.065, 0.035, 0.032),
      bottomVoid: new THREE.Color(0.055, 0.028, 0.028),
      horizon: new THREE.Color(0.96, 0.72, 0.34),
      fog: new THREE.Color(0x160c0a),
      ember: new THREE.Color(0xf5c86b),
      akazaSplit: 0.0,
    },
    submit: {
      // Akaza's Battle Arena: Blazing orange-gold upper Infinity Castle + Glacial cobalt-cyan lower abyss!
      topVoid: new THREE.Color(0.48, 0.17, 0.04),
      bottomVoid: new THREE.Color(0.025, 0.10, 0.26),
      horizon: new THREE.Color(0.98, 0.48, 0.12),
      fog: new THREE.Color(0x0f1422),
      ember: new THREE.Color(0x78d2ff),
      akazaSplit: 1.0,
    },
  };

  let activeSectionId = 'intro';
  let targetSketchBlend = 0.0;
  let currentSketchBlend = 0.0;

  const currentTopVoid = WING_ATMOSPHERES.intro.topVoid.clone();
  const currentBottomVoid = WING_ATMOSPHERES.intro.bottomVoid.clone();
  const currentHorizon = WING_ATMOSPHERES.intro.horizon.clone();
  const currentFogColor = WING_ATMOSPHERES.intro.fog.clone();
  const currentEmberColor = WING_ATMOSPHERES.intro.ember.clone();
  let currentAkazaSplit = 0.0;

  const drawBufSize = new THREE.Vector2(1280, 720);

  const castleUniforms = {
    uLightDir: { value: new THREE.Vector3(0.32, 0.74, 0.45).normalize() },
    uInkColor: { value: new THREE.Color(0x070305) },
    uAmbientTint: { value: new THREE.Color(0.96, 0.78, 0.64) },
    uShadowTint: { value: new THREE.Color(0x0b0406) },
    uFogColor: { value: currentFogColor },
    uFogDensity: { value: CASTLE_FOG_DENSITY },
    uFogDensitySq: { value: CASTLE_FOG_DENSITY * CASTLE_FOG_DENSITY },
    uTime: { value: 0.0 },
    uTopVoid: { value: currentTopVoid },
    uBottomVoid: { value: currentBottomVoid },
    uHorizon: { value: currentHorizon },
    uAkazaSplit: { value: 0.0 },
    uSketchBlend: { value: 0.0 },
    uResolution: { value: drawBufSize },
  };

  // Shared GLSL for "Take On Me" organic diagonal charcoal rotoscope wipe into the Movie's Pencil-Sketch Map!
  const sketchWipeGLSL = `
    uniform float uSketchBlend;
    uniform vec2 uResolution;
    uniform float uTime;

    vec2 computeSketchWipe() {
      if (uSketchBlend <= 0.001) return vec2(0.0, 0.0);
      if (uSketchBlend >= 0.999) return vec2(1.0, 0.0);
      vec2 uvS = gl_FragCoord.xy / max(uResolution, vec2(1.0));
      // Organic hand-drawn charcoal wipe frontier sweeping diagonally across the screen
      float jitter = sin(gl_FragCoord.y * 0.13 + uTime * 3.8) * 0.026
                   + sin(gl_FragCoord.x * 0.10 - uTime * 2.9) * 0.022
                   + cos((gl_FragCoord.x - gl_FragCoord.y) * 0.05) * 0.030;
      float diag = uvS.x * 0.60 + (1.0 - uvS.y) * 0.40 + jitter;
      float frontier = uSketchBlend * 1.38 - 0.19;
      float amt = 1.0 - smoothstep(frontier - 0.13, frontier + 0.13, diag);
      float edgeBand = smoothstep(0.02, 0.42, amt) * (1.0 - smoothstep(0.58, 0.98, amt));
      return vec2(amt, edgeBand);
    }

    vec3 applyPencilSketch(vec3 origCol, float lightVal, vec2 wipe) {
      if (wipe.x <= 0.001) return origCol;
      // Crisp 45-degree architectural pen & graphite crosshatching (Movie Map Sketch!)
      float d1 = abs(fract((gl_FragCoord.x + gl_FragCoord.y) / 6.0) - 0.5);
      float d2 = abs(fract((gl_FragCoord.x - gl_FragCoord.y) / 7.2) - 0.5);
      float h1 = smoothstep(0.14, 0.03, d1);
      float h2 = smoothstep(0.11, 0.02, d2);

      // Subtle warm newsprint/drafting paper grain
      float paperGrain = 0.975 + 0.025 * sin(gl_FragCoord.x * 0.31) * cos(gl_FragCoord.y * 0.27);
      vec3 paper = vec3(0.955, 0.925, 0.875) * paperGrain;
      vec3 ink = vec3(0.11, 0.085, 0.08);
      vec3 graphite = vec3(0.76, 0.72, 0.67);

      vec3 sketchCol = paper;
      if (lightVal < 0.64) {
        sketchCol = mix(sketchCol, graphite, 0.30);
        sketchCol = mix(sketchCol, ink, h1 * 0.44);
      }
      if (lightVal < 0.35) {
        sketchCol = mix(sketchCol, ink, h2 * 0.50);
      }

      // Energetic dancing graphite strokes right along the "Take On Me" transition frontier!
      float frontierStroke = max(h1, h2) * wipe.y;
      vec3 col = mix(origCol, sketchCol, wipe.x);
      col = mix(col, ink, frontierStroke * 0.76);
      return col;
    }
  `;

  // Sky / Horizon Dome: supports normal Castle, Doma's Midnight Lotus Pond, Akaza's Fire/Ice Split,
  // AND "Take On Me" rotoscope transition into bright Sketch Paper with Rose Horizon Streak!
  const castleSkyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: castleUniforms.uTime,
      uTopVoid: castleUniforms.uTopVoid,
      uBottomVoid: castleUniforms.uBottomVoid,
      uHorizon: castleUniforms.uHorizon,
      uAkazaSplit: castleUniforms.uAkazaSplit,
      uSketchBlend: castleUniforms.uSketchBlend,
      uResolution: castleUniforms.uResolution,
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopVoid;
      uniform vec3 uBottomVoid;
      uniform vec3 uHorizon;
      uniform float uAkazaSplit;
      varying vec3 vDir;
      ${halftoneGLSL}
      ${sketchWipeGLSL}

      void main() {
        float y = vDir.y;
        float angle = atan(vDir.z, vDir.x);
        float shimmer = 0.88 + 0.12 * sin(angle * 7.0 + uTime * 0.42);

        // Standard Castle / Doma vertical sky gradient
        vec3 baseVoid = mix(uBottomVoid, uTopVoid, smoothstep(-0.22, 0.22, y));
        vec3 midTone = mix(baseVoid, uHorizon * 0.52, 0.68);
        vec3 coreBlaze = mix(uHorizon, vec3(1.0, 0.92, 0.76), 0.52);

        float band = exp(-abs(y + 0.02) * 5.2);
        float tightBand = exp(-abs(y + 0.02) * 16.0);

        vec3 col = mix(baseVoid, midTone, smoothstep(0.58, 0.0, abs(y + 0.02)));
        col = mix(col, uHorizon, band * 0.74 * shimmer);
        col = mix(col, coreBlaze, tightBand * 0.46 * shimmer);

        // Akaza Arena Fire-Above / Glacial-Cyan-Below Split (Image 2!)
        if (uAkazaSplit > 0.005) {
          vec3 upperFire = mix(vec3(0.32, 0.10, 0.04), vec3(0.98, 0.52, 0.14), smoothstep(0.68, 0.02, y));
          vec3 lowerIce = mix(vec3(0.03, 0.10, 0.24), vec3(0.24, 0.62, 0.94), smoothstep(-0.62, -0.02, y));
          vec3 splitCol = mix(lowerIce, upperFire, smoothstep(-0.08, 0.08, y));
          // Glowing cyan mist rim just below horizon + warm amber band just above
          float iceBand = exp(-abs(y + 0.14) * 9.0);
          float fireBand = exp(-abs(y - 0.12) * 8.0);
          splitCol += vec3(0.18, 0.55, 0.95) * iceBand * 0.42;
          splitCol += vec3(0.98, 0.54, 0.14) * fireBand * 0.36;
          col = mix(col, splitCol, uAkazaSplit);
        }

        // Camera-locked 45-degree halftone dots in upper/lower sky
        float dotBand = smoothstep(0.08, 0.62, abs(y));
        float dotMask = screenHalftone(6.0, dotBand * 0.34);
        col = mix(col, uHorizon * 0.25, dotMask * 0.30);

        // "Take On Me" Sketch Map World Sky: bright architectural drafting paper + glowing pink-rose horizon streak (Image 1!)
        vec2 wipe = computeSketchWipe();
        if (wipe.x > 0.001) {
          vec3 sketchPaper = vec3(0.955, 0.925, 0.88);
          // Subtle rose-crimson energy haze & crisp white streak across the center horizon like Image 1!
          float roseBand = exp(-abs(y) * 5.2);
          float whiteCore = exp(-abs(y) * 24.0);
          vec3 sketchSky = mix(sketchPaper, vec3(0.94, 0.76, 0.79), roseBand * 0.68);
          sketchSky = mix(sketchSky, vec3(1.0, 0.98, 0.96), whiteCore * 0.88);
          // Subtle drafting pencil grid lines in the sketch sky
          float gDot = screenHalftone(6.4, smoothstep(0.12, 0.72, abs(y)) * 0.22);
          sketchSky = mix(sketchSky, vec3(0.22, 0.18, 0.17), gDot * 0.22);

          float d1 = abs(fract((gl_FragCoord.x + gl_FragCoord.y) / 6.0) - 0.5);
          float stroke = smoothstep(0.14, 0.03, d1) * wipe.y;
          col = mix(col, sketchSky, wipe.x);
          col = mix(col, vec3(0.12, 0.09, 0.08), stroke * 0.68);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const castleSkyDome = new THREE.Mesh(new THREE.SphereGeometry(205, 32, 20), castleSkyMat);
  castleSkyDome.renderOrder = -10;
  castleSkyDome.frustumCulled = false;
  castleSkyDome.userData.dynamic = true;
  castleRoot.add(castleSkyDome);

  // Architectural Shader (Halftone woodblock + Real-time "Take On Me" Sketch Map transform!)
  const castleArchFrag = `
    uniform vec3 uBaseColor;
    uniform vec3 uInkColor;
    uniform vec3 uAmbientTint;
    uniform vec3 uShadowTint;
    uniform vec3 uLightDir;
    uniform vec3 uFogColor;
    uniform float uFogDensitySq;
    uniform float uHatchMode;
    uniform float uHatchScale;
    uniform float uDotScale;
    uniform float uWarmRim;
    uniform vec3 uRimColor;

    varying vec3 vWorldNormal;
    varying vec2 vUv;
    varying float vFogDepth;

    ${halftoneGLSL}
    ${sketchWipeGLSL}

    void main() {
      vec3 N = normalize(vWorldNormal);
      float NdotL = dot(N, normalize(uLightDir));
      float light = clamp(NdotL * 0.50 + 0.50, 0.0, 1.0);

      vec3 litBase = uBaseColor * uAmbientTint;
      float shadowAmt = smoothstep(0.76, 0.18, light);
      float dotMask = screenHalftone(uDotScale, shadowAmt * 0.50);

      vec3 darkTone = mix(litBase, uShadowTint, 0.82);
      vec3 col = mix(litBase, darkTone, dotMask * 0.80);

      if (light < 0.28) {
        col = mix(col, uShadowTint, 0.52);
      }

      if (uHatchMode > 0.5 && uHatchMode < 1.5) {
        float vLine = abs(fract(vUv.x * uHatchScale) - 0.5);
        col = mix(col, uInkColor, smoothstep(0.09, 0.03, vLine) * 0.52);
      } else if (uHatchMode >= 1.5 && uHatchMode < 2.5) {
        float hLine = abs(fract(vUv.y * uHatchScale) - 0.5);
        col = mix(col, uInkColor, smoothstep(0.09, 0.035, hLine) * 0.56);
      } else if (uHatchMode >= 2.5) {
        float vL = abs(fract(vUv.x * uHatchScale) - 0.5);
        float hL = abs(fract(vUv.y * uHatchScale) - 0.5);
        float grid = max(smoothstep(0.08, 0.03, vL), smoothstep(0.08, 0.03, hL));
        col = mix(col, uInkColor, grid * 0.36);
      }

      float underRim = smoothstep(0.25, 0.95, abs(N.x) * 0.52 + max(0.0, -N.y) * 0.72 + max(0.0, N.y) * 0.38);
      col += uRimColor * underRim * uWarmRim;

      // Apply "Take On Me" rotoscope pencil-sketch transformation!
      vec2 wipe = computeSketchWipe();
      col = applyPencilSketch(col, light, wipe);

      float fogFactor = 1.0 - exp(-uFogDensitySq * vFogDepth * vFogDepth);
      col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function makeCastleArchMat(
    baseHex,
    hatchMode = 0,
    hatchScale = 14,
    warmRim = 0.85,
    rimColorHex = 0x3d190a
  ) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uBaseColor: { value: new THREE.Color(baseHex) },
        uInkColor: castleUniforms.uInkColor,
        uAmbientTint: castleUniforms.uAmbientTint,
        uShadowTint: castleUniforms.uShadowTint,
        uLightDir: castleUniforms.uLightDir,
        uFogColor: castleUniforms.uFogColor,
        uFogDensitySq: castleUniforms.uFogDensitySq,
        uHatchMode: { value: hatchMode },
        uHatchScale: { value: hatchScale },
        uDotScale: { value: 5.0 },
        uWarmRim: { value: warmRim },
        uRimColor: { value: new THREE.Color(rimColorHex) },
        uSketchBlend: castleUniforms.uSketchBlend,
        uResolution: castleUniforms.uResolution,
        uTime: castleUniforms.uTime,
      },
      vertexShader: commonVert,
      fragmentShader: castleArchFrag,
    });
  }

  // Sketch-Aware Textured Material (so Shoji, Tatami, Fusuma, Banners, & Lanterns ALSO rotoscope into ink sketches!)
  const castleTexturedFrag = `
    uniform sampler2D uMap;
    uniform vec3 uFogColor;
    uniform float uFogDensitySq;
    uniform float uAlphaTest;
    uniform float uPreserveSketchTex;

    varying vec2 vUv;
    varying float vFogDepth;

    ${sketchWipeGLSL}

    void main() {
      vec4 tex = texture2D(uMap, vUv);
      if (tex.a < uAlphaTest) discard;
      vec3 col = tex.rgb;

      if (uPreserveSketchTex < 0.5) {
        vec2 wipe = computeSketchWipe();
        if (wipe.x > 0.001) {
          float lum = dot(col, vec3(0.299, 0.587, 0.114));
          // Convert colored texture into crisp ink-line architectural drawing on cream paper!
          vec3 inkLine = mix(vec3(0.10, 0.08, 0.075), vec3(0.955, 0.925, 0.875), smoothstep(0.18, 0.52, lum));
          float d1 = abs(fract((gl_FragCoord.x + gl_FragCoord.y) / 6.0) - 0.5);
          float hatch = smoothstep(0.14, 0.03, d1);
          if (lum < 0.55) {
            inkLine = mix(inkLine, vec3(0.12, 0.09, 0.08), hatch * 0.35);
          }
          col = mix(col, inkLine, wipe.x);
          col = mix(col, vec3(0.10, 0.08, 0.075), hatch * wipe.y * 0.72);
        }
      }

      float fogFactor = 1.0 - exp(-uFogDensitySq * vFogDepth * vFogDepth);
      col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
      gl_FragColor = vec4(col, tex.a);
    }
  `;

  function makeCastleTexturedMat(tex, { doubleSide = false, alphaTest = 0.0, preserveSketchTex = false } = {}) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex },
        uFogColor: castleUniforms.uFogColor,
        uFogDensitySq: castleUniforms.uFogDensitySq,
        uAlphaTest: { value: alphaTest },
        uPreserveSketchTex: { value: preserveSketchTex ? 1.0 : 0.0 },
        uSketchBlend: castleUniforms.uSketchBlend,
        uResolution: castleUniforms.uResolution,
        uTime: castleUniforms.uTime,
      },
      vertexShader: commonVert,
      fragmentShader: castleTexturedFrag,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      transparent: alphaTest > 0,
    });
  }

  // Warm Lantern-Lit Character Cutout Material (grades daylight anime PNGs into Wing I's amber/mahogany lighting + fog + sketch wipe)
  const castleCutoutFrag = `
    uniform sampler2D uMap;
    uniform vec3 uFogColor;
    uniform float uFogDensitySq;
    uniform float uSide;

    varying vec2 vUv;
    varying float vFogDepth;

    ${halftoneGLSL}
    ${sketchWipeGLSL}

    void main() {
      vec4 tex = texture2D(uMap, vUv);
      if (tex.a < 0.45) discard;
      vec3 col = tex.rgb;

      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 warmGrade = col * vec3(0.86, 0.74, 0.62);
      vec3 shadowFloor = vec3(0.10, 0.045, 0.04);
      col = mix(shadowFloor, warmGrade, smoothstep(0.02, 0.96, lum) * 0.88 + 0.12);

      float flicker = 0.92 + 0.08 * sin(uTime * 3.1 + uSide * 2.4) * cos(uTime * 1.7 + uSide);
      float lanternSide = uSide < 0.0 ? (1.0 - vUv.x) : vUv.x;
      float sideGlow = smoothstep(0.32, 0.98, lanternSide) * smoothstep(0.05, 0.85, vUv.y);
      col += vec3(0.22, 0.10, 0.03) * sideGlow * flicker;

      float topFill = smoothstep(0.55, 1.0, vUv.y) * 0.08;
      col += vec3(0.95, 0.52, 0.22) * topFill * flicker;

      float footAO = mix(0.62, 1.0, smoothstep(0.0, 0.14, vUv.y));
      col *= footAO;

      float darkMask = smoothstep(0.42, 0.10, lum);
      float dotMask = screenHalftone(5.0, darkMask * 0.35);
      col = mix(col, col * 0.78, dotMask * 0.45);

      vec2 wipe = computeSketchWipe();
      if (wipe.x > 0.001) {
        vec3 inkLine = mix(vec3(0.10, 0.08, 0.075), vec3(0.955, 0.925, 0.875), smoothstep(0.18, 0.52, lum));
        float d1 = abs(fract((gl_FragCoord.x + gl_FragCoord.y) / 6.0) - 0.5);
        float hatch = smoothstep(0.14, 0.03, d1);
        if (lum < 0.55) {
          inkLine = mix(inkLine, vec3(0.12, 0.09, 0.08), hatch * 0.35);
        }
        col = mix(col, inkLine, wipe.x);
        col = mix(col, vec3(0.10, 0.08, 0.075), hatch * wipe.y * 0.72);
      }

      float fogFactor = 1.0 - exp(-uFogDensitySq * vFogDepth * vFogDepth);
      col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
      gl_FragColor = vec4(col, tex.a);
    }
  `;

  function makeCastleCutoutMat(tex, side = -1) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex },
        uFogColor: castleUniforms.uFogColor,
        uFogDensitySq: castleUniforms.uFogDensitySq,
        uSide: { value: side },
        uSketchBlend: castleUniforms.uSketchBlend,
        uResolution: castleUniforms.uResolution,
        uTime: castleUniforms.uTime,
      },
      vertexShader: commonVert,
      fragmentShader: castleCutoutFrag,
      side: THREE.DoubleSide,
      transparent: true,
    });
  }

  // Ink-Sketch + Halftone Cutout Material for Wing II (Kiriya's Castle Map & Static Kasugai Crows):
  // blends into bright cream drafting paper with manga halftone dots + hides during transitions via uSketchBlend!
  const castleSketchCutoutFrag = `
    uniform sampler2D uMap;
    uniform vec3 uFogColor;
    uniform float uFogDensitySq;

    varying vec2 vUv;
    varying float vFogDepth;

    ${halftoneGLSL}
    ${sketchWipeGLSL}

    void main() {
      float vis = smoothstep(0.84, 0.98, uSketchBlend);
      if (vis <= 0.001) discard;

      vec4 tex = texture2D(uMap, vUv);
      if (tex.a < 0.45) discard;
      vec3 col = tex.rgb;

      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      float redAccent = clamp((col.r - max(col.g, col.b)) * 2.4, 0.0, 1.0);

      // Sumi-ink & warm cream drafting-paper base with selective hand-tinted talisman red
      vec3 sumiPaper = mix(vec3(0.11, 0.09, 0.085), vec3(0.955, 0.925, 0.875), smoothstep(0.08, 0.90, lum));
      vec3 paperTint = mix(sumiPaper, col * vec3(0.98, 0.94, 0.88), 0.22 + redAccent * 0.58);

      // Screen-space manga halftone screentone + architectural pencil hatch matching Wing II
      float toneAmt = smoothstep(0.72, 0.12, lum);
      float dotMask = screenHalftone(5.0, toneAmt * 0.48);
      paperTint = mix(paperTint, vec3(0.11, 0.085, 0.08), dotMask * 0.36);

      float d1 = abs(fract((gl_FragCoord.x + gl_FragCoord.y) / 6.0) - 0.5);
      float hatch = smoothstep(0.14, 0.03, d1);
      if (lum < 0.48 && lum > 0.08) {
        paperTint = mix(paperTint, vec3(0.11, 0.085, 0.08), hatch * 0.24);
      }

      // Softly feather the very bottom edge (for Kiriya tucked behind the drafting parapet)
      float bottomFade = smoothstep(0.0, 0.04, vUv.y);

      float fogFactor = 1.0 - exp(-uFogDensitySq * vFogDepth * vFogDepth);
      vec3 finalCol = mix(paperTint, uFogColor, clamp(fogFactor, 0.0, 1.0));
      gl_FragColor = vec4(finalCol, tex.a * vis * bottomFade);
    }
  `;

  function makeSketchCutoutMat(tex, doubleSide = false) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex },
        uFogColor: castleUniforms.uFogColor,
        uFogDensitySq: castleUniforms.uFogDensitySq,
        uSketchBlend: castleUniforms.uSketchBlend,
        uResolution: castleUniforms.uResolution,
        uTime: castleUniforms.uTime,
      },
      vertexShader: commonVert,
      fragmentShader: castleSketchCutoutFrag,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      transparent: true,
    });
  }

  // Midnight-Emerald Lotus Pond Cutout Material for Wing III (Doma's Sanctuary — Shinobu Kocho):
  // grades bright anime colors into midnight indigo + bioluminescent emerald pond under-glow + golden pier lantern rim!
  const castleDomaCutoutFrag = `
    uniform sampler2D uMap;
    uniform vec3 uFogColor;
    uniform float uFogDensitySq;
    uniform float uSide;

    varying vec2 vUv;
    varying float vFogDepth;

    ${halftoneGLSL}
    ${sketchWipeGLSL}

    void main() {
      vec4 tex = texture2D(uMap, vUv);
      if (tex.a < 0.45) discard;
      vec3 col = tex.rgb;

      // 1. Midnight indigo-teal ambient grading matching Doma's Lotus Pond
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 coolGrade = col * vec3(0.68, 0.78, 0.90);
      vec3 shadowFloor = vec3(0.03, 0.08, 0.12);
      col = mix(shadowFloor, coolGrade, smoothstep(0.02, 0.96, lum) * 0.86 + 0.14);

      // 2. Bioluminescent emerald lotus pond bounce rising from beneath the boardwalk
      float pondPulse = 0.92 + 0.08 * sin(uTime * 1.9);
      float underGlow = (1.0 - smoothstep(0.05, 0.65, vUv.y)) * pondPulse;
      col += vec3(0.06, 0.34, 0.30) * underGlow * 0.72;

      // 3. Warm golden pier lantern rim on the side facing the boardwalk lantern
      float flicker = 0.93 + 0.07 * sin(uTime * 3.0 + 1.1) * cos(uTime * 1.8);
      float lanternSide = uSide < 0.0 ? (1.0 - vUv.x) : vUv.x;
      float sideRim = smoothstep(0.40, 0.98, lanternSide) * smoothstep(0.10, 0.88, vUv.y);
      col += vec3(0.26, 0.14, 0.04) * sideRim * flicker;

      // 4. Foot-contact ambient occlusion on the wooden boardwalk
      float footAO = mix(0.60, 1.0, smoothstep(0.0, 0.12, vUv.y));
      col *= footAO;

      // 5. Subtle manga halftone in darker uniform folds
      float darkMask = smoothstep(0.40, 0.08, lum);
      float dotMask = screenHalftone(5.0, darkMask * 0.34);
      col = mix(col, col * 0.78, dotMask * 0.42);

      // 6. Wing III midnight-teal distance fog
      float fogFactor = 1.0 - exp(-uFogDensitySq * vFogDepth * vFogDepth);
      col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
      gl_FragColor = vec4(col, tex.a);
    }
  `;

  function makeDomaCutoutMat(tex, side = 1) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex },
        uFogColor: castleUniforms.uFogColor,
        uFogDensitySq: castleUniforms.uFogDensitySq,
        uSide: { value: side },
        uSketchBlend: castleUniforms.uSketchBlend,
        uResolution: castleUniforms.uResolution,
        uTime: castleUniforms.uTime,
      },
      vertexShader: commonVert,
      fragmentShader: castleDomaCutoutFrag,
      side: THREE.DoubleSide,
      transparent: true,
    });
  }

  // Nakime Dual-State Cutout Material for Wing IV (smoothly transitions from bangs-covered -> glowing Upper Rank 4 open eye!)
  const castleNakimeFrag = `
    uniform sampler2D uMapClosed;
    uniform sampler2D uMapOpen;
    uniform float uEyeOpen;
    uniform vec3 uFogColor;
    uniform float uFogDensitySq;

    varying vec2 vUv;
    varying float vFogDepth;

    ${halftoneGLSL}
    ${sketchWipeGLSL}

    void main() {
      vec4 tC = texture2D(uMapClosed, vUv);
      vec4 tO = texture2D(uMapOpen, vUv);

      // Premultiplied cross-fade so silhouette transitions smoothly with zero dark fringe
      float a = mix(tC.a, tO.a, uEyeOpen);
      if (a < 0.42) discard;
      vec3 col = (tC.rgb * tC.a * (1.0 - uEyeOpen) + tO.rgb * tO.a * uEyeOpen) / max(a, 0.001);

      // 1. Wing IV warm gold-leaf & candlelight andon grading
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 warmGrade = col * vec3(0.88, 0.77, 0.64);
      vec3 shadowFloor = vec3(0.08, 0.04, 0.035);
      col = mix(shadowFloor, warmGrade, smoothstep(0.02, 0.96, lum) * 0.88 + 0.12);

      // 2. Symmetrical golden floor-andon rim glow from both sides of Wing IV
      float flicker = 0.93 + 0.07 * sin(uTime * 2.8) * cos(uTime * 1.6);
      float edgeRim = smoothstep(0.32, 0.96, abs(vUv.x - 0.5) * 2.0) * smoothstep(0.05, 0.85, vUv.y);
      col += vec3(0.24, 0.15, 0.04) * edgeRim * flicker;

      // 3. Eerie glowing Upper Rank Four (肆) pink-crimson eye flare as uEyeOpen -> 1.0!
      float eyeRegion = smoothstep(0.58, 0.72, vUv.y) * (1.0 - smoothstep(0.80, 0.90, vUv.y))
                      * (1.0 - smoothstep(0.14, 0.28, abs(vUv.x - 0.44)));
      float pinkness = clamp((tO.r - tO.g) * 2.6, 0.0, 1.0);
      float eyePulse = 0.88 + 0.12 * sin(uTime * 4.2);
      col += vec3(0.95, 0.24, 0.52) * eyeRegion * pinkness * uEyeOpen * 0.85 * eyePulse;

      // 4. Seated floor-contact ambient occlusion
      float seatAO = mix(0.60, 1.0, smoothstep(0.0, 0.12, vUv.y));
      col *= seatAO;

      // 5. Subtle manga halftone in dark kimono folds
      float darkMask = smoothstep(0.38, 0.08, lum);
      float dotMask = screenHalftone(5.0, darkMask * 0.34);
      col = mix(col, col * 0.78, dotMask * 0.42);

      // 6. Wing IV distance fog
      float fogFactor = 1.0 - exp(-uFogDensitySq * vFogDepth * vFogDepth);
      col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
      gl_FragColor = vec4(col, a);
    }
  `;

  function makeNakimeCutoutMat(texClosed, texOpen) {
    const eyeU = { value: 0.0 };
    nakimeEyeUniform = eyeU;
    return new THREE.ShaderMaterial({
      uniforms: {
        uMapClosed: { value: texClosed },
        uMapOpen: { value: texOpen },
        uEyeOpen: eyeU,
        uFogColor: castleUniforms.uFogColor,
        uFogDensitySq: castleUniforms.uFogDensitySq,
        uSketchBlend: castleUniforms.uSketchBlend,
        uResolution: castleUniforms.uResolution,
        uTime: castleUniforms.uTime,
      },
      vertexShader: commonVert,
      fragmentShader: castleNakimeFrag,
      side: THREE.DoubleSide,
      transparent: true,
    });
  }

  // Fire-Above / Ice-Compass-Below Cutout Material for Akaza in the Final Arena:
  // blends electric-cyan compass under-glow + fiery amber upper-tower rim + subtle manga halftone + arena fog!
  const castleAkazaCutoutFrag = `
    uniform sampler2D uMap;
    uniform vec3 uFogColor;
    uniform float uFogDensitySq;

    varying vec2 vUv;
    varying float vFogDepth;

    ${halftoneGLSL}
    ${sketchWipeGLSL}

    void main() {
      vec4 tex = texture2D(uMap, vUv);
      if (tex.a < 0.45) discard;
      vec3 col = tex.rgb;

      // 1. Moody twilight-blue arena grading so Akaza blends into the dark timber stage & smoky blue mist
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 baseGrade = col * vec3(0.72, 0.78, 0.88);
      vec3 shadowFloor = vec3(0.035, 0.06, 0.12);
      col = mix(shadowFloor, baseGrade, smoothstep(0.02, 0.96, lum) * 0.86 + 0.14);

      // 2. Pulsing electric-cyan Compass Needle (羅針) light rising from beneath Akaza's feet!
      float compassPulse = 0.86 + 0.14 * sin(uTime * 2.2);
      float iceUnder = (1.0 - smoothstep(0.02, 0.65, vUv.y)) * compassPulse;
      col += vec3(0.10, 0.58, 0.92) * iceUnder * 0.68;

      // 3. Fiery amber-orange ceiling lantern & upper-tower rim washing across his hair & shoulders!
      float fireFlicker = 0.92 + 0.08 * sin(uTime * 3.3) * cos(uTime * 1.9);
      float fireTop = smoothstep(0.50, 0.98, vUv.y) * fireFlicker;
      col += vec3(0.48, 0.20, 0.04) * fireTop * 0.72;

      // 4. Subtle manga halftone in darker shadows
      float darkMask = smoothstep(0.38, 0.08, lum);
      float dotMask = screenHalftone(5.0, darkMask * 0.34);
      col = mix(col, col * 0.80, dotMask * 0.40);

      // 5. Final Arena distance fog
      float fogFactor = 1.0 - exp(-uFogDensitySq * vFogDepth * vFogDepth);
      col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
      gl_FragColor = vec4(col, tex.a);
    }
  `;

  function makeAkazaCutoutMat(tex) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex },
        uFogColor: castleUniforms.uFogColor,
        uFogDensitySq: castleUniforms.uFogDensitySq,
        uSketchBlend: castleUniforms.uSketchBlend,
        uResolution: castleUniforms.uResolution,
        uTime: castleUniforms.uTime,
      },
      vertexShader: commonVert,
      fragmentShader: castleAkazaCutoutFrag,
      side: THREE.DoubleSide,
      transparent: true,
    });
  }

  function createContactShadowTex() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0.0, 'rgba(18, 6, 6, 0.64)');
    grad.addColorStop(0.55, 'rgba(20, 8, 8, 0.30)');
    grad.addColorStop(1.0, 'rgba(20, 8, 8, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  // Sketch-Aware Soft Additive Glow Material (cleanly fades out additive orange glow halos in Sketch Map World!)
  function makeCastleGlowMat(colorHex, maxAlpha = 0.36, keepInSketch = false) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uMaxAlpha: { value: maxAlpha },
        uSketchBlend: castleUniforms.uSketchBlend,
        uKeepInSketch: { value: keepInSketch ? 1.0 : 0.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uMaxAlpha;
        uniform float uSketchBlend;
        uniform float uKeepInSketch;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;
          float fade = mix(1.0 - uSketchBlend, 1.0, uKeepInSketch);
          if (fade < 0.01) discard;
          float a = pow(1.0 - r, 2.2) * uMaxAlpha * fade;
          gl_FragColor = vec4(uColor, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
  }

  // Rich Architectural Materials
  const matDarkWood = makeCastleArchMat(0x38211b, 1, 14, 0.85, 0x3d190a);
  const matCedarBeam = makeCastleArchMat(0x5d3728, 2, 12, 0.95, 0x451d0d);
  const matEbonyRoof = makeCastleArchMat(0x1f1419, 2, 16, 0.65, 0x2b1214);
  const matCrimsonLacquer = makeCastleArchMat(0x9e2c22, 0, 1, 1.25, 0x4c170e);
  const matGoldLeaf = makeCastleArchMat(0xdca94a, 0, 1, 1.0, 0x52310d);
  const matWashiPlaster = makeCastleArchMat(0xf0e1c4, 0, 1, 0.55, 0x3d2212);
  const matStoneLantern = makeCastleArchMat(0x887c74, 2, 10, 0.65, 0x3b2212);

  // Doma's Lotus Temple Materials (Midnight ebony pier wood, jade foliage, icy roof trim, vermilion temple!)
  const matPierWood = makeCastleArchMat(0x1a1e26, 1, 16, 0.9, 0x164a4a);
  const matTempleEaveIce = makeCastleArchMat(0x6494b8, 2, 14, 1.2, 0x265e8a);
  const matTempleDarkRoof = makeCastleArchMat(0x161926, 2, 16, 0.75, 0x1a3452);
  const matTempleVermilion = makeCastleArchMat(0xb83524, 0, 1, 1.35, 0x6b260c);
  const matLilyPad = makeCastleArchMat(0x1f5e42, 0, 1, 1.15, 0x1a6e4c);
  const matLotusPink = makeCastleArchMat(0xf6b8cc, 0, 1, 1.1, 0x5c2238);
  const matLotusCream = makeCastleArchMat(0xfff4e0, 0, 1, 1.0, 0x4a3820);

  // Akaza's Battle Arena Materials (Monumental charred cedar + cold icy-blue chasm timber!)
  const matAkazaTimber = makeCastleArchMat(0x281b18, 1, 16, 0.9, 0x1d406e);
  const matAkazaBlueTower = makeCastleArchMat(0x16263c, 2, 14, 1.15, 0x2268a8);

  const castleInkEdgeMat = new THREE.LineBasicMaterial({ color: 0x090406 });

  const edgesCache = new WeakMap();
  function getCachedEdges(geo, angle = 24) {
    let byAngle = edgesCache.get(geo);
    if (!byAngle) {
      byAngle = new Map();
      edgesCache.set(geo, byAngle);
    }
    let edges = byAngle.get(angle);
    if (!edges) {
      edges = new THREE.EdgesGeometry(geo, angle);
      byAngle.set(angle, edges);
    }
    return edges;
  }

  function addCastleEdges(mesh, angle = 24, mat = castleInkEdgeMat) {
    const edges = getCachedEdges(mesh.geometry, angle);
    mesh.add(new THREE.LineSegments(edges, mat));
    return mesh;
  }

  // ---------------------------------------------------------------------------
  // 2. PROCEDURAL TEXTURES: SHOJI, SKETCH MAP DECK, TATAMI, BYOBU, LOTUS POND,
  //    AND AKAZA'S 12-POINT COMPASS NEEDLE (破壊殺・羅針) FLOOR MANDALA
  // ---------------------------------------------------------------------------
  function createShojiTex(variant = 0) {
    return createCanvasTex(256, 256, (ctx, w, h) => {
      const palettes = [
        ['#fff6d8', '#ffc462', '#d86d24'], // 0: Warm Golden Kumiko
        ['#f8f2e6', '#e6dccb', '#c8bcb0'], // 1: Crisp Architectural Sketch Lattice (Wing B!)
        ['#fff5de', '#f0ba66', '#b86826'], // 2: Cream-Gold Seigaiha Wave
        ['#d6f4ff', '#62b8f5', '#15447a'], // 3: Glacial Cyan-Blue Shoji (Akaza Lower Abyss!)
        ['#ffd8a8', '#f05a28', '#8a1c14'], // 4: Blazing Temple Crimson-Amber (Doma Central Shrine!)
      ];
      const pal = palettes[variant % palettes.length];
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 16, w * 0.5, h * 0.5, w * 0.76);
      grad.addColorStop(0, pal[0]);
      grad.addColorStop(0.58, pal[1]);
      grad.addColorStop(1, pal[2]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      if (variant % 5 === 1) {
        // Dense black-ink architectural elevation wireframe panes (Image 1!)
        ctx.strokeStyle = '#140f0e';
        ctx.lineWidth = 4;
        for (let c = 1; c < 6; c++) {
          const x = (w / 6) * c;
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
        }
        for (let r = 1; r < 8; r++) {
          const y = (h / 8) * r;
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }
        // Subtle diagonal drafting pen hatch in lower third
        ctx.strokeStyle = 'rgba(20, 15, 14, 0.35)';
        ctx.lineWidth = 2;
        for (let i = -h; i < w + h; i += 14) {
          ctx.beginPath(); ctx.moveTo(i, h * 0.68); ctx.lineTo(i - 60, h); ctx.stroke();
        }
      } else if (variant % 5 === 2) {
        // Seigaiha concentric waves + lattice
        ctx.strokeStyle = 'rgba(58, 28, 16, 0.34)';
        ctx.lineWidth = 2.5;
        const r = 32;
        for (let row = 0; row <= h / (r * 0.65) + 1; row++) {
          const y = row * r * 0.65;
          const offsetX = (row % 2) * r;
          for (let x = -r; x <= w + r; x += r * 2) {
            for (let k = 1; k <= 3; k++) {
              ctx.beginPath();
              ctx.arc(x + offsetX, y, (r * k) / 3, Math.PI, 0);
              ctx.stroke();
            }
          }
        }
        ctx.strokeStyle = '#1b0e0b';
        ctx.lineWidth = 6;
        for (let c = 1; c < 4; c++) {
          ctx.beginPath(); ctx.moveTo((w / 4) * c, 0); ctx.lineTo((w / 4) * c, h); ctx.stroke();
        }
        for (let rIdx = 1; rIdx < 4; rIdx++) {
          ctx.beginPath(); ctx.moveTo(0, (h / 4) * rIdx); ctx.lineTo(w, (h / 4) * rIdx); ctx.stroke();
        }
      } else {
        ctx.fillStyle = 'rgba(255, 248, 224, 0.14)';
        for (let y = 10; y < h; y += 16) {
          ctx.fillRect(0, y, w, 2);
        }
        ctx.strokeStyle = '#150b0a';
        ctx.lineWidth = 7;
        for (let c = 1; c < 4; c++) {
          const x = (w / 4) * c;
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
        }
        for (let r = 1; r < 6; r++) {
          const y = (h / 6) * r;
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }
      }

      if (variant % 5 !== 1) {
        ctx.fillStyle = variant % 5 === 3 ? '#0e1d36' : '#24130f';
        ctx.fillRect(0, h * 0.82, w, h * 0.18);
      }
      ctx.strokeStyle = '#0e0706';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
    });
  }

  const shojiMats = [0, 1, 2, 3, 4].map((v) => {
    const tex = createShojiTex(v);
    tex.anisotropy = Math.min(tex.anisotropy || effectiveAniso, effectiveAniso);
    return makeCastleTexturedMat(tex, { doubleSide: true, preserveSketchTex: v === 1 });
  });

  function createTatamiTex() {
    return createCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#a8945e';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(65, 50, 28, 0.16)';
      for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);

      const mats = [
        [0, 0, 256, 128],
        [256, 0, 256, 256],
        [0, 128, 128, 256],
        [128, 128, 128, 256],
        [256, 256, 256, 128],
        [0, 384, 256, 128],
        [256, 384, 256, 128],
      ];
      mats.forEach(([x, y, mw, mh], idx) => {
        ctx.fillStyle = idx % 2 === 0 ? 'rgba(255, 224, 150, 0.14)' : 'rgba(55, 38, 18, 0.14)';
        ctx.fillRect(x, y, mw, mh);
        ctx.strokeStyle = '#1b110d';
        ctx.lineWidth = 12;
        ctx.strokeRect(x + 6, y + 6, mw - 12, mh - 12);
        ctx.strokeStyle = 'rgba(218, 156, 72, 0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 14, y + 14, mw - 28, mh - 28);
      });
    });
  }

  const tatamiTex = createTatamiTex();
  tatamiTex.wrapS = THREE.RepeatWrapping;
  tatamiTex.wrapT = THREE.RepeatWrapping;
  tatamiTex.anisotropy = effectiveAniso;
  const matTatami = makeCastleTexturedMat(tatamiTex);

  // Wing B Architectural Sketch-Map Walkway Texture (Black Ink Cartography on Cream Paper — Image 1!)
  function createSketchMapDeckTex() {
    return createCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#f5ede0';
      ctx.fillRect(0, 0, w, h);

      // Fine architectural millimeter graph lines
      ctx.strokeStyle = 'rgba(26, 20, 18, 0.16)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i <= w; i += 32) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
      }

      // Bold hand-inked architectural floorplan beams & dashed projection lines
      ctx.strokeStyle = '#1a1412';
      ctx.lineWidth = 6;
      ctx.strokeRect(14, 14, w - 28, h - 28);

      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, 0); ctx.lineTo(w * 0.5, h);
      ctx.moveTo(0, h * 0.5); ctx.lineTo(w, h * 0.5);
      ctx.stroke();

      // Vermilion cartography crosshair + dashed survey circle (movie map vibe!)
      ctx.save();
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = 'rgba(196, 56, 42, 0.72)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, 76, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Architectural hatching blocks in corners
      ctx.strokeStyle = 'rgba(26, 20, 18, 0.45)';
      ctx.lineWidth = 2;
      for (let k = 0; k < 64; k += 10) {
        ctx.beginPath(); ctx.moveTo(20 + k, 20); ctx.lineTo(20, 20 + k); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(w - 20 - k, h - 20); ctx.lineTo(w - 20, h - 20 - k); ctx.stroke();
      }
    });
  }

  const sketchDeckTex = createSketchMapDeckTex();
  sketchDeckTex.wrapS = THREE.RepeatWrapping;
  sketchDeckTex.wrapT = THREE.RepeatWrapping;
  sketchDeckTex.anisotropy = effectiveAniso;
  const matSketchDeck = makeCastleTexturedMat(sketchDeckTex, { preserveSketchTex: true });

  // Akaza's Charred Midnight Tatami Arena Floor Texture (so the electric-cyan Compass Needle pops!)
  function createAkazaFloorTex() {
    return createCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#1d2230';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(8, 10, 18, 0.28)';
      for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);

      const mats = [
        [0, 0, 256, 128],
        [256, 0, 256, 256],
        [0, 128, 128, 256],
        [128, 128, 128, 256],
        [256, 256, 256, 128],
        [0, 384, 256, 128],
        [256, 384, 256, 128],
      ];
      mats.forEach(([x, y, mw, mh], idx) => {
        ctx.fillStyle = idx % 2 === 0 ? 'rgba(92, 148, 210, 0.08)' : 'rgba(6, 8, 16, 0.18)';
        ctx.fillRect(x, y, mw, mh);
        ctx.strokeStyle = '#090b12';
        ctx.lineWidth = 12;
        ctx.strokeRect(x + 6, y + 6, mw - 12, mh - 12);
        ctx.strokeStyle = 'rgba(110, 195, 255, 0.22)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 14, y + 14, mw - 28, mh - 28);
      });
    });
  }

  const akazaFloorTex = createAkazaFloorTex();
  akazaFloorTex.wrapS = THREE.RepeatWrapping;
  akazaFloorTex.wrapT = THREE.RepeatWrapping;
  akazaFloorTex.anisotropy = effectiveAniso;
  const matAkazaFloor = makeCastleTexturedMat(akazaFloorTex);

  // Akaza's 12-Point Snowflake Compass Needle (破壊殺・羅針) Floor Mandala Texture!
  function createAkazaCompassTex() {
    return createCanvasTex(512, 512, (ctx, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      ctx.clearRect(0, 0, w, h);

      // Soft icy cyan center aura
      const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 240);
      grad.addColorStop(0, 'rgba(165, 232, 255, 0.55)');
      grad.addColorStop(0.55, 'rgba(64, 168, 255, 0.28)');
      grad.addColorStop(1, 'rgba(20, 80, 180, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Outer & inner luminous snowflake compass rings
      ctx.strokeStyle = '#9ce4ff';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(cx, cy, 212, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, cy, 174, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 78, 0, Math.PI * 2); ctx.stroke();

      // 12 crystalline compass spikes (Destructive Death: Compass Needle!)
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const isMajor = i % 2 === 0;
        const rOut = isMajor ? 242 : 196;
        const rIn = 34;

        ctx.strokeStyle = isMajor ? '#d8f6ff' : '#70c4ff';
        ctx.lineWidth = isMajor ? 7 : 4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
        ctx.lineTo(cx + Math.cos(ang) * rOut, cy + Math.sin(ang) * rOut);
        ctx.stroke();

        // Snowflake chevron barbs along each major spoke
        if (isMajor) {
          const midR = 148;
          const mx = cx + Math.cos(ang) * midR;
          const my = cy + Math.sin(ang) * midR;
          ctx.lineWidth = 4;
          [-0.55, 0.55].forEach((da) => {
            ctx.beginPath();
            ctx.moveTo(mx, my);
            ctx.lineTo(mx + Math.cos(ang + da) * 40, my + Math.sin(ang + da) * 40);
            ctx.stroke();
          });
        }
      }

      // Inner crystal kanji "殺 / 羅" subtle emblem
      ctx.fillStyle = 'rgba(220, 248, 255, 0.9)';
      ctx.font = '700 48px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('羅', cx, cy + 2);
    });
  }

  const akazaCompassTex = createAkazaCompassTex();
  akazaCompassTex.anisotropy = effectiveAniso;
  const matAkazaCompass = new THREE.MeshBasicMaterial({
    map: akazaCompassTex,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Painted Gold-Leaf Fusuma & Wave Byobu Murals (Wing IV)
  function createFusumaTex() {
    return createCanvasTex(512, 256, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#d8b468');
      grad.addColorStop(0.5, '#f2d994');
      grad.addColorStop(1, '#b88440');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = 'rgba(42, 24, 18, 0.35)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(90, 120);
      ctx.lineTo(195, 175);
      ctx.lineTo(315, 92);
      ctx.lineTo(430, 155);
      ctx.lineTo(w, 108);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#1f120e';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(30, h - 18);
      ctx.quadraticCurveTo(135, 130, 260, 118);
      ctx.quadraticCurveTo(350, 110, 448, 62);
      ctx.stroke();

      ctx.fillStyle = '#241712';
      [
        [265, 56, 44, 16],
        [312, 48, 36, 14],
        [435, 60, 48, 18],
        [130, 122, 38, 14],
      ].forEach(([cx, cy, rx, ry]) => {
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.fillStyle = '#b42f24';
      ctx.fillRect(w - 58, h - 62, 26, 26);

      ctx.strokeStyle = '#180c09';
      ctx.lineWidth = 8;
      for (let i = 1; i < 4; i++) {
        const x = (w / 4) * i;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, w - 14, h - 14);
    });
  }

  function createByobuWaveTex() {
    return createCanvasTex(512, 256, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#f4dfab');
      grad.addColorStop(0.55, '#e8c474');
      grad.addColorStop(1, '#c89242');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#c83c2b';
      ctx.beginPath();
      ctx.arc(w * 0.72, h * 0.34, 44, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1c3354';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, 145);
      ctx.quadraticCurveTo(95, 70, 175, 138);
      ctx.quadraticCurveTo(250, 200, 335, 118);
      ctx.quadraticCurveTo(425, 58, w, 135);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#fbf0d8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(16, 142);
      ctx.quadraticCurveTo(95, 76, 175, 138);
      ctx.moveTo(295, 148);
      ctx.quadraticCurveTo(385, 78, 488, 128);
      ctx.stroke();

      ctx.strokeStyle = '#180c09';
      ctx.lineWidth = 8;
      for (let i = 1; i < 4; i++) {
        const x = (w / 4) * i;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      }
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, w - 14, h - 14);
    });
  }

  const fusumaTex = createFusumaTex();
  fusumaTex.anisotropy = effectiveAniso;
  const matFusuma = makeCastleTexturedMat(fusumaTex, { doubleSide: true });

  const byobuWaveTex = createByobuWaveTex();
  byobuWaveTex.anisotropy = effectiveAniso;
  const matByobuWave = makeCastleTexturedMat(byobuWaveTex, { doubleSide: true });

  // Vertical Calligraphy Banner Textures
  function createBannerTex(kanji, style = 'washi') {
    return createCanvasTex(128, 320, (ctx, w, h) => {
      ctx.fillStyle =
        style === 'crimson' ? '#a82b20' : style === 'sakura' ? '#edd0d8' : '#f8ecd4';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = style === 'crimson' ? '#f8ecd4' : '#1b0f0c';
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, w - 16, h - 16);

      ctx.fillStyle = style === 'crimson' ? '#fff5e0' : '#1b0f0c';
      const chars = Array.from(kanji);
      ctx.font = `700 ${chars.length > 2 ? 52 : 66}px serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const step = (h - 92) / Math.max(1, chars.length);
      chars.forEach((ch, idx) => {
        ctx.fillText(ch, w * 0.5, 34 + step * (idx + 0.5));
      });

      ctx.fillStyle = style === 'crimson' ? '#f4b459' : '#c83526';
      ctx.fillRect(w * 0.5 - 16, h - 48, 32, 26);
    });
  }

  const matBannerWashi = makeCastleTexturedMat(createBannerTex('無限', 'washi'), { doubleSide: true });
  const matBannerCrimson = makeCastleTexturedMat(createBannerTex('上弦', 'crimson'), { doubleSide: true });
  const matBannerSakura = makeCastleTexturedMat(createBannerTex('鬼殺', 'sakura'), { doubleSide: true });

  // Doma's Bioluminescent Emerald Lotus Pond Water Shader (Image 3!)
  const matLotusPondWater = new THREE.ShaderMaterial({
    uniforms: {
      uTime: castleUniforms.uTime,
      uFogColor: castleUniforms.uFogColor,
      uFogDensitySq: castleUniforms.uFogDensitySq,
      uSketchBlend: castleUniforms.uSketchBlend,
      uResolution: castleUniforms.uResolution,
    },
    vertexShader: commonVert,
    fragmentShader: `
      uniform vec3 uFogColor;
      uniform float uFogDensitySq;
      varying vec2 vUv;
      varying float vFogDepth;
      ${halftoneGLSL}
      ${sketchWipeGLSL}

      void main() {
        // Bioluminescent deep teal-emerald pond with animated glowing water ripples (Image 3!)
        vec2 p = vUv * 24.0;
        float w1 = sin(p.x * 1.3 + uTime * 0.85 + cos(p.y * 1.1 - uTime * 0.6));
        float w2 = cos(p.y * 1.7 - uTime * 0.72 + sin(p.x * 0.9 + uTime * 0.5));
        float ripple = clamp((w1 + w2) * 0.25 + 0.5, 0.0, 1.0);

        vec3 deepWater = vec3(0.025, 0.09, 0.13);
        vec3 jadeWater = vec3(0.06, 0.34, 0.28);
        vec3 brightEmerald = vec3(0.32, 0.86, 0.58);

        // Glowing emerald patches scattered beneath the surface
        float patchMask = smoothstep(0.54, 0.88, ripple);
        vec3 col = mix(deepWater, jadeWater, smoothstep(0.25, 0.75, ripple));
        col = mix(col, brightEmerald, patchMask * 0.55);

        // Warm blazing golden-orange reflection corridor from Doma's central temple staircase ahead!
        float centerLane = exp(-abs(vUv.x - 0.5) * 14.0);
        float farReach = smoothstep(0.35, 0.95, vUv.y);
        float reflShimmer = 0.65 + 0.35 * sin(vUv.y * 90.0 - uTime * 3.0);
        col += vec3(0.95, 0.45, 0.14) * centerLane * farReach * reflShimmer * 0.52;

        // Subtle 45-degree manga halftone water texture
        float dots = screenHalftone(5.4, (1.0 - ripple) * 0.28);
        col = mix(col, vec3(0.015, 0.04, 0.07), dots * 0.35);

        vec2 wipe = computeSketchWipe();
        col = applyPencilSketch(col, 0.55 + ripple * 0.3, wipe);

        float fogFactor = 1.0 - exp(-uFogDensitySq * vFogDepth * vFogDepth);
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  // Glow & Lantern Materials
  const matAmberGlow = makeCastleGlowMat(0xffa942, 0.42);
  const matCrimsonGlow = makeCastleGlowMat(0xe84824, 0.38);
  const matIceCyanGlow = makeCastleGlowMat(0x52c2ff, 0.46);
  const matEmeraldGlow = makeCastleGlowMat(0x48e8a8, 0.36);
  const matBlushGlow = makeCastleGlowMat(0xf4b2c6, 0.34);
  const matSketchRoseGlow = makeCastleGlowMat(0xe85a70, 0.42, true); // Visible in Sketch Map World!

  const matLanternCore = makeCastleArchMat(0xffdf8e, 0, 1, 1.3, 0x6b3a0c);
  const matCrimsonLanternCore = makeCastleArchMat(0xff6e48, 0, 1, 1.3, 0x6b1e0c);
  const matIceLanternCore = makeCastleArchMat(0xa6e8ff, 0, 1, 1.3, 0x1a5c94);

  function makeScaledPlaneGeo(w, h, repX, repY) {
    const geo = new THREE.PlaneGeometry(w, h);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * repX, uv.getY(i) * repY);
    }
    uv.needsUpdate = true;
    return geo;
  }

  // ---------------------------------------------------------------------------
  // 3. ARCHITECTURAL BUILDERS
  // ---------------------------------------------------------------------------
  function makeLanternGeos() {
    return {
      cap: new THREE.BoxGeometry(0.36, 0.08, 0.36),
      base: new THREE.BoxGeometry(0.32, 0.07, 0.32),
      body: new THREE.CylinderGeometry(0.18, 0.16, 0.52, 8),
      halo: new THREE.PlaneGeometry(2.5, 2.5),
    };
  }

  function createCastleLantern(variant = 'amber', scale = 1.0, geos = null) {
    const lg = geos || makeLanternGeos();
    const g = new THREE.Group();
    const cap = addCastleEdges(new THREE.Mesh(lg.cap, matEbonyRoof));
    cap.position.y = 0.29;
    const base = addCastleEdges(new THREE.Mesh(lg.base, matEbonyRoof));
    base.position.y = -0.29;
    const coreMat =
      variant === 'crimson'
        ? matCrimsonLanternCore
        : variant === 'ice'
          ? matIceLanternCore
          : matLanternCore;
    const body = addCastleEdges(new THREE.Mesh(lg.body, coreMat), 28);
    g.add(cap, base, body);

    const haloMat =
      variant === 'crimson'
        ? matCrimsonGlow
        : variant === 'ice'
          ? matIceCyanGlow
          : matAmberGlow;
    const h1 = new THREE.Mesh(lg.halo, haloMat);
    const h2 = new THREE.Mesh(lg.halo, haloMat);
    h2.rotation.y = Math.PI / 2;
    g.add(h1, h2);
    g.scale.setScalar(scale);
    return g;
  }

  function createVermilionToriiGate(spanW = 8.8, height = 8.4, lanternGeos = null) {
    const g = new THREE.Group();
    const postGeo = new THREE.CylinderGeometry(0.24, 0.30, height, 8);
    const baseGeo = new THREE.CylinderGeometry(0.42, 0.48, 0.65, 8);
    [-spanW * 0.5, spanW * 0.5].forEach((px) => {
      const post = addCastleEdges(new THREE.Mesh(postGeo, matCrimsonLacquer), 32);
      post.position.set(px, height * 0.5, 0);
      g.add(post);

      const pedestal = addCastleEdges(new THREE.Mesh(baseGeo, matEbonyRoof), 32);
      pedestal.position.set(px, 0.32, 0);
      g.add(pedestal);
    });

    const nuki = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(spanW + 2.4, 0.34, 0.36), matCrimsonLacquer));
    nuki.position.set(0, height - 1.45, 0);
    g.add(nuki);

    const kasagi = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(spanW + 3.2, 0.42, 0.62), matEbonyRoof));
    kasagi.position.set(0, height + 0.08, 0);
    g.add(kasagi);

    [-1, 1].forEach((side) => {
      const wingTip = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.32, 0.58), matEbonyRoof));
      wingTip.position.set(side * (spanW * 0.5 + 2.15), height + 0.34, 0);
      wingTip.rotation.z = side * 0.32;
      g.add(wingTip);
    });

    const tablet = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.35, 0.24), matEbonyRoof));
    tablet.position.set(0, height - 0.68, 0);
    g.add(tablet);
    const tabletTrim = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.08, 0.28), matGoldLeaf));
    tabletTrim.position.set(0, height - 0.68, 0);
    g.add(tabletTrim);

    if (lanternGeos) {
      [-spanW * 0.28, spanW * 0.28].forEach((lx) => {
        const lan = createCastleLantern('amber', 0.92, lanternGeos);
        lan.position.set(lx, height - 2.15, 0);
        g.add(lan);
      });
    }
    return g;
  }

  function createCastlePavilion({
    w = 7.2,
    d = 6.2,
    floors = 2,
    floorH = 3.2,
    shojiVariant = 0,
    woodMat = matDarkWood,
    trimMat = matCedarBeam,
    roofMat = matEbonyRoof,
    withRoof = true,
    withGlow = true,
    withWashiGable = false,
    glowVariant = null,
  } = {}) {
    const g = new THREE.Group();

    for (let f = 0; f < floors; f++) {
      const yBase = f * floorH;
      const taper = 1 - f * 0.085;
      const fw = w * taper;
      const fd = d * taper;

      const coreMat = withWashiGable && f === floors - 1 ? matWashiPlaster : woodMat;
      const core = addCastleEdges(
        new THREE.Mesh(new THREE.BoxGeometry(fw - 0.16, floorH - 0.12, fd - 0.16), coreMat)
      );
      core.position.y = yBase + floorH * 0.5;
      g.add(core);

      const sMat = shojiMats[shojiVariant % shojiMats.length];
      const shojiH = floorH * 0.72;
      const shojiW = fw * 0.80;
      const shojiD = fd * 0.80;

      const shojiFrontGeo = new THREE.PlaneGeometry(shojiW, shojiH);
      const shojiSideGeo = new THREE.PlaneGeometry(shojiD, shojiH);

      const front = new THREE.Mesh(shojiFrontGeo, sMat);
      front.position.set(0, yBase + floorH * 0.5, fd * 0.5 + 0.02);
      const back = new THREE.Mesh(shojiFrontGeo, sMat);
      back.position.set(0, yBase + floorH * 0.5, -fd * 0.5 - 0.02);
      back.rotation.y = Math.PI;
      const left = new THREE.Mesh(shojiSideGeo, sMat);
      left.position.set(-fw * 0.5 - 0.02, yBase + floorH * 0.5, 0);
      left.rotation.y = -Math.PI / 2;
      const right = new THREE.Mesh(shojiSideGeo, sMat);
      right.position.set(fw * 0.5 + 0.02, yBase + floorH * 0.5, 0);
      right.rotation.y = Math.PI / 2;
      g.add(front, back, left, right);

      const deck = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(fw + 1.15, 0.24, fd + 1.15), trimMat));
      deck.position.y = yBase + 0.12;
      g.add(deck);

      const colGeo = new THREE.BoxGeometry(0.28, floorH, 0.28);
      [
        [-fw * 0.48, -fd * 0.48],
        [fw * 0.48, -fd * 0.48],
        [-fw * 0.48, fd * 0.48],
        [fw * 0.48, fd * 0.48],
      ].forEach(([cx, cz]) => {
        const col = addCastleEdges(new THREE.Mesh(colGeo, matEbonyRoof));
        col.position.set(cx, yBase + floorH * 0.5, cz);
        g.add(col);
      });

      // Symmetrical rectangular Japanese overhanging eave skirt (rotateY baked BEFORE non-uniform scale -> ZERO shear!)
      const eaveGeo = new THREE.CylinderGeometry(0.96 / Math.SQRT2, 1.24 / Math.SQRT2, 0.58, 4);
      eaveGeo.rotateY(Math.PI / 4);
      const eave = addCastleEdges(new THREE.Mesh(eaveGeo, roofMat));
      eave.scale.set(fw, 1, fd);
      eave.position.y = yBase + floorH - 0.06;
      g.add(eave);
    }

    if (withRoof) {
      const topY = floors * floorH;
      const taper = 1 - (floors - 1) * 0.085;
      const topW = w * taper;
      const topD = d * taper;
      const roofGeo = new THREE.ConeGeometry(1.26 / Math.SQRT2, 2.4, 4);
      roofGeo.rotateY(Math.PI / 4);
      const roof = addCastleEdges(new THREE.Mesh(roofGeo, roofMat));
      roof.scale.set(topW, 1, topD);
      roof.position.y = topY + 1.2;
      g.add(roof);

      const spire = addCastleEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 1.5, 6), matGoldLeaf), 30);
      spire.position.y = topY + 2.85;
      g.add(spire);
    }

    if (withGlow) {
      const gv = glowVariant || (shojiVariant === 3 ? 'ice' : shojiVariant === 4 ? 'crimson' : 'amber');
      const glowMat = gv === 'ice' ? matIceCyanGlow : gv === 'crimson' ? matCrimsonGlow : matAmberGlow;
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 2.1, floors * floorH * 1.35),
        glowMat
      );
      glow.position.set(0, floors * floorH * 0.5, d * 0.5 + 0.35);
      g.add(glow);
    }

    return g;
  }

  function createFloatingStaircase(length = 14, width = 2.4, steps = 14, rise = 7, railMat = matCrimsonLacquer) {
    const g = new THREE.Group();
    const slopeAngle = Math.atan2(rise, length);
    const diagLen = Math.hypot(length, rise);

    const stringerGeo = new THREE.BoxGeometry(0.22, 0.42, diagLen);
    const railGeo = new THREE.BoxGeometry(0.16, 0.14, diagLen);
    [-width * 0.5, width * 0.5].forEach((sx) => {
      const stringer = addCastleEdges(new THREE.Mesh(stringerGeo, matCedarBeam));
      stringer.position.set(sx, rise * 0.5, -length * 0.5);
      stringer.rotation.x = slopeAngle;
      g.add(stringer);

      const rail = addCastleEdges(new THREE.Mesh(railGeo, railMat));
      rail.position.set(sx, rise * 0.5 + 0.95, -length * 0.5);
      rail.rotation.x = slopeAngle;
      g.add(rail);
    });

    const treadDepth = length / steps;
    const treadGeo = new THREE.BoxGeometry(width - 0.12, 0.18, treadDepth + 0.15);
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const tread = addCastleEdges(new THREE.Mesh(treadGeo, matDarkWood));
      tread.position.set(0, t * rise, -t * length);
      g.add(tread);
    }

    return g;
  }

  function createHangingBanner(worldPos, yaw, mat, w = 1.05, h = 2.6, wingTag = 'A') {
    const g = new THREE.Group();
    g.userData.dynamic = true;
    g.position.copy(worldPos);
    g.rotation.y = yaw;

    const rod = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.12, 0.12), matGoldLeaf));
    g.add(rod);

    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    cloth.position.y = -h * 0.5 - 0.06;
    g.add(cloth);

    castleRoot.add(g);
    swayingBanners.push({ group: g, wingTag, phase: Math.random() * Math.PI * 2 });
    return g;
  }

  function createFloorAndon(scale = 1.0) {
    const g = new THREE.Group();
    const base = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.76), matStoneLantern));
    base.position.y = 0.12;
    const body = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.96, 0.56), matLanternCore));
    body.position.y = 0.72;
    const cap = addCastleEdges(new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.38, 4), matEbonyRoof));
    cap.rotation.y = Math.PI / 4;
    cap.position.y = 1.38;
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), matAmberGlow);
    halo.position.y = 0.75;
    const halo2 = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), matAmberGlow);
    halo2.position.y = 0.75;
    halo2.rotation.y = Math.PI / 2;
    g.add(base, body, cap, halo, halo2);
    g.scale.setScalar(scale);
    return g;
  }

  // Dynamic Twin-Leaf Sliding Japanese Fusuma/Shoji Portal Gate (smoothly slides open as camera approaches!)
  function createSlidingPortalGate(
    worldPos,
    yaw,
    {
      width = 8.8,
      height = 7.8,
      frameMat = matDarkWood,
      lintelMat = matCrimsonLacquer,
      doorFaceMat = shojiMats[0],
      seamGlowMat = matAmberGlow,
      openDist = 25,
      fullOpenDist = 11,
      wingTags = ['A'],
    } = {}
  ) {
    const gateGroup = new THREE.Group();
    gateGroup.userData.dynamic = true;
    gateGroup.position.copy(worldPos);
    gateGroup.rotation.y = yaw;

    // Ornate outer timber portal frame + overhead sliding rail track
    const pillarW = 0.52;
    const pillarGeo = new THREE.BoxGeometry(pillarW, height + 0.5, 0.62);
    [-width * 0.54, width * 0.54].forEach((px) => {
      const p = addCastleEdges(new THREE.Mesh(pillarGeo, frameMat));
      p.position.set(px, height * 0.5, 0);
      gateGroup.add(p);
    });

    const lintel = addCastleEdges(
      new THREE.Mesh(new THREE.BoxGeometry(width + 2.8, 0.62, 0.82), lintelMat)
    );
    lintel.position.set(0, height + 0.3, 0);
    gateGroup.add(lintel);

    const eaveCap = addCastleEdges(
      new THREE.Mesh(new THREE.BoxGeometry(width + 3.6, 0.28, 1.15), matEbonyRoof)
    );
    eaveCap.position.set(0, height + 0.72, 0);
    gateGroup.add(eaveCap);

    // Subtle extended wooden upper rail bar showing where the doors slide into
    const slideTrack = addCastleEdges(
      new THREE.Mesh(new THREE.BoxGeometry(width * 2.15, 0.22, 0.24), matDarkWood)
    );
    slideTrack.position.set(0, height - 0.05, 0);
    gateGroup.add(slideTrack);

    const doorW = width * 0.505;
    const doorH = height - 0.16;
    const doorGeo = new THREE.BoxGeometry(doorW, doorH, 0.18);
    const faceGeo = new THREE.PlaneGeometry(doorW - 0.28, doorH - 0.36);

    function makeLeaf() {
      const leaf = new THREE.Group();
      const body = addCastleEdges(new THREE.Mesh(doorGeo, frameMat));
      const fFront = new THREE.Mesh(faceGeo, doorFaceMat);
      fFront.position.z = 0.10;
      const fBack = new THREE.Mesh(faceGeo, doorFaceMat);
      fBack.position.z = -0.10;
      fBack.rotation.y = Math.PI;
      // Lacquer hikite (traditional recessed door pull)
      const pull = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.24), matGoldLeaf));
      pull.position.set(0, -0.35, 0);
      leaf.add(body, fFront, fBack, pull);
      return leaf;
    }

    const leftDoor = makeLeaf();
    leftDoor.children[3].position.x = doorW * 0.36; // pull near center seam
    leftDoor.position.set(-doorW * 0.5, doorH * 0.5, 0);
    gateGroup.add(leftDoor);

    const rightDoor = makeLeaf();
    rightDoor.children[3].position.x = -doorW * 0.36;
    rightDoor.position.set(doorW * 0.5, doorH * 0.5, 0);
    gateGroup.add(rightDoor);

    // Glowing vertical Biwa light seam between the closed leaves
    const seamGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, doorH * 1.05), seamGlowMat);
    seamGlow.position.set(0, doorH * 0.5, 0.16);
    gateGroup.add(seamGlow);

    castleRoot.add(gateGroup);
    slidingPortalGates.push({
      group: gateGroup,
      worldPos: worldPos.clone(),
      leftDoor,
      rightDoor,
      seamGlow,
      closedOffset: doorW * 0.5,
      openOffset: doorW * 1.48,
      openDist,
      fullOpenDist,
      wingTags,
      currentOpen: 0,
    });
    return gateGroup;
  }

  // Low-Poly Glowing Lotus Flower (Doma's Pond!)
  function createLotusBlossom(scale = 1.0, pink = true) {
    const g = new THREE.Group();
    const petalGeo = new THREE.ConeGeometry(0.24, 0.44, 4);
    const petalMat = pink ? matLotusPink : matLotusCream;
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const p = addCastleEdges(new THREE.Mesh(petalGeo, petalMat), 32);
      p.position.set(Math.cos(ang) * 0.22, 0.14, Math.sin(ang) * 0.22);
      p.rotation.z = -Math.cos(ang) * 0.65;
      p.rotation.x = Math.sin(ang) * 0.65;
      g.add(p);
    }
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), matLanternCore);
    core.position.y = 0.18;
    g.add(core);

    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), pink ? matBlushGlow : matEmeraldGlow);
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.04;
    g.add(glow);

    g.scale.setScalar(scale);
    return g;
  }

  // ---------------------------------------------------------------------------
  // 4. BUILD THE BIWA SLIDING TRAPDOOR & DESCENT SHAFT (CLEAN CITY -> CASTLE!)
  // ---------------------------------------------------------------------------
  // Dynamic Biwa Shoji Trapdoor sitting cleanly on Sakura Street at (0, 0.04, -43.0)
  // Physically slides wide open to reveal a deep glowing shoji abyss before the camera drops!
  const trapdoorGroup = new THREE.Group();
  trapdoorGroup.name = 'castle_biwaTrapdoor';
  trapdoorGroup.userData.dynamic = true;
  trapdoorGroup.position.set(0, 0.04, -43.0);

  // Dark lacquered portal frame surrounding the 5.6m x 5.6m square abyss opening
  const rimThick = 0.52;
  const rimSpan = 6.2;
  const rimH = 0.16;
  const rimNorth = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(rimSpan + rimThick, rimH, rimThick), matDarkWood));
  rimNorth.position.set(0, 0.06, -rimSpan * 0.5);
  const rimSouth = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(rimSpan + rimThick, rimH, rimThick), matDarkWood));
  rimSouth.position.set(0, 0.06, rimSpan * 0.5);
  const rimWest = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(rimThick, rimH, rimSpan), matDarkWood));
  rimWest.position.set(-rimSpan * 0.5, 0.06, 0);
  const rimEast = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(rimThick, rimH, rimSpan), matDarkWood));
  rimEast.position.set(rimSpan * 0.5, 0.06, 0);
  trapdoorGroup.add(rimNorth, rimSouth, rimWest, rimEast);

  // Deep glowing abyss well plane sitting cleanly over the asphalt inside the frame!
  const trapdoorVoidMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: castleUniforms.uTime,
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float d = max(abs(p.x), abs(p.y));
        // Concentric descending glowing shoji squares illusion right inside the street pit!
        float rings = smoothstep(0.08, 0.02, abs(fract(d * 4.5 - uTime * 1.4) - 0.5));
        vec3 deepVoid = vec3(0.04, 0.015, 0.02);
        vec3 amberEdge = vec3(1.0, 0.62, 0.22);
        vec3 crimsonMid = vec3(0.76, 0.20, 0.10);
        vec3 col = mix(deepVoid, crimsonMid, smoothstep(0.25, 0.92, d));
        col = mix(col, amberEdge, smoothstep(0.76, 1.0, d) * 0.95 + rings * smoothstep(0.15, 0.9, d) * 0.55);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const trapdoorVoid = new THREE.Mesh(new THREE.PlaneGeometry(rimSpan - 0.35, rimSpan - 0.35), trapdoorVoidMat);
  trapdoorVoid.rotation.x = -Math.PI / 2;
  trapdoorVoid.position.y = 0.02;
  trapdoorGroup.add(trapdoorVoid);

  // Twin-leaf wooden sliding shoji trapdoor panels that slide apart left & right!
  const tdLeafW = (rimSpan - 0.4) * 0.5;
  const tdLeafD = rimSpan - 0.4;
  const tdLeafGeo = new THREE.BoxGeometry(tdLeafW, 0.10, tdLeafD);
  const tdFaceGeo = new THREE.PlaneGeometry(tdLeafW - 0.16, tdLeafD - 0.16);

  function makeTrapdoorLeaf() {
    const leaf = new THREE.Group();
    const base = addCastleEdges(new THREE.Mesh(tdLeafGeo, matDarkWood));
    const face = new THREE.Mesh(tdFaceGeo, shojiMats[0]);
    face.rotation.x = -Math.PI / 2;
    face.position.y = 0.056;
    leaf.add(base, face);
    return leaf;
  }

  const trapdoorLeft = makeTrapdoorLeaf();
  trapdoorLeft.position.set(-tdLeafW * 0.5, 0.07, 0);
  const trapdoorRight = makeTrapdoorLeaf();
  trapdoorRight.position.set(tdLeafW * 0.5, 0.07, 0);
  trapdoorGroup.add(trapdoorLeft, trapdoorRight);

  // Expanding golden Biwa shockwave ring on the street surface
  const trapdoorWaveMat = new THREE.MeshBasicMaterial({
    color: 0xffb84d,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const trapdoorWave = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.25, 4), trapdoorWaveMat);
  trapdoorWave.rotation.x = -Math.PI / 2;
  trapdoorWave.rotation.z = Math.PI / 4;
  trapdoorWave.position.y = 0.04;
  trapdoorGroup.add(trapdoorWave);

  // Secondary staggered Biwa resonance ring (second pluck echo as doors part!)
  const trapdoorWave2Mat = trapdoorWaveMat.clone();
  trapdoorWave2Mat.color.setHex(0xd94832);
  const trapdoorWave2 = new THREE.Mesh(new THREE.RingGeometry(2.8, 3.3, 4), trapdoorWave2Mat);
  trapdoorWave2.rotation.x = -Math.PI / 2;
  trapdoorWave2.rotation.z = Math.PI / 4;
  trapdoorWave2.position.y = 0.045;
  trapdoorGroup.add(trapdoorWave2);

  const trapdoorGlow = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 11.5), matAmberGlow);
  trapdoorGlow.rotation.x = -Math.PI / 2;
  trapdoorGlow.position.y = 0.08;
  trapdoorGroup.add(trapdoorGlow);

  descentShaftGroup.add(trapdoorGroup);

  const shaftRadius = 6.8;
  const shaftPanelGeo = new THREE.PlaneGeometry(11.4, 5.4);
  const shaftBalconyGeo = new THREE.BoxGeometry(12.2, 0.45, 1.4);
  const shaftBeamGeo = new THREE.BoxGeometry(13.6, 0.35, 0.45);

  for (let sy = -5; sy >= -111; sy -= 7.2) {
    const ringIdx = Math.abs(Math.round(sy / 7.2));
    for (let side = 0; side < 4; side++) {
      // Leave the -Z face (side === 2) OPEN at the bottom of the shaft (sy <= -96) so the shaft
      // opens seamlessly like a grand shoji archway straight onto Wing I's Vermilion Drum Bridge!
      if (sy <= -96 && side === 2) continue;

      const angle = (side * Math.PI) / 2;
      const panelGroup = new THREE.Group();
      panelGroup.position.set(
        Math.sin(angle) * shaftRadius,
        sy,
        -43.0 + Math.cos(angle) * shaftRadius
      );
      panelGroup.rotation.y = angle + Math.PI;

      const sPanel = new THREE.Mesh(
        shaftPanelGeo,
        shojiMats[(ringIdx + side) % 2 === 0 ? 0 : 4]
      );
      panelGroup.add(sPanel);

      const balcony = addCastleEdges(new THREE.Mesh(shaftBalconyGeo, matCedarBeam));
      balcony.position.set(0, -2.9, 0.65);
      panelGroup.add(balcony);

      descentShaftGroup.add(panelGroup);
    }

    if (ringIdx % 2 === 0 && sy > -96) {
      const beam = addCastleEdges(new THREE.Mesh(shaftBeamGeo, matCrimsonLacquer));
      beam.position.set(0, sy + 2.6, -43.0 + (ringIdx % 4 === 0 ? 4.4 : -4.4));
      descentShaftGroup.add(beam);
    }
  }

  mergeStaticGroup(THREE, descentShaftGroup);
  descentShaftGroup.updateMatrixWorld(true);
  descentShaftGroup.matrixAutoUpdate = false;

  // ---------------------------------------------------------------------------
  // 5. FOUR DISTINCT CASTLE WINGS + AKAZA'S FINAL ARENA
  // ---------------------------------------------------------------------------

  // === WING I (INTRO + SECTION A: Q1–Q8) — VERMILION DRUM BRIDGE ===
  (function buildWingA() {
    const wing = new THREE.Group();
    wing.name = 'castle_wingA';
    realmGroups.A = wing;
    wing.position.set(0, -115, -43);

    const length = 100;
    const width = 7.8;
    const deckLen = length + 8;
    const deckCenterZ = -length * 0.5;
    const lg = makeLanternGeos();

    const deckBase = addCastleEdges(
      new THREE.Mesh(new THREE.BoxGeometry(width + 0.8, 0.62, deckLen), matDarkWood)
    );
    deckBase.position.set(0, -0.31, deckCenterZ);
    wing.add(deckBase);

    const tatamiTop = new THREE.Mesh(
      makeScaledPlaneGeo(width - 0.6, deckLen - 0.6, 2, 24),
      matTatami
    );
    tatamiTop.rotation.x = -Math.PI / 2;
    tatamiTop.position.set(0, 0.015, deckCenterZ);
    wing.add(tatamiTop);

    const topRailGeo = new THREE.BoxGeometry(0.22, 0.16, deckLen);
    const midRailGeo = new THREE.BoxGeometry(0.14, 0.12, deckLen);
    [-width * 0.5, width * 0.5].forEach((rx) => {
      const topRail = addCastleEdges(new THREE.Mesh(topRailGeo, matCrimsonLacquer));
      topRail.position.set(rx, 1.02, deckCenterZ);
      wing.add(topRail);

      const midRail = addCastleEdges(new THREE.Mesh(midRailGeo, matCedarBeam));
      midRail.position.set(rx, 0.54, deckCenterZ);
      wing.add(midRail);
    });

    const postGeo = new THREE.BoxGeometry(0.28, 1.32, 0.28);
    const giboshiGeo = new THREE.ConeGeometry(0.22, 0.34, 6);

    for (let i = 0; i <= 8; i++) {
      const lz = -i * 12.5;
      [-width * 0.5, width * 0.5].forEach((rx, sIdx) => {
        const post = addCastleEdges(new THREE.Mesh(postGeo, matCrimsonLacquer));
        post.position.set(rx, 0.64, lz);
        wing.add(post);

        const cap = addCastleEdges(new THREE.Mesh(giboshiGeo, matGoldLeaf), 30);
        cap.position.set(rx, 1.46, lz);
        wing.add(cap);

        if ((i + sIdx) % 2 === 1) {
          const lan = createCastleLantern(i % 3 === 0 ? 'crimson' : 'amber', 0.88, lg);
          lan.position.set(rx, 2.02, lz);
          wing.add(lan);
        }
      });

      if (i % 2 === 0 && i > 0) {
        const torii = createVermilionToriiGate(width + 1.2, 8.2, lg);
        torii.position.set(0, 0, lz);
        wing.add(torii);

        createHangingBanner(new THREE.Vector3(-width * 0.5 - 1.05, -115 + 6.8, -43 + lz), 0, matBannerWashi, 1.0, 2.5, 'A');
        createHangingBanner(new THREE.Vector3(width * 0.5 + 1.05, -115 + 6.8, -43 + lz), 0, matBannerCrimson, 1.0, 2.5, 'A');
      }

      if (i < 8) {
        const midZ = lz - 6.25;
        [-1, 1].forEach((side) => {
          const isTall = (i + (side > 0 ? 1 : 0)) % 2 === 0;
          const pav = createCastlePavilion({
            w: isTall ? 7.6 : 6.2,
            d: 7.2,
            floors: isTall ? 3 : 2,
            floorH: 3.1,
            shojiVariant: (i + (side > 0 ? 2 : 0)) % 2 === 0 ? 0 : 2,
            woodMat: matDarkWood,
            trimMat: matCrimsonLacquer,
            roofMat: matEbonyRoof,
            withRoof: true,
            withGlow: i % 2 === 0,
            withWashiGable: isTall,
          });
          pav.position.set(side * (width * 0.5 + 6.4 + (i % 2) * 1.4), -2.4 - (i % 3) * 1.1, midZ);
          wing.add(pav);
        });

        if (i % 3 === 1) {
          const invPav = createCastlePavilion({
            w: 6.8,
            d: 6.4,
            floors: 2,
            floorH: 3.0,
            shojiVariant: 0,
            withRoof: true,
            withGlow: false,
            withWashiGable: true,
          });
          invPav.rotation.z = Math.PI;
          invPav.position.set((i % 2 === 0 ? -1 : 1) * 5.8, 19.8, midZ);
          wing.add(invPav);
        }
      }
    }

    castleRoot.add(wing);
    mergeStaticGroup(THREE, wing);

    // Character PNG cutouts standing on the Wing I tatami floor: Left -> Right -> Left
    const cutoutLoader = new THREE.TextureLoader();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: createContactShadowTex(),
      transparent: true,
      depthWrite: false,
    });

    const wingACharacters = [
      { url: '/characters/tanjiro.png', side: -1, x: -2.25, z: -19, h: 2.45, aspect: 687 / 977, rotY: 0.28 },
      { url: '/characters/inosuke.png', side: 1,  x: 2.25,  z: -43, h: 2.85, aspect: 562 / 934, rotY: -0.28 },
      { url: '/characters/zenitsu.png', side: -1, x: -2.25, z: -68, h: 3.15, aspect: 491 / 1020, rotY: 0.28 },
    ];

    wingACharacters.forEach((ch) => {
      const tex = cutoutLoader.load(ch.url);
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;

      const w = ch.h * ch.aspect;
      const cutout = new THREE.Mesh(
        new THREE.PlaneGeometry(w, ch.h),
        makeCastleCutoutMat(tex, ch.side)
      );
      cutout.position.set(ch.x, 0.015 + ch.h * 0.5, ch.z);
      cutout.rotation.y = ch.rotY;
      wing.add(cutout);

      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.max(1.35, w * 0.92), 1.05),
        shadowMat
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(ch.x, 0.026, ch.z);
      wing.add(shadow);
    });

    wing.updateMatrixWorld(true);
    wing.matrixAutoUpdate = false;
  })();

  // === WING II (SECTION B: Q9–Q12) — ARCHITECTURAL SKETCH MAP WORLD (IMAGE 1!) ===
  // Entered via "Take On Me" real-time rotoscope transition! Dense Escher architectural wireframe
  // stacks on left, right, above, and below + drafting-paper map walkway + rose horizon energy streak!
  (function buildWingB_SketchMapWorld() {
    const wing = new THREE.Group();
    wing.name = 'castle_wingB_sketch';
    realmGroups.B = wing;
    wing.position.set(26, -100, -162);
    wing.rotation.y = -Math.PI / 2;

    const length = 58;
    const width = 7.4;
    const deckLen = length + 8;
    const deckCenterZ = -length * 0.5;

    // Drafting-paper architectural floorplan deck
    const deckBase = addCastleEdges(
      new THREE.Mesh(new THREE.BoxGeometry(width + 0.5, 0.48, deckLen), matWashiPlaster)
    );
    deckBase.position.set(0, -0.24, deckCenterZ);
    wing.add(deckBase);

    const mapTop = new THREE.Mesh(
      makeScaledPlaneGeo(width - 0.3, deckLen - 0.4, 2, 16),
      matSketchDeck
    );
    mapTop.rotation.x = -Math.PI / 2;
    mapTop.position.set(0, 0.02, deckCenterZ);
    wing.add(mapTop);

    // Crisp architectural handrail lines & projection brackets
    const railGeo = new THREE.BoxGeometry(0.12, 0.85, deckLen);
    [-width * 0.5, width * 0.5].forEach((rx) => {
      const curb = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, deckLen), matWashiPlaster));
      curb.position.set(rx, 0.12, deckCenterZ);
      wing.add(curb);
      const rail = addCastleEdges(new THREE.Mesh(railGeo, matWashiPlaster));
      rail.position.set(rx, 0.55, deckCenterZ);
      rail.scale.set(0.55, 0.18, 1);
      wing.add(rail);
    });

    // Dense Escher-style Infinity Castle Wireframe Stack Canyon (Image 1!)
    // Packed multi-tiered architectural blocks on BOTH sides, OVERHEAD inverted, and SIDEWAYS jutting!
    for (let i = 0; i <= 7; i++) {
      const lz = -i * 8.4;

      // Overhead crisp architectural sky-bridges spanning across the canyon!
      if (i % 2 === 1) {
        const skyBridge = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(26, 0.8, 2.6), matWashiPlaster));
        skyBridge.position.set(0, 8.2 + (i % 3) * 2.2, lz);
        wing.add(skyBridge);

        // Bridge balustrade slats
        [-1.15, 1.15].forEach((bz) => {
          const br = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(26, 0.75, 0.14), matWashiPlaster));
          br.position.set(0, 8.95 + (i % 3) * 2.2, lz + bz);
          wing.add(br);
        });
      }

      // Flanking hyper-dense tiered wireframe towers (2 depths: near & far canyon walls!)
      [-1, 1].forEach((side) => {
        const nearPav = createCastlePavilion({
          w: 5.4 + (i % 2) * 1.4,
          d: 6.4,
          floors: 3 + (i % 2),
          floorH: 2.5,
          shojiVariant: 1, // Crisp architectural elevation wireframe panes!
          woodMat: matWashiPlaster,
          trimMat: matWashiPlaster,
          roofMat: matWashiPlaster,
          withRoof: i % 2 === 0,
          withGlow: false,
        });
        nearPav.position.set(side * (width * 0.5 + 4.8 + (i % 2) * 1.1), -4.5 + (i % 3) * 1.8, lz);
        if (i % 3 === 2) {
          // Sideways Escher cantilevered balcony room jutting out!
          nearPav.rotation.z = side * (Math.PI / 2);
          nearPav.position.set(side * (width * 0.5 + 8.6), 4.2, lz);
        }
        wing.add(nearPav);

        // Tall dense second-row background architectural towers (for Image 1's infinite dense city wall!)
        const farPav = createCastlePavilion({
          w: 7.4,
          d: 7.2,
          floors: 5,
          floorH: 2.6,
          shojiVariant: 1,
          woodMat: matWashiPlaster,
          trimMat: matWashiPlaster,
          roofMat: matWashiPlaster,
          withRoof: true,
          withGlow: false,
        });
        farPav.position.set(side * (width * 0.5 + 14.5), -9.5 + (i % 2) * 5.0, lz - 3.2);
        wing.add(farPav);
      });

      // Upside-down dense architectural blocks hanging from the upper sketch ceiling!
      if (i % 2 === 0) {
        [-1, 1].forEach((side) => {
          const invBlock = createCastlePavilion({
            w: 6.0,
            d: 6.0,
            floors: 3,
            floorH: 2.4,
            shojiVariant: 1,
            woodMat: matWashiPlaster,
            trimMat: matWashiPlaster,
            roofMat: matWashiPlaster,
            withRoof: true,
            withGlow: false,
          });
          invBlock.rotation.z = Math.PI;
          invBlock.position.set(side * (4.4 + (i % 3) * 2.2), 18.8 + (i % 2) * 2.4, lz - 2.0);
          wing.add(invBlock);
        });
      }

      // Crisscrossing sketched Escher staircases
      if (i % 2 === 1) {
        const st = createFloatingStaircase(13, 2.2, 12, 6.2, matWashiPlaster);
        st.position.set((i % 4 === 1 ? -1 : 1) * 7.8, 4.6, lz);
        st.rotation.y = (i % 4 === 1 ? 1 : -1) * 1.05;
        wing.add(st);
      }
    }

    // Subtle horizontal rose-pink cartography glow ribbon down the far sketch horizon (echoing Image 1!)
    const roseHorizonGlow = new THREE.Mesh(new THREE.PlaneGeometry(34, 6.5), matSketchRoseGlow);
    roseHorizonGlow.position.set(0, 3.2, -length - 12);
    wing.add(roseHorizonGlow);

    // Architectural drafting war-map parapet on the right side of Wing II (clear of the x=3.58 fence, occludes Kiriya's cut-off legs!)
    const kiriyaDeskBody = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.05, 0.58), matWashiPlaster));
    kiriyaDeskBody.position.set(2.35, 0.525, -26.2);
    kiriyaDeskBody.rotation.y = -0.22;
    wing.add(kiriyaDeskBody);

    const kiriyaDeskTop = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.09, 0.72), matWashiPlaster));
    kiriyaDeskTop.position.set(2.35, 1.08, -26.2);
    kiriyaDeskTop.rotation.y = -0.22;
    wing.add(kiriyaDeskTop);

    castleRoot.add(wing);
    mergeStaticGroup(THREE, wing);

    // Kiriya Ubuyashiki cutout standing behind the war-map parapet (hidden during transitions via uSketchBlend)
    const kiriyaTex = new THREE.TextureLoader().load('/characters/kiriya.png');
    kiriyaTex.minFilter = THREE.LinearMipmapLinearFilter;
    kiriyaTex.magFilter = THREE.LinearFilter;
    kiriyaTex.generateMipmaps = true;

    const kiriyaH = 2.05;
    const kiriyaW = kiriyaH * (676 / 968);
    const kiriyaMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(kiriyaW, kiriyaH),
      makeSketchCutoutMat(kiriyaTex)
    );
    kiriyaMesh.position.set(2.46, 0.25 + kiriyaH * 0.5, -26.64);
    kiriyaMesh.rotation.y = -0.22;
    wing.add(kiriyaMesh);

    // Static manga-ink Kasugai Crows with Yushiro's talisman tucked into distant upper corners of Wing II
    const crowTex = new THREE.TextureLoader().load('/characters/kasugai-crow.png');
    crowTex.minFilter = THREE.LinearMipmapLinearFilter;
    crowTex.magFilter = THREE.LinearFilter;
    crowTex.generateMipmaps = true;
    const crowCutoutMat = makeSketchCutoutMat(crowTex, true);

    const staticCrows = [
      { x: -3.8, y: 6.2, z: -33, w: 2.35, flipX: false, rotY: 0.22,  rotZ: -0.06 },
      { x: 3.9,  y: 6.4, z: -43, w: 2.20, flipX: true,  rotY: -0.22, rotZ: 0.08  },
      { x: -3.7, y: 5.5, z: -48, w: 2.00, flipX: false, rotY: 0.18,  rotZ: -0.05 },
    ];
    staticCrows.forEach((sc) => {
      const h = sc.w / (900 / 559);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sc.w, h), crowCutoutMat);
      mesh.position.set(sc.x, sc.y, sc.z);
      mesh.rotation.set(0, sc.rotY, sc.rotZ);
      if (sc.flipX) mesh.scale.x = -1;
      wing.add(mesh);
    });

    wing.updateMatrixWorld(true);
    wing.matrixAutoUpdate = false;
  })();

  // === WING III (SECTION C: Q13–Q15) — DOMA'S ETERNAL PARADISE LOTUS POND & TEMPLE (IMAGE 3!) ===
  // Low dark-timber stilt boardwalk piers skimming over a glowing bioluminescent emerald lotus pond
  // dotted with lily pads & glowing pink/ivory lotuses, leading straight toward Doma's Twin-Towered Temple!
  (function buildWingC_DomaLotusTemple() {
    const wing = new THREE.Group();
    wing.name = 'castle_wingC_doma';
    realmGroups.C = wing;
    // Local origin at Wing C start (104, -130, -138), yaw = PI so local -Z walks along WORLD +Z!
    wing.position.set(104, -130, -138);
    wing.rotation.y = Math.PI;

    const lg = makeLanternGeos();
    const waterY = -0.62; // Relative to -130 -> world y = -130.62

    // 1. Vast Shimmering Bioluminescent Emerald Lotus Pond Water Surface
    const pondMesh = new THREE.Mesh(new THREE.PlaneGeometry(156, 156), matLotusPondWater);
    pondMesh.rotation.x = -Math.PI / 2;
    pondMesh.position.set(0, waterY, -54);
    wing.add(pondMesh);

    // 2. Low Dark-Timber Stilt Boardwalk Piers (foreground silhouette of Image 3!)
    const mainPierLen = 62;
    const mainPierW = 5.4;
    const mainPierDeck = addCastleEdges(
      new THREE.Mesh(new THREE.BoxGeometry(mainPierW, 0.24, mainPierLen), matPierWood)
    );
    mainPierDeck.position.set(0, -0.02, -mainPierLen * 0.5 + 4);
    wing.add(mainPierDeck);

    // Transverse deck plank strips & dark stilt pilings plunging into the emerald water!
    const stiltGeo = new THREE.CylinderGeometry(0.11, 0.13, 2.4, 6);
    const crossBeamGeo = new THREE.BoxGeometry(mainPierW + 0.4, 0.18, 0.22);
    for (let z = 2; z >= -54; z -= 4.2) {
      const cb = addCastleEdges(new THREE.Mesh(crossBeamGeo, matPierWood));
      cb.position.set(0, -0.22, z);
      wing.add(cb);
      [-mainPierW * 0.44, mainPierW * 0.44].forEach((sx) => {
        const stilt = addCastleEdges(new THREE.Mesh(stiltGeo, matPierWood), 30);
        stilt.position.set(sx, -1.25, z);
        wing.add(stilt);
      });

      // Slender wooden pier lantern posts casting warm golden pools onto the emerald pond
      if (Math.round(Math.abs(z)) % 8 === 0) {
        [-1, 1].forEach((side) => {
          const post = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.9, 0.14), matPierWood));
          post.position.set(side * (mainPierW * 0.52), 0.95, z);
          wing.add(post);

          const lan = createCastleLantern('amber', 0.72, lg);
          lan.position.set(side * (mainPierW * 0.52), 1.98, z);
          wing.add(lan);
        });
      }
    }

    // Intersecting zigzagging side boardwalk piers jutting out across the pond (exact Image 3 foreground!)
    const sidePiers = [
      { x: -10.5, z: -12, w: 16, d: 2.6 },
      { x: 11.2, z: -22, w: 18, d: 2.6 },
      { x: -12.0, z: -34, w: 19, d: 2.8 },
      { x: 10.8, z: -44, w: 16, d: 2.6 },
      { x: -18.5, z: -50, w: 28, d: 2.2 },
      { x: 18.5, z: -50, w: 28, d: 2.2 },
    ];
    sidePiers.forEach((sp) => {
      const deck = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(sp.w, 0.22, sp.d), matPierWood));
      deck.position.set(sp.x, -0.05, sp.z);
      wing.add(deck);

      // Stilts supporting each side pier
      const numStilts = Math.max(2, Math.floor(sp.w / 4.5));
      for (let s = 0; s <= numStilts; s++) {
        const px = sp.x - sp.w * 0.45 + (s / numStilts) * (sp.w * 0.9);
        const st1 = addCastleEdges(new THREE.Mesh(stiltGeo, matPierWood), 30);
        st1.position.set(px, -1.25, sp.z - sp.d * 0.36);
        const st2 = addCastleEdges(new THREE.Mesh(stiltGeo, matPierWood), 30);
        st2.position.set(px, -1.25, sp.z + sp.d * 0.36);
        wing.add(st1, st2);
      }

      // Occasional warm paper pier lantern out on the side walkways
      const lan = createCastleLantern('amber', 0.68, lg);
      lan.position.set(sp.x + (sp.x > 0 ? sp.w * 0.36 : -sp.w * 0.36), 1.65, sp.z);
      const lPost = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.65, 0.12), matPierWood));
      lPost.position.set(sp.x + (sp.x > 0 ? sp.w * 0.36 : -sp.w * 0.36), 0.8, sp.z);
      wing.add(lPost, lan);
    });

    // 3. Scattered Floating Emerald Lily Pads & Glowing Pink/Ivory Lotus Blossoms!
    const padGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.05, 9, 1, false, 0.28, Math.PI * 1.84);
    for (let i = 0; i < 115; i++) {
      const h1 = Math.sin(i * 127.1 + 19.3) * 43758.5453;
      const r1 = h1 - Math.floor(h1);
      const h2 = Math.sin(i * 269.5 + 73.1) * 43758.5453;
      const r2 = h2 - Math.floor(h2);
      const h3 = Math.sin(i * 419.2 + 41.7) * 43758.5453;
      const r3 = h3 - Math.floor(h3);

      const side = i % 2 === 0 ? -1 : 1;
      const px = side * (3.6 + r1 * 26.0);
      const pz = -2.0 - r2 * 64.0;
      const scale = 0.55 + r3 * 1.15;

      const pad = addCastleEdges(new THREE.Mesh(padGeo, matLilyPad), 35);
      pad.position.set(px, waterY + 0.03, pz);
      pad.rotation.y = r3 * Math.PI * 2;
      pad.scale.set(scale, 1, scale);
      wing.add(pad);

      // Add glowing emerald underwater glow pools under select lily clusters
      if (i % 6 === 0) {
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), matEmeraldGlow);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(px, waterY + 0.05, pz);
        wing.add(pool);
      }

      // Add glowing pink & ivory lotus flowers floating gently!
      if (i % 4 === 0 && Math.abs(px) < 22) {
        const lotus = createLotusBlossom(0.75 + r3 * 0.6, i % 8 === 0);
        lotus.userData.dynamic = true;
        // Convert local (px, waterY, pz) into world space: origin (104,-130,-138), yaw PI -> world = (104 - px, -130 + waterY, -138 - pz)
        lotus.position.set(104 - px, -130 + waterY + 0.04, -138 - pz);
        castleRoot.add(lotus);
        floatingLotuses.push({ group: lotus, baseY: -130 + waterY + 0.04, phase: r3 * Math.PI * 2 });
      }
    }

    // 4. DOMA'S MONUMENTAL TWIN-TOWERED TEMPLE PALACE (OPEN-SKY CENTRAL SANCTUARY FOR SMOOTH TRANSITION!)
    // Built directly from Image 3: Glowing vermilion-amber base + blazing central ceremonial stairs
    // + twin 3-story flanking upturned-eave pagodas + cool pale ice-blue lower roof highlights,
    // with an open-air central atrium so the camera glides cleanly through the parting sanctuary doors
    // and ascends smoothly above the roofs into Wing IV without clipping any geometry!
    const temple = new THREE.Group();
    temple.position.set(0, waterY + 0.2, -74);

    // Illuminated Waterfront Terrace Foundation (flush 2.2m height across full temple footprint — no floating gap!)
    [-16.5, 16.5].forEach((tx) => {
      const wingTerrace = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(24.0, 2.2, 16), matTempleDarkRoof));
      wingTerrace.position.set(tx, 1.1, 0);
      temple.add(wingTerrace);
    });
    const centerDeck = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(12.6, 2.2, 22), matTempleDarkRoof));
    centerDeck.position.set(0, 1.1, -3.0);
    temple.add(centerDeck);
    const centerCarpet = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.14, 20), matTempleVermilion));
    centerCarpet.position.set(0, 2.25, -2.5);
    temple.add(centerCarpet);

    const terraceGlowStrip = new THREE.Mesh(new THREE.BoxGeometry(44, 0.55, 0.4), matLanternCore);
    terraceGlowStrip.position.set(0, 2.25, 8.05);
    temple.add(terraceGlowStrip);

    // Stepped glowing golden stairs cascading down to the water (open-air walkway, no blocking wall!)
    for (let s = 0; s < 5; s++) {
      const stepMesh = addCastleEdges(
        new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.36, 1.2), s % 2 === 0 ? matLanternCore : matGoldLeaf)
      );
      stepMesh.position.set(0, 0.35 + s * 0.28, 9.2 - s * 0.9);
      temple.add(stepMesh);
    }

    // Flanking Vermilion Temple Sanctuary Pillars framing the open-sky ascension courtyard
    // (No low crossbar roof blocking the upward curve into Wing IV; Gate 3 provides the grand parting doorway!)
    [-5.6, 5.6].forEach((px) => {
      const pillar = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(0.95, 13.5, 0.95), matTempleVermilion));
      pillar.position.set(px, 6.75, 2.2);
      temple.add(pillar);
      const cap = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 1.5), matGoldLeaf));
      cap.position.set(px, 13.7, 2.2);
      temple.add(cap);
    });

    // Intense blazing amber halo radiating from the central stairs & open sanctuary!
    const centerBlaze = new THREE.Mesh(new THREE.PlaneGeometry(24, 16), matAmberGlow);
    centerBlaze.position.set(0, 5.6, 9.2);
    const centerCrimson = new THREE.Mesh(new THREE.PlaneGeometry(30, 18), matCrimsonGlow);
    centerCrimson.position.set(0, 7.2, 8.6);
    temple.add(centerBlaze, centerCrimson);

    // Twin Flanking 3-Story Upturned-Eave Pagoda Towers + Pale Ice-Blue Lower Side Wings (zero roof clipping!)
    // Spaced cleanly at ±13.0m (outer eave ±18.6) & iceWing at ±24.2m (inner eave ±19.2)
    [-1, 1].forEach((side) => {
      const tower = createCastlePavilion({
        w: 9.2,
        d: 8.6,
        floors: 3,
        floorH: 4.1,
        shojiVariant: 4, // Crimson-amber inner temple glow!
        woodMat: matTempleDarkRoof,
        trimMat: matTempleVermilion,
        roofMat: matTempleDarkRoof,
        withRoof: true,
        withGlow: true,
        glowVariant: 'crimson',
      });
      tower.position.set(side * 13.0, 2.2, 0);
      temple.add(tower);

      // Lower outer wing pavilion with ICONIC Pale Ice-Blue Illuminated Eaves (cleanly separated from pagoda eaves!)
      const iceWing = createCastlePavilion({
        w: 8.0,
        d: 6.4,
        floors: 1,
        floorH: 3.4,
        shojiVariant: 3, // Glacial pale-blue lit shoji!
        woodMat: matTempleDarkRoof,
        trimMat: matTempleEaveIce,
        roofMat: matTempleEaveIce,
        withRoof: true,
        withGlow: true,
        glowVariant: 'ice',
      });
      iceWing.position.set(side * 24.2, 1.8, 2.2);
      temple.add(iceWing);

      // Distant miniature lakeside horizon pavilions flanking left & right (Image 3 shoreline!)
      const farShrine = createCastlePavilion({
        w: 5.2,
        d: 5.2,
        floors: 1,
        floorH: 2.6,
        shojiVariant: 0,
        woodMat: matTempleDarkRoof,
        trimMat: matTempleEaveIce,
        roofMat: matTempleDarkRoof,
        withRoof: true,
        withGlow: true,
        glowVariant: 'amber',
      });
      farShrine.position.set(side * 32.0, 0.2, 6.0);
      temple.add(farShrine);
    });

    // Upper central sanctuary backdrop spire set BEHIND the open-sky courtyard (local z = -11 -> world z = -53!)
    // Keeps the skyline silhouette while leaving the central ascension shaft 100% open sky!
    // Solid dark foundation plinth directly underneath linkHall so it sits grounded on the water!
    const linkBase = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(13.2, 2.4, 8.2), matTempleDarkRoof));
    linkBase.position.set(0, 1.2, -11.5);
    temple.add(linkBase);

    const linkHall = createCastlePavilion({
      w: 11.4,
      d: 6.4,
      floors: 3,
      floorH: 3.8,
      shojiVariant: 4,
      woodMat: matTempleDarkRoof,
      trimMat: matTempleVermilion,
      roofMat: matTempleDarkRoof,
      withRoof: true,
      withGlow: true,
      glowVariant: 'amber',
    });
    linkHall.position.set(0, 2.35, -11.5);
    temple.add(linkHall);

    wing.add(temple);

    castleRoot.add(wing);
    mergeStaticGroup(THREE, wing);

    // Shinobu Kocho cutout standing on the boardwalk path leading to Doma's Sanctuary!
    const shinobuTex = new THREE.TextureLoader().load('/characters/shinobu.png');
    shinobuTex.minFilter = THREE.LinearMipmapLinearFilter;
    shinobuTex.magFilter = THREE.LinearFilter;
    shinobuTex.generateMipmaps = true;

    const shinobuH = 2.32;
    const shinobuW = shinobuH * (1100 / 834);
    const shinobuMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(shinobuW, shinobuH),
      makeDomaCutoutMat(shinobuTex, 1)
    );
    // Boardwalk top is at y = 0.10; placed on right side so her stinger sword extends dramatically across the path!
    shinobuMesh.position.set(1.10, 0.10 + shinobuH * 0.5, -20.5);
    shinobuMesh.rotation.y = -0.18;
    wing.add(shinobuMesh);

    const shinobuShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 1.10),
      new THREE.MeshBasicMaterial({
        map: createContactShadowTex(),
        transparent: true,
        depthWrite: false,
      })
    );
    shinobuShadow.rotation.x = -Math.PI / 2;
    shinobuShadow.position.set(1.48, 0.112, -20.42);
    wing.add(shinobuShadow);

    // Doma standing dead-center on the vermilion sanctuary carpet just behind the parting sliding doors (z = -59.5)!
    const domaTex = new THREE.TextureLoader().load('/characters/doma.png');
    domaTex.minFilter = THREE.LinearMipmapLinearFilter;
    domaTex.magFilter = THREE.LinearFilter;
    domaTex.generateMipmaps = true;

    const domaH = 3.45;
    const domaW = domaH * (705 / 1023);
    const domaFloorY = waterY + 0.2 + 2.25 + 0.07; // Top of centerCarpet (y = 1.90)
    const domaMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(domaW, domaH),
      makeCastleCutoutMat(domaTex, 0)
    );
    domaMesh.position.set(0, domaFloorY + domaH * 0.5, -69.5);
    wing.add(domaMesh);

    const domaShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 1.3),
      new THREE.MeshBasicMaterial({
        map: createContactShadowTex(),
        transparent: true,
        depthWrite: false,
      })
    );
    domaShadow.rotation.x = -Math.PI / 2;
    domaShadow.position.set(0, domaFloorY + 0.015, -69.5);
    wing.add(domaShadow);

    wing.updateMatrixWorld(true);
    wing.matrixAutoUpdate = false;
  })();

  // === WING IV (SECTION D: Q16–Q21) — GOLD-LEAF BYOBU & SAKURA SANCTUARY HALL ===
  (function buildWingD() {
    const wing = new THREE.Group();
    wing.name = 'castle_wingD';
    realmGroups.D = wing;
    wing.position.set(82, -104, -66);
    wing.rotation.y = Math.PI / 2;

    const length = 72;
    const width = 8.4;
    const deckLen = length + 8;
    const deckCenterZ = -length * 0.5;
    const lg = makeLanternGeos();

    const deckBase = addCastleEdges(
      new THREE.Mesh(new THREE.BoxGeometry(width + 1.0, 0.60, deckLen), matDarkWood)
    );
    deckBase.position.set(0, -0.30, deckCenterZ);
    wing.add(deckBase);

    const tatamiTop = new THREE.Mesh(
      makeScaledPlaneGeo(width - 0.5, deckLen - 0.6, 2, 18),
      matTatami
    );
    tatamiTop.rotation.x = -Math.PI / 2;
    tatamiTop.position.set(0, 0.016, deckCenterZ);
    wing.add(tatamiTop);

    [-width * 0.5, width * 0.5].forEach((rx) => {
      const curb = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, deckLen), matDarkWood));
      curb.position.set(rx, 0.14, deckCenterZ);
      wing.add(curb);
      const goldTrim = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, deckLen), matGoldLeaf));
      goldTrim.position.set(rx, 0.32, deckCenterZ);
      wing.add(goldTrim);
    });

    const byobuFrameGeo = new THREE.BoxGeometry(0.24, 4.4, 7.6);
    const byobuPanelGeo = new THREE.PlaneGeometry(7.2, 4.0);
    const pillarGeo = new THREE.BoxGeometry(0.40, 8.0, 0.40);
    const lintelGeo = new THREE.BoxGeometry(width + 2.8, 0.48, 0.52);

    for (let i = 0; i <= 6; i++) {
      const lz = -i * 12;
      [-width * 0.44, width * 0.44].forEach((ax) => {
        const andon = createFloorAndon(1.0);
        andon.position.set(ax, 0, lz);
        wing.add(andon);
      });

      if (i % 2 === 0 && i < 6) {
        [-width * 0.54, width * 0.54].forEach((px) => {
          const p = addCastleEdges(new THREE.Mesh(pillarGeo, matDarkWood));
          p.position.set(px, 4.0, lz);
          wing.add(p);
        });
        const lintel = addCastleEdges(new THREE.Mesh(lintelGeo, matCedarBeam));
        lintel.position.set(0, 7.8, lz);
        wing.add(lintel);
        const goldBar = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(width + 3.2, 0.18, 0.62), matGoldLeaf));
        goldBar.position.set(0, 8.12, lz);
        wing.add(goldBar);

        const worldX = 82 + lz;
        createHangingBanner(new THREE.Vector3(worldX, -104 + 7.55, -66 - 2.2), Math.PI / 2, matBannerSakura, 0.95, 2.0, 'D');
        createHangingBanner(new THREE.Vector3(worldX, -104 + 7.55, -66 + 2.2), Math.PI / 2, matBannerWashi, 0.95, 2.0, 'D');
      }

      if (i < 6) {
        const midZ = lz - 6.0;
        [-1, 1].forEach((side) => {
          const screenGroup = new THREE.Group();
          screenGroup.position.set(side * (width * 0.5 + 1.5), 2.2, midZ);
          screenGroup.rotation.y = side * (i % 2 === 0 ? 0.16 : -0.16);

          const frame = addCastleEdges(new THREE.Mesh(byobuFrameGeo, matDarkWood));
          screenGroup.add(frame);

          const mural = new THREE.Mesh(
            byobuPanelGeo,
            (i + (side > 0 ? 1 : 0)) % 2 === 0 ? matByobuWave : matFusuma
          );
          mural.position.x = side > 0 ? -0.15 : 0.15;
          mural.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
          screenGroup.add(mural);

          const glow = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 5.2), side > 0 ? matAmberGlow : matBlushGlow);
          glow.position.x = side > 0 ? -0.35 : 0.35;
          glow.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
          screenGroup.add(glow);

          wing.add(screenGroup);

          if (i % 2 === 0) {
            const pav = createCastlePavilion({
              w: 7.4,
              d: 6.8,
              floors: 3,
              floorH: 3.2,
              shojiVariant: 2,
              woodMat: matCedarBeam,
              trimMat: matGoldLeaf,
              roofMat: matEbonyRoof,
              withRoof: true,
              withGlow: false,
              withWashiGable: true,
            });
            pav.position.set(side * (width * 0.5 + 8.5), -1.0, midZ);
            wing.add(pav);
          }
        });

        if (i % 2 === 1) {
          const hangLan = createCastleLantern('amber', 1.05, lg);
          hangLan.position.set(0, 6.8, midZ);
          wing.add(hangLan);
        }
      }
    }

    // Low dark-wood & gold-trimmed seated Biwa dais for Nakime just before the final sliding door (z = -78)
    const nakimeDais = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 1.5), matDarkWood));
    nakimeDais.position.set(0, 0.086, -73.5);
    wing.add(nakimeDais);
    const nakimeDaisTrim = addCastleEdges(new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.04, 1.62), matGoldLeaf));
    nakimeDaisTrim.position.set(0, 0.16, -73.5);
    wing.add(nakimeDaisTrim);

    castleRoot.add(wing);
    mergeStaticGroup(THREE, wing);

    // Nakime seated dead-center just before the Wing IV -> Submit final sliding door (transitions to open eye on approach!)
    const nakimeLoader = new THREE.TextureLoader();
    const nakimeClosedTex = nakimeLoader.load('/characters/nakime-closed.png');
    const nakimeOpenTex = nakimeLoader.load('/characters/nakime-open.png');
    [nakimeClosedTex, nakimeOpenTex].forEach((t) => {
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = true;
    });

    const nakimeH = 2.08;
    const nakimeW = nakimeH * (820 / 980);
    const nakimeMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(nakimeW, nakimeH),
      makeNakimeCutoutMat(nakimeClosedTex, nakimeOpenTex)
    );
    nakimeMesh.position.set(0, 0.18 + nakimeH * 0.5, -73.5);
    wing.add(nakimeMesh);

    const nakimeShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.0, 1.25),
      new THREE.MeshBasicMaterial({
        map: createContactShadowTex(),
        transparent: true,
        depthWrite: false,
      })
    );
    nakimeShadow.rotation.x = -Math.PI / 2;
    nakimeShadow.position.set(0, 0.188, -73.5);
    wing.add(nakimeShadow);

    wing.updateMatrixWorld(true);
    wing.matrixAutoUpdate = false;
  })();

  // === FINAL CHAMBER — AKAZA'S BATTLE ARENA (IMAGE 2!) ===
  // Monumental open-air wooden fighting stage suspended mid-tower:
  // 4 heavy corner timber pillars + massive overhanging multi-tiered wooden crown overhead,
  // glowing icy-blue 12-point Compass Needle (羅針) floor mandala, fiery orange Infinity Castle towers
  // surging from ABOVE, and cold glacial-blue glowing shoji towers & cyan mist cascades rising from BELOW!
  (function buildAkazaBattleArena() {
    const arenaGroup = new THREE.Group();
    arenaGroup.name = 'castle_akaza_arena';
    realmGroups.submit = arenaGroup;
    arenaGroup.position.set(-28, -96, -66);

    const lg = makeLanternGeos();

    // 1. Open-Air Dark-Timber Battle Stage Platform (18 × 16)
    const stageW = 18;
    const stageD = 16;
    const stageFloor = addCastleEdges(
      new THREE.Mesh(new THREE.BoxGeometry(stageW, 1.1, stageD), matAkazaTimber)
    );
    stageFloor.position.y = -0.55;
    arenaGroup.add(stageFloor);

    // Dark midnight-indigo charred tatami battle deck inset (high contrast for electric-cyan Compass Needle!)
    const stageDeck = new THREE.Mesh(makeScaledPlaneGeo(stageW - 1.4, stageD - 1.4, 4, 4), matAkazaFloor);
    stageDeck.rotation.x = -Math.PI / 2;
    stageDeck.position.y = 0.02;
    arenaGroup.add(stageDeck);

    // Glowing Electric-Cyan 12-Point Snowflake Compass Needle (破壊殺・羅針) Mandala on the Arena Floor!
    akazaCompassRing = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 13.5), matAkazaCompass);
    akazaCompassRing.rotation.x = -Math.PI / 2;
    akazaCompassRing.position.set(-28, -96 + 0.06, -66);
    akazaCompassRing.userData.dynamic = true;
    castleRoot.add(akazaCompassRing);

    // 2. Massive Lower Tower Pillar Substructure plunging 30m into the glacial-blue abyss (Image 2 lower tower!)
    const subTower = createCastlePavilion({
      w: 15.6,
      d: 14.0,
      floors: 5,
      floorH: 4.0,
      shojiVariant: 3, // Glacial cyan-blue glowing lower shoji!
      woodMat: matAkazaBlueTower,
      trimMat: matAkazaTimber,
      roofMat: matTempleDarkRoof,
      withRoof: false,
      withGlow: true,
      glowVariant: 'ice',
    });
    subTower.position.set(0, -21.0, 0);
    arenaGroup.add(subTower);

    // 3. Four Heavy Structural Corner Timber Columns framing the Open-Air Arena (Image 2 center stage!)
    const colH = 10.6;
    const colGeo = new THREE.BoxGeometry(0.95, colH, 0.95);
    [
      [-stageW * 0.45, -stageD * 0.44],
      [stageW * 0.45, -stageD * 0.44],
      [-stageW * 0.45, stageD * 0.44],
      [stageW * 0.45, stageD * 0.44],
    ].forEach(([cx, cz]) => {
      const col = addCastleEdges(new THREE.Mesh(colGeo, matAkazaTimber));
      col.position.set(cx, colH * 0.5, cz);
      arenaGroup.add(col);
    });

    // Heavy coffered ceiling apron & massive overhanging multi-tiered wooden upper tower crown (Image 2 top tower!)
    const ceilingApron = addCastleEdges(
      new THREE.Mesh(new THREE.BoxGeometry(stageW + 2.4, 1.3, stageD + 2.4), matAkazaTimber)
    );
    ceilingApron.position.y = colH + 0.55;
    arenaGroup.add(ceilingApron);

    const upperCrown = createCastlePavilion({
      w: 17.6,
      d: 15.6,
      floors: 3,
      floorH: 3.6,
      shojiVariant: 0, // Warm amber glowing upper eaves!
      woodMat: matDarkWood,
      trimMat: matCedarBeam,
      roofMat: matEbonyRoof,
      withRoof: true,
      withGlow: true,
      glowVariant: 'amber',
    });
    upperCrown.position.set(0, colH + 1.2, 0);
    arenaGroup.add(upperCrown);

    // Warm golden ceiling lanterns hanging inside the open arena framing the fiery top light!
    [-4.8, 4.8].forEach((lz) => {
      const hangL = createCastleLantern('amber', 1.15, lg);
      hangL.position.set(-2.5, colH - 1.1, lz);
      arenaGroup.add(hangL);
    });
    [-1.4, 1.4].forEach((lz) => {
      const centerL = createCastleLantern('amber', 0.72, lg);
      centerL.position.set(0.4, colH - 1.35, lz);
      arenaGroup.add(centerL);
    });

    // Subtle smoky glacial-blue mist halo behind Akaza inside the open-air wooden frame!
    const arenaBackMist = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 9.5), matIceCyanGlow);
    arenaBackMist.position.set(-6.2, 4.4, 0);
    arenaBackMist.rotation.y = Math.PI / 2;
    arenaGroup.add(arenaBackMist);

    // Dual ascending ceremonial wooden staircases connecting Wing D's exit cleanly up to Akaza's eastern edge
    // (Starts at local x = +23.0, length 13.8 -> ends flush at local x = +9.2, NEVER penetrating the stage floor!)
    [-1, 1].forEach((side) => {
      const stair = createFloatingStaircase(13.8, 2.8, 12, 7.8, matCrimsonLacquer);
      stair.position.set(23.0, -7.8, side * 4.8);
      stair.rotation.y = Math.PI / 2;
      arenaGroup.add(stair);
    });

    // 4. PANORAMIC FIRE-ABOVE / GLACIAL-BLUE-BELOW CHASM TOWERS BEHIND THE ARENA (IMAGE 2 BACKDROP!)
    // Cleanly separated vertically (7.5m–10m sky gap between upper inverted fire roofs & lower upright blue roofs!)
    const upperFireSpecs = [
      { x: -32, y: 24.5, z: -22, w: 11, d: 10, floors: 4, rotZ: Math.PI },
      { x: -38, y: 26.5, z: 0, w: 13, d: 12, floors: 4, rotZ: Math.PI },
      { x: -32, y: 24.5, z: 22, w: 11, d: 10, floors: 4, rotZ: Math.PI },
      { x: -52, y: 6.5, z: -38, w: 13, d: 11, floors: 5, rotZ: 0 },
      { x: -52, y: 6.5, z: 38, w: 13, d: 11, floors: 5, rotZ: 0 },
    ];
    upperFireSpecs.forEach((s, idx) => {
      const p = createCastlePavilion({
        w: s.w,
        d: s.d,
        floors: s.floors,
        floorH: 3.2,
        shojiVariant: idx % 2 === 0 ? 0 : 4, // Blazing warm amber & crimson!
        woodMat: matDarkWood,
        trimMat: matCrimsonLacquer,
        roofMat: matEbonyRoof,
        withRoof: true,
        withGlow: true,
        glowVariant: 'amber',
      });
      p.position.set(s.x, s.y, s.z);
      p.rotation.z = s.rotZ;
      arenaGroup.add(p);
    });

    // Lower Glacial Cyan-Blue Shoji Towers & Glowing Ice-Blue Energy Cascades (Image 2 bottom!)
    // Roof peaks terminate cleanly around y = +0.5..+1.5, leaving ~8–10m open sky below the upper inverted towers!
    const lowerIceSpecs = [
      { x: -28, y: -13.0, z: -18, w: 10.5, d: 9.5, floors: 4 },
      { x: -38, y: -14.0, z: 2, w: 12, d: 11, floors: 4 },
      { x: -28, y: -13.0, z: 18, w: 10.5, d: 9.5, floors: 4 },
      { x: -24, y: -10.5, z: -28, w: 9.5, d: 8.5, floors: 3 },
      { x: -24, y: -10.5, z: 28, w: 9.5, d: 8.5, floors: 3 },
    ];
    lowerIceSpecs.forEach((s) => {
      const p = createCastlePavilion({
        w: s.w,
        d: s.d,
        floors: s.floors,
        floorH: 3.0,
        shojiVariant: 3, // Glacial electric blue shoji!
        woodMat: matAkazaBlueTower,
        trimMat: matTempleEaveIce,
        roofMat: matTempleDarkRoof,
        withRoof: true,
        withGlow: true,
        glowVariant: 'ice',
      });
      p.position.set(s.x, s.y, s.z);
      arenaGroup.add(p);
    });

    // Luminous Glacial-Blue Mist / Waterfall Cascades rising from the lower abyss!
    [-19, -11, 11, 19].forEach((mz) => {
      const cascade = new THREE.Mesh(new THREE.PlaneGeometry(14, 28), matIceCyanGlow);
      cascade.position.set(-29, -3.5, mz);
      cascade.rotation.y = Math.PI / 2;
      arenaGroup.add(cascade);
    });

    // Fiery Upper Haze Glow Band framing the top of Akaza's Arena
    [-14, 14].forEach((mz) => {
      const fireHaze = new THREE.Mesh(new THREE.PlaneGeometry(24, 16), matAmberGlow);
      fireHaze.position.set(-32, 13.5, mz);
      fireHaze.rotation.y = Math.PI / 2;
      arenaGroup.add(fireHaze);
    });

    castleRoot.add(arenaGroup);
    mergeStaticGroup(THREE, arenaGroup);

    // Akaza standing dead-center on his glowing 12-Point Snowflake Compass Needle (破壊殺・羅針)!
    const akazaTex = new THREE.TextureLoader().load('/characters/akaza.png');
    akazaTex.minFilter = THREE.LinearMipmapLinearFilter;
    akazaTex.magFilter = THREE.LinearFilter;
    akazaTex.generateMipmaps = true;

    const akazaH = 4.25;
    const akazaW = akazaH * (448 / 823);
    const akazaMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(akazaW, akazaH),
      makeAkazaCutoutMat(akazaTex)
    );
    // Compass sits at y = 0.06; rotate +PI/2 so Akaza faces +X toward the approaching camera!
    akazaMesh.position.set(0, 0.06 + akazaH * 0.5, 0);
    akazaMesh.rotation.y = Math.PI / 2;
    arenaGroup.add(akazaMesh);

    const akazaShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.85, 1.75),
      new THREE.MeshBasicMaterial({
        map: createContactShadowTex(),
        transparent: true,
        depthWrite: false,
      })
    );
    akazaShadow.rotation.x = -Math.PI / 2;
    akazaShadow.position.set(0, 0.075, 0);
    arenaGroup.add(akazaShadow);

    arenaGroup.updateMatrixWorld(true);
    arenaGroup.matrixAutoUpdate = false;
  })();

  // === COLOSSAL CENTRAL ATRIUM LANDMARK MEGASTRUCTURES ===
  (function buildCentralAtrium() {
    const atriumGroup = new THREE.Group();
    atriumGroup.name = 'castle_atrium';
    realmGroups.atrium = atriumGroup;
    const atriumCenter = new THREE.Vector3(52, -112, -114);

    const atriumMegaSpecs = [
      { x: 0, y: -22, z: 0, w: 14, d: 14, floors: 6, floorH: 3.6, rotZ: 0, rotY: 0.25, v: 0, wood: matDarkWood, trim: matCrimsonLacquer, washi: true },
      { x: -12, y: 36, z: -12, w: 12, d: 12, floors: 5, floorH: 3.5, rotZ: Math.PI, rotY: -0.3, v: 2, wood: matDarkWood, trim: matGoldLeaf, washi: true },
      { x: 18, y: 34, z: 14, w: 10, d: 10, floors: 4, floorH: 3.4, rotZ: Math.PI, rotY: 0.6, v: 0, wood: matDarkWood, trim: matGoldLeaf, washi: true },
      { x: 16, y: 4, z: -18, w: 9, d: 9, floors: 4, floorH: 3.2, rotZ: Math.PI / 2, rotY: 0.4, v: 4, wood: matEbonyRoof, trim: matCrimsonLacquer, washi: false },
      { x: -20, y: -38, z: 16, w: 13, d: 11, floors: 5, floorH: 3.5, rotZ: 0, rotY: -0.45, v: 2, wood: matCedarBeam, trim: matGoldLeaf, washi: true },
      { x: -72, y: -26, z: -48, w: 14, d: 12, floors: 6, floorH: 3.8, rotZ: 0, rotY: 0.2, v: 0, wood: matDarkWood, trim: matCrimsonLacquer, washi: false },
      { x: 76, y: -24, z: -56, w: 14, d: 12, floors: 6, floorH: 3.8, rotZ: 0, rotY: -0.2, v: 0, wood: matDarkWood, trim: matGoldLeaf, washi: false },
      // Moved cleanly south of z = -66 (world z = -28) so jump-D-submit has 100% open airspace!
      { x: -64, y: 26, z: 86, w: 13, d: 11, floors: 5, floorH: 3.6, rotZ: Math.PI, rotY: -0.25, v: 2, wood: matDarkWood, trim: matGoldLeaf, washi: true },
    ];

    atriumMegaSpecs.forEach((s) => {
      const p = createCastlePavilion({
        w: s.w,
        d: s.d,
        floors: s.floors,
        floorH: s.floorH,
        shojiVariant: s.v,
        woodMat: s.wood,
        trimMat: s.trim,
        roofMat: matEbonyRoof,
        withRoof: true,
        withGlow: true,
        withWashiGable: s.washi,
      });
      p.position.set(atriumCenter.x + s.x, atriumCenter.y + s.y, atriumCenter.z + s.z);
      p.rotation.set(0, s.rotY, s.rotZ);
      atriumGroup.add(p);
    });

    const chasmStairs = [
      { pos: [34, -108, -134], rotY: 0.72, len: 22, rise: 11, rail: matGoldLeaf },
      { pos: [48, -96, -86], rotY: 2.35, len: 20, rise: 9, rail: matGoldLeaf },
      { pos: [20, -122, -98], rotY: -0.45, len: 22, rise: 10, rail: matCrimsonLacquer },
    ];
    chasmStairs.forEach((cs) => {
      const st = createFloatingStaircase(cs.len, 2.8, 16, cs.rise, cs.rail);
      st.position.set(cs.pos[0], cs.pos[1], cs.pos[2]);
      st.rotation.y = cs.rotY;
      atriumGroup.add(st);
    });

    castleRoot.add(atriumGroup);
    mergeStaticGroup(THREE, atriumGroup);
    atriumGroup.updateMatrixWorld(true);
    atriumGroup.matrixAutoUpdate = false;
  })();

  // === DYNAMIC SLIDING FUSUMA / SHOJI PORTAL DOORS AT EVERY WING TRANSITION ===
  // Smoothly slide wide apart as the camera approaches so transitions feel architectural, never clipping!
  // 1. Wing B Entrance (Architectural Sketch Shoji Doors)
  createSlidingPortalGate(new THREE.Vector3(24.0, -100.0, -162.0), Math.PI / 2, {
    width: 8.0,
    height: 7.4,
    frameMat: matWashiPlaster,
    lintelMat: matDarkWood,
    doorFaceMat: shojiMats[1],
    seamGlowMat: matSketchRoseGlow,
    openDist: 24,
    fullOpenDist: 10,
    wingTags: ['A', 'B'],
  });

  // 2. Wing C Entrance (Doma's Midnight Frost-Teal Sliding Doors opening onto the Lotus Pond!)
  createSlidingPortalGate(new THREE.Vector3(104.0, -130.0, -141.0), 0, {
    width: 8.2,
    height: 7.6,
    frameMat: matTempleDarkRoof,
    lintelMat: matTempleEaveIce,
    doorFaceMat: shojiMats[3],
    seamGlowMat: matEmeraldGlow,
    openDist: 24,
    fullOpenDist: 10,
    wingTags: ['B', 'C'],
  });

  // 3. Doma's Temple Central Sanctuary Doors (part wide open so camera glides cleanly inside & rises!)
  createSlidingPortalGate(new THREE.Vector3(104.0, -130.0, -78.5), 0, {
    width: 8.6,
    height: 10.8,
    frameMat: matTempleDarkRoof,
    lintelMat: matTempleVermilion,
    doorFaceMat: shojiMats[4],
    seamGlowMat: matAmberGlow,
    openDist: 28,
    fullOpenDist: 12,
    wingTags: ['C', 'D'],
  });

  // 4. Wing D Entrance (Gold-Leaf Painted Fusuma Doors welcoming you into the Byobu Sanctuary!)
  createSlidingPortalGate(new THREE.Vector3(85.5, -104.0, -66.0), Math.PI / 2, {
    width: 8.8,
    height: 7.8,
    frameMat: matDarkWood,
    lintelMat: matGoldLeaf,
    doorFaceMat: matFusuma,
    seamGlowMat: matAmberGlow,
    openDist: 24,
    fullOpenDist: 9,
    wingTags: ['C', 'D'],
  });

  // 5. Wing D Exit -> Akaza's Arena (Ceremonial Crimson & Gold Fusuma Doors parting to unveil the Compass Arena!)
  createSlidingPortalGate(new THREE.Vector3(4.0, -104.0, -66.0), Math.PI / 2, {
    width: 9.0,
    height: 7.8,
    frameMat: matAkazaTimber,
    lintelMat: matCrimsonLacquer,
    doorFaceMat: matByobuWave,
    seamGlowMat: matIceCyanGlow,
    openDist: 15,
    fullOpenDist: 5,
    wingTags: ['D', 'submit'],
  });

  // ---------------------------------------------------------------------------
  // 6. WING-THEMED 3D STACKED MANGA SECTION GATES (45° HALFTONE DISSOLVE!)
  // ---------------------------------------------------------------------------
  function makeCastleHalftoneMat(tex, opacityMult = 1.0, dotSize = 5.6) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex },
        uDissolve: { value: 0.0 },
        uDotSize: { value: dotSize },
        uOpacityMult: { value: opacityMult },
        uUseSolid: { value: 0.0 },
        uSolidColor: { value: new THREE.Color(0x000000) },
        uSolidBounds: { value: new THREE.Vector4(0, 0, 1, 1) },
      },
      vertexShader: textHalftoneVert,
      fragmentShader: textHalftoneFrag,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  const GATE_THEMES = {
    // Wing B: Crisp Black-on-Cream Architectural Ink Sketch Map Gate!
    B: { bg: '#faf4e8', border: '#181312', inner: '#c93828', hankoBg: '#181312', hankoFg: '#faf4e8', eyebrow: '#c93828', title: '#181312', sub: '#4d413c', accentHex: 0xc93828 },
    // Wing C: Doma's Midnight Lotus Pond & Emerald-Frost Gate!
    C: { bg: '#07171c', border: '#7ce6c8', inner: '#f06834', hankoBg: '#2ca889', hankoFg: '#061418', eyebrow: '#7ce6c8', title: '#fff8ec', sub: '#a6ddff', accentHex: 0x2ca889 },
    // Wing D: Gold-Leaf Byobu Sanctuary Gate!
    D: { bg: '#f7ead2', border: '#1d1210', inner: '#c88c32', hankoBg: '#c43628', hankoFg: '#fff6e4', eyebrow: '#8c4c1c', title: '#1d1210', sub: '#5c3c28', accentHex: 0xe8b95a },
    // Final Chamber: Akaza's Fire-Above / Ice-Compass-Below Arena Gate!
    submit: { bg: '#0c121e', border: '#72c8ff', inner: '#f4943a', hankoBg: '#2e8fd6', hankoFg: '#fff8ec', eyebrow: '#72c8ff', title: '#fff6e4', sub: '#f4b459', accentHex: 0x46a8e8 },
  };

  function drawSectionGateTex(ctx, w, h, layer, meta) {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const theme = GATE_THEMES[meta.id] || GATE_THEMES.submit;

    if (layer !== 'front') {
      ctx.fillStyle = layer === 'accent' ? `#${theme.accentHex.toString(16).padStart(6, '0')}` : '#080305';
      ctx.fillRect(58, 48, w - 116, h - 96);
      return;
    }

    ctx.fillStyle = theme.bg;
    ctx.fillRect(58, 48, w - 116, h - 96);

    ctx.lineWidth = 10;
    ctx.strokeStyle = theme.border;
    ctx.strokeRect(58, 48, w - 116, h - 96);
    ctx.lineWidth = 3;
    ctx.strokeStyle = theme.inner;
    ctx.strokeRect(76, 66, w - 152, h - 132);

    ctx.fillStyle = theme.hankoBg;
    ctx.fillRect(98, 120, 88, 88);
    ctx.lineWidth = 4;
    ctx.strokeStyle = theme.border;
    ctx.strokeRect(98, 120, 88, 88);
    ctx.fillStyle = theme.hankoFg;
    ctx.font = '700 52px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.kanji, 142, 165);

    const textCenterX = cx + 44;
    const maxTextW = w - 340;

    ctx.font = `700 24px ${monoFont}`;
    ctx.fillStyle = theme.eyebrow;
    ctx.textAlign = 'center';
    ctx.fillText(`${meta.code} // ${meta.corridorName}`, textCenterX, 128, maxTextW);

    ctx.font = `900 56px ${displayFont}`;
    ctx.fillStyle = theme.title;
    ctx.fillText(meta.title.toUpperCase(), textCenterX, 218, maxTextW);

    ctx.font = `700 22px ${monoFont}`;
    ctx.fillStyle = theme.sub;
    ctx.fillText(meta.subtitle.toUpperCase(), textCenterX, 302, maxTextW);
  }

  const sectionGates = [];
  const SECTION_GATE_BOUNDS = [58 / 1200, 48 / 440, (1200 - 58) / 1200, (440 - 48) / 440];
  let sharedGateGeo = null;

  function create3DSectionGate(sectionId, pos, yaw) {
    const meta = CASTLE_SECTIONS[sectionId];
    const theme = GATE_THEMES[sectionId] || GATE_THEMES.submit;
    const group = new THREE.Group();
    group.userData.dynamic = true;
    group.position.copy(pos);
    group.rotation.y = yaw;

    if (!sharedGateGeo) {
      sharedGateGeo = new THREE.PlaneGeometry(5.1, 1.85);
    }
    const geo = sharedGateGeo;
    const texFront = createCanvasTex(1200, 440, (c, w, h) => drawSectionGateTex(c, w, h, 'front', meta));
    texFront.anisotropy = 1;

    const matFront = makeCastleHalftoneMat(texFront, 1.0, 5.6);
    const matMid = makeSolidHalftoneMat
      ? makeSolidHalftoneMat(theme.accentHex, 0.95, 6.0, SECTION_GATE_BOUNDS)
      : makeCastleHalftoneMat(
          createCanvasTex(1200, 440, (c, w, h) => drawSectionGateTex(c, w, h, 'accent', meta)),
          0.95,
          6.0
        );
    const matBack = makeSolidHalftoneMat
      ? makeSolidHalftoneMat(0x080305, 0.92, 6.4, SECTION_GATE_BOUNDS)
      : makeCastleHalftoneMat(
          createCanvasTex(1200, 440, (c, w, h) => drawSectionGateTex(c, w, h, 'shadow', meta)),
          0.92,
          6.4
        );

    const meshBack = new THREE.Mesh(geo, matBack);
    meshBack.position.set(0.08, -0.08, -0.22);
    meshBack.renderOrder = 10;

    const meshMid = new THREE.Mesh(geo, matMid);
    meshMid.position.set(0.04, -0.04, -0.10);
    meshMid.renderOrder = 11;

    const meshFront = new THREE.Mesh(geo, matFront);
    meshFront.renderOrder = 12;

    group.add(meshBack, meshMid, meshFront);
    castleRoot.add(group);

    sectionGates.push({
      sectionId,
      group,
      pos: pos.clone(),
      forward: new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)),
      materials: [matFront, matMid, matBack],
    });
  }

  function buildSectionGates() {
    if (isDisposedRef && isDisposedRef.current) return;
    create3DSectionGate('B', new THREE.Vector3(31.5, -97.6, -162), -Math.PI / 2);
    create3DSectionGate('C', new THREE.Vector3(104, -127.6, -132.5), Math.PI);
    create3DSectionGate('D', new THREE.Vector3(76.5, -101.6, -66), Math.PI / 2);
    create3DSectionGate('submit', new THREE.Vector3(-10.5, -93.2, -66), Math.PI / 2);
  }

  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
    document.fonts.ready.then(buildSectionGates);
  } else {
    buildSectionGates();
  }

  // ---------------------------------------------------------------------------
  // 7. ADAPTIVE DRIFTING PARTICLES (Embers -> Graphite Flecks -> Lotus Frost -> Ice Sparks!)
  // ---------------------------------------------------------------------------
  const EMBER_COUNT = perfTier && perfTier.emberCount ? perfTier.emberCount : 240;
  const emberShape = new THREE.Shape();
  emberShape.moveTo(0, 0.085);
  emberShape.lineTo(0.055, 0);
  emberShape.lineTo(0, -0.085);
  emberShape.lineTo(-0.055, 0);
  emberShape.closePath();

  const emberGeo = new THREE.ShapeGeometry(emberShape, 1);
  const emberMat = new THREE.MeshBasicMaterial({
    color: 0xffc05c,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const emberMesh = new THREE.InstancedMesh(emberGeo, emberMat, EMBER_COUNT);
  emberMesh.frustumCulled = false;
  emberMesh.userData.dynamic = true;
  castleRoot.add(emberMesh);

  const emberData = [];
  const eDummy = new THREE.Object3D();
  for (let i = 0; i < EMBER_COUNT; i++) {
    emberData.push({
      ox: (Math.random() - 0.5) * 46,
      oy: (Math.random() - 0.5) * 28,
      oz: (Math.random() - 0.5) * 46,
      vy: 0.012 + Math.random() * 0.022,
      rx: Math.random() * Math.PI * 2,
      ry: Math.random() * Math.PI * 2,
      rz: Math.random() * Math.PI * 2,
      vrx: (Math.random() - 0.5) * 0.05,
      vry: (Math.random() - 0.5) * 0.05,
      scale: 0.65 + Math.random() * 1.15,
      phase: Math.random() * Math.PI * 2,
    });
  }

  // ---------------------------------------------------------------------------
  // 8. CORRIDOR WALK PATHS + BIG SECTION-JUMP CAMERA CURVES
  // ---------------------------------------------------------------------------
  const CORRIDORS = {
    intro: {
      start: new THREE.Vector3(0, -113.15, -43),
      end: new THREE.Vector3(0, -113.15, -51),
      dir: new THREE.Vector3(0, 0, -1),
      lookAhead: 12,
    },
    A: {
      start: new THREE.Vector3(0, -113.15, -51),
      end: new THREE.Vector3(0, -113.15, -138),
      dir: new THREE.Vector3(0, 0, -1),
      lookAhead: 12,
    },
    B: {
      start: new THREE.Vector3(26, -98.15, -162),
      end: new THREE.Vector3(80, -98.15, -162),
      dir: new THREE.Vector3(1, 0, 0),
      lookAhead: 12,
    },
    C: {
      start: new THREE.Vector3(104, -128.15, -138),
      end: new THREE.Vector3(104, -128.15, -94),
      dir: new THREE.Vector3(0, 0, 1),
      lookAhead: 14,
    },
    D: {
      start: new THREE.Vector3(82, -102.15, -66),
      end: new THREE.Vector3(14, -102.15, -66),
      dir: new THREE.Vector3(-1, 0, 0),
      lookAhead: 12,
    },
    submit: {
      start: new THREE.Vector3(-12, -93.8, -66),
      end: new THREE.Vector3(-18.5, -93.8, -66),
      dir: new THREE.Vector3(-1, 0, 0),
      lookAhead: 15,
    },
  };

  const sectionURanges = {};
  CASTLE_STOPS.forEach((s) => {
    if (!sectionURanges[s.sectionId]) {
      sectionURanges[s.sectionId] = { startU: s.startU, endU: s.endU };
    } else {
      sectionURanges[s.sectionId].startU = Math.min(sectionURanges[s.sectionId].startU, s.startU);
      sectionURanges[s.sectionId].endU = Math.max(sectionURanges[s.sectionId].endU, s.endU);
    }
  });

  const JUMP_CURVES = {
    'jump-A-B': {
      curve: new THREE.CubicBezierCurve3(
        CORRIDORS.A.end.clone(),
        new THREE.Vector3(0, -109, -168),
        new THREE.Vector3(12, -92, -166),
        CORRIDORS.B.start.clone()
      ),
      fromDir: CORRIDORS.A.dir,
      toDir: CORRIDORS.B.dir,
      bankSign: -1,
    },
    'jump-B-C': {
      curve: new THREE.CubicBezierCurve3(
        CORRIDORS.B.end.clone(),
        new THREE.Vector3(108, -96, -162),
        new THREE.Vector3(104, -124, -154),
        CORRIDORS.C.start.clone()
      ),
      fromDir: CORRIDORS.B.dir,
      toDir: CORRIDORS.C.dir,
      bankSign: -1,
    },
    'jump-C-D': {
      // Glides straight through Doma's parting central sanctuary doors (z = -76.5),
      // rises smoothly through the open-sky temple courtyard well above both twin pagodas,
      // and sweeps cleanly through Wing D's parting Gold-Leaf Fusuma Doors (x = 85.5)!
      curve: new THREE.CubicBezierCurve3(
        CORRIDORS.C.end.clone(),
        new THREE.Vector3(104, -128.0, -68),
        new THREE.Vector3(104, -97.0, -66),
        CORRIDORS.D.start.clone()
      ),
      fromDir: CORRIDORS.C.dir,
      toDir: CORRIDORS.D.dir,
      bankSign: -0.75,
    },
    'jump-D-submit': {
      // Glides smoothly through Wing D's parting exit Fusuma Doors (x = 6.5) and ascends
      // between the ceremonial staircases directly onto Akaza's open-air Compass Arena!
      curve: new THREE.CubicBezierCurve3(
        CORRIDORS.D.end.clone(),
        new THREE.Vector3(4, -101.5, -66),
        new THREE.Vector3(-4, -93.8, -66),
        CORRIDORS.submit.start.clone()
      ),
      fromDir: CORRIDORS.D.dir,
      toDir: CORRIDORS.submit.dir,
      bankSign: 0.25,
    },
  };

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  const _tmpPos = new THREE.Vector3();
  const _tmpLook = new THREE.Vector3();
  const _tmpDir = new THREE.Vector3();
  const _tmpTangent = new THREE.Vector3();
  const _lookMatrix = new THREE.Matrix4();
  const _targetQuat = new THREE.Quaternion();
  const _rollQuat = new THREE.Quaternion();
  const _upVec = new THREE.Vector3(0, 1, 0);
  const _zAxis = new THREE.Vector3(0, 0, 1);

  function evaluateCastleState(u, elapsedTime) {
    const cu = clamp(u, 0, 1);
    let activeStopIndex = -1;
    let activeDissolve = 1.0;
    let activePhase = 'idle';
    let activeDepthProgress = 0;
    let currentSectionId = 'intro';
    let isInSectionJump = false;
    let jumpFromSection = null;
    let jumpToSection = null;
    let jumpProgress = 0;
    let rollAngle = 0;
    let fovBoost = 0;

    let activeJump = null;
    for (let i = 0; i < CASTLE_JUMPS.length; i++) {
      const j = CASTLE_JUMPS[i];
      if (cu >= j.startU && cu <= j.endU) {
        activeJump = j;
        break;
      }
    }

    if (activeJump) {
      isInSectionJump = true;
      jumpFromSection = activeJump.fromSection;
      jumpToSection = activeJump.toSection;
      const rawT = (cu - activeJump.startU) / Math.max(0.0001, activeJump.endU - activeJump.startU);
      const easeT = smoothstep(0, 1, rawT);
      jumpProgress = easeT;
      currentSectionId = easeT < 0.48 ? activeJump.fromSection : activeJump.toSection;

      // Drive real-time "Take On Me" rotoscope wipe during jump-A-B (into Sketch Map) and jump-B-C (back to Castle)!
      if (activeJump.id === 'jump-A-B') {
        targetSketchBlend = smoothstep(0.10, 0.88, rawT);
      } else if (activeJump.id === 'jump-B-C') {
        targetSketchBlend = 1.0 - smoothstep(0.10, 0.88, rawT);
      } else {
        targetSketchBlend = 0.0;
      }

      const jSpec = JUMP_CURVES[activeJump.id];
      jSpec.curve.getPoint(easeT, _tmpPos);
      jSpec.curve.getTangent(easeT, _tmpTangent).normalize();

      const midWeight = Math.sin(easeT * Math.PI);
      _tmpDir.copy(jSpec.fromDir).lerp(jSpec.toDir, easeT).normalize();
      _tmpDir.lerp(_tmpTangent, midWeight * 0.58).normalize();

      _tmpLook.copy(_tmpPos).addScaledVector(_tmpDir, 14);
      _tmpLook.y += Math.sin(easeT * Math.PI) * -1.2;

      rollAngle = Math.sin(easeT * Math.PI) * 0.21 * jSpec.bankSign;
      fovBoost = Math.sin(easeT * Math.PI) * 9.5;
    } else {
      let stop = CASTLE_STOPS[0];
      for (let i = 0; i < CASTLE_STOPS.length; i++) {
        const s = CASTLE_STOPS[i];
        if (cu >= s.startU && cu <= s.endU + 0.00001) {
          stop = s;
          break;
        }
      }

      activeStopIndex = stop.index;
      currentSectionId = stop.sectionId;
      targetSketchBlend = stop.sectionId === 'B' ? 1.0 : 0.0;

      const cRange = sectionURanges[stop.sectionId];
      const sectionT = clamp(
        (cu - cRange.startU) / Math.max(0.0001, cRange.endU - cRange.startU),
        0,
        1
      );
      const corridor = CORRIDORS[stop.sectionId];
      _tmpPos.lerpVectors(corridor.start, corridor.end, sectionT);
      _tmpPos.y += Math.sin(elapsedTime * 1.45) * 0.04;

      _tmpLook.copy(_tmpPos).addScaledVector(corridor.dir, corridor.lookAhead);
      if (stop.sectionId === 'C') {
        // Gently frame Doma's Twin-Towered Temple rising across the lotus pond!
        _tmpLook.y += 0.55;
      } else if (stop.sectionId === 'submit') {
        _tmpLook.y += -0.25;
      } else {
        _tmpLook.y += 0.24;
      }

      const localP = clamp((cu - stop.startU) / Math.max(0.0001, stop.endU - stop.startU), 0, 1);

      if (stop.index === 0) {
        if (localP <= 0.62) {
          activeDissolve = 0;
          activePhase = 'focused';
          activeDepthProgress = 0;
        } else {
          const ex = clamp((localP - 0.62) / 0.38, 0, 1);
          activeDissolve = ex;
          activePhase = 'exiting';
          activeDepthProgress = ex;
        }
      } else if (stop.index === CASTLE_STOPS.length - 1) {
        if (localP < 0.34) {
          const en = clamp((0.34 - localP) / 0.34, 0, 1);
          activeDissolve = en;
          activePhase = 'entering';
          activeDepthProgress = -en;
        } else {
          activeDissolve = 0;
          activePhase = 'focused';
          activeDepthProgress = 0;
        }
      } else {
        if (localP < 0.22) {
          const en = clamp((0.22 - localP) / 0.22, 0, 1);
          activeDissolve = en;
          activePhase = 'entering';
          activeDepthProgress = -en;
        } else if (localP > 0.78) {
          const ex = clamp((localP - 0.78) / 0.22, 0, 1);
          activeDissolve = ex;
          activePhase = 'exiting';
          activeDepthProgress = ex;
        } else {
          activeDissolve = 0;
          activePhase = 'focused';
          activeDepthProgress = 0;
        }
      }
    }

    activeSectionId = currentSectionId;

    // Update active realm visibility set (clean Biwa room scoping -> zero cross-wing leaks!)
    visibleWingSet.clear();
    if (activeJump) {
      visibleWingSet.add(activeJump.fromSection === 'intro' ? 'A' : activeJump.fromSection);
      visibleWingSet.add(activeJump.toSection === 'intro' ? 'A' : activeJump.toSection);
      if (activeJump.id === 'jump-A-B') visibleWingSet.add('atrium');
    } else if (currentSectionId === 'intro' || currentSectionId === 'A') {
      visibleWingSet.add('A');
      visibleWingSet.add('B');
      visibleWingSet.add('atrium');
    } else if (currentSectionId === 'B') {
      visibleWingSet.add('B');
      visibleWingSet.add('atrium');
    } else if (currentSectionId === 'C') {
      visibleWingSet.add('C');
    } else if (currentSectionId === 'D') {
      visibleWingSet.add('D');
      visibleWingSet.add('submit');
    } else if (currentSectionId === 'submit') {
      visibleWingSet.add('submit');
      visibleWingSet.add('D');
    }

    _lookMatrix.lookAt(_tmpPos, _tmpLook, _upVec);
    _targetQuat.setFromRotationMatrix(_lookMatrix);
    if (Math.abs(rollAngle) > 0.0001) {
      _rollQuat.setFromAxisAngle(_zAxis, rollAngle);
      _targetQuat.multiply(_rollQuat);
    }

    return {
      position: _tmpPos,
      quaternion: _targetQuat,
      fovBoost,
      activeStopIndex,
      activeDissolve,
      activePhase,
      activeDepthProgress,
      currentSectionId,
      isInSectionJump,
      jumpFromSection,
      jumpToSection,
      jumpProgress,
    };
  }

  const _plungePos = new THREE.Vector3();
  const _plungeLook = new THREE.Vector3();
  const _plungeQuat = new THREE.Quaternion();

  function evaluateDescentTransition(t) {
    const ct = clamp(t, 0, 1);
    targetSketchBlend = 0.0;
    activeSectionId = 'intro';
    visibleWingSet.clear();
    visibleWingSet.add('A');
    visibleWingSet.add('B');
    visibleWingSet.add('atrium');

    // Beat 1 (0.00..0.24): Biwa Summon — trapdoor materializes smoothly out of the asphalt + first shockwave
    const summonRaw = clamp(ct / 0.17, 0, 1);
    const summonScale = 0.04 + 0.96 * (1 - Math.pow(1 - summonRaw, 3));
    trapdoorGroup.scale.set(summonScale, 1, summonScale);
    trapdoorGlow.scale.setScalar(0.35 + 0.65 * summonScale);

    const wave1T = smoothstep(0.01, 0.30, ct);
    trapdoorWave.scale.setScalar(0.55 + wave1T * 2.5);
    trapdoorWaveMat.opacity = Math.sin(wave1T * Math.PI) * 0.88;

    // Beat 2 (0.20..0.44): Twin Shoji Trapdoor leaves physically slide wide apart + second Biwa echo ring
    const doorRaw = clamp((ct - 0.20) / 0.24, 0, 1);
    const doorOpen = doorRaw < 0.5 ? 4 * doorRaw * doorRaw * doorRaw : 1 - Math.pow(-2 * doorRaw + 2, 3) / 2;
    const leafSlide = THREE.MathUtils.lerp(tdLeafW * 0.5, tdLeafW * 1.62, doorOpen);
    trapdoorLeft.position.x = -leafSlide;
    trapdoorRight.position.x = leafSlide;

    const wave2T = smoothstep(0.20, 0.48, ct);
    trapdoorWave2.scale.setScalar(0.75 + wave2T * 2.6);
    trapdoorWave2Mat.opacity = Math.sin(wave2T * Math.PI) * 0.72;
    trapdoorGroup.visible = ct < 0.58;

    // Camera Choreography (Simple & Calm):
    // 1. Gentle poise over street as the Biwa trapdoor opens (0.00..0.35)
    // 2. Smooth, level glide forward and down into the entrance (0.35..1.00)
    const glideT = smoothstep(0.28, 1.0, ct);
    const dropEase = glideT < 0.5
      ? 2 * glideT * glideT
      : 1 - Math.pow(-2 * glideT + 2, 2) / 2;

    const x = 0;
    const baseY = 1.82;
    const y = THREE.MathUtils.lerp(baseY, -113.15, dropEase);
    const z = THREE.MathUtils.lerp(-39.2, -43.0, smoothstep(0.15, 0.85, ct));
    _plungePos.set(x, y, z);

    // Keep camera level with only a very gentle downward tilt mid-descent,
    // smoothly leveling out well before the intro window appears.
    const gentleTilt = Math.sin(smoothstep(0.25, 0.90, ct) * Math.PI) * 2.2;
    const lookY = y - gentleTilt + 0.18;
    const lookZ = z - 12.0;
    _plungeLook.set(0, lookY, lookZ);

    _lookMatrix.lookAt(_plungePos, _plungeLook, _upVec);
    _plungeQuat.setFromRotationMatrix(_lookMatrix);

    const fovBoost = Math.sin(smoothstep(0.30, 0.92, ct) * Math.PI) * 3.0;

    // Warm Biwa radial veil peaks across the street-to-castle handoff
    const veilIn = smoothstep(0.38, 0.48, ct);
    const veilOut = 1.0 - smoothstep(0.52, 0.68, ct);
    const veilOpacity = clamp(veilIn * veilOut * 0.72, 0, 1);

    return {
      position: _plungePos,
      quaternion: _plungeQuat,
      fovBoost,
      atmosphereBlend: smoothstep(0.36, 0.54, ct),
      belowStreet: y < -0.18,
      veilOpacity,
    };
  }

  /**
   * Per-frame update for "Take On Me" sketch rotoscope blend, per-wing atmosphere/fog,
   * swaying banners, floating lotus blossoms, Akaza's rotating compass mandala, and embers.
   */
  function updateCastleEffects(camera, elapsedTime, dt = 1 / 60, cardFocusAmt = 0) {
    castleUniforms.uTime.value = elapsedTime;
    castleSkyDome.position.copy(camera.position);
    renderer.getDrawingBufferSize(drawBufSize);

    const safeDt = typeof dt === 'number' && Number.isFinite(dt) ? dt : 1 / 60;
    const step60 = Math.min(3, Math.max(0.1, safeDt * 60));

    // 1. Smoothly blend "Take On Me" Sketch Map World factor & wing atmospheres
    const sketchRate = Math.min(1, safeDt * 6.5);
    currentSketchBlend += (targetSketchBlend - currentSketchBlend) * sketchRate;
    if (Math.abs(currentSketchBlend - targetSketchBlend) < 0.002) {
      currentSketchBlend = targetSketchBlend;
    }
    castleUniforms.uSketchBlend.value = currentSketchBlend;

    const atm = WING_ATMOSPHERES[activeSectionId] || WING_ATMOSPHERES.A;
    const atmRate = Math.min(1, safeDt * 3.8);
    currentTopVoid.lerp(atm.topVoid, atmRate);
    currentBottomVoid.lerp(atm.bottomVoid, atmRate);
    currentHorizon.lerp(atm.horizon, atmRate);
    currentFogColor.lerp(atm.fog, atmRate);
    currentEmberColor.lerp(atm.ember, atmRate);
    currentAkazaSplit += (atm.akazaSplit - currentAkazaSplit) * atmRate;
    castleUniforms.uAkazaSplit.value = currentAkazaSplit;

    // Keep Three.js scene background & fog synced in Castle mode (only when descent shaft is hidden!)
    if (castleRoot.visible && !descentShaftGroup.visible) {
      scene.background.copy(currentFogColor);
      if (scene.fog) scene.fog.color.copy(currentFogColor);
    }
    emberMat.color.copy(currentEmberColor);

    // 1B. Apply clean realm-scoped visibility (eliminates stray floating stairs/roofs across realms!)
    if (realmGroups.A) realmGroups.A.visible = visibleWingSet.has('A');
    if (realmGroups.B) realmGroups.B.visible = visibleWingSet.has('B');
    if (realmGroups.C) realmGroups.C.visible = visibleWingSet.has('C');
    if (realmGroups.D) realmGroups.D.visible = visibleWingSet.has('D');
    if (realmGroups.submit) realmGroups.submit.visible = visibleWingSet.has('submit');
    if (realmGroups.atrium) realmGroups.atrium.visible = visibleWingSet.has('atrium');
    if (akazaCompassRing) akazaCompassRing.visible = visibleWingSet.has('submit');

    // 2. Smoothly slide Dynamic Portal Fusuma/Shoji Doors wide open as camera approaches!
    for (let i = 0; i < slidingPortalGates.length; i++) {
      const gate = slidingPortalGates[i];
      const gateVisible = gate.wingTags.some((tag) => visibleWingSet.has(tag));
      gate.group.visible = gateVisible;
      if (!gateVisible) continue;
      const dist = camera.position.distanceTo(gate.worldPos);
      const span = Math.max(1.0, gate.openDist - gate.fullOpenDist);
      const targetOpen = dist < gate.openDist ? clamp((gate.openDist - dist) / span, 0, 1) : 0;
      const easedTarget = targetOpen * targetOpen * (3 - 2 * targetOpen);
      gate.currentOpen += (easedTarget - gate.currentOpen) * Math.min(1, safeDt * 6.5);
      const offset = THREE.MathUtils.lerp(gate.closedOffset, gate.openOffset, gate.currentOpen);
      gate.leftDoor.position.x = -offset;
      gate.rightDoor.position.x = offset;
      gate.seamGlow.visible = gate.currentOpen < 0.85;
    }

    // 3. Gently sway Hanging Calligraphy Banners
    for (let i = 0; i < swayingBanners.length; i++) {
      const sb = swayingBanners[i];
      const showBanner = visibleWingSet.has(sb.wingTag);
      sb.group.visible = showBanner;
      if (showBanner) {
        sb.group.rotation.x = Math.sin(elapsedTime * 1.4 + sb.phase) * 0.065;
      }
    }

    // 4. Gently bob Floating Lotus Blossoms on Doma's Pond
    const showLotuses = visibleWingSet.has('C');
    for (let i = 0; i < floatingLotuses.length; i++) {
      const fl = floatingLotuses[i];
      fl.group.visible = showLotuses;
      if (showLotuses) {
        fl.group.position.y = fl.baseY + Math.sin(elapsedTime * 1.3 + fl.phase) * 0.045;
        fl.group.rotation.y = fl.phase + elapsedTime * 0.08;
      }
    }

    // 4. Slowly rotate Akaza's Glowing Compass Needle (破壊殺・羅針) Floor Mandala!
    if (akazaCompassRing) {
      akazaCompassRing.rotation.z = elapsedTime * 0.14;
      matAkazaCompass.opacity = 0.78 + 0.16 * Math.sin(elapsedTime * 2.2);
    }

    // 4b. Smoothly open Nakime's Upper Rank Four (肆) eye as the camera approaches Wing IV's final sliding door!
    if (nakimeEyeUniform && visibleWingSet.has('D')) {
      const distToNakime = camera.position.distanceTo(nakimeWorldPos);
      const rawOpen = clamp((23.0 - distToNakime) / 11.0, 0, 1);
      const easedOpen = rawOpen * rawOpen * (3 - 2 * rawOpen);
      nakimeEyeOpen += (easedOpen - nakimeEyeOpen) * Math.min(1, safeDt * 4.5);
      nakimeEyeUniform.value = nakimeEyeOpen;
    }

    // 5. Update 3D Stacked Section Gates halftone dissolve
    for (let i = 0; i < sectionGates.length; i++) {
      const gate = sectionGates[i];
      const toCamX = camera.position.x - gate.pos.x;
      const toCamY = camera.position.y - gate.pos.y;
      const toCamZ = camera.position.z - gate.pos.z;
      const dist = Math.sqrt(toCamX * toCamX + toCamY * toCamY + toCamZ * toCamZ);
      const forwardDist = toCamX * gate.forward.x + toCamZ * gate.forward.z;

      let dissolve = 1.0;
      if (forwardDist > 1.2 && dist < 34.0) {
        const farD = clamp((dist - 16.0) / 15.0, 0, 1);
        const nearD = clamp((7.2 - forwardDist) / 5.4, 0, 1);
        dissolve = Math.max(farD, nearD, cardFocusAmt);
      }

      gate.group.visible = dissolve < 0.99;
      if (gate.group.visible) {
        for (let m = 0; m < gate.materials.length; m++) {
          gate.materials[m].uniforms.uDissolve.value = dissolve;
        }
      }
    }

    // 6. Update drifting ambient particles around camera volume
    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;

    for (let i = 0; i < EMBER_COUNT; i++) {
      const e = emberData[i];
      e.oy += e.vy * step60;
      if (e.oy > 14) e.oy = -14;
      e.rx += e.vrx * step60;
      e.ry += e.vry * step60;

      const wx = cx + e.ox + Math.sin(elapsedTime * 0.9 + e.phase) * 0.9;
      const wy = cy + e.oy;
      const wz = cz + e.oz + Math.cos(elapsedTime * 0.75 + e.phase) * 0.9;

      eDummy.position.set(wx, wy, wz);
      eDummy.rotation.set(e.rx, e.ry, e.rz);
      eDummy.scale.setScalar(e.scale * (0.75 + 0.25 * Math.sin(elapsedTime * 3.0 + e.phase)));
      eDummy.updateMatrix();
      emberMesh.setMatrixAt(i, eDummy.matrix);
    }
    emberMesh.instanceMatrix.needsUpdate = true;
  }

  return {
    castleRoot,
    descentShaftGroup,
    evaluateCastleState,
    evaluateDescentTransition,
    updateCastleEffects,
  };
}
