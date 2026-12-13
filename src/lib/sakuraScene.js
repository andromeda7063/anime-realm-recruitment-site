// 3D Warm Cozy Japanese Street Three.js Engine
// Camera-locked 45-degree screen-space halftones, fine newspaper line art,
// Warm Sunlit Newsprint (Day) + Cozy Lantern Evening (Night) themes,
// Stripped low-poly Toyota Corolla AE86, Fumikiri Railway Crossing + Yellow Commuter Train,
// Kyoto Machiya townhouses with bamboo sudare blinds & arching Sakura canopy,
// + Underground Infinity Castle Questionnaire Realm
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  detectPerfTier,
  createFpsWatchdog,
  mergeStaticGroup,
  disposeSceneTree
} from './scenePerf';
import {
  UTILITY_POLE_CONFIG,
  buildOverheadHazards,
  resolvePuffClearance
} from './sakuraClearance';

const CASTLE_FOG_HEX = 0x14080a;
const CASTLE_BG_HEX = 0x100608;

export function initSakuraScene(THREE, canvas, callbacks = {}) {
      const {
        onFirstFrame,
        onProgress,
        onOverworldThresholds,
        onApplyClick,
        onModeChange,
        onCastleFrame,
        onVeilOpacity,
        initialExploreMode = false,
        initialInteractionLocked = false,
      } = callbacks;
      let exploreMode = Boolean(initialExploreMode);
      let interactionLocked = Boolean(initialInteractionLocked);
      const isDisposedRef = { current: false };
      let didEmitFirstFrame = false;
      let rafId = 0;
      const perfTier = detectPerfTier();

      // 1. THEME PALETTES: CEL-SHADED GOLDEN SUNSET (DAY) & COZY LANTERN EVENING (NIGHT)
      const THEMES = {
        day: {
          name: 'day',
          isNight: false,
          skyTop: new THREE.Color(0x5a6899),
          skyMid: new THREE.Color(0xdc838a),
          skyBottom: new THREE.Color(0xf7b690),
          skyHorizonGlow: new THREE.Color(0xffd294),
          horizonHazeColor: new THREE.Color(0xf6b990),
          skyDot: new THREE.Color(0x7c648a),
          sunGlow: new THREE.Color(0xfff3c8),
          sunRimColor: new THREE.Color(0xffcf88),
          sunBackDir: new THREE.Vector3(0.055, 0.145, -0.988).normalize(),
          fogHex: 0xf5b892,
          fogDensity: 0.0094,
          inkHex: 0x2d1f2b,
          inkColor: new THREE.Color(0x2d1f2b),
          ambientTint: new THREE.Color(1.08, 0.90, 0.80),
          shadowTint: new THREE.Color(0x694568),
          sunDir: new THREE.Vector3(0.76, 0.38, -0.52).normalize(),
          roadBase: new THREE.Color(0xc9a39b),
          roadLineHex: 0xfff1dc,
          roadDashHex: 0xfce2c6,
          curbHex: 0xdcb49e,
          groundHex: 0xd2a18e,
          sakuraHighlight: new THREE.Color(0xffe6d4),
          sakuraMid: new THREE.Color(0xf294a0),
          sakuraShadow: new THREE.Color(0xa45678),
          sakuraPaleHighlight: new THREE.Color(0xfff2e4),
          sakuraPaleMid: new THREE.Color(0xf7b0b8),
          sakuraPaleShadow: new THREE.Color(0xb86d8c),
          sakuraDeepHighlight: new THREE.Color(0xffceb6),
          sakuraDeepMid: new THREE.Color(0xdf7288),
          sakuraDeepShadow: new THREE.Color(0x8c4266),
          sakuraEdgeHex: 0x542c42,
          airPetalHex: 0xffc2b6,
          fallenPetalHexes: [0xffd4c2, 0xf296a2, 0xc06680],
          lampLensOffHex: 0xf7deb6,
          lampLensOnHex: 0xffdf96,
          catEyeHex: 0x2d1f2b
        },
        night: {
          name: 'night',
          isNight: true,
          skyTop: new THREE.Color(0x0b0f22),
          skyMid: new THREE.Color(0x161b38),
          skyBottom: new THREE.Color(0x232645),
          skyHorizonGlow: new THREE.Color(0x282d52),
          horizonHazeColor: new THREE.Color(0x191d38),
          skyDot: new THREE.Color(0x333966),
          sunGlow: new THREE.Color(0x3a325c),
          sunRimColor: new THREE.Color(0x5b6ca3),
          sunBackDir: new THREE.Vector3(0.10, 0.22, -0.97).normalize(),
          fogHex: 0x191d38,
          fogDensity: 0.0112,
          inkHex: 0x090814,
          inkColor: new THREE.Color(0x090814),
          ambientTint: new THREE.Color(0.38, 0.40, 0.56),
          shadowTint: new THREE.Color(0x0a0a1a),
          sunDir: new THREE.Vector3(0.28, 0.78, -0.56).normalize(),
          roadBase: new THREE.Color(0x23263f),
          roadLineHex: 0x9aa2c4,
          roadDashHex: 0x828cb0,
          curbHex: 0x2f3350,
          groundHex: 0x1a1e35,
          sakuraHighlight: new THREE.Color(0xf0b8d8),
          sakuraMid: new THREE.Color(0xb87ba8),
          sakuraShadow: new THREE.Color(0x5e3b6c),
          sakuraPaleHighlight: new THREE.Color(0xf7d0e6),
          sakuraPaleMid: new THREE.Color(0xc992bc),
          sakuraPaleShadow: new THREE.Color(0x754e82),
          sakuraDeepHighlight: new THREE.Color(0xe69bc6),
          sakuraDeepMid: new THREE.Color(0xa15f92),
          sakuraDeepShadow: new THREE.Color(0x4c2b59),
          sakuraEdgeHex: 0x1c1028,
          airPetalHex: 0xf2bfe2,
          fallenPetalHexes: [0xcf94be, 0xa16a98, 0x704675],
          lampLensOffHex: 0xede0c8,
          lampLensOnHex: 0xffe49e,
          catEyeHex: 0xffe082
        }
      };

      let activeThemeName = 'day';

      const sharedUniforms = {
        uLightDir: { value: THEMES.day.sunDir.clone() },
        uSunBackDir: { value: THEMES.day.sunBackDir.clone() },
        uSunRimColor: { value: THEMES.day.sunRimColor.clone() },
        uInkColor: { value: THEMES.day.inkColor.clone() },
        uAmbientTint: { value: THEMES.day.ambientTint.clone() },
        uShadowTint: { value: THEMES.day.shadowTint.clone() },
        uFogColor: { value: new THREE.Color(THEMES.day.fogHex) },
        uFogDensity: { value: THEMES.day.fogDensity },
        uFogDensitySq: { value: THEMES.day.fogDensity * THEMES.day.fogDensity },
        uNightFactor: { value: 0.0 },
        uTime: { value: 0.0 }
      };

      // 2. RENDERER (ZERO SHADOW MAPS), SCENE & FIXED-ROTATION CAMERA
      const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: perfTier.antialias,
        stencil: false,
        powerPreference: 'high-performance'
      });
      renderer.shadowMap.enabled = false;
      const initialDpr = Math.min(window.devicePixelRatio || 1, perfTier.maxDpr);
      const initW = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth));
      const initH = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight));
      renderer.setPixelRatio(initialDpr);
      let lastAppliedDpr = initialDpr;
      let lastSizedW = initW;
      let lastSizedH = initH;
      renderer.setSize(initW, initH, false);
      const fpsWatchdog = createFpsWatchdog(
        renderer,
        initialDpr,
        (nextDpr) => {
          lastAppliedDpr = nextDpr;
          if (castle && typeof castle.onResize === 'function') castle.onResize();
        },
        perfTier.minDpr
      );
      const gpuMaxAniso = renderer.capabilities.getMaxAnisotropy();
      const maxAniso = Math.min(gpuMaxAniso, perfTier.maxAnisotropy);
      const textAniso = Math.min(gpuMaxAniso, perfTier.tier === 'low' ? 2 : perfTier.tier === 'medium' ? 4 : 8);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(THEMES.day.fogHex);
      scene.fog = new THREE.FogExp2(THEMES.day.fogHex, sharedUniforms.uFogDensity.value);

      const camera = new THREE.PerspectiveCamera(46, initW / initH, 0.1, 360);
      let baseFov = 46;
      const CAM_Z_START = 56.0;
      const CAM_Z_END = -39.8;
      const CAM_EYE_Y = 1.68;
      const CAM_PITCH = 0.020;
      camera.position.set(0, CAM_EYE_Y, CAM_Z_START);
      camera.rotation.set(CAM_PITCH, 0, 0);

      // 3. CEL-SHADED SUNSET SKY DOME, TWINKLING STARS & MANGA MOON (CAMERA-LOCKED HALFTONES)
      const skyUniforms = {
        uSkyTop: { value: THEMES.day.skyTop.clone() },
        uSkyMid: { value: THEMES.day.skyMid.clone() },
        uSkyBottom: { value: THEMES.day.skyBottom.clone() },
        uSkyHorizonGlow: { value: THEMES.day.skyHorizonGlow.clone() },
        uSkyDot: { value: THEMES.day.skyDot.clone() },
        uSunGlow: { value: THEMES.day.sunGlow.clone() },
        uSunBackDir: sharedUniforms.uSunBackDir,
        uNightFactor: sharedUniforms.uNightFactor,
        uTime: sharedUniforms.uTime
      };

      const skyMat = new THREE.ShaderMaterial({
        uniforms: skyUniforms,
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_Position = clipPos.xyww;
          }
        `,
        fragmentShader: `
          uniform vec3 uSkyTop;
          uniform vec3 uSkyMid;
          uniform vec3 uSkyBottom;
          uniform vec3 uSkyHorizonGlow;
          uniform vec3 uSkyDot;
          uniform vec3 uSunGlow;
          uniform vec3 uSunBackDir;
          uniform float uNightFactor;
          uniform float uTime;
          varying vec3 vDir;

          void main() {
            vec3 dir = normalize(vDir);
            float h = clamp(dir.y * 1.45 + 0.06, 0.0, 1.0);

            vec3 col;
            if (uNightFactor > 0.5) {
              col = mix(uSkyBottom, uSkyTop, pow(h, 0.72));
              vec3 sunVec = normalize(vec3(0.24, 0.34, -0.91));
              float sunAmt = pow(max(dot(dir, sunVec), 0.0), 7.5);
              col = mix(col, uSunGlow, sunAmt * 0.16);
            } else {
              // 4-stop sunset gradient with subtle cel-shaded elevation bands
              float hCel = floor(h * 7.0) / 7.0;
              float hBand = mix(h, hCel, 0.22);
              if (hBand < 0.18) {
                col = mix(uSkyHorizonGlow, uSkyBottom, hBand / 0.18);
              } else if (hBand < 0.48) {
                col = mix(uSkyBottom, uSkyMid, (hBand - 0.18) / 0.30);
              } else {
                col = mix(uSkyMid, uSkyTop, pow((hBand - 0.48) / 0.52, 0.85));
              }

              // Warm horizon afterglow concentrated down the street toward the setting sun
              vec2 dirXZ = normalize(vec2(dir.x, dir.z) + vec2(0.0, -0.0001));
              vec2 sunXZ = normalize(vec2(uSunBackDir.x, uSunBackDir.z));
              float azimuthFocus = pow(max(dot(dirXZ, sunXZ), 0.0), 2.5);
              float horizonBand = exp(-abs(dir.y - 0.03) * 8.5);
              col = mix(col, uSkyHorizonGlow, horizonBand * azimuthFocus * 0.52);

              // Stylized cel-shaded setting sun + concentric halos
              float sunDot = clamp(dot(dir, normalize(uSunBackDir)), -1.0, 1.0);
              float sunAngle = acos(sunDot);
              float radialBloom = pow(max(sunDot, 0.0), 8.0) * 0.38;
              col = mix(col, uSunGlow, radialBloom);

              float outerHalo = smoothstep(0.155, 0.140, sunAngle) * 0.16;
              col = mix(col, uSkyHorizonGlow, outerHalo);

              float innerHalo = smoothstep(0.095, 0.088, sunAngle) * 0.34;
              col = mix(col, vec3(1.0, 0.86, 0.56), innerHalo);

              float sunDisc = smoothstep(0.068, 0.063, sunAngle);
              col = mix(col, vec3(1.0, 0.97, 0.86), sunDisc);

              // Simplistic cel-shaded sunset cloud ribbons (flat bottoms, rounded tops)
              if (dir.y > 0.06 && dir.y < 0.48) {
                float az = atan(dir.x, -dir.z);
                float driftAz = az + uTime * 0.0045;
                float cWave = sin(driftAz * 3.2 + 0.4) * 0.50
                            + sin(driftAz * 6.8 - 1.2) * 0.32
                            + cos(driftAz * 11.5 + 2.1) * 0.18;
                float cloudTop = 0.20 + 0.065 * cWave;
                float cloudBot = 0.115 + 0.012 * sin(driftAz * 2.4 + 1.0);
                float topEdge = 1.0 - smoothstep(cloudTop - 0.012, cloudTop + 0.012, dir.y);
                float botEdge = smoothstep(cloudBot - 0.008, cloudBot + 0.010, dir.y);
                float cloudMask = topEdge * botEdge * smoothstep(0.46, 0.32, dir.y);

                float shadeSplit = smoothstep(cloudBot + 0.01, cloudTop - 0.01, dir.y);
                vec3 cloudLit = vec3(1.0, 0.86, 0.66);
                vec3 cloudShade = vec3(0.78, 0.53, 0.68);
                vec3 cloudCol = mix(cloudLit, cloudShade, smoothstep(0.28, 0.58, shadeSplit));
                col = mix(col, cloudCol, cloudMask * 0.72);
              }
            }

            // Camera-locked 45-degree screen-space newspaper halftone band in upper sky
            vec2 sc = gl_FragCoord.xy / 6.0;
            float c45 = 0.70710678;
            vec2 rot = vec2(sc.x * c45 - sc.y * c45, sc.x * c45 + sc.y * c45);
            float dist = length(fract(rot) - 0.5);

            float bandAmt = smoothstep(0.16, 0.85, h);
            float dotRadius = bandAmt * mix(0.22, 0.34, uNightFactor);
            float dotMask = step(dist, dotRadius);

            col = mix(col, uSkyDot, dotMask * mix(0.06, 0.28, uNightFactor));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        side: THREE.BackSide,
        depthTest: true,
        depthWrite: false,
        fog: false
      });

      const skyDome = new THREE.Mesh(new THREE.SphereGeometry(165, 32, 20), skyMat);
      skyDome.renderOrder = 5;
      scene.add(skyDome);

      // Twinkling Pinpoint Stars (Night only)
      const STAR_COUNT = 210;
      const starPositions = new Float32Array(STAR_COUNT * 3);
      const starPhases = new Float32Array(STAR_COUNT);
      const starSizes = new Float32Array(STAR_COUNT);
      for (let i = 0; i < STAR_COUNT; i++) {
        const h1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
        const r1 = h1 - Math.floor(h1);
        const h2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
        const r2 = h2 - Math.floor(h2);
        const h3 = Math.sin(i * 419.2 + 73.1) * 43758.5453;
        const r3 = h3 - Math.floor(h3);

        const theta = r1 * Math.PI * 2;
        const phi = 0.14 + r2 * 0.42 * Math.PI;
        const rad = 148;
        starPositions[i * 3] = rad * Math.cos(phi) * Math.cos(theta);
        starPositions[i * 3 + 1] = rad * Math.sin(phi);
        starPositions[i * 3 + 2] = rad * Math.cos(phi) * Math.sin(theta);
        starPhases[i] = r3 * Math.PI * 2;
        starSizes[i] = 1.6 + r3 * 2.6;
      }

      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
      starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));
      starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));

      const starMat = new THREE.ShaderMaterial({
        uniforms: { uTime: sharedUniforms.uTime },
        vertexShader: `
          attribute float aPhase;
          attribute float aSize;
          uniform float uTime;
          varying float vAlpha;
          void main() {
            float twinkle = 0.55 + 0.45 * sin(uTime * 2.2 + aPhase);
            vAlpha = twinkle;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = aSize * (0.85 + 0.35 * twinkle);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float core = 1.0 - smoothstep(0.08, 0.5, d);
            gl_FragColor = vec4(1.0, 0.96, 0.85, core * vAlpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false
      });

      const starField = new THREE.Points(starGeo, starMat);
      starField.visible = false;
      starField.renderOrder = 6;
      scene.add(starField);

      // Stylized Manga Moon + Halftone Halo (Night only)
      const moonGroup = new THREE.Group();
      moonGroup.position.set(6.8, 13.5, -78.0);
      moonGroup.visible = false;

      const moonHaloMat = new THREE.ShaderMaterial({
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            if (r > 1.0) discard;

            float softGlow = pow(1.0 - r, 2.4) * 0.46;

            vec2 sc = gl_FragCoord.xy / 5.4;
            float c45 = 0.70710678;
            vec2 rot = vec2(sc.x * c45 - sc.y * c45, sc.x * c45 + sc.y * c45);
            float d = length(fract(rot) - 0.5);
            float dotMod = mix(0.68, 1.0, step(d, (1.0 - r) * 0.48));

            float alpha = softGlow * dotMod;
            gl_FragColor = vec4(0.95, 0.91, 0.80, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false
      });
      const moonHalo = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), moonHaloMat);
      moonHalo.position.z = -0.3;
      moonHalo.renderOrder = 7;
      moonGroup.add(moonHalo);

      const moonDiscMat = new THREE.ShaderMaterial({
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            if (r > 1.0) discard;

            float m1 = smoothstep(0.55, 0.12, length(p - vec2(-0.26, 0.22)));
            float m2 = smoothstep(0.42, 0.10, length(p - vec2(0.28, -0.18)));
            float m3 = smoothstep(0.32, 0.06, length(p - vec2(-0.08, -0.34)));
            float m4 = smoothstep(0.25, 0.05, length(p - vec2(0.18, 0.36)));
            float maria = clamp(m1 * 0.65 + m2 * 0.55 + m3 * 0.45 + m4 * 0.35, 0.0, 1.0);

            vec2 sc = gl_FragCoord.xy / 4.4;
            float c45 = 0.70710678;
            vec2 rot = vec2(sc.x * c45 - sc.y * c45, sc.x * c45 + sc.y * c45);
            float d = length(fract(rot) - 0.5);

            float craterDot = step(d, maria * 0.38);
            vec3 moonBright = vec3(1.0, 0.96, 0.84);
            vec3 moonMaria  = vec3(0.84, 0.79, 0.70);

            vec3 col = mix(moonBright, moonMaria, craterDot * 0.58 + maria * 0.14);
            float edge = smoothstep(0.95, 1.0, r);
            col = mix(col, vec3(0.96, 0.93, 0.85), edge * 0.4);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        transparent: true,
        depthWrite: false,
        fog: false
      });
      const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(6.6, 48), moonDiscMat);
      moonDisc.renderOrder = 8;
      moonGroup.add(moonDisc);
      scene.add(moonGroup);

      // 3B. DISTANT CEL-SHADED JAPANESE HORIZON VISTA (Mt. Fuji, Hills, 5-Story Pagoda, Torii & Clouds)
      const distantHorizonGroup = new THREE.Group();
      distantHorizonGroup.position.set(0, 0, -90.0);
      scene.add(distantHorizonGroup);

      const distantLayerMat = new THREE.ShaderMaterial({
        uniforms: {
          uLightDir: sharedUniforms.uLightDir,
          uSunBackDir: sharedUniforms.uSunBackDir,
          uHorizonFogColor: { value: THEMES.day.horizonHazeColor.clone() },
          uSunsetRimColor: { value: THEMES.day.sunRimColor.clone() },
          uNightFactor: sharedUniforms.uNightFactor
        },
        vertexShader: `
          attribute vec3 aBaseColor;
          attribute vec3 aNightColor;
          attribute vec2 aMeta;

          varying vec3 vWorldNormal;
          varying vec3 vViewDir;
          varying vec3 vBaseColor;
          varying vec3 vNightColor;
          varying float vHaze;
          varying float vRimBoost;
          varying float vWorldY;

          void main() {
            vBaseColor = aBaseColor;
            vNightColor = aNightColor;
            vHaze = aMeta.x;
            vRimBoost = aMeta.y;
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldY = worldPos.y;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            vec4 mvPos = viewMatrix * worldPos;
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uLightDir;
          uniform vec3 uSunBackDir;
          uniform vec3 uHorizonFogColor;
          uniform vec3 uSunsetRimColor;
          uniform float uNightFactor;

          varying vec3 vWorldNormal;
          varying vec3 vViewDir;
          varying vec3 vBaseColor;
          varying vec3 vNightColor;
          varying float vHaze;
          varying float vRimBoost;
          varying float vWorldY;

          void main() {
            vec3 N = normalize(vWorldNormal);
            vec3 V = normalize(vViewDir);
            vec3 baseCol = mix(vBaseColor, vNightColor, uNightFactor);

            float NdotL = dot(N, uLightDir);
            float band = smoothstep(-0.08, 0.08, NdotL);
            vec3 shadeCol = mix(baseCol * vec3(0.76, 0.72, 0.84), baseCol * vec3(1.06, 0.96, 0.90), band);

            // Golden sunset ridge/eave rim light in Day
            if (uNightFactor < 0.5) {
              float fresnel = 1.0 - clamp(dot(N, V), 0.0, 1.0);
              float backRim = smoothstep(0.0, 0.65, N.y * 0.6 + dot(N, uSunBackDir) * 0.4 + 0.25);
              float rim = smoothstep(0.45, 0.75, fresnel * backRim) * vRimBoost;
              shadeCol = mix(shadeCol, uSunsetRimColor, clamp(rim * 0.36, 0.0, 0.55));
            }

            // Atmospheric horizon haze blending low bases smoothly into the sunset mist
            float lowMist = smoothstep(11.0, -2.5, vWorldY) * 0.52;
            float totalHaze = clamp(vHaze + lowMist * (1.0 - vHaze * 0.5), 0.0, 0.92);
            vec3 col = mix(shadeCol, uHorizonFogColor, totalHaze);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        fog: false
      });

      const distantPieceGeos = [];
      const _distTmpColorA = new THREE.Color();
      const _distTmpColorB = new THREE.Color();

      function addDistantPiece(rawGeo, matrix, dayHex, nightHex, haze, rimBoost = 1.0) {
        const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
        g.applyMatrix4(matrix);
        g.computeVertexNormals();
        for (const attrName of Object.keys(g.attributes)) {
          if (attrName !== 'position' && attrName !== 'normal') {
            g.deleteAttribute(attrName);
          }
        }
        const count = g.getAttribute('position').count;
        _distTmpColorA.setHex(dayHex);
        _distTmpColorB.setHex(nightHex);
        const dayArr = new Float32Array(count * 3);
        const nightArr = new Float32Array(count * 3);
        const metaArr = new Float32Array(count * 2);
        for (let i = 0; i < count; i++) {
          const i3 = i * 3;
          dayArr[i3] = _distTmpColorA.r;
          dayArr[i3 + 1] = _distTmpColorA.g;
          dayArr[i3 + 2] = _distTmpColorA.b;
          nightArr[i3] = _distTmpColorB.r;
          nightArr[i3 + 1] = _distTmpColorB.g;
          nightArr[i3 + 2] = _distTmpColorB.b;
          const i2 = i * 2;
          metaArr[i2] = haze;
          metaArr[i2 + 1] = rimBoost;
        }
        g.setAttribute('aBaseColor', new THREE.BufferAttribute(dayArr, 3));
        g.setAttribute('aNightColor', new THREE.BufferAttribute(nightArr, 3));
        g.setAttribute('aMeta', new THREE.BufferAttribute(metaArr, 2));
        g.clearGroups();
        distantPieceGeos.push(g);
        rawGeo.dispose();
      }

      const _distMat4 = new THREE.Matrix4();
      const _distPos = new THREE.Vector3();
      const _distQuat = new THREE.Quaternion();
      const _distScale = new THREE.Vector3(1, 1, 1);

      function makeDistMatrix(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
        _distPos.set(x, y, z);
        _distQuat.setFromEuler(new THREE.Euler(rx, ry, rz));
        _distScale.set(sx, sy, sz);
        return _distMat4.compose(_distPos, _distQuat, _distScale);
      }

      // Helper to build a seamless 360-degree faceted low-poly mountain ridge ring
      function buildRidgeRingGeo(radius, centerZ, baseY, skirtDepth, segs, heightFn) {
        const positions = [];
        const baseR = radius - skirtDepth;
        for (let i = 0; i < segs; i++) {
          const a0 = (i / segs) * Math.PI * 2;
          const a1 = (((i + 1) % segs) / segs) * Math.PI * 2;
          const am = ((i + 0.5) / segs) * Math.PI * 2;

          const y0 = heightFn(a0);
          const y1 = heightFn(a1);
          const ym = Math.max(y0, y1, heightFn(am) + 0.5 * Math.sin(i * 1.9));

          const x0b = baseR * Math.sin(a0), z0b = centerZ - baseR * Math.cos(a0);
          const x1b = baseR * Math.sin(a1), z1b = centerZ - baseR * Math.cos(a1);
          const x0t = radius * Math.sin(a0), z0t = centerZ - radius * Math.cos(a0);
          const x1t = radius * Math.sin(a1), z1t = centerZ - radius * Math.cos(a1);
          const xmt = radius * Math.sin(am), zmt = centerZ - radius * Math.cos(am);

          // Inward-facing CCW triangles (3 facets per ridge segment)
          positions.push(
            x0b, baseY, z0b,
            x1b, baseY, z1b,
            xmt, ym, zmt,

            x0b, baseY, z0b,
            xmt, ym, zmt,
            x0t, y0, z0t,

            x1b, baseY, z1b,
            x1t, y1, z1t,
            xmt, ym, zmt
          );
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        return geo;
      }

      // 1. Far Mountain Ridge (360° panoramic ring with scenic valley saddle around a ≈ 0.042 framing sun & moon)
      const farRidgeGeo = buildRidgeRingGeo(203, 135, -8, 10, 72, (a) => {
        const delta = Math.atan2(Math.sin(a - 0.042), Math.cos(a - 0.042));
        const saddle = Math.exp(-Math.pow(delta / 0.12, 2)) * 13.5;
        const baseH = 22.0 + 5.8 * Math.sin(a * 5.0 + 0.8) + 3.2 * Math.cos(a * 11.0) + 1.8 * Math.sin(a * 3.0 - 0.6);
        return Math.max(10.0, baseH - saddle);
      });
      addDistantPiece(farRidgeGeo, new THREE.Matrix4(), 0x7b567e, 0x161a36, 0.52, 0.9);

      // 2. Iconic Snow-Capped Mt. Fuji (x = -14.5, z = -64, reaching y = 32)
      const fujiBaseGeo = new THREE.ConeGeometry(42, 34, 18, 5, false);
      const fujiPos = fujiBaseGeo.getAttribute('position');
      const fujiBodyPositions = [];
      const fujiSnowPositions = [];
      const fujiNonIdx = fujiBaseGeo.toNonIndexed();
      const fp = fujiNonIdx.getAttribute('position');
      for (let i = 0; i < fp.count; i += 3) {
        const ax = fp.getX(i), ay = fp.getY(i), az = fp.getZ(i);
        const bx = fp.getX(i + 1), by = fp.getY(i + 1), bz = fp.getZ(i + 1);
        const cx = fp.getX(i + 2), cy = fp.getY(i + 2), cz = fp.getZ(i + 2);
        // Flatten summit into classic volcanic crater profile (top y = +17 in local space -> world y = 32)
        const clampSummit = (vx, vy, vz) => {
          const wy = vy + 15.0; // shift so cone base is at -2, apex at +32
          const ridge = 1.0 + 0.045 * Math.sin(Math.atan2(vz, vx) * 7.0);
          if (wy > 29.8) {
            return [vx * 1.15, 29.8, vz * 1.15];
          }
          return [vx * ridge, wy, vz * ridge];
        };
        const pA = clampSummit(ax, ay, az);
        const pB = clampSummit(bx, by, bz);
        const pC = clampSummit(cx, cy, cz);
        const avgY = (pA[1] + pB[1] + pC[1]) / 3;
        const snowThresh = 22.4 + 1.15 * Math.sin(Math.atan2(pA[2], pA[0]) * 5.0);
        const targetArr = avgY >= snowThresh ? fujiSnowPositions : fujiBodyPositions;
        targetArr.push(...pA, ...pB, ...pC);
      }
      fujiBaseGeo.dispose();
      fujiNonIdx.dispose();

      const fujiBodyGeo = new THREE.BufferGeometry();
      fujiBodyGeo.setAttribute('position', new THREE.Float32BufferAttribute(fujiBodyPositions, 3));
      addDistantPiece(fujiBodyGeo, makeDistMatrix(-14.5, 0, -64), 0x6b4e7c, 0x151934, 0.46, 0.85);

      const fujiSnowGeo = new THREE.BufferGeometry();
      fujiSnowGeo.setAttribute('position', new THREE.Float32BufferAttribute(fujiSnowPositions, 3));
      addDistantPiece(fujiSnowGeo, makeDistMatrix(-14.5, 0, -64), 0xffe3d0, 0x737da6, 0.24, 1.25);

      // 3. Mid-Distant Kyoto Foothills (360° panoramic ring at zLocal = -36, dipping slightly near street center)
      const midRidgeGeo = buildRidgeRingGeo(171, 135, -8, 9, 72, (a) => {
        const delta = Math.atan2(Math.sin(a - 0.02), Math.cos(a - 0.02));
        const centerDip = Math.exp(-Math.pow(delta / 0.10, 2)) * 5.5;
        const h = 13.5 + 3.6 * Math.sin(a * 6.0 - 0.5) + 2.2 * Math.cos(a * 13.0);
        return Math.max(7.2, h - centerDip);
      });
      addDistantPiece(midRidgeGeo, new THREE.Matrix4(), 0x5c3c5a, 0x13162e, 0.34, 1.0);

      // 4. 5-Story Kyoto Pagoda Silhouette (Gojū-no-tō) on left ridge (x = -9.8, y = 9.2, z = -28)
      const pagX = -9.8, pagY = 9.2, pagZ = -28;
      for (let tier = 0; tier < 5; tier++) {
        const ty = pagY + tier * 2.15;
        const coreW = 2.1 - tier * 0.22;
        const eaveW = 3.6 - tier * 0.30;
        addDistantPiece(
          new THREE.BoxGeometry(coreW, 1.65, coreW),
          makeDistMatrix(pagX, ty + 0.82, pagZ),
          0x543452, 0x111329, 0.26, 1.2
        );
        addDistantPiece(
          new THREE.ConeGeometry(eaveW * 0.72, 0.85, 4),
          makeDistMatrix(pagX, ty + 1.85, pagZ, 0, Math.PI / 4, 0),
          0x462844, 0x0e1022, 0.24, 1.35
        );
      }
      // Sōrin spire
      addDistantPiece(
        new THREE.CylinderGeometry(0.08, 0.16, 3.2, 6),
        makeDistMatrix(pagX, pagY + 5 * 2.15 + 1.1, pagZ),
        0x462844, 0x0e1022, 0.22, 1.4
      );

      // 5. Distant Right-Hillside Japanese Radio/Transmission Pylon + Rooftops + Pines
      const pylonX = 14.8, pylonY = 8.8, pylonZ = -26;
      addDistantPiece(
        new THREE.CylinderGeometry(0.18, 0.85, 11.8, 4),
        makeDistMatrix(pylonX, pylonY + 5.9, pylonZ, 0, Math.PI / 4, 0),
        0x52344f, 0x12152b, 0.28, 1.25
      );
      [pylonY + 7.2, pylonY + 9.6].forEach((armY, aIdx) => {
        addDistantPiece(
          new THREE.BoxGeometry(2.8 - aIdx * 0.7, 0.16, 0.22),
          makeDistMatrix(pylonX, armY, pylonZ),
          0x52344f, 0x12152b, 0.28, 1.3
        );
      });

      // Small distant gable town rooftops nestled on the right & left foothills
      [
        { x: 12.2, y: 8.6, z: -25.5, w: 3.4, h: 2.2 },
        { x: 16.8, y: 8.9, z: -26.2, w: 3.0, h: 2.0 },
        { x: 20.4, y: 9.2, z: -27.0, w: 3.6, h: 2.4 },
        { x: -15.5, y: 9.4, z: -26.5, w: 3.2, h: 2.1 }
      ].forEach((rt) => {
        addDistantPiece(
          new THREE.BoxGeometry(rt.w, rt.h, 2.4),
          makeDistMatrix(rt.x, rt.y + rt.h * 0.5, rt.z),
          0x694662, 0x141730, 0.30, 1.0
        );
        addDistantPiece(
          new THREE.ConeGeometry(rt.w * 0.72, 1.2, 4),
          makeDistMatrix(rt.x, rt.y + rt.h + 0.55, rt.z, 0, Math.PI / 4, 0),
          0x4c3049, 0x0f1226, 0.28, 1.2
        );
      });

      // Minimalist conical pines along the foothill ridges
      [
        { x: -13.2, y: 9.6, z: -25, s: 1.15 },
        { x: -6.4, y: 8.8, z: -25, s: 0.95 },
        { x: 9.6, y: 8.4, z: -25, s: 0.90 },
        { x: 18.6, y: 9.4, z: -25, s: 1.20 },
        { x: -24.8, y: 11.2, z: -25, s: 1.30 }
      ].forEach((pn) => {
        addDistantPiece(
          new THREE.ConeGeometry(1.1 * pn.s, 3.4 * pn.s, 6),
          makeDistMatrix(pn.x, pn.y + 1.5 * pn.s, pn.z),
          0x48314c, 0x0e1125, 0.28, 1.05
        );
      });

      // 6. Distant Hilltop Shrine Torii Gate Silhouette (x = -21.5, y = 11.5, z = -24)
      const torX = -21.5, torY = 11.5, torZ = -24;
      [-1.35, 1.35].forEach((tx) => {
        addDistantPiece(
          new THREE.CylinderGeometry(0.18, 0.22, 4.2, 6),
          makeDistMatrix(torX + tx, torY + 2.1, torZ),
          0x78394f, 0x17142b, 0.26, 1.3
        );
      });
      addDistantPiece(
        new THREE.BoxGeometry(4.3, 0.34, 0.36),
        makeDistMatrix(torX, torY + 4.15, torZ),
        0x78394f, 0x17142b, 0.25, 1.35
      );
      addDistantPiece(
        new THREE.BoxGeometry(3.4, 0.24, 0.28),
        makeDistMatrix(torX, torY + 3.25, torZ),
        0x78394f, 0x17142b, 0.26, 1.25
      );

      const mergedDistantGeo = mergeGeometries(distantPieceGeos, false);
      for (let i = 0; i < distantPieceGeos.length; i++) distantPieceGeos[i].dispose();
      const distantVistaMesh = new THREE.Mesh(mergedDistantGeo, distantLayerMat);
      distantVistaMesh.renderOrder = 6;
      distantVistaMesh.matrixAutoUpdate = false;
      distantVistaMesh.updateMatrix();
      distantHorizonGroup.add(distantVistaMesh);

      // 7. 3D Sculpted Cel-Shaded Floating Clouds
      const distantCloudMat = new THREE.ShaderMaterial({
        uniforms: {
          uLightDir: sharedUniforms.uLightDir,
          uNightFactor: sharedUniforms.uNightFactor
        },
        vertexShader: `
          varying vec3 vWorldNormal;
          void main() {
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uLightDir;
          uniform float uNightFactor;
          varying vec3 vWorldNormal;

          void main() {
            vec3 N = normalize(vWorldNormal);
            // Sunset clouds are lit warmly from below/horizon and cool lavender on top
            float bottomWarm = clamp(-N.y * 0.6 + 0.4 + dot(N, uLightDir) * 0.25, 0.0, 1.0);
            vec3 dayCol;
            if (bottomWarm > 0.62) {
              dayCol = vec3(1.0, 0.905, 0.72);
            } else if (bottomWarm > 0.34) {
              dayCol = vec3(0.96, 0.64, 0.59);
            } else {
              dayCol = vec3(0.56, 0.42, 0.58);
            }
            vec3 nightCol = mix(vec3(0.11, 0.13, 0.26), vec3(0.20, 0.23, 0.40), bottomWarm);
            vec3 col = mix(dayCol, nightCol, uNightFactor);
            float alpha = mix(0.86, 0.46, uNightFactor);
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        fog: false
      });

      const distantCloudsGroup = new THREE.Group();
      distantHorizonGroup.add(distantCloudsGroup);
      const distantClouds = [];
      const cloudDefs = [
        { x: -38, y: 27, z: -50, s: 1.25, speed: 0.22 },
        { x: -10, y: 33, z: -56, s: 1.10, speed: 0.16 },
        { x: 18, y: 24, z: -44, s: 1.35, speed: 0.26 },
        { x: 44, y: 31, z: -52, s: 1.15, speed: 0.19 },
        { x: -54, y: 22, z: -38, s: 0.95, speed: 0.24 },
        { x: 4, y: 37, z: -58, s: 1.05, speed: 0.14 }
      ];
      cloudDefs.forEach((cd, cIdx) => {
        const lobes = [];
        for (let l = 0; l < 5; l++) {
          const lobeGeo = new THREE.DodecahedronGeometry(1.0, 0);
          const lx = (l - 2) * 1.45;
          const ly = l === 2 ? 0.55 : (l === 1 || l === 3 ? 0.28 : 0.0);
          const lz = Math.sin(cIdx * 2.1 + l) * 0.45;
          const lsx = (l === 2 ? 2.1 : 1.55) * cd.s;
          const lsy = (l === 2 ? 0.95 : 0.68) * cd.s;
          const lsz = 1.15 * cd.s;
          lobeGeo.scale(lsx, lsy, lsz);
          lobeGeo.translate(lx * cd.s, ly * cd.s, lz * cd.s);
          const nonIdx = lobeGeo.index ? lobeGeo.toNonIndexed() : lobeGeo.clone();
          lobeGeo.dispose();
          lobes.push(nonIdx);
        }
        const cloudGeo = mergeGeometries(lobes, false);
        for (let l = 0; l < lobes.length; l++) lobes[l].dispose();
        const cloudMesh = new THREE.Mesh(cloudGeo, distantCloudMat);
        cloudMesh.position.set(cd.x, cd.y, cd.z);
        cloudMesh.renderOrder = 7;
        distantCloudsGroup.add(cloudMesh);
        distantClouds.push({ mesh: cloudMesh, speed: cd.speed });
      });

      // 3C. PLEASANT SUNSET ATMOSPHERE (Day-only: Light Shafts, Sun Motes & Gliding Swallows)
      const sunsetBeamGeos = [];
      const beamPositions = [
        { x: 0.4, y: 6.8, z: 36.8 },
        { x: -0.3, y: 6.8, z: 20.6 },
        { x: 0.2, y: 6.8, z: 5.0 },
        { x: -0.4, y: 6.8, z: -8.5 },
        { x: 0.3, y: 6.8, z: -24.5 }
      ];
      beamPositions.forEach((bp) => {
        const bg = new THREE.PlaneGeometry(5.8, 16.5);
        bg.rotateZ(-0.44);
        bg.rotateY(0.18);
        bg.translate(bp.x, bp.y, bp.z);
        const nonIdx = bg.index ? bg.toNonIndexed() : bg.clone();
        bg.dispose();
        sunsetBeamGeos.push(nonIdx);
      });
      const mergedBeamGeo = mergeGeometries(sunsetBeamGeos, false);
      for (let i = 0; i < sunsetBeamGeos.length; i++) sunsetBeamGeos[i].dispose();

      const sunsetBeamsMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: sharedUniforms.uTime
        },
        vertexShader: `
          varying vec2 vUv;
          varying float vFogDepth;
          void main() {
            vUv = uv;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vFogDepth = -mvPos.z;
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          varying vec2 vUv;
          varying float vFogDepth;
          void main() {
            float xSoft = sin(vUv.x * 3.14159265);
            xSoft = pow(max(xSoft, 0.0), 1.8);
            float ySoft = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
            float shimmer = 0.88 + 0.12 * sin(uTime * 0.75 + vUv.x * 4.0);
            float distFade = smoothstep(5.0, 15.0, vFogDepth) * (1.0 - smoothstep(55.0, 95.0, vFogDepth));
            float alpha = xSoft * ySoft * shimmer * distFade * 0.085;
            if (alpha < 0.002) discard;
            gl_FragColor = vec4(1.0, 0.78, 0.48, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false
      });

      const sunsetBeamsMesh = new THREE.Mesh(mergedBeamGeo, sunsetBeamsMat);
      sunsetBeamsMesh.renderOrder = 4;
      sunsetBeamsMesh.visible = !perfTier.reducedMotion;
      sunsetBeamsMesh.matrixAutoUpdate = false;
      sunsetBeamsMesh.updateMatrix();
      scene.add(sunsetBeamsMesh);

      // Floating Golden-Hour Sun Motes (1 THREE.Points draw call, GPU-animated)
      const SUN_MOTE_COUNT = perfTier.tier === 'low' ? 45 : perfTier.tier === 'medium' ? 75 : 110;
      const motePos = new Float32Array(SUN_MOTE_COUNT * 3);
      const motePhase = new Float32Array(SUN_MOTE_COUNT);
      const moteSize = new Float32Array(SUN_MOTE_COUNT);
      for (let i = 0; i < SUN_MOTE_COUNT; i++) {
        const h1 = Math.sin(i * 73.1 + 19.3) * 43758.5453;
        const r1 = h1 - Math.floor(h1);
        const h2 = Math.sin(i * 151.7 + 83.9) * 43758.5453;
        const r2 = h2 - Math.floor(h2);
        const h3 = Math.sin(i * 293.3 + 41.7) * 43758.5453;
        const r3 = h3 - Math.floor(h3);
        motePos[i * 3] = (r1 - 0.5) * 8.4;
        motePos[i * 3 + 1] = 0.6 + r2 * 6.6;
        motePos[i * 3 + 2] = 54.0 - r3 * 104.0;
        motePhase[i] = (r1 + r2) * Math.PI * 2;
        moteSize[i] = 2.6 + r3 * 3.4;
      }
      const sunMotesGeo = new THREE.BufferGeometry();
      sunMotesGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
      sunMotesGeo.setAttribute('aPhase', new THREE.BufferAttribute(motePhase, 1));
      sunMotesGeo.setAttribute('aSize', new THREE.BufferAttribute(moteSize, 1));

      const sunMotesMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: sharedUniforms.uTime
        },
        vertexShader: `
          attribute float aPhase;
          attribute float aSize;
          uniform float uTime;
          varying float vAlpha;
          void main() {
            vec3 p = position;
            p.x += sin(uTime * 0.45 + aPhase) * 0.28;
            p.y += cos(uTime * 0.35 + aPhase * 1.3) * 0.22;
            p.z += sin(uTime * 0.25 + aPhase * 0.7) * 0.18;
            vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
            float dist = -mvPos.z;
            float distFade = smoothstep(2.0, 9.0, dist) * (1.0 - smoothstep(42.0, 78.0, dist));
            float twinkle = 0.48 + 0.52 * sin(uTime * 1.4 + aPhase);
            vAlpha = distFade * twinkle * 0.75;
            gl_PointSize = aSize * (28.0 / max(dist, 6.0));
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float soft = pow(1.0 - d * 2.0, 1.6);
            gl_FragColor = vec4(1.0, 0.88, 0.62, soft * vAlpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false
      });
      const sunMotesPoints = new THREE.Points(sunMotesGeo, sunMotesMat);
      sunMotesPoints.renderOrder = 4;
      scene.add(sunMotesPoints);

      // Distant Gliding Sunset Swallows (1 merged mesh inside distantHorizonGroup, GPU-animated)
      const BIRD_COUNT = 7;
      const birdPosArr = [];
      const birdCenterArr = [];
      const birdWingArr = [];
      const birdPhaseArr = [];
      for (let b = 0; b < BIRD_COUNT; b++) {
        const bx = -22 + b * 6.8 + Math.sin(b * 2.3) * 2.4;
        const by = 19.5 + (b % 3) * 3.8 + Math.cos(b * 1.7) * 1.2;
        const bz = -36 - (b % 4) * 3.2;
        const bPhase = b * 1.15;
        const span = 0.85 + (b % 3) * 0.16;
        // Left wing triangle (tip, root front, root back)
        const tris = [
          [-span, 0.0, 0.05, -1.0], [0.0, 0.0, 0.22, 0.0], [0.0, 0.0, -0.14, 0.0],
          // Right wing triangle
          [span, 0.0, 0.05, 1.0], [0.0, 0.0, -0.14, 0.0], [0.0, 0.0, 0.22, 0.0]
        ];
        for (let v = 0; v < tris.length; v++) {
          birdPosArr.push(tris[v][0], tris[v][1], tris[v][2]);
          birdCenterArr.push(bx, by, bz);
          birdWingArr.push(tris[v][3]);
          birdPhaseArr.push(bPhase);
        }
      }
      const distantBirdsGeo = new THREE.BufferGeometry();
      distantBirdsGeo.setAttribute('position', new THREE.Float32BufferAttribute(birdPosArr, 3));
      distantBirdsGeo.setAttribute('aBirdCenter', new THREE.Float32BufferAttribute(birdCenterArr, 3));
      distantBirdsGeo.setAttribute('aWingSide', new THREE.Float32BufferAttribute(birdWingArr, 1));
      distantBirdsGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(birdPhaseArr, 1));

      const distantBirdsMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: sharedUniforms.uTime,
          uSunsetRimColor: sharedUniforms.uSunRimColor
        },
        vertexShader: `
          attribute vec3 aBirdCenter;
          attribute float aWingSide;
          attribute float aPhase;
          uniform float uTime;
          varying float vWing;
          void main() {
            vWing = abs(aWingSide);
            vec3 local = position;
            float flap = sin(uTime * 5.0 + aPhase) * 0.28;
            local.y += abs(aWingSide) * flap;
            float glideX = mod(aBirdCenter.x + uTime * 1.15 + 36.0, 72.0) - 36.0;
            float glideY = aBirdCenter.y + sin(uTime * 0.7 + aPhase) * 0.55;
            vec3 worldOff = vec3(glideX, glideY, aBirdCenter.z) + local;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(worldOff, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uSunsetRimColor;
          varying float vWing;
          void main() {
            vec3 col = mix(vec3(0.275, 0.157, 0.243), uSunsetRimColor, vWing * 0.28);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        side: THREE.DoubleSide,
        fog: false
      });

      const distantBirdsMesh = new THREE.Mesh(distantBirdsGeo, distantBirdsMat);
      distantBirdsMesh.renderOrder = 8;
      distantHorizonGroup.add(distantBirdsMesh);

      // 4. CAMERA-LOCKED 45° SCREEN-SPACE HALFTONE GLSL SHADERS
      const halftoneGLSL = `
        float screenHalftone(float pitch, float r) {
          if (r <= 0.001) return 0.0;
          vec2 p = gl_FragCoord.xy / pitch;
          float c45 = 0.70710678;
          vec2 rp = vec2(p.x * c45 - p.y * c45, p.x * c45 + p.y * c45);
          float dist = length(fract(rp) - 0.5);
          float aa = clamp(1.15 / pitch, 0.02, 0.14);
          return 1.0 - smoothstep(r - aa, r + aa, dist);
        }
      `;

      const commonVert = `
        varying vec3 vWorldNormal;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        varying vec2 vUv;
        varying float vFogDepth;

        void main() {
          vUv = uv;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vec4 mvPos = viewMatrix * worldPos;
          vViewNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          vFogDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `;

      const archFrag = `
        uniform vec3 uBaseColor;
        uniform vec3 uInkColor;
        uniform vec3 uAmbientTint;
        uniform vec3 uShadowTint;
        uniform vec3 uLightDir;
        uniform vec3 uSunBackDir;
        uniform vec3 uSunRimColor;
        uniform vec3 uFogColor;
        uniform float uFogDensitySq;
        uniform float uNightFactor;
        uniform float uHatchMode;
        uniform float uHatchScale;
        uniform float uDotScale;

        varying vec3 vWorldNormal;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        varying vec2 vUv;
        varying float vFogDepth;

        ${halftoneGLSL}

        void main() {
          vec3 N = normalize(vWorldNormal);
          float NdotL = dot(N, uLightDir);
          vec3 litBase = uBaseColor * uAmbientTint;
          vec3 col;

          if (uNightFactor > 0.5) {
            float light = clamp(NdotL * 0.52 + 0.54, 0.0, 1.0);
            float shadowAmt = smoothstep(0.76, 0.16, light);
            float dotMask = screenHalftone(uDotScale, shadowAmt * 0.50);
            vec3 darkTone = mix(litBase, uShadowTint, 0.84);
            col = mix(litBase, darkTone, dotMask * 0.78);
            if (light < 0.26) {
              col = mix(col, uShadowTint, 0.54);
            }
          } else {
            float light = clamp(NdotL * 0.5 + 0.5 + 0.17 * max(N.z, 0.0) + 0.07 * max(N.y, 0.0), 0.0, 1.0);
            float bandHi = smoothstep(0.59, 0.63, light);
            float bandMid = smoothstep(0.32, 0.36, light);
            float shadowDot = screenHalftone(uDotScale, 0.32);
            vec3 shadowCol = mix(litBase, uShadowTint, 0.54);
            shadowCol = mix(shadowCol, uInkColor, shadowDot * 0.16);
            vec3 midCol = mix(litBase, uShadowTint, 0.20);
            vec3 hiCol = litBase * vec3(1.06, 0.97, 0.86) + vec3(0.055, 0.028, 0.005);
            col = mix(shadowCol, midCol, bandMid);
            col = mix(col, hiCol, bandHi);
          }

          float hatchFade = mix(0.72, 1.0, uNightFactor);
          if (uHatchMode > 0.5 && uHatchMode < 1.5) {
            float vLine = abs(fract(vUv.x * uHatchScale) - 0.5);
            col = mix(col, uInkColor, smoothstep(0.08, 0.03, vLine) * 0.40 * hatchFade);
          } else if (uHatchMode >= 1.5 && uHatchMode < 2.5) {
            float hLine = abs(fract(vUv.y * uHatchScale) - 0.5);
            col = mix(col, uInkColor, smoothstep(0.09, 0.035, hLine) * 0.48 * hatchFade);
          } else if (uHatchMode >= 2.5 && uHatchMode < 3.5) {
            // Bamboo sudare / fine horizontal reed weave
            float sLine = abs(fract(vUv.y * uHatchScale) - 0.5);
            col = mix(col, uInkColor, smoothstep(0.14, 0.045, sLine) * 0.52 * hatchFade);
          } else if (uHatchMode >= 3.5) {
            // Kyoto stone block / mortar courses
            float row = floor(vUv.y * uHatchScale);
            float hLine = abs(fract(vUv.y * uHatchScale) - 0.5);
            float vLine = abs(fract(vUv.x * (uHatchScale * 0.48) + mod(row, 2.0) * 0.5) - 0.5);
            float mortar = max(smoothstep(0.07, 0.025, hLine), smoothstep(0.055, 0.02, vLine));
            col = mix(col, uInkColor, mortar * 0.34 * hatchFade);
          }

          // Crisp golden sunset rim in Day / warm lantern rim in Night
          if (uNightFactor > 0.5) {
            float upRim = smoothstep(0.35, 0.95, N.y);
            col += vec3(0.09, 0.08, 0.14) * upRim * uNightFactor;
          } else {
            float ndotv = clamp(dot(normalize(vViewNormal), normalize(vViewDir)), 0.0, 1.0);
            float fresnel = 1.0 - ndotv;
            float sunSide = smoothstep(-0.15, 0.65, NdotL)
                          + smoothstep(0.35, 0.95, N.y) * 0.45
                          + smoothstep(0.15, 0.85, dot(N, uSunBackDir)) * 0.35;
            float rimStep = smoothstep(0.46, 0.56, fresnel * clamp(sunSide, 0.0, 1.2));
            col = mix(col, uSunRimColor, rimStep * 0.34);
          }

          float fogFactor = 1.0 - exp(-uFogDensitySq * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `;

      const archBatchedVert = `
        attribute vec3 aBaseColor;
        attribute vec3 aHatchParams;

        varying vec3 vWorldNormal;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        varying vec2 vUv;
        varying float vFogDepth;
        varying vec3 vBaseColor;
        varying vec3 vHatchParams;

        void main() {
          vUv = uv;
          vBaseColor = aBaseColor;
          vHatchParams = aHatchParams;
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vec4 mvPos = viewMatrix * worldPos;
          vViewNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          vFogDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `;

      const archBatchedFrag = `
        uniform vec3 uInkColor;
        uniform vec3 uAmbientTint;
        uniform vec3 uShadowTint;
        uniform vec3 uLightDir;
        uniform vec3 uSunBackDir;
        uniform vec3 uSunRimColor;
        uniform vec3 uFogColor;
        uniform float uFogDensitySq;
        uniform float uNightFactor;

        varying vec3 vWorldNormal;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        varying vec2 vUv;
        varying float vFogDepth;
        varying vec3 vBaseColor;
        varying vec3 vHatchParams;

        ${halftoneGLSL}

        void main() {
          vec3 N = normalize(vWorldNormal);
          float NdotL = dot(N, uLightDir);
          vec3 litBase = vBaseColor * uAmbientTint;
          vec3 col;

          if (uNightFactor > 0.5) {
            float light = clamp(NdotL * 0.52 + 0.54, 0.0, 1.0);
            float shadowAmt = smoothstep(0.76, 0.16, light);
            float dotMask = screenHalftone(vHatchParams.z, shadowAmt * 0.50);
            vec3 darkTone = mix(litBase, uShadowTint, 0.84);
            col = mix(litBase, darkTone, dotMask * 0.78);
            if (light < 0.26) {
              col = mix(col, uShadowTint, 0.54);
            }
          } else {
            float light = clamp(NdotL * 0.5 + 0.5 + 0.17 * max(N.z, 0.0) + 0.07 * max(N.y, 0.0), 0.0, 1.0);
            float bandHi = smoothstep(0.59, 0.63, light);
            float bandMid = smoothstep(0.32, 0.36, light);
            float shadowDot = screenHalftone(vHatchParams.z, 0.32);
            vec3 shadowCol = mix(litBase, uShadowTint, 0.54);
            shadowCol = mix(shadowCol, uInkColor, shadowDot * 0.16);
            vec3 midCol = mix(litBase, uShadowTint, 0.20);
            vec3 hiCol = litBase * vec3(1.06, 0.97, 0.86) + vec3(0.055, 0.028, 0.005);
            col = mix(shadowCol, midCol, bandMid);
            col = mix(col, hiCol, bandHi);
          }

          float hatchFade = mix(0.72, 1.0, uNightFactor);
          float hatchMode = vHatchParams.x;
          float hatchScale = vHatchParams.y;
          if (hatchMode > 0.5 && hatchMode < 1.5) {
            float vLine = abs(fract(vUv.x * hatchScale) - 0.5);
            col = mix(col, uInkColor, smoothstep(0.08, 0.03, vLine) * 0.40 * hatchFade);
          } else if (hatchMode >= 1.5 && hatchMode < 2.5) {
            float hLine = abs(fract(vUv.y * hatchScale) - 0.5);
            col = mix(col, uInkColor, smoothstep(0.09, 0.035, hLine) * 0.48 * hatchFade);
          } else if (hatchMode >= 2.5 && hatchMode < 3.5) {
            float sLine = abs(fract(vUv.y * hatchScale) - 0.5);
            col = mix(col, uInkColor, smoothstep(0.14, 0.045, sLine) * 0.52 * hatchFade);
          } else if (hatchMode >= 3.5) {
            float row = floor(vUv.y * hatchScale);
            float hLine = abs(fract(vUv.y * hatchScale) - 0.5);
            float vLine = abs(fract(vUv.x * (hatchScale * 0.48) + mod(row, 2.0) * 0.5) - 0.5);
            float mortar = max(smoothstep(0.07, 0.025, hLine), smoothstep(0.055, 0.02, vLine));
            col = mix(col, uInkColor, mortar * 0.34 * hatchFade);
          }

          if (uNightFactor > 0.5) {
            float upRim = smoothstep(0.35, 0.95, N.y);
            col += vec3(0.09, 0.08, 0.14) * upRim * uNightFactor;
          } else {
            float ndotv = clamp(dot(normalize(vViewNormal), normalize(vViewDir)), 0.0, 1.0);
            float fresnel = 1.0 - ndotv;
            float sunSide = smoothstep(-0.15, 0.65, NdotL)
                          + smoothstep(0.35, 0.95, N.y) * 0.45
                          + smoothstep(0.15, 0.85, dot(N, uSunBackDir)) * 0.35;
            float rimStep = smoothstep(0.46, 0.56, fresnel * clamp(sunSide, 0.0, 1.2));
            col = mix(col, uSunRimColor, rimStep * 0.34);
          }

          float fogFactor = 1.0 - exp(-uFogDensitySq * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `;

      const sakuraVert = `
        varying vec3 vWorldNormal;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        varying float vFogDepth;

        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          vec4 mvPos = viewMatrix * worldPos;
          vViewNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          vFogDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `;

      // Warm cozy Japanese lane shader (subtle stone-paver / dusk sunset reflection + gutter edges)
      const roadFrag = `
        uniform vec3 uRoadBase;
        uniform vec3 uInkColor;
        uniform vec3 uShadowTint;
        uniform vec3 uSunRimColor;
        uniform vec3 uFogColor;
        uniform float uFogDensitySq;
        uniform float uNightFactor;

        varying vec2 vUv;
        varying float vFogDepth;

        ${halftoneGLSL}

        void main() {
          float microDot = screenHalftone(5.8, 0.17);
          float edgeShade = smoothstep(0.35, 0.50, abs(vUv.x - 0.5));

          // Subtle transverse stone paver rhythm like Kyoto/Tokyo cozy lanes
          float paverRow = floor(vUv.y * 155.0);
          float paverH = abs(fract(vUv.y * 155.0) - 0.5);
          float paverV = abs(fract(vUv.x * 16.0 + mod(paverRow, 2.0) * 0.5) - 0.5);
          float joint = max(smoothstep(0.045, 0.012, paverH) * 0.12, smoothstep(0.038, 0.010, paverV) * 0.06);
          float distFade = 1.0 - smoothstep(14.0, 48.0, vFogDepth);

          vec3 col;
          if (uNightFactor > 0.5) {
            vec3 shadeCol = mix(uRoadBase, uInkColor, 0.24);
            col = mix(uRoadBase, shadeCol, microDot * 0.15 + edgeShade * 0.14 + joint * distFade);
          } else {
            vec3 shadeCol = mix(uRoadBase, uShadowTint, 0.34);
            col = mix(uRoadBase, shadeCol, microDot * 0.08 + edgeShade * 0.22 + joint * distFade * 0.85);
            // Warm golden sunset sky-reflection sheen down the center lane toward the horizon
            float centerWarm = smoothstep(0.0, 1.0, 1.0 - abs(vUv.x - 0.5) * 2.0);
            float horizonSheen = smoothstep(4.0, 65.0, vFogDepth);
            col = mix(col, uSunRimColor, centerWarm * (0.08 + 0.14 * horizonSheen));
          }

          float fogFactor = 1.0 - exp(-uFogDensitySq * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `;

      // Glossy manga/cel-shaded car shader (for the Toyota Corolla AE86 & vehicles!)
      const vehicleFrag = `
        uniform vec3 uBaseColor;
        uniform vec3 uInkColor;
        uniform vec3 uAmbientTint;
        uniform vec3 uShadowTint;
        uniform vec3 uLightDir;
        uniform vec3 uSunRimColor;
        uniform vec3 uFogColor;
        uniform float uFogDensitySq;
        uniform float uNightFactor;
        uniform float uSpecStrength;
        uniform float uDotScale;
        uniform float uDissolve;

        varying vec3 vWorldNormal;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        varying float vFogDepth;

        ${halftoneGLSL}

        void main() {
          if (uDissolve >= 0.995) discard;
          if (uDissolve > 0.004) {
            vec2 sc = gl_FragCoord.xy / 5.8;
            float c45 = 0.70710678;
            vec2 rot = vec2(sc.x * c45 - sc.y * c45, sc.x * c45 + sc.y * c45);
            float dist = length(fract(rot) - 0.5);
            float radius = mix(0.82, 0.0, uDissolve);
            if (dist > radius) discard;
          }
          vec3 N = normalize(vWorldNormal);
          float NdotL = dot(N, uLightDir);
          vec3 litBase = uBaseColor * mix(uAmbientTint, vec3(0.68, 0.72, 0.88), uNightFactor * 0.45);
          vec3 col;

          if (uNightFactor > 0.5) {
            float light = clamp(NdotL * 0.54 + 0.52, 0.0, 1.0);
            float shadowAmt = smoothstep(0.70, 0.15, light);
            float dotMask = screenHalftone(uDotScale, shadowAmt * 0.52);
            vec3 darkTone = mix(litBase, uShadowTint, 0.82);
            col = mix(litBase, darkTone, dotMask * 0.82);
            if (light < 0.25) {
              col = mix(col, uShadowTint, 0.48);
            }
          } else {
            float light = clamp(NdotL * 0.52 + 0.50 + 0.14 * max(N.z, 0.0), 0.0, 1.0);
            float bandHi = smoothstep(0.58, 0.62, light);
            float bandMid = smoothstep(0.30, 0.34, light);
            float shadowDot = screenHalftone(uDotScale, 0.30);
            vec3 shadowCol = mix(litBase, uShadowTint, 0.52);
            shadowCol = mix(shadowCol, uInkColor, shadowDot * 0.14);
            vec3 midCol = mix(litBase, uShadowTint, 0.18);
            vec3 hiCol = litBase * vec3(1.06, 0.98, 0.88) + vec3(0.04, 0.02, 0.005);
            col = mix(shadowCol, midCol, bandMid);
            col = mix(col, hiCol, bandHi);
          }

          // Crisp anime/manga cel specular highlight streak on painted body & glass
          vec3 Vn = normalize(vViewNormal);
          vec3 Vd = normalize(vViewDir);
          vec3 H = normalize(uLightDir + Vd);
          float spec = pow(max(dot(N, H), 0.0), 22.0);
          float specStep = smoothstep(0.42, 0.50, spec) * uSpecStrength;
          vec3 specCol = mix(vec3(1.0, 0.91, 0.72), vec3(1.0, 0.88, 0.68), uNightFactor);
          col = mix(col, specCol, specStep * 0.58);

          // Warm sunset top/sun rim in Day + crisp comic ink silhouette rim
          float ndotv = clamp(dot(Vn, Vd), 0.0, 1.0);
          if (uNightFactor < 0.5) {
            float fresnel = 1.0 - ndotv;
            float sunSide = smoothstep(0.0, 0.75, NdotL) + smoothstep(0.35, 0.95, N.y) * 0.5;
            float warmRim = smoothstep(0.44, 0.56, fresnel * clamp(sunSide, 0.0, 1.1));
            col = mix(col, uSunRimColor, warmRim * 0.38);
          }
          float rim = 1.0 - smoothstep(0.15, 0.27, ndotv);
          col = mix(col, uInkColor, rim * mix(0.58, 0.35, uNightFactor));

          float fogFactor = 1.0 - exp(-uFogDensitySq * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `;

      const sakuraLowPolyFrag = `
        uniform vec3 uHighlightColor;
        uniform vec3 uMidColor;
        uniform vec3 uShadowColor;
        uniform vec3 uInkColor;
        uniform vec3 uLightDir;
        uniform vec3 uSunRimColor;
        uniform vec3 uFogColor;
        uniform float uFogDensitySq;
        uniform float uNightFactor;

        varying vec3 vWorldNormal;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        varying float vFogDepth;

        ${halftoneGLSL}

        void main() {
          vec3 N = normalize(vWorldNormal);
          float NdotL = dot(N, uLightDir);
          // Gentle sunlit translucency lift so undersides of overhead sakura canopies glow warmly instead of muddying
          float backGlow = (1.0 - uNightFactor) * 0.14 * clamp(-N.y * 0.55 + 0.45, 0.0, 1.0);
          float light = clamp(NdotL * 0.52 + 0.52 + backGlow, 0.0, 1.0);

          vec3 col;
          if (uNightFactor > 0.5) {
            if (light > 0.64) {
              col = uHighlightColor;
            } else if (light > 0.36) {
              float midDot = screenHalftone(5.0, 0.24);
              col = mix(uMidColor, uShadowColor, midDot * 0.42);
            } else {
              float shDot = screenHalftone(5.0, 0.36);
              vec3 darkRose = mix(uShadowColor, uInkColor, 0.42);
              col = mix(uShadowColor, darkRose, shDot * 0.70);
            }
          } else {
            float bandHi = smoothstep(0.60, 0.64, light);
            float bandMid = smoothstep(0.33, 0.37, light);
            float midDot = screenHalftone(5.2, 0.20);
            float shDot = screenHalftone(5.2, 0.30);
            vec3 shTone = mix(uShadowColor, mix(uShadowColor, uInkColor, 0.22), shDot * 0.22);
            vec3 midTone = mix(uMidColor, uShadowColor, midDot * 0.14);
            col = mix(shTone, midTone, bandMid);
            col = mix(col, uHighlightColor, bandHi);
          }

          float ndotv = clamp(dot(normalize(vViewNormal), normalize(vViewDir)), 0.0, 1.0);
          float rim = 1.0 - smoothstep(0.12, 0.25, ndotv);
          if (uNightFactor > 0.5) {
            col = mix(col, vec3(0.98, 0.84, 0.94), rim * 0.30);
          } else {
            float sunRimMask = smoothstep(0.10, 0.75, NdotL + 0.25 * max(N.y, 0.0));
            float warmRim = (1.0 - smoothstep(0.24, 0.42, ndotv)) * sunRimMask;
            col = mix(col, uSunRimColor, warmRim * 0.55);
            col = mix(col, uInkColor, rim * (1.0 - sunRimMask * 0.7) * 0.24);
          }

          float fogFactor = 1.0 - exp(-uFogDensitySq * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `;

      const textHalftoneVert = `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `;

      const textHalftoneFrag = `
        uniform sampler2D uMap;
        uniform float uDissolve;
        uniform float uDotSize;
        uniform float uOpacityMult;
        uniform float uUseSolid;
        uniform vec3 uSolidColor;
        uniform vec4 uSolidBounds;
        uniform float uUseTint;
        uniform vec3 uTintColor;

        varying vec2 vUv;

        void main() {
          if (uDissolve >= 0.995) discard;
          vec3 rgb;
          float baseAlpha;
          if (uUseSolid > 0.5) {
            if (
              vUv.x < uSolidBounds.x || vUv.x > uSolidBounds.z ||
              vUv.y < uSolidBounds.y || vUv.y > uSolidBounds.w
            ) discard;
            rgb = uSolidColor;
            baseAlpha = 1.0;
          } else {
            vec4 tex = texture2D(uMap, vUv, -0.55);
            if (tex.a < 0.02) discard;
            rgb = uUseTint > 0.5 ? uTintColor : tex.rgb;
            baseAlpha = tex.a;
          }

          float finalAlpha = baseAlpha * uOpacityMult;

          if (uDissolve > 0.004) {
            vec2 sc = gl_FragCoord.xy / uDotSize;
            float c45 = 0.70710678;
            vec2 rot = vec2(sc.x * c45 - sc.y * c45, sc.x * c45 + sc.y * c45);
            float dist = length(fract(rot) - 0.5);

            float radius = mix(0.82, 0.0, uDissolve);
            float dotMask = 1.0 - smoothstep(radius - 0.06, radius + 0.06, dist);
            float fade = 1.0 - smoothstep(0.32, 1.0, uDissolve);
            finalAlpha *= dotMask * fade;

            if (finalAlpha < 0.02) discard;
          }

          gl_FragColor = vec4(rgb, finalAlpha);
        }
      `;

      const lightConeMat = new THREE.ShaderMaterial({
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vViewNormal;
          varying vec3 vViewDir;
          void main() {
            vUv = uv;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vViewNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          varying vec3 vViewNormal;
          varying vec3 vViewDir;

          ${halftoneGLSL}

          void main() {
            float vertFade = smoothstep(0.0, 0.78, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
            float edgeSoft = pow(abs(dot(normalize(vViewNormal), normalize(vViewDir))), 1.7);
            float ditherDot = screenHalftone(5.5, 0.36);
            float dither = mix(0.76, 1.0, ditherDot);

            float alpha = vertFade * edgeSoft * 0.25 * dither;
            vec3 warmCol = mix(vec3(1.0, 0.76, 0.38), vec3(1.0, 0.94, 0.72), vUv.y);
            gl_FragColor = vec4(warmCol, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide
      });

      const lightPoolMat = new THREE.ShaderMaterial({
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec2 vUv;

          ${halftoneGLSL}

          void main() {
            float r = length((vUv - 0.5) * 2.0);
            if (r > 1.0) discard;
            float falloff = pow(1.0 - r, 2.1);
            float dotMod = mix(0.84, 1.0, screenHalftone(5.2, falloff * 0.55));
            vec3 col = mix(vec3(1.0, 0.72, 0.34), vec3(1.0, 0.92, 0.66), falloff);
            gl_FragColor = vec4(col, falloff * 0.40 * dotMod);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });

      function makeSoftGlowMat(colorHex, maxAlpha = 0.36, side = THREE.DoubleSide) {
        return new THREE.ShaderMaterial({
          uniforms: {
            uColor: { value: new THREE.Color(colorHex) },
            uMaxAlpha: { value: maxAlpha }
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
            varying vec2 vUv;
            void main() {
              vec2 p = (vUv - 0.5) * 2.0;
              float r = length(p);
              if (r > 1.0) discard;
              float a = pow(1.0 - r, 2.2) * uMaxAlpha;
              gl_FragColor = vec4(uColor, a);
            }
          `,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side
        });
      }

      const matWarmWinGlow = makeSoftGlowMat(0xffc966, 0.34, THREE.FrontSide);
      const matLanternGlow = makeSoftGlowMat(0xffa83e, 0.54, THREE.DoubleSide);
      const matRedBeaconGlow = makeSoftGlowMat(0xff4238, 0.64, THREE.DoubleSide);
      const matVendingGlow = makeSoftGlowMat(0xffe6b3, 0.34, THREE.FrontSide);

      const unbatchedArchMats = new Set();
      const batchedArchUniforms = {
        uInkColor: sharedUniforms.uInkColor,
        uAmbientTint: sharedUniforms.uAmbientTint,
        uShadowTint: sharedUniforms.uShadowTint,
        uLightDir: sharedUniforms.uLightDir,
        uSunBackDir: sharedUniforms.uSunBackDir,
        uSunRimColor: sharedUniforms.uSunRimColor,
        uFogColor: sharedUniforms.uFogColor,
        uFogDensitySq: sharedUniforms.uFogDensitySq,
        uNightFactor: sharedUniforms.uNightFactor
      };
      const batchedArchMatFront = new THREE.ShaderMaterial({
        uniforms: batchedArchUniforms,
        vertexShader: archBatchedVert,
        fragmentShader: archBatchedFrag
      });
      const batchedArchMatDouble = new THREE.ShaderMaterial({
        uniforms: batchedArchUniforms,
        vertexShader: archBatchedVert,
        fragmentShader: archBatchedFrag,
        side: THREE.DoubleSide
      });

      function makeArchMat(baseHex, hatchMode = 0, hatchScale = 18, dotScale = 5.2, opts = {}) {
        const doubleSide = Boolean(opts && opts.doubleSide);
        const mat = new THREE.ShaderMaterial({
          uniforms: {
            uBaseColor: { value: new THREE.Color(baseHex) },
            uInkColor: sharedUniforms.uInkColor,
            uAmbientTint: sharedUniforms.uAmbientTint,
            uShadowTint: sharedUniforms.uShadowTint,
            uLightDir: sharedUniforms.uLightDir,
            uSunBackDir: sharedUniforms.uSunBackDir,
            uSunRimColor: sharedUniforms.uSunRimColor,
            uFogColor: sharedUniforms.uFogColor,
            uFogDensitySq: sharedUniforms.uFogDensitySq,
            uNightFactor: sharedUniforms.uNightFactor,
            uHatchMode: { value: hatchMode },
            uHatchScale: { value: hatchScale },
            uDotScale: { value: dotScale }
          },
          vertexShader: commonVert,
          fragmentShader: archFrag,
          side: doubleSide ? THREE.DoubleSide : THREE.FrontSide
        });
        mat.userData.archBatch = {
          color: new THREE.Color(baseHex),
          hatchMode,
          hatchScale,
          dotScale,
          doubleSide
        };
        mat.userData.noUv = hatchMode === 0;
        unbatchedArchMats.add(mat);
        return mat;
      }

      function bakeArchMaterialsForMerge(rootGroup) {
        const replacedGeos = new Set();
        const walk = (obj) => {
          if (obj !== rootGroup && obj.userData && obj.userData.dynamic) return;
          if (obj.isInstancedMesh) return;
          if (obj.isMesh && obj.geometry && obj.material && !Array.isArray(obj.material)) {
            const batch = obj.material.userData && obj.material.userData.archBatch;
            if (batch) {
              const oldGeo = obj.geometry;
              const posAttr = oldGeo.getAttribute('position');
              if (posAttr && posAttr.count > 0) {
                const geo = oldGeo.clone();
                const count = posAttr.count;
                const colorArr = new Float32Array(count * 3);
                const hatchArr = new Float32Array(count * 3);
                const r = batch.color.r;
                const g = batch.color.g;
                const b = batch.color.b;
                const hm = batch.hatchMode;
                const hs = batch.hatchScale;
                const ds = batch.dotScale;
                for (let i = 0; i < count; i++) {
                  const idx = i * 3;
                  colorArr[idx] = r;
                  colorArr[idx + 1] = g;
                  colorArr[idx + 2] = b;
                  hatchArr[idx] = hm;
                  hatchArr[idx + 1] = hs;
                  hatchArr[idx + 2] = ds;
                }
                geo.setAttribute('aBaseColor', new THREE.BufferAttribute(colorArr, 3));
                geo.setAttribute('aHatchParams', new THREE.BufferAttribute(hatchArr, 3));
                obj.geometry = geo;
                obj.material = batch.doubleSide ? batchedArchMatDouble : batchedArchMatFront;
                replacedGeos.add(oldGeo);
              }
            }
          }
          for (let i = 0; i < obj.children.length; i++) {
            walk(obj.children[i]);
          }
        };
        walk(rootGroup);

        if (replacedGeos.size > 0) {
          const remainingGeos = new Set();
          rootGroup.traverse((o) => {
            if (o.geometry) remainingGeos.add(o.geometry);
          });
          replacedGeos.forEach((g) => {
            if (!remainingGeos.has(g)) g.dispose();
          });
        }
      }

      function makeVehicleMat(baseHex, specStrength = 0.5, dotScale = 4.6, dissolveUniform = null) {
        return new THREE.ShaderMaterial({
          uniforms: {
            uBaseColor: { value: new THREE.Color(baseHex) },
            uInkColor: sharedUniforms.uInkColor,
            uAmbientTint: sharedUniforms.uAmbientTint,
            uShadowTint: sharedUniforms.uShadowTint,
            uLightDir: sharedUniforms.uLightDir,
            uSunRimColor: sharedUniforms.uSunRimColor,
            uFogColor: sharedUniforms.uFogColor,
            uFogDensitySq: sharedUniforms.uFogDensitySq,
            uNightFactor: sharedUniforms.uNightFactor,
            uSpecStrength: { value: specStrength },
            uDotScale: { value: dotScale },
            uDissolve: dissolveUniform || { value: 0.0 }
          },
          vertexShader: commonVert,
          fragmentShader: vehicleFrag
        });
      }

      // Warm Kyoto / Showa Architectural Palette (Newspaper Riso Ink + Halftones)
      const matPlaster = makeArchMat(0xf7ecda, 0, 1, 5.6);
      const matPlasterWarm = makeArchMat(0xf2dec0, 0, 1, 5.6);
      const matClapboard = makeArchMat(0xeddcc4, 2, 18, 5.0);
      const matCedarWood = makeArchMat(0xad7b54, 1, 16, 4.9);
      const matDarkWood = makeArchMat(0x694c3b, 1, 18, 4.8);
      const matBamboo = makeArchMat(0xdcb982, 3, 28, 4.9);
      const matStoneWall = makeArchMat(0xd6c7b2, 4, 10, 5.1);
      const matStone = makeArchMat(0xd8cab6, 0, 1, 5.2);
      const matRoof = makeArchMat(0x4c403c, 2, 15, 4.6);
      const matTerracottaRoof = makeArchMat(0x9b5a49, 2, 15, 4.7);
      const matBark = makeArchMat(0x523e36, 0, 1, 4.8);
      const matBarkAged = makeArchMat(0x635048, 0, 1, 4.9);
      const matBarkDark = makeArchMat(0x42312b, 0, 1, 4.8);
      const matPole = makeArchMat(0xe6dac6, 0, 1, 5.2);
      const matMetalArm = makeArchMat(0x887d76, 0, 1, 5.2);
      const matShrub = makeArchMat(0x899a6d, 0, 1, 4.8);
      const matPot = makeArchMat(0xb86f52, 0, 1, 5.0);
      const matNorenIndigo = makeArchMat(0x46526b, 0, 1, 4.8);
      const matNorenRed = makeArchMat(0xc46452, 0, 1, 4.8);
      const matNorenCream = makeArchMat(0xf6ecd8, 0, 1, 5.0);
      const matRamenInterior = makeArchMat(0x6d5748, 0, 1, 5.0);
      const matRamenCounter = makeArchMat(0xd4b68c, 1, 14, 5.0);
      const matCombiniOrange = makeArchMat(0xda8d5c, 0, 1, 5.0);
      const matCombiniGreen = makeArchMat(0x7c9c82, 0, 1, 5.0);
      const matCombiniBlue = makeArchMat(0x738fa6, 0, 1, 5.0);
      const matPokecenterWall = makeArchMat(0xf8efe0, 0, 1, 5.2);
      const matPokecenterRoof = makeArchMat(0xc96b64, 2, 16, 4.8);
      const matPokecenterArch = makeArchMat(0xd47d74, 1, 18, 4.8);

      // Train & Crossing Materials (Photo 2 inspired!)
      const matTrainYellow = makeVehicleMat(0xf3ca4d, 0.42, 4.8);
      const matTrainRoof = makeArchMat(0xdcd4c8, 0, 1, 5.2);
      const matTrainDoor = makeVehicleMat(0xd4cfc7, 0.35, 5.2);
      const matTrainBogie = makeArchMat(0x3a322e, 0, 1, 4.6);
      const matRailSteel = makeArchMat(0x7d746e, 0, 1, 5.0);
      const matRailBallast = makeArchMat(0xc4b59f, 0, 1, 4.6);
      const matWarningYellow = makeArchMat(0xf2c84b, 0, 1, 4.8);
      const matWarningBlack = makeArchMat(0x2c221d, 0, 1, 4.8);
      const matSignBlue = makeArchMat(0x4a7ea8, 0, 1, 4.9);
      const matMirrorOrange = makeArchMat(0xd97343, 0, 1, 4.9);

      // AE86 Vehicle Materials (Panda Trueno White & Charcoal Two-Tone in Newspaper Halftone!)
      // Shared dissolve uniform lets the async-loaded GLB gently halftone-fade in instead of popping.
      const ae86DissolveUniform = { value: 1.0 };
      let ae86Loaded = false;
      let ae86Reveal = 0.0;
      const matAE86Paint = makeVehicleMat(0xf7f1e3, 0.72, 4.6, ae86DissolveUniform);
      const matAE86SecondPaint = makeVehicleMat(0x302926, 0.42, 4.6, ae86DissolveUniform);
      const matAE86Black = makeVehicleMat(0x3a322e, 0.30, 4.8, ae86DissolveUniform);
      const matAE86Windows = makeVehicleMat(0x6f7f91, 0.95, 4.8, ae86DissolveUniform);
      const matAE86Tire = makeVehicleMat(0x322b28, 0.08, 4.6, ae86DissolveUniform);
      const matAE86Rims = makeVehicleMat(0xd6ccbc, 0.65, 4.8, ae86DissolveUniform);
      const matAE86Exhaust = makeVehicleMat(0xa89f94, 0.70, 4.8, ae86DissolveUniform);
      const matAE86Plate = makeVehicleMat(0xf4ecd8, 0.15, 5.0, ae86DissolveUniform);
      const matAE86Headlight = new THREE.MeshBasicMaterial({ color: 0xfef5dc, transparent: true, opacity: 0.0 });
      const matAE86Taillight = new THREE.MeshBasicMaterial({ color: 0xc94d42, transparent: true, opacity: 0.0 });
      const matAE86TurnLight = new THREE.MeshBasicMaterial({ color: 0xe69a3e, transparent: true, opacity: 0.0 });
      const matVanBlack = makeVehicleMat(0x3a322e, 0.30, 4.8);
      const matVanWindows = makeVehicleMat(0x6f7f91, 0.95, 4.8);
      const matVanTaillight = new THREE.MeshBasicMaterial({ color: 0xc94d42 });

      // Deduplicated shared lantern & street lamp materials
      const matLanternCream = new THREE.MeshBasicMaterial({ color: 0xfce6c4 });
      const matLanternRed = new THREE.MeshBasicMaterial({ color: 0xd96454 });
      const matLanternYellow = new THREE.MeshBasicMaterial({ color: 0xf7d265 });
      const matLanternOrange = new THREE.MeshBasicMaterial({ color: 0xef8242 });
      const matLampLens = new THREE.MeshBasicMaterial({ color: THEMES.day.lampLensOffHex });

      function makeSakuraMat(hiCol, midCol, shCol) {
        const m = new THREE.ShaderMaterial({
          uniforms: {
            uHighlightColor: { value: hiCol.clone() },
            uMidColor: { value: midCol.clone() },
            uShadowColor: { value: shCol.clone() },
            uInkColor: sharedUniforms.uInkColor,
            uLightDir: sharedUniforms.uLightDir,
            uSunRimColor: sharedUniforms.uSunRimColor,
            uFogColor: sharedUniforms.uFogColor,
            uFogDensitySq: sharedUniforms.uFogDensitySq,
            uNightFactor: sharedUniforms.uNightFactor
          },
          vertexShader: sakuraVert,
          fragmentShader: sakuraLowPolyFrag
        });
        m.userData.noUv = true;
        return m;
      }

      const sakuraMat = makeSakuraMat(
        THEMES.day.sakuraHighlight,
        THEMES.day.sakuraMid,
        THEMES.day.sakuraShadow
      );
      const sakuraPaleMat = makeSakuraMat(
        THEMES.day.sakuraPaleHighlight,
        THEMES.day.sakuraPaleMid,
        THEMES.day.sakuraPaleShadow
      );
      const sakuraDeepMat = makeSakuraMat(
        THEMES.day.sakuraDeepHighlight,
        THEMES.day.sakuraDeepMid,
        THEMES.day.sakuraDeepShadow
      );

      const roadMat = new THREE.ShaderMaterial({
        uniforms: {
          uRoadBase: { value: THEMES.day.roadBase.clone() },
          uInkColor: sharedUniforms.uInkColor,
          uShadowTint: sharedUniforms.uShadowTint,
          uSunRimColor: sharedUniforms.uSunRimColor,
          uFogColor: sharedUniforms.uFogColor,
          uFogDensitySq: sharedUniforms.uFogDensitySq,
          uNightFactor: sharedUniforms.uNightFactor
        },
        vertexShader: commonVert,
        fragmentShader: roadFrag
      });

      const matPaperGround = new THREE.MeshBasicMaterial({ color: THEMES.day.groundHex });
      const matCleanCurb = new THREE.MeshBasicMaterial({ color: THEMES.day.curbHex });
      const whiteLineMat = new THREE.MeshBasicMaterial({ color: THEMES.day.roadLineHex });
      const centerDashMat = new THREE.MeshBasicMaterial({ color: THEMES.day.roadDashHex });
      const edgeInkMat = new THREE.LineBasicMaterial({ color: THEMES.day.inkHex });
      const vehicleEdgeMat = new THREE.LineBasicMaterial({
        color: THEMES.day.inkHex,
        transparent: true,
        opacity: 0.72
      });
      const ae86EdgeMat = new THREE.LineBasicMaterial({
        color: THEMES.day.inkHex,
        transparent: true,
        opacity: 0.0
      });
      const barkEdgeMat = new THREE.LineBasicMaterial({
        color: THEMES.day.inkHex,
        transparent: true,
        opacity: 0.34
      });
      const sakuraEdgeMat = new THREE.LineBasicMaterial({
        color: THEMES.day.sakuraEdgeHex,
        transparent: true,
        opacity: 0.28
      });
      const solidInkMat = new THREE.MeshBasicMaterial({ color: THEMES.day.inkHex });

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

      function addEdges(mesh, angle = 24, mat = edgeInkMat) {
        mesh.add(new THREE.LineSegments(getCachedEdges(mesh.geometry, angle), mat));
        return mesh;
      }

      const themedSignMats = [];
      const dynamicNightMeshes = [];

      const buildingBoxes = [];
      const fenceBoxes = [];
      const obstacleBoxes = [];

      function registerBox(obj, targetList, expand = 0.0) {
        obj.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(obj);
        if (expand > 0) box.expandByScalar(expand);
        targetList.push(box);
        return box;
      }

      const world = new THREE.Group();
      scene.add(world);

      // 5. COZY JAPANESE STONE-EDGED STREET, SIDEWALKS, DRAINS & CROSSING BREAK
      const baseGround = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), matPaperGround);
      baseGround.rotation.x = -Math.PI / 2;
      baseGround.position.set(0, -0.02, -15);
      world.add(baseGround);

      // Narrower, warmer cozy lane (7.2m wide)
      const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 114.4), roadMat);
      roadMesh.rotation.x = -Math.PI / 2;
      roadMesh.position.set(0, 0.01, 8.8);
      world.add(roadMesh);

      // Crisp warm-white road edge markings (broken cleanly across the fumikiri crossing at z = -24.5)
      [-3.26, 3.26].forEach((lx) => {
        // Segment 1: z = 65 down to -21.5
        const lineA = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 86.5), whiteLineMat);
        lineA.rotation.x = -Math.PI / 2;
        lineA.position.set(lx, 0.016, 21.75);
        world.add(lineA);

        // Segment 2: z = -27.5 down to -48.2
        const lineB = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 20.7), whiteLineMat);
        lineB.rotation.x = -Math.PI / 2;
        lineB.position.set(lx, 0.016, -37.85);
        world.add(lineB);
      });

      // Subtle center dashes (skipping fumikiri zone z = -20..-29)
      for (let z = 58; z >= -42; z -= 6.5) {
        if (z < -19.5 && z > -29.5) continue;
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.10, 2.3), centerDashMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(0, 0.016, z);
        world.add(dash);
      }

      // White stop line right before the railway crossing (Photo 2!)
      const crossingStopLine = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.28), whiteLineMat);
      crossingStopLine.rotation.x = -Math.PI / 2;
      crossingStopLine.position.set(-1.55, 0.017, -20.5);
      world.add(crossingStopLine);

      // Subtle roadside drainage grates & circular manhole covers
      [48, 34, 18, 2, -14, -34].forEach((mz, idx) => {
        const mx = idx % 2 === 0 ? -2.95 : 2.95;
        const grate = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.014, 0.72), matStone), 30);
        grate.position.set(mx, 0.014, mz);
        world.add(grate);
      });
      [41.5, 11.0, -7.5, -36.0].forEach((mz, idx) => {
        const mh = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.014, 12), matStone), 35);
        mh.position.set(idx % 2 === 0 ? -1.4 : 1.2, 0.014, mz);
        world.add(mh);
      });

      // Crosswalk at destination end (z = -46.8)
      for (let cx = -2.65; cx <= 2.7; cx += 0.80) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 2.35), whiteLineMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(cx, 0.017, -46.8);
        world.add(stripe);
      }

      // Cozy raised stone curbs/sidewalks (split cleanly around the fumikiri railway crossing z = -27.4..-21.6)
      [-4.25, 4.25].forEach((sx) => {
        const swFront = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 87.6), matCleanCurb), 30);
        swFront.position.set(sx, 0.07, 22.2);
        world.add(swFront);

        const swBack = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 20.8), matCleanCurb), 30);
        swBack.position.set(sx, 0.07, -37.8);
        world.add(swBack);
      });

      // 6. WARM SHOJI / MULTI-PANE WINDOWS, PAPER LANTERNS, BAMBOO BLINDS & SHOP TEXTURES
      function createWindowCanvasTex(mode, warmHex = '#ffd078') {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 128;
        const ctx = c.getContext('2d');

        if (mode === 'riso') {
          const grad = ctx.createLinearGradient(0, 0, 0, 128);
          grad.addColorStop(0, '#706896');
          grad.addColorStop(0.52, '#c98188');
          grad.addColorStop(1, '#f5b887');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, 128, 128);

          // Warm sunset cream-gold diagonal skylight reflection
          ctx.strokeStyle = 'rgba(255, 242, 214, 0.72)';
          ctx.lineWidth = 10;
          ctx.beginPath();
          ctx.moveTo(14, 96); ctx.lineTo(96, 14);
          ctx.moveTo(46, 118); ctx.lineTo(118, 46);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(45, 31, 43, 0.28)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(22, 108); ctx.lineTo(108, 22);
          ctx.stroke();
        } else if (mode === 'shojiDay') {
          // Warm glowing paper shoji screen behind kōshi wood lattice
          const grad = ctx.createLinearGradient(0, 0, 0, 128);
          grad.addColorStop(0, '#fde8cc');
          grad.addColorStop(1, '#eac09a');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, 128, 128);
          ctx.strokeStyle = 'rgba(84, 58, 42, 0.55)';
          ctx.lineWidth = 3;
          for (let x = 16; x < 128; x += 16) {
            ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
          }
          for (let y = 32; y < 128; y += 32) {
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke();
          }
        } else if (mode === 'nightLit') {
          const grad = ctx.createRadialGradient(64, 58, 10, 64, 64, 88);
          grad.addColorStop(0, '#fff7d4');
          grad.addColorStop(0.55, warmHex);
          grad.addColorStop(1, '#e08b32');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, 128, 128);
        } else {
          ctx.fillStyle = '#181a2c';
          ctx.fillRect(0, 0, 128, 128);
          ctx.strokeStyle = 'rgba(180, 165, 195, 0.16)';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(18, 98); ctx.lineTo(98, 18);
          ctx.stroke();
        }

        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      }

      const winTexRiso = createWindowCanvasTex('riso');
      const winTexShojiDay = createWindowCanvasTex('shojiDay');
      let _winTexNightOff = null;
      let _winTexNightLitPalettes = null;
      function getWinTexNightOff() {
        if (!_winTexNightOff) _winTexNightOff = createWindowCanvasTex('nightOff');
        return _winTexNightOff;
      }
      function getWinTexNightLitPalettes() {
        if (!_winTexNightLitPalettes) {
          _winTexNightLitPalettes = [
            createWindowCanvasTex('nightLit', '#ffd078'),
            createWindowCanvasTex('nightLit', '#ffb352'),
            createWindowCanvasTex('nightLit', '#ffebc0')
          ];
        }
        return _winTexNightLitPalettes;
      }

      // 6 deduplicated shared window materials (enables static geometry merging across all buildings)
      const winMatShojiLit = new THREE.MeshBasicMaterial({ map: winTexShojiDay });
      const winMatShojiOff = new THREE.MeshBasicMaterial({ map: winTexShojiDay });
      const winMatRisoLit = [
        new THREE.MeshBasicMaterial({ map: winTexRiso }),
        new THREE.MeshBasicMaterial({ map: winTexRiso }),
        new THREE.MeshBasicMaterial({ map: winTexRiso })
      ];
      const winMatRisoOff = new THREE.MeshBasicMaterial({ map: winTexRiso });

      function createVendingTex(isNight) {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 192;
        const ctx = c.getContext('2d');
        ctx.fillStyle = isNight ? '#fff5dc' : '#f6ead4';
        ctx.fillRect(0, 0, 128, 192);
        const rowColors = isNight
          ? ['#ff7466', '#69d2c4', '#ffd166', '#f29eb4']
          : ['#c96d5e', '#769e94', '#d8a85e', '#c98896'];
        for (let r = 0; r < 3; r++) {
          const y = 16 + r * 54;
          ctx.fillStyle = '#2c221d';
          ctx.fillRect(8, y + 36, 112, 8);
          for (let k = 0; k < 5; k++) {
            ctx.fillStyle = rowColors[(r + k) % rowColors.length];
            ctx.fillRect(14 + k * 21, y + 6, 14, 28);
            ctx.strokeStyle = '#2c221d';
            ctx.lineWidth = 2;
            ctx.strokeRect(14 + k * 21, y + 6, 14, 28);
          }
        }
        ctx.strokeStyle = '#2c221d';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, 122, 186);
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      }

      const vendTexDay = createVendingTex(false);
      let _vendTexNight = null;
      function getVendTexNight() {
        if (!_vendTexNight) _vendTexNight = createVendingTex(true);
        return _vendTexNight;
      }
      const matVendingFront = new THREE.MeshBasicMaterial({ map: vendTexDay });

      let windowCounter = 0;
      function addMultiPaneWindow(parent, { x, y, z, w, h, axis = 'x', dir = 1, forceLit = null, isShoji = false }) {
        const idx = windowCounter++;
        const isLitAtNight = forceLit !== null ? forceLit : ((idx * 7 + 3) % 10 < 8);
        const warmIdx = idx % 3;

        const winGroup = new THREE.Group();
        winGroup.position.set(x, y, z);
        if (axis === 'x') {
          winGroup.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          winGroup.rotation.y = dir > 0 ? 0 : Math.PI;
        }

        const frame = addEdges(new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.12), matDarkWood));
        winGroup.add(frame);

        let glassMat;
        if (isShoji) {
          glassMat = isLitAtNight ? winMatShojiLit : winMatShojiOff;
        } else {
          glassMat = isLitAtNight ? winMatRisoLit[warmIdx] : winMatRisoOff;
        }
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
        pane.position.z = 0.068;
        winGroup.add(pane);

        const barThick = 0.042;
        const barDepth = 0.032;
        const vBar = new THREE.Mesh(new THREE.BoxGeometry(barThick, h + 0.02, barDepth), solidInkMat);
        vBar.position.z = 0.086;
        winGroup.add(vBar);

        const hBar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, barThick, barDepth), solidInkMat);
        hBar.position.z = 0.092;
        winGroup.add(hBar);

        const sill = addEdges(new THREE.Mesh(new THREE.BoxGeometry(w + 0.28, 0.08, 0.22), matCedarWood));
        sill.position.set(0, -h * 0.5 - 0.06, 0.06);
        winGroup.add(sill);

        if (isLitAtNight) {
          const glow = new THREE.Mesh(new THREE.PlaneGeometry(w * 2.15, h * 2.05), matWarmWinGlow);
          glow.position.z = 0.16;
          glow.userData.nightStatic = true;
          winGroup.add(glow);
        }

        parent.add(winGroup);
      }

      function addPorchLantern(parent, x, y, z, colorType = 'cream') {
        const lg = new THREE.Group();
        lg.position.set(x, y, z);

        const cap = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.28), matDarkWood));
        cap.position.y = 0.21;
        lg.add(cap);

        const base = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.24), matDarkWood));
        base.position.y = -0.21;
        lg.add(base);

        const coreMat = colorType === 'red' ? matLanternRed : matLanternCream;
        const core = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.36, 8), coreMat), 32);
        lg.add(core);

        const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.75), matLanternGlow);
        halo.position.z = 0.20;
        halo.userData.nightStatic = true;
        lg.add(halo);

        const haloSide = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.75), matLanternGlow);
        haloSide.rotation.y = Math.PI / 2;
        haloSide.userData.nightStatic = true;
        lg.add(haloSide);

        parent.add(lg);
      }

      function addPottedShrub(parent, x, y, z, scale = 1.0) {
        const pg = new THREE.Group();
        pg.position.set(x, y, z);
        pg.scale.setScalar(scale);

        const pot = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.34, 7), matPot), 28);
        pot.position.y = 0.17;
        pg.add(pot);

        const bush1 = addEdges(new THREE.Mesh(new THREE.DodecahedronGeometry(0.30, 0), matShrub), 30);
        bush1.position.set(0, 0.46, 0);
        bush1.scale.set(1.1, 0.9, 1.1);
        pg.add(bush1);

        const bush2 = addEdges(new THREE.Mesh(new THREE.DodecahedronGeometry(0.20, 0), matShrub), 30);
        bush2.position.set(0.14, 0.56, 0.08);
        pg.add(bush2);

        parent.add(pg);
      }

      // Standing Japanese wooden Andon / Kanban sign on sidewalk stoop (Photo 1!)
      function addStandingSignboard(parent, x, y, z, kanji, rotY = 0) {
        const sg = new THREE.Group();
        sg.position.set(x, y, z);
        sg.rotation.y = rotY;

        // A-frame dark timber side rails
        [-0.24, 0.24].forEach((px) => {
          const post = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.94, 0.06), matDarkWood));
          post.position.set(px, 0.47, 0);
          sg.add(post);
        });
        const topBar = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.07, 0.09), matDarkWood));
        topBar.position.set(0, 0.92, 0);
        sg.add(topBar);

        const sgSlot = allocSignAtlasSlot(128, 320, (ctx, w, h, isNight) => {
          drawVerticalSign(ctx, w, h, kanji, isNight, true);
        });
        const boardGeo = createAtlasPlaneGeo(0.42, 0.68, sgSlot);
        const board = new THREE.Mesh(boardGeo, signAtlasMat);
        board.position.set(0, 0.54, 0.036);
        sg.add(board);
        const boardBack = new THREE.Mesh(boardGeo, signAtlasMat);
        boardBack.rotation.y = Math.PI;
        boardBack.position.set(0, 0.54, -0.036);
        sg.add(boardBack);

        const boardCore = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.70, 0.06), matPlaster));
        boardCore.position.set(0, 0.54, 0);
        sg.add(boardCore);

        const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.3), matLanternGlow);
        glow.position.set(0, 0.54, 0.08);
        glow.userData.nightStatic = true;
        sg.add(glow);

        parent.add(sg);
      }

      // Low-poly parked Japanese Mamachari Bicycle
      function addBicycle(parent, x, y, z, rotY = 0) {
        const bg = new THREE.Group();
        bg.position.set(x, y, z);
        bg.rotation.y = rotY;
        bg.rotation.z = 0.09; // casual kickstand lean

        [-0.52, 0.52].forEach((wx) => {
          const wheel = addEdges(new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.032, 6, 12), matDarkWood), 35);
          wheel.position.set(wx, 0.30, 0);
          bg.add(wheel);
        });

        const frameBar = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.045, 0.045), matCombiniBlue));
        frameBar.position.set(0, 0.48, 0);
        frameBar.rotation.z = -0.18;
        bg.add(frameBar);

        const seatPost = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.44, 0.04), matMetalArm));
        seatPost.position.set(-0.22, 0.54, 0);
        seatPost.rotation.z = 0.22;
        bg.add(seatPost);

        const seat = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.14), matDarkWood));
        seat.position.set(-0.26, 0.77, 0);
        bg.add(seat);

        const stem = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.58, 0.04), matMetalArm));
        stem.position.set(0.42, 0.62, 0);
        stem.rotation.z = 0.16;
        bg.add(stem);

        const handlebar = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.48), matMetalArm));
        handlebar.position.set(0.38, 0.90, 0);
        bg.add(handlebar);

        const basket = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.30), matBamboo));
        basket.position.set(0.56, 0.74, 0);
        bg.add(basket);

        parent.add(bg);
      }

      function normalizeGeoUVs(geo) {
        geo.computeBoundingBox();
        const size = new THREE.Vector3();
        geo.boundingBox.getSize(size);
        const uv = geo.attributes.uv;
        if (!uv) return geo;
        const maxSpan = Math.max(size.x, size.y, size.z, 1);
        for (let i = 0; i < uv.count; i++) {
          uv.setXY(i, uv.getX(i) / maxSpan, uv.getY(i) / maxSpan);
        }
        uv.needsUpdate = true;
        return geo;
      }

      function addVendingMachine(parent, { x, y = 0.14, z, rotY = 0 }) {
        const vmGroup = new THREE.Group();
        vmGroup.position.set(x, y, z);
        vmGroup.rotation.y = rotY;

        const vmBody = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.88, 0.62), matPlaster));
        vmBody.position.y = 0.94;
        vmGroup.add(vmBody);

        const vmScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.22), matVendingFront);
        vmScreen.position.set(0, 1.14, 0.32);
        vmGroup.add(vmScreen);

        const vmGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.1), matVendingGlow);
        vmGlow.position.set(0, 1.14, 0.40);
        vmGlow.userData.nightStatic = true;
        vmGroup.add(vmGlow);

        parent.add(vmGroup);
      }

      function createBuildingTex(w, h, drawFn) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        drawFn(ctx, w, h);
        const tex = new THREE.CanvasTexture(c);
        tex.anisotropy = maxAniso;
        tex.needsUpdate = true;
        return tex;
      }

      const SIGN_ATLAS_W = 2048;
      const SIGN_ATLAS_H = 1024;
      const SIGN_ATLAS_PAD = 12;
      const signAtlasEntries = [];
      const signAtlasShelves = [];
      let signAtlasNextY = 0;
      const signAtlasMat = new THREE.MeshBasicMaterial({ map: null });

      function allocSignAtlasSlot(w, h, drawFn) {
        let targetShelf = null;
        for (let i = 0; i < signAtlasShelves.length; i++) {
          const sh = signAtlasShelves[i];
          if (sh.h >= h && sh.x + w <= SIGN_ATLAS_W) {
            targetShelf = sh;
            break;
          }
        }
        if (!targetShelf) {
          targetShelf = { y: signAtlasNextY, h, x: 0 };
          signAtlasNextY += h + SIGN_ATLAS_PAD;
          signAtlasShelves.push(targetShelf);
        }
        const entry = { x: targetShelf.x, y: targetShelf.y, w, h, drawFn };
        targetShelf.x += w + SIGN_ATLAS_PAD;
        signAtlasEntries.push(entry);
        return entry;
      }

      function createAtlasPlaneGeo(planeW, planeH, slot) {
        const geo = new THREE.PlaneGeometry(planeW, planeH);
        const u0 = (slot.x + 0.5) / SIGN_ATLAS_W;
        const u1 = (slot.x + slot.w - 0.5) / SIGN_ATLAS_W;
        const vTop = 1 - (slot.y + 0.5) / SIGN_ATLAS_H;
        const vBot = 1 - (slot.y + slot.h - 0.5) / SIGN_ATLAS_H;
        const uv = geo.attributes.uv;
        for (let i = 0; i < uv.count; i++) {
          const u = uv.getX(i);
          const v = uv.getY(i);
          uv.setXY(i, u0 + u * (u1 - u0), vBot + v * (vTop - vBot));
        }
        uv.needsUpdate = true;
        return geo;
      }

      function buildSignAtlasTex(isNight) {
        const c = document.createElement('canvas');
        c.width = SIGN_ATLAS_W;
        c.height = SIGN_ATLAS_H;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#2c221d';
        ctx.fillRect(0, 0, SIGN_ATLAS_W, SIGN_ATLAS_H);
        for (let i = 0; i < signAtlasEntries.length; i++) {
          const e = signAtlasEntries[i];
          ctx.save();
          ctx.translate(e.x, e.y);
          ctx.beginPath();
          ctx.rect(0, 0, e.w, e.h);
          ctx.clip();
          e.drawFn(ctx, e.w, e.h, isNight);
          ctx.restore();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.anisotropy = maxAniso;
        tex.needsUpdate = true;
        return tex;
      }

      function drawVerticalSign(ctx, w, h, text, isNight, lightPaper = false) {
        if (lightPaper) {
          ctx.fillStyle = isNight ? '#fff2cc' : '#f8efdc';
        } else {
          ctx.fillStyle = isNight ? '#3a271f' : '#3a2a22';
        }
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = lightPaper ? '#2c221d' : (isNight ? '#ffda88' : '#e6d4b5');
        ctx.lineWidth = 7;
        ctx.strokeRect(7, 7, w - 14, h - 14);

        ctx.fillStyle = lightPaper ? '#2c221d' : (isNight ? '#fff5dc' : '#f8efdc');
        const chars = Array.from(text);
        const fontSize = chars.length > 4 ? 42 : 52;
        ctx.font = `700 ${fontSize}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const step = (h - 48) / Math.max(1, chars.length);
        chars.forEach((ch, idx) => {
          ctx.fillText(ch, w * 0.5, 28 + step * (idx + 0.5));
        });
      }

      function drawHorizontalKanban(ctx, w, h, text, isNight, bgDay = '#f6ebd6', fgDay = '#2c221d') {
        ctx.fillStyle = isNight ? '#fff2cf' : bgDay;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#2c221d';
        ctx.lineWidth = 9;
        ctx.strokeRect(6, 6, w - 12, h - 12);
        ctx.fillStyle = fgDay;
        ctx.font = 'bold 62px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, w * 0.5, h * 0.5 + 3);
      }

      function drawRamenSign(ctx, w, h, isNight) {
        ctx.fillStyle = isNight ? '#3d2820' : '#3b2b24';
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = isNight ? '#ffe08c' : '#e8d5b3';
        ctx.lineWidth = 8;
        ctx.strokeRect(8, 8, w - 16, h - 16);

        ctx.fillStyle = isNight ? '#fff7dc' : '#fbf2e0';
        ctx.font = 'bold 72px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('ラーメン', w * 0.5, h * 0.5 + 4);
      }

      function drawPokecenterPCSign(ctx, w, h, isNight) {
        ctx.fillStyle = isNight ? '#fff6de' : '#faf0dd';
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = '#2c221d';
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, w - 10, h - 10);

        ctx.fillStyle = isNight ? '#ff595e' : '#c94c48';
        ctx.font = 'bold 64px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('P.C', w * 0.5, h * 0.45);

        for (let dx = 48; dx <= w - 48; dx += 24) {
          ctx.fillRect(dx - 6, h - 28, 12, 8);
        }
      }

      function drawCombiniBadge(ctx, w, h, isNight) {
        ctx.fillStyle = isNight ? '#fff4d6' : '#f8edd8';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#2c221d';
        ctx.lineWidth = 7;
        ctx.strokeRect(4, 4, w - 8, h - 8);
        ctx.fillStyle = '#2c221d';
        ctx.font = 'bold 34px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('24H MART', w * 0.5, h * 0.5 + 2);
      }

      function drawCombiniGlass(ctx, w, h, isNight) {
        if (isNight) {
          const g = ctx.createLinearGradient(0, 0, 0, h);
          g.addColorStop(0, '#fff7df');
          g.addColorStop(1, '#ffe4b3');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);

          ctx.fillStyle = 'rgba(66, 46, 36, 0.22)';
          ctx.fillRect(36, 118, w - 72, 16);
          ctx.fillRect(36, 174, w - 72, 16);
          ctx.fillStyle = 'rgba(220, 120, 82, 0.50)';
          ctx.fillRect(54, 90, 48, 28);
          ctx.fillStyle = 'rgba(116, 175, 138, 0.50)';
          ctx.fillRect(130, 90, 56, 28);
          ctx.fillStyle = 'rgba(235, 148, 160, 0.50)';
          ctx.fillRect(216, 90, 52, 28);
        } else {
          const g = ctx.createLinearGradient(0, 0, 0, h);
          g.addColorStop(0, '#706896');
          g.addColorStop(0.55, '#c98188');
          g.addColorStop(1, '#f5b887');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);

          ctx.fillStyle = 'rgba(45, 31, 43, 0.14)';
          ctx.fillRect(36, 128, w - 72, 14);
          ctx.fillRect(36, 180, w - 72, 14);

          ctx.strokeStyle = 'rgba(255, 242, 214, 0.65)';
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.moveTo(40, 220); ctx.lineTo(200, 30);
          ctx.moveTo(140, 235); ctx.lineTo(295, 45);
          ctx.moveTo(310, 215); ctx.lineTo(445, 50);
          ctx.stroke();
        }
        ctx.strokeStyle = '#2d1f2b';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, w - 6, h - 6);
      }

      function drawCombiniDoor(ctx, w, h, isNight) {
        if (isNight) {
          ctx.fillStyle = '#fff0cf';
          ctx.fillRect(0, 0, w, h);
        } else {
          const dg = ctx.createLinearGradient(0, 0, 0, h);
          dg.addColorStop(0, '#706896');
          dg.addColorStop(0.55, '#c98188');
          dg.addColorStop(1, '#f5b887');
          ctx.fillStyle = dg;
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = 'rgba(255, 242, 214, 0.58)';
          ctx.lineWidth = 10;
          ctx.beginPath();
          ctx.moveTo(28, 210); ctx.lineTo(148, 40);
          ctx.stroke();
        }
        ctx.fillStyle = isNight ? '#58946e' : '#2c221d';
        ctx.fillRect(0, h * 0.48, w, 14);
        ctx.strokeStyle = '#2c221d';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, w - 6, h - 6);
      }

      function drawPokecenterDoor(ctx, w, h, isNight) {
        if (isNight) {
          const g = ctx.createRadialGradient(w * 0.5, h * 0.45, 24, w * 0.5, h * 0.5, w * 0.65);
          g.addColorStop(0, '#fff9e4');
          g.addColorStop(0.55, '#ffe3ad');
          g.addColorStop(1, '#f4c58a');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        } else {
          const g = ctx.createLinearGradient(0, 0, w, h);
          g.addColorStop(0, '#a2b2be');
          g.addColorStop(1, '#7a8e9e');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);

          ctx.strokeStyle = 'rgba(255, 248, 232, 0.60)';
          ctx.lineWidth = 16;
          ctx.beginPath();
          ctx.moveTo(48, 224); ctx.lineTo(192, 32);
          ctx.moveTo(260, 224); ctx.lineTo(405, 32);
          ctx.stroke();
        }
        ctx.fillStyle = isNight ? '#eb665c' : '#c9564e';
        ctx.fillRect(0, h * 0.46, w, 12);
        ctx.fillStyle = '#2c221d';
        ctx.fillRect(w * 0.5 - 4, 0, 8, h);
        ctx.strokeStyle = '#2c221d';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, w - 8, h - 8);
      }

      function createPokeballEmblemTex(isNight) {
        return createBuildingTex(256, 256, (ctx, w, h) => {
          const cx = w * 0.5;
          const cy = h * 0.5;
          const r = 114;
          ctx.clearRect(0, 0, w, h);

          ctx.beginPath();
          ctx.arc(cx, cy, r, Math.PI, 0);
          ctx.closePath();
          ctx.fillStyle = isNight ? '#ff645c' : '#cc544c';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI);
          ctx.closePath();
          ctx.fillStyle = isNight ? '#fffaf0' : '#f8efe0';
          ctx.fill();

          ctx.fillStyle = '#2c221d';
          ctx.fillRect(cx - r, cy - 12, r * 2, 24);

          ctx.strokeStyle = '#2c221d';
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(cx, cy, 32, 0, Math.PI * 2);
          ctx.fillStyle = isNight ? '#fffaf0' : '#f8efe0';
          ctx.fill();
          ctx.lineWidth = 11;
          ctx.strokeStyle = '#2c221d';
          ctx.stroke();
        });
      }

      // Japanese Street Parking Sign texture (Photo 3: Blue circle P/40 + Blue square P!)
      function createParkingSignTex(kind) {
        return createBuildingTex(192, 192, (ctx, w, h) => {
          ctx.clearRect(0, 0, w, h);
          if (kind === 'circle') {
            ctx.beginPath();
            ctx.arc(w / 2, h / 2, 86, 0, Math.PI * 2);
            ctx.fillStyle = '#3f76a3';
            ctx.fill();
            ctx.lineWidth = 10;
            ctx.strokeStyle = '#faf1e0';
            ctx.stroke();
            ctx.lineWidth = 5;
            ctx.strokeStyle = '#2c221d';
            ctx.stroke();
            ctx.fillStyle = '#faf1e0';
            ctx.font = 'bold 82px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('P', w * 0.44, h * 0.46);
            ctx.font = 'bold 34px monospace';
            ctx.fillText('40', w * 0.72, h * 0.64);
          } else {
            ctx.fillStyle = '#3f76a3';
            ctx.fillRect(10, 10, w - 20, h - 20);
            ctx.lineWidth = 10;
            ctx.strokeStyle = '#faf1e0';
            ctx.strokeRect(18, 18, w - 36, h - 36);
            ctx.lineWidth = 5;
            ctx.strokeStyle = '#2c221d';
            ctx.strokeRect(10, 10, w - 20, h - 20);
            ctx.fillStyle = '#faf1e0';
            ctx.font = 'bold 116px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('P', w / 2, h / 2 + 4);
          }
        });
      }

      // Train side/cab window texture (Photo 2 yellow commuter train!)
      function createTrainWindowTex(isNight) {
        return createBuildingTex(256, 128, (ctx, w, h) => {
          if (isNight) {
            const g = ctx.createLinearGradient(0, 0, 0, h);
            g.addColorStop(0, '#fff7d4');
            g.addColorStop(1, '#ffd47a');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, w, h);
            // Subtle warm commuter silhouettes inside
            ctx.fillStyle = 'rgba(54, 38, 32, 0.34)';
            ctx.beginPath();
            ctx.arc(76, 52, 16, 0, Math.PI * 2);
            ctx.arc(178, 56, 15, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillRect(54, 68, 44, 60);
            ctx.fillRect(158, 70, 42, 58);
          } else {
            const g = ctx.createLinearGradient(0, 0, 0, h);
            g.addColorStop(0, '#5d6878');
            g.addColorStop(1, '#3f4959');
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, w, h);
            // Soft silhouette & diagonal sky streak
            ctx.fillStyle = 'rgba(255, 244, 224, 0.26)';
            ctx.beginPath();
            ctx.moveTo(20, h); ctx.lineTo(80, 0); ctx.lineTo(116, 0); ctx.lineTo(56, h);
            ctx.fill();
          }
          ctx.strokeStyle = '#2c221d';
          ctx.lineWidth = 8;
          ctx.strokeRect(4, 4, w - 8, h - 8);
        });
      }

      const pokeballTexDay = createPokeballEmblemTex(false);
      const trainWinTexDay = createTrainWindowTex(false);
      const matTrainSideWin = new THREE.MeshBasicMaterial({ map: trainWinTexDay });
      themedSignMats.push({
        mat: matTrainSideWin,
        dayTex: trainWinTexDay,
        nightTex: null,
        getNightTex: () => createTrainWindowTex(true)
      });

      // 7. COZY KYOTO / TOKYO MACHIYA ARCHITECTURE BUILDERS
      function addGabledRoof(parent, frontSpan, depthSpan, height, roofH = 1.65, roofMat = matRoof) {
        const halfD = depthSpan * 0.5 + 0.48;
        const shape = new THREE.Shape();
        shape.moveTo(-halfD, 0);
        shape.lineTo(0, roofH);
        shape.lineTo(halfD, 0);
        shape.closePath();

        const extrudeLen = frontSpan + 0.56;
        const geo = normalizeGeoUVs(new THREE.ExtrudeGeometry(shape, { depth: extrudeLen, bevelEnabled: false }));
        geo.translate(0, 0, -extrudeLen * 0.5);
        geo.rotateY(-Math.PI / 2);

        const roof = addEdges(new THREE.Mesh(geo, roofMat));
        roof.position.y = height;
        parent.add(roof);

        // Traditional kawara ridge beam on crest
        const ridge = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan + 0.68, 0.20, 0.28), roofMat));
        ridge.position.set(0, height + roofH + 0.06, 0);
        parent.add(ridge);
      }

      // Traditional Kyoto Machiya 2-Storey Townhouse (Photo 1: wooden kōshi lattice, tiled overhanging hisashi eaves, bamboo sudare blinds!)
      function createMachiyaShop({
        xCenter,
        zCenter,
        rotY,
        frontSpan = 8.2,
        depthSpan = 6.2,
        height = 6.1,
        upperMat = matPlaster,
        roofMat = matRoof,
        norenMat = matNorenIndigo,
        hasSudare = true,
        hasNoren = true,
        signKanji = '茶房',
        horizontalSign = null,
        standingSign = null,
        hasBicycle = false,
        lanternColor = 'cream'
      }) {
        const group = new THREE.Group();
        group.position.set(xCenter, 0, zCenter);
        group.rotation.y = rotY;

        const faceZ = depthSpan * 0.5;
        const lowerH = 2.85;
        const upperH = height - lowerH;

        // Low Kyoto granite plinth along base
        const plinth = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan + 0.14, 0.28, depthSpan + 0.14), matStoneWall));
        plinth.position.y = 0.14;
        group.add(plinth);

        // Lower floor: warm dark cedar machiya timber frame
        const lowerBody = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan, lowerH, depthSpan), matDarkWood));
        lowerBody.position.y = 0.28 + lowerH * 0.5;
        group.add(lowerBody);

        // Upper floor: warm shikkui plaster with dark corner timber posts
        const upperBody = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan, upperH, depthSpan), upperMat));
        upperBody.position.y = 0.28 + lowerH + upperH * 0.5;
        group.add(upperBody);

        // Exposed dark timber corner posts on upper story
        [-frontSpan * 0.49, frontSpan * 0.49].forEach((px) => {
          const post = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.18, upperH, 0.18), matDarkWood));
          post.position.set(px, 0.28 + lowerH + upperH * 0.5, faceZ + 0.02);
          group.add(post);
        });

        // Deep overhanging Kawara gabled roof
        addGabledRoof(group, frontSpan, depthSpan, 0.28 + height, 1.55, roofMat);

        // Signature Photo 1 projecting tiled lower eave (hisashi) overhanging the sidewalk!
        const eaveGroup = new THREE.Group();
        eaveGroup.position.set(0, 0.28 + lowerH + 0.08, faceZ + 0.52);
        eaveGroup.rotation.x = 0.28;
        const eaveDeck = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan + 0.36, 0.14, 1.24), roofMat));
        eaveGroup.add(eaveDeck);
        const ribCount = Math.max(4, Math.floor(frontSpan / 1.15));
        for (let i = 0; i <= ribCount; i++) {
          const rx = -frontSpan * 0.46 + (i / ribCount) * (frontSpan * 0.92);
          const rib = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 1.22), roofMat));
          rib.position.set(rx, 0.09, 0);
          eaveGroup.add(rib);
        }
        group.add(eaveGroup);

        // Timber eave support brackets
        [-frontSpan * 0.42, 0, frontSpan * 0.42].forEach((bx) => {
          const brace = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.96), matCedarWood));
          brace.position.set(bx, 0.28 + lowerH - 0.12, faceZ + 0.42);
          group.add(brace);
        });

        // Ground floor: traditional Kōshi wooden lattice sliding doors + glowing shoji panes
        const latticeX = -frontSpan * 0.20;
        const latticeW = Math.min(2.8, frontSpan * 0.36);
        addMultiPaneWindow(group, {
          x: latticeX, y: 0.28 + 1.18, z: faceZ,
          w: latticeW, h: 2.02, axis: 'z', dir: 1, isShoji: true, forceLit: true
        });
        // Fine vertical wooden kōshi slats in front of sliding door
        const slatSteps = 8;
        for (let s = 1; s < slatSteps; s++) {
          const sx = latticeX - latticeW * 0.5 + (s / slatSteps) * latticeW;
          const slat = new THREE.Mesh(new THREE.BoxGeometry(0.036, 2.02, 0.04), matCedarWood);
          slat.position.set(sx, 0.28 + 1.18, faceZ + 0.105);
          group.add(slat);
        }

        // Right ground-floor cozy warm window
        addMultiPaneWindow(group, {
          x: frontSpan * 0.25, y: 0.28 + 1.48, z: faceZ,
          w: 1.75, h: 1.25, axis: 'z', dir: 1, isShoji: true
        });

        // Hanging Noren curtain under the hisashi eaves
        if (hasNoren) {
          const norenW = 2.15;
          const rod = new THREE.Mesh(new THREE.BoxGeometry(norenW + 0.24, 0.04, 0.04), solidInkMat);
          rod.position.set(latticeX, 0.28 + 2.38, faceZ + 0.24);
          group.add(rod);
          [-0.72, 0, 0.72].forEach((nx) => {
            const flap = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.62, 0.04), norenMat));
            flap.position.set(latticeX + nx, 0.28 + 2.04, faceZ + 0.24);
            group.add(flap);
          });
        }

        // Upper floor windows + signature Photo 1 draped/rolled bamboo Sudare sun-blinds!
        const upperMidY = 0.28 + lowerH + upperH * 0.52;
        [-frontSpan * 0.24, frontSpan * 0.24].forEach((wx) => {
          addMultiPaneWindow(group, {
            x: wx, y: upperMidY, z: faceZ,
            w: 1.65, h: 1.22, axis: 'z', dir: 1, isShoji: false
          });
        });

        if (hasSudare) {
          // Draped golden woven bamboo sun-blind hanging from upper eave (Photo 1!)
          const blindW = frontSpan * 0.56;
          const blindH = upperH * 0.74;
          const blind = addEdges(new THREE.Mesh(new THREE.BoxGeometry(blindW, blindH, 0.05), matBamboo));
          blind.position.set(-frontSpan * 0.12, upperMidY + 0.22, faceZ + 0.24);
          blind.rotation.x = -0.07; // gently angled outward over the eave
          group.add(blind);

          const blindRoll = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, blindW + 0.14, 8), matDarkWood), 30);
          blindRoll.rotation.z = Math.PI / 2;
          blindRoll.position.set(-frontSpan * 0.12, upperMidY + 0.22 - blindH * 0.48, faceZ + 0.28);
          group.add(blindRoll);
        } else {
          // Low wooden Kyoto upper balcony rail (tesuri)
          const rail = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan * 0.78, 0.72, 0.34), matDarkWood));
          rail.position.set(0, 0.28 + lowerH + 0.68, faceZ + 0.22);
          group.add(rail);
        }

        // Vertical wooden shop signboard hanging beneath the hisashi (Photo 1!)
        if (signKanji) {
          const svSlot = allocSignAtlasSlot(128, 320, (ctx, w, h, isNight) => {
            drawVerticalSign(ctx, w, h, signKanji, isNight, false);
          });
          const sbFrame = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.18, 0.08), matDarkWood));
          sbFrame.position.set(frontSpan * 0.42, 0.28 + 1.98, faceZ + 0.32);
          group.add(sbFrame);
          const sbFace = new THREE.Mesh(createAtlasPlaneGeo(0.40, 1.10, svSlot), signAtlasMat);
          sbFace.position.set(frontSpan * 0.42, 0.28 + 1.98, faceZ + 0.365);
          group.add(sbFace);
        }

        // Optional horizontal wooden kanban signboard (e.g., 藤原豆腐店 right behind the AE86!)
        if (horizontalSign) {
          const hkSlot = allocSignAtlasSlot(512, 128, (ctx, w, h, isNight) => {
            drawHorizontalKanban(ctx, w, h, horizontalSign, isNight);
          });
          const hkBox = addEdges(new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.86, 0.12), matDarkWood));
          hkBox.position.set(0.3, 0.28 + lowerH + 0.54, faceZ + 0.16);
          group.add(hkBox);
          const hkFace = new THREE.Mesh(createAtlasPlaneGeo(3.62, 0.72, hkSlot), signAtlasMat);
          hkFace.position.set(0.3, 0.28 + lowerH + 0.54, faceZ + 0.23);
          group.add(hkFace);

          const hkGlow = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.5), matWarmWinGlow);
          hkGlow.position.set(0.3, 0.28 + lowerH + 0.54, faceZ + 0.30);
          hkGlow.userData.nightStatic = true;
          group.add(hkGlow);
        }

        // Warm hanging chōchin lantern beside door
        addPorchLantern(group, latticeX + latticeW * 0.5 + 0.42, 0.28 + 2.15, faceZ + 0.38, lanternColor);

        // Cozy potted shrubs along stone stoop
        addPottedShrub(group, frontSpan * 0.36, 0.14, faceZ + 0.36, 0.92);
        addPottedShrub(group, -frontSpan * 0.41, 0.14, faceZ + 0.34, 0.78);

        if (standingSign) {
          addStandingSignboard(group, frontSpan * 0.12, 0.14, faceZ + 0.52, standingSign, -0.18);
        }

        if (hasBicycle) {
          addBicycle(group, frontSpan * 0.24, 0.14, faceZ + 0.44, 0.08);
        }

        world.add(group);
        registerBox(group, buildingBoxes, 0.0);
      }

      // Cozy 1-Storey Sloped-Eave Machiya / Tea Shop (adds charming low Kyoto skyline rhythm!)
      function createSmallMachiya({
        xCenter,
        zCenter,
        rotY,
        frontSpan = 7.6,
        depthSpan = 5.8,
        height = 3.35,
        wallMat = matPlasterWarm,
        roofMat = matRoof,
        norenMat = matNorenRed,
        signKanji = '甘味',
        hasAwning = false
      }) {
        const group = new THREE.Group();
        group.position.set(xCenter, 0, zCenter);
        group.rotation.y = rotY;

        const halfD = depthSpan * 0.5;
        const slopeBackToFront = 0.95;
        const hFront = height;
        const hBack = height + slopeBackToFront;

        const shape = new THREE.Shape();
        shape.moveTo(-halfD, 0);
        shape.lineTo(-halfD, hBack);
        shape.lineTo(halfD, hFront);
        shape.lineTo(halfD, 0);
        shape.closePath();

        const bodyGeo = normalizeGeoUVs(new THREE.ExtrudeGeometry(shape, { depth: frontSpan, bevelEnabled: false }));
        bodyGeo.translate(0, 0, -frontSpan * 0.5);
        bodyGeo.rotateY(-Math.PI / 2);

        const body = addEdges(new THREE.Mesh(bodyGeo, wallMat));
        group.add(body);

        // Warm wood wainscot along bottom facade
        const wainscot = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan + 0.06, 1.08, 0.10), matCedarWood));
        wainscot.position.set(0, 0.54, halfD + 0.04);
        group.add(wainscot);

        // Overhanging tiled roof with tile ribs
        const slopeLen = Math.hypot(depthSpan, slopeBackToFront) + 1.15;
        const roof = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan + 0.62, 0.22, slopeLen), roofMat));
        roof.position.set(0, (hFront + hBack) * 0.5 + 0.08, 0.22);
        roof.rotation.x = Math.atan2(slopeBackToFront, depthSpan);
        group.add(roof);

        const faceZ = halfD;
        const doorX = -frontSpan * 0.20;
        addMultiPaneWindow(group, {
          x: doorX, y: 1.15, z: faceZ,
          w: 1.55, h: 2.02, axis: 'z', dir: 1, isShoji: true, forceLit: true
        });

        if (hasAwning) {
          const awning = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan * 0.72, 0.14, 0.92), norenMat));
          awning.position.set(0, 2.52, faceZ + 0.46);
          awning.rotation.x = 0.30;
          group.add(awning);
        } else {
          // Warm noren flaps
          [-0.48, 0.48].forEach((nx) => {
            const flap = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.58, 0.04), norenMat));
            flap.position.set(doorX + nx, 2.06, faceZ + 0.22);
            group.add(flap);
          });
        }

        addPorchLantern(group, doorX + 1.18, 2.06, faceZ + 0.34, 'cream');

        addMultiPaneWindow(group, {
          x: frontSpan * 0.22, y: 1.62, z: faceZ,
          w: 1.75, h: 1.18, axis: 'z', dir: 1, isShoji: false
        });

        // Cozy wooden bench outside
        const bench = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.42, 0.40), matCedarWood));
        bench.position.set(frontSpan * 0.22, 0.35, faceZ + 0.32);
        group.add(bench);

        addPottedShrub(group, -frontSpan * 0.40, 0.14, faceZ + 0.36, 0.88);
        if (signKanji) {
          addStandingSignboard(group, frontSpan * 0.40, 0.14, faceZ + 0.42, signKanji, 0.12);
        }

        world.add(group);
        registerBox(group, buildingBoxes, 0.0);
      }

      // Warm Cozy Ramen Corner Stall (upgraded timber, lanterns, warm noren)
      function createRamenShop({ xCenter, zCenter, rotY }) {
        const group = new THREE.Group();
        group.position.set(xCenter, 0, zCenter);
        group.rotation.y = rotY;

        const frontSpan = 8.8;
        const depthSpan = 5.4;
        const height = 3.55;
        const faceZ = depthSpan * 0.5;
        const floorH = 0.16;

        const floor = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan, floorH, depthSpan), matStone));
        floor.position.set(0, floorH * 0.5, 0);
        group.add(floor);

        const backWall = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan, height, 0.26), matPlasterWarm));
        backWall.position.set(0, floorH + height * 0.5, -faceZ + 0.13);
        group.add(backWall);

        [-frontSpan * 0.5 + 0.12, frontSpan * 0.5 - 0.12].forEach((sx) => {
          const sideWall = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.22, height, depthSpan - 0.56), matCedarWood));
          sideWall.position.set(sx, floorH + height * 0.5, -0.01);
          group.add(sideWall);

          const post = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.28, height, 0.28), matDarkWood));
          post.position.set(sx, floorH + height * 0.5, faceZ - 0.14);
          group.add(post);
        });

        const backCounter = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan - 1.2, 0.88, 0.72), matRamenInterior));
        backCounter.position.set(0, floorH + 0.44, -faceZ + 0.72);
        group.add(backCounter);

        const shelf = addEdges(new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.1, 0.42), matRamenCounter));
        shelf.position.set(0, floorH + 1.85, -faceZ + 0.46);
        group.add(shelf);

        const interiorGlow = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 2.0), matWarmWinGlow);
        interiorGlow.position.set(0, floorH + 1.65, -faceZ + 0.35);
        interiorGlow.userData.nightStatic = true;
        group.add(interiorGlow);

        const counterBase = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan - 1.2, 0.82, 0.66), matRamenInterior));
        counterBase.position.set(0, floorH + 0.41, faceZ - 0.85);
        group.add(counterBase);

        const counterTop = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan - 0.9, 0.12, 0.92), matRamenCounter));
        counterTop.position.set(0, floorH + 0.88, faceZ - 0.82);
        group.add(counterTop);

        [-2.7, -0.95, 0.85, 2.6].forEach((sx, idx) => {
          const stoolZ = faceZ - 0.18;
          if (idx === 2) {
            const woodBase = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.52, 0.32), matRamenCounter));
            woodBase.position.set(sx, floorH + 0.26, stoolZ);
            group.add(woodBase);
            const woodSeat = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.44), matRamenCounter));
            woodSeat.position.set(sx, floorH + 0.56, stoolZ);
            group.add(woodSeat);
          } else {
            const leg = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.52, 8), matDarkWood), 30);
            leg.position.set(sx, floorH + 0.26, stoolZ);
            group.add(leg);
            const seat = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.09, 10), matNorenRed), 30);
            seat.position.set(sx, floorH + 0.565, stoolZ);
            group.add(seat);
          }
        });

        // Tiled eaves roof overhanging the front
        const roofGroup = new THREE.Group();
        roofGroup.position.set(0, floorH + height + 0.26, 0.16);
        roofGroup.rotation.x = 0.20;

        const roofDeck = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan + 0.9, 0.22, depthSpan + 1.55), matRoof));
        roofGroup.add(roofDeck);

        const ridge = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan + 0.96, 0.18, 0.32), matRoof));
        ridge.position.set(0, 0.20, -(depthSpan + 1.1) * 0.48);
        roofGroup.add(ridge);

        for (let rx = -3.7; rx <= 3.71; rx += 1.48) {
          const rib = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, depthSpan + 1.5), matRoof));
          rib.position.set(rx, 0.15, 0);
          roofGroup.add(rib);
        }
        group.add(roofGroup);

        // Noren curtain rod + 4 warm persimmon-red noren panels
        const rod = new THREE.Mesh(new THREE.BoxGeometry(frontSpan - 0.8, 0.05, 0.05), solidInkMat);
        rod.position.set(0, floorH + 3.0, faceZ - 0.06);
        group.add(rod);

        [-2.70, -0.90, 0.90, 2.70].forEach((nx) => {
          const flap = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.64, 0.05), matNorenRed));
          flap.position.set(nx, floorH + 2.64, faceZ - 0.06);
          group.add(flap);
        });

        // Warm round yellow & orange cylindrical chōchin lanterns
        [-3.65, 3.65].forEach((lx) => {
          const lg = new THREE.Group();
          lg.position.set(lx, floorH + 2.34, faceZ + 0.18);
          const sphere = addEdges(new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), matLanternYellow), 32);
          lg.add(sphere);
          const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), matLanternGlow);
          glow.position.z = 0.18;
          glow.userData.nightStatic = true;
          lg.add(glow);
          group.add(lg);
        });

        [-1.80, 1.80].forEach((lx) => {
          const lg = new THREE.Group();
          lg.position.set(lx, floorH + 2.20, faceZ - 0.22);
          const cyl = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.46, 10), matLanternOrange), 32);
          lg.add(cyl);
          const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 1.65), matLanternGlow);
          glow.position.z = 0.16;
          glow.userData.nightStatic = true;
          lg.add(glow);
          group.add(lg);
        });

        [-1.35, 1.35].forEach((px) => {
          const post = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.58, 0.18), matDarkWood));
          post.position.set(px, floorH + height + 0.62, 0.35);
          group.add(post);
        });

        const signFrame = addEdges(new THREE.Mesh(new THREE.BoxGeometry(4.3, 1.12, 0.18), matDarkWood));
        signFrame.position.set(0, floorH + height + 1.33, 0.35);
        group.add(signFrame);

        const ramenSlot = allocSignAtlasSlot(512, 144, drawRamenSign);
        const signFace = new THREE.Mesh(createAtlasPlaneGeo(4.1, 0.96, ramenSlot), signAtlasMat);
        signFace.position.set(0, floorH + height + 1.33, 0.45);
        group.add(signFace);

        const signGlow = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 1.8), matWarmWinGlow);
        signGlow.position.set(0, floorH + height + 1.33, 0.52);
        signGlow.userData.nightStatic = true;
        group.add(signGlow);

        world.add(group);
        registerBox(group, buildingBoxes, 0.0);
      }

      // Warm Showa Neighborhood Combini (24H Mart)
      function createCombini({ xCenter, zCenter, rotY }) {
        const group = new THREE.Group();
        group.position.set(xCenter, 0, zCenter);
        group.rotation.y = rotY;

        const frontSpan = 7.6;
        const depthSpan = 6.2;
        const height = 3.9;
        const faceZ = depthSpan * 0.5;

        const body = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan, height, depthSpan), matPlaster));
        body.position.y = height * 0.5;
        group.add(body);

        const roof = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan + 0.38, 0.24, depthSpan + 0.38), matRoof));
        roof.position.y = height + 0.12;
        group.add(roof);

        const stripeY = [3.52, 3.28, 3.04];
        const stripeMats = [matCombiniOrange, matCombiniGreen, matCombiniBlue];
        for (let i = 0; i < 3; i++) {
          const band = addEdges(new THREE.Mesh(new THREE.BoxGeometry(frontSpan + 0.1, 0.2, 0.14), stripeMats[i]));
          band.position.set(0, stripeY[i], faceZ + 0.06);
          group.add(band);
        }

        const badgeBack = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.68, 0.10), matDarkWood));
        badgeBack.position.set(0, 3.28, faceZ + 0.18);
        group.add(badgeBack);
        const badgeSlot = allocSignAtlasSlot(256, 96, drawCombiniBadge);
        const badgeFace = new THREE.Mesh(createAtlasPlaneGeo(1.66, 0.58, badgeSlot), signAtlasMat);
        badgeFace.position.set(0, 3.28, faceZ + 0.24);
        group.add(badgeFace);

        const winFrame = addEdges(new THREE.Mesh(new THREE.BoxGeometry(3.45, 2.0, 0.12), matDarkWood));
        winFrame.position.set(1.45, 1.34, faceZ + 0.05);
        group.add(winFrame);

        const glassSlot = allocSignAtlasSlot(512, 256, drawCombiniGlass);
        const glassFace = new THREE.Mesh(createAtlasPlaneGeo(3.26, 1.82, glassSlot), signAtlasMat);
        glassFace.position.set(1.45, 1.34, faceZ + 0.12);
        group.add(glassFace);

        const glassGlow = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 2.4), matWarmWinGlow);
        glassGlow.position.set(1.45, 1.34, faceZ + 0.18);
        glassGlow.userData.nightStatic = true;
        group.add(glassGlow);

        const doorFrame = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.20, 0.12), matDarkWood));
        doorFrame.position.set(-1.35, 1.10, faceZ + 0.05);
        group.add(doorFrame);

        const doorSlot = allocSignAtlasSlot(256, 256, drawCombiniDoor);
        const doorFace = new THREE.Mesh(createAtlasPlaneGeo(1.60, 2.04, doorSlot), signAtlasMat);
        doorFace.position.set(-1.35, 1.10, faceZ + 0.12);
        group.add(doorFace);

        const doorDivider = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.06, 0.05), solidInkMat);
        doorDivider.position.set(-1.35, 1.10, faceZ + 0.14);
        group.add(doorDivider);

        addVendingMachine(group, { x: -3.02, y: 0.144, z: faceZ + 0.36, rotY: 0 });

        world.add(group);
        registerBox(group, buildingBoxes, 0.0);
      }

      // TIGHT, LAYERED COZY JAPANESE STREETWALL (Both Sides, z = +58 down to -48)
      const buildingSlots = [
        // LEFT SIDE (side = -1, facing +X -> rotY = +PI/2)
        { type: 'machiya', z: 53.5, side: -1, depthSpan: 6.2, frontSpan: 8.2, height: 6.2, upperMat: matPlaster, roofMat: matRoof, norenMat: matNorenIndigo, hasSudare: true, signKanji: '茶房', standingSign: '抹茶' },
        { type: 'small',   z: 44.6, side: -1, depthSpan: 5.8, frontSpan: 7.4, height: 3.35, wallMat: matPlasterWarm, roofMat: matTerracottaRoof, norenMat: matNorenRed, signKanji: '古本' },
        // (sakura pocket around z = 36.8)
        { type: 'machiya', z: 28.6, side: -1, depthSpan: 6.2, frontSpan: 8.4, height: 6.0, upperMat: matPlasterWarm, roofMat: matRoof, norenMat: matNorenCream, hasSudare: true, signKanji: '喫茶', hasBicycle: true },
        { type: 'combini', z: 19.6, side: -1, depthSpan: 6.2 },
        // (sakura pocket around z = 11.8)
        { type: 'machiya', z: 3.4,  side: -1, depthSpan: 6.2, frontSpan: 8.4, height: 6.4, upperMat: matClapboard, roofMat: matRoof, norenMat: matNorenIndigo, hasSudare: false, signKanji: '和菓子', standingSign: '団子' },
        { type: 'small',   z: -5.8, side: -1, depthSpan: 5.8, frontSpan: 7.8, height: 3.45, wallMat: matPlaster, roofMat: matRoof, norenMat: matNorenRed, signKanji: '珈琲', hasAwning: true },
        { type: 'machiya', z: -15.2, side: -1, depthSpan: 6.0, frontSpan: 7.6, height: 5.9, upperMat: matPlasterWarm, roofMat: matTerracottaRoof, norenMat: matNorenIndigo, hasSudare: true, signKanji: '酒処', lanternColor: 'red' },
        // (FUMIKIRI RAILWAY CROSSING CORRIDOR z = -28.0 .. -21.0)
        { type: 'machiya', z: -33.8, side: -1, depthSpan: 6.2, frontSpan: 7.8, height: 6.1, upperMat: matPlaster, roofMat: matRoof, norenMat: matNorenRed, hasSudare: true, signKanji: 'そば' },
        { type: 'small',   z: -42.6, side: -1, depthSpan: 5.8, frontSpan: 7.4, height: 3.35, wallMat: matPlasterWarm, roofMat: matRoof, norenMat: matNorenIndigo, signKanji: '茶寮' },

        // RIGHT SIDE (side = +1, facing -X -> rotY = -PI/2)
        { type: 'small',   z: 54.0, side: 1, depthSpan: 5.8, frontSpan: 7.8, height: 3.40, wallMat: matPlasterWarm, roofMat: matRoof, norenMat: matNorenIndigo, signKanji: '花屋', hasAwning: true },
        { type: 'machiya', z: 44.8, side: 1, depthSpan: 6.2, frontSpan: 8.4, height: 6.3, upperMat: matPlaster, roofMat: matRoof, norenMat: matNorenRed, hasSudare: true, signKanji: '清月', standingSign: '甘味' },
        // (sakura weeping pocket around z = 36.8)
        { type: 'machiya', z: 29.0, side: 1, depthSpan: 6.2, frontSpan: 8.6, height: 6.1, upperMat: matPlaster, roofMat: matRoof, norenMat: matNorenIndigo, hasSudare: true, signKanji: null, horizontalSign: '藤原豆腐店', hasBicycle: true },
        // (sakura pocket around z = 20.6)
        { type: 'ramen',   z: 12.2, side: 1, depthSpan: 5.4 },
        { type: 'machiya', z: 2.6,  side: 1, depthSpan: 6.2, frontSpan: 8.0, height: 6.2, upperMat: matPlasterWarm, roofMat: matTerracottaRoof, norenMat: matNorenCream, hasSudare: true, signKanji: '書店', standingSign: '文庫' },
        // (sakura pocket around z = -6.4)
        { type: 'machiya', z: -15.0, side: 1, depthSpan: 6.0, frontSpan: 8.0, height: 5.9, upperMat: matClapboard, roofMat: matRoof, norenMat: matNorenRed, hasSudare: false, signKanji: '居酒屋', lanternColor: 'red', hasBicycle: true },
        // (FUMIKIRI RAILWAY CROSSING CORRIDOR z = -28.0 .. -21.0)
        { type: 'machiya', z: -34.0, side: 1, depthSpan: 6.2, frontSpan: 8.0, height: 6.2, upperMat: matPlasterWarm, roofMat: matRoof, norenMat: matNorenIndigo, hasSudare: true, signKanji: '工藝' }
      ];

      buildingSlots.forEach((slot) => {
        const xCenter = slot.side * (5.05 + slot.depthSpan * 0.5);
        const rotY = slot.side < 0 ? Math.PI / 2 : -Math.PI / 2;
        if (slot.type === 'machiya') {
          createMachiyaShop({ ...slot, xCenter, zCenter: slot.z, rotY });
        } else if (slot.type === 'small') {
          createSmallMachiya({ ...slot, xCenter, zCenter: slot.z, rotY });
        } else if (slot.type === 'ramen') {
          createRamenShop({ xCenter, zCenter: slot.z, rotY });
        } else if (slot.type === 'combini') {
          createCombini({ xCenter, zCenter: slot.z, rotY });
        }
      });

      // 7E. DESTINATION PLAZA (Harmonized Warm Pokécenter + Machiya Flanks + Porygon + Black Cat)
      function createPokecenterAndDestination() {
        const apron = addEdges(new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.14, 6.2), matCleanCurb), 35);
        apron.position.set(0, 0.07, -51.3);
        world.add(apron);

        const pc = new THREE.Group();
        pc.position.set(0.0, 0, -57.6);

        const w = 9.4;
        const plinthH = 0.30;
        const bodyH = 4.05;
        const roofBaseY = plinthH + bodyH;
        const d = 7.2;
        const chamfer = 1.25;
        const faceZ = d * 0.5;

        function makeChamferedPrismGeo(width, depth, cham, heightVal) {
          const hw = width * 0.5;
          const hd = depth * 0.5;
          const shape = new THREE.Shape();
          shape.moveTo(-hw, hd);
          shape.lineTo(hw, hd);
          shape.lineTo(hw, -hd + cham);
          shape.lineTo(hw - cham, -hd);
          shape.lineTo(-hw + cham, -hd);
          shape.lineTo(-hw, -hd + cham);
          shape.closePath();
          const g = normalizeGeoUVs(new THREE.ExtrudeGeometry(shape, { depth: heightVal, bevelEnabled: false }));
          g.rotateX(-Math.PI / 2);
          return g;
        }

        const plinth = addEdges(new THREE.Mesh(makeChamferedPrismGeo(w + 0.26, d + 0.26, chamfer + 0.06, plinthH), matStoneWall));
        pc.add(plinth);

        const body = addEdges(new THREE.Mesh(makeChamferedPrismGeo(w, d, chamfer, bodyH), matPokecenterWall));
        body.position.y = plinthH;
        pc.add(body);

        const roofEave = addEdges(new THREE.Mesh(makeChamferedPrismGeo(w + 0.56, d + 0.56, chamfer + 0.16, 0.32), matPokecenterRoof));
        roofEave.position.y = roofBaseY;
        pc.add(roofEave);

        const roofBand = addEdges(new THREE.Mesh(makeChamferedPrismGeo(w + 0.14, d + 0.14, chamfer + 0.04, 1.05), matPokecenterRoof));
        roofBand.position.y = roofBaseY + 0.32;
        pc.add(roofBand);

        const archR = 2.22;
        const archShape = new THREE.Shape();
        archShape.absarc(0, 0, archR, 0, Math.PI, false);
        archShape.closePath();
        const archGeo = normalizeGeoUVs(new THREE.ExtrudeGeometry(archShape, {
          depth: d + 0.16,
          curveSegments: 10,
          bevelEnabled: false
        }));
        archGeo.translate(0, 0, -(d + 0.16) * 0.5);
        const roofArch = addEdges(new THREE.Mesh(archGeo, matPokecenterArch), 28);
        roofArch.position.y = roofBaseY + 0.92;
        pc.add(roofArch);

        [-1.65, 1.65].forEach((wx) => {
          const wing = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.22, 0.10), matPokecenterWall));
          wing.position.set(wx, roofBaseY + 0.84, faceZ + 0.14);
          pc.add(wing);
        });

        const entryStep = addEdges(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 0.42), matStone));
        entryStep.position.set(0, 0.22, faceZ + 0.26);
        pc.add(entryStep);

        const doorFrame = addEdges(new THREE.Mesh(new THREE.BoxGeometry(2.85, 2.16, 0.16), matDarkWood));
        doorFrame.position.set(0, plinthH + 1.08, faceZ + 0.10);
        pc.add(doorFrame);

        const pcDoorSlot = allocSignAtlasSlot(512, 256, drawPokecenterDoor);
        const pcDoorFace = new THREE.Mesh(createAtlasPlaneGeo(2.64, 1.98, pcDoorSlot), signAtlasMat);
        pcDoorFace.position.set(0, plinthH + 1.08, faceZ + 0.19);
        pc.add(pcDoorFace);

        const pcDoorGlow = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 2.9), matWarmWinGlow);
        pcDoorGlow.position.set(0, plinthH + 1.15, faceZ + 0.27);
        pcDoorGlow.userData.nightStatic = true;
        pc.add(pcDoorGlow);

        const canopy = addEdges(new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.20, 0.92), matPokecenterRoof));
        canopy.position.set(0, plinthH + 2.26, faceZ + 0.44);
        pc.add(canopy);

        const emblemMount = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.12, 24), matDarkWood), 30);
        emblemMount.rotation.x = Math.PI / 2;
        emblemMount.position.set(0, roofBaseY + 0.84, faceZ + 0.16);
        pc.add(emblemMount);

        const emblemMat = new THREE.MeshBasicMaterial({ map: pokeballTexDay, transparent: true });
        const emblemFace = new THREE.Mesh(new THREE.CircleGeometry(0.68, 32), emblemMat);
        emblemFace.position.set(0, roofBaseY + 0.84, faceZ + 0.23);
        pc.add(emblemFace);
        themedSignMats.push({
          mat: emblemMat,
          dayTex: pokeballTexDay,
          nightTex: null,
          getNightTex: () => createPokeballEmblemTex(true)
        });

        const pcSignFrame = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.86, 0.10), matDarkWood));
        pcSignFrame.position.set(2.48, plinthH + 1.72, faceZ + 0.06);
        pc.add(pcSignFrame);

        const pcSignSlot = allocSignAtlasSlot(256, 128, drawPokecenterPCSign);
        const pcSignFace = new THREE.Mesh(createAtlasPlaneGeo(1.48, 0.74, pcSignSlot), signAtlasMat);
        pcSignFace.position.set(2.48, plinthH + 1.72, faceZ + 0.12);
        pc.add(pcSignFace);

        addMultiPaneWindow(pc, {
          x: -2.48, y: plinthH + 1.72, z: faceZ,
          w: 1.48, h: 1.15, axis: 'z', dir: 1, forceLit: true, isShoji: true
        });

        addPorchLantern(pc, -1.85, plinthH + 2.0, faceZ + 0.34, 'cream');
        addPorchLantern(pc, 1.85, plinthH + 2.0, faceZ + 0.34, 'cream');

        world.add(pc);
        registerBox(pc, buildingBoxes, 0.0);

        // Flanking warm Machiya townhouses on left & right of plaza (clear ~1.3m alley gap from Pokécenter eaves at x = ±4.98)
        createMachiyaShop({
          xCenter: -10.2,
          zCenter: -56.6,
          rotY: 0,
          frontSpan: 7.0,
          depthSpan: 6.4,
          height: 6.8,
          upperMat: matPlasterWarm,
          roofMat: matRoof,
          norenMat: matNorenIndigo,
          hasSudare: true,
          signKanji: '道場'
        });

        createSmallMachiya({
          xCenter: 9.6,
          zCenter: -57.0,
          rotY: 0,
          frontSpan: 6.0,
          depthSpan: 5.2,
          height: 3.5,
          wallMat: matPlaster,
          roofMat: matTerracottaRoof,
          norenMat: matNorenRed,
          signKanji: '茶屋'
        });

        // Static mid-ground flanking rooftop silhouettes behind the destination plaza
        [
          { x: -16.5, z: -68.5, w: 6.4, h: 4.4, d: 5.2, wall: matPlasterWarm, roof: matRoof },
          { x: -20.8, z: -73.0, w: 5.8, h: 3.6, d: 4.8, wall: matPlasterWarm, roof: matTerracottaRoof },
          { x: 16.0, z: -69.0, w: 6.2, h: 4.2, d: 5.0, wall: matPlasterWarm, roof: matTerracottaRoof },
          { x: 20.6, z: -74.0, w: 5.6, h: 3.8, d: 4.6, wall: matPlasterWarm, roof: matRoof }
        ].forEach((bg) => {
          const wallMesh = addEdges(new THREE.Mesh(new THREE.BoxGeometry(bg.w, bg.h, bg.d), bg.wall));
          wallMesh.position.set(bg.x, bg.h * 0.5, bg.z);
          world.add(wallMesh);
          const roofMesh = addEdges(new THREE.Mesh(new THREE.ConeGeometry(bg.w * 0.72, 1.75, 4), bg.roof));
          roofMesh.rotation.y = Math.PI / 4;
          roofMesh.position.set(bg.x, bg.h + 0.85, bg.z);
          world.add(roofMesh);
        });

        // Warm festive hanging chōchin lantern string anchored cleanly between two dark-timber plaza poles
        const lanternPoleX = 4.58;
        const lanternPoleZ = -45.5;
        const lanternAnchorY = 5.45;
        [-lanternPoleX, lanternPoleX].forEach((px) => {
          const pGroup = new THREE.Group();
          pGroup.position.set(px, 0.14, lanternPoleZ);

          const plinth = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.42), matStoneWall), 30);
          plinth.position.y = 0.22;
          pGroup.add(plinth);

          const pole = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.18, 5.65, 0.18), matDarkWood), 30);
          pole.position.y = 2.825;
          pGroup.add(pole);

          // Small decorative Kyoto roofed cap + mounting collar at anchor height
          const cap = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.12, 0.40), matRoof), 30);
          cap.position.y = 5.68;
          pGroup.add(cap);

          const collar = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.28), matCedarWood), 30);
          collar.position.y = lanternAnchorY - 0.14;
          pGroup.add(collar);

          world.add(pGroup);
        });

        const stringCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(-lanternPoleX, lanternAnchorY, lanternPoleZ),
          new THREE.Vector3(0, 4.75, lanternPoleZ),
          new THREE.Vector3(lanternPoleX, lanternAnchorY, lanternPoleZ)
        );
        world.add(new THREE.Mesh(new THREE.TubeGeometry(stringCurve, 18, 0.018, 5, false), solidInkMat));
        for (let i = 1; i <= 7; i++) {
          const pt = stringCurve.getPoint(i / 8);
          addPorchLantern(world, pt.x, pt.y - 0.24, pt.z, i % 2 === 0 ? 'red' : 'cream');
        }

        // Porygon outside the Pokécenter (deferred WebP/PNG load)
        const PORYGON_HEIGHT = 1.70;
        const PORYGON_POS_X = 3.22;
        const PORYGON_POS_Z = -52.4;

        const porygonGeo = new THREE.PlaneGeometry(1, 1);
        porygonGeo.translate(0, 0.5, 0);

        const porygonMat = new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: null },
            uDissolve: { value: 1.0 },
            uAmbientTint: sharedUniforms.uAmbientTint,
            uShadowTint: sharedUniforms.uShadowTint,
            uInkColor: sharedUniforms.uInkColor,
            uFogColor: sharedUniforms.uFogColor,
            uFogDensitySq: sharedUniforms.uFogDensitySq,
            uNightFactor: sharedUniforms.uNightFactor,
            uTime: sharedUniforms.uTime
          },
          vertexShader: `
            varying vec2 vUv;
            varying float vFogDepth;
            void main() {
              vUv = uv;
              vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
              vFogDepth = -mvPos.z;
              gl_Position = projectionMatrix * mvPos;
            }
          `,
          fragmentShader: `
            uniform sampler2D uMap;
            uniform float uDissolve;
            uniform vec3 uAmbientTint;
            uniform vec3 uShadowTint;
            uniform vec3 uInkColor;
            uniform vec3 uFogColor;
            uniform float uFogDensitySq;
            uniform float uNightFactor;
            uniform float uTime;

            varying vec2 vUv;
            varying float vFogDepth;

            ${halftoneGLSL}

            void main() {
              if (uDissolve >= 0.995) discard;
              vec4 tex = texture2D(uMap, vUv);
              if (tex.a < 0.08) discard;

              float luma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
              vec3 desaturated = mix(vec3(luma), tex.rgb, mix(0.72, 0.80, uNightFactor));
              vec3 litCol = desaturated * mix(vec3(1.0), uAmbientTint, mix(0.55, 0.84, uNightFactor));

              float shadeAmt = smoothstep(0.80, 0.22, luma) * mix(0.45, 0.90, uNightFactor);
              float dotMask = screenHalftone(4.8, shadeAmt * 0.48);

              vec3 shadowTone = mix(litCol, uShadowTint, mix(0.36, 0.72, uNightFactor));
              vec3 col = mix(litCol, shadowTone, dotMask * mix(0.38, 0.78, uNightFactor));

              if (luma < 0.18) {
                col = mix(col, uInkColor, 0.46);
              }

              if (uNightFactor > 0.5) {
                float bottomBounce = smoothstep(0.58, 0.0, vUv.y);
                float sideRim = smoothstep(0.26, 0.48, abs(vUv.x - 0.5)) * smoothstep(0.14, 0.86, vUv.y);
                float topRim = smoothstep(0.72, 0.98, vUv.y);
                float pulse = 0.92 + 0.08 * sin(uTime * 1.8);
                col += vec3(0.16, 0.11, 0.08) * bottomBounce * uNightFactor * pulse;
                col += vec3(0.10, 0.18, 0.24) * sideRim * uNightFactor;
                col += vec3(0.14, 0.08, 0.18) * topRim * uNightFactor;
              } else {
                float warmHourRim = smoothstep(0.55, 0.96, vUv.y) * 0.10 + smoothstep(0.25, 0.48, abs(vUv.x - 0.5)) * 0.06;
                col += vec3(1.0, 0.80, 0.52) * warmHourRim;
              }

              float finalAlpha = tex.a;
              if (uDissolve > 0.004) {
                vec2 sc = gl_FragCoord.xy / 5.8;
                float c45 = 0.70710678;
                vec2 rot = vec2(sc.x * c45 - sc.y * c45, sc.x * c45 + sc.y * c45);
                float dist = length(fract(rot) - 0.5);
                float radius = mix(0.82, 0.0, uDissolve);
                float hMask = 1.0 - smoothstep(radius - 0.06, radius + 0.06, dist);
                float fade = 1.0 - smoothstep(0.32, 1.0, uDissolve);
                finalAlpha *= hMask * fade;
                if (finalAlpha < 0.02) discard;
              }

              float fogFactor = 1.0 - exp(-uFogDensitySq * vFogDepth * vFogDepth);
              col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
              gl_FragColor = vec4(col, finalAlpha);
            }
          `,
          transparent: true,
          side: THREE.DoubleSide
        });

        const porygonMesh = new THREE.Mesh(porygonGeo, porygonMat);
        porygonMesh.position.set(PORYGON_POS_X, 0.145, PORYGON_POS_Z);
        porygonMesh.rotation.y = -0.22;
        porygonMesh.scale.set(PORYGON_HEIGHT / 1.05, PORYGON_HEIGHT, 1);
        porygonMesh.visible = false;
        porygonMesh.userData.dynamic = true;
        world.add(porygonMesh);

        const porygonShadowMat = new THREE.ShaderMaterial({
          uniforms: {
            uInkColor: sharedUniforms.uInkColor,
            uFogColor: sharedUniforms.uFogColor,
            uFogDensitySq: sharedUniforms.uFogDensitySq,
            uDissolve: porygonMat.uniforms.uDissolve
          },
          vertexShader: `
            varying vec2 vUv;
            varying float vFogDepth;
            void main() {
              vUv = uv;
              vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
              vFogDepth = -mvPos.z;
              gl_Position = projectionMatrix * mvPos;
            }
          `,
          fragmentShader: `
            uniform vec3 uInkColor;
            uniform vec3 uFogColor;
            uniform float uFogDensitySq;
            uniform float uDissolve;
            varying vec2 vUv;
            varying float vFogDepth;

            ${halftoneGLSL}

            void main() {
              if (uDissolve >= 0.995) discard;
              float r = length((vUv - 0.5) * 2.0);
              if (r > 1.0) discard;
              float falloff = pow(1.0 - r, 1.6);
              float dotMask = screenHalftone(4.8, falloff * 0.55);
              float fogFactor = 1.0 - exp(-uFogDensitySq * vFogDepth * vFogDepth);
              vec3 col = mix(uInkColor, uFogColor, clamp(fogFactor, 0.0, 1.0));
              gl_FragColor = vec4(col, falloff * mix(0.28, 0.42, dotMask) * (1.0 - uDissolve));
            }
          `,
          transparent: true,
          depthWrite: false
        });
        const porygonShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.85), porygonShadowMat);
        porygonShadow.rotation.x = -Math.PI / 2;
        porygonShadow.position.set(PORYGON_POS_X, 0.147, PORYGON_POS_Z);
        porygonShadow.visible = false;
        porygonShadow.userData.dynamic = true;
        world.add(porygonShadow);

        triggerPorygonLoadFn = () => {
          if (porygonLoadStarted || isDisposedRef.current) return;
          porygonLoadStarted = true;
          const texLoader = new THREE.TextureLoader();
          const onPorygonLoaded = (tex) => {
            if (isDisposedRef.current) {
              tex.dispose();
              return;
            }
            tex.anisotropy = maxAniso;
            tex.needsUpdate = true;
            porygonMat.uniforms.uMap.value = tex;
            porygonMat.uniforms.uDissolve.value = 1.0;
            if (tex.image && tex.image.width && tex.image.height) {
              const aspect = tex.image.width / tex.image.height;
              porygonMesh.scale.set(PORYGON_HEIGHT * aspect, PORYGON_HEIGHT, 1);
              porygonShadow.scale.set(Math.max(0.85, aspect), 1, 1);
            }
            porygonMesh.visible = true;
            porygonShadow.visible = true;
            pendingOverworldFades.push({ uniform: porygonMat.uniforms.uDissolve, progress: 0.0, duration: 0.75 });
          };
          texLoader.load(
            '/porygon.webp',
            onPorygonLoaded,
            undefined,
            () => {
              if (isDisposedRef.current) return;
              texLoader.load('/porygon.png', onPorygonLoaded);
            }
          );

          // Load Team Rocket cutout alongside Porygon (.webp with .png fallback)
          const onRocketLoaded = (tex) => {
            if (isDisposedRef.current) {
              tex.dispose();
              return;
            }
            tex.anisotropy = maxAniso;
            tex.needsUpdate = true;
            rocketMat.uniforms.uMap.value = tex;
            rocketMat.uniforms.uDissolve.value = 1.0;
            if (tex.image && tex.image.width && tex.image.height) {
              const aspect = tex.image.width / tex.image.height;
              rocketMesh.scale.set(ROCKET_HEIGHT * aspect, ROCKET_HEIGHT, 1);
              rocketShadow.scale.set(Math.max(1.1, aspect * 1.15), 1, 1);
            }
            rocketMesh.visible = true;
            rocketShadow.visible = true;
            pendingOverworldFades.push({ uniform: rocketMat.uniforms.uDissolve, progress: 0.0, duration: 0.75 });
          };
          texLoader.load(
            '/characters/team-rocket.webp',
            onRocketLoaded,
            undefined,
            () => {
              if (isDisposedRef.current) return;
              texLoader.load('/characters/team-rocket.png', onRocketLoaded);
            }
          );
        };

        // Team Rocket (Jessie, James & Meowth) on the left of the Pokécenter apron (replaces the black cat!)
        const ROCKET_HEIGHT = 2.15;
        const ROCKET_POS_X = -2.65;
        const ROCKET_POS_Z = -48.6;

        const rocketMat = porygonMat.clone();
        rocketMat.uniforms = {
          ...porygonMat.uniforms,
          uMap: { value: null },
          uDissolve: { value: 1.0 }
        };

        const rocketMesh = new THREE.Mesh(porygonGeo, rocketMat);
        rocketMesh.position.set(ROCKET_POS_X, 0.145, ROCKET_POS_Z);
        rocketMesh.rotation.y = 0.24;
        rocketMesh.scale.set(ROCKET_HEIGHT * (1019 / 923), ROCKET_HEIGHT, 1);
        rocketMesh.visible = false;
        rocketMesh.userData.dynamic = true;
        world.add(rocketMesh);

        const rocketShadowMat = porygonShadowMat.clone();
        rocketShadowMat.uniforms = {
          ...porygonShadowMat.uniforms,
          uDissolve: rocketMat.uniforms.uDissolve
        };
        const rocketShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.92), rocketShadowMat);
        rocketShadow.rotation.x = -Math.PI / 2;
        rocketShadow.position.set(ROCKET_POS_X, 0.147, ROCKET_POS_Z);
        rocketShadow.visible = false;
        rocketShadow.userData.dynamic = true;
        world.add(rocketShadow);
      }

      const pendingOverworldFades = [];
      let porygonLoadStarted = false;
      let triggerPorygonLoadFn = null;

      createPokecenterAndDestination();

      const signAtlasDayTex = buildSignAtlasTex(false);
      signAtlasMat.map = signAtlasDayTex;
      themedSignMats.push({
        mat: signAtlasMat,
        dayTex: signAtlasDayTex,
        nightTex: null,
        getNightTex: () => buildSignAtlasTex(true)
      });

      // 7F. HERO TOYOTA COROLLA AE86 (Stripped Low-Poly GLB from user's .blend!) + PARKED KEI VAN + STREET SIGNS
      const AE86_POS = { x: 2.52, y: 0.015, z: 29.2, rotY: -0.05 };
      const ae86Container = new THREE.Group();
      ae86Container.position.set(AE86_POS.x, AE86_POS.y, AE86_POS.z);
      ae86Container.rotation.y = AE86_POS.rotY;
      ae86Container.userData.dynamic = true;
      world.add(ae86Container);

      // Halftone ground contact shadow under vehicles
      const carShadowMat = new THREE.ShaderMaterial({
        uniforms: {
          uInkColor: sharedUniforms.uInkColor,
          uFogColor: sharedUniforms.uFogColor,
          uFogDensitySq: sharedUniforms.uFogDensitySq,
          uDissolve: { value: 0.0 }
        },
        vertexShader: `
          varying vec2 vUv;
          varying float vFogDepth;
          void main() {
            vUv = uv;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vFogDepth = -mvPos.z;
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uInkColor;
          uniform vec3 uFogColor;
          uniform float uFogDensitySq;
          uniform float uDissolve;
          varying vec2 vUv;
          varying float vFogDepth;
          ${halftoneGLSL}
          void main() {
            if (uDissolve >= 0.995) discard;
            vec2 p = (vUv - 0.5) * 2.0;
            float boxDist = length(max(abs(p) - vec2(0.45, 0.62), 0.0)) / 0.42;
            if (boxDist > 1.0) discard;
            float falloff = pow(1.0 - boxDist, 1.45);
            float dotMask = screenHalftone(4.8, falloff * 0.62);
            float fogFactor = 1.0 - exp(-uFogDensitySq * vFogDepth * vFogDepth);
            vec3 col = mix(uInkColor, uFogColor, clamp(fogFactor, 0.0, 1.0));
            gl_FragColor = vec4(col, falloff * mix(0.28, 0.50, dotMask) * (1.0 - uDissolve));
          }
        `,
        transparent: true,
        depthWrite: false
      });

      const ae86ShadowMat = carShadowMat.clone();
      ae86ShadowMat.uniforms = {
        ...carShadowMat.uniforms,
        uDissolve: ae86DissolveUniform
      };
      const ae86Shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 4.75), ae86ShadowMat);
      ae86Shadow.rotation.x = -Math.PI / 2;
      ae86Shadow.position.set(0, 0.012, 0.12);
      ae86Container.add(ae86Shadow);

      // Nighttime warm headlight glow halos + road beam pools + crimson tail light halos for the AE86!
      [-0.56, 0.56].forEach((hx) => {
        const hlGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), matLanternGlow);
        hlGlow.position.set(hx, 0.62, 2.02);
        hlGlow.visible = false;
        ae86Container.add(hlGlow);
        dynamicNightMeshes.push(hlGlow);

        const tlGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.85), matRedBeaconGlow);
        tlGlow.position.set(hx, 0.66, -1.96);
        tlGlow.visible = false;
        ae86Container.add(tlGlow);
        dynamicNightMeshes.push(tlGlow);
      });
      const ae86BeamPool = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 5.2), lightPoolMat);
      ae86BeamPool.rotation.x = -Math.PI / 2;
      ae86BeamPool.position.set(0, 0.022, 4.35);
      ae86BeamPool.visible = false;
      ae86Container.add(ae86BeamPool);
      dynamicNightMeshes.push(ae86BeamPool);

      obstacleBoxes.push(new THREE.Box3(
        new THREE.Vector3(AE86_POS.x - 1.15, 0, AE86_POS.z - 2.35),
        new THREE.Vector3(AE86_POS.x + 1.15, 1.5, AE86_POS.z + 2.35)
      ));

      const ae86MaterialMap = {
        ae86_paint: matAE86Paint,
        ae86_second_paint: matAE86SecondPaint,
        ae86_black: matAE86Black,
        ae86_windows: matAE86Windows,
        ae86_tire: matAE86Tire,
        ae86_rims: matAE86Rims,
        ae86_mirrors: matAE86Black,
        ae86_exhaust: matAE86Exhaust,
        ae86_plate: matAE86Plate,
        ae86_white_lights: matAE86Headlight,
        ae86_red_lights: matAE86Taillight,
        ae86_orange_lights: matAE86TurnLight
      };

      const gltfLoader = new GLTFLoader();
      gltfLoader.load('/models/ae86.glb', (gltf) => {
        if (isDisposedRef.current) {
          disposeSceneTree(gltf.scene);
          return;
        }
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        const invRootMatrix = new THREE.Matrix4().copy(root.matrixWorld).invert();
        const relMatrix = new THREE.Matrix4();
        const edgeGeos = [];
        const replacedGltfMats = new Set();

        root.traverse((obj) => {
          if (!obj.isMesh) return;
          const oldMat = obj.material;
          const m = ae86MaterialMap[obj.name] || matAE86Black;
          obj.material = m;
          if (oldMat) {
            if (Array.isArray(oldMat)) {
              for (let i = 0; i < oldMat.length; i++) {
                if (oldMat[i] && oldMat[i] !== m) replacedGltfMats.add(oldMat[i]);
              }
            } else if (oldMat !== m) {
              replacedGltfMats.add(oldMat);
            }
          }
          // Selective crisp newspaper fine-line-art ink edges merged into 1 LineSegments
          if (obj.name === 'ae86_rims' || obj.name === 'ae86_tire') return;
          if (!perfTier.fullVehicleEdges && obj.name === 'ae86_black') return;
          const edgeThreshold = (obj.name === 'ae86_paint' || obj.name === 'ae86_second_paint' || obj.name === 'ae86_windows')
            ? 28
            : (obj.name === 'ae86_black' ? 36 : 44);
          const rawEdges = new THREE.EdgesGeometry(obj.geometry, edgeThreshold);
          const posAttr = rawEdges.getAttribute('position');
          if (posAttr && posAttr.count > 0) {
            obj.updateMatrixWorld(true);
            relMatrix.multiplyMatrices(invRootMatrix, obj.matrixWorld);
            rawEdges.applyMatrix4(relMatrix);
            edgeGeos.push(rawEdges);
          } else {
            rawEdges.dispose();
          }
        });

        replacedGltfMats.forEach((oldMat) => {
          if (oldMat.map) oldMat.map.dispose();
          oldMat.dispose();
        });

        if (edgeGeos.length > 0) {
          const mergedEdges = mergeGeometries(edgeGeos, false);
          for (let i = 0; i < edgeGeos.length; i++) edgeGeos[i].dispose();
          if (mergedEdges) {
            mergedEdges.computeBoundingSphere();
            const edgeLines = new THREE.LineSegments(mergedEdges, ae86EdgeMat);
            edgeLines.matrixAutoUpdate = false;
            edgeLines.updateMatrix();
            root.add(edgeLines);
          }
        }

        root.traverse((obj) => {
          obj.matrixAutoUpdate = false;
          obj.updateMatrix();
        });

        ae86Container.add(root);
        ae86Loaded = true;
      });

      // Second cozy parked low-poly Japanese Kei Van (Photo 3 inspiration!) further down on the left curb
      function addParkedKeiVan(x, z, rotY = 0) {
        const vg = new THREE.Group();
        vg.position.set(x, 0.015, z);
        vg.rotation.y = rotY;

        const bodyMat = makeVehicleMat(0xf4ead6, 0.55, 4.8);
        const lowerBody = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.78, 3.25), bodyMat), 24, vehicleEdgeMat);
        lowerBody.position.set(0, 0.64, 0);
        vg.add(lowerBody);

        const cabin = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.78, 2.75), bodyMat), 24, vehicleEdgeMat);
        cabin.position.set(0, 1.38, -0.14);
        vg.add(cabin);

        // Windows
        const frontWind = addEdges(new THREE.Mesh(new THREE.PlaneGeometry(1.26, 0.56), matVanWindows), 30, vehicleEdgeMat);
        frontWind.position.set(0, 1.40, 1.245);
        vg.add(frontWind);

        const rearWind = addEdges(new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.56), matVanWindows), 30, vehicleEdgeMat);
        rearWind.rotation.y = Math.PI;
        rearWind.position.set(0, 1.40, -1.525);
        vg.add(rearWind);

        [-0.72, 0.72].forEach((sx) => {
          const sw = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 0.52), matVanWindows);
          sw.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
          sw.position.set(sx, 1.40, -0.14);
          vg.add(sw);
        });

        // Bumpers & taillights
        const fBump = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.24, 0.16), matVanBlack), 26, vehicleEdgeMat);
        fBump.position.set(0, 0.34, 1.62);
        vg.add(fBump);
        const rBump = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.24, 0.16), matVanBlack), 26, vehicleEdgeMat);
        rBump.position.set(0, 0.34, -1.62);
        vg.add(rBump);

        [-0.52, 0.52].forEach((lx) => {
          const tl = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.06), matVanTaillight));
          tl.position.set(lx, 0.72, -1.63);
          vg.add(tl);
        });

        // 4 wheels
        [[-0.68, 1.02], [0.68, 1.02], [-0.68, -1.04], [0.68, -1.04]].forEach(([wx, wz]) => {
          const wMesh = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 10), matAE86Tire), 32);
          wMesh.rotation.z = Math.PI / 2;
          wMesh.position.set(wx, 0.28, wz);
          vg.add(wMesh);
        });

        const vShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 3.85), carShadowMat);
        vShadow.rotation.x = -Math.PI / 2;
        vShadow.position.set(0, 0.012, 0);
        vg.add(vShadow);

        world.add(vg);
        obstacleBoxes.push(new THREE.Box3(
          new THREE.Vector3(x - 0.95, 0, z - 1.9),
          new THREE.Vector3(x + 0.95, 1.9, z + 1.9)
        ));
      }

      addParkedKeiVan(-2.55, 4.2, 0.04);

      // Photo 3 Japanese Blue Parking Sign ("P 40" + "P" stack) right beside the parked AE86!
      function addJapaneseParkingSign(x, z) {
        const sg = new THREE.Group();
        sg.position.set(x, 0.14, z);

        const post = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 3.35, 8), matPole), 30);
        post.position.y = 1.675;
        sg.add(post);

        const circleTex = createParkingSignTex('circle');
        const squareTex = createParkingSignTex('square');

        const cBack = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 16), matSignBlue), 30);
        cBack.rotation.x = Math.PI / 2;
        cBack.position.set(0, 3.05, 0.05);
        sg.add(cBack);
        const cFace = new THREE.Mesh(new THREE.CircleGeometry(0.31, 20), new THREE.MeshBasicMaterial({ map: circleTex, transparent: true }));
        cFace.position.set(0, 3.05, 0.075);
        sg.add(cFace);

        const sBack = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.04), matSignBlue));
        sBack.position.set(0, 2.34, 0.05);
        sg.add(sBack);
        const sFace = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.54), new THREE.MeshBasicMaterial({ map: squareTex }));
        sFace.position.set(0, 2.34, 0.075);
        sg.add(sFace);

        // Small Japanese hours sub-plate
        const subPlate = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.24, 0.03), matPlaster));
        subPlate.position.set(0, 1.88, 0.05);
        sg.add(subPlate);

        world.add(sg);
      }

      // Placed cleanly along the curb just past Fujiwara Tofu Shop's hisashi eave (ends at z = 33.48, x = 3.91)
      addJapaneseParkingSign(3.74, 34.45);

      // Iconic Japanese Orange-Rimmed Convex Street Mirror (カーブミラー) at sakura alley corner
      function addConvexMirror(x, z, rotY = 0) {
        const mg = new THREE.Group();
        mg.position.set(x, 0.14, z);
        mg.rotation.y = rotY;

        const post = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 3.1, 8), matWarningYellow), 30);
        post.position.y = 1.55;
        mg.add(post);

        const rim = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.09, 16), matMirrorOrange), 30);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(0, 2.95, 0.06);
        mg.add(rim);

        const mirrorGlass = new THREE.Mesh(new THREE.CircleGeometry(0.30, 18), matAE86Windows);
        mirrorGlass.position.set(0, 2.95, 0.11);
        mg.add(mirrorGlass);

        const hood = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 0.22), matMirrorOrange));
        hood.position.set(0, 3.32, 0.14);
        mg.add(hood);

        world.add(mg);
      }

      addConvexMirror(-3.98, 13.8, 0.42);

      // 7G. PHOTO 2: ICONIC JAPANESE FUMIKIRI RAILWAY CROSSING + PASSING YELLOW COMMUTER TRAIN!
      const CROSSING_Z = -24.5;
      const crossingBarrierArms = [];
      const crossingBeaconLamps = [];
      const crossingBeaconHalos = [];
      let trainGroup = null;
      let trainX = -62;
      let trainState = 'idle'; // 'idle' | 'warning' | 'passing' | 'clearing'
      let trainTimer = 2.4; // first yellow train glides across shortly after landing!
      let barrierAngle = 1.42; // radians: 1.42 = raised (~81 deg), 0.0 = lowered across road

      function buildFumikiriAndTrain() {
        const fg = new THREE.Group();
        fg.position.set(0, 0, CROSSING_Z);
        world.add(fg);

        // Gravel railway ballast bed cutting perpendicularly across the street
        const ballast = addEdges(new THREE.Mesh(new THREE.BoxGeometry(110, 0.06, 4.6), matRailBallast), 35);
        ballast.position.set(0, 0.012, 0);
        fg.add(ballast);

        // Wooden crossing deck planks flush over the street lane (x = -3.7..+3.7)
        const deck = addEdges(new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.036, 3.2), matStone), 35);
        deck.position.set(0, 0.028, 0);
        fg.add(deck);

        // Weathered wooden sleepers outside the road
        const sleeperGeo = new THREE.BoxGeometry(0.24, 0.08, 2.25);
        for (let sx = -46; sx <= 46; sx += 0.85) {
          if (Math.abs(sx) < 3.6) continue;
          const sleeper = addEdges(new THREE.Mesh(sleeperGeo, matDarkWood), 35);
          sleeper.position.set(sx, 0.055, 0);
          fg.add(sleeper);
        }

        // Twin gleaming steel rails running east-west
        [-0.72, 0.72].forEach((rz) => {
          const rail = addEdges(new THREE.Mesh(new THREE.BoxGeometry(110, 0.08, 0.09), matRailSteel), 35);
          rail.position.set(0, 0.065, rz);
          fg.add(rail);
        });

        // Overhead railway catenary wires across the street (Photo 2!)
        [5.15, 5.75].forEach((wy) => {
          const catWire = new THREE.Mesh(new THREE.BoxGeometry(92, 0.028, 0.028), solidInkMat);
          catWire.position.set(0, wy, 0);
          fg.add(catWire);
        });

        // Side railway track fences flanking the crossing corridor
        [-1, 1].forEach((side) => {
          [-2.6, 2.6].forEach((fz) => {
            const wall = addEdges(new THREE.Mesh(new THREE.BoxGeometry(18, 1.05, 0.16), matStoneWall));
            wall.position.set(side * 14.5, 0.525, fz);
            fg.add(wall);
          });
        });

        // Two iconic yellow-and-black Fumikiri crossing poles (NW & SE corners of crossing!)
        const poleSpecs = [
          { x: -3.95, z: 2.35, armDir: 1 },
          { x: 3.95, z: -2.35, armDir: -1 }
        ];

        poleSpecs.forEach((ps) => {
          const pg = new THREE.Group();
          pg.position.set(ps.x, 0, ps.z);

          // Yellow & black alternating striped pole
          for (let s = 0; s < 7; s++) {
            const seg = addEdges(new THREE.Mesh(
              new THREE.CylinderGeometry(0.085, 0.09, 0.54, 8),
              s % 2 === 0 ? matWarningYellow : matWarningBlack
            ), 30);
            seg.position.y = 0.27 + s * 0.54;
            pg.add(seg);
          }

          // Crossing bell dome cap
          const bell = addEdges(new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), matMetalArm), 30);
          bell.position.y = 3.92;
          pg.add(bell);

          // Yellow-and-black X-shaped crossbuck (踏切警標) facing +Z
          [0.62, -0.62].forEach((rz) => {
            const xBar = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 0.05), matWarningYellow));
            xBar.position.set(0, 3.26, 0.12);
            xBar.rotation.z = rz;
            pg.add(xBar);
            const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.15, 0.058), matWarningBlack);
            stripe.position.set(0, 3.26, 0.125);
            stripe.rotation.z = rz;
            pg.add(stripe);
          });

          // Twin red alternating warning lights box (Photo 2!)
          const lampBar = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.14), matWarningBlack));
          lampBar.position.set(0, 2.52, 0.10);
          pg.add(lampBar);

          [-0.28, 0.28].forEach((lx, lIdx) => {
            const lMat = new THREE.MeshBasicMaterial({ color: 0x4a1e1c });
            const lDisc = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12), lMat);
            lDisc.position.set(lx, 2.52, 0.18);
            lDisc.userData.dynamic = true;
            pg.add(lDisc);
            crossingBeaconLamps.push({ mat: lMat, phase: lIdx });

            const lHalo = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), matRedBeaconGlow);
            lHalo.position.set(lx, 2.52, 0.22);
            lHalo.visible = false;
            lHalo.userData.dynamic = true;
            pg.add(lHalo);
            crossingBeaconHalos.push({ mesh: lHalo, phase: lIdx });
          });

          // Counterweighted striped barrier arm pivot (shadan-ki)
          const pivotBox = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.92, 0.34), matWarningYellow));
          pivotBox.position.set(ps.armDir * 0.26, 0.46, 0);
          pg.add(pivotBox);

          const armPivot = new THREE.Group();
          armPivot.position.set(ps.armDir * 0.26, 0.86, 0);

          const armLen = 3.85;
          const armSegs = 8;
          for (let a = 0; a < armSegs; a++) {
            const segW = armLen / armSegs;
            const seg = addEdges(new THREE.Mesh(
              new THREE.BoxGeometry(segW, 0.09, 0.06),
              a % 2 === 0 ? matWarningYellow : matWarningBlack
            ));
            seg.position.set(ps.armDir * (segW * (a + 0.5)), 0, 0);
            armPivot.add(seg);
          }
          // Counterweight stub
          const cw = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.12), matWarningBlack));
          cw.position.set(-ps.armDir * 0.32, 0, 0);
          armPivot.add(cw);

          armPivot.rotation.z = ps.armDir * barrierAngle;
          pg.add(armPivot);
          fg.add(pg);
          bakeArchMaterialsForMerge(armPivot);
          mergeStaticGroup(THREE, armPivot);
          armPivot.userData.dynamic = true;
          crossingBarrierArms.push({ pivot: armPivot, dir: ps.armDir });
        });

        // 2-Car Warm Yellow Japanese Commuter Train (Photo 2!)
        trainGroup = new THREE.Group();
        trainGroup.position.set(trainX, 0.10, 0);

        const carLen = 14.5;
        const carH = 3.35;
        const carW = 2.65;

        function createTrainCar(offsetX, isLead) {
          const car = new THREE.Group();
          car.position.x = offsetX;

          // Undercarriage & twin bogies
          const under = addEdges(new THREE.Mesh(new THREE.BoxGeometry(carLen - 0.5, 0.42, carW - 0.3), matTrainBogie));
          under.position.y = 0.46;
          car.add(under);

          [-4.6, 4.6].forEach((bx) => {
            [-0.95, 0.95].forEach((wx) => {
              const wheel = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 2.0, 10), matTrainBogie), 32);
              wheel.rotation.x = Math.PI / 2;
              wheel.position.set(bx + wx, 0.36, 0);
              car.add(wheel);
            });
          });

          // Bright warm yellow commuter car shell
          const body = addEdges(new THREE.Mesh(new THREE.BoxGeometry(carLen, carH, carW), matTrainYellow), 24, vehicleEdgeMat);
          body.position.y = 0.68 + carH * 0.5;
          car.add(body);

          // Rounded pale-grey roof + rooftop AC pods
          const roof = addEdges(new THREE.Mesh(new THREE.BoxGeometry(carLen + 0.08, 0.24, carW - 0.16), matTrainRoof));
          roof.position.y = 0.68 + carH + 0.12;
          car.add(roof);

          [-3.8, 0, 3.8].forEach((ax) => {
            const ac = addEdges(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.28, 1.35), matTrainDoor));
            ac.position.set(ax, 0.68 + carH + 0.36, 0);
            car.add(ac);
          });

          // Diamond pantograph on lead car reaching up to catenary wire!
          if (isLead) {
            const pBase = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.9), matTrainBogie));
            pBase.position.set(-2.0, 0.68 + carH + 0.30, 0);
            car.add(pBase);
            [-0.35, 0.35].forEach((sDir) => {
              const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.85, 0.05), solidInkMat);
              arm.position.set(-2.0 + sDir * 0.35, 0.68 + carH + 0.64, 0);
              arm.rotation.z = -sDir * 0.65;
              car.add(arm);
            });
            const pShoe = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.06, 1.25), matRailSteel));
            pShoe.position.set(-2.0, 0.68 + carH + 1.02, 0);
            car.add(pShoe);
          }

          // Signature Photo 2 silver-grey sliding double doors + passenger windows along both sides!
          [-1, 1].forEach((sz) => {
            const zFace = sz * (carW * 0.5 + 0.02);
            const rot = sz > 0 ? 0 : Math.PI;

            // 3 silver-grey double sliding doors with clean center ink seam (Photo 2!)
            [-4.2, 0.0, 4.2].forEach((dx) => {
              const door = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.52, 2.28, 0.05), matTrainDoor));
              door.position.set(dx, 0.68 + 1.25, zFace);
              car.add(door);

              const seam = new THREE.Mesh(new THREE.BoxGeometry(0.036, 2.26, 0.06), solidInkMat);
              seam.position.set(dx, 0.68 + 1.25, zFace + sz * 0.01);
              car.add(seam);

              [-0.34, 0.34].forEach((dw) => {
                const dwPane = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.94), matTrainSideWin);
                dwPane.rotation.y = rot;
                dwPane.position.set(dx + dw, 0.68 + 1.68, zFace + sz * 0.034);
                car.add(dwPane);
              });
            });

            // Subtle crisp blue transit emblem badge beside lead cab door (Photo 2 detail!)
            const badge = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.03), matSignBlue));
            badge.position.set(3.05, 0.68 + 1.98, zFace + sz * 0.015);
            car.add(badge);

            // Wide passenger windows between doors
            [-6.0, -2.1, 2.1, 6.0].forEach((wx) => {
              const wPane = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.06), matTrainSideWin);
              wPane.rotation.y = rot;
              wPane.position.set(wx, 0.68 + 1.76, zFace + sz * 0.02);
              car.add(wPane);
            });

            // Warm interior light spill glow along windows at night
            const tGlow = new THREE.Mesh(new THREE.PlaneGeometry(carLen - 1.2, 1.8), matWarmWinGlow);
            tGlow.rotation.y = rot;
            tGlow.position.set(0, 0.68 + 1.75, zFace + sz * 0.08);
            tGlow.userData.nightStatic = true;
            car.add(tGlow);
          });

          // Cab headlights on leading nose (+X)
          if (isLead) {
            [-0.78, 0.78].forEach((hz) => {
              const hl = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 10), matAE86Headlight), 30);
              hl.rotation.z = Math.PI / 2;
              hl.position.set(carLen * 0.5 + 0.03, 0.68 + 0.62, hz);
              car.add(hl);
            });
          }

          return car;
        }

        trainGroup.add(createTrainCar(7.6, true));
        trainGroup.add(createTrainCar(-7.6, false));
        // Coupler bellows between the 2 cars
        const coupler = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.4, 1.85), matTrainBogie));
        coupler.position.set(0, 0.68 + 1.45, 0);
        trainGroup.add(coupler);

        fg.add(trainGroup);
        bakeArchMaterialsForMerge(trainGroup);
        const trainRes = mergeStaticGroup(THREE, trainGroup);
        if (trainRes.nightGroup && trainRes.nightGroup.children.length > 0) {
          trainRes.nightGroup.visible = THEMES[activeThemeName].isNight;
          dynamicNightMeshes.push(trainRes.nightGroup);
        }
        trainGroup.userData.dynamic = true;
      }

      buildFumikiriAndTrain();

      // 8. UTILITY POLES (DENCHU), STREET LAMPS & SAGGING INK POWER LINES (Photos 2 & 3!)
      const poleCoords = [];
      const poleZList = UTILITY_POLE_CONFIG.poleZList;

      poleZList.forEach((z, idx) => {
        const side = idx % 2 === 0 ? 1 : -1;
        const x = side * UTILITY_POLE_CONFIG.xOffset;
        const h = UTILITY_POLE_CONFIG.height;
        const upperArmY = h - UTILITY_POLE_CONFIG.upperArmOffset;
        const lowerArmY = h - UTILITY_POLE_CONFIG.lowerArmOffset;
        const transformerY = h - UTILITY_POLE_CONFIG.transformerOffset;

        const poleGroup = new THREE.Group();
        poleGroup.position.set(x, 0, z);

        const pole = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.15, h, 8), matPole), 30);
        pole.position.y = h * 0.5;
        poleGroup.add(pole);

        obstacleBoxes.push(new THREE.Box3(
          new THREE.Vector3(x - 0.30, 0, z - 0.30),
          new THREE.Vector3(x + 0.30, 2.0, z + 0.30)
        ));

        [upperArmY, lowerArmY].forEach((cy) => {
          const arm = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 0.08), matDarkWood));
          arm.position.set(0, cy, 0);
          poleGroup.add(arm);

          [-0.65, -0.22, 0.22, 0.65].forEach((ix) => {
            const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.13, 6), matPlaster);
            ins.position.set(ix, cy + 0.09, 0);
            poleGroup.add(ins);
          });
        });

        const trans = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.70, 8), matPole), 30);
        trans.position.set(-side * 0.32, transformerY, 0.12);
        poleGroup.add(trans);

        const inDir = -side;
        const bracketCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 5.65, 0),
          new THREE.Vector3(inDir * 0.50, 6.02, 0),
          new THREE.Vector3(inDir * 1.15, 6.20, 0),
          new THREE.Vector3(inDir * 1.45, 6.16, 0)
        ]);
        const bracketMesh = addEdges(new THREE.Mesh(new THREE.TubeGeometry(bracketCurve, 12, 0.038, 6, false), matMetalArm), 32);
        poleGroup.add(bracketMesh);

        const strutCurve = new THREE.LineCurve3(
          new THREE.Vector3(0, 5.28, 0),
          new THREE.Vector3(inDir * 0.72, 6.06, 0)
        );
        poleGroup.add(new THREE.Mesh(new THREE.TubeGeometry(strutCurve, 4, 0.022, 5, false), matMetalArm));

        const lampLocalX = inDir * 1.50;
        const lampLocalY = 6.10;
        const hood = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.13, 0.32), matDarkWood));
        hood.position.set(lampLocalX, lampLocalY + 0.06, 0);
        hood.rotation.z = inDir * -0.08;
        poleGroup.add(hood);

        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.24), matLampLens);
        lens.position.set(lampLocalX, lampLocalY - 0.03, 0);
        poleGroup.add(lens);

        const coneHeight = lampLocalY - 0.04;
        const coneGeo = new THREE.CylinderGeometry(0.18, 2.75, coneHeight, 24, 1, true);
        const coneMesh = new THREE.Mesh(coneGeo, lightConeMat);
        coneMesh.position.set(lampLocalX, coneHeight * 0.5 + 0.02, 0);
        coneMesh.renderOrder = 4;
        coneMesh.userData.nightStatic = true;
        poleGroup.add(coneMesh);

        const poolMesh = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), lightPoolMat);
        poolMesh.rotation.x = -Math.PI / 2;
        poolMesh.position.set(lampLocalX, 0.022, 0);
        poolMesh.renderOrder = 3;
        poolMesh.userData.nightStatic = true;
        poleGroup.add(poolMesh);

        world.add(poleGroup);
        poleCoords.push(new THREE.Vector3(x, upperArmY, z));
      });

      function addCable(p1, p2, sag = 0.56) {
        const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
        mid.y -= sag;
        const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
        world.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.017, 5, false), solidInkMat));
      }

      const lowerArmDrop = UTILITY_POLE_CONFIG.lowerArmOffset - UTILITY_POLE_CONFIG.upperArmOffset;
      for (let i = 0; i < poleCoords.length - 1; i++) {
        const a = poleCoords[i];
        const b = poleCoords[i + 1];
        addCable(a.clone().add(new THREE.Vector3(-0.56, 0, 0)), b.clone().add(new THREE.Vector3(-0.56, 0, 0)), UTILITY_POLE_CONFIG.cableSags.left);
        addCable(a.clone().add(new THREE.Vector3(0.56, 0, 0)), b.clone().add(new THREE.Vector3(0.56, 0, 0)), UTILITY_POLE_CONFIG.cableSags.right);
        addCable(a.clone().add(new THREE.Vector3(0, -lowerArmDrop, 0)), b.clone().add(new THREE.Vector3(0, -lowerArmDrop, 0)), UTILITY_POLE_CONFIG.cableSags.lower);
      }

      const { hazards: overheadHazards } = buildOverheadHazards(UTILITY_POLE_CONFIG);

      // 9. LUSH SCULPTED LOW-POLY SAKURA TREES (6 Unique Botanical Archetypes)
      // Combines organically sculpted low-poly Dodecahedron + Icosahedron blossom puffs
      // so every tree forms lush, billowing anime sakura clouds with crisp comic halftone facets.
      function createSculptedSakuraGeo(type, seed) {
        const baseGeo = type === 'dodeca'
          ? new THREE.DodecahedronGeometry(1, 0)
          : new THREE.IcosahedronGeometry(1, 1);

        const pos = baseGeo.attributes.position;
        const v = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i);
          const hash = Math.sin(v.x * 12.9898 + v.y * 78.233 + v.z * 37.719 + seed) * 43758.5453;
          const n = (hash - Math.floor(hash)) * 2 - 1;
          const amp = type === 'dodeca' ? 0.068 : 0.082;
          // Gentle organic puffiness (fuller upper crown, softly tucked underside)
          const dome = v.y > 0 ? 1.04 : 0.94;
          v.multiplyScalar(1 + n * amp);
          v.y *= dome;
          pos.setXYZ(i, v.x, v.y, v.z);
        }

        const flatGeo = baseGeo.toNonIndexed();
        flatGeo.computeVertexNormals();
        baseGeo.dispose();
        return flatGeo;
      }

      const sakuraCloudGeos = [
        createSculptedSakuraGeo('dodeca', 1.7),
        createSculptedSakuraGeo('ico', 3.1),
        createSculptedSakuraGeo('dodeca', 5.3),
        createSculptedSakuraGeo('ico', 7.9),
        createSculptedSakuraGeo('dodeca', 11.3),
        createSculptedSakuraGeo('ico', 14.7)
      ];
      const sakuraCloudEdgeGeos = sakuraCloudGeos.map((g) => new THREE.EdgesGeometry(g, 35));

      function makeTreeRng(seed) {
        let a = (seed * 2654435761) >>> 0;
        return () => {
          a = (a + 0x6d2b79f5) | 0;
          let t = Math.imul(a ^ (a >>> 15), 1 | a);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
      }

      function createContinuousLimbGeometry(
        points,
        rStart,
        rEnd,
        radialSegments = 6,
        rootFlare = false,
        twistTotal = 0.0
      ) {
        const nPts = points.length;
        const radii = [];
        for (let i = 0; i < nPts; i++) {
          const u = i / Math.max(1, nPts - 1);
          let r = rStart + (rEnd - rStart) * Math.pow(u, 0.80);
          if (rootFlare && u < 0.22) {
            const flareT = 1.0 - u / 0.22;
            r *= 1.0 + 0.42 * flareT * flareT;
          }
          radii.push(r);
        }

        const tangents = [];
        for (let i = 0; i < nPts; i++) {
          const t = new THREE.Vector3();
          if (i === 0) {
            t.subVectors(points[1], points[0]);
          } else if (i === nPts - 1) {
            t.subVectors(points[i], points[i - 1]);
          } else {
            const tPrev = new THREE.Vector3().subVectors(points[i], points[i - 1]).normalize();
            const tNext = new THREE.Vector3().subVectors(points[i + 1], points[i]).normalize();
            t.addVectors(tPrev, tNext);
            if (t.lengthSq() < 1e-6) t.copy(tNext);
          }
          tangents.push(t.normalize());
        }

        const upRef = Math.abs(tangents[0].y) < 0.92
          ? new THREE.Vector3(0, 1, 0)
          : new THREE.Vector3(1, 0, 0);
        let normal = new THREE.Vector3().crossVectors(tangents[0], upRef).normalize();
        let binormal = new THREE.Vector3().crossVectors(tangents[0], normal).normalize();

        const positions = [];
        for (let i = 0; i < nPts; i++) {
          if (i > 0) {
            const q = new THREE.Quaternion().setFromUnitVectors(tangents[i - 1], tangents[i]);
            normal.applyQuaternion(q).normalize();
            binormal.crossVectors(tangents[i], normal).normalize();
          }
          const r = radii[i];
          const c = points[i];
          const twist = (i / Math.max(1, nPts - 1)) * twistTotal;
          for (let s = 0; s < radialSegments; s++) {
            const theta = (s / radialSegments) * Math.PI * 2 + twist;
            const cosT = Math.cos(theta);
            const sinT = Math.sin(theta);
            positions.push(
              c.x + (normal.x * cosT + binormal.x * sinT) * r,
              c.y + (normal.y * cosT + binormal.y * sinT) * r,
              c.z + (normal.z * cosT + binormal.z * sinT) * r
            );
          }
        }

        const indices = [];
        for (let i = 0; i < nPts - 1; i++) {
          const rowA = i * radialSegments;
          const rowB = (i + 1) * radialSegments;
          for (let s = 0; s < radialSegments; s++) {
            const sNext = (s + 1) % radialSegments;
            indices.push(rowA + s, rowA + sNext, rowB + sNext);
            indices.push(rowA + s, rowB + sNext, rowB + s);
          }
        }

        const tipIdx = positions.length / 3;
        const tip = points[nPts - 1];
        positions.push(tip.x, tip.y, tip.z);
        const lastRow = (nPts - 1) * radialSegments;
        for (let s = 0; s < radialSegments; s++) {
          const sNext = (s + 1) % radialSegments;
          indices.push(lastRow + s, lastRow + sNext, tipIdx);
        }

        const indexedGeo = new THREE.BufferGeometry();
        indexedGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        indexedGeo.setIndex(indices);

        const flatGeo = indexedGeo.toNonIndexed();
        flatGeo.computeVertexNormals();
        indexedGeo.dispose();
        return flatGeo;
      }

      function addSplineLimb(tree, controlPts, rStart, rEnd, opts = {}) {
        const {
          steps = 7,
          radialSegments = 6,
          rootFlare = false,
          twist = 0.35,
          barkMat = matBark,
          embedDist = 0.0
        } = opts;
        const pts = controlPts.map((p) => p.clone());
        if (embedDist > 0 && pts.length >= 2) {
          const dir = new THREE.Vector3().subVectors(pts[1], pts[0]).normalize();
          pts.unshift(pts[0].clone().addScaledVector(dir, -embedDist));
        }
        const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
        const sampled = curve.getPoints(steps);
        const geo = createContinuousLimbGeometry(
          sampled,
          rStart,
          rEnd,
          radialSegments,
          rootFlare,
          twist
        );
        const mesh = new THREE.Mesh(geo, barkMat);
        mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 26), barkEdgeMat));
        tree.add(mesh);
        return curve;
      }

      function placeSakuraPuff(tree, pos, sx, sy, sz, rx, ry, rz, mat, rng, preferType = null, withEdges = true) {
        let idx;
        if (preferType === 'dodeca') {
          idx = Math.floor(rng() * 3) * 2; // 0, 2, 4
        } else if (preferType === 'ico') {
          idx = Math.floor(rng() * 3) * 2 + 1; // 1, 3, 5
        } else {
          idx = Math.floor(rng() * sakuraCloudGeos.length);
        }
        const mesh = new THREE.Mesh(sakuraCloudGeos[idx], mat);
        if (withEdges) {
          mesh.add(new THREE.LineSegments(sakuraCloudEdgeGeos[idx], sakuraEdgeMat));
        }
        const cleared = resolvePuffClearance(
          {
            x: tree.position.x + pos.x,
            y: tree.position.y + pos.y,
            z: tree.position.z + pos.z,
          },
          sx,
          sy,
          sz,
          overheadHazards,
          0.25
        );
        mesh.position.set(
          cleared.x - tree.position.x,
          cleared.y - tree.position.y,
          cleared.z - tree.position.z
        );
        mesh.scale.set(cleared.sx, cleared.sy, cleared.sz);
        mesh.rotation.set(rx, ry, rz);
        tree.add(mesh);
        return mesh;
      }

      // Lush billowing low-poly sakura cloud cluster (tightly fused organic puffs mixing
      // sculpted icosahedrons & dodecahedrons for abundant anime canopy volume)
      function addBillowingCloud(tree, center, radius, rng, opts = {}) {
        const {
          primaryMat = sakuraMat,
          lightMat = sakuraPaleMat,
          accentMat = sakuraDeepMat,
          puffY = 0.78,
          lobes = 5,
          spread = 0.64,
          crownCap = true
        } = opts;

        // Lush central sculpted mass
        placeSakuraPuff(
          tree,
          center,
          radius * (1.20 + rng() * 0.16),
          radius * (puffY + rng() * 0.10),
          radius * (1.14 + rng() * 0.16),
          (rng() - 0.5) * 0.40,
          rng() * Math.PI * 2,
          (rng() - 0.5) * 0.40,
          primaryMat,
          rng,
          rng() < 0.55 ? 'ico' : 'dodeca'
        );

        // Tightly overlapping billowing lobes fusing into one abundant cloud
        const baseAngle = rng() * Math.PI * 2;
        for (let i = 0; i < lobes; i++) {
          const a = baseAngle + (i / lobes) * Math.PI * 2 + (rng() - 0.5) * 0.48;
          const dist = radius * (spread * (0.68 + rng() * 0.44));
          const sr = radius * (0.64 + rng() * 0.24);
          const yOff = radius * (-0.14 + (i % 3) * 0.17 + (rng() - 0.5) * 0.12);
          const pos = new THREE.Vector3(
            center.x + Math.cos(a) * dist,
            center.y + yOff,
            center.z + Math.sin(a) * dist
          );
          const mat = i % 3 === 0 ? lightMat : i === lobes - 1 ? accentMat : primaryMat;
          placeSakuraPuff(
            tree,
            pos,
            sr * (1.14 + rng() * 0.18),
            sr * (puffY + 0.04 + rng() * 0.14),
            sr * (1.08 + rng() * 0.18),
            (rng() - 0.5) * 0.6,
            rng() * Math.PI * 2,
            (rng() - 0.5) * 0.6,
            mat,
            rng,
            i % 2 === 0 ? 'dodeca' : 'ico'
          );
        }

        // Bright sunlit upper billow cap for rich silhouette & painterly layering
        if (crownCap) {
          placeSakuraPuff(
            tree,
            new THREE.Vector3(
              center.x + (rng() - 0.5) * radius * 0.42,
              center.y + radius * (0.36 + rng() * 0.12),
              center.z + (rng() - 0.5) * radius * 0.42
            ),
            radius * 0.78,
            radius * (puffY * 0.80),
            radius * 0.74,
            (rng() - 0.5) * 0.4,
            rng() * Math.PI * 2,
            (rng() - 0.5) * 0.4,
            lightMat,
            rng,
            'dodeca'
          );
        }
      }

      // Full, buoyant double-blossom pom-pom bouquet (Yaezakura)
      function addYaeBouquet(tree, center, radius, rng) {
        addBillowingCloud(tree, center, radius * 1.06, rng, {
          primaryMat: sakuraDeepMat,
          lightMat: sakuraMat,
          accentMat: sakuraDeepMat,
          puffY: 0.90,
          lobes: 5,
          spread: 0.58,
          crownCap: true
        });
        // Luminous sunlit top highlight puff
        placeSakuraPuff(
          tree,
          new THREE.Vector3(
            center.x + (rng() - 0.5) * radius * 0.32,
            center.y + radius * 0.54,
            center.z + (rng() - 0.5) * radius * 0.32
          ),
          radius * 0.66,
          radius * 0.58,
          radius * 0.64,
          (rng() - 0.5) * 0.45,
          rng() * Math.PI,
          (rng() - 0.5) * 0.45,
          sakuraPaleMat,
          rng,
          'dodeca'
        );
      }

      // Lush cascading weeping sakura drape (Shidarezakura): graceful arching wooden bough
      // wrapped in continuous, tightly overlapping billowing blossom clouds tapering gently
      // outward and downward — romantic & abundant, never dangling vertical stalactites!
      function addWeepingCascade(tree, origin, dirXZ, horizLen, dropH, rng, barkMat) {
        const dx = dirXZ.x;
        const dz = dirXZ.z;
        const p0 = origin.clone();
        const p1 = new THREE.Vector3(
          origin.x + dx * horizLen * 0.38,
          origin.y + 0.28 + rng() * 0.14,
          origin.z + dz * horizLen * 0.38
        );
        const p2 = new THREE.Vector3(
          origin.x + dx * horizLen * 0.80,
          origin.y - dropH * 0.36,
          origin.z + dz * horizLen * 0.80
        );
        const p3 = new THREE.Vector3(
          origin.x + dx * horizLen * 1.12,
          origin.y - dropH,
          origin.z + dz * horizLen * 1.12
        );

        const twigCurve = addSplineLimb(tree, [p0, p1, p2, p3], 0.068, 0.022, {
          steps: 6,
          radialSegments: 5,
          barkMat,
          embedDist: 0.14,
          twist: 0.25
        });

        const yaw = Math.atan2(dx, dz);
        const perpX = -dz;
        const perpZ = dx;
        const cascadeSteps = [
          { t: 0.18, r: 0.72, mat: sakuraMat,      type: 'ico' },
          { t: 0.44, r: 0.58, mat: sakuraPaleMat,  type: 'dodeca' },
          { t: 0.70, r: 0.45, mat: sakuraMat,      type: 'ico' },
          { t: 0.94, r: 0.32, mat: sakuraPaleMat,  type: 'dodeca' }
        ];
        cascadeSteps.forEach((st, idx) => {
          const pt = twigCurve.getPoint(st.t);
          const tan = twigCurve.getTangent(st.t);
          const pitch = Math.atan2(-tan.y, Math.hypot(tan.x, tan.z));
          const rr = st.r * (0.94 + rng() * 0.18);
          placeSakuraPuff(
            tree,
            new THREE.Vector3(
              pt.x + (rng() - 0.5) * 0.10,
              pt.y + 0.08,
              pt.z + (rng() - 0.5) * 0.10
            ),
            rr * 1.16,
            rr * 0.86,
            rr * 1.18,
            pitch * 0.55 + (rng() - 0.5) * 0.28,
            yaw + (rng() - 0.5) * 0.45,
            (rng() - 0.5) * 0.30,
            idx === 0 && rng() < 0.35 ? sakuraDeepMat : st.mat,
            rng,
            st.type
          );

          // Companion side puff on upper/mid cascade so it flows like a lush veil, not a thin bead chain
          if (idx < 2) {
            const sideSign = idx % 2 === 0 ? 1 : -1;
            const sideR = rr * 0.72;
            placeSakuraPuff(
              tree,
              new THREE.Vector3(
                pt.x + perpX * sideSign * rr * 0.62,
                pt.y + 0.12 + (rng() - 0.5) * 0.12,
                pt.z + perpZ * sideSign * rr * 0.62
              ),
              sideR * 1.12,
              sideR * 0.84,
              sideR * 1.10,
              (rng() - 0.5) * 0.45,
              rng() * Math.PI * 2,
              (rng() - 0.5) * 0.45,
              idx === 0 ? sakuraPaleMat : sakuraMat,
              rng,
              idx === 0 ? 'dodeca' : 'ico'
            );
          }
        });
      }

      // --- 6 UNIQUE LUSH SAKURA TREE ARCHETYPE BUILDERS ---

      // 1. Somei-Yoshino Grand Arching Street Cherry (lush billowing sakura namiki tunnel arch)
      function buildSomeiArch(tree, pk, rng) {
        const inX = -pk.side;
        const reach = pk.reach || 5.4;
        const lift = pk.liftY || 0.0;
        const zBias = pk.zBias || 0.0;
        const bark = matBarkAged;

        // Smooth graceful sweeping trunk rising behind the wall, arching generously over the street
        const trunkPts = [
          new THREE.Vector3(0, -0.06, 0),
          new THREE.Vector3(inX * 0.18, 1.35 + lift * 0.2, zBias * 0.35),
          new THREE.Vector3(inX * 0.64, 3.05 + lift * 0.5, zBias * 0.75 + (rng() - 0.5) * 0.22),
          new THREE.Vector3(inX * 1.72, 4.72 + lift * 0.8, zBias + (rng() - 0.5) * 0.20),
          new THREE.Vector3(inX * (reach * 0.64), 5.95 + lift, zBias * 0.7 + 0.18),
          new THREE.Vector3(inX * reach, 6.42 + lift, zBias * 0.5 + 0.32)
        ];
        const trunkCurve = addSplineLimb(tree, trunkPts, 0.37, 0.072, {
          steps: 10,
          radialSegments: 7,
          rootFlare: true,
          twist: 0.45,
          barkMat: bark
        });

        const forkLow = trunkCurve.getPoint(0.56);
        const forkHigh = trunkCurve.getPoint(0.76);
        const crownTip = trunkCurve.getPoint(1.0);

        // Forward sweeping primary bough (+Z)
        const fwdMid = new THREE.Vector3(inX * (reach * 0.58), 5.48 + lift, zBias + 1.55);
        const fwdTip = new THREE.Vector3(inX * (reach * 0.96), 6.08 + lift, zBias + 2.55);
        addSplineLimb(tree, [forkLow, fwdMid, fwdTip], 0.17, 0.048, {
          steps: 6,
          radialSegments: 6,
          barkMat: bark,
          embedDist: 0.20
        });
        const fwdSub = new THREE.Vector3(inX * (reach * 0.74), 6.88 + lift, zBias + 1.25);
        addSplineLimb(tree, [fwdMid, fwdMid.clone().lerp(fwdSub, 0.52).add(new THREE.Vector3(0, 0.15, 0)), fwdSub], 0.095, 0.036, {
          steps: 4,
          radialSegments: 5,
          barkMat: bark,
          embedDist: 0.14
        });

        // Rearward sweeping primary bough (-Z)
        const backMid = new THREE.Vector3(inX * (reach * 0.54), 5.58 + lift, zBias - 1.50);
        const backTip = new THREE.Vector3(inX * (reach * 0.92), 6.18 + lift, zBias - 2.45);
        addSplineLimb(tree, [forkLow, backMid, backTip], 0.16, 0.046, {
          steps: 6,
          radialSegments: 6,
          barkMat: bark,
          embedDist: 0.20
        });
        const backSub = new THREE.Vector3(inX * (reach * 0.66), 7.05 + lift, zBias - 1.10);
        addSplineLimb(tree, [backMid, backMid.clone().lerp(backSub, 0.5).add(new THREE.Vector3(0, 0.16, 0)), backSub], 0.09, 0.034, {
          steps: 4,
          radialSegments: 5,
          barkMat: bark,
          embedDist: 0.14
        });

        // Courtyard counter-balancing limb
        const courtTip = new THREE.Vector3(inX * 0.95, 6.20 + lift, zBias - 0.55);
        addSplineLimb(tree, [forkLow, forkLow.clone().lerp(courtTip, 0.5).add(new THREE.Vector3(-inX * 0.25, 0.35, 0)), courtTip], 0.12, 0.042, {
          steps: 5,
          radialSegments: 5,
          barkMat: bark,
          embedDist: 0.16
        });

        // High sky crown bough arching toward street center
        const highTip = new THREE.Vector3(inX * (reach * 1.04), 7.28 + lift, zBias - 0.10);
        addSplineLimb(tree, [forkHigh, forkHigh.clone().lerp(highTip, 0.5).add(new THREE.Vector3(0, 0.25, 0.2)), highTip], 0.11, 0.038, {
          steps: 5,
          radialSegments: 5,
          barkMat: bark,
          embedDist: 0.15
        });

        const cloudOpts = {
          primaryMat: sakuraMat,
          lightMat: sakuraPaleMat,
          accentMat: sakuraDeepMat,
          puffY: 0.76,
          lobes: 5,
          spread: 0.66,
          crownCap: true
        };
        addBillowingCloud(tree, crownTip.clone().add(new THREE.Vector3(inX * 0.20, 0.34, 0)), 1.15, rng, { ...cloudOpts, primaryMat: sakuraPaleMat });
        addBillowingCloud(tree, fwdTip.clone().add(new THREE.Vector3(0, 0.30, 0.10)), 1.05, rng, cloudOpts);
        addBillowingCloud(tree, fwdMid.clone().add(new THREE.Vector3(0, 0.42, -0.10)), 0.92, rng, { ...cloudOpts, lobes: 4 });
        addBillowingCloud(tree, fwdSub.clone().add(new THREE.Vector3(0, 0.28, 0)), 0.98, rng, { ...cloudOpts, primaryMat: sakuraPaleMat });
        addBillowingCloud(tree, backTip.clone().add(new THREE.Vector3(0, 0.30, -0.10)), 1.02, rng, cloudOpts);
        addBillowingCloud(tree, backSub.clone().add(new THREE.Vector3(0, 0.28, 0)), 0.94, rng, cloudOpts);
        addBillowingCloud(tree, highTip.clone().add(new THREE.Vector3(0, 0.32, 0)), 1.12, rng, { ...cloudOpts, primaryMat: sakuraPaleMat, lobes: 6 });
        addBillowingCloud(tree, courtTip.clone().add(new THREE.Vector3(0, 0.28, 0)), 0.96, rng, cloudOpts);
      }

      // 2. Lush Calligraphic Windswept Cherry (dramatic S-curve trunk + abundant tiered billowy crowns)
      function buildBonsaiSweep(tree, pk, rng) {
        const inX = -pk.side;
        const reach = pk.reach || 5.4;
        const lift = pk.liftY || 0.0;
        const zBias = pk.zBias || 0.0;
        const bark = matBarkDark;

        // Expressive gnarled S-curve trunk
        const trunkPts = [
          new THREE.Vector3(0, -0.06, 0),
          new THREE.Vector3(-inX * 0.20, 1.30 + lift * 0.25, zBias - 0.16),
          new THREE.Vector3(inX * 0.38, 2.85 + lift * 0.55, zBias + 0.15),
          new THREE.Vector3(inX * 1.52, 4.45 + lift * 0.85, zBias - 0.08),
          new THREE.Vector3(inX * (reach * 0.60), 5.65 + lift, zBias + 0.22),
          new THREE.Vector3(inX * (reach * 1.02), 6.70 + lift, zBias + 0.48)
        ];
        const trunkCurve = addSplineLimb(tree, trunkPts, 0.40, 0.065, {
          steps: 10,
          radialSegments: 6,
          rootFlare: true,
          twist: 0.72,
          barkMat: bark
        });

        const lowFork = trunkCurve.getPoint(0.50);
        const midFork = trunkCurve.getPoint(0.70);
        const topTip = trunkCurve.getPoint(1.0);

        // Signature lower sweeping lateral bough hovering cozily over the garden wall
        const lowMid = new THREE.Vector3(inX * (reach * 0.52), 4.78 + lift, zBias + 1.25);
        const lowTip = new THREE.Vector3(inX * (reach * 0.80), 5.15 + lift, zBias + 2.05);
        addSplineLimb(tree, [lowFork, lowMid, lowTip], 0.16, 0.046, {
          steps: 6,
          radialSegments: 6,
          barkMat: bark,
          embedDist: 0.20,
          twist: 0.4
        });

        // Dramatic rear counter-sweep lifting into a broad upper canopy
        const rearMid = new THREE.Vector3(inX * (reach * 0.42), 5.82 + lift, zBias - 1.35);
        const rearTip = new THREE.Vector3(inX * (reach * 0.82), 6.65 + lift, zBias - 2.15);
        addSplineLimb(tree, [midFork, rearMid, rearTip], 0.15, 0.044, {
          steps: 6,
          radialSegments: 5,
          barkMat: bark,
          embedDist: 0.18
        });

        // Upper apex crown sweeping toward the archway center
        const apexTip = new THREE.Vector3(inX * (reach * 0.78), 7.55 + lift, zBias - 0.15);
        addSplineLimb(tree, [midFork, midFork.clone().lerp(apexTip, 0.52).add(new THREE.Vector3(-inX * 0.18, 0.28, 0)), apexTip], 0.13, 0.038, {
          steps: 5,
          radialSegments: 5,
          barkMat: bark,
          embedDist: 0.16
        });

        const lushOpts = {
          primaryMat: sakuraMat,
          lightMat: sakuraPaleMat,
          accentMat: sakuraDeepMat,
          puffY: 0.74,
          lobes: 5,
          spread: 0.65,
          crownCap: true
        };
        addBillowingCloud(tree, lowTip.clone().add(new THREE.Vector3(-inX * 0.10, 0.30, 0)), 0.98, rng, lushOpts);
        addBillowingCloud(tree, lowMid.clone().add(new THREE.Vector3(0, 0.38, -0.15)), 0.86, rng, { ...lushOpts, lobes: 4 });
        addBillowingCloud(tree, topTip.clone().add(new THREE.Vector3(inX * 0.12, 0.32, 0.08)), 1.14, rng, { ...lushOpts, primaryMat: sakuraPaleMat });
        addBillowingCloud(tree, rearTip.clone().add(new THREE.Vector3(0, 0.30, -0.05)), 1.04, rng, lushOpts);
        addBillowingCloud(tree, apexTip.clone().add(new THREE.Vector3(0, 0.32, 0)), 1.16, rng, { ...lushOpts, primaryMat: sakuraPaleMat, lobes: 6 });
        addBillowingCloud(tree, rearMid.clone().add(new THREE.Vector3(-inX * 0.25, 0.38, -0.15)), 0.92, rng, { ...lushOpts, lobes: 4 });
      }

      // 3. Kyoto Shidarezakura (Lush Courtyard Weeping Cherry — abundant domed crown + billowing blossom drapes)
      function buildShidareVeil(tree, pk, rng) {
        const inX = -pk.side;
        const s = pk.scale || 1.0;
        const zBias = pk.zBias || 0.0;
        const bark = matBark;

        // Stout gnarled lower trunk climbing to a broad umbrella crown above the stone wall
        const trunkPts = [
          new THREE.Vector3(0, -0.06, 0),
          new THREE.Vector3(inX * 0.18 * s, 1.35 * s, zBias * 0.4),
          new THREE.Vector3(inX * 0.62 * s, 2.95 * s, zBias * 0.8),
          new THREE.Vector3(inX * 1.28 * s, 4.45 * s, zBias),
          new THREE.Vector3(inX * 1.95 * s, 5.40 * s, zBias + 0.10)
        ];
        const trunkCurve = addSplineLimb(tree, trunkPts, 0.39 * s, 0.12 * s, {
          steps: 8,
          radialSegments: 7,
          rootFlare: true,
          twist: 0.55,
          barkMat: bark
        });

        const hub = trunkCurve.getPoint(0.84);
        const crownTop = trunkCurve.getPoint(1.0);

        // 4 gracefully arched umbrella limbs radiating outward over the wall & sidewalk
        const limbSpecs = [
          { dx: inX * 2.65 * s, dy: 0.55 * s, dz: 1.55 * s, drop: 1.55 * s, r: 0.14 * s },
          { dx: inX * 3.10 * s, dy: 0.82 * s, dz: 0.15 * s, drop: 1.48 * s, r: 0.15 * s },
          { dx: inX * 2.55 * s, dy: 0.52 * s, dz: -1.55 * s, drop: 1.60 * s, r: 0.14 * s },
          { dx: inX * 0.75 * s, dy: 1.15 * s, dz: -1.25 * s, drop: 1.25 * s, r: 0.12 * s }
        ];

        const crownOpts = {
          primaryMat: sakuraMat,
          lightMat: sakuraPaleMat,
          accentMat: sakuraDeepMat,
          puffY: 0.80,
          lobes: 5,
          spread: 0.62,
          crownCap: true
        };

        // Abundant billowing upper umbrella crown
        addBillowingCloud(tree, crownTop.clone().add(new THREE.Vector3(inX * 0.35, 0.58 * s, 0)), 1.24 * s, rng, {
          ...crownOpts,
          primaryMat: sakuraPaleMat,
          lobes: 6
        });

        limbSpecs.forEach((ls, idx) => {
          const mid = new THREE.Vector3(
            hub.x + ls.dx * 0.54,
            hub.y + ls.dy + 0.48 * s,
            hub.z + ls.dz * 0.54
          );
          const end = new THREE.Vector3(
            hub.x + ls.dx,
            hub.y + ls.dy - 0.08 * s,
            hub.z + ls.dz
          );
          const lCurve = addSplineLimb(tree, [hub, mid, end], ls.r, 0.046 * s, {
            steps: 6,
            radialSegments: 5,
            barkMat: bark,
            embedDist: 0.18
          });

          // Plush blossom shoulder hugging each arched bough
          const shoulder = lCurve.getPoint(0.58);
          addBillowingCloud(tree, shoulder.clone().add(new THREE.Vector3(0, 0.38 * s, 0)), 0.96 * s, rng, crownOpts);

          // Lush overlapping billowing weeping cascades draping softly over the outer edge
          const baseDir = new THREE.Vector3(ls.dx, 0, ls.dz).normalize();
          const perp = new THREE.Vector3(-baseDir.z, 0, baseDir.x);

          const dirA = baseDir.clone().addScaledVector(perp, 0.28).normalize();
          addWeepingCascade(tree, end, dirA, 1.12 * s, ls.drop, rng, bark);

          if (idx === 0 || idx === 1 || idx === 2) {
            const dirB = baseDir.clone().addScaledVector(perp, -0.32).normalize();
            const startB = lCurve.getPoint(0.80);
            addWeepingCascade(tree, startB, dirB, 0.98 * s, ls.drop * 0.88, rng, bark);
          }
        });
      }

      // 4. Yaezakura Upright Double-Blossom Cherry (vase-shaped sturdy limbs + rich rose bouquets)
      function buildYaezakuraCrown(tree, pk, rng) {
        const inX = -pk.side;
        const reach = pk.reach || 5.0;
        const lift = pk.liftY || 0.0;
        const bark = matBarkDark;

        const trunkPts = [
          new THREE.Vector3(0, -0.06, 0),
          new THREE.Vector3(inX * 0.15, 1.50 + lift * 0.3, (rng() - 0.5) * 0.15),
          new THREE.Vector3(inX * 0.52, 3.20 + lift * 0.6, (rng() - 0.5) * 0.18),
          new THREE.Vector3(inX * 1.25, 4.75 + lift, 0.05)
        ];
        const trunkCurve = addSplineLimb(tree, trunkPts, 0.39, 0.19, {
          steps: 7,
          radialSegments: 7,
          rootFlare: true,
          twist: 0.30,
          barkMat: bark
        });

        const crotch = trunkCurve.getPoint(0.92);

        const limbs = [
          { x: inX * (reach * 0.82), y: 6.75 + lift, z: 1.65, r: 1.04 },
          { x: inX * (reach * 0.98), y: 7.15 + lift, z: -0.25, r: 1.12 },
          { x: inX * (reach * 0.72), y: 6.95 + lift, z: -1.75, r: 1.00 },
          { x: inX * (reach * 0.38), y: 7.55 + lift, z: 0.45, r: 1.06 }
        ];

        limbs.forEach((lb, idx) => {
          const mid = new THREE.Vector3(
            crotch.x + (lb.x - crotch.x) * 0.52,
            crotch.y + (lb.y - crotch.y) * 0.58 + 0.18,
            crotch.z + (lb.z - crotch.z) * 0.52
          );
          const tip = new THREE.Vector3(lb.x, lb.y, lb.z);
          addSplineLimb(tree, [crotch, mid, tip], 0.16 - idx * 0.01, 0.052, {
            steps: 5,
            radialSegments: 6,
            barkMat: bark,
            embedDist: 0.20
          });
          addYaeBouquet(tree, tip.clone().add(new THREE.Vector3(0, 0.30, 0)), lb.r, rng);

          if (idx < 3) {
            const subTip = new THREE.Vector3(
              mid.x + inX * (1.05 + rng() * 0.55),
              mid.y + 0.72 + rng() * 0.35,
              mid.z + (idx === 0 ? 0.85 : idx === 2 ? -0.85 : 0.45)
            );
            addSplineLimb(tree, [mid, mid.clone().lerp(subTip, 0.55), subTip], 0.09, 0.036, {
              steps: 4,
              radialSegments: 5,
              barkMat: bark,
              embedDist: 0.14
            });
            addYaeBouquet(tree, subTip.clone().add(new THREE.Vector3(0, 0.24, 0)), lb.r * 0.82, rng);
          }
        });
      }

      // 5. Sokan Twin-Stem Courtyard Cherry (two diverging trunks + dual billowing crowns)
      function buildTwinTrunk(tree, pk, rng) {
        const inX = -pk.side;
        const reach = pk.reach || 5.4;
        const zBias = pk.zBias || 0.0;
        const bark = matBark;

        const baseFork = new THREE.Vector3(inX * 0.15, 1.35, zBias * 0.3);
        addSplineLimb(tree, [new THREE.Vector3(0, -0.06, 0), new THREE.Vector3(inX * 0.06, 0.68, zBias * 0.15), baseFork], 0.43, 0.29, {
          steps: 4,
          radialSegments: 7,
          rootFlare: true,
          barkMat: bark
        });

        // Tall primary trunk arching high across the mid-street
        const tallPts = [
          baseFork,
          new THREE.Vector3(inX * 0.54, 3.15, zBias - 0.38),
          new THREE.Vector3(inX * 1.52, 5.10, zBias - 0.55),
          new THREE.Vector3(inX * (reach * 0.64), 6.50, zBias - 0.32),
          new THREE.Vector3(inX * (reach * 0.98), 7.08, zBias - 0.12)
        ];
        const tallCurve = addSplineLimb(tree, tallPts, 0.25, 0.058, {
          steps: 9,
          radialSegments: 6,
          twist: 0.5,
          barkMat: bark,
          embedDist: 0.22
        });

        const tallMid = tallCurve.getPoint(0.62);
        const tallTip = tallCurve.getPoint(1.0);
        const tallBack = new THREE.Vector3(inX * (reach * 0.78), 6.80, zBias - 2.15);
        addSplineLimb(tree, [tallMid, tallMid.clone().lerp(tallBack, 0.5).add(new THREE.Vector3(0, 0.22, 0)), tallBack], 0.12, 0.042, {
          steps: 5,
          radialSegments: 5,
          barkMat: bark,
          embedDist: 0.16
        });
        const tallHigh = new THREE.Vector3(inX * (reach * 0.60), 7.75, zBias - 0.72);
        addSplineLimb(tree, [tallMid, tallMid.clone().lerp(tallHigh, 0.52).add(new THREE.Vector3(-inX * 0.18, 0.2, 0)), tallHigh], 0.10, 0.038, {
          steps: 4,
          radialSegments: 5,
          barkMat: bark,
          embedDist: 0.14
        });

        // Shorter companion trunk leaning forward (+Z) and framing the mid-height foreground
        const shortPts = [
          baseFork,
          new THREE.Vector3(inX * 0.45, 2.55, zBias + 0.65),
          new THREE.Vector3(inX * 1.38, 3.98, zBias + 1.35),
          new THREE.Vector3(inX * (reach * 0.60), 4.88, zBias + 1.85)
        ];
        const shortCurve = addSplineLimb(tree, shortPts, 0.19, 0.048, {
          steps: 7,
          radialSegments: 6,
          twist: -0.4,
          barkMat: bark,
          embedDist: 0.22
        });
        const shortTip = shortCurve.getPoint(1.0);
        const shortFork = new THREE.Vector3(inX * (reach * 0.45), 5.52, zBias + 0.92);
        addSplineLimb(tree, [shortCurve.getPoint(0.66), shortCurve.getPoint(0.66).lerp(shortFork, 0.55), shortFork], 0.09, 0.036, {
          steps: 4,
          radialSegments: 5,
          barkMat: bark,
          embedDist: 0.14
        });

        const upperOpts = {
          primaryMat: sakuraPaleMat,
          lightMat: sakuraPaleMat,
          accentMat: sakuraMat,
          puffY: 0.78,
          lobes: 5,
          spread: 0.65,
          crownCap: true
        };
        const lowerOpts = {
          primaryMat: sakuraMat,
          lightMat: sakuraPaleMat,
          accentMat: sakuraDeepMat,
          puffY: 0.76,
          lobes: 5,
          spread: 0.64,
          crownCap: true
        };

        addBillowingCloud(tree, tallTip.clone().add(new THREE.Vector3(0, 0.30, 0)), 1.12, rng, upperOpts);
        addBillowingCloud(tree, tallMid.clone().add(new THREE.Vector3(0, 0.42, 0.15)), 0.92, rng, { ...upperOpts, lobes: 4 });
        addBillowingCloud(tree, tallBack.clone().add(new THREE.Vector3(0, 0.28, 0)), 1.00, rng, upperOpts);
        addBillowingCloud(tree, tallHigh.clone().add(new THREE.Vector3(0, 0.28, 0)), 1.08, rng, { ...upperOpts, lobes: 6 });
        addBillowingCloud(tree, shortTip.clone().add(new THREE.Vector3(0, 0.28, 0.08)), 0.96, rng, lowerOpts);
        addBillowingCloud(tree, shortFork.clone().add(new THREE.Vector3(0, 0.26, 0)), 0.88, rng, lowerOpts);
      }

      // 6. Yamazakura Tall Wild Mountain Cherry (high-clearance billowing tiers — ideal by crossings & roofs)
      function buildYamazakuraSpire(tree, pk, rng) {
        const inX = -pk.side;
        const reach = pk.reach || 5.4;
        const zBias = pk.zBias || 0.0;
        const bark = matBarkAged;

        const trunkPts = [
          new THREE.Vector3(0, -0.06, 0),
          new THREE.Vector3(inX * 0.08, 1.90, zBias * 0.25),
          new THREE.Vector3(inX * 0.30, 3.95, zBias * 0.55),
          new THREE.Vector3(inX * 0.90, 5.75, zBias * 0.85),
          new THREE.Vector3(inX * 1.88, 7.05, zBias),
          new THREE.Vector3(inX * 2.75, 7.85, zBias + 0.15)
        ];
        const trunkCurve = addSplineLimb(tree, trunkPts, 0.35, 0.062, {
          steps: 10,
          radialSegments: 6,
          rootFlare: true,
          twist: 0.35,
          barkMat: bark
        });

        const tier1 = trunkCurve.getPoint(0.62);
        const tier2 = trunkCurve.getPoint(0.80);
        const spireTop = trunkCurve.getPoint(1.0);

        const t1a = new THREE.Vector3(inX * (reach * 0.92), 6.42, zBias + 1.45);
        const t1b = new THREE.Vector3(inX * (reach * 0.82), 6.58, zBias - 1.55);
        addSplineLimb(tree, [tier1, tier1.clone().lerp(t1a, 0.5).add(new THREE.Vector3(0, 0.18, 0.2)), t1a], 0.14, 0.044, {
          steps: 5,
          radialSegments: 5,
          barkMat: bark,
          embedDist: 0.18
        });
        addSplineLimb(tree, [tier1, tier1.clone().lerp(t1b, 0.5).add(new THREE.Vector3(0, 0.20, -0.2)), t1b], 0.13, 0.042, {
          steps: 5,
          radialSegments: 5,
          barkMat: bark,
          embedDist: 0.18
        });

        const t2a = new THREE.Vector3(inX * (reach * 0.78), 7.25, zBias + 0.95);
        const t2b = new THREE.Vector3(inX * (reach * 0.56), 7.40, zBias - 1.25);
        addSplineLimb(tree, [tier2, tier2.clone().lerp(t2a, 0.52).add(new THREE.Vector3(0, 0.16, 0)), t2a], 0.11, 0.038, {
          steps: 5,
          radialSegments: 5,
          barkMat: bark,
          embedDist: 0.15
        });
        addSplineLimb(tree, [tier2, tier2.clone().lerp(t2b, 0.52).add(new THREE.Vector3(0, 0.16, 0)), t2b], 0.10, 0.036, {
          steps: 4,
          radialSegments: 5,
          barkMat: bark,
          embedDist: 0.15
        });

        const spireOpts = {
          primaryMat: sakuraPaleMat,
          lightMat: sakuraPaleMat,
          accentMat: sakuraMat,
          puffY: 0.74,
          lobes: 5,
          spread: 0.66,
          crownCap: true
        };

        addBillowingCloud(tree, t1a.clone().add(new THREE.Vector3(0, 0.30, 0)), 1.06, rng, spireOpts);
        addBillowingCloud(tree, t1b.clone().add(new THREE.Vector3(0, 0.30, 0)), 1.02, rng, spireOpts);
        addBillowingCloud(tree, t2a.clone().add(new THREE.Vector3(0, 0.28, 0)), 0.98, rng, spireOpts);
        addBillowingCloud(tree, t2b.clone().add(new THREE.Vector3(0, 0.28, 0)), 0.92, rng, spireOpts);
        addBillowingCloud(tree, spireTop.clone().add(new THREE.Vector3(0, 0.30, 0)), 1.08, rng, { ...spireOpts, lobes: 6 });
      }

      const TREE_BUILDERS = {
        someiArch: buildSomeiArch,
        bonsaiSweep: buildBonsaiSweep,
        shidareVeil: buildShidareVeil,
        yaezakuraCrown: buildYaezakuraCrown,
        twinTrunk: buildTwinTrunk,
        yamazakuraSpire: buildYamazakuraSpire
      };

      const _tmpBox3 = new THREE.Box3();
      const _tmpSphere = new THREE.Sphere();
      function sphereHitsBoxes(center, radius, boxList, extraMargin = 0.0) {
        _tmpSphere.set(center, radius);
        for (let i = 0; i < boxList.length; i++) {
          _tmpBox3.copy(boxList[i]).expandByScalar(extraMargin);
          if (_tmpBox3.intersectsSphere(_tmpSphere)) return true;
        }
        return false;
      }

      const fallenPetalShape = new THREE.Shape();
      fallenPetalShape.moveTo(0, 0.085);
      fallenPetalShape.lineTo(-0.068, 0.01);
      fallenPetalShape.lineTo(-0.04, -0.08);
      fallenPetalShape.lineTo(0, -0.045);
      fallenPetalShape.lineTo(0.04, -0.08);
      fallenPetalShape.lineTo(0.068, 0.01);
      fallenPetalShape.closePath();
      const fallenPetalGeo = new THREE.ShapeGeometry(fallenPetalShape, 1);
      const fallenPetalMats = [
        new THREE.MeshBasicMaterial({ color: THEMES.day.fallenPetalHexes[0], side: THREE.DoubleSide }),
        new THREE.MeshBasicMaterial({ color: THEMES.day.fallenPetalHexes[1], side: THREE.DoubleSide }),
        new THREE.MeshBasicMaterial({ color: THEMES.day.fallenPetalHexes[2], side: THREE.DoubleSide })
      ];

      // Cozy Kyoto Stone Retaining Walls + Curated Unique Sakura Tree Lineup
      const sakuraPockets = [
        // Hero Framing Pair (Asymmetric Somei-Yoshino Arch + Lush Calligraphic Sweep)
        { side: -1, z: 36.8, span: 6.2, wall: true,  archetype: 'someiArch',       reach: 5.45, zBias: 0.75, baseX: -6.45 },
        { side: 1,  z: 36.8, span: 6.2, wall: true,  archetype: 'bonsaiSweep',     reach: 5.55, zBias: -0.35, baseX: 6.45 },
        // Mid-Street Varieties (Lush Kyoto Weeping Cherry + Twin-Stem Courtyard Cherry)
        { side: 1,  z: 20.6, span: 5.8, wall: true,  archetype: 'shidareVeil',     scale: 1.04, zBias: -0.55, baseX: 6.35 },
        { side: -1, z: 11.8, span: 6.2, wall: true,  archetype: 'twinTrunk',       reach: 5.45, zBias: 0.15, baseX: -6.40 },
        { side: 1,  z: -6.4, span: 6.0, wall: true,  archetype: 'someiArch',       reach: 5.45, liftY: 0.25, zBias: 0.25, baseX: 6.45 },
        // Fumikiri Railway Crossing Framers (High-clearance above gates & poles)
        { side: -1, z: -20.6, span: 0.0, wall: false, archetype: 'yamazakuraSpire', reach: 5.30, zBias: 0.55, baseX: -6.65 },
        { side: 1,  z: -28.4, span: 0.0, wall: false, archetype: 'bonsaiSweep',     reach: 5.35, liftY: 0.35, zBias: -0.35, baseX: 6.65 },
        // Destination Plaza Climax (Grand Weeping Sakura + Rich Yaezakura Crown)
        { side: 1,  z: -43.4, span: 7.4, wall: true,  archetype: 'shidareVeil',     scale: 1.14, zBias: 0.25, baseX: 6.35 },
        { side: -1, z: -48.5, span: 0.0, wall: false, archetype: 'yaezakuraCrown',  reach: 4.90, baseX: -7.25 },
        // Background Eave-Framing Trees rising cleanly behind 1-storey machiyas
        { side: -1, z: 45.2, span: 0.0, wall: false, archetype: 'yaezakuraCrown',  reach: 5.35, liftY: 0.10, baseX: -8.25 },
        { side: 1,  z: 53.5, span: 0.0, wall: false, archetype: 'yamazakuraSpire', reach: 5.45, baseX: 8.20 },
        { side: -1, z: -5.5, span: 0.0, wall: false, archetype: 'yaezakuraCrown',  reach: 5.40, liftY: 0.15, baseX: -8.25 }
      ];

      sakuraPockets.forEach((pk, seedIdx) => {
        const side = pk.side;
        if (pk.wall && pk.span > 0) {
          // Kyoto stone retaining wall topped with tiled plaster mud wall
          const wg = new THREE.Group();
          wg.position.set(side * 5.02, 0, pk.z);

          const stoneBase = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.38, pk.span), matStoneWall));
          stoneBase.position.y = 0.69;
          wg.add(stoneBase);

          const timberBand = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.56, pk.span - 0.12), matDarkWood));
          timberBand.position.y = 1.66;
          wg.add(timberBand);

          const tileCap = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, pk.span + 0.18), matRoof));
          tileCap.position.y = 2.02;
          tileCap.rotation.z = side * 0.16;
          wg.add(tileCap);

          world.add(wg);
          registerBox(wg, fenceBoxes, 0.0);

          // Lush low-poly garden shrubs spilling over the stone wall
          addPottedShrub(world, side * 5.55, 1.98, pk.z - pk.span * 0.25, 1.25);
          addPottedShrub(world, side * 5.65, 1.98, pk.z + pk.span * 0.26, 1.05);
        }

        const tree = new THREE.Group();
        const tx = pk.baseX !== undefined ? pk.baseX : side * 6.45;
        tree.position.set(tx, 0, pk.z);

        const rng = makeTreeRng(seedIdx * 97 + 13);
        const builder = TREE_BUILDERS[pk.archetype] || buildSomeiArch;
        builder(tree, pk, rng);

        world.add(tree);
      });

      // 10. WARM SCATTERED ROAD PETALS (3 InstancedMeshes instead of 210 individual meshes)
      const ROAD_PETAL_TARGET = 210;
      const fallenPetalMatrices = [[], [], []];
      const fpDummy = new THREE.Object3D();
      const _tmpPetalPt = new THREE.Vector3();
      for (let i = 0; i < ROAD_PETAL_TARGET; i++) {
        const h1 = Math.sin(i * 91.7 + 13.4) * 43758.5453;
        const r1 = h1 - Math.floor(h1);
        const h2 = Math.sin(i * 47.3 + 81.9) * 43758.5453;
        const r2 = h2 - Math.floor(h2);
        const h3 = Math.sin(i * 133.1 + 29.7) * 43758.5453;
        const r3 = h3 - Math.floor(h3);

        let rx;
        if (r3 < 0.68) {
          const edgeSide = (i % 2 === 0) ? 1 : -1;
          rx = edgeSide * (1.85 + r1 * 1.45);
        } else {
          rx = (r1 - 0.5) * 6.2;
        }
        const rz = 55.0 - r2 * 104.0;
        if (rz < -21.8 && rz > -27.2) continue; // keep rails crisp
        _tmpPetalPt.set(rx, 0.02, rz);

        if (
          sphereHitsBoxes(_tmpPetalPt, 0.35, fenceBoxes, 0.0) ||
          sphereHitsBoxes(_tmpPetalPt, 0.35, buildingBoxes, 0.0) ||
          sphereHitsBoxes(_tmpPetalPt, 0.35, obstacleBoxes, 0.0)
        ) {
          continue;
        }

        const bucket = i % 3;
        fpDummy.position.set(rx, 0.018 + bucket * 0.002, rz);
        fpDummy.rotation.set(-Math.PI / 2, 0, (r1 + r2 + r3) * Math.PI * 2);
        fpDummy.scale.setScalar(0.68 + r3 * 0.62);
        fpDummy.updateMatrix();
        fallenPetalMatrices[bucket].push(fpDummy.matrix.clone());
      }

      for (let b = 0; b < 3; b++) {
        const list = fallenPetalMatrices[b];
        if (list.length === 0) continue;
        const inst = new THREE.InstancedMesh(fallenPetalGeo, fallenPetalMats[b], list.length);
        for (let k = 0; k < list.length; k++) {
          inst.setMatrixAt(k, list[k]);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.matrixAutoUpdate = false;
        inst.updateMatrix();
        world.add(inst);
      }

      buildingBoxes.length = 0;
      fenceBoxes.length = 0;
      obstacleBoxes.length = 0;

      // 10B. STATIC GEOMETRY & EDGE MERGING (spatial buckets: south / mid / north)
      bakeArchMaterialsForMerge(world);
      const worldMerge = mergeStaticGroup(THREE, world, {
        getBucket: (_obj, pos) => (pos.z > 18 ? 'south' : pos.z < -20 ? 'north' : 'mid')
      });
      const staticNightGlowGroup = worldMerge.nightGroup;

      // 11. TRUE 3D WORLD-SPACE STACKED TEXT STATIONS + 45° CAMERA-LOCKED HALFTONE DISSOLVE
      const rootStyles = getComputedStyle(document.documentElement);
      const displayFont = (rootStyles.getPropertyValue('--font-display') || '"Archivo Black", sans-serif').trim();
      const monoFont = (rootStyles.getPropertyValue('--font-mono') || '"Space Mono", monospace').trim();

      const dummySolidTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
      dummySolidTex.needsUpdate = true;

      function setColorSrgb(target, col) {
        if (typeof col === 'number') {
          target.setHex(col, THREE.NoColorSpace);
        } else if (typeof col === 'string') {
          target.setStyle(col, THREE.NoColorSpace);
        } else if (col && col.isColor) {
          target.copy(col);
        }
        return target;
      }

      function createCanvasTex(w, h, drawFn, anisotropy = textAniso) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2;
        drawFn(ctx, w, h);
        const tex = new THREE.CanvasTexture(c);
        tex.anisotropy = Math.min(anisotropy, gpuMaxAniso);
        tex.needsUpdate = true;
        return tex;
      }

      function makeHalftoneTextMat(tex, opacityMult = 1.0, dotSize = 5.8, tintHex = null) {
        const hasTint = tintHex !== null && tintHex !== undefined;
        const tintColor = hasTint ? setColorSrgb(new THREE.Color(), tintHex) : new THREE.Color(0xffffff);
        return new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: tex },
            uDissolve: { value: 0.0 },
            uDotSize: { value: dotSize },
            uOpacityMult: { value: opacityMult },
            uUseSolid: { value: 0.0 },
            uSolidColor: { value: new THREE.Color(0x000000) },
            uSolidBounds: { value: new THREE.Vector4(0, 0, 1, 1) },
            uUseTint: { value: hasTint ? 1.0 : 0.0 },
            uTintColor: { value: tintColor }
          },
          vertexShader: textHalftoneVert,
          fragmentShader: textHalftoneFrag,
          transparent: true,
          depthWrite: false,
          side: THREE.FrontSide
        });
      }

      function makeSolidHalftoneMat(colorHex, opacityMult = 1.0, dotSize = 5.8, boundsVec4 = null, side = THREE.DoubleSide) {
        const bounds = boundsVec4
          ? (boundsVec4.isVector4
              ? boundsVec4.clone()
              : new THREE.Vector4(boundsVec4[0], boundsVec4[1], boundsVec4[2], boundsVec4[3]))
          : new THREE.Vector4(0, 0, 1, 1);
        const solidColor = setColorSrgb(new THREE.Color(), colorHex);
        return new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: dummySolidTex },
            uDissolve: { value: 0.0 },
            uDotSize: { value: dotSize },
            uOpacityMult: { value: opacityMult },
            uUseSolid: { value: 1.0 },
            uSolidColor: { value: solidColor },
            uSolidBounds: { value: bounds },
            uUseTint: { value: 0.0 },
            uTintColor: { value: new THREE.Color(0xffffff) }
          },
          vertexShader: textHalftoneVert,
          fragmentShader: textHalftoneFrag,
          transparent: true,
          depthWrite: false,
          side
        });
      }

      function drawBadge(ctx, x, y, text, bg, fg, borderCol, fontSize = 31) {
        ctx.font = `700 ${fontSize}px ${monoFont}`;
        const padX = 20;
        const bw = ctx.measureText(text).width + padX * 2;
        const bh = 54;
        ctx.fillStyle = borderCol;
        ctx.fillRect(x - bw / 2 + 5, y - bh / 2 + 5, bw, bh);
        ctx.fillStyle = bg;
        ctx.fillRect(x - bw / 2, y - bh / 2, bw, bh);
        ctx.lineWidth = 4;
        ctx.strokeStyle = borderCol;
        ctx.strokeRect(x - bw / 2, y - bh / 2, bw, bh);
        ctx.fillStyle = fg;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x, y + 2);
      }

      function drawStation1Mask(ctx, w, h) {
        ctx.clearRect(0, 0, w, h);
        const cx = w / 2;
        ctx.strokeStyle = '#ffffff';
        ctx.fillStyle = '#ffffff';
        ctx.lineWidth = 8;
        const m = 48, tick = 52;
        ctx.beginPath();
        ctx.moveTo(m, m + tick); ctx.lineTo(m, m); ctx.lineTo(m + tick, m);
        ctx.moveTo(w - m - tick, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + tick);
        ctx.moveTo(m, h - m - tick); ctx.lineTo(m, h - m); ctx.lineTo(m + tick, h - m);
        ctx.moveTo(w - m - tick, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - tick);
        ctx.stroke();

        ctx.font = `700 31px ${monoFont}`;
        const bw = ctx.measureText('[ RECRUITING ]').width + 40;
        ctx.fillRect(cx - bw / 2, 91, bw, 54);

        ctx.font = `900 185px ${displayFont}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('anime realm', cx, 295);

        ctx.font = `900 96px ${displayFont}`;
        ctx.fillText('tech team', cx, 445);
      }

      function drawStation1(ctx, w, h, layer, isNight) {
        ctx.clearRect(0, 0, w, h);
        const cx = w / 2;
        const ink = isNight ? '#fff5df' : '#2d1f2b';
        const outline = isNight ? '#0b0f22' : '#fde8d0';
        const shadowCol = isNight ? '#080916' : '#2d1f2b';
        const accentCol = isNight ? '#ff9ee5' : '#f4a498';

        const fillCol = layer === 'front' ? ink : (layer === 'accent' ? accentCol : shadowCol);

        ctx.strokeStyle = fillCol;
        ctx.lineWidth = 8;
        const m = 48, tick = 52;
        ctx.beginPath();
        ctx.moveTo(m, m + tick); ctx.lineTo(m, m); ctx.lineTo(m + tick, m);
        ctx.moveTo(w - m - tick, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + tick);
        ctx.moveTo(m, h - m - tick); ctx.lineTo(m, h - m); ctx.lineTo(m + tick, h - m);
        ctx.moveTo(w - m - tick, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - tick);
        ctx.stroke();

        if (layer === 'front') {
          drawBadge(
            ctx, cx, 118, '[ RECRUITING ]',
            isNight ? '#161b36' : '#fde8d0',
            isNight ? '#ff9ee5' : '#2d1f2b',
            isNight ? '#fff5df' : '#2d1f2b',
            31
          );
        } else {
          ctx.font = `700 31px ${monoFont}`;
          const bw = ctx.measureText('[ RECRUITING ]').width + 40;
          ctx.fillStyle = fillCol;
          ctx.fillRect(cx - bw / 2, 91, bw, 54);
        }

        ctx.font = `900 185px ${displayFont}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (layer === 'front') {
          ctx.lineWidth = 18;
          ctx.strokeStyle = outline;
          ctx.strokeText('anime realm', cx, 295);
          ctx.fillStyle = ink;
          ctx.fillText('anime realm', cx, 295);
        } else {
          ctx.fillStyle = fillCol;
          ctx.fillText('anime realm', cx, 295);
        }

        ctx.font = `900 96px ${displayFont}`;
        if (layer === 'front') {
          ctx.lineWidth = 13;
          ctx.strokeStyle = outline;
          ctx.strokeText('tech team', cx, 445);
          ctx.fillStyle = ink;
          ctx.fillText('tech team', cx, 445);
        } else {
          ctx.fillStyle = fillCol;
          ctx.fillText('tech team', cx, 445);
        }
      }

      function drawStation2(ctx, w, h, layer, isNight) {
        ctx.clearRect(0, 0, w, h);
        const cx = w / 2;
        const borderCol = isNight ? '#fff5df' : '#2d1f2b';
        const panelBg = isNight ? 'rgba(18, 22, 46, 0.96)' : 'rgba(255, 241, 226, 0.96)';

        if (layer !== 'front') {
          ctx.fillStyle = layer === 'accent' ? '#f4a498' : (isNight ? '#080916' : '#2d1f2b');
          ctx.fillRect(60, 55, w - 120, h - 110);
          return;
        }

        ctx.fillStyle = panelBg;
        ctx.fillRect(60, 55, w - 120, h - 110);
        ctx.lineWidth = 10;
        ctx.strokeStyle = borderCol;
        ctx.strokeRect(60, 55, w - 120, h - 110);

        ctx.font = `700 34px ${monoFont}`;
        ctx.fillStyle = isNight ? '#ff9ee5' : '#8a4d5c';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('THE CRAFT', cx, 126);

        ctx.font = `900 84px ${displayFont}`;
        ctx.fillStyle = isNight ? '#fff5df' : '#2d1f2b';
        ctx.fillText('WE BUILD THE WEB,', cx, 232);
        ctx.fillText('TOOLS & VISUALS', cx, 326);

        const badges = [
          { text: 'FRONTEND',   bg: isNight ? '#fff5df' : '#2d1f2b', fg: isNight ? '#12162e' : '#fde8d0', x: cx - 395 },
          { text: 'BACKEND',    bg: '#f4a498',                       fg: '#2d1f2b',                       x: cx - 145 },
          { text: '3D / WEBGL', bg: isNight ? '#fff5df' : '#2d1f2b', fg: isNight ? '#12162e' : '#fde8d0', x: cx + 135 },
          { text: 'DESIGN',     bg: isNight ? '#1f264d' : '#fde8d0', fg: isNight ? '#fff5df' : '#2d1f2b', x: cx + 395 }
        ];
        badges.forEach((b) => drawBadge(ctx, b.x, 442, b.text, b.bg, b.fg, borderCol, 30));
      }

      function drawStation3(ctx, w, h, layer, isNight) {
        ctx.clearRect(0, 0, w, h);
        const cx = w / 2;
        const borderCol = isNight ? '#fff5df' : '#2d1f2b';
        const panelBg = isNight ? 'rgba(18, 22, 46, 0.96)' : 'rgba(255, 241, 226, 0.96)';

        if (layer !== 'front') {
          ctx.fillStyle = layer === 'accent' ? '#f4a498' : (isNight ? '#080916' : '#2d1f2b');
          ctx.fillRect(60, 70, w - 120, h - 140);
          return;
        }

        ctx.fillStyle = panelBg;
        ctx.fillRect(60, 70, w - 120, h - 140);
        ctx.lineWidth = 10;
        ctx.strokeStyle = borderCol;
        ctx.strokeRect(60, 70, w - 120, h - 140);

        ctx.font = `700 34px ${monoFont}`;
        ctx.fillStyle = isNight ? '#ff9ee5' : '#8a4d5c';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('WHAT WE BUILD', cx, 146);

        ctx.font = `900 72px ${displayFont}`;
        ctx.fillStyle = isNight ? '#fff5df' : '#2d1f2b';
        ctx.fillText('EVENT WEBSITES', cx, 244);
        ctx.fillText('BLOGS · TOOLS', cx, 332);

        ctx.fillStyle = '#f4a498';
        ctx.fillRect(cx - 520, 392, 1040, 56);
        ctx.lineWidth = 4;
        ctx.strokeStyle = borderCol;
        ctx.strokeRect(cx - 520, 392, 1040, 56);

        ctx.font = `700 28px ${monoFont}`;
        ctx.fillStyle = '#2d1f2b';
        ctx.fillText('LIVE EVENT TECH · MEMBER STORIES · ART GALLERIES', cx, 421);
      }

      function drawStation4Header(ctx, w, h, layer, isNight) {
        ctx.clearRect(0, 0, w, h);
        const cx = w / 2;
        const borderCol = isNight ? '#fff5df' : '#2d1f2b';
        const panelBg = isNight ? 'rgba(18, 22, 46, 0.97)' : 'rgba(255, 241, 226, 0.97)';

        if (layer !== 'front') {
          ctx.fillStyle = layer === 'accent' ? '#f4a498' : (isNight ? '#080916' : '#2d1f2b');
          ctx.fillRect(55, 40, w - 110, h - 80);
          return;
        }

        ctx.fillStyle = panelBg;
        ctx.fillRect(55, 40, w - 110, h - 80);
        ctx.lineWidth = 10;
        ctx.strokeStyle = borderCol;
        ctx.strokeRect(55, 40, w - 110, h - 80);

        ctx.font = `700 34px ${monoFont}`;
        ctx.fillStyle = isNight ? '#ff9ee5' : '#8a4d5c';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('JOIN US', cx, 116);

        ctx.font = `900 76px ${displayFont}`;
        ctx.fillStyle = isNight ? '#fff5df' : '#2d1f2b';
        ctx.fillText('READY TO JOIN', cx, 212);
        ctx.fillText('THE TECH TEAM?', cx, 298);
      }

      function drawApplyButtonFace(ctx, w, h, hovered = false) {
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = hovered ? '#e88b82' : '#f4a498';
        ctx.fillRect(0, 0, w, h);

        ctx.lineWidth = 18;
        ctx.strokeStyle = '#2d1f2b';
        ctx.strokeRect(9, 9, w - 18, h - 18);

        ctx.font = `900 96px ${displayFont}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 15;
        ctx.strokeStyle = '#2d1f2b';
        ctx.strokeText('apply now', w / 2, h / 2 + 4);
        ctx.fillStyle = '#fff9ee';
        ctx.fillText('apply now', w / 2, h / 2 + 4);
      }

      function drawExploreButtonFace(ctx, w, h, hovered = false) {
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = hovered ? '#f4b459' : '#fde8d0';
        ctx.fillRect(0, 0, w, h);

        ctx.lineWidth = 18;
        ctx.strokeStyle = '#2d1f2b';
        ctx.strokeRect(9, 9, w - 18, h - 18);

        ctx.font = `900 96px ${displayFont}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 15;
        ctx.strokeStyle = '#2c221d';
        ctx.strokeText('explore', w / 2, h / 2 + 4);
        ctx.fillStyle = '#fff9ee';
        ctx.fillText('explore', w / 2, h / 2 + 4);
      }

      const stations = [];
      let applyBtnGroup = null;
      let applyBtnHitMesh = null;
      let applyBtnMatFront = null;
      let applyBtnMatBack = null;
      let applyBtnTexNormal = null;
      let applyBtnTexHover = null;
      let exploreBtnTexNormal = null;
      let exploreBtnTexHover = null;

      function getActiveBtnTex(hovered) {
        if (exploreMode) {
          return hovered ? exploreBtnTexHover : exploreBtnTexNormal;
        }
        return hovered ? applyBtnTexHover : applyBtnTexNormal;
      }

      function isStationHiddenForExplore(idx) {
        return exploreMode && idx > 0;
      }

      function zToOverworldProgress(camZ) {
        return clamp((CAM_Z_START - camZ) / (CAM_Z_START - CAM_Z_END), 0, 1);
      }

      function createStackedStation({
        z,
        y,
        width,
        height,
        texW,
        texH,
        drawFn,
        isDestination = false,
        solidBacking = null,
        tintedMask = null,
        stopU = 0
      }) {
        const group = new THREE.Group();
        group.position.set(0, y, z);

        const geo = new THREE.PlaneGeometry(width, height);

        const dayFront = createCanvasTex(texW, texH, (c, w, h) => drawFn(c, w, h, 'front', false), textAniso);
        const matFront = makeHalftoneTextMat(dayFront, 1.0, 5.6);

        let matMid;
        let matBack;
        let maskTex = null;
        let daySet = null;
        let nightSet = null;
        let nightFront = null;

        if (solidBacking) {
          matMid = makeSolidHalftoneMat(solidBacking.accentDay, 0.96, 6.0, solidBacking.bounds, THREE.FrontSide);
          matBack = makeSolidHalftoneMat(solidBacking.shadowDay, 0.92, 6.4, solidBacking.bounds, THREE.FrontSide);
        } else if (tintedMask) {
          maskTex = createCanvasTex(texW, texH, (c, w, h) => tintedMask.drawMaskFn(c, w, h), textAniso);
          matMid = makeHalftoneTextMat(maskTex, 0.96, 6.0, tintedMask.accentDay);
          matBack = makeHalftoneTextMat(maskTex, 0.92, 6.4, tintedMask.shadowDay);
        } else {
          const dayAccent = createCanvasTex(texW, texH, (c, w, h) => drawFn(c, w, h, 'accent', false), textAniso);
          const dayShadow = createCanvasTex(texW, texH, (c, w, h) => drawFn(c, w, h, 'shadow', false), textAniso);
          daySet = [dayFront, dayAccent, dayShadow];
          matMid = makeHalftoneTextMat(dayAccent, 0.96, 6.0);
          matBack = makeHalftoneTextMat(dayShadow, 0.92, 6.4);
        }

        const meshBack = new THREE.Mesh(geo, matBack);
        meshBack.position.set(0.08, -0.08, -0.22);
        meshBack.renderOrder = 10;

        const meshMid = new THREE.Mesh(geo, matMid);
        meshMid.position.set(0.04, -0.04, -0.10);
        meshMid.renderOrder = 11;

        const meshFront = new THREE.Mesh(geo, matFront);
        meshFront.position.set(0, 0, 0);
        meshFront.renderOrder = 12;

        group.add(meshBack, meshMid, meshFront);
        scene.add(group);

        return {
          group,
          hitMesh: meshFront,
          z,
          stopU,
          currentDissolve: 1.0,
          isDestination,
          wasHidden: false,
          solidBacking,
          tintedMask,
          materials: [matFront, matMid, matBack],
          dayFront,
          daySet,
          getNightFront() {
            if (!nightFront) {
              nightFront = createCanvasTex(texW, texH, (c, w, h) => drawFn(c, w, h, 'front', true), textAniso);
            }
            return nightFront;
          },
          getNightSet() {
            if (!nightSet) {
              nightSet = [
                createCanvasTex(texW, texH, (c, w, h) => drawFn(c, w, h, 'front', true), textAniso),
                createCanvasTex(texW, texH, (c, w, h) => drawFn(c, w, h, 'accent', true), textAniso),
                createCanvasTex(texW, texH, (c, w, h) => drawFn(c, w, h, 'shadow', true), textAniso)
              ];
            }
            return nightSet;
          },
          disposeTextures() {
            if (dayFront) dayFront.dispose();
            if (nightFront) nightFront.dispose();
            if (maskTex) maskTex.dispose();
            if (daySet) {
              for (let k = 0; k < daySet.length; k++) daySet[k].dispose();
            }
            if (nightSet) {
              for (let k = 0; k < nightSet.length; k++) nightSet[k].dispose();
            }
          }
        };
      }

      function clamp(val, min, max) {
        return Math.min(max, Math.max(min, val));
      }

      let viewportW = initW;
      let viewportH = initH;
      let lastViewportW = viewportW;
      let lastViewportH = viewportH;
      let canvasRect = canvas.getBoundingClientRect();
      let cachedMaxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

      function updateStationLayout(aspect = viewportW / Math.max(1, viewportH), fov = baseFov) {
        const vHalfRad = THREE.MathUtils.degToRad(fov * 0.5);
        const visibleWidthAtFocus = 2 * 11.2 * Math.tan(vHalfRad) * aspect;
        const textScale = clamp((visibleWidthAtFocus * 0.88) / 6.1, 0.56, 1.0);
        const visibleWidthAtDest = 2 * 9.7 * Math.tan(vHalfRad) * aspect;
        const destScale = clamp((visibleWidthAtDest * 0.88) / 4.45, 0.68, 1.0);

        for (let i = 0; i < stations.length; i++) {
          const st = stations[i];
          if (st.isDestination) {
            st.group.scale.setScalar(destScale);
            st.group.position.y = 2.06 + 0.18 * destScale;
          } else {
            st.group.scale.setScalar(textScale);
          }
        }

        if (applyBtnGroup) {
          const btnScale = clamp(destScale * (exploreMode ? 1.12 : 1.0), 0.76, 1.14);
          applyBtnGroup.scale.setScalar(btnScale);
          if (exploreMode) {
            applyBtnGroup.position.y = 1.92;
          } else {
            const s4Y = 2.06 + 0.18 * destScale;
            applyBtnGroup.position.y = s4Y - (0.825 * destScale + 0.43 * btnScale + 0.10);
          }
        }
      }

      function updateResponsiveLayout() {
        const w = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth));
        const h = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight));
        viewportW = w;
        viewportH = h;
        lastViewportW = w;
        lastViewportH = h;
        canvasRect = canvas.getBoundingClientRect();
        cachedMaxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const aspect = w / h;

        const fov = aspect < 1.0 ? Math.min(62, 46 + (1.0 - aspect) * 28) : 46;
        baseFov = fov;
        if (camera.fov !== fov || camera.aspect !== aspect) {
          camera.fov = fov;
          camera.aspect = aspect;
          camera.updateProjectionMatrix();
        }

        const maxAllowedDpr = Math.min(window.devicePixelRatio || 1, perfTier.maxDpr);
        fpsWatchdog.setBaseDpr(maxAllowedDpr);
        const nextDpr = fpsWatchdog.getCurrentDpr();
        if (nextDpr !== lastAppliedDpr) {
          lastAppliedDpr = nextDpr;
          renderer.setPixelRatio(nextDpr);
        }
        if (w !== lastSizedW || h !== lastSizedH) {
          lastSizedW = w;
          lastSizedH = h;
          renderer.setSize(w, h, false);
        }

        updateStationLayout(aspect, fov);
        if (castle && typeof castle.onResize === 'function') castle.onResize();
      }

      function syncStationTexturesForTheme(isNight) {
        for (let i = 0; i < stations.length; i++) {
          const st = stations[i];
          if (st.solidBacking) {
            st.materials[0].uniforms.uMap.value = isNight ? st.getNightFront() : st.dayFront;
            setColorSrgb(
              st.materials[1].uniforms.uSolidColor.value,
              isNight ? st.solidBacking.accentNight : st.solidBacking.accentDay
            );
            setColorSrgb(
              st.materials[2].uniforms.uSolidColor.value,
              isNight ? st.solidBacking.shadowNight : st.solidBacking.shadowDay
            );
          } else if (st.tintedMask) {
            st.materials[0].uniforms.uMap.value = isNight ? st.getNightFront() : st.dayFront;
            setColorSrgb(
              st.materials[1].uniforms.uTintColor.value,
              isNight ? st.tintedMask.accentNight : st.tintedMask.accentDay
            );
            setColorSrgb(
              st.materials[2].uniforms.uTintColor.value,
              isNight ? st.tintedMask.shadowNight : st.tintedMask.shadowDay
            );
          } else {
            const set = isNight ? st.getNightSet() : st.daySet;
            for (let k = 0; k < 3; k++) {
              st.materials[k].uniforms.uMap.value = set[k];
            }
          }
        }
      }

      let stationsBuilt = false;
      let stationsReveal = 0.0;
      const STATIONS_REVEAL_DURATION = 0.85;

      function buildAll3DStations() {
        if (isDisposedRef.current) return;
        stationsBuilt = true;
        stationsReveal = 0.0;

        stations.push(createStackedStation({
          z: 44.0, y: 2.02, width: 6.0, height: 2.72,
          texW: 1280, texH: 580, drawFn: drawStation1, isDestination: false,
          stopU: 0.0,
          tintedMask: {
            drawMaskFn: drawStation1Mask,
            accentDay: 0xf4a498,
            accentNight: 0xff9ee5,
            shadowDay: 0x2d1f2b,
            shadowNight: 0x080916
          }
        }));

        stations.push(createStackedStation({
          z: 17.0, y: 1.98, width: 6.1, height: 2.75,
          texW: 1280, texH: 570, drawFn: drawStation2, isDestination: false,
          stopU: zToOverworldProgress(17.0 + 12.0),
          solidBacking: {
            accentDay: 0xf4a498,
            accentNight: 0xedb8c4,
            shadowDay: 0x2d1f2b,
            shadowNight: 0x080916,
            bounds: new THREE.Vector4(60 / 1280, 55 / 570, 1 - 60 / 1280, 1 - 55 / 570)
          }
        }));

        stations.push(createStackedStation({
          z: -11.0, y: 1.98, width: 6.1, height: 2.68,
          texW: 1280, texH: 550, drawFn: drawStation3, isDestination: false,
          stopU: zToOverworldProgress(-11.0 + 12.0),
          solidBacking: {
            accentDay: 0xf4a498,
            accentNight: 0xedb8c4,
            shadowDay: 0x2d1f2b,
            shadowNight: 0x080916,
            bounds: new THREE.Vector4(60 / 1280, 70 / 550, 1 - 60 / 1280, 1 - 70 / 550)
          }
        }));

        const station4 = createStackedStation({
          z: -49.5, y: 2.24, width: 4.45, height: 1.56,
          texW: 1160, texH: 410, drawFn: drawStation4Header, isDestination: true,
          stopU: 1.0,
          solidBacking: {
            accentDay: 0xf4a498,
            accentNight: 0xedb8c4,
            shadowDay: 0x2d1f2b,
            shadowNight: 0x080916,
            bounds: new THREE.Vector4(55 / 1160, 40 / 410, 1 - 55 / 1160, 1 - 40 / 410)
          }
        });
        stations.push(station4);

        applyBtnTexNormal = createCanvasTex(680, 240, (c, w, h) => drawApplyButtonFace(c, w, h, false), textAniso);
        applyBtnTexHover = createCanvasTex(680, 240, (c, w, h) => drawApplyButtonFace(c, w, h, true), textAniso);
        exploreBtnTexNormal = createCanvasTex(680, 240, (c, w, h) => drawExploreButtonFace(c, w, h, false), textAniso);
        exploreBtnTexHover = createCanvasTex(680, 240, (c, w, h) => drawExploreButtonFace(c, w, h, true), textAniso);

        applyBtnMatFront = makeHalftoneTextMat(getActiveBtnTex(false), 1.0, 5.4);
        applyBtnMatBack = makeSolidHalftoneMat(0x2d1f2b, 0.98, 5.8, new THREE.Vector4(0, 0, 1, 1), THREE.FrontSide);

        applyBtnGroup = new THREE.Group();
        applyBtnGroup.position.set(0, 0.885, -49.32);

        const btnGeo = new THREE.PlaneGeometry(2.45, 0.86);
        const btnBackMesh = new THREE.Mesh(btnGeo, applyBtnMatBack);
        btnBackMesh.position.set(0.09, -0.09, -0.18);
        btnBackMesh.renderOrder = 13;

        applyBtnHitMesh = new THREE.Mesh(btnGeo, applyBtnMatFront);
        applyBtnHitMesh.renderOrder = 14;

        applyBtnGroup.add(btnBackMesh, applyBtnHitMesh);
        scene.add(applyBtnGroup);

        station4.materials.push(applyBtnMatFront, applyBtnMatBack);

        syncStationTexturesForTheme(THEMES[activeThemeName].isNight);
        updateStationLayout();
      }

      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(buildAll3DStations);
      } else {
        buildAll3DStations();
      }

      // 12. DRIFTING & TUMBLING 3D AIR SAKURA PETALS (adaptive tier budget)
      const AIR_PETAL_COUNT = perfTier.petalCount;
      const airPetalShape = new THREE.Shape();
      airPetalShape.moveTo(0, 0.095);
      airPetalShape.lineTo(-0.075, 0.01);
      airPetalShape.lineTo(-0.045, -0.09);
      airPetalShape.lineTo(0, -0.05);
      airPetalShape.lineTo(0.045, -0.09);
      airPetalShape.lineTo(0.075, 0.01);
      airPetalShape.closePath();

      const airPetalGeo = new THREE.ShapeGeometry(airPetalShape, 1);
      const airPetalMat = new THREE.MeshBasicMaterial({ color: THEMES.day.airPetalHex, side: THREE.DoubleSide });
      const airPetalMesh = new THREE.InstancedMesh(airPetalGeo, airPetalMat, AIR_PETAL_COUNT);
      scene.add(airPetalMesh);

      const airPetalData = [];
      const pDummy = new THREE.Object3D();

      for (let i = 0; i < AIR_PETAL_COUNT; i++) {
        airPetalData.push({
          x: (Math.random() - 0.5) * 7.6,
          y: 0.4 + Math.random() * 8.4,
          z: 56.0 - Math.random() * 108.0,
          vx: -0.006 - Math.random() * 0.009,
          vy: -0.007 - Math.random() * 0.009,
          vz: (Math.random() - 0.5) * 0.004,
          rx: Math.random() * Math.PI * 2,
          ry: Math.random() * Math.PI * 2,
          rz: Math.random() * Math.PI * 2,
          vrx: (Math.random() - 0.5) * 0.04,
          vry: (Math.random() - 0.5) * 0.04,
          vrz: (Math.random() - 0.5) * 0.03,
          scale: 0.78 + Math.random() * 0.78,
          phase: Math.random() * Math.PI * 2
        });
      }

      // 12B. UNDERGROUND INFINITY CASTLE REALM (LAZILY DYNAMICALLY IMPORTED)
      let castle = null;
      let castleModPromise = null;
      let castlePromise = null;
      let castlePrewarmScheduled = false;
      let castleIdleHandle = null;
      let castleIdleIsRic = false;
      let enteringCastlePending = false;

      function prefetchCastleChunk() {
        if (!castleModPromise && !castle && !isDisposedRef.current) {
          castleModPromise = import('./infinityCastle').catch((e) => {
            castleModPromise = null;
            throw e;
          });
        }
        return castleModPromise;
      }

      function ensureCastleLoaded() {
        if (castle) return Promise.resolve(castle);
        if (castlePromise) return castlePromise;
        const modP = prefetchCastleChunk();
        if (!modP) return Promise.resolve(null);
        castlePromise = modP
          .then((mod) => {
            if (isDisposedRef.current) return null;
            const built = mod.buildInfinityCastle(THREE, scene, renderer, {
              halftoneGLSL,
              commonVert,
              textHalftoneVert,
              textHalftoneFrag,
              makeSoftGlowMat,
              makeSolidHalftoneMat,
              createCanvasTex,
              displayFont,
              monoFont,
              perfTier,
              isDisposedRef,
              maxAnisotropy: maxAniso,
              exploreMode
            });
            if (isDisposedRef.current) {
              if (built && typeof built.dispose === 'function') built.dispose();
              if (built && built.castleRoot) disposeSceneTree(built.castleRoot);
              if (built && built.descentShaftGroup) disposeSceneTree(built.descentShaftGroup);
              return null;
            }
            castle = built;
            return castle;
          })
          .catch((err) => {
            castlePromise = null;
            throw err;
          });
        return castlePromise;
      }

      function scheduleCastlePrewarm() {
        if (castlePrewarmScheduled || castle || castlePromise || castleModPromise || isDisposedRef.current) return;
        castlePrewarmScheduled = true;
        if (typeof window.requestIdleCallback === 'function') {
          castleIdleIsRic = true;
          castleIdleHandle = window.requestIdleCallback(() => {
            castleIdleHandle = null;
            if (!isDisposedRef.current) prefetchCastleChunk()?.catch(() => {});
          }, { timeout: 2500 });
        } else {
          castleIdleIsRic = false;
          castleIdleHandle = window.setTimeout(() => {
            castleIdleHandle = null;
            if (!isDisposedRef.current) prefetchCastleChunk()?.catch(() => {});
          }, 600);
        }
      }

      let sceneMode = 'overworld'; // 'overworld' | 'descending' | 'castle' | 'ascending'
      let transitionT = 0;
      const DESCENT_DURATION = 3.6;
      const ASCENT_DURATION = 2.4;
      let castleIntroReveal = 1.0;
      const CASTLE_INTRO_REVEAL_DURATION = 0.52;
      const isPhoneLayout = () => viewportW < 768;
      const _blendBg = new THREE.Color();
      const _blendFog = new THREE.Color();
      const _castleBgColor = new THREE.Color(CASTLE_BG_HEX);
      const _castleFogColor = new THREE.Color(CASTLE_FOG_HEX);
      const _overworldFogColor = new THREE.Color(THEMES.day.fogHex);
      const _descentStartPos = new THREE.Vector3();
      const _descentStartQuat = new THREE.Quaternion();
      const _ascentStartPos = new THREE.Vector3();
      const _ascentStartQuat = new THREE.Quaternion();

      function setOverworldVisibility(visible) {
        world.visible = visible;
        skyDome.visible = visible;
        distantHorizonGroup.visible = visible;
        const isNight = THEMES[activeThemeName].isNight;
        starField.visible = visible && isNight;
        moonGroup.visible = visible && isNight;
        sunsetBeamsMesh.visible = visible && !isNight && !perfTier.reducedMotion;
        sunMotesPoints.visible = visible && !isNight;
        distantBirdsMesh.visible = visible && !isNight;
        airPetalMesh.visible = visible && petalsEnabled;
        for (let i = 0; i < stations.length; i++) {
          if (!visible) {
            stations[i].group.visible = false;
            stations[i].wasHidden = true;
          }
        }
        if (applyBtnGroup && !visible) applyBtnGroup.visible = false;
      }

      let lastVeilOpacity = -1;
      function emitVeilOpacity(op) {
        const rounded = Number((op || 0).toFixed(3));
        if (rounded !== lastVeilOpacity) {
          lastVeilOpacity = rounded;
          if (onVeilOpacity) onVeilOpacity(rounded);
        }
      }

      function startCastleDescent() {
        if (isDisposedRef.current || !castle || sceneMode !== 'overworld') return;
        cancelAutoScroll();
        _descentStartPos.copy(camera.position);
        _descentStartQuat.copy(camera.quaternion);
        _overworldFogColor.setHex(THEMES[activeThemeName].fogHex);
        sceneMode = 'descending';
        transitionT = 0;
        isHoveringApply = false;
        isHoveringStation = false;
        applyButtonInteractable = false;
        pointerDirty = false;
        setBodyCursor('default');
        if (applyBtnMatFront) applyBtnMatFront.uniforms.uMap.value = getActiveBtnTex(false);

        castle.prepareForDescent?.(camera);
        castle.castleRoot.visible = false;
        castle.descentShaftGroup.visible = true;
        emitVeilOpacity(0);
        if (onModeChange) onModeChange('descending');
      }

      function enterCastle() {
        if (sceneMode !== 'overworld' || enteringCastlePending || isDisposedRef.current) return;
        if (castle) {
          startCastleDescent();
          return;
        }
        enteringCastlePending = true;
        ensureCastleLoaded()
          .then((loaded) => {
            enteringCastlePending = false;
            if (loaded && !isDisposedRef.current && sceneMode === 'overworld') {
              startCastleDescent();
            }
          })
          .catch(() => {
            enteringCastlePending = false;
          });
      }

      function exitCastle() {
        if (sceneMode !== 'castle' || !castle) return;
        cancelAutoScroll();
        _ascentStartPos.copy(camera.position);
        _ascentStartQuat.copy(camera.quaternion);
        sceneMode = 'ascending';
        transitionT = 1.0;
        setOverworldVisibility(true);
        castle.descentShaftGroup.visible = true;
        if (onModeChange) onModeChange('ascending');
      }

      // 13. DESKTOP HOVER + MOBILE TOUCH TAP RAYCASTING FOR 3D "apply" BUTTON & OVERWORLD TEXT STATIONS
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2(-99, -99);
      let isHoveringApply = false;
      let isHoveringStation = false;
      let applyButtonInteractable = false;
      let touchStartX = 0;
      let touchStartY = 0;
      let lastTriggerTime = 0;
      let lastCursor = 'default';
      let pendingPointerX = 0;
      let pendingPointerY = 0;
      let pointerDirty = false;

      function setBodyCursor(next) {
        if (next !== lastCursor) {
          lastCursor = next;
          document.body.style.cursor = next;
        }
      }

      function updatePointer(clientX, clientY) {
        const rw = Math.max(1, canvasRect.width || viewportW);
        const rh = Math.max(1, canvasRect.height || viewportH);
        pointer.x = ((clientX - canvasRect.left) / rw) * 2 - 1;
        pointer.y = -((clientY - canvasRect.top) / rh) * 2 + 1;
      }

      function findHitClickableStation() {
        let bestIdx = -1;
        let bestDist = Infinity;
        for (let i = 0; i < stations.length; i++) {
          const st = stations[i];
          if (!st.group.visible || !st.hitMesh || st.currentDissolve >= 0.72) continue;
          // Final station header only auto-scrolls if still approaching; only "apply now" descends into the Castle
          if (st.isDestination && currentProgress >= 0.92) continue;

          const hits = raycaster.intersectObject(st.hitMesh, false);
          if (hits.length === 0) continue;
          const hit = hits[0];
          if (st.solidBacking && st.solidBacking.bounds && hit.uv) {
            const b = st.solidBacking.bounds;
            if (hit.uv.x < b.x || hit.uv.x > b.z || hit.uv.y < b.y || hit.uv.y > b.w) {
              continue;
            }
          }
          if (hit.distance < bestDist) {
            bestDist = hit.distance;
            bestIdx = i;
          }
        }
        return bestIdx;
      }

      function processPointerHover() {
        pointerDirty = false;
        if (sceneMode !== 'overworld' || interactionLocked) return;
        updatePointer(pendingPointerX, pendingPointerY);
        camera.updateMatrixWorld();
        raycaster.setFromCamera(pointer, camera);

        const hitApply =
          Boolean(applyBtnHitMesh && applyButtonInteractable) &&
          raycaster.intersectObject(applyBtnHitMesh, false).length > 0;
        const hitStation = !hitApply && findHitClickableStation() >= 0;

        if (hitApply !== isHoveringApply) {
          isHoveringApply = hitApply;
          if (applyBtnMatFront) {
            applyBtnMatFront.uniforms.uMap.value = getActiveBtnTex(hitApply);
          }
        }
        isHoveringStation = hitStation;
        setBodyCursor(hitApply || hitStation ? 'pointer' : 'default');
      }

      function handlePointerMove(e) {
        if (e.pointerType === 'touch') return;
        if (sceneMode !== 'overworld' || interactionLocked) {
          pointerDirty = false;
          if (isHoveringApply || isHoveringStation) {
            isHoveringApply = false;
            isHoveringStation = false;
            if (applyBtnMatFront) {
              applyBtnMatFront.uniforms.uMap.value = getActiveBtnTex(false);
            }
            setBodyCursor('default');
          }
          return;
        }
        pendingPointerX = e.clientX;
        pendingPointerY = e.clientY;
        pointerDirty = true;
      }

      function handlePointerDown(e) {
        touchStartX = e.clientX;
        touchStartY = e.clientY;
      }

      function tryTriggerInteraction(e) {
        if (sceneMode !== 'overworld' || interactionLocked) return;
        if (e.target && e.target.closest && e.target.closest('button, a, #applyModal, header, [data-gate-overlay]')) return;
        const now = performance.now();
        if (now - lastTriggerTime < 250) return;

        updatePointer(e.clientX, e.clientY);
        raycaster.setFromCamera(pointer, camera);

        if (applyBtnHitMesh && applyButtonInteractable) {
          if (raycaster.intersectObject(applyBtnHitMesh, false).length > 0) {
            lastTriggerTime = now;
            if (onApplyClick) onApplyClick();
            return;
          }
        }

        const stationIdx = findHitClickableStation();
        if (stationIdx >= 0) {
          const st = stations[stationIdx];
          lastTriggerTime = now;
          const phone = isPhoneLayout();
          if (currentProgress < st.stopU - 0.06) {
            scrollToProgress(st.stopU, phone ? 1350 : 850);
          } else if (exploreMode && stationIdx === 0) {
            scrollToProgress(1.0, phone ? 2200 : 1450);
          } else if (stationIdx < stations.length - 1) {
            const nextStation = stations[stationIdx + 1];
            scrollToProgress(nextStation.stopU, phone ? 1650 : 1050);
          }
        }
      }

      function handlePointerUp(e) {
        if (e.pointerType !== 'touch') return;
        const dist = Math.hypot(e.clientX - touchStartX, e.clientY - touchStartY);
        if (dist < 14) tryTriggerInteraction(e);
      }

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerdown', handlePointerDown);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('click', tryTriggerInteraction);

      // 14. THEME ENGINE (WARM RISO DAY / COZY LANTERN NIGHT), PETALS & SCROLL SYNC
      let petalsEnabled = true;
      let targetProgress = 0;
      let currentProgress = 0;
      let hasAppliedTheme = false;

      function applyTheme(name) {
        if (name === activeThemeName && hasAppliedTheme) return;
        const t = THEMES[name];
        if (!t) return;
        activeThemeName = name;
        hasAppliedTheme = true;

        skyUniforms.uSkyTop.value.copy(t.skyTop);
        skyUniforms.uSkyMid.value.copy(t.skyMid);
        skyUniforms.uSkyBottom.value.copy(t.skyBottom);
        skyUniforms.uSkyHorizonGlow.value.copy(t.skyHorizonGlow);
        skyUniforms.uSkyDot.value.copy(t.skyDot);
        skyUniforms.uSunGlow.value.copy(t.sunGlow);
        distantLayerMat.uniforms.uHorizonFogColor.value.copy(t.horizonHazeColor);
        distantLayerMat.uniforms.uSunsetRimColor.value.copy(t.sunRimColor);
        _overworldFogColor.setHex(t.fogHex);

        if (sceneMode === 'overworld') {
          const camZ = camera.position.z;
          starField.visible = t.isNight;
          moonGroup.visible = t.isNight;
          distantHorizonGroup.visible = true;
          distantHorizonGroup.position.set(0, 0, -90.0 + (camZ - CAM_Z_START) * 0.78);
          sunsetBeamsMesh.visible = !t.isNight && !perfTier.reducedMotion;
          sunMotesPoints.visible = !t.isNight;
          distantBirdsMesh.visible = !t.isNight;
          if (t.isNight) {
            starField.position.set(0, 0, camZ);
            moonGroup.position.set(6.8, 13.5, -78.0 + (camZ - CAM_Z_START) * 0.65);
          }
          scene.background.setHex(t.fogHex);
          scene.fog.color.setHex(t.fogHex);
          scene.fog.density = t.fogDensity;
        }
        sharedUniforms.uFogColor.value.setHex(t.fogHex);
        sharedUniforms.uFogDensity.value = t.fogDensity;
        sharedUniforms.uFogDensitySq.value = t.fogDensity * t.fogDensity;
        sharedUniforms.uInkColor.value.copy(t.inkColor);
        sharedUniforms.uAmbientTint.value.copy(t.ambientTint);
        sharedUniforms.uShadowTint.value.copy(t.shadowTint);
        sharedUniforms.uLightDir.value.copy(t.sunDir);
        sharedUniforms.uSunBackDir.value.copy(t.sunBackDir);
        sharedUniforms.uSunRimColor.value.copy(t.sunRimColor);
        sharedUniforms.uNightFactor.value = t.isNight ? 1.0 : 0.0;

        roadMat.uniforms.uRoadBase.value.copy(t.roadBase);
        matPaperGround.color.setHex(t.groundHex);
        matCleanCurb.color.setHex(t.curbHex);
        whiteLineMat.color.setHex(t.roadLineHex);
        centerDashMat.color.setHex(t.roadDashHex);
        edgeInkMat.color.setHex(t.inkHex);
        vehicleEdgeMat.color.setHex(t.inkHex);
        ae86EdgeMat.color.setHex(t.inkHex);
        barkEdgeMat.color.setHex(t.inkHex);
        solidInkMat.color.setHex(t.inkHex);

        matAE86Headlight.color.setHex(t.isNight ? 0xfff4bd : 0xfef5dc);
        matAE86Taillight.color.setHex(t.isNight ? 0xff463a : 0xc94d42);
        matVanTaillight.color.setHex(t.isNight ? 0xff463a : 0xc94d42);
        matAE86TurnLight.color.setHex(t.isNight ? 0xffaa38 : 0xe69a3e);

        sakuraMat.uniforms.uHighlightColor.value.copy(t.sakuraHighlight);
        sakuraMat.uniforms.uMidColor.value.copy(t.sakuraMid);
        sakuraMat.uniforms.uShadowColor.value.copy(t.sakuraShadow);
        sakuraPaleMat.uniforms.uHighlightColor.value.copy(t.sakuraPaleHighlight);
        sakuraPaleMat.uniforms.uMidColor.value.copy(t.sakuraPaleMid);
        sakuraPaleMat.uniforms.uShadowColor.value.copy(t.sakuraPaleShadow);
        sakuraDeepMat.uniforms.uHighlightColor.value.copy(t.sakuraDeepHighlight);
        sakuraDeepMat.uniforms.uMidColor.value.copy(t.sakuraDeepMid);
        sakuraDeepMat.uniforms.uShadowColor.value.copy(t.sakuraDeepShadow);
        sakuraEdgeMat.color.setHex(t.sakuraEdgeHex);
        sakuraEdgeMat.opacity = t.isNight ? 0.20 : 0.28;
        airPetalMat.color.setHex(t.airPetalHex);
        fallenPetalMats.forEach((m, idx) => m.color.setHex(t.fallenPetalHexes[idx]));

        if (t.isNight) {
          const litPalettes = getWinTexNightLitPalettes();
          const offTex = getWinTexNightOff();
          winMatShojiLit.map = litPalettes[0];
          winMatShojiOff.map = offTex;
          winMatRisoLit[0].map = litPalettes[0];
          winMatRisoLit[1].map = litPalettes[1];
          winMatRisoLit[2].map = litPalettes[2];
          winMatRisoOff.map = offTex;
        } else {
          winMatShojiLit.map = winTexShojiDay;
          winMatShojiOff.map = winTexShojiDay;
          winMatRisoLit[0].map = winTexRiso;
          winMatRisoLit[1].map = winTexRiso;
          winMatRisoLit[2].map = winTexRiso;
          winMatRisoOff.map = winTexRiso;
        }

        matLanternCream.color.setHex(t.isNight ? 0xffd278 : 0xfce6c4);
        matLanternRed.color.setHex(t.isNight ? 0xff6e54 : 0xd96454);
        matLanternYellow.color.setHex(t.isNight ? 0xffea75 : 0xf7d265);
        matLanternOrange.color.setHex(t.isNight ? 0xff9242 : 0xef8242);

        matVendingFront.map = t.isNight ? getVendTexNight() : vendTexDay;

        for (let i = 0; i < themedSignMats.length; i++) {
          const s = themedSignMats[i];
          if (t.isNight) {
            if (!s.nightTex && s.getNightTex) s.nightTex = s.getNightTex();
            s.mat.map = s.nightTex || s.dayTex;
          } else {
            s.mat.map = s.dayTex;
          }
        }

        matLampLens.color.setHex(t.isNight ? t.lampLensOnHex : t.lampLensOffHex);

        staticNightGlowGroup.visible = t.isNight;
        for (let i = 0; i < dynamicNightMeshes.length; i++) {
          dynamicNightMeshes[i].visible = t.isNight;
        }

        syncStationTexturesForTheme(t.isNight);
      }

      function setPetals(enabled) {
        petalsEnabled = enabled;
        airPetalMesh.visible = petalsEnabled && sceneMode === 'overworld';
      }

      let formFocused = false;
      let resizeTimerId = 0;
      let autoScrollRafId = 0;
      const isCoarsePointer =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches;

      function cancelAutoScroll() {
        if (autoScrollRafId) {
          cancelAnimationFrame(autoScrollRafId);
          autoScrollRafId = 0;
        }
      }

      function scrollToProgress(targetU, durationMs = 1000) {
        if (isDisposedRef.current) return;
        if (sceneMode === 'descending' || sceneMode === 'ascending') return;
        cancelAutoScroll();

        const clampedU = clamp(targetU, 0, 1);
        const maxScroll = cachedMaxScroll;
        const targetY = Math.round(clampedU * maxScroll);
        const startY = window.scrollY;
        const deltaY = targetY - startY;

        if (Math.abs(deltaY) < 2 || perfTier.reducedMotion || durationMs <= 0) {
          window.scrollTo({ top: targetY, behavior: 'instant' });
          syncScrollTarget(false);
          return;
        }

        const startTime = performance.now();
        const dur = Math.max(180, durationMs);

        function step(now) {
          if (isDisposedRef.current || sceneMode === 'descending' || sceneMode === 'ascending') {
            autoScrollRafId = 0;
            return;
          }
          const elapsed = now - startTime;
          const t = clamp(elapsed / dur, 0, 1);
          // Sine ease-in-out has a gentler, steadier mid-cruise velocity (pi/2 vs 3.0 for cubic)
          // so button-triggered camera flights feel like a natural, unhurried scroll.
          const ease = 0.5 - 0.5 * Math.cos(Math.PI * t);
          const nextY = startY + deltaY * ease;
          window.scrollTo(0, nextY);
          targetProgress = clamp(nextY / cachedMaxScroll, 0, 1);

          if (t < 1) {
            autoScrollRafId = requestAnimationFrame(step);
          } else {
            autoScrollRafId = 0;
            window.scrollTo(0, targetY);
            syncScrollTarget(false);
          }
        }

        autoScrollRafId = requestAnimationFrame(step);
      }

      function handleKeyCancelAutoScroll(e) {
        if (!autoScrollRafId) return;
        const tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        if (
          e.key === 'ArrowDown' ||
          e.key === 'ArrowUp' ||
          e.key === 'PageDown' ||
          e.key === 'PageUp' ||
          e.key === ' ' ||
          e.key === 'Home' ||
          e.key === 'End'
        ) {
          cancelAutoScroll();
        }
      }

      function setFormFocused(focused) {
        formFocused = Boolean(focused);
      }

      function syncScrollTarget(snap = false) {
        if (sceneMode === 'descending' || sceneMode === 'ascending') return;
        if (formFocused && perfTier.isMobile) return;
        targetProgress = clamp(window.scrollY / cachedMaxScroll, 0, 1);
        if (snap) {
          currentProgress = targetProgress;
        }
      }

      const handleWindowScroll = () => syncScrollTarget(false);

      function handleCanvasOrWindowResize() {
        if (isDisposedRef.current) return;
        if (resizeTimerId) {
          window.clearTimeout(resizeTimerId);
        }
        resizeTimerId = window.setTimeout(() => {
          resizeTimerId = 0;
          if (isDisposedRef.current) return;
          if (formFocused && (perfTier.isMobile || isCoarsePointer)) return;
          const w = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth));
          const h = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight));
          if (w === lastViewportW && h === lastViewportH) return;
          updateResponsiveLayout();
        }, 40);
      }

      let canvasResizeObserver = null;
      if (typeof ResizeObserver === 'function') {
        canvasResizeObserver = new ResizeObserver(handleCanvasOrWindowResize);
        canvasResizeObserver.observe(canvas);
      }

      window.addEventListener('scroll', handleWindowScroll, { passive: true });
      window.addEventListener('resize', handleCanvasOrWindowResize);
      window.addEventListener('wheel', cancelAutoScroll, { passive: true });
      window.addEventListener('touchstart', cancelAutoScroll, { passive: true });
      window.addEventListener('keydown', handleKeyCancelAutoScroll);
      syncScrollTarget(true);
      updateResponsiveLayout();

      // 15. MAIN ANIMATION LOOP (dt-normalized, tab-paused, FPS watchdog)
      const clock = new THREE.Clock();
      let lastFrameTime = 0;
      let isPaused = false;
      let isContextLost = false;
      let lastReportedProgress = -1;
      let lastShowScrollPrompt = true;
      let lastShowBackToTop = false;
      let lastBeaconsActive = false;
      let lastFlashPhase = -1;

      const castleFrameOut = {
        progress: 0,
        activeStopIndex: -1,
        activeDissolve: 1,
        activePhase: 'idle',
        activeDepthProgress: 0,
        currentSectionId: 'intro',
        isInSectionJump: false,
        jumpFromSection: null,
        jumpToSection: null,
        jumpProgress: 0
      };

      const isDevEnv = typeof process !== 'undefined' && process.env && process.env.NODE_ENV !== 'production';
      const devStats = isDevEnv
        ? {
            tier: perfTier.tier,
            dpr: fpsWatchdog.getCurrentDpr(),
            mode: sceneMode,
            drawCalls: 0,
            triangles: 0,
            geometries: 0,
            textures: 0
          }
        : null;
      if (devStats && typeof window !== 'undefined') {
        window.__sceneStats = devStats;
      }

      function handleVisibilityChange() {
        if (isDisposedRef.current) return;
        if (document.hidden) {
          isPaused = true;
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
        } else if (isPaused && !isContextLost) {
          isPaused = false;
          lastFrameTime = clock.getElapsedTime();
          fpsWatchdog.reset();
          if (!rafId) {
            rafId = requestAnimationFrame(animate);
          }
        }
      }
      document.addEventListener('visibilitychange', handleVisibilityChange);

      function handleContextLost(e) {
        e.preventDefault();
        isContextLost = true;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      }

      function handleContextRestored() {
        if (isDisposedRef.current) return;
        isContextLost = false;
        lastFrameTime = clock.getElapsedTime();
        fpsWatchdog.reset();
        if (!isPaused && !document.hidden && !rafId) {
          rafId = requestAnimationFrame(animate);
        }
      }

      canvas.addEventListener('webglcontextlost', handleContextLost);
      canvas.addEventListener('webglcontextrestored', handleContextRestored);

      function updateFumikiriAndTrain(camZ, dt, t) {
        if (!trainGroup) return;
        // Keep the crossing clear & barriers raised whenever the walker is right near the rails
        const walkerNearCrossing = camZ < -15.5 && camZ > -31.5;

        if (trainState === 'idle') {
          trainX = -62;
          trainGroup.position.x = trainX;
          trainGroup.visible = false;
          if (!walkerNearCrossing) {
            trainTimer -= dt;
            if (trainTimer <= 0) {
              trainState = 'warning';
              trainTimer = 1.65;
            }
          }
        } else if (trainState === 'warning') {
          if (walkerNearCrossing) {
            trainState = 'idle';
            trainTimer = 3.0;
          } else {
            trainTimer -= dt;
            if (trainTimer <= 0) {
              trainState = 'passing';
              trainX = -54;
              trainGroup.position.x = trainX;
              trainGroup.visible = true;
            }
          }
        } else if (trainState === 'passing') {
          const speed = walkerNearCrossing ? 34.0 : 14.5; // zip swiftly out of the way if user scrolls rapidly onto tracks!
          trainX += speed * dt;
          trainGroup.position.x = trainX;
          trainGroup.visible = true;
          if (trainX > 56) {
            trainState = 'clearing';
            trainTimer = 0.85;
            trainGroup.visible = false;
          }
        } else if (trainState === 'clearing') {
          trainTimer -= dt;
          if (trainTimer <= 0) {
            trainState = 'idle';
            trainTimer = 8.5;
          }
        }

        const wantBarriersDown = (trainState === 'warning' || trainState === 'passing') && !walkerNearCrossing;
        const targetAngle = wantBarriersDown ? 0.0 : 1.42;
        const nextAngle = barrierAngle + (targetAngle - barrierAngle) * (1 - Math.exp(-4.5 * dt));
        if (Math.abs(nextAngle - barrierAngle) > 0.0002) {
          barrierAngle = nextAngle;
          for (let i = 0; i < crossingBarrierArms.length; i++) {
            const arm = crossingBarrierArms[i];
            arm.pivot.rotation.z = arm.dir * barrierAngle;
          }
        } else if (barrierAngle !== targetAngle) {
          barrierAngle = targetAngle;
          for (let i = 0; i < crossingBarrierArms.length; i++) {
            const arm = crossingBarrierArms[i];
            arm.pivot.rotation.z = arm.dir * barrierAngle;
          }
        }

        // Alternating flashing red crossing beacons whenever warning or passing!
        const beaconsActive = trainState === 'warning' || trainState === 'passing' || trainState === 'clearing';
        const flashPhase = beaconsActive ? (Math.floor(t * 2.8) % 2) : -1;
        if (beaconsActive !== lastBeaconsActive || flashPhase !== lastFlashPhase) {
          lastBeaconsActive = beaconsActive;
          lastFlashPhase = flashPhase;
          for (let i = 0; i < crossingBeaconLamps.length; i++) {
            const lamp = crossingBeaconLamps[i];
            const lit = beaconsActive && (lamp.phase === flashPhase);
            lamp.mat.color.setHex(lit ? 0xff453a : 0x471d1a);
          }
          for (let i = 0; i < crossingBeaconHalos.length; i++) {
            const halo = crossingBeaconHalos[i];
            halo.mesh.visible = beaconsActive && (halo.phase === flashPhase);
          }
        }
      }

      function animate() {
        if (isDisposedRef.current || isPaused || isContextLost) return;
        rafId = requestAnimationFrame(animate);
        const t = clock.getElapsedTime();
        const dt = Math.min(0.05, Math.max(0.001, t - lastFrameTime));
        lastFrameTime = t;
        sharedUniforms.uTime.value = t;
        fpsWatchdog.tick(dt);

        if (sceneMode === 'overworld') {
          currentProgress += (targetProgress - currentProgress) * (1 - Math.exp(-5.4 * dt));
          const camZ = CAM_Z_START + (CAM_Z_END - CAM_Z_START) * currentProgress;
          camera.position.set(0, CAM_EYE_Y, camZ);
          camera.rotation.set(CAM_PITCH, 0, 0);
          if (Math.abs(camera.fov - baseFov) > 0.05) {
            camera.fov = baseFov;
            camera.updateProjectionMatrix();
          }

          skyDome.position.set(0, 0, camZ);
          distantHorizonGroup.position.set(0, 0, -90.0 + (camZ - CAM_Z_START) * 0.78);
          if (!perfTier.reducedMotion) {
            for (let c = 0; c < distantClouds.length; c++) {
              const dc = distantClouds[c];
              dc.mesh.position.x += dc.speed * dt;
              if (dc.mesh.position.x > 72) dc.mesh.position.x = -72;
            }
          }
          if (starField.visible) {
            starField.position.set(0, 0, camZ);
          }
          if (moonGroup.visible) {
            moonGroup.position.set(6.8, 13.5, -78.0 + (camZ - CAM_Z_START) * 0.65);
          }

          updateFumikiriAndTrain(camZ, dt, t);

          if (!porygonLoadStarted && currentProgress > 0.30 && triggerPorygonLoadFn) {
            triggerPorygonLoadFn();
          }
          if (!castlePrewarmScheduled && currentProgress > 0.65) {
            scheduleCastlePrewarm();
          }

          const showScrollPrompt = currentProgress <= 0.03;
          const showBackToTop = currentProgress > 0.85;
          if (
            onOverworldThresholds &&
            (showScrollPrompt !== lastShowScrollPrompt || showBackToTop !== lastShowBackToTop)
          ) {
            lastShowScrollPrompt = showScrollPrompt;
            lastShowBackToTop = showBackToTop;
            onOverworldThresholds({ showScrollPrompt, showBackToTop });
          }

          if (onProgress && Math.abs(currentProgress - lastReportedProgress) > 0.002) {
            lastReportedProgress = currentProgress;
            onProgress(currentProgress);
          }

          if (stationsBuilt && stationsReveal < 1.0) {
            stationsReveal = Math.min(1.0, stationsReveal + dt / STATIONS_REVEAL_DURATION);
          }
          const smoothStationsReveal = stationsReveal * stationsReveal * (3 - 2 * stationsReveal);
          const stationIntroDissolve = stationsBuilt ? 1.0 - smoothStationsReveal : 1.0;

          if (ae86Loaded && ae86Reveal < 1.0) {
            ae86Reveal = Math.min(1.0, ae86Reveal + dt / 0.85);
            const smoothAe86 = ae86Reveal * ae86Reveal * (3 - 2 * ae86Reveal);
            ae86DissolveUniform.value = 1.0 - smoothAe86;
            ae86EdgeMat.opacity = 0.72 * smoothAe86;
            matAE86Headlight.opacity = smoothAe86;
            matAE86Taillight.opacity = smoothAe86;
            matAE86TurnLight.opacity = smoothAe86;
            if (ae86Reveal >= 1.0) {
              matAE86Headlight.transparent = false;
              matAE86Taillight.transparent = false;
              matAE86TurnLight.transparent = false;
              matAE86Headlight.needsUpdate = true;
              matAE86Taillight.needsUpdate = true;
              matAE86TurnLight.needsUpdate = true;
            }
          }

          for (let i = pendingOverworldFades.length - 1; i >= 0; i--) {
            const f = pendingOverworldFades[i];
            f.progress = Math.min(1.0, f.progress + dt / f.duration);
            const s = f.progress * f.progress * (3 - 2 * f.progress);
            f.uniform.value = 1.0 - s;
            if (f.progress >= 1.0) {
              f.uniform.value = 0.0;
              pendingOverworldFades.splice(i, 1);
            }
          }

          const phoneOverworld = isPhoneLayout();
          for (let i = 0; i < stations.length; i++) {
            const st = stations[i];
            const d = camZ - st.z;
            let dissolve = 0.0;
            let isVisible = true;

            if (st.isDestination) {
              dissolve = phoneOverworld
                ? clamp((d - 10.6) / (15.5 - 10.6), 0.0, 1.0)
                : clamp((d - 8.5) / (18.0 - 8.5), 0.0, 1.0);
              dissolve = Math.max(dissolve, stationIntroDissolve);
              isVisible = dissolve < 0.995;
              applyButtonInteractable = dissolve < 0.22;
            } else {
              if (d <= 0.3) {
                dissolve = 1.0;
                isVisible = false;
              } else {
                const farDissolve = i === 0
                  ? 0.0
                  : phoneOverworld
                    ? clamp((d - 14.5) / (19.5 - 14.5), 0.0, 1.0)
                    : clamp((d - 16.5) / (26.0 - 16.5), 0.0, 1.0);
                const nearDissolve = phoneOverworld
                  ? clamp((11.0 - d) / (11.0 - 5.0), 0.0, 1.0)
                  : clamp((11.0 - d) / (11.0 - 0.5), 0.0, 1.0);
                dissolve = Math.max(farDissolve, nearDissolve, stationIntroDissolve);
                isVisible = dissolve < 0.995;
              }
            }

            const wasHidden = st.wasHidden;
            const hideForExplore = isStationHiddenForExplore(i);
            st.currentDissolve = dissolve;
            st.group.visible = isVisible && !hideForExplore;
            if (st.isDestination && applyBtnGroup) {
              applyBtnGroup.visible = isVisible;
            }
            st.wasHidden = !isVisible;

            if (isVisible || !wasHidden) {
              for (let m = 0; m < st.materials.length; m++) {
                st.materials[m].uniforms.uDissolve.value = dissolve;
              }
            }
          }

          if (applyBtnGroup && applyBtnGroup.visible) {
            const targetZ = isHoveringApply ? -49.02 : -49.32;
            if (Math.abs(targetZ - applyBtnGroup.position.z) > 0.0002) {
              applyBtnGroup.position.z += (targetZ - applyBtnGroup.position.z) * (1 - Math.exp(-12.0 * dt));
            } else {
              applyBtnGroup.position.z = targetZ;
            }
          }

          if (pointerDirty) {
            processPointerHover();
          }

          if (petalsEnabled) {
            const step60 = dt * 60;
            for (let i = 0; i < AIR_PETAL_COUNT; i++) {
              const p = airPetalData[i];
              p.x += (p.vx + Math.sin(t * 1.15 + p.phase) * 0.0038) * step60;
              p.y += p.vy * step60;
              p.z += p.vz * step60;
              p.rx += p.vrx * step60;
              p.ry += p.vry * step60;
              p.rz += p.vrz * step60;

              if (p.y < 0.25) {
                p.y = 7.8 + Math.random() * 2.0;
                p.x = (Math.random() - 0.35) * 7.8;
              }

              pDummy.position.set(p.x, p.y, p.z);
              pDummy.rotation.set(p.rx, p.ry, p.rz);
              pDummy.scale.setScalar(p.scale);
              pDummy.updateMatrix();
              airPetalMesh.setMatrixAt(i, pDummy.matrix);
            }
            airPetalMesh.instanceMatrix.needsUpdate = true;
          }
        } else if ((sceneMode === 'descending' || sceneMode === 'ascending') && castle) {
          if (sceneMode === 'descending') {
            transitionT = Math.min(1, transitionT + dt / DESCENT_DURATION);
          } else {
            transitionT = Math.max(0, transitionT - dt / ASCENT_DURATION);
          }

          const pose = castle.evaluateDescentTransition(transitionT);
          if (sceneMode === 'descending' && transitionT < 0.24) {
            const blend = clamp(transitionT / 0.24, 0, 1);
            const easeBlend = 1 - Math.pow(1 - blend, 3);
            camera.position.copy(_descentStartPos).lerp(pose.position, easeBlend);
            camera.quaternion.copy(_descentStartQuat).slerp(pose.quaternion, easeBlend);
          } else if (sceneMode === 'ascending' && transitionT > 0.72) {
            const blend = clamp((transitionT - 0.72) / 0.28, 0, 1);
            const easeBlend = blend * blend * (3 - 2 * blend);
            camera.position.copy(pose.position).lerp(_ascentStartPos, easeBlend);
            camera.quaternion.copy(pose.quaternion).slerp(_ascentStartQuat, easeBlend);
          } else {
            camera.position.copy(pose.position);
            camera.quaternion.copy(pose.quaternion);
          }
          camera.fov = baseFov + pose.fovBoost;
          camera.updateProjectionMatrix();

          emitVeilOpacity(pose.veilOpacity || 0);

          const stationFade = clamp(transitionT / 0.24, 0, 1);
          for (let i = 0; i < stations.length; i++) {
            const st = stations[i];
            if (st.isDestination) {
              st.wasHidden = false;
              for (let m = 0; m < st.materials.length; m++) {
                st.materials[m].uniforms.uDissolve.value = stationFade;
              }
            }
          }
          if (applyBtnGroup) {
            applyBtnGroup.visible = stationFade < 0.92;
          }

          const atm = pose.atmosphereBlend;
          _blendBg.copy(_overworldFogColor).lerp(_castleFogColor, atm);
          _blendFog.copy(_overworldFogColor).lerp(_castleFogColor, atm);
          scene.background.copy(_blendBg);
          scene.fog.color.copy(_blendFog);
          scene.fog.density = THREE.MathUtils.lerp(THEMES[activeThemeName].fogDensity, 0.0115, atm);

          // Clean street-to-shaft handoff: hide Sakura Street the exact instant camera drops into the open trapdoor
          // (zero asphalt underside clipping!), and only reveal Castle interior once inside the shaft!
          const belowStreet = Boolean(pose.belowStreet || camera.position.y < -0.18);
          world.visible = !belowStreet;
          skyDome.visible = !belowStreet;
          distantHorizonGroup.visible = !belowStreet;
          const isNightNow = THEMES[activeThemeName].isNight;
          starField.visible = !belowStreet && isNightNow;
          moonGroup.visible = !belowStreet && isNightNow;
          sunsetBeamsMesh.visible = !belowStreet && !isNightNow && !perfTier.reducedMotion;
          sunMotesPoints.visible = !belowStreet && !isNightNow;
          distantBirdsMesh.visible = !belowStreet && !isNightNow;
          airPetalMesh.visible = !belowStreet && petalsEnabled;
          castle.castleRoot.visible = belowStreet;
          if (belowStreet) {
            castle.updateCastleEffects(camera, t, dt, 1.0);
          }

          if (sceneMode === 'descending' && transitionT >= 1) {
            sceneMode = 'castle';
            castleIntroReveal = 0.0;
            emitVeilOpacity(0);
            setOverworldVisibility(false);
            castle.castleRoot.visible = true;
            castle.descentShaftGroup.visible = false;
            scene.background.copy(_castleFogColor);
            scene.fog.color.copy(_castleFogColor);
            scene.fog.density = 0.0115;
            targetProgress = 0;
            currentProgress = 0;
            if (onModeChange) onModeChange('castle');
          } else if (sceneMode === 'ascending' && transitionT <= 0) {
            sceneMode = 'overworld';
            emitVeilOpacity(0);
            castle.castleRoot.visible = false;
            castle.descentShaftGroup.visible = false;
            setOverworldVisibility(true);
            const curTheme = THEMES[activeThemeName];
            scene.background.setHex(curTheme.fogHex);
            scene.fog.color.setHex(curTheme.fogHex);
            scene.fog.density = curTheme.fogDensity;
            camera.fov = baseFov;
            camera.updateProjectionMatrix();
            targetProgress = 1;
            currentProgress = 1;
            if (onModeChange) onModeChange('overworld');
          }
        } else if (sceneMode === 'castle' && castle) {
          currentProgress += (targetProgress - currentProgress) * (1 - Math.exp(-6.0 * dt));
          const state = castle.evaluateCastleState(currentProgress, t, isPhoneLayout());

          // Smoothly damp camera pose & FOV so curving off a jump path onto a corridor never snaps
          const camPosAlpha = 1 - Math.exp(-14.0 * dt);
          const camRotAlpha = 1 - Math.exp(-10.0 * dt);
          camera.position.lerp(state.position, camPosAlpha);
          camera.quaternion.slerp(state.quaternion, camRotAlpha);
          const desiredFov = baseFov + state.fovBoost;
          if (Math.abs(camera.fov - desiredFov) > 0.02) {
            camera.fov += (desiredFov - camera.fov) * camRotAlpha;
            camera.updateProjectionMatrix();
          }

          if (castleIntroReveal < 1.0) {
            castleIntroReveal = Math.min(1.0, castleIntroReveal + dt / CASTLE_INTRO_REVEAL_DURATION);
          }
          const introSmooth = castleIntroReveal * castleIntroReveal * (3 - 2 * castleIntroReveal);
          const introDissolve = state.activeStopIndex === 0 ? 1.0 - introSmooth : 0.0;
          const effectiveDissolve = Math.max(state.activeDissolve, introDissolve);
          const effectiveDepth =
            introDissolve > state.activeDissolve ? -introDissolve : state.activeDepthProgress;

          const cardFocusAmt = state.isInSectionJump || state.activeStopIndex < 0
            ? 0.0
            : clamp(1.0 - effectiveDissolve, 0, 1);
          castle.updateCastleEffects(camera, t, dt, cardFocusAmt);

          if (onCastleFrame) {
            castleFrameOut.progress = currentProgress;
            castleFrameOut.activeStopIndex = state.activeStopIndex;
            castleFrameOut.activeDissolve = effectiveDissolve;
            castleFrameOut.activePhase = state.activePhase;
            castleFrameOut.activeDepthProgress = effectiveDepth;
            castleFrameOut.currentSectionId = state.currentSectionId;
            castleFrameOut.isInSectionJump = state.isInSectionJump;
            castleFrameOut.jumpFromSection = state.jumpFromSection;
            castleFrameOut.jumpToSection = state.jumpToSection;
            castleFrameOut.jumpProgress = state.jumpProgress;
            onCastleFrame(castleFrameOut);
          }
        }

        renderer.render(scene, camera);
        if (!didEmitFirstFrame) {
          didEmitFirstFrame = true;
          if (onFirstFrame) onFirstFrame();
        }

        if (devStats) {
          devStats.dpr = fpsWatchdog.getCurrentDpr();
          devStats.mode = sceneMode;
          devStats.drawCalls = renderer.info.render.calls;
          devStats.triangles = renderer.info.render.triangles;
          devStats.geometries = renderer.info.memory.geometries;
          devStats.textures = renderer.info.memory.textures;
        }
      }

      if (document.hidden) {
        isPaused = true;
      } else {
        animate();
      }

      function safeDisposeTex(tex) {
        if (!tex) return;
        try {
          tex.dispose();
        } catch {
          // ignore
        }
      }

      function setExploreMode(enabled) {
        const next = Boolean(enabled);
        if (next === exploreMode) return;
        exploreMode = next;
        if (castle && typeof castle.setExploreMode === 'function') {
          castle.setExploreMode(exploreMode);
        }
        if (applyBtnMatFront) {
          applyBtnMatFront.uniforms.uMap.value = getActiveBtnTex(isHoveringApply);
        }
        updateStationLayout();
      }

      function setInteractionLocked(locked) {
        interactionLocked = Boolean(locked);
        if (interactionLocked) {
          pointerDirty = false;
          if (isHoveringApply || isHoveringStation) {
            isHoveringApply = false;
            isHoveringStation = false;
            if (applyBtnMatFront) {
              applyBtnMatFront.uniforms.uMap.value = getActiveBtnTex(false);
            }
            setBodyCursor('default');
          }
        }
      }

      return {
        applyTheme,
        setPetals,
        setFormFocused,
        setExploreMode,
        setInteractionLocked,
        enterCastle,
        exitCastle,
        scrollToProgress,
        syncScrollNow: (snap = false) => {
          cachedMaxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
          syncScrollTarget(snap);
        },
        dispose() {
          isDisposedRef.current = true;
          cancelAutoScroll();
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          }
          if (resizeTimerId) {
            window.clearTimeout(resizeTimerId);
            resizeTimerId = 0;
          }
          if (canvasResizeObserver) {
            canvasResizeObserver.disconnect();
            canvasResizeObserver = null;
          }
          if (castleIdleHandle !== null) {
            if (castleIdleIsRic && typeof window.cancelIdleCallback === 'function') {
              window.cancelIdleCallback(castleIdleHandle);
            } else {
              window.clearTimeout(castleIdleHandle);
            }
            castleIdleHandle = null;
          }

          window.removeEventListener('scroll', handleWindowScroll);
          window.removeEventListener('resize', handleCanvasOrWindowResize);
          window.removeEventListener('wheel', cancelAutoScroll);
          window.removeEventListener('touchstart', cancelAutoScroll);
          window.removeEventListener('keydown', handleKeyCancelAutoScroll);
          window.removeEventListener('pointermove', handlePointerMove);
          window.removeEventListener('pointerdown', handlePointerDown);
          window.removeEventListener('pointerup', handlePointerUp);
          window.removeEventListener('click', tryTriggerInteraction);
          document.removeEventListener('visibilitychange', handleVisibilityChange);
          canvas.removeEventListener('webglcontextlost', handleContextLost);
          canvas.removeEventListener('webglcontextrestored', handleContextRestored);
          setBodyCursor('default');

          disposeSceneTree(scene);
          unbatchedArchMats.forEach((m) => {
            try {
              m.dispose();
            } catch {
              // ignore
            }
          });
          unbatchedArchMats.clear();
          try {
            batchedArchMatFront.dispose();
            batchedArchMatDouble.dispose();
          } catch {
            // ignore
          }

          // Dispose any unattached lazy/swapped textures (day or night variants)
          safeDisposeTex(winTexRiso);
          safeDisposeTex(winTexShojiDay);
          safeDisposeTex(_winTexNightOff);
          if (_winTexNightLitPalettes) {
            for (let i = 0; i < _winTexNightLitPalettes.length; i++) {
              safeDisposeTex(_winTexNightLitPalettes[i]);
            }
          }
          safeDisposeTex(vendTexDay);
          safeDisposeTex(_vendTexNight);
          for (let i = 0; i < themedSignMats.length; i++) {
            safeDisposeTex(themedSignMats[i].dayTex);
            safeDisposeTex(themedSignMats[i].nightTex);
          }
          for (let i = 0; i < stations.length; i++) {
            if (stations[i].disposeTextures) stations[i].disposeTextures();
          }
          safeDisposeTex(applyBtnTexNormal);
          safeDisposeTex(applyBtnTexHover);
          safeDisposeTex(exploreBtnTexNormal);
          safeDisposeTex(exploreBtnTexHover);
          safeDisposeTex(dummySolidTex);

          if (castle && typeof castle.dispose === 'function') {
            castle.dispose();
          }

          if (devStats && typeof window !== 'undefined' && window.__sceneStats === devStats) {
            delete window.__sceneStats;
          }

          renderer.dispose();
        }
      };
    }
