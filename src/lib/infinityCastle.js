// Low-Poly Manga Demon Slayer Infinity Castle 3D Engine Module
// Matches Sakura Street's camera-locked 45-degree halftone shaders, crisp ink EdgesGeometry,
// and zero-shadow-map 60fps architecture - featuring:
//   - Wing I (A): Vermilion Drum Bridge & Torii Gates
//   - Wing II (B): "Take On Me" real-time rotoscope transition into the Movie's Architectural Sketch Map World
//   - Wing III (C): Doma's Eternal Paradise Lotus Pond & Twin-Towered Temple
//   - Wing IV (D): Gold-Leaf Byobu & Sakura Sanctuary Hall
//   - Final Chamber (Submit): Akaza's Open-Air Battle Arena (Fire-Above / Glacial-Blue-Below + Compass Needle)

import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CASTLE_STOPS, CASTLE_JUMPS, CASTLE_SECTIONS } from './questionnaireData';
import { mergeStaticGroup, disposeSceneTree } from './scenePerf';

export const CASTLE_FOG_HEX = 0x14080a;
export const CASTLE_BG_HEX = 0x100608;
export const CASTLE_BASE_Y = -115;

export function buildInfinityCastle(THREE, scene, renderer, helpers) {
  const {
    halftoneGLSL,
    textHalftoneVert,
    textHalftoneFrag,
    makeSolidHalftoneMat,
    createCanvasTex,
    displayFont,
    monoFont,
    perfTier,
    isDisposedRef,
    maxAnisotropy,
    exploreMode: initialExploreMode,
  } = helpers;

  let isExploreMode = Boolean(initialExploreMode);

  const effectiveAniso =
    typeof maxAnisotropy === 'number' && maxAnisotropy > 0
      ? maxAnisotropy
      : perfTier && typeof perfTier.maxAnisotropy === 'number' && perfTier.maxAnisotropy > 0
        ? perfTier.maxAnisotropy
        : renderer.capabilities.getMaxAnisotropy();

  let disposed = false;
  function isDisposed() {
    return disposed || Boolean(isDisposedRef && isDisposedRef.current);
  }

  const castleRoot = new THREE.Group();
  castleRoot.visible = false;
  scene.add(castleRoot);

  // Descent shaft connecting Sakura Street road (y ~ 0, z = -43) down to Infinity Castle (y = -115)
  const descentShaftGroup = new THREE.Group();
  descentShaftGroup.name = 'castle_descentShaft';
  descentShaftGroup.visible = false;
  scene.add(descentShaftGroup);

  // Dynamic animated registries & resource trackers
  const slidingPortalGates = [];
  const atriumGlowMeshes = [];
  const loadedCharTextures = new Set();
  const proceduralTextures = [];
  const sharedMaterials = [];
  const texLoader = new THREE.TextureLoader();

  let akazaCompassRing = null;
  let matAkazaCompass = null;
  let nakimeEyeUniform = null;
  let nakimeEyeOpen = 0;
  const nakimeWorldPos = new THREE.Vector3(8.5, -102.8, -66.0);
  let kiriyaMesh = null;
  let kiriyaReady = false;
  const crowMeshes = [];
  let crowReady = false;

  function trackProcTex(tex) {
    if (tex) proceduralTextures.push(tex);
    return tex;
  }

  function trackMat(mat) {
    if (mat) sharedMaterials.push(mat);
    return mat;
  }

  function loadCharacterTex(baseName, onReady) {
    if (isDisposed()) return;
    const configureAndDeliver = (tex) => {
      if (isDisposed()) {
        tex.dispose();
        return;
      }
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.anisotropy = effectiveAniso;
      loadedCharTextures.add(tex);
      try {
        renderer.initTexture(tex);
      } catch {
        // ignore pre-upload issues on headless/restricted contexts
      }
      onReady(tex);
    };

    texLoader.load(
      `/characters/${baseName}.webp`,
      configureAndDeliver,
      undefined,
      () => {
        if (isDisposed()) return;
        texLoader.load(`/characters/${baseName}.png`, configureAndDeliver);
      }
    );
  }

  // Named realm groups for clean Biwa-style room scoping (eliminates cross-wing floating stairs & stray roofs!)
  const realmGroups = {
    A: null,
    B: null,
    C: null,
    D: null,
    submit: null,
    atrium: null,
  };
  const builtWings = {
    A: false,
    B: false,
    C: false,
    D: false,
    submit: false,
    atrium: false,
  };
  const wingBuilders = {};
  const pendingWings = ['B', 'C', 'D', 'submit'];
  let wingQueueHandle = null;
  let wingQueueIsRic = false;
  let visibleWingSet = new Set(['A', 'atrium']);
  let lastVisMask = -1;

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
  renderer.getDrawingBufferSize(drawBufSize);

  const castleCommonVert = `
    varying vec3 vWorldNormal;
    varying vec2 vUv;
    varying float vFogDepth;

    void main() {
      vUv = uv;
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldNormal = normalize(mat3(modelMatrix) * normal);
      vec4 mvPos = viewMatrix * worldPos;
      vFogDepth = -mvPos.z;
      gl_Position = projectionMatrix * mvPos;
    }
  `;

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
        vec4 pos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = pos.xyww;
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
    depthTest: true,
    depthWrite: false,
    fog: false,
  });

  const castleSkyDome = new THREE.Mesh(new THREE.SphereGeometry(205, 32, 20), castleSkyMat);
  castleSkyDome.renderOrder = 1;
  castleSkyDome.frustumCulled = false;
  castleSkyDome.userData.dynamic = true;
  castleRoot.add(castleSkyDome);

  // Per-realm 45-degree screen-space halftone dissolve so wings gently materialize & dissolve
  // instead of popping on/off in 1 frame (e.g. Akaza's pagodas behind Nakime's doors in Wing D).
  const REALM_IDS = ['A', 'B', 'C', 'D', 'submit', 'atrium'];
  const realmDissolveUniforms = {
    A: { value: 0.0 },
    B: { value: 1.0 },
    C: { value: 1.0 },
    D: { value: 1.0 },
    submit: { value: 1.0 },
    atrium: { value: 0.0 },
  };
  const realmFadeProgress = {
    A: 1.0,
    B: 0.0,
    C: 0.0,
    D: 0.0,
    submit: 0.0,
    atrium: 1.0,
  };
  const realmShadowMats = {};

  const realmDissolveGLSL = `
    uniform float uRealmDissolve;
    void discardIfRealmDissolved() {
      if (uRealmDissolve >= 0.995) discard;
      if (uRealmDissolve > 0.004) {
        vec2 sc = gl_FragCoord.xy / 5.8;
        float c45 = 0.70710678;
        vec2 rot = vec2(sc.x * c45 - sc.y * c45, sc.x * c45 + sc.y * c45);
        float dist = length(fract(rot) - 0.5);
        float radius = mix(0.82, 0.0, uRealmDissolve);
        if (dist > radius) discard;
      }
    }
  `;

  function bindRealmDissolve(group, realmId) {
    if (!group) return;
    const realmU = realmDissolveUniforms[realmId];
    if (!realmU) return;
    const matCache = new Map();
    group.traverse((obj) => {
      if (!obj.material) return;
      const remap = (mat) => {
        if (!mat) return mat;
        if (matCache.has(mat)) return matCache.get(mat);
        if (mat.isShaderMaterial && mat.uniforms && 'uRealmDissolve' in mat.uniforms) {
          const clone = mat.clone();
          const sharedUniforms = {};
          for (const key in mat.uniforms) {
            sharedUniforms[key] = key === 'uRealmDissolve' ? realmU : mat.uniforms[key];
          }
          clone.uniforms = sharedUniforms;
          trackMat(clone);
          matCache.set(mat, clone);
          return clone;
        }
        if (mat === contactShadowMat) {
          const clone = mat.clone();
          clone.opacity = 1.0 - realmU.value;
          trackMat(clone);
          realmShadowMats[realmId] = clone;
          matCache.set(mat, clone);
          return clone;
        }
        return mat;
      };
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map(remap);
      } else {
        obj.material = remap(obj.material);
      }
    });
  }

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
    ${realmDissolveGLSL}

    void main() {
      discardIfRealmDissolved();
      vec3 N = normalize(vWorldNormal);
      float NdotL = dot(N, uLightDir);
      float light = clamp(NdotL * 0.50 + 0.50, 0.0, 1.0);

      vec3 col;
      if (uSketchBlend >= 0.999) {
        col = applyPencilSketch(vec3(0.0), light, vec2(1.0, 0.0));
      } else {
        vec3 litBase = uBaseColor * uAmbientTint;
        float shadowAmt = smoothstep(0.76, 0.18, light);
        float dotMask = screenHalftone(uDotScale, shadowAmt * 0.50);

        vec3 darkTone = mix(litBase, uShadowTint, 0.82);
        col = mix(litBase, darkTone, dotMask * 0.80);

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
      }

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
    const mat = new THREE.ShaderMaterial({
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
        uRealmDissolve: { value: 0.0 },
      },
      vertexShader: castleCommonVert,
      fragmentShader: castleArchFrag,
    });
    if (hatchMode === 0) mat.userData.noUv = true;
    return trackMat(mat);
  }

  // Sketch-Aware Textured Material (so Shoji, Tatami, Fusuma, Banners, & Lanterns ALSO rotoscope into ink sketches!)
  const castleTexturedFrag = `
    uniform sampler2D uMap;
    uniform vec3 uFogColor;
    uniform float uFogDensitySq;
    uniform float uPreserveSketchTex;

    varying vec2 vUv;
    varying float vFogDepth;

    ${sketchWipeGLSL}
    ${realmDissolveGLSL}

    void main() {
      discardIfRealmDissolved();
      vec4 tex = texture2D(uMap, vUv);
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

  function makeCastleTexturedMat(tex, { doubleSide = false, preserveSketchTex = false } = {}) {
    return trackMat(new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex },
        uFogColor: castleUniforms.uFogColor,
        uFogDensitySq: castleUniforms.uFogDensitySq,
        uPreserveSketchTex: { value: preserveSketchTex ? 1.0 : 0.0 },
        uSketchBlend: castleUniforms.uSketchBlend,
        uResolution: castleUniforms.uResolution,
        uTime: castleUniforms.uTime,
        uRealmDissolve: { value: 0.0 },
      },
      vertexShader: castleCommonVert,
      fragmentShader: castleTexturedFrag,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      transparent: false,
    }));
  }

  const bannerSwayVert = `
    attribute vec3 aBannerPivot;
    attribute vec3 aBannerForward;
    attribute float aSwayPhase;
    uniform float uTime;
    varying vec2 vUv;
    varying float vFogDepth;

    void main() {
      vUv = uv;
      float theta = sin(uTime * 1.4 + aSwayPhase) * 0.065;
      vec3 d = position - aBannerPivot;
      float c = cos(theta);
      float s = sin(theta);
      vec3 swayedPos = aBannerPivot + vec3(d.x, d.y * c, d.z) + aBannerForward * (d.y * s);
      vec4 mvPos = viewMatrix * modelMatrix * vec4(swayedPos, 1.0);
      vFogDepth = -mvPos.z;
      gl_Position = projectionMatrix * mvPos;
    }
  `;

  function makeBannerTexturedMat(tex) {
    return trackMat(new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex },
        uFogColor: castleUniforms.uFogColor,
        uFogDensitySq: castleUniforms.uFogDensitySq,
        uPreserveSketchTex: { value: 0.0 },
        uSketchBlend: castleUniforms.uSketchBlend,
        uResolution: castleUniforms.uResolution,
        uTime: castleUniforms.uTime,
        uRealmDissolve: { value: 0.0 },
      },
      vertexShader: bannerSwayVert,
      fragmentShader: castleTexturedFrag,
      side: THREE.DoubleSide,
      transparent: false,
    }));
  }

  const pendingCutoutFades = [];
  function triggerCutoutFade(mat, duration = 0.75) {
    const u = mat && mat.uniforms && mat.uniforms.uDissolve;
    if (!u || mat.userData._fadeQueued) return;
    mat.userData._fadeQueued = true;
    u.value = 1.0;
    pendingCutoutFades.push({ uniform: u, progress: 0.0, duration });
  }

  const cutoutDissolveGLSL = `
    uniform float uDissolve;
    uniform float uRealmDissolve;
    float applyCutoutHalftoneDissolve(float alpha) {
      float effD = max(uDissolve, uRealmDissolve);
      if (effD >= 0.995) discard;
      if (effD > 0.004) {
        vec2 sc = gl_FragCoord.xy / 5.8;
        float c45 = 0.70710678;
        vec2 rot = vec2(sc.x * c45 - sc.y * c45, sc.x * c45 + sc.y * c45);
        float dist = length(fract(rot) - 0.5);
        float radius = mix(0.82, 0.0, effD);
        float hMask = 1.0 - smoothstep(radius - 0.06, radius + 0.06, dist);
        float fade = 1.0 - smoothstep(0.32, 1.0, effD);
        alpha *= hMask * fade;
        if (alpha < 0.02) discard;
      }
      return alpha;
    }
  `;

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
    ${cutoutDissolveGLSL}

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
      gl_FragColor = vec4(col, applyCutoutHalftoneDissolve(tex.a));
    }
  `;

  function makeCastleCutoutMat(tex, side = -1) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex },
        uDissolve: { value: tex ? 0.0 : 1.0 },
        uRealmDissolve: { value: 0.0 },
        uFogColor: castleUniforms.uFogColor,
        uFogDensitySq: castleUniforms.uFogDensitySq,
        uSide: { value: side },
        uSketchBlend: castleUniforms.uSketchBlend,
        uResolution: castleUniforms.uResolution,
        uTime: castleUniforms.uTime,
      },
      vertexShader: castleCommonVert,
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
    ${cutoutDissolveGLSL}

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
      gl_FragColor = vec4(finalCol, applyCutoutHalftoneDissolve(tex.a * vis * bottomFade));
    }
  `;

  function makeSketchCutoutMat(tex, doubleSide = false) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex },
        uDissolve: { value: tex ? 0.0 : 1.0 },
        uRealmDissolve: { value: 0.0 },
        uFogColor: castleUniforms.uFogColor,
        uFogDensitySq: castleUniforms.uFogDensitySq,
        uSketchBlend: castleUniforms.uSketchBlend,
        uResolution: castleUniforms.uResolution,
        uTime: castleUniforms.uTime,
      },
      vertexShader: castleCommonVert,
      fragmentShader: castleSketchCutoutFrag,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      transparent: true,
    });
  }

  // Midnight-Emerald Lotus Pond Cutout Material for Wing III (Doma's Sanctuary - Shinobu Kocho):
  // grades bright anime colors into midnight indigo + bioluminescent emerald pond under-glow + golden pier lantern rim!
  const castleDomaCutoutFrag = `
    uniform sampler2D uMap;
    uniform vec3 uFogColor;
    uniform float uFogDensitySq;
    uniform float uSide;
    uniform float uTime;

    varying vec2 vUv;
    varying float vFogDepth;

    ${halftoneGLSL}
    ${cutoutDissolveGLSL}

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
      gl_FragColor = vec4(col, applyCutoutHalftoneDissolve(tex.a));
    }
  `;

  function makeDomaCutoutMat(tex, side = 1) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex },
        uDissolve: { value: tex ? 0.0 : 1.0 },
        uRealmDissolve: { value: 0.0 },
        uFogColor: castleUniforms.uFogColor,
        uFogDensitySq: castleUniforms.uFogDensitySq,
        uSide: { value: side },
        uTime: castleUniforms.uTime,
      },
      vertexShader: castleCommonVert,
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
    uniform float uTime;

    varying vec2 vUv;
    varying float vFogDepth;

    ${halftoneGLSL}
    ${cutoutDissolveGLSL}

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
      gl_FragColor = vec4(col, applyCutoutHalftoneDissolve(a));
    }
  `;

  function makeNakimeCutoutMat(texClosed, texOpen) {
    const eyeU = { value: 0.0 };
    nakimeEyeUniform = eyeU;
    return new THREE.ShaderMaterial({
      uniforms: {
        uMapClosed: { value: texClosed },
        uMapOpen: { value: texOpen },
        uDissolve: { value: texClosed || texOpen ? 0.0 : 1.0 },
        uRealmDissolve: { value: 0.0 },
        uEyeOpen: eyeU,
        uFogColor: castleUniforms.uFogColor,
        uFogDensitySq: castleUniforms.uFogDensitySq,
        uTime: castleUniforms.uTime,
      },
      vertexShader: castleCommonVert,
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
    uniform float uTime;

    varying vec2 vUv;
    varying float vFogDepth;

    ${halftoneGLSL}
    ${cutoutDissolveGLSL}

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
      gl_FragColor = vec4(col, applyCutoutHalftoneDissolve(tex.a));
    }
  `;

  function makeAkazaCutoutMat(tex) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex },
        uDissolve: { value: tex ? 0.0 : 1.0 },
        uRealmDissolve: { value: 0.0 },
        uFogColor: castleUniforms.uFogColor,
        uFogDensitySq: castleUniforms.uFogDensitySq,
        uTime: castleUniforms.uTime,
      },
      vertexShader: castleCommonVert,
      fragmentShader: castleAkazaCutoutFrag,
      side: THREE.DoubleSide,
      transparent: true,
    });
  }

  function createContactShadowTex() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
    grad.addColorStop(0.0, 'rgba(18, 6, 6, 0.64)');
    grad.addColorStop(0.55, 'rgba(20, 8, 8, 0.30)');
    grad.addColorStop(1.0, 'rgba(20, 8, 8, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return trackProcTex(tex);
  }

  const contactShadowTex = createContactShadowTex();
  const contactShadowMat = trackMat(new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
  }));

  // Sketch-Aware Soft Additive Glow Material (cleanly fades out additive orange glow halos in Sketch Map World!)
  function makeCastleGlowMat(colorHex, maxAlpha = 0.36, keepInSketch = false) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uMaxAlpha: { value: maxAlpha },
        uSketchBlend: castleUniforms.uSketchBlend,
        uKeepInSketch: { value: keepInSketch ? 1.0 : 0.0 },
        uRealmDissolve: { value: 0.0 },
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
        ${realmDissolveGLSL}
        varying vec2 vUv;
        void main() {
          discardIfRealmDissolved();
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;
          float fade = mix(1.0 - uSketchBlend, 1.0, uKeepInSketch) * (1.0 - uRealmDissolve);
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

  const castleInkEdgeMat = trackMat(new THREE.ShaderMaterial({
    uniforms: {
      uRealmDissolve: { value: 0.0 },
    },
    vertexShader: `
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      ${realmDissolveGLSL}
      void main() {
        discardIfRealmDissolved();
        gl_FragColor = vec4(0.0353, 0.0157, 0.0235, 1.0);
      }
    `,
  }));

  // Shared hoisted unit template geometries (never disposed by mergeStaticGroup thanks to sharedTemplateGuard!)
  const UNIT_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
  const UNIT_PLANE_GEO = new THREE.PlaneGeometry(1, 1);
  const UNIT_EAVE_GEO = new THREE.CylinderGeometry(0.96 / Math.SQRT2, 1.24 / Math.SQRT2, 0.58, 4).rotateY(Math.PI / 4);
  const UNIT_ROOF_GEO = new THREE.ConeGeometry(1.26 / Math.SQRT2, 2.4, 4).rotateY(Math.PI / 4);
  const UNIT_SPIRE_GEO = new THREE.CylinderGeometry(0.06, 0.14, 1.5, 6);
  const UNIT_ANDON_CAP_GEO = new THREE.ConeGeometry(0.68, 0.38, 4).rotateY(Math.PI / 4);
  const UNIT_TORII_POST_GEO = new THREE.CylinderGeometry(0.24, 0.30, 1, 8);
  const UNIT_TORII_BASE_GEO = new THREE.CylinderGeometry(0.42, 0.48, 0.65, 8);
  const UNIT_GIBOSHI_GEO = new THREE.ConeGeometry(0.22, 0.34, 6);
  const UNIT_STILT_GEO = new THREE.CylinderGeometry(0.11, 0.13, 2.4, 6);
  const UNIT_LILY_PAD_GEO = new THREE.CylinderGeometry(0.95, 0.95, 0.05, 9, 1, false, 0.28, Math.PI * 1.84);
  const LANTERN_CAP_GEO = new THREE.BoxGeometry(0.36, 0.08, 0.36);
  const LANTERN_BASE_GEO = new THREE.BoxGeometry(0.32, 0.07, 0.32);
  const LANTERN_BODY_GEO = new THREE.CylinderGeometry(0.18, 0.16, 0.52, 8);

  const SHARED_UNIT_GEOS = [
    UNIT_BOX_GEO,
    UNIT_PLANE_GEO,
    UNIT_EAVE_GEO,
    UNIT_ROOF_GEO,
    UNIT_SPIRE_GEO,
    UNIT_ANDON_CAP_GEO,
    UNIT_TORII_POST_GEO,
    UNIT_TORII_BASE_GEO,
    UNIT_GIBOSHI_GEO,
    UNIT_STILT_GEO,
    UNIT_LILY_PAD_GEO,
    LANTERN_CAP_GEO,
    LANTERN_BASE_GEO,
    LANTERN_BODY_GEO,
  ];

  const edgesCache = new WeakMap();
  const cachedEdgeGeos = [];
  const sharedTemplateGuard = new THREE.Group();
  sharedTemplateGuard.userData.dynamic = true;
  sharedTemplateGuard.visible = false;
  for (let i = 0; i < SHARED_UNIT_GEOS.length; i++) {
    sharedTemplateGuard.add(new THREE.Mesh(SHARED_UNIT_GEOS[i], matDarkWood));
  }
  let syncedEdgeCount = 0;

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
      cachedEdgeGeos.push(edges);
    }
    return edges;
  }

  function runSafeMerge(targetGroup, options) {
    while (syncedEdgeCount < cachedEdgeGeos.length) {
      sharedTemplateGuard.add(new THREE.LineSegments(cachedEdgeGeos[syncedEdgeCount++], castleInkEdgeMat));
    }
    targetGroup.add(sharedTemplateGuard);
    const res = mergeStaticGroup(THREE, targetGroup, options);
    targetGroup.remove(sharedTemplateGuard);
    return res;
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

  const shojiMats = [null, null, null, null, null];
  function getShojiMat(variant = 0) {
    const idx = variant % 5;
    if (!shojiMats[idx]) {
      const tex = trackProcTex(createShojiTex(idx));
      tex.anisotropy = Math.min(tex.anisotropy || effectiveAniso, effectiveAniso);
      shojiMats[idx] = makeCastleTexturedMat(tex, {
        doubleSide: false,
        preserveSketchTex: idx === 1,
      });
    }
    return shojiMats[idx];
  }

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

  const tatamiTex = trackProcTex(createTatamiTex());
  tatamiTex.wrapS = THREE.RepeatWrapping;
  tatamiTex.wrapT = THREE.RepeatWrapping;
  tatamiTex.anisotropy = effectiveAniso;
  const matTatami = makeCastleTexturedMat(tatamiTex);

  // Wing B Architectural Sketch-Map Walkway Texture (Black Ink Cartography on Cream Paper - Image 1!)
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

  let matSketchDeck = null;
  function getMatSketchDeck() {
    if (!matSketchDeck) {
      const sketchDeckTex = trackProcTex(createSketchMapDeckTex());
      sketchDeckTex.wrapS = THREE.RepeatWrapping;
      sketchDeckTex.wrapT = THREE.RepeatWrapping;
      sketchDeckTex.anisotropy = effectiveAniso;
      matSketchDeck = makeCastleTexturedMat(sketchDeckTex, { preserveSketchTex: true });
    }
    return matSketchDeck;
  }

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

  let matAkazaFloor = null;
  function getMatAkazaFloor() {
    if (!matAkazaFloor) {
      const akazaFloorTex = trackProcTex(createAkazaFloorTex());
      akazaFloorTex.wrapS = THREE.RepeatWrapping;
      akazaFloorTex.wrapT = THREE.RepeatWrapping;
      akazaFloorTex.anisotropy = effectiveAniso;
      matAkazaFloor = makeCastleTexturedMat(akazaFloorTex);
    }
    return matAkazaFloor;
  }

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

  function getMatAkazaCompass() {
    if (!matAkazaCompass) {
      const akazaCompassTex = trackProcTex(createAkazaCompassTex());
      akazaCompassTex.anisotropy = effectiveAniso;
      matAkazaCompass = trackMat(new THREE.MeshBasicMaterial({
        map: akazaCompassTex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }));
    }
    return matAkazaCompass;
  }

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

  let matFusuma = null;
  function getMatFusuma() {
    if (!matFusuma) {
      const fusumaTex = trackProcTex(createFusumaTex());
      fusumaTex.anisotropy = effectiveAniso;
      matFusuma = makeCastleTexturedMat(fusumaTex, { doubleSide: false });
    }
    return matFusuma;
  }

  let matByobuWave = null;
  function getMatByobuWave() {
    if (!matByobuWave) {
      const byobuWaveTex = trackProcTex(createByobuWaveTex());
      byobuWaveTex.anisotropy = effectiveAniso;
      matByobuWave = makeCastleTexturedMat(byobuWaveTex, { doubleSide: false });
    }
    return matByobuWave;
  }

  // Vertical Calligraphy Banner Textures
  function createBannerTex(kanji, style = 'washi') {
    return trackProcTex(createCanvasTex(128, 320, (ctx, w, h) => {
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
    }));
  }

  const matBannerWashi = makeBannerTexturedMat(createBannerTex('無限', 'washi'));
  const matBannerCrimson = makeBannerTexturedMat(createBannerTex('上弦', 'crimson'));
  let matBannerSakura = null;
  function getMatBannerSakura() {
    if (!matBannerSakura) {
      matBannerSakura = makeBannerTexturedMat(createBannerTex('鬼殺', 'sakura'));
    }
    return matBannerSakura;
  }

  // Doma's Bioluminescent Emerald Lotus Pond Water Shader (Image 3!)
  let matLotusPondWater = null;
  function getMatLotusPondWater() {
    if (!matLotusPondWater) {
      matLotusPondWater = trackMat(new THREE.ShaderMaterial({
        uniforms: {
          uTime: castleUniforms.uTime,
          uFogColor: castleUniforms.uFogColor,
          uFogDensitySq: castleUniforms.uFogDensitySq,
          uSketchBlend: castleUniforms.uSketchBlend,
          uResolution: castleUniforms.uResolution,
          uRealmDissolve: { value: 0.0 },
        },
        vertexShader: castleCommonVert,
        fragmentShader: `
          uniform vec3 uFogColor;
          uniform float uFogDensitySq;
          varying vec2 vUv;
          varying float vFogDepth;
          ${halftoneGLSL}
          ${sketchWipeGLSL}
          ${realmDissolveGLSL}

          void main() {
            discardIfRealmDissolved();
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
      }));
    }
    return matLotusPondWater;
  }

  // Glow & Lantern Materials
  const matAmberGlow = trackMat(makeCastleGlowMat(0xffa942, 0.42));
  const matCrimsonGlow = trackMat(makeCastleGlowMat(0xe84824, 0.38));
  const matIceCyanGlow = trackMat(makeCastleGlowMat(0x52c2ff, 0.46));
  const matEmeraldGlow = trackMat(makeCastleGlowMat(0x48e8a8, 0.36));
  const matBlushGlow = trackMat(makeCastleGlowMat(0xf4b2c6, 0.34));
  const matSketchRoseGlow = trackMat(makeCastleGlowMat(0xe85a70, 0.42, true)); // Visible in Sketch Map World!

  const matLanternCore = makeCastleArchMat(0xffdf8e, 0, 1, 1.3, 0x6b3a0c);
  const matCrimsonLanternCore = makeCastleArchMat(0xff6e48, 0, 1, 1.3, 0x6b1e0c);

  function makeScaledPlaneGeo(w, h, repX, repY) {
    const geo = new THREE.PlaneGeometry(w, h);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * repX, uv.getY(i) * repY);
    }
    uv.needsUpdate = true;
    return geo;
  }

  function makeScaledBox(w, h, d, mat, angle = 24) {
    const mesh = addCastleEdges(new THREE.Mesh(UNIT_BOX_GEO, mat), angle);
    mesh.scale.set(w, h, d);
    return mesh;
  }

  function makeUnitPlane(w, h, mat) {
    const mesh = new THREE.Mesh(UNIT_PLANE_GEO, mat);
    mesh.scale.set(w, h, 1);
    return mesh;
  }

  // ---------------------------------------------------------------------------
  // 3. ARCHITECTURAL BUILDERS
  // ---------------------------------------------------------------------------
  function createCastleLantern(variant = 'amber', scale = 1.0) {
    const g = new THREE.Group();
    const cap = addCastleEdges(new THREE.Mesh(LANTERN_CAP_GEO, matEbonyRoof));
    cap.position.y = 0.29;
    const base = addCastleEdges(new THREE.Mesh(LANTERN_BASE_GEO, matEbonyRoof));
    base.position.y = -0.29;
    const coreMat = variant === 'crimson' ? matCrimsonLanternCore : matLanternCore;
    const body = addCastleEdges(new THREE.Mesh(LANTERN_BODY_GEO, coreMat), 28);
    g.add(cap, base, body);

    const haloMat = variant === 'crimson' ? matCrimsonGlow : matAmberGlow;
    const h1 = makeUnitPlane(2.5, 2.5, haloMat);
    const h2 = makeUnitPlane(2.5, 2.5, haloMat);
    h2.rotation.y = Math.PI / 2;
    g.add(h1, h2);
    g.scale.setScalar(scale);
    return g;
  }

  function createVermilionToriiGate(spanW = 8.8, height = 8.4, withLanterns = true) {
    const g = new THREE.Group();
    [-spanW * 0.5, spanW * 0.5].forEach((px) => {
      const post = addCastleEdges(new THREE.Mesh(UNIT_TORII_POST_GEO, matCrimsonLacquer), 32);
      post.scale.set(1, height, 1);
      post.position.set(px, height * 0.5, 0);
      g.add(post);

      const pedestal = addCastleEdges(new THREE.Mesh(UNIT_TORII_BASE_GEO, matEbonyRoof), 32);
      pedestal.position.set(px, 0.32, 0);
      g.add(pedestal);
    });

    const nuki = makeScaledBox(spanW + 2.4, 0.34, 0.36, matCrimsonLacquer);
    nuki.position.set(0, height - 1.45, 0);
    g.add(nuki);

    const kasagi = makeScaledBox(spanW + 3.2, 0.42, 0.62, matEbonyRoof);
    kasagi.position.set(0, height + 0.08, 0);
    g.add(kasagi);

    [-1, 1].forEach((side) => {
      const wingTip = makeScaledBox(1.5, 0.32, 0.58, matEbonyRoof);
      wingTip.position.set(side * (spanW * 0.5 + 2.15), height + 0.34, 0);
      wingTip.rotation.z = side * 0.32;
      g.add(wingTip);
    });

    const tablet = makeScaledBox(1.1, 1.35, 0.24, matEbonyRoof);
    tablet.position.set(0, height - 0.68, 0);
    g.add(tablet);
    const tabletTrim = makeScaledBox(0.84, 1.08, 0.28, matGoldLeaf);
    tabletTrim.position.set(0, height - 0.68, 0);
    g.add(tabletTrim);

    if (withLanterns) {
      [-spanW * 0.28, spanW * 0.28].forEach((lx) => {
        const lan = createCastleLantern('amber', 0.92);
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
      const core = makeScaledBox(fw - 0.16, floorH - 0.12, fd - 0.16, coreMat);
      core.position.y = yBase + floorH * 0.5;
      g.add(core);

      const sMat = getShojiMat(shojiVariant);
      const shojiH = floorH * 0.72;
      const shojiW = fw * 0.80;
      const shojiD = fd * 0.80;

      const front = makeUnitPlane(shojiW, shojiH, sMat);
      front.position.set(0, yBase + floorH * 0.5, fd * 0.5 + 0.02);
      const back = makeUnitPlane(shojiW, shojiH, sMat);
      back.position.set(0, yBase + floorH * 0.5, -fd * 0.5 - 0.02);
      back.rotation.y = Math.PI;
      const left = makeUnitPlane(shojiD, shojiH, sMat);
      left.position.set(-fw * 0.5 - 0.02, yBase + floorH * 0.5, 0);
      left.rotation.y = -Math.PI / 2;
      const right = makeUnitPlane(shojiD, shojiH, sMat);
      right.position.set(fw * 0.5 + 0.02, yBase + floorH * 0.5, 0);
      right.rotation.y = Math.PI / 2;
      g.add(front, back, left, right);

      const deck = makeScaledBox(fw + 1.15, 0.24, fd + 1.15, trimMat);
      deck.position.y = yBase + 0.12;
      g.add(deck);

      [
        [-fw * 0.48, -fd * 0.48],
        [fw * 0.48, -fd * 0.48],
        [-fw * 0.48, fd * 0.48],
        [fw * 0.48, fd * 0.48],
      ].forEach(([cx, cz]) => {
        const col = makeScaledBox(0.28, floorH, 0.28, matEbonyRoof);
        col.position.set(cx, yBase + floorH * 0.5, cz);
        g.add(col);
      });

      // Symmetrical rectangular Japanese overhanging eave skirt (rotateY baked BEFORE non-uniform scale -> ZERO shear!)
      const eave = addCastleEdges(new THREE.Mesh(UNIT_EAVE_GEO, roofMat));
      eave.scale.set(fw, 1, fd);
      eave.position.y = yBase + floorH - 0.06;
      g.add(eave);
    }

    if (withRoof) {
      const topY = floors * floorH;
      const taper = 1 - (floors - 1) * 0.085;
      const topW = w * taper;
      const topD = d * taper;
      const roof = addCastleEdges(new THREE.Mesh(UNIT_ROOF_GEO, roofMat));
      roof.scale.set(topW, 1, topD);
      roof.position.y = topY + 1.2;
      g.add(roof);

      const spire = addCastleEdges(new THREE.Mesh(UNIT_SPIRE_GEO, matGoldLeaf), 30);
      spire.position.y = topY + 2.85;
      g.add(spire);
    }

    if (withGlow) {
      const gv = glowVariant || (shojiVariant === 3 ? 'ice' : shojiVariant === 4 ? 'crimson' : 'amber');
      const glowMat = gv === 'ice' ? matIceCyanGlow : gv === 'crimson' ? matCrimsonGlow : matAmberGlow;
      const glow = makeUnitPlane(w * 2.1, floors * floorH * 1.35, glowMat);
      glow.position.set(0, floors * floorH * 0.5, d * 0.5 + 0.35);
      g.add(glow);
    }

    return g;
  }

  function createFloatingStaircase(length = 14, width = 2.4, steps = 14, rise = 7, railMat = matCrimsonLacquer) {
    const g = new THREE.Group();
    const slopeAngle = Math.atan2(rise, length);
    const diagLen = Math.hypot(length, rise);

    [-width * 0.5, width * 0.5].forEach((sx) => {
      const stringer = makeScaledBox(0.22, 0.42, diagLen, matCedarBeam);
      stringer.position.set(sx, rise * 0.5, -length * 0.5);
      stringer.rotation.x = slopeAngle;
      g.add(stringer);

      const rail = makeScaledBox(0.16, 0.14, diagLen, railMat);
      rail.position.set(sx, rise * 0.5 + 0.95, -length * 0.5);
      rail.rotation.x = slopeAngle;
      g.add(rail);
    });

    const treadDepth = length / steps;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const tread = makeScaledBox(width - 0.12, 0.18, treadDepth + 0.15, matDarkWood);
      tread.position.set(0, t * rise, -t * length);
      g.add(tread);
    }

    return g;
  }

  const _tmpMat4 = new THREE.Matrix4();
  const _tmpVecA = new THREE.Vector3();
  const _tmpVecB = new THREE.Vector3();

  function addHangingBannerToWing(wingGroup, worldPos, yaw, mat, w = 1.05, h = 2.6) {
    wingGroup.updateMatrixWorld(true);
    const invWing = _tmpMat4.copy(wingGroup.matrixWorld).invert();
    const localPivot = _tmpVecA.copy(worldPos).applyMatrix4(invWing);
    const localForward = _tmpVecB
      .set(Math.sin(yaw), 0, Math.cos(yaw))
      .transformDirection(invWing)
      .normalize();

    const rod = makeScaledBox(w + 0.35, 0.12, 0.12, matGoldLeaf);
    rod.position.copy(worldPos);
    rod.rotation.y = yaw;
    rod.updateMatrixWorld(true);
    wingGroup.attach(rod);

    const clothGeo = new THREE.PlaneGeometry(w, h);
    const vCount = clothGeo.attributes.position.count;
    const pivotArr = new Float32Array(vCount * 3);
    const fwdArr = new Float32Array(vCount * 3);
    const phaseArr = new Float32Array(vCount);
    const phase = Math.random() * Math.PI * 2;
    for (let i = 0; i < vCount; i++) {
      pivotArr[i * 3] = localPivot.x;
      pivotArr[i * 3 + 1] = localPivot.y;
      pivotArr[i * 3 + 2] = localPivot.z;
      fwdArr[i * 3] = localForward.x;
      fwdArr[i * 3 + 1] = localForward.y;
      fwdArr[i * 3 + 2] = localForward.z;
      phaseArr[i] = phase;
    }
    clothGeo.setAttribute('aBannerPivot', new THREE.BufferAttribute(pivotArr, 3));
    clothGeo.setAttribute('aBannerForward', new THREE.BufferAttribute(fwdArr, 3));
    clothGeo.setAttribute('aSwayPhase', new THREE.BufferAttribute(phaseArr, 1));

    const cloth = new THREE.Mesh(clothGeo, mat);
    cloth.position.set(worldPos.x, worldPos.y - h * 0.5 - 0.06, worldPos.z);
    cloth.rotation.y = yaw;
    cloth.updateMatrixWorld(true);
    wingGroup.attach(cloth);
  }

  function createFloorAndon(scale = 1.0) {
    const g = new THREE.Group();
    const base = makeScaledBox(0.76, 0.24, 0.76, matStoneLantern);
    base.position.y = 0.12;
    const body = makeScaledBox(0.56, 0.96, 0.56, matLanternCore);
    body.position.y = 0.72;
    const cap = addCastleEdges(new THREE.Mesh(UNIT_ANDON_CAP_GEO, matEbonyRoof));
    cap.position.y = 1.38;
    const halo = makeUnitPlane(2.6, 2.6, matAmberGlow);
    halo.position.y = 0.75;
    const halo2 = makeUnitPlane(2.6, 2.6, matAmberGlow);
    halo2.position.y = 0.75;
    halo2.rotation.y = Math.PI / 2;
    g.add(base, body, cap, halo, halo2);
    g.scale.setScalar(scale);
    return g;
  }

  // Dynamic Twin-Leaf Sliding Japanese Fusuma/Shoji Portal Gate (static frame merges into wingGroup; moving leaves merged individually!)
  function createSlidingPortalGate(
    wingGroup,
    worldPos,
    yaw,
    {
      width = 8.8,
      height = 7.8,
      frameMat = matDarkWood,
      lintelMat = matCrimsonLacquer,
      doorFaceMat = getShojiMat(0),
      seamGlowMat = matAmberGlow,
      openDist = 25,
      fullOpenDist = 11,
      wingTags = ['A'],
    } = {}
  ) {
    // Ornate outer timber portal frame + overhead sliding rail track -> merged into parent wing static group!
    const frameGroup = new THREE.Group();
    frameGroup.position.copy(worldPos);
    frameGroup.rotation.y = yaw;

    const pillarW = 0.52;
    [-width * 0.54, width * 0.54].forEach((px) => {
      const p = makeScaledBox(pillarW, height + 0.5, 0.62, frameMat);
      p.position.set(px, height * 0.5, 0);
      frameGroup.add(p);
    });

    const lintel = makeScaledBox(width + 2.8, 0.62, 0.82, lintelMat);
    lintel.position.set(0, height + 0.3, 0);
    frameGroup.add(lintel);

    const eaveCap = makeScaledBox(width + 3.6, 0.28, 1.15, matEbonyRoof);
    eaveCap.position.set(0, height + 0.72, 0);
    frameGroup.add(eaveCap);

    // Subtle extended wooden upper rail bar showing where the doors slide into
    const slideTrack = makeScaledBox(width * 2.15, 0.22, 0.24, matDarkWood);
    slideTrack.position.set(0, height - 0.05, 0);
    frameGroup.add(slideTrack);

    frameGroup.updateMatrixWorld(true);
    wingGroup.updateMatrixWorld(true);
    wingGroup.attach(frameGroup);

    // Dynamic moving door leaves & seam glow
    const gateGroup = new THREE.Group();
    gateGroup.userData.dynamic = true;
    gateGroup.position.copy(worldPos);
    gateGroup.rotation.y = yaw;

    const doorW = width * 0.505;
    const doorH = height - 0.16;

    function makeLeaf(pullOffsetX) {
      const leaf = new THREE.Group();
      const body = makeScaledBox(doorW, doorH, 0.18, frameMat);
      const fFront = makeUnitPlane(doorW - 0.28, doorH - 0.36, doorFaceMat);
      fFront.position.z = 0.10;
      const fBack = makeUnitPlane(doorW - 0.28, doorH - 0.36, doorFaceMat);
      fBack.position.z = -0.10;
      fBack.rotation.y = Math.PI;
      const pull = makeScaledBox(0.18, 0.42, 0.24, matGoldLeaf);
      pull.position.set(pullOffsetX, -0.35, 0);
      leaf.add(body, fFront, fBack, pull);
      runSafeMerge(leaf);
      return leaf;
    }

    const leftDoor = makeLeaf(doorW * 0.36);
    leftDoor.position.set(-doorW * 0.5, doorH * 0.5, 0);
    gateGroup.add(leftDoor);

    const rightDoor = makeLeaf(-doorW * 0.36);
    rightDoor.position.set(doorW * 0.5, doorH * 0.5, 0);
    gateGroup.add(rightDoor);

    // Glowing vertical Biwa light seam between the closed leaves
    const seamGlow = makeUnitPlane(1.6, doorH * 1.05, seamGlowMat);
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

  // GPU-Animated Instanced Lotus Blossoms (238 DCs -> 4 DCs, 0 CPU matrix updates/frame!)
  function createInstancedLotuses(wingGroup, lotusSpecs) {
    if (!lotusSpecs || lotusSpecs.length === 0) return;

    const pinkSpecs = [];
    const creamSpecs = [];
    for (let i = 0; i < lotusSpecs.length; i++) {
      if (lotusSpecs[i].pink) pinkSpecs.push(lotusSpecs[i]);
      else creamSpecs.push(lotusSpecs[i]);
    }

    const lotusInstVert = `
      attribute float aLotusPhase;
      uniform float uTime;

      varying vec3 vWorldNormal;
      varying vec2 vUv;
      varying float vFogDepth;

      void main() {
        vUv = uv;
        float spin = aLotusPhase + uTime * 0.08;
        float cs = cos(spin);
        float sn = sin(spin);
        vec3 spunPos = vec3(
          position.x * cs + position.z * sn,
          position.y,
          -position.x * sn + position.z * cs
        );
        vec3 spunNormal = vec3(
          normal.x * cs + normal.z * sn,
          normal.y,
          -normal.x * sn + normal.z * cs
        );
        vec4 instPos = instanceMatrix * vec4(spunPos, 1.0);
        instPos.y += sin(uTime * 1.3 + aLotusPhase) * 0.045;
        vec4 worldPos = modelMatrix * instPos;
        vWorldNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * spunNormal);
        vec4 mvPos = viewMatrix * worldPos;
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `;

    function makeInstancedLotusArchMat(baseHex, warmRim, rimColorHex) {
      const m = new THREE.ShaderMaterial({
        uniforms: {
          uBaseColor: { value: new THREE.Color(baseHex) },
          uInkColor: castleUniforms.uInkColor,
          uAmbientTint: castleUniforms.uAmbientTint,
          uShadowTint: castleUniforms.uShadowTint,
          uLightDir: castleUniforms.uLightDir,
          uFogColor: castleUniforms.uFogColor,
          uFogDensitySq: castleUniforms.uFogDensitySq,
          uHatchMode: { value: 0 },
          uHatchScale: { value: 1 },
          uDotScale: { value: 5.0 },
          uWarmRim: { value: warmRim },
          uRimColor: { value: new THREE.Color(rimColorHex) },
          uSketchBlend: castleUniforms.uSketchBlend,
          uResolution: castleUniforms.uResolution,
          uTime: castleUniforms.uTime,
          uRealmDissolve: { value: 0.0 },
        },
        vertexShader: lotusInstVert,
        fragmentShader: castleArchFrag,
      });
      m.userData.noUv = true;
      return trackMat(m);
    }

    // Merge 6 petals into 1 geometry
    const petalParts = [];
    const _m = new THREE.Matrix4();
    const _q = new THREE.Quaternion();
    const _e = new THREE.Euler();
    const _p = new THREE.Vector3();
    const _s = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const raw = new THREE.ConeGeometry(0.24, 0.44, 4);
      const part = raw.index ? raw.toNonIndexed() : raw.clone();
      raw.dispose();
      _p.set(Math.cos(ang) * 0.22, 0.14, Math.sin(ang) * 0.22);
      _e.set(Math.sin(ang) * 0.65, 0, -Math.cos(ang) * 0.65);
      _q.setFromEuler(_e);
      _m.compose(_p, _q, _s);
      part.applyMatrix4(_m);
      petalParts.push(part);
    }
    const mergedPetalGeo = mergeGeometries(petalParts, false);
    for (let i = 0; i < petalParts.length; i++) petalParts[i].dispose();

    function buildPetalInstancedMesh(specs, baseHex, warmRim, rimColorHex) {
      if (specs.length === 0) return null;
      const geo = mergedPetalGeo.clone();
      const phases = new Float32Array(specs.length);
      for (let i = 0; i < specs.length; i++) phases[i] = specs[i].phase;
      geo.setAttribute('aLotusPhase', new THREE.InstancedBufferAttribute(phases, 1));
      const mesh = new THREE.InstancedMesh(
        geo,
        makeInstancedLotusArchMat(baseHex, warmRim, rimColorHex),
        specs.length
      );
      const dummy = new THREE.Object3D();
      for (let i = 0; i < specs.length; i++) {
        dummy.position.set(specs[i].x, specs[i].y, specs[i].z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(specs[i].scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
      wingGroup.add(mesh);
      return mesh;
    }

    buildPetalInstancedMesh(pinkSpecs, 0xf6b8cc, 1.1, 0x5c2238);
    buildPetalInstancedMesh(creamSpecs, 0xfff4e0, 1.0, 0x4a3820);
    mergedPetalGeo.dispose();

    // Shared phase array for all lotuses (cores + glows)
    const allPhases = new Float32Array(lotusSpecs.length);
    const glowColors = new Float32Array(lotusSpecs.length * 4);
    const dummy = new THREE.Object3D();

    const coreGeo = new THREE.OctahedronGeometry(0.16, 0).translate(0, 0.18, 0);
    const glowGeo = new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2).translate(0, 0.04, 0);

    for (let i = 0; i < lotusSpecs.length; i++) {
      const sp = lotusSpecs[i];
      allPhases[i] = sp.phase;
      if (sp.pink) {
        // Blush glow: 0xf4b2c6, alpha 0.34
        glowColors[i * 4] = 0xf4 / 255;
        glowColors[i * 4 + 1] = 0xb2 / 255;
        glowColors[i * 4 + 2] = 0xc6 / 255;
        glowColors[i * 4 + 3] = 0.34;
      } else {
        // Emerald glow: 0x48e8a8, alpha 0.36
        glowColors[i * 4] = 0x48 / 255;
        glowColors[i * 4 + 1] = 0xe8 / 255;
        glowColors[i * 4 + 2] = 0xa8 / 255;
        glowColors[i * 4 + 3] = 0.36;
      }
    }

    coreGeo.setAttribute('aLotusPhase', new THREE.InstancedBufferAttribute(allPhases, 1));
    const coreMesh = new THREE.InstancedMesh(
      coreGeo,
      makeInstancedLotusArchMat(0xffdf8e, 1.3, 0x6b3a0c),
      lotusSpecs.length
    );

    glowGeo.setAttribute('aLotusPhase', new THREE.InstancedBufferAttribute(allPhases, 1));
    glowGeo.setAttribute('aGlowColor', new THREE.InstancedBufferAttribute(glowColors, 4));
    const glowMat = trackMat(new THREE.ShaderMaterial({
      uniforms: {
        uTime: castleUniforms.uTime,
        uSketchBlend: castleUniforms.uSketchBlend,
      },
      vertexShader: `
        attribute float aLotusPhase;
        attribute vec4 aGlowColor;
        uniform float uTime;
        varying vec2 vUv;
        varying vec4 vGlowColor;
        void main() {
          vUv = uv;
          vGlowColor = aGlowColor;
          vec4 instPos = instanceMatrix * vec4(position, 1.0);
          instPos.y += sin(uTime * 1.3 + aLotusPhase) * 0.045;
          gl_Position = projectionMatrix * modelViewMatrix * instPos;
        }
      `,
      fragmentShader: `
        uniform float uSketchBlend;
        varying vec2 vUv;
        varying vec4 vGlowColor;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;
          float fade = 1.0 - uSketchBlend;
          if (fade < 0.01) discard;
          float a = pow(1.0 - r, 2.2) * vGlowColor.a * fade;
          gl_FragColor = vec4(vGlowColor.rgb, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }));
    const glowMesh = new THREE.InstancedMesh(glowGeo, glowMat, lotusSpecs.length);

    for (let i = 0; i < lotusSpecs.length; i++) {
      dummy.position.set(lotusSpecs[i].x, lotusSpecs[i].y, lotusSpecs[i].z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(lotusSpecs[i].scale);
      dummy.updateMatrix();
      coreMesh.setMatrixAt(i, dummy.matrix);
      glowMesh.setMatrixAt(i, dummy.matrix);
    }
    coreMesh.instanceMatrix.needsUpdate = true;
    glowMesh.instanceMatrix.needsUpdate = true;
    coreMesh.frustumCulled = false;
    glowMesh.frustumCulled = false;
    wingGroup.add(coreMesh, glowMesh);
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
  const rimNorth = makeScaledBox(rimSpan + rimThick, rimH, rimThick, matDarkWood);
  rimNorth.position.set(0, 0.06, -rimSpan * 0.5);
  const rimSouth = makeScaledBox(rimSpan + rimThick, rimH, rimThick, matDarkWood);
  rimSouth.position.set(0, 0.06, rimSpan * 0.5);
  const rimWest = makeScaledBox(rimThick, rimH, rimSpan, matDarkWood);
  rimWest.position.set(-rimSpan * 0.5, 0.06, 0);
  const rimEast = makeScaledBox(rimThick, rimH, rimSpan, matDarkWood);
  rimEast.position.set(rimSpan * 0.5, 0.06, 0);
  trapdoorGroup.add(rimNorth, rimSouth, rimWest, rimEast);

  // Deep glowing abyss well plane sitting cleanly over the asphalt inside the frame!
  const trapdoorVoidMat = trackMat(new THREE.ShaderMaterial({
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
  }));
  const trapdoorVoid = makeUnitPlane(rimSpan - 0.35, rimSpan - 0.35, trapdoorVoidMat);
  trapdoorVoid.rotation.x = -Math.PI / 2;
  trapdoorVoid.position.y = 0.02;
  trapdoorGroup.add(trapdoorVoid);

  // Twin-leaf wooden sliding shoji trapdoor panels that slide apart left & right!
  const tdLeafW = (rimSpan - 0.4) * 0.5;
  const tdLeafD = rimSpan - 0.4;

  function makeTrapdoorLeaf() {
    const leaf = new THREE.Group();
    const base = makeScaledBox(tdLeafW, 0.10, tdLeafD, matDarkWood);
    const face = makeUnitPlane(tdLeafW - 0.16, tdLeafD - 0.16, getShojiMat(0));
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
  const trapdoorWaveMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xffb84d,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  }));
  const trapdoorWave = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.25, 4), trapdoorWaveMat);
  trapdoorWave.rotation.x = -Math.PI / 2;
  trapdoorWave.rotation.z = Math.PI / 4;
  trapdoorWave.position.y = 0.04;
  trapdoorGroup.add(trapdoorWave);

  // Secondary staggered Biwa resonance ring (second pluck echo as doors part!)
  const trapdoorWave2Mat = trackMat(trapdoorWaveMat.clone());
  trapdoorWave2Mat.color.setHex(0xd94832);
  const trapdoorWave2 = new THREE.Mesh(new THREE.RingGeometry(2.8, 3.3, 4), trapdoorWave2Mat);
  trapdoorWave2.rotation.x = -Math.PI / 2;
  trapdoorWave2.rotation.z = Math.PI / 4;
  trapdoorWave2.position.y = 0.045;
  trapdoorGroup.add(trapdoorWave2);

  const trapdoorGlow = makeUnitPlane(11.5, 11.5, matAmberGlow);
  trapdoorGlow.rotation.x = -Math.PI / 2;
  trapdoorGlow.position.y = 0.08;
  trapdoorGroup.add(trapdoorGlow);

  descentShaftGroup.add(trapdoorGroup);

  const shaftRadius = 6.8;

  // Stop shaft rings above y = -101 so the lower shoji walls pass cleanly above the camera
  // before descent ends at y = -113.15 (zero sudden wall pop-out on handoff).
  for (let sy = -5; sy >= -101; sy -= 7.2) {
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

      const sPanel = makeUnitPlane(
        11.4,
        5.4,
        getShojiMat((ringIdx + side) % 2 === 0 ? 0 : 4)
      );
      panelGroup.add(sPanel);

      const balcony = makeScaledBox(12.2, 0.45, 1.4, matCedarBeam);
      balcony.position.set(0, -2.9, 0.65);
      panelGroup.add(balcony);

      descentShaftGroup.add(panelGroup);
    }

    if (ringIdx % 2 === 0 && sy > -96) {
      const beam = makeScaledBox(13.6, 0.35, 0.45, matCrimsonLacquer);
      beam.position.set(0, sy + 2.6, -43.0 + (ringIdx % 4 === 0 ? 4.4 : -4.4));
      descentShaftGroup.add(beam);
    }
  }

  runSafeMerge(descentShaftGroup);
  descentShaftGroup.updateMatrixWorld(true);
  descentShaftGroup.matrixAutoUpdate = false;

  // ---------------------------------------------------------------------------
  // 5. FOUR DISTINCT CASTLE WINGS + AKAZA'S FINAL ARENA
  // ---------------------------------------------------------------------------

  // === WING I (INTRO + SECTION A: Q1–Q8) - VERMILION DRUM BRIDGE ===
  (function buildWingA() {
    const wing = new THREE.Group();
    wing.name = 'castle_wingA';
    realmGroups.A = wing;
    wing.position.set(0, -115, -43);

    const length = 100;
    const width = 7.8;
    const deckLen = length + 8;
    const deckCenterZ = -length * 0.5;

    const deckBase = makeScaledBox(width + 0.8, 0.62, deckLen, matDarkWood);
    deckBase.position.set(0, -0.31, deckCenterZ);
    wing.add(deckBase);

    const tatamiTop = new THREE.Mesh(
      makeScaledPlaneGeo(width - 0.6, deckLen - 0.6, 2, 24),
      matTatami
    );
    tatamiTop.rotation.x = -Math.PI / 2;
    tatamiTop.position.set(0, 0.015, deckCenterZ);
    wing.add(tatamiTop);

    [-width * 0.5, width * 0.5].forEach((rx) => {
      const topRail = makeScaledBox(0.22, 0.16, deckLen, matCrimsonLacquer);
      topRail.position.set(rx, 1.02, deckCenterZ);
      wing.add(topRail);

      const midRail = makeScaledBox(0.14, 0.12, deckLen, matCedarBeam);
      midRail.position.set(rx, 0.54, deckCenterZ);
      wing.add(midRail);
    });

    for (let i = 0; i <= 8; i++) {
      const lz = -i * 12.5;
      [-width * 0.5, width * 0.5].forEach((rx, sIdx) => {
        const post = makeScaledBox(0.28, 1.32, 0.28, matCrimsonLacquer);
        post.position.set(rx, 0.64, lz);
        wing.add(post);

        const cap = addCastleEdges(new THREE.Mesh(UNIT_GIBOSHI_GEO, matGoldLeaf), 30);
        cap.position.set(rx, 1.46, lz);
        wing.add(cap);

        if ((i + sIdx) % 2 === 1) {
          const lan = createCastleLantern(i % 3 === 0 ? 'crimson' : 'amber', 0.88);
          lan.position.set(rx, 2.02, lz);
          wing.add(lan);
        }
      });

      if (i % 2 === 0 && i > 0) {
        const torii = createVermilionToriiGate(width + 1.2, 8.2, true);
        torii.position.set(0, 0, lz);
        wing.add(torii);

        addHangingBannerToWing(wing, new THREE.Vector3(-width * 0.5 - 1.05, -115 + 6.8, -43 + lz), 0, matBannerWashi, 1.0, 2.5);
        addHangingBannerToWing(wing, new THREE.Vector3(width * 0.5 + 1.05, -115 + 6.8, -43 + lz), 0, matBannerCrimson, 1.0, 2.5);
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
    runSafeMerge(wing, {
      getBucket: (_obj, pos) => `z_${Math.floor(pos.z / 35)}`,
    });

    // Character cutouts standing on the Wing I tatami floor: Left -> Right -> Left
    const wingACharacters = [
      { name: 'tanjiro', side: -1, x: -2.25, z: -19, h: 2.45, aspect: 687 / 977, rotY: 0.28 },
      { name: 'inosuke', side: 1,  x: 2.25,  z: -43, h: 2.85, aspect: 562 / 934, rotY: -0.28 },
      { name: 'zenitsu', side: -1, x: -2.25, z: -68, h: 3.15, aspect: 491 / 1020, rotY: 0.28 },
    ];

    wingACharacters.forEach((ch) => {
      const w = ch.h * ch.aspect;
      const mat = makeCastleCutoutMat(null, ch.side);
      const cutout = makeUnitPlane(w, ch.h, mat);
      cutout.position.set(ch.x, 0.015 + ch.h * 0.5, ch.z);
      cutout.rotation.y = ch.rotY;
      cutout.visible = false;
      wing.add(cutout);

      loadCharacterTex(ch.name, (tex) => {
        mat.uniforms.uMap.value = tex;
        cutout.visible = true;
        triggerCutoutFade(mat);
      });

      const shadow = makeUnitPlane(Math.max(1.35, w * 0.92), 1.05, contactShadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(ch.x, 0.026, ch.z);
      wing.add(shadow);
    });

    bindRealmDissolve(wing, 'A');
    wing.updateMatrixWorld(true);
    wing.matrixAutoUpdate = false;
    builtWings.A = true;
  })();

  // === WING II (SECTION B: Q9–Q12) - ARCHITECTURAL SKETCH MAP WORLD (IMAGE 1!) ===
  // Entered via "Take On Me" real-time rotoscope transition! Dense Escher architectural wireframe
  // stacks on left, right, above, and below + drafting-paper map walkway + rose horizon energy streak!
  wingBuilders.B = function buildWingB_SketchMapWorld() {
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
    const deckBase = makeScaledBox(width + 0.5, 0.48, deckLen, matWashiPlaster);
    deckBase.position.set(0, -0.24, deckCenterZ);
    wing.add(deckBase);

    const mapTop = new THREE.Mesh(
      makeScaledPlaneGeo(width - 0.3, deckLen - 0.4, 2, 16),
      getMatSketchDeck()
    );
    mapTop.rotation.x = -Math.PI / 2;
    mapTop.position.set(0, 0.02, deckCenterZ);
    wing.add(mapTop);

    // Crisp architectural handrail lines & projection brackets
    [-width * 0.5, width * 0.5].forEach((rx) => {
      const curb = makeScaledBox(0.24, 0.24, deckLen, matWashiPlaster);
      curb.position.set(rx, 0.12, deckCenterZ);
      wing.add(curb);
      const rail = makeScaledBox(0.12 * 0.55, 0.85 * 0.18, deckLen, matWashiPlaster);
      rail.position.set(rx, 0.55, deckCenterZ);
      wing.add(rail);
    });

    // Dense Escher-style Infinity Castle Wireframe Stack Canyon (Image 1!)
    // Packed multi-tiered architectural blocks on BOTH sides, OVERHEAD inverted, and SIDEWAYS jutting!
    for (let i = 0; i <= 7; i++) {
      const lz = -i * 8.4;

      // Overhead crisp architectural sky-bridges spanning across the canyon!
      if (i % 2 === 1) {
        const skyBridge = makeScaledBox(26, 0.8, 2.6, matWashiPlaster);
        skyBridge.position.set(0, 8.2 + (i % 3) * 2.2, lz);
        wing.add(skyBridge);

        // Bridge balustrade slats
        [-1.15, 1.15].forEach((bz) => {
          const br = makeScaledBox(26, 0.75, 0.14, matWashiPlaster);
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
    const roseHorizonGlow = makeUnitPlane(34, 6.5, matSketchRoseGlow);
    roseHorizonGlow.position.set(0, 3.2, -length - 12);
    wing.add(roseHorizonGlow);

    // Architectural drafting war-map parapet on the right side of Wing II (clear of the x=3.58 fence, occludes Kiriya's cut-off legs!)
    const kiriyaDeskBody = makeScaledBox(1.85, 1.05, 0.58, matWashiPlaster);
    kiriyaDeskBody.position.set(2.35, 0.525, -26.2);
    kiriyaDeskBody.rotation.y = -0.22;
    wing.add(kiriyaDeskBody);

    const kiriyaDeskTop = makeScaledBox(2.0, 0.09, 0.72, matWashiPlaster);
    kiriyaDeskTop.position.set(2.35, 1.08, -26.2);
    kiriyaDeskTop.rotation.y = -0.22;
    wing.add(kiriyaDeskTop);

    // 1. Wing B Entrance (Architectural Sketch Shoji Doors - static frame merges into Wing B!)
    createSlidingPortalGate(wing, new THREE.Vector3(24.0, -100.0, -162.0), Math.PI / 2, {
      width: 8.0,
      height: 7.4,
      frameMat: matWashiPlaster,
      lintelMat: matDarkWood,
      doorFaceMat: getShojiMat(1),
      seamGlowMat: matSketchRoseGlow,
      openDist: 24,
      fullOpenDist: 10,
      wingTags: ['B'],
    });

    castleRoot.add(wing);
    runSafeMerge(wing, {
      getBucket: (_obj, pos) => `x_${Math.floor(pos.x / 35)}`,
    });

    // Kiriya Ubuyashiki cutout standing behind the war-map parapet (hidden when currentSketchBlend < 0.82)
    const kiriyaH = 2.05;
    const kiriyaW = kiriyaH * (676 / 968);
    const kiriyaMat = makeSketchCutoutMat(null);
    kiriyaMesh = makeUnitPlane(kiriyaW, kiriyaH, kiriyaMat);
    kiriyaMesh.position.set(2.46, 0.25 + kiriyaH * 0.5, -26.64);
    kiriyaMesh.rotation.y = -0.22;
    kiriyaMesh.visible = false;
    wing.add(kiriyaMesh);

    loadCharacterTex('kiriya', (tex) => {
      kiriyaMat.uniforms.uMap.value = tex;
      kiriyaReady = true;
      kiriyaMesh.visible = currentSketchBlend >= 0.82;
      triggerCutoutFade(kiriyaMat);
    });

    // Static manga-ink Kasugai Crows with Yushiro's talisman tucked into distant upper corners of Wing II
    const crowCutoutMat = makeSketchCutoutMat(null, true);
    const staticCrows = [
      { x: -3.8, y: 6.2, z: -33, w: 2.35, flipX: false, rotY: 0.22,  rotZ: -0.06 },
      { x: 3.9,  y: 6.4, z: -43, w: 2.20, flipX: true,  rotY: -0.22, rotZ: 0.08  },
      { x: -3.7, y: 5.5, z: -48, w: 2.00, flipX: false, rotY: 0.18,  rotZ: -0.05 },
    ];
    staticCrows.forEach((sc) => {
      const h = sc.w / (900 / 559);
      const mesh = makeUnitPlane(sc.flipX ? -sc.w : sc.w, h, crowCutoutMat);
      mesh.position.set(sc.x, sc.y, sc.z);
      mesh.rotation.set(0, sc.rotY, sc.rotZ);
      mesh.visible = false;
      wing.add(mesh);
      crowMeshes.push(mesh);
    });

    loadCharacterTex('kasugai-crow', (tex) => {
      crowCutoutMat.uniforms.uMap.value = tex;
      crowReady = true;
      const show = currentSketchBlend >= 0.82;
      for (let i = 0; i < crowMeshes.length; i++) {
        crowMeshes[i].visible = show;
      }
      triggerCutoutFade(crowCutoutMat);
    });

    wing.visible = visibleWingSet.has('B');
    lastVisMask = -1;
    wing.updateMatrixWorld(true);
    wing.matrixAutoUpdate = false;
  };

  // === WING III (SECTION C: Q13–Q15) - DOMA'S ETERNAL PARADISE LOTUS POND & TEMPLE (IMAGE 3!) ===
  // Low dark-timber stilt boardwalk piers skimming over a glowing bioluminescent emerald lotus pond
  // dotted with lily pads & glowing pink/ivory lotuses, leading straight toward Doma's Twin-Towered Temple!
  wingBuilders.C = function buildWingC_DomaLotusTemple() {
    const wing = new THREE.Group();
    wing.name = 'castle_wingC_doma';
    realmGroups.C = wing;
    // Local origin at Wing C start (104, -130, -138), yaw = PI so local -Z walks along WORLD +Z!
    wing.position.set(104, -130, -138);
    wing.rotation.y = Math.PI;

    const waterY = -0.62; // Relative to -130 -> world y = -130.62

    // 1. Vast Shimmering Bioluminescent Emerald Lotus Pond Water Surface
    const pondMesh = makeUnitPlane(156, 156, getMatLotusPondWater());
    pondMesh.rotation.x = -Math.PI / 2;
    pondMesh.position.set(0, waterY, -54);
    wing.add(pondMesh);

    // 2. Low Dark-Timber Stilt Boardwalk Piers (foreground silhouette of Image 3!)
    const mainPierLen = 62;
    const mainPierW = 5.4;
    const mainPierDeck = makeScaledBox(mainPierW, 0.24, mainPierLen, matPierWood);
    mainPierDeck.position.set(0, -0.02, -mainPierLen * 0.5 + 4);
    wing.add(mainPierDeck);

    // Transverse deck plank strips & dark stilt pilings plunging into the emerald water!
    for (let z = 2; z >= -54; z -= 4.2) {
      const cb = makeScaledBox(mainPierW + 0.4, 0.18, 0.22, matPierWood);
      cb.position.set(0, -0.22, z);
      wing.add(cb);
      [-mainPierW * 0.44, mainPierW * 0.44].forEach((sx) => {
        const stilt = addCastleEdges(new THREE.Mesh(UNIT_STILT_GEO, matPierWood), 30);
        stilt.position.set(sx, -1.25, z);
        wing.add(stilt);
      });

      // Slender wooden pier lantern posts casting warm golden pools onto the emerald pond
      if (Math.round(Math.abs(z)) % 8 === 0) {
        [-1, 1].forEach((side) => {
          const post = makeScaledBox(0.14, 1.9, 0.14, matPierWood);
          post.position.set(side * (mainPierW * 0.52), 0.95, z);
          wing.add(post);

          const lan = createCastleLantern('amber', 0.72);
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
      const deck = makeScaledBox(sp.w, 0.22, sp.d, matPierWood);
      deck.position.set(sp.x, -0.05, sp.z);
      wing.add(deck);

      // Stilts supporting each side pier
      const numStilts = Math.max(2, Math.floor(sp.w / 4.5));
      for (let s = 0; s <= numStilts; s++) {
        const px = sp.x - sp.w * 0.45 + (s / numStilts) * (sp.w * 0.9);
        const st1 = addCastleEdges(new THREE.Mesh(UNIT_STILT_GEO, matPierWood), 30);
        st1.position.set(px, -1.25, sp.z - sp.d * 0.36);
        const st2 = addCastleEdges(new THREE.Mesh(UNIT_STILT_GEO, matPierWood), 30);
        st2.position.set(px, -1.25, sp.z + sp.d * 0.36);
        wing.add(st1, st2);
      }

      // Occasional warm paper pier lantern out on the side walkways
      const lan = createCastleLantern('amber', 0.68);
      lan.position.set(sp.x + (sp.x > 0 ? sp.w * 0.36 : -sp.w * 0.36), 1.65, sp.z);
      const lPost = makeScaledBox(0.12, 1.65, 0.12, matPierWood);
      lPost.position.set(sp.x + (sp.x > 0 ? sp.w * 0.36 : -sp.w * 0.36), 0.8, sp.z);
      wing.add(lPost, lan);
    });

    // 3. Scattered Floating Emerald Lily Pads & Glowing Pink/Ivory Lotus Blossoms!
    const lotusSpecs = [];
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

      const pad = addCastleEdges(new THREE.Mesh(UNIT_LILY_PAD_GEO, matLilyPad), 35);
      pad.position.set(px, waterY + 0.03, pz);
      pad.rotation.y = r3 * Math.PI * 2;
      pad.scale.set(scale, 1, scale);
      wing.add(pad);

      // Add glowing emerald underwater glow pools under select lily clusters
      if (i % 6 === 0) {
        const pool = makeUnitPlane(4.2, 4.2, matEmeraldGlow);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(px, waterY + 0.05, pz);
        wing.add(pool);
      }

      // Collect lotus blossom instances (rendered via 4 GPU-animated InstancedMeshes!)
      if (i % 4 === 0 && Math.abs(px) < 22) {
        lotusSpecs.push({
          x: px,
          y: waterY + 0.04,
          z: pz,
          scale: 0.75 + r3 * 0.6,
          pink: i % 8 === 0,
          phase: r3 * Math.PI * 2,
        });
      }
    }

    // 4. DOMA'S MONUMENTAL TWIN-TOWERED TEMPLE PALACE (OPEN-SKY CENTRAL SANCTUARY FOR SMOOTH TRANSITION!)
    const temple = new THREE.Group();
    temple.position.set(0, waterY + 0.2, -74);

    [-16.5, 16.5].forEach((tx) => {
      const wingTerrace = makeScaledBox(24.0, 2.2, 16, matTempleDarkRoof);
      wingTerrace.position.set(tx, 1.1, 0);
      temple.add(wingTerrace);
    });
    const centerDeck = makeScaledBox(12.6, 2.2, 22, matTempleDarkRoof);
    centerDeck.position.set(0, 1.1, -3.0);
    temple.add(centerDeck);
    const centerCarpet = makeScaledBox(10.8, 0.14, 20, matTempleVermilion);
    centerCarpet.position.set(0, 2.25, -2.5);
    temple.add(centerCarpet);

    const terraceGlowStrip = new THREE.Mesh(UNIT_BOX_GEO, matLanternCore);
    terraceGlowStrip.scale.set(44, 0.55, 0.4);
    terraceGlowStrip.position.set(0, 2.25, 8.05);
    temple.add(terraceGlowStrip);

    // Stepped glowing golden stairs cascading down to the water (open-air walkway, no blocking wall!)
    for (let s = 0; s < 5; s++) {
      const stepMesh = makeScaledBox(8.8, 0.36, 1.2, s % 2 === 0 ? matLanternCore : matGoldLeaf);
      stepMesh.position.set(0, 0.35 + s * 0.28, 9.2 - s * 0.9);
      temple.add(stepMesh);
    }

    // Flanking Vermilion Temple Sanctuary Pillars framing the open-sky ascension courtyard
    [-5.6, 5.6].forEach((px) => {
      const pillar = makeScaledBox(0.95, 13.5, 0.95, matTempleVermilion);
      pillar.position.set(px, 6.75, 2.2);
      temple.add(pillar);
      const cap = makeScaledBox(1.5, 0.55, 1.5, matGoldLeaf);
      cap.position.set(px, 13.7, 2.2);
      temple.add(cap);
    });

    // Intense blazing amber halo radiating from the central stairs & open sanctuary!
    const centerBlaze = makeUnitPlane(24, 16, matAmberGlow);
    centerBlaze.position.set(0, 5.6, 9.2);
    const centerCrimson = makeUnitPlane(30, 18, matCrimsonGlow);
    centerCrimson.position.set(0, 7.2, 8.6);
    temple.add(centerBlaze, centerCrimson);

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

    const linkBase = makeScaledBox(13.2, 2.4, 8.2, matTempleDarkRoof);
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

    // 2. Wing C Entrance (Doma's Midnight Frost-Teal Sliding Doors opening onto the Lotus Pond!)
    createSlidingPortalGate(wing, new THREE.Vector3(104.0, -130.0, -141.0), 0, {
      width: 8.2,
      height: 7.6,
      frameMat: matTempleDarkRoof,
      lintelMat: matTempleEaveIce,
      doorFaceMat: getShojiMat(3),
      seamGlowMat: matEmeraldGlow,
      openDist: 24,
      fullOpenDist: 10,
      wingTags: ['C'],
    });

    // 3. Doma's Temple Central Sanctuary Doors (part wide open so camera glides cleanly inside & rises!)
    createSlidingPortalGate(wing, new THREE.Vector3(104.0, -130.0, -78.5), 0, {
      width: 8.6,
      height: 10.8,
      frameMat: matTempleDarkRoof,
      lintelMat: matTempleVermilion,
      doorFaceMat: getShojiMat(4),
      seamGlowMat: matAmberGlow,
      openDist: 28,
      fullOpenDist: 12,
      wingTags: ['C'],
    });

    castleRoot.add(wing);
    runSafeMerge(wing);

    // Add 4 GPU-animated InstancedMeshes for all floating lotus blossoms
    createInstancedLotuses(wing, lotusSpecs);

    // Shinobu Kocho cutout standing on the boardwalk path leading to Doma's Sanctuary!
    const shinobuH = 2.32;
    const shinobuW = shinobuH * (1100 / 834);
    const shinobuMat = makeDomaCutoutMat(null, 1);
    const shinobuMesh = makeUnitPlane(shinobuW, shinobuH, shinobuMat);
    shinobuMesh.position.set(1.10, 0.10 + shinobuH * 0.5, -20.5);
    shinobuMesh.rotation.y = -0.18;
    shinobuMesh.visible = false;
    wing.add(shinobuMesh);

    loadCharacterTex('shinobu', (tex) => {
      shinobuMat.uniforms.uMap.value = tex;
      shinobuMesh.visible = true;
      triggerCutoutFade(shinobuMat);
    });

    const shinobuShadow = makeUnitPlane(1.75, 1.10, contactShadowMat);
    shinobuShadow.rotation.x = -Math.PI / 2;
    shinobuShadow.position.set(1.48, 0.112, -20.42);
    wing.add(shinobuShadow);

    // Doma standing dead-center on the vermilion sanctuary carpet just behind the parting sliding doors
    const domaH = 3.45;
    const domaW = domaH * (705 / 1023);
    const domaFloorY = waterY + 0.2 + 2.25 + 0.07; // Top of centerCarpet (y = 1.90)
    const domaMat = makeCastleCutoutMat(null, 0);
    const domaMesh = makeUnitPlane(domaW, domaH, domaMat);
    domaMesh.position.set(0, domaFloorY + domaH * 0.5, -69.5);
    domaMesh.visible = false;
    wing.add(domaMesh);

    loadCharacterTex('doma', (tex) => {
      domaMat.uniforms.uMap.value = tex;
      domaMesh.visible = true;
      triggerCutoutFade(domaMat);
    });

    const domaShadow = makeUnitPlane(2.1, 1.3, contactShadowMat);
    domaShadow.rotation.x = -Math.PI / 2;
    domaShadow.position.set(0, domaFloorY + 0.015, -69.5);
    wing.add(domaShadow);

    wing.visible = visibleWingSet.has('C');
    lastVisMask = -1;
    wing.updateMatrixWorld(true);
    wing.matrixAutoUpdate = false;
  };

  // === WING IV (SECTION D: Q16–Q21) - GOLD-LEAF BYOBU & SAKURA SANCTUARY HALL ===
  wingBuilders.D = function buildWingD() {
    const wing = new THREE.Group();
    wing.name = 'castle_wingD';
    realmGroups.D = wing;
    wing.position.set(82, -104, -66);
    wing.rotation.y = Math.PI / 2;

    const length = 72;
    const width = 8.4;
    const deckLen = length + 8;
    const deckCenterZ = -length * 0.5;

    const deckBase = makeScaledBox(width + 1.0, 0.60, deckLen, matDarkWood);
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
      const curb = makeScaledBox(0.32, 0.28, deckLen, matDarkWood);
      curb.position.set(rx, 0.14, deckCenterZ);
      wing.add(curb);
      const goldTrim = makeScaledBox(0.14, 0.10, deckLen, matGoldLeaf);
      goldTrim.position.set(rx, 0.32, deckCenterZ);
      wing.add(goldTrim);
    });

    const wingFusumaMat = getMatFusuma();
    const wingByobuMat = getMatByobuWave();
    const wingBannerSakuraMat = getMatBannerSakura();

    for (let i = 0; i <= 6; i++) {
      const lz = -i * 12;
      [-width * 0.44, width * 0.44].forEach((ax) => {
        const andon = createFloorAndon(1.0);
        andon.position.set(ax, 0, lz);
        wing.add(andon);
      });

      if (i % 2 === 0 && i < 6) {
        [-width * 0.54, width * 0.54].forEach((px) => {
          const p = makeScaledBox(0.40, 8.0, 0.40, matDarkWood);
          p.position.set(px, 4.0, lz);
          wing.add(p);
        });
        const lintel = makeScaledBox(width + 2.8, 0.48, 0.52, matCedarBeam);
        lintel.position.set(0, 7.8, lz);
        wing.add(lintel);
        const goldBar = makeScaledBox(width + 3.2, 0.18, 0.62, matGoldLeaf);
        goldBar.position.set(0, 8.12, lz);
        wing.add(goldBar);

        const worldX = 82 + lz;
        addHangingBannerToWing(wing, new THREE.Vector3(worldX, -104 + 7.55, -66 - 2.2), Math.PI / 2, wingBannerSakuraMat, 0.95, 2.0);
        addHangingBannerToWing(wing, new THREE.Vector3(worldX, -104 + 7.55, -66 + 2.2), Math.PI / 2, matBannerWashi, 0.95, 2.0);
      }

      if (i < 6) {
        const midZ = lz - 6.0;
        [-1, 1].forEach((side) => {
          const screenGroup = new THREE.Group();
          screenGroup.position.set(side * (width * 0.5 + 1.5), 2.2, midZ);
          screenGroup.rotation.y = side * (i % 2 === 0 ? 0.16 : -0.16);

          const frame = makeScaledBox(0.24, 4.4, 7.6, matDarkWood);
          screenGroup.add(frame);

          const mural = makeUnitPlane(
            7.2,
            4.0,
            (i + (side > 0 ? 1 : 0)) % 2 === 0 ? wingByobuMat : wingFusumaMat
          );
          mural.position.x = side > 0 ? -0.15 : 0.15;
          mural.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
          screenGroup.add(mural);

          const glow = makeUnitPlane(8.2, 5.2, side > 0 ? matAmberGlow : matBlushGlow);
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
          const hangLan = createCastleLantern('amber', 1.05);
          hangLan.position.set(0, 6.8, midZ);
          wing.add(hangLan);
        }
      }
    }

    // Low dark-wood & gold-trimmed seated Biwa dais for Nakime just before the final sliding door (z = -78)
    const nakimeDais = makeScaledBox(2.3, 0.14, 1.5, matDarkWood);
    nakimeDais.position.set(0, 0.086, -73.5);
    wing.add(nakimeDais);
    const nakimeDaisTrim = makeScaledBox(2.42, 0.04, 1.62, matGoldLeaf);
    nakimeDaisTrim.position.set(0, 0.16, -73.5);
    wing.add(nakimeDaisTrim);

    // 4. Wing D Entrance (Gold-Leaf Painted Fusuma Doors welcoming you into the Byobu Sanctuary!)
    createSlidingPortalGate(wing, new THREE.Vector3(85.5, -104.0, -66.0), Math.PI / 2, {
      width: 8.8,
      height: 7.8,
      frameMat: matDarkWood,
      lintelMat: matGoldLeaf,
      doorFaceMat: wingFusumaMat,
      seamGlowMat: matAmberGlow,
      openDist: 24,
      fullOpenDist: 9,
      wingTags: ['D'],
    });

    // 5. Wing D Exit -> Akaza's Arena (Ceremonial Crimson & Gold Fusuma Doors parting to unveil the Compass Arena!)
    createSlidingPortalGate(wing, new THREE.Vector3(4.0, -104.0, -66.0), Math.PI / 2, {
      width: 9.0,
      height: 7.8,
      frameMat: matAkazaTimber,
      lintelMat: matCrimsonLacquer,
      doorFaceMat: wingByobuMat,
      seamGlowMat: matIceCyanGlow,
      openDist: 15,
      fullOpenDist: 5,
      wingTags: ['D'],
    });

    castleRoot.add(wing);
    runSafeMerge(wing, {
      getBucket: (_obj, pos) => `x_${Math.floor(pos.x / 35)}`,
    });

    // Nakime seated dead-center just before the Wing IV -> Submit final sliding door (transitions to open eye on approach!)
    const nakimeH = 2.08;
    const nakimeW = nakimeH * (820 / 980);
    const nakimeMat = makeNakimeCutoutMat(null, null);
    const nakimeMesh = makeUnitPlane(nakimeW, nakimeH, nakimeMat);
    nakimeMesh.position.set(0, 0.18 + nakimeH * 0.5, -73.5);
    nakimeMesh.visible = false;
    wing.add(nakimeMesh);

    loadCharacterTex('nakime-closed', (tex) => {
      nakimeMat.uniforms.uMapClosed.value = tex;
      if (!nakimeMat.uniforms.uMapOpen.value) nakimeMat.uniforms.uMapOpen.value = tex;
      nakimeMesh.visible = true;
      triggerCutoutFade(nakimeMat);
    });
    loadCharacterTex('nakime-open', (tex) => {
      nakimeMat.uniforms.uMapOpen.value = tex;
      if (!nakimeMat.uniforms.uMapClosed.value) nakimeMat.uniforms.uMapClosed.value = tex;
      nakimeMesh.visible = true;
      triggerCutoutFade(nakimeMat);
    });

    const nakimeShadow = makeUnitPlane(2.0, 1.25, contactShadowMat);
    nakimeShadow.rotation.x = -Math.PI / 2;
    nakimeShadow.position.set(0, 0.188, -73.5);
    wing.add(nakimeShadow);

    wing.visible = visibleWingSet.has('D');
    lastVisMask = -1;
    wing.updateMatrixWorld(true);
    wing.matrixAutoUpdate = false;
  };

  // === FINAL CHAMBER - AKAZA'S BATTLE ARENA (IMAGE 2!) ===
  wingBuilders.submit = function buildAkazaBattleArena() {
    const arenaGroup = new THREE.Group();
    arenaGroup.name = 'castle_akaza_arena';
    realmGroups.submit = arenaGroup;
    arenaGroup.position.set(-28, -96, -66);

    // 1. Open-Air Dark-Timber Battle Stage Platform (18 × 16)
    const stageW = 18;
    const stageD = 16;
    const stageFloor = makeScaledBox(stageW, 1.1, stageD, matAkazaTimber);
    stageFloor.position.y = -0.55;
    arenaGroup.add(stageFloor);

    // Dark midnight-indigo charred tatami battle deck inset (high contrast for electric-cyan Compass Needle!)
    const stageDeck = new THREE.Mesh(makeScaledPlaneGeo(stageW - 1.4, stageD - 1.4, 4, 4), getMatAkazaFloor());
    stageDeck.rotation.x = -Math.PI / 2;
    stageDeck.position.y = 0.02;
    arenaGroup.add(stageDeck);

    // Glowing Electric-Cyan 12-Point Snowflake Compass Needle (破壊殺・羅針) Mandala on the Arena Floor!
    akazaCompassRing = makeUnitPlane(13.5, 13.5, getMatAkazaCompass());
    akazaCompassRing.rotation.x = -Math.PI / 2;
    akazaCompassRing.position.set(-28, -96 + 0.06, -66);
    akazaCompassRing.userData.dynamic = true;
    akazaCompassRing.visible = visibleWingSet.has('submit');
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
    [
      [-stageW * 0.45, -stageD * 0.44],
      [stageW * 0.45, -stageD * 0.44],
      [-stageW * 0.45, stageD * 0.44],
      [stageW * 0.45, stageD * 0.44],
    ].forEach(([cx, cz]) => {
      const col = makeScaledBox(0.95, colH, 0.95, matAkazaTimber);
      col.position.set(cx, colH * 0.5, cz);
      arenaGroup.add(col);
    });

    // Heavy coffered ceiling apron & massive overhanging multi-tiered wooden upper tower crown (Image 2 top tower!)
    const ceilingApron = makeScaledBox(stageW + 2.4, 1.3, stageD + 2.4, matAkazaTimber);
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
      const hangL = createCastleLantern('amber', 1.15);
      hangL.position.set(-2.5, colH - 1.1, lz);
      arenaGroup.add(hangL);
    });
    [-1.4, 1.4].forEach((lz) => {
      const centerL = createCastleLantern('amber', 0.72);
      centerL.position.set(0.4, colH - 1.35, lz);
      arenaGroup.add(centerL);
    });

    // Subtle smoky glacial-blue mist halo behind Akaza inside the open-air wooden frame!
    const arenaBackMist = makeUnitPlane(14.5, 9.5, matIceCyanGlow);
    arenaBackMist.position.set(-6.2, 4.4, 0);
    arenaBackMist.rotation.y = Math.PI / 2;
    arenaGroup.add(arenaBackMist);

    // Dual ascending ceremonial wooden staircases connecting Wing D's exit cleanly up to Akaza's eastern edge
    [-1, 1].forEach((side) => {
      const stair = createFloatingStaircase(13.8, 2.8, 12, 7.8, matCrimsonLacquer);
      stair.position.set(23.0, -7.8, side * 4.8);
      stair.rotation.y = Math.PI / 2;
      arenaGroup.add(stair);
    });

    // 4. PANORAMIC FIRE-ABOVE / GLACIAL-BLUE-BELOW CHASM TOWERS BEHIND THE ARENA (IMAGE 2 BACKDROP!)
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
      const cascade = makeUnitPlane(14, 28, matIceCyanGlow);
      cascade.position.set(-29, -3.5, mz);
      cascade.rotation.y = Math.PI / 2;
      arenaGroup.add(cascade);
    });

    // Fiery Upper Haze Glow Band framing the top of Akaza's Arena
    [-14, 14].forEach((mz) => {
      const fireHaze = makeUnitPlane(24, 16, matAmberGlow);
      fireHaze.position.set(-32, 13.5, mz);
      fireHaze.rotation.y = Math.PI / 2;
      arenaGroup.add(fireHaze);
    });

    castleRoot.add(arenaGroup);
    runSafeMerge(arenaGroup);

    // Akaza standing dead-center on his glowing 12-Point Snowflake Compass Needle (破壊殺・羅針)!
    const akazaH = 4.25;
    const akazaW = akazaH * (448 / 823);
    const akazaMat = makeAkazaCutoutMat(null);
    const akazaMesh = makeUnitPlane(akazaW, akazaH, akazaMat);
    // Compass sits at y = 0.06; rotate +PI/2 so Akaza faces +X toward the approaching camera!
    akazaMesh.position.set(0, 0.06 + akazaH * 0.5, 0);
    akazaMesh.rotation.y = Math.PI / 2;
    akazaMesh.visible = false;
    arenaGroup.add(akazaMesh);

    loadCharacterTex('akaza', (tex) => {
      akazaMat.uniforms.uMap.value = tex;
      akazaMesh.visible = true;
      triggerCutoutFade(akazaMat);
    });

    const akazaShadow = makeUnitPlane(2.85, 1.75, contactShadowMat);
    akazaShadow.rotation.x = -Math.PI / 2;
    akazaShadow.position.set(0, 0.075, 0);
    arenaGroup.add(akazaShadow);

    arenaGroup.visible = visibleWingSet.has('submit');
    lastVisMask = -1;
    arenaGroup.updateMatrixWorld(true);
    arenaGroup.matrixAutoUpdate = false;
  };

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
    runSafeMerge(atriumGroup);
    atriumGroup.traverse((obj) => {
      if (obj.isMesh && (obj.material === matAmberGlow || obj.material === matCrimsonGlow)) {
        atriumGlowMeshes.push(obj);
      }
    });
    bindRealmDissolve(atriumGroup, 'atrium');
    atriumGroup.updateMatrixWorld(true);
    atriumGroup.matrixAutoUpdate = false;
    builtWings.atrium = true;
  })();

  function ensureWingBuilt(wingId) {
    if (isDisposed()) return;
    if (builtWings[wingId]) return;
    const builder = wingBuilders[wingId];
    if (!builder) return;
    builtWings[wingId] = true;
    const idx = pendingWings.indexOf(wingId);
    if (idx !== -1) pendingWings.splice(idx, 1);
    builder();
    if (realmGroups[wingId]) {
      bindRealmDissolve(realmGroups[wingId], wingId);
      realmGroups[wingId].visible = realmFadeProgress[wingId] > 0.001;
    }
  }

  function cancelPendingWingSchedule() {
    if (wingQueueHandle == null) return;
    if (wingQueueIsRic && typeof window !== 'undefined' && typeof window.cancelIdleCallback === 'function') {
      window.cancelIdleCallback(wingQueueHandle);
    } else if (typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(wingQueueHandle);
    }
    wingQueueHandle = null;
  }

  function scheduleNextWingBuild() {
    if (isDisposed() || pendingWings.length === 0 || wingQueueHandle != null) return;
    const step = () => {
      wingQueueHandle = null;
      if (isDisposed()) return;
      while (pendingWings.length > 0) {
        const nextId = pendingWings.shift();
        if (!builtWings[nextId]) {
          ensureWingBuilt(nextId);
          break;
        }
      }
      if (pendingWings.length > 0) {
        scheduleNextWingBuild();
      }
    };
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      wingQueueIsRic = true;
      wingQueueHandle = window.requestIdleCallback(step, { timeout: 350 });
    } else if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      wingQueueIsRic = false;
      wingQueueHandle = window.requestAnimationFrame(step);
    }
  }

  // ---------------------------------------------------------------------------
  // 6. WING-THEMED 3D STACKED MANGA SECTION GATES (45° HALFTONE DISSOLVE!)
  // ---------------------------------------------------------------------------
  function makeCastleHalftoneMat(tex, opacityMult = 1.0, dotSize = 5.6) {
    return trackMat(new THREE.ShaderMaterial({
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
    }));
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
    const sx = w / 1200;
    const sy = h / 440;
    const bx = Math.round(58 * sx);
    const by = Math.round(48 * sy);
    const bw = w - bx * 2;
    const bh = h - by * 2;
    const theme = GATE_THEMES[meta.id] || GATE_THEMES.submit;

    if (layer !== 'front') {
      ctx.fillStyle = layer === 'accent' ? `#${theme.accentHex.toString(16).padStart(6, '0')}` : '#080305';
      ctx.fillRect(bx, by, bw, bh);
      return;
    }

    ctx.fillStyle = theme.bg;
    ctx.fillRect(bx, by, bw, bh);

    ctx.lineWidth = Math.max(1, Math.round(10 * sx));
    ctx.strokeStyle = theme.border;
    ctx.strokeRect(bx, by, bw, bh);

    const ix = Math.round(76 * sx);
    const iy = Math.round(66 * sy);
    ctx.lineWidth = Math.max(1, Math.round(3 * sx));
    ctx.strokeStyle = theme.inner;
    ctx.strokeRect(ix, iy, w - ix * 2, h - iy * 2);

    const hx = Math.round(98 * sx);
    const hy = Math.round(120 * sy);
    const hs = Math.round(88 * sx);
    ctx.fillStyle = theme.hankoBg;
    ctx.fillRect(hx, hy, hs, hs);
    ctx.lineWidth = Math.max(1, Math.round(4 * sx));
    ctx.strokeStyle = theme.border;
    ctx.strokeRect(hx, hy, hs, hs);
    ctx.fillStyle = theme.hankoFg;
    ctx.font = `700 ${Math.round(52 * sx)}px serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.kanji, hx + hs * 0.5, hy + hs * 0.5 + 1);

    const textCenterX = cx + Math.round(44 * sx);
    const maxTextW = w - Math.round(340 * sx);

    ctx.font = `700 ${Math.round(24 * sx)}px ${monoFont}`;
    ctx.fillStyle = theme.eyebrow;
    ctx.textAlign = 'center';
    ctx.fillText(`${meta.code} // ${meta.corridorName}`, textCenterX, Math.round(128 * sy), maxTextW);

    ctx.font = `900 ${Math.round(56 * sx)}px ${displayFont}`;
    ctx.fillStyle = theme.title;
    ctx.fillText(meta.title.toUpperCase(), textCenterX, Math.round(218 * sy), maxTextW);

    ctx.font = `700 ${Math.round(22 * sx)}px ${monoFont}`;
    ctx.fillStyle = theme.sub;
    ctx.fillText(meta.subtitle.toUpperCase(), textCenterX, Math.round(302 * sy), maxTextW);
  }

  const sectionGates = [];
  const SECTION_GATE_W = 768;
  const SECTION_GATE_H = 280;
  const SECTION_GATE_BOUNDS = [37 / 768, 31 / 280, (768 - 37) / 768, (280 - 31) / 280];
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
    const texFront = trackProcTex(
      createCanvasTex(SECTION_GATE_W, SECTION_GATE_H, (c, w, h) => drawSectionGateTex(c, w, h, 'front', meta))
    );
    texFront.anisotropy = 1;

    const matFront = makeCastleHalftoneMat(texFront, 1.0, 5.6);
    const matMid = makeSolidHalftoneMat
      ? trackMat(makeSolidHalftoneMat(theme.accentHex, 0.95, 6.0, SECTION_GATE_BOUNDS))
      : makeCastleHalftoneMat(
          trackProcTex(createCanvasTex(SECTION_GATE_W, SECTION_GATE_H, (c, w, h) => drawSectionGateTex(c, w, h, 'accent', meta))),
          0.95,
          6.0
        );
    const matBack = makeSolidHalftoneMat
      ? trackMat(makeSolidHalftoneMat(0x080305, 0.92, 6.4, SECTION_GATE_BOUNDS))
      : makeCastleHalftoneMat(
          trackProcTex(createCanvasTex(SECTION_GATE_W, SECTION_GATE_H, (c, w, h) => drawSectionGateTex(c, w, h, 'shadow', meta))),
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
    group.visible = false;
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
    if (isDisposed()) return;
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
  // 7. ADAPTIVE DRIFTING PARTICLES (GPU-Simulated Embers -> Graphite Flecks -> Lotus Frost -> Ice Sparks!)
  // ---------------------------------------------------------------------------
  const EMBER_COUNT = perfTier && perfTier.emberCount ? perfTier.emberCount : 240;
  const emberShape = new THREE.Shape();
  emberShape.moveTo(0, 0.085);
  emberShape.lineTo(0.055, 0);
  emberShape.lineTo(0, -0.085);
  emberShape.lineTo(-0.055, 0);
  emberShape.closePath();

  const emberGeo = new THREE.ShapeGeometry(emberShape, 1);
  const emberOffsets = new Float32Array(EMBER_COUNT * 3);
  const emberVelPhase = new Float32Array(EMBER_COUNT * 4);
  const emberRotScale = new Float32Array(EMBER_COUNT * 4);

  for (let i = 0; i < EMBER_COUNT; i++) {
    emberOffsets[i * 3] = (Math.random() - 0.5) * 46;
    emberOffsets[i * 3 + 1] = (Math.random() - 0.5) * 28;
    emberOffsets[i * 3 + 2] = (Math.random() - 0.5) * 46;

    emberVelPhase[i * 4] = (0.012 + Math.random() * 0.022) * 60.0;
    emberVelPhase[i * 4 + 1] = (Math.random() - 0.5) * 0.05 * 60.0;
    emberVelPhase[i * 4 + 2] = (Math.random() - 0.5) * 0.05 * 60.0;
    emberVelPhase[i * 4 + 3] = Math.random() * Math.PI * 2;

    emberRotScale[i * 4] = Math.random() * Math.PI * 2;
    emberRotScale[i * 4 + 1] = Math.random() * Math.PI * 2;
    emberRotScale[i * 4 + 2] = Math.random() * Math.PI * 2;
    emberRotScale[i * 4 + 3] = 0.65 + Math.random() * 1.15;
  }

  emberGeo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(emberOffsets, 3));
  emberGeo.setAttribute('aVelPhase', new THREE.InstancedBufferAttribute(emberVelPhase, 4));
  emberGeo.setAttribute('aRotScale', new THREE.InstancedBufferAttribute(emberRotScale, 4));

  const emberCamPos = new THREE.Vector3();
  const emberMat = trackMat(new THREE.ShaderMaterial({
    uniforms: {
      uTime: castleUniforms.uTime,
      uCameraPos: { value: emberCamPos },
      uColor: { value: currentEmberColor },
      uFogColor: castleUniforms.uFogColor,
      uFogDensitySq: castleUniforms.uFogDensitySq,
      uOpacity: { value: 0.85 },
    },
    vertexShader: `
      attribute vec3 aOffset;
      attribute vec4 aVelPhase;
      attribute vec4 aRotScale;

      uniform float uTime;
      uniform vec3 uCameraPos;

      varying float vFogDepth;

      vec3 rotateXYZ(vec3 p, vec3 r) {
        float cx = cos(r.x), sx = sin(r.x);
        float cy = cos(r.y), sy = sin(r.y);
        float cz = cos(r.z), sz = sin(r.z);
        vec3 p1 = vec3(p.x * cz - p.y * sz, p.x * sz + p.y * cz, p.z);
        vec3 p2 = vec3(p1.x * cy + p1.z * sy, p1.y, -p1.x * sy + p1.z * cy);
        return vec3(p2.x, p2.y * cx - p2.z * sx, p2.y * sx + p2.z * cx);
      }

      void main() {
        float vy = aVelPhase.x;
        float vrx = aVelPhase.y;
        float vry = aVelPhase.z;
        float phase = aVelPhase.w;

        float s = aRotScale.w * (0.75 + 0.25 * sin(uTime * 3.0 + phase));
        vec3 rot = vec3(aRotScale.x + vrx * uTime, aRotScale.y + vry * uTime, aRotScale.z);
        vec3 localPos = rotateXYZ(position * s, rot);

        float wrappedY = mod(aOffset.y + 14.0 + vy * uTime, 28.0) - 14.0;
        vec3 worldCenter = vec3(
          uCameraPos.x + aOffset.x + sin(uTime * 0.9 + phase) * 0.9,
          uCameraPos.y + wrappedY,
          uCameraPos.z + aOffset.z + cos(uTime * 0.75 + phase) * 0.9
        );

        vec4 mvPos = viewMatrix * vec4(worldCenter + localPos, 1.0);
        vFogDepth = -mvPos.z;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uFogColor;
      uniform float uFogDensitySq;
      uniform float uOpacity;

      varying float vFogDepth;

      void main() {
        float fogFactor = 1.0 - exp(-uFogDensitySq * vFogDepth * vFogDepth);
        vec3 col = mix(uColor, uFogColor, clamp(fogFactor, 0.0, 1.0));
        gl_FragColor = vec4(col, uOpacity);
      }
    `,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  }));

  const emberMesh = new THREE.InstancedMesh(emberGeo, emberMat, EMBER_COUNT);
  emberMesh.frustumCulled = false;
  emberMesh.userData.dynamic = true;
  castleRoot.add(emberMesh);

  // ---------------------------------------------------------------------------
  // 8. CORRIDOR WALK PATHS + BIG SECTION-JUMP CAMERA CURVES
  // ---------------------------------------------------------------------------
  const CORRIDORS = {
    intro: {
      start: new THREE.Vector3(0, -113.15, -43),
      end: new THREE.Vector3(0, -113.15, -51),
      dir: new THREE.Vector3(0, 0, -1),
      lookAhead: 12,
      lookYOffset: 0.24,
    },
    A: {
      start: new THREE.Vector3(0, -113.15, -51),
      end: new THREE.Vector3(0, -113.15, -138),
      dir: new THREE.Vector3(0, 0, -1),
      lookAhead: 12,
      lookYOffset: 0.24,
    },
    B: {
      start: new THREE.Vector3(26, -98.15, -162),
      end: new THREE.Vector3(80, -98.15, -162),
      dir: new THREE.Vector3(1, 0, 0),
      lookAhead: 12,
      lookYOffset: 0.24,
    },
    C: {
      start: new THREE.Vector3(104, -128.15, -138),
      end: new THREE.Vector3(104, -128.15, -94),
      dir: new THREE.Vector3(0, 0, 1),
      lookAhead: 14,
      lookYOffset: 0.55,
    },
    D: {
      start: new THREE.Vector3(82, -102.15, -66),
      end: new THREE.Vector3(14, -102.15, -66),
      dir: new THREE.Vector3(-1, 0, 0),
      lookAhead: 12,
      lookYOffset: 0.24,
    },
    submit: {
      start: new THREE.Vector3(-12, -93.8, -66),
      end: new THREE.Vector3(-18.5, -93.8, -66),
      dir: new THREE.Vector3(-1, 0, 0),
      lookAhead: 15,
      lookYOffset: -0.25,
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

  const _castleStateOut = {
    position: _tmpPos,
    quaternion: _targetQuat,
    fovBoost: 0,
    activeStopIndex: -1,
    activeDissolve: 1.0,
    activePhase: 'idle',
    activeDepthProgress: 0,
    currentSectionId: 'intro',
    isInSectionJump: false,
    jumpFromSection: null,
    jumpToSection: null,
    jumpProgress: 0,
  };

  function ensureVisibleWingsBuilt() {
    if (visibleWingSet.has('B')) ensureWingBuilt('B');
    if (visibleWingSet.has('C')) ensureWingBuilt('C');
    if (visibleWingSet.has('D')) ensureWingBuilt('D');
    if (visibleWingSet.has('submit')) ensureWingBuilt('submit');
  }

  function evaluateCastleState(u, elapsedTime, isPhoneLayout = false) {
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
    let sectionT = 0;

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
      const fromCorridor = CORRIDORS[activeJump.fromSection];
      const toCorridor = CORRIDORS[activeJump.toSection];
      jSpec.curve.getPoint(easeT, _tmpPos);
      jSpec.curve.getTangent(easeT, _tmpTangent).normalize();

      // sin^2(pi * easeT) has zero slope at both easeT = 0 and easeT = 1 (C1 smooth),
      // eliminating the abrupt lock-on snap when entering or leaving a section corridor.
      const sinT = Math.sin(easeT * Math.PI);
      const midWeight = sinT * sinT;
      _tmpDir.copy(jSpec.fromDir).lerp(jSpec.toDir, easeT).normalize();
      _tmpDir.lerp(_tmpTangent, midWeight * 0.58).normalize();

      const lookAhead = THREE.MathUtils.lerp(fromCorridor.lookAhead, toCorridor.lookAhead, easeT);
      const baseLookY = THREE.MathUtils.lerp(fromCorridor.lookYOffset, toCorridor.lookYOffset, easeT);

      _tmpLook.copy(_tmpPos).addScaledVector(_tmpDir, lookAhead);
      _tmpLook.y += baseLookY + midWeight * -1.2;

      rollAngle = midWeight * 0.21 * jSpec.bankSign;
      fovBoost = midWeight * 9.5;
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
      sectionT = clamp(
        (cu - cRange.startU) / Math.max(0.0001, cRange.endU - cRange.startU),
        0,
        1
      );
      const corridor = CORRIDORS[stop.sectionId];
      _tmpPos.lerpVectors(corridor.start, corridor.end, sectionT);
      // Fade vertical bobbing smoothly to 0 at corridor ends & intro start so jump/descent handoffs never bob-snap
      const bobIn = stop.sectionId === 'A' ? 1.0 : smoothstep(0.0, 0.10, sectionT);
      const bobOut = stop.sectionId === 'intro' || stop.sectionId === 'submit' ? 1.0 : smoothstep(1.0, 0.90, sectionT);
      _tmpPos.y += Math.sin(elapsedTime * 1.45) * 0.04 * bobIn * bobOut;

      _tmpLook.copy(_tmpPos).addScaledVector(corridor.dir, corridor.lookAhead);
      _tmpLook.y += corridor.lookYOffset;

      const localP = clamp((cu - stop.startU) / Math.max(0.0001, stop.endU - stop.startU), 0, 1);

      if (isPhoneLayout) {
        // Phone layouts: faster card dissolve & wider clear travel window between stops
        // so users can see much more of the 3D Infinity Castle between questions.
        if (stop.index === 0) {
          if (localP <= 0.24) {
            activeDissolve = 0;
            activePhase = 'focused';
            activeDepthProgress = 0;
          } else if (localP < 0.44) {
            const ex = clamp((localP - 0.24) / 0.20, 0, 1);
            activeDissolve = ex;
            activePhase = 'exiting';
            activeDepthProgress = ex;
          } else {
            activeDissolve = 1;
            activePhase = 'exiting';
            activeDepthProgress = 1;
          }
        } else if (stop.index === CASTLE_STOPS.length - 1) {
          if (localP < 0.56) {
            activeDissolve = 1;
            activePhase = 'entering';
            activeDepthProgress = -1;
          } else if (localP < 0.76) {
            const en = clamp((0.76 - localP) / 0.20, 0, 1);
            activeDissolve = en;
            activePhase = 'entering';
            activeDepthProgress = -en;
          } else {
            activeDissolve = 0;
            activePhase = 'focused';
            activeDepthProgress = 0;
          }
        } else {
          if (localP < 0.24) {
            activeDissolve = 1;
            activePhase = 'entering';
            activeDepthProgress = -1;
          } else if (localP < 0.38) {
            const en = clamp((0.38 - localP) / 0.14, 0, 1);
            activeDissolve = en;
            activePhase = 'entering';
            activeDepthProgress = -en;
          } else if (localP <= 0.62) {
            activeDissolve = 0;
            activePhase = 'focused';
            activeDepthProgress = 0;
          } else if (localP < 0.76) {
            const ex = clamp((localP - 0.62) / 0.14, 0, 1);
            activeDissolve = ex;
            activePhase = 'exiting';
            activeDepthProgress = ex;
          } else {
            activeDissolve = 1;
            activePhase = 'exiting';
            activeDepthProgress = 1;
          }
        }
      } else if (stop.index === 0) {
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

    // Tighter Biwa room scoping (zero cross-wing leaks + minimal draw calls!)
    visibleWingSet.clear();
    if (activeJump) {
      visibleWingSet.add(activeJump.fromSection === 'intro' ? 'A' : activeJump.fromSection);
      visibleWingSet.add(activeJump.toSection === 'intro' ? 'A' : activeJump.toSection);
      if (activeJump.id === 'jump-A-B') visibleWingSet.add('atrium');
    } else if (currentSectionId === 'intro') {
      visibleWingSet.add('A');
      visibleWingSet.add('atrium');
    } else if (currentSectionId === 'A') {
      visibleWingSet.add('A');
      visibleWingSet.add('atrium');
      if (sectionT >= 0.65) visibleWingSet.add('B');
    } else if (currentSectionId === 'B') {
      visibleWingSet.add('B');
      visibleWingSet.add('atrium');
    } else if (currentSectionId === 'C') {
      visibleWingSet.add('C');
    } else if (currentSectionId === 'D') {
      visibleWingSet.add('D');
      if (sectionT >= 0.72) visibleWingSet.add('submit');
    } else if (currentSectionId === 'submit') {
      visibleWingSet.add('submit');
    }
    ensureVisibleWingsBuilt();

    _lookMatrix.lookAt(_tmpPos, _tmpLook, _upVec);
    _targetQuat.setFromRotationMatrix(_lookMatrix);
    if (Math.abs(rollAngle) > 0.0001) {
      _rollQuat.setFromAxisAngle(_zAxis, rollAngle);
      _targetQuat.multiply(_rollQuat);
    }

    _castleStateOut.fovBoost = fovBoost;
    _castleStateOut.activeStopIndex = activeStopIndex;
    _castleStateOut.activeDissolve = activeDissolve;
    _castleStateOut.activePhase = activePhase;
    _castleStateOut.activeDepthProgress = activeDepthProgress;
    _castleStateOut.currentSectionId = currentSectionId;
    _castleStateOut.isInSectionJump = isInSectionJump;
    _castleStateOut.jumpFromSection = jumpFromSection;
    _castleStateOut.jumpToSection = jumpToSection;
    _castleStateOut.jumpProgress = jumpProgress;
    return _castleStateOut;
  }

  const _plungePos = new THREE.Vector3();
  const _plungeLook = new THREE.Vector3();
  const _plungeQuat = new THREE.Quaternion();
  const _descentOut = {
    position: _plungePos,
    quaternion: _plungeQuat,
    fovBoost: 0,
    atmosphereBlend: 0,
    belowStreet: false,
    veilOpacity: 0,
  };

  function evaluateDescentTransition(t) {
    const ct = clamp(t, 0, 1);
    targetSketchBlend = 0.0;
    activeSectionId = 'intro';
    visibleWingSet.clear();
    visibleWingSet.add('A');
    visibleWingSet.add('atrium');

    // Beat 1 (0.00..0.24): Biwa Summon - trapdoor materializes smoothly out of the asphalt + first shockwave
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
    const glideT = smoothstep(0.28, 1.0, ct);
    const dropEase = glideT < 0.5
      ? 2 * glideT * glideT
      : 1 - Math.pow(-2 * glideT + 2, 2) / 2;

    const x = 0;
    const baseY = 1.82;
    const y = THREE.MathUtils.lerp(baseY, -113.15, dropEase);
    const z = THREE.MathUtils.lerp(-39.2, -43.0, smoothstep(0.15, 0.85, ct));
    _plungePos.set(x, y, z);

    const tiltSin = Math.sin(smoothstep(0.25, 0.94, ct) * Math.PI);
    const gentleTilt = tiltSin * tiltSin * 2.2;
    const lookY = y - gentleTilt + CORRIDORS.intro.lookYOffset;
    const lookZ = z - CORRIDORS.intro.lookAhead;
    _plungeLook.set(0, lookY, lookZ);

    _lookMatrix.lookAt(_plungePos, _plungeLook, _upVec);
    _plungeQuat.setFromRotationMatrix(_lookMatrix);

    const fovSin = Math.sin(smoothstep(0.30, 0.94, ct) * Math.PI);
    const fovBoost = fovSin * fovSin * 3.0;

    // Warm Biwa radial veil peaks across the street-to-castle handoff
    const veilIn = smoothstep(0.38, 0.48, ct);
    const veilOut = 1.0 - smoothstep(0.52, 0.68, ct);
    const veilOpacity = clamp(veilIn * veilOut * 0.72, 0, 1);

    _descentOut.fovBoost = fovBoost;
    _descentOut.atmosphereBlend = smoothstep(0.36, 0.54, ct);
    _descentOut.belowStreet = y < -0.18;
    _descentOut.veilOpacity = veilOpacity;
    return _descentOut;
  }

  /**
   * Per-frame update for "Take On Me" sketch rotoscope blend, per-wing atmosphere/fog,
   * dynamic portal doors, Nakime eye, section gates, and GPU ember camera tracking.
   */
  function updateCastleEffects(camera, elapsedTime, dt = 1 / 60, cardFocusAmt = 0) {
    castleUniforms.uTime.value = elapsedTime;
    if (!castleRoot.visible) return;

    castleSkyDome.position.copy(camera.position);
    emberCamPos.copy(camera.position);

    const safeDt = typeof dt === 'number' && Number.isFinite(dt) ? dt : 1 / 60;

    for (let i = pendingCutoutFades.length - 1; i >= 0; i--) {
      const f = pendingCutoutFades[i];
      f.progress = Math.min(1.0, f.progress + safeDt / f.duration);
      const s = f.progress * f.progress * (3 - 2 * f.progress);
      f.uniform.value = 1.0 - s;
      if (f.progress >= 1.0) {
        f.uniform.value = 0.0;
        pendingCutoutFades.splice(i, 1);
      }
    }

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
    if (!descentShaftGroup.visible) {
      scene.background.copy(currentFogColor);
      if (scene.fog) scene.fog.color.copy(currentFogColor);
    }

    // 1B. Smoothly halftone-fade realm wings in & out instead of 1-frame visibility popping!
    ensureVisibleWingsBuilt();
    for (let i = 0; i < REALM_IDS.length; i++) {
      const id = REALM_IDS[i];
      const grp = realmGroups[id];
      if (!grp) continue;
      const wantVis = visibleWingSet.has(id);
      const cur = realmFadeProgress[id];
      let next = cur;
      if (wantVis && cur < 1.0) {
        next = Math.min(1.0, cur + safeDt / 0.72);
      } else if (!wantVis && cur > 0.0) {
        next = Math.max(0.0, cur - safeDt / 0.55);
      }
      if (next !== cur) {
        realmFadeProgress[id] = next;
        const s = next * next * (3 - 2 * next);
        realmDissolveUniforms[id].value = 1.0 - s;
        if (realmShadowMats[id]) realmShadowMats[id].opacity = s;
      }
      grp.visible = next > 0.001;
    }
    if (akazaCompassRing) {
      akazaCompassRing.visible = realmFadeProgress.submit > 0.001;
    }

    // Hide Kiriya + 3 Kasugai Crows when not in Sketch World, and Atrium glow halos when fully in Sketch World
    const showSketchChars = currentSketchBlend >= 0.82;
    if (kiriyaMesh) kiriyaMesh.visible = kiriyaReady && showSketchChars;
    if (crowMeshes.length > 0) {
      const showCrows = crowReady && showSketchChars;
      for (let i = 0; i < crowMeshes.length; i++) {
        crowMeshes[i].visible = showCrows;
      }
    }
    const showAtriumGlows = currentSketchBlend <= 0.99;
    for (let i = 0; i < atriumGlowMeshes.length; i++) {
      atriumGlowMeshes[i].visible = showAtriumGlows;
    }

    // 2. Smoothly slide Dynamic Portal Fusuma/Shoji Doors wide open as camera approaches!
    for (let i = 0; i < slidingPortalGates.length; i++) {
      const gate = slidingPortalGates[i];
      const tags = gate.wingTags;
      const gateVisible =
        visibleWingSet.has(tags[0]) || (tags.length > 1 && visibleWingSet.has(tags[1]));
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

    // 3. Slowly rotate Akaza's Glowing Compass Needle (破壊殺・羅針) Floor Mandala!
    if (akazaCompassRing && akazaCompassRing.visible && matAkazaCompass) {
      akazaCompassRing.rotation.z = elapsedTime * 0.14;
      const submitVis = 1.0 - realmDissolveUniforms.submit.value;
      matAkazaCompass.opacity = (0.78 + 0.16 * Math.sin(elapsedTime * 2.2)) * submitVis;
    }

    // 4. Smoothly open Nakime's Upper Rank Four (肆) eye as the camera approaches Wing IV's final sliding door!
    if (nakimeEyeUniform && visibleWingSet.has('D')) {
      const distToNakime = camera.position.distanceTo(nakimeWorldPos);
      const rawOpen = clamp((23.0 - distToNakime) / 11.0, 0, 1);
      const easedOpen = rawOpen * rawOpen * (3 - 2 * rawOpen);
      nakimeEyeOpen += (easedOpen - nakimeEyeOpen) * Math.min(1, safeDt * 4.5);
      nakimeEyeUniform.value = nakimeEyeOpen;
    }

    // 5. Update 3D Stacked Section Gates halftone dissolve (hidden in explore mode; guarded by wing visibility!)
    for (let i = 0; i < sectionGates.length; i++) {
      const gate = sectionGates[i];
      if (isExploreMode || !visibleWingSet.has(gate.sectionId)) {
        gate.group.visible = false;
        continue;
      }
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
  }

  function onResize() {
    if (isDisposed()) return;
    renderer.getDrawingBufferSize(drawBufSize);
  }

  function prepareForDescent(camera) {
    if (isDisposed() || !camera) return;
    try {
      if (typeof renderer.compileAsync === 'function') {
        const p = renderer.compileAsync(castleRoot, camera);
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch {
      // ignore shader compile prewarm errors
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelPendingWingSchedule();

    scene.remove(castleRoot);
    scene.remove(descentShaftGroup);

    disposeSceneTree(castleRoot);
    disposeSceneTree(descentShaftGroup);

    for (let i = 0; i < SHARED_UNIT_GEOS.length; i++) {
      try { SHARED_UNIT_GEOS[i].dispose(); } catch {}
    }
    for (let i = 0; i < cachedEdgeGeos.length; i++) {
      try { cachedEdgeGeos[i].dispose(); } catch {}
    }
    if (sharedGateGeo) {
      try { sharedGateGeo.dispose(); } catch {}
    }
    loadedCharTextures.forEach((tex) => {
      try { tex.dispose(); } catch {}
    });
    loadedCharTextures.clear();

    for (let i = 0; i < proceduralTextures.length; i++) {
      const tex = proceduralTextures[i];
      if (!tex) continue;
      try { tex.dispose(); } catch {}
      const img = tex.image;
      if (img && typeof img.width === 'number' && typeof img.height === 'number' && 'getContext' in img) {
        img.width = 0;
        img.height = 0;
      }
    }
    proceduralTextures.length = 0;

    for (let i = 0; i < sharedMaterials.length; i++) {
      try { sharedMaterials[i].dispose(); } catch {}
    }
    sharedMaterials.length = 0;
  }

  function setExploreMode(enabled) {
    isExploreMode = Boolean(enabled);
    if (isExploreMode) {
      for (let i = 0; i < sectionGates.length; i++) {
        sectionGates[i].group.visible = false;
      }
    }
  }

  // Kick off progressive idle building for deferred wings ['B', 'C', 'D', 'submit']
  scheduleNextWingBuild();

  return {
    castleRoot,
    descentShaftGroup,
    evaluateCastleState,
    evaluateDescentTransition,
    updateCastleEffects,
    setExploreMode,
    onResize,
    prepareForDescent,
    dispose,
  };
}
