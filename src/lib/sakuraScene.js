// Auto-exported 3D Manga Sakura Street Three.js Engine
// Camera-locked 45-degree screen-space halftones, Riso (Day) + Night themes, responsive framing
export function initSakuraScene(THREE, canvas, callbacks = {}) {
      const { onProgress, onApplyClick } = callbacks;
      let isDisposed = false;
      let rafId = 0;

      // 1. THEME PALETTES: RISO (DAY) & NIGHT
      const THEMES = {
        day: {
          name: 'day',
          isNight: false,
          skyTop: new THREE.Color(0xe9d6ba),
          skyBottom: new THREE.Color(0xf6efe2),
          skyDot: new THREE.Color(0xb89c78),
          fogHex: 0xf4ebdc,
          inkHex: 0x1b2248,
          inkColor: new THREE.Color(0x1b2248),
          ambientTint: new THREE.Color(1.02, 0.98, 0.92),
          shadowTint: new THREE.Color(0x1b2248),
          sunDir: new THREE.Vector3(0.45, 0.85, 0.42).normalize(),
          roadBase: new THREE.Color(0xe6dbc8),
          roadLineHex: 0xfffbf2,
          roadDashHex: 0xfbf4e6,
          curbHex: 0xf2e8d7,
          groundHex: 0xf3eadb,
          sakuraHighlight: new THREE.Color(0xffd0e8),
          sakuraMid: new THREE.Color(0xf592c6),
          sakuraShadow: new THREE.Color(0xd45b9d),
          sakuraEdgeHex: 0x3b1b42,
          airPetalHex: 0xffa8db,
          fallenPetalHexes: [0xffd0e8, 0xf592c6, 0xd45b9d],
          lampLensOffHex: 0xe3dac9,
          lampLensOnHex: 0xffe49e,
          catEyeHex: 0x1b2248
        },
        night: {
          name: 'night',
          isNight: true,
          skyTop: new THREE.Color(0x090d1e),
          skyBottom: new THREE.Color(0x192342),
          skyDot: new THREE.Color(0x283663),
          fogHex: 0x141c38,
          inkHex: 0x060812,
          inkColor: new THREE.Color(0x060812),
          ambientTint: new THREE.Color(0.32, 0.39, 0.58),
          shadowTint: new THREE.Color(0x070a18),
          sunDir: new THREE.Vector3(0.28, 0.78, -0.56).normalize(),
          roadBase: new THREE.Color(0x212842),
          roadLineHex: 0x8996ba,
          roadDashHex: 0x7683a8,
          curbHex: 0x2c3452,
          groundHex: 0x181f36,
          sakuraHighlight: new THREE.Color(0xdfa7cf),
          sakuraMid: new THREE.Color(0xa66fa3),
          sakuraShadow: new THREE.Color(0x523466),
          sakuraEdgeHex: 0x150d26,
          airPetalHex: 0xe8b5df,
          fallenPetalHexes: [0xc48fb8, 0x996494, 0x6b4375],
          lampLensOffHex: 0xe3dac9,
          lampLensOnHex: 0xffe49e,
          catEyeHex: 0xffe082
        }
      };

      let activeThemeName = 'day';

      const sharedUniforms = {
        uLightDir: { value: THEMES.day.sunDir.clone() },
        uInkColor: { value: THEMES.day.inkColor.clone() },
        uAmbientTint: { value: THEMES.day.ambientTint.clone() },
        uShadowTint: { value: THEMES.day.shadowTint.clone() },
        uFogColor: { value: new THREE.Color(THEMES.day.fogHex) },
        uFogDensity: { value: 0.0128 },
        uNightFactor: { value: 0.0 },
        uTime: { value: 0.0 }
      };

      // 2. RENDERER (ZERO SHADOW MAPS), SCENE & FIXED-ROTATION CAMERA
      const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: 'high-performance'
      });
      renderer.shadowMap.enabled = false;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(THEMES.day.fogHex);
      scene.fog = new THREE.FogExp2(THEMES.day.fogHex, sharedUniforms.uFogDensity.value);

      const camera = new THREE.PerspectiveCamera(46, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 220);
      const CAM_Z_START = 56.0;
      const CAM_Z_END = -43.5;
      camera.position.set(0, 2.75, CAM_Z_START);
      camera.rotation.set(-0.025, 0, 0);

      // 3. SKY DOME, TWINKLING STARS & STYLIZED MANGA MOON (CAMERA-LOCKED HALFTONES)
      const skyUniforms = {
        uSkyTop: { value: THEMES.day.skyTop.clone() },
        uSkyBottom: { value: THEMES.day.skyBottom.clone() },
        uSkyDot: { value: THEMES.day.skyDot.clone() },
        uNightFactor: sharedUniforms.uNightFactor
      };

      const skyMat = new THREE.ShaderMaterial({
        uniforms: skyUniforms,
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uSkyTop;
          uniform vec3 uSkyBottom;
          uniform vec3 uSkyDot;
          uniform float uNightFactor;
          varying vec3 vDir;

          void main() {
            float h = clamp(vDir.y * 1.45 + 0.08, 0.0, 1.0);
            vec3 col = mix(uSkyBottom, uSkyTop, pow(h, 0.72));

            // Camera-locked 45-degree screen-space halftone band in upper sky
            vec2 sc = gl_FragCoord.xy / 6.2;
            float c45 = 0.70710678;
            vec2 rot = vec2(sc.x * c45 - sc.y * c45, sc.x * c45 + sc.y * c45);
            float dist = length(fract(rot) - 0.5);

            float bandAmt = smoothstep(0.18, 0.85, h);
            float dotRadius = bandAmt * mix(0.24, 0.34, uNightFactor);
            float dotMask = step(dist, dotRadius);

            col = mix(col, uSkyDot, dotMask * mix(0.16, 0.28, uNightFactor));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false
      });

      const skyDome = new THREE.Mesh(new THREE.SphereGeometry(165, 32, 20), skyMat);
      skyDome.renderOrder = -10;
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
            gl_FragColor = vec4(1.0, 0.97, 0.88, core * vAlpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false
      });

      const starField = new THREE.Points(starGeo, starMat);
      starField.visible = false;
      starField.renderOrder = -8;
      scene.add(starField);

      // Stylized Manga Moon + Halftone Halo (Night only)
      const moonGroup = new THREE.Group();
      moonGroup.position.set(6.8, 17.5, -78.0);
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
            float ring1 = smoothstep(0.055, 0.0, abs(r - 0.52)) * 0.14;
            float ring2 = smoothstep(0.045, 0.0, abs(r - 0.78)) * 0.09;

            vec2 sc = gl_FragCoord.xy / 5.4;
            float c45 = 0.70710678;
            vec2 rot = vec2(sc.x * c45 - sc.y * c45, sc.x * c45 + sc.y * c45);
            float d = length(fract(rot) - 0.5);
            float dotMod = mix(0.68, 1.0, step(d, (1.0 - r) * 0.48));

            float alpha = (softGlow + ring1 + ring2) * dotMod;
            gl_FragColor = vec4(0.86, 0.91, 1.0, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false
      });
      const moonHalo = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), moonHaloMat);
      moonHalo.position.z = -0.3;
      moonHalo.renderOrder = -7;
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
            vec3 moonBright = vec3(1.0, 0.973, 0.882);
            vec3 moonMaria  = vec3(0.82, 0.80, 0.74);

            vec3 col = mix(moonBright, moonMaria, craterDot * 0.58 + maria * 0.14);
            float edge = smoothstep(0.95, 1.0, r);
            col = mix(col, vec3(0.92, 0.95, 1.0), edge * 0.4);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
        transparent: true,
        depthWrite: false,
        fog: false
      });
      const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(6.6, 48), moonDiscMat);
      moonDisc.renderOrder = -6;
      moonGroup.add(moonDisc);
      scene.add(moonGroup);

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
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform float uNightFactor;
        uniform float uHatchMode;
        uniform float uHatchScale;
        uniform float uDotScale;

        varying vec3 vWorldNormal;
        varying vec2 vUv;
        varying float vFogDepth;

        ${halftoneGLSL}

        void main() {
          vec3 N = normalize(vWorldNormal);
          float NdotL = dot(N, normalize(uLightDir));
          float light = clamp(NdotL * 0.52 + 0.54, 0.0, 1.0);

          vec3 litBase = uBaseColor * uAmbientTint;
          float shadowAmt = smoothstep(0.76, 0.16, light);
          float dotMask = screenHalftone(uDotScale, shadowAmt * 0.52);

          vec3 darkTone = mix(litBase, uShadowTint, mix(0.76, 0.86, uNightFactor));
          vec3 col = mix(litBase, darkTone, dotMask * 0.80);

          if (light < 0.26) {
            col = mix(col, uShadowTint, mix(0.40, 0.56, uNightFactor));
          }

          if (uHatchMode > 0.5 && uHatchMode < 1.5) {
            float vLine = abs(fract(vUv.x * uHatchScale) - 0.5);
            col = mix(col, uInkColor, smoothstep(0.08, 0.03, vLine) * 0.44);
          } else if (uHatchMode >= 1.5 && uHatchMode < 2.5) {
            float hLine = abs(fract(vUv.y * uHatchScale) - 0.5);
            col = mix(col, uInkColor, smoothstep(0.09, 0.035, hLine) * 0.54);
          } else if (uHatchMode >= 2.5) {
            float sLine = abs(fract(vUv.y * uHatchScale) - 0.5);
            col = mix(col, uInkColor, smoothstep(0.11, 0.04, sLine) * 0.66);
          }

          if (uNightFactor > 0.5) {
            float upRim = smoothstep(0.35, 0.95, N.y);
            col += vec3(0.07, 0.10, 0.18) * upRim * uNightFactor;
          }

          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `;

      const roadFrag = `
        uniform vec3 uRoadBase;
        uniform vec3 uInkColor;
        uniform vec3 uFogColor;
        uniform float uFogDensity;

        varying vec2 vUv;
        varying float vFogDepth;

        ${halftoneGLSL}

        void main() {
          float microDot = screenHalftone(6.0, 0.18);
          float edgeShade = smoothstep(0.36, 0.50, abs(vUv.x - 0.5));
          vec3 col = mix(uRoadBase, mix(uRoadBase, uInkColor, 0.22), microDot * 0.16 + edgeShade * 0.12);

          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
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
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform float uNightFactor;

        varying vec3 vWorldNormal;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        varying float vFogDepth;

        ${halftoneGLSL}

        void main() {
          vec3 N = normalize(vWorldNormal);
          float NdotL = dot(N, normalize(uLightDir));
          float light = clamp(NdotL * 0.55 + 0.50, 0.0, 1.0);

          vec3 col;
          if (light > 0.64) {
            col = uHighlightColor;
          } else if (light > 0.36) {
            float midDot = screenHalftone(5.2, 0.25);
            col = mix(uMidColor, uShadowColor, midDot * 0.48);
          } else {
            float shDot = screenHalftone(5.2, 0.38);
            vec3 darkRose = mix(uShadowColor, uInkColor, 0.44);
            col = mix(uShadowColor, darkRose, shDot * 0.78);
          }

          float ndotv = clamp(dot(normalize(vViewNormal), normalize(vViewDir)), 0.0, 1.0);
          float rim = 1.0 - smoothstep(0.14, 0.28, ndotv);
          if (uNightFactor > 0.5) {
            col = mix(col, vec3(0.95, 0.80, 0.96), rim * 0.32);
          } else {
            col = mix(col, uInkColor, rim * 0.68);
          }

          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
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

        varying vec2 vUv;

        void main() {
          if (uDissolve >= 0.995) discard;
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.02) discard;

          float finalAlpha = tex.a * uOpacityMult;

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

          gl_FragColor = vec4(tex.rgb, finalAlpha);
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

            float alpha = vertFade * edgeSoft * 0.24 * dither;
            vec3 warmCol = mix(vec3(1.0, 0.78, 0.42), vec3(1.0, 0.94, 0.74), vUv.y);
            gl_FragColor = vec4(warmCol, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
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
            vec3 col = mix(vec3(1.0, 0.74, 0.36), vec3(1.0, 0.92, 0.68), falloff);
            gl_FragColor = vec4(col, falloff * 0.38 * dotMod);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });

      function makeSoftGlowMat(colorHex, maxAlpha = 0.36) {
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
          side: THREE.DoubleSide
        });
      }

      const matWarmWinGlow = makeSoftGlowMat(0xffc966, 0.32);
      const matLanternGlow = makeSoftGlowMat(0xffae42, 0.52);
      const matVendingGlow = makeSoftGlowMat(0x9eeeff, 0.38);

      function makeArchMat(baseHex, hatchMode = 0, hatchScale = 18, dotScale = 5.4) {
        return new THREE.ShaderMaterial({
          uniforms: {
            uBaseColor: { value: new THREE.Color(baseHex) },
            uInkColor: sharedUniforms.uInkColor,
            uAmbientTint: sharedUniforms.uAmbientTint,
            uShadowTint: sharedUniforms.uShadowTint,
            uLightDir: sharedUniforms.uLightDir,
            uFogColor: sharedUniforms.uFogColor,
            uFogDensity: sharedUniforms.uFogDensity,
            uNightFactor: sharedUniforms.uNightFactor,
            uHatchMode: { value: hatchMode },
            uHatchScale: { value: hatchScale },
            uDotScale: { value: dotScale }
          },
          vertexShader: commonVert,
          fragmentShader: archFrag
        });
      }

      const matPlaster = makeArchMat(0xefece4, 0, 1, 5.4);
      const matClapboard = makeArchMat(0xe8e4da, 2, 18, 5.2);
      const matCorrugated = makeArchMat(0xd5d3cc, 1, 22, 5.0);
      const matCorrugatedDark = makeArchMat(0x9b9994, 1, 24, 4.8);
      const matShutter = makeArchMat(0xc8c6bf, 3, 24, 5.0);
      const matRoof = makeArchMat(0x3a3a44, 2, 14, 4.6);
      const matWood = makeArchMat(0x82776c, 1, 14, 5.0);
      const matStone = makeArchMat(0xcac6bc, 0, 1, 5.4);
      const matBark = makeArchMat(0x2a2424, 0, 1, 4.8);
      const matPole = makeArchMat(0xdedbd2, 0, 1, 5.2);
      const matMetalArm = makeArchMat(0x7c8088, 0, 1, 5.4);

      const sakuraMat = new THREE.ShaderMaterial({
        uniforms: {
          uHighlightColor: { value: THEMES.day.sakuraHighlight.clone() },
          uMidColor: { value: THEMES.day.sakuraMid.clone() },
          uShadowColor: { value: THEMES.day.sakuraShadow.clone() },
          uInkColor: sharedUniforms.uInkColor,
          uLightDir: sharedUniforms.uLightDir,
          uFogColor: sharedUniforms.uFogColor,
          uFogDensity: sharedUniforms.uFogDensity,
          uNightFactor: sharedUniforms.uNightFactor
        },
        vertexShader: commonVert,
        fragmentShader: sakuraLowPolyFrag
      });

      const roadMat = new THREE.ShaderMaterial({
        uniforms: {
          uRoadBase: { value: THEMES.day.roadBase.clone() },
          uInkColor: sharedUniforms.uInkColor,
          uFogColor: sharedUniforms.uFogColor,
          uFogDensity: sharedUniforms.uFogDensity
        },
        vertexShader: commonVert,
        fragmentShader: roadFrag
      });

      const matPaperGround = new THREE.MeshBasicMaterial({ color: THEMES.day.groundHex });
      const matCleanCurb = new THREE.MeshBasicMaterial({ color: THEMES.day.curbHex });
      const whiteLineMat = new THREE.MeshBasicMaterial({ color: THEMES.day.roadLineHex });
      const centerDashMat = new THREE.MeshBasicMaterial({ color: THEMES.day.roadDashHex });
      const edgeInkMat = new THREE.LineBasicMaterial({ color: THEMES.day.inkHex });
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
      const catEyeMat = new THREE.MeshBasicMaterial({ color: THEMES.day.catEyeHex });

      function addEdges(mesh, angle = 24, mat = edgeInkMat) {
        const edges = new THREE.EdgesGeometry(mesh.geometry, angle);
        mesh.add(new THREE.LineSegments(edges, mat));
        return mesh;
      }

      const windowEntries = [];
      const lanternMats = [];
      const vendingMats = [];
      const lampLensMats = [];
      const nightOnlyMeshes = [];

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

      // 5. CLEAN UNLIT ROAD & SIDEWALKS
      const baseGround = new THREE.Mesh(new THREE.PlaneGeometry(190, 210), matPaperGround);
      baseGround.rotation.x = -Math.PI / 2;
      baseGround.position.set(0, -0.02, 0);
      world.add(baseGround);

      const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 127), roadMat);
      roadMesh.rotation.x = -Math.PI / 2;
      roadMesh.position.set(0, 0.01, 1.5);
      world.add(roadMesh);

      [-3.65, 3.65].forEach((lx) => {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 124), whiteLineMat);
        line.rotation.x = -Math.PI / 2;
        line.position.set(lx, 0.016, 1.5);
        world.add(line);
      });

      for (let z = 58; z >= -41; z -= 6.5) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 2.7), centerDashMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(0, 0.016, z);
        world.add(dash);
      }

      for (let cx = -2.9; cx <= 2.95; cx += 0.84) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 2.45), whiteLineMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(cx, 0.017, -46.8);
        world.add(stripe);
      }

      [-4.8, 4.8].forEach((sx) => {
        const sidewalk = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.14, 127), matCleanCurb), 30);
        sidewalk.position.set(sx, 0.07, 1.5);
        world.add(sidewalk);
      });

      // 6. MULTI-PANE HOUSE WINDOWS, PORCH LANTERNS & VENDING MACHINES
      function createWindowCanvasTex(mode, warmHex = '#ffd17a') {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 128;
        const ctx = c.getContext('2d');

        if (mode === 'riso') {
          const grad = ctx.createLinearGradient(0, 0, 128, 128);
          grad.addColorStop(0, '#8d9cb5');
          grad.addColorStop(1, '#687694');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, 128, 128);

          ctx.strokeStyle = 'rgba(255, 248, 232, 0.65)';
          ctx.lineWidth = 10;
          ctx.beginPath();
          ctx.moveTo(14, 96); ctx.lineTo(96, 14);
          ctx.moveTo(46, 118); ctx.lineTo(118, 46);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(27, 34, 72, 0.35)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(22, 108); ctx.lineTo(108, 22);
          ctx.stroke();
        } else if (mode === 'nightLit') {
          const grad = ctx.createRadialGradient(64, 58, 10, 64, 64, 88);
          grad.addColorStop(0, '#fff7d6');
          grad.addColorStop(0.55, warmHex);
          grad.addColorStop(1, '#e89b3c');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, 128, 128);
        } else {
          ctx.fillStyle = '#111830';
          ctx.fillRect(0, 0, 128, 128);
          ctx.strokeStyle = 'rgba(130, 155, 210, 0.16)';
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
      const winTexNightOff = createWindowCanvasTex('nightOff');
      const winTexNightLitPalettes = [
        createWindowCanvasTex('nightLit', '#ffd17a'),
        createWindowCanvasTex('nightLit', '#ffb85c'),
        createWindowCanvasTex('nightLit', '#fff0c2')
      ];

      function createVendingTex(isNight) {
        const c = document.createElement('canvas');
        c.width = 128;
        c.height = 192;
        const ctx = c.getContext('2d');
        ctx.fillStyle = isNight ? '#dff9ff' : '#f2eadc';
        ctx.fillRect(0, 0, 128, 192);
        const rowColors = isNight
          ? ['#ff6fa5', '#55d8ff', '#ffd166', '#8aff9e']
          : ['#d48ca8', '#7fa8be', '#d4b878', '#8eb596'];
        for (let r = 0; r < 3; r++) {
          const y = 16 + r * 54;
          ctx.fillStyle = isNight ? '#1b2744' : '#1b2248';
          ctx.fillRect(8, y + 36, 112, 8);
          for (let k = 0; k < 5; k++) {
            ctx.fillStyle = rowColors[(r + k) % rowColors.length];
            ctx.fillRect(14 + k * 21, y + 6, 14, 28);
            ctx.strokeStyle = '#1b2248';
            ctx.lineWidth = 2;
            ctx.strokeRect(14 + k * 21, y + 6, 14, 28);
          }
        }
        ctx.strokeStyle = '#1b2248';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, 122, 186);
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      }

      const vendTexDay = createVendingTex(false);
      const vendTexNight = createVendingTex(true);

      let windowCounter = 0;
      function addMultiPaneWindow(parent, { x, y, z, w, h, axis = 'x', dir = 1, forceLit = null }) {
        const idx = windowCounter++;
        const isLitAtNight = forceLit !== null ? forceLit : ((idx * 7 + 3) % 10 < 7);
        const warmIdx = idx % winTexNightLitPalettes.length;

        const winGroup = new THREE.Group();
        winGroup.position.set(x, y, z);
        if (axis === 'x') {
          winGroup.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          winGroup.rotation.y = dir > 0 ? 0 : Math.PI;
        }

        const frame = addEdges(new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.12), matRoof));
        winGroup.add(frame);

        const glassMat = new THREE.MeshBasicMaterial({ map: winTexRiso });
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
        pane.position.z = 0.068;
        winGroup.add(pane);

        const barThick = 0.048;
        const barDepth = 0.04;
        const vBar = new THREE.Mesh(new THREE.BoxGeometry(barThick, h + 0.02, barDepth), solidInkMat);
        vBar.position.z = 0.088;
        winGroup.add(vBar);

        const hBar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, barThick, barDepth), solidInkMat);
        hBar.position.z = 0.088;
        winGroup.add(hBar);

        const sill = addEdges(new THREE.Mesh(new THREE.BoxGeometry(w + 0.28, 0.08, 0.22), matWood));
        sill.position.set(0, -h * 0.5 - 0.06, 0.06);
        winGroup.add(sill);

        if (isLitAtNight) {
          const glow = new THREE.Mesh(new THREE.PlaneGeometry(w * 2.1, h * 2.0), matWarmWinGlow);
          glow.position.z = 0.16;
          glow.visible = false;
          winGroup.add(glow);
          nightOnlyMeshes.push(glow);
        }

        windowEntries.push({
          mat: glassMat,
          isLitAtNight,
          nightLitTex: winTexNightLitPalettes[warmIdx]
        });

        parent.add(winGroup);
      }

      function addPorchLantern(parent, x, y, z) {
        const lg = new THREE.Group();
        lg.position.set(x, y, z);

        const cap = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.32), matRoof));
        cap.position.y = 0.22;
        lg.add(cap);

        const base = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.28), matRoof));
        base.position.y = -0.22;
        lg.add(base);

        const coreMat = new THREE.MeshBasicMaterial({ color: 0xeee4d2 });
        const core = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.38, 0.22), coreMat));
        lg.add(core);
        lanternMats.push(coreMat);

        const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 1.65), matLanternGlow);
        halo.position.z = 0.22;
        halo.visible = false;
        lg.add(halo);
        nightOnlyMeshes.push(halo);

        const haloSide = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 1.65), matLanternGlow);
        haloSide.rotation.y = Math.PI / 2;
        haloSide.visible = false;
        lg.add(haloSide);
        nightOnlyMeshes.push(haloSide);

        parent.add(lg);
      }

      // 7. EXPLICIT PARCEL ZONING: BUILDINGS + DESTINATION SHOP-HOUSE + BLACK CAT
      function createSideBuilding(zCenter, depth, side, variant) {
        const group = new THREE.Group();
        const width = 6.8 + (variant % 2) * 0.6;
        const height = 5.8 + (variant % 3) * 1.25;
        const xCenter = side * (5.85 + width * 0.5);
        group.position.set(xCenter, 0, zCenter);

        const wallMats = [matClapboard, matCorrugated, matPlaster, matCorrugatedDark];
        const wallMat = wallMats[variant % wallMats.length];

        const body = addEdges(new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMat));
        body.position.y = height * 0.5;
        group.add(body);

        const roofGeo = new THREE.ConeGeometry(Math.max(width, depth) * 0.75, 1.95, 4);
        roofGeo.rotateY(Math.PI / 4);
        const roof = addEdges(new THREE.Mesh(roofGeo, matRoof));
        roof.position.y = height + 0.94;
        roof.scale.set((width / Math.max(width, depth)) * 1.06, 1, (depth / Math.max(width, depth)) * 1.06);
        group.add(roof);

        const faceX = -side * (width * 0.5);
        const faceDir = -side;

        [-depth * 0.24, depth * 0.24].forEach((wz) => {
          addMultiPaneWindow(group, {
            x: faceX, y: height - 1.55, z: wz,
            w: 1.48, h: 1.18, axis: 'x', dir: faceDir
          });
        });

        if (variant % 3 === 0) {
          const shutter = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.55, 2.9), matShutter));
          shutter.position.set(faceX + faceDir * 0.06, 1.275, 0.2);
          group.add(shutter);

          const awning = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 3.25), matCorrugated));
          awning.position.set(faceX + faceDir * 0.44, 2.7, 0.2);
          awning.rotation.z = side * 0.22;
          group.add(awning);

          addPorchLantern(group, faceX + faceDir * 0.28, 2.35, -2.3);
        } else if (variant % 3 === 1) {
          const balcony = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.95, 3.6), matCorrugatedDark));
          balcony.position.set(faceX + faceDir * 0.36, 3.45, 0);
          group.add(balcony);

          addMultiPaneWindow(group, {
            x: faceX, y: 1.65, z: 1.6,
            w: 1.45, h: 1.25, axis: 'x', dir: faceDir
          });
          addPorchLantern(group, faceX + faceDir * 0.26, 2.25, -2.1);
        } else {
          const vmGroup = new THREE.Group();
          vmGroup.position.set(faceX + faceDir * 0.38, 0.14, 1.45);

          const vmBody = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.66, 1.92, 1.18), matPlaster));
          vmBody.position.y = 0.96;
          vmGroup.add(vmBody);

          const vmFrontMat = new THREE.MeshBasicMaterial({ map: vendTexDay });
          const vmScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 1.26), vmFrontMat);
          vmScreen.position.set(faceDir * 0.34, 1.16, 0);
          vmScreen.rotation.y = faceDir > 0 ? Math.PI / 2 : -Math.PI / 2;
          vmGroup.add(vmScreen);
          vendingMats.push({ mat: vmFrontMat });

          const vmGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.2), matVendingGlow);
          vmGlow.position.set(faceDir * 0.42, 1.16, 0);
          vmGlow.rotation.y = faceDir > 0 ? Math.PI / 2 : -Math.PI / 2;
          vmGlow.visible = false;
          vmGroup.add(vmGlow);
          nightOnlyMeshes.push(vmGlow);

          group.add(vmGroup);

          addMultiPaneWindow(group, {
            x: faceX, y: 1.75, z: -2.0,
            w: 1.35, h: 1.15, axis: 'x', dir: faceDir
          });
        }

        const ac = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.82), matPlaster));
        ac.position.set(faceX + faceDir * 0.22, 0.42, -depth * 0.36);
        group.add(ac);

        world.add(group);
        registerBox(group, buildingBoxes, 0.0);
      }

      const leftBuildings = [
        { z: 50.0,  depth: 10.0 },
        { z: 25.0,  depth: 10.0 },
        { z: 0.0,   depth: 10.0 },
        { z: -25.0, depth: 10.0 }
      ];
      const rightBuildings = [
        { z: 37.5,  depth: 10.0 },
        { z: 12.5,  depth: 10.0 },
        { z: -12.5, depth: 10.0 },
        { z: -37.5, depth: 10.0 }
      ];

      leftBuildings.forEach((b, i) => createSideBuilding(b.z, b.depth, -1, i));
      rightBuildings.forEach((b, i) => createSideBuilding(b.z, b.depth, 1, i + 2));

      function createDestinationShopHouse() {
        const shop = new THREE.Group();
        shop.position.set(0.6, 0, -56.6);

        const w = 7.6, h = 6.8, d = 6.8;
        const body = addEdges(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matCorrugatedDark));
        body.position.y = h * 0.5;
        shop.add(body);

        const roof = addEdges(new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 0.42, d + 0.8), matRoof));
        roof.position.set(0, h + 0.32, 0.1);
        roof.rotation.z = -0.11;
        shop.add(roof);

        const shutter = addEdges(new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.75, 0.16), matShutter));
        shutter.position.set(0.7, 1.375, d * 0.5 + 0.06);
        shop.add(shutter);

        const awning = addEdges(new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.16, 1.15), matCorrugated));
        awning.position.set(0.7, 2.95, d * 0.5 + 0.55);
        awning.rotation.x = 0.24;
        shop.add(awning);

        const signFrame = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.65, 0.12), matPlaster));
        signFrame.position.set(-2.35, 1.65, d * 0.5 + 0.06);
        shop.add(signFrame);

        addPorchLantern(shop, -1.45, 2.65, d * 0.5 + 0.34);

        addMultiPaneWindow(shop, {
          x: -1.65, y: 4.95, z: d * 0.5,
          w: 1.75, h: 1.35, axis: 'z', dir: 1, forceLit: true
        });
        addMultiPaneWindow(shop, {
          x: 1.65, y: 4.95, z: d * 0.5,
          w: 1.75, h: 1.35, axis: 'z', dir: 1, forceLit: true
        });

        const ac = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.58, 0.45), matPlaster));
        ac.position.set(3.0, 0.42, d * 0.5 + 0.24);
        shop.add(ac);

        world.add(shop);
        registerBox(shop, buildingBoxes, 0.0);

        const tallHouse = new THREE.Group();
        tallHouse.position.set(-7.6, 0, -56.2);
        const tw = 7.4, th = 8.8, td = 8.2;

        const tBody = addEdges(new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), matClapboard));
        tBody.position.y = th * 0.5;
        tallHouse.add(tBody);

        const tRoofGeo = new THREE.ConeGeometry(5.9, 2.6, 4);
        tRoofGeo.rotateY(Math.PI / 4);
        const tRoof = addEdges(new THREE.Mesh(tRoofGeo, matRoof));
        tRoof.position.y = th + 1.28;
        tRoof.scale.set(0.98, 1, 1.06);
        tallHouse.add(tRoof);

        addMultiPaneWindow(tallHouse, {
          x: 1.4, y: 6.4, z: td * 0.5,
          w: 1.8, h: 1.3, axis: 'z', dir: 1, forceLit: true
        });
        addMultiPaneWindow(tallHouse, {
          x: -1.5, y: 6.4, z: td * 0.5,
          w: 1.5, h: 1.3, axis: 'z', dir: 1, forceLit: false
        });
        addMultiPaneWindow(tallHouse, {
          x: 1.2, y: 2.5, z: td * 0.5,
          w: 1.7, h: 1.35, axis: 'z', dir: 1, forceLit: true
        });

        world.add(tallHouse);
        registerBox(tallHouse, buildingBoxes, 0.0);

        const cat = new THREE.Group();
        cat.position.set(-2.25, 0.02, -52.3);
        cat.rotation.y = 0.28;

        const catBody = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.56, 6), solidInkMat);
        catBody.position.y = 0.28;
        cat.add(catBody);

        const catHead = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), solidInkMat);
        catHead.position.set(0, 0.62, 0.04);
        cat.add(catHead);

        [-0.09, 0.09].forEach((ex) => {
          const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 4), solidInkMat);
          ear.position.set(ex, 0.78, 0.03);
          ear.rotation.z = -ex * 1.4;
          cat.add(ear);
        });

        [-0.055, 0.055].forEach((ex) => {
          const eye = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.028, 0.02), catEyeMat);
          eye.position.set(ex, 0.64, 0.195);
          cat.add(eye);
        });

        const tailCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.08, -0.18),
          new THREE.Vector3(0.22, 0.12, -0.26),
          new THREE.Vector3(0.32, 0.28, -0.14),
          new THREE.Vector3(0.26, 0.44, -0.05)
        ]);
        const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 10, 0.032, 5, false), solidInkMat);
        cat.add(tail);

        world.add(cat);
      }

      createDestinationShopHouse();

      // 8. UTILITY POLES (DENCHU), STREET LIGHTING & SAGGING POWER LINES
      const poleCoords = [];
      const poleZList = [51.0, 32.5, 14.0, -4.5, -23.0, -41.5];

      poleZList.forEach((z, idx) => {
        const side = idx % 2 === 0 ? 1 : -1;
        const x = side * 4.52;
        const h = 9.2;

        const poleGroup = new THREE.Group();
        poleGroup.position.set(x, 0, z);

        const pole = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, h, 8), matPole), 30);
        pole.position.y = h * 0.5;
        poleGroup.add(pole);

        obstacleBoxes.push(new THREE.Box3(
          new THREE.Vector3(x - 0.32, 0, z - 0.32),
          new THREE.Vector3(x + 0.32, 2.0, z + 0.32)
        ));

        [h - 0.72, h - 1.48].forEach((cy) => {
          const arm = addEdges(new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.08, 0.08), matRoof));
          arm.position.set(0, cy, 0);
          poleGroup.add(arm);

          [-0.68, -0.22, 0.22, 0.68].forEach((ix) => {
            const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.052, 0.14, 6), matPlaster);
            ins.position.set(ix, cy + 0.09, 0);
            poleGroup.add(ins);
          });
        });

        const trans = addEdges(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.74, 8), matPole), 30);
        trans.position.set(-side * 0.34, h - 2.38, 0.12);
        poleGroup.add(trans);

        const inDir = -side;
        const bracketCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 5.85, 0),
          new THREE.Vector3(inDir * 0.55, 6.22, 0),
          new THREE.Vector3(inDir * 1.25, 6.42, 0),
          new THREE.Vector3(inDir * 1.56, 6.38, 0)
        ]);
        const bracketMesh = addEdges(new THREE.Mesh(new THREE.TubeGeometry(bracketCurve, 12, 0.042, 6, false), matMetalArm), 32);
        poleGroup.add(bracketMesh);

        const strutCurve = new THREE.LineCurve3(
          new THREE.Vector3(0, 5.45, 0),
          new THREE.Vector3(inDir * 0.78, 6.26, 0)
        );
        poleGroup.add(new THREE.Mesh(new THREE.TubeGeometry(strutCurve, 4, 0.024, 5, false), matMetalArm));

        const lampLocalX = inDir * 1.62;
        const lampLocalY = 6.32;
        const hood = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.34), matRoof));
        hood.position.set(lampLocalX, lampLocalY + 0.06, 0);
        hood.rotation.z = inDir * -0.08;
        poleGroup.add(hood);

        const hoodCap = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.26), matMetalArm));
        hoodCap.position.set(lampLocalX - inDir * 0.06, lampLocalY + 0.15, 0);
        poleGroup.add(hoodCap);

        const lensMat = new THREE.MeshBasicMaterial({ color: THEMES.day.lampLensOffHex });
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.07, 0.26), lensMat);
        lens.position.set(lampLocalX, lampLocalY - 0.03, 0);
        poleGroup.add(lens);
        lampLensMats.push(lensMat);

        const coneHeight = lampLocalY - 0.04;
        const coneGeo = new THREE.CylinderGeometry(0.18, 2.85, coneHeight, 24, 1, true);
        const coneMesh = new THREE.Mesh(coneGeo, lightConeMat);
        coneMesh.position.set(lampLocalX, coneHeight * 0.5 + 0.02, 0);
        coneMesh.visible = false;
        coneMesh.renderOrder = 4;
        poleGroup.add(coneMesh);
        nightOnlyMeshes.push(coneMesh);

        const poolMesh = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 6.6), lightPoolMat);
        poolMesh.rotation.x = -Math.PI / 2;
        poolMesh.position.set(lampLocalX, 0.022, 0);
        poolMesh.visible = false;
        poolMesh.renderOrder = 3;
        poleGroup.add(poolMesh);
        nightOnlyMeshes.push(poolMesh);

        world.add(poleGroup);
        poleCoords.push(new THREE.Vector3(x, h - 0.72, z));
      });

      function addCable(p1, p2, sag = 0.75) {
        const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
        mid.y -= sag;
        const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
        world.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.018, 5, false), solidInkMat));
      }

      for (let i = 0; i < poleCoords.length - 1; i++) {
        const a = poleCoords[i];
        const b = poleCoords[i + 1];
        addCable(a.clone().add(new THREE.Vector3(-0.58, 0, 0)), b.clone().add(new THREE.Vector3(-0.58, 0, 0)), 0.76);
        addCable(a.clone().add(new THREE.Vector3(0.58, 0, 0)), b.clone().add(new THREE.Vector3(0.58, 0, 0)), 0.88);
        addCable(a.clone().add(new THREE.Vector3(0, -0.76, 0)), b.clone().add(new THREE.Vector3(0, -0.76, 0)), 0.68);
      }

      // 9. SEAMLESS LOW-POLY SAKURA TREES + STRICTLY BOUNDED COURTYARD MULCH
      function createLowPolyCanopyGeo(type, seed) {
        const baseGeo = type === 'dodeca'
          ? new THREE.DodecahedronGeometry(1, 0)
          : new THREE.IcosahedronGeometry(1, 1);

        const pos = baseGeo.attributes.position;
        const v = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i);
          const hash = Math.sin(v.x * 12.9898 + v.y * 78.233 + v.z * 37.719 + seed) * 43758.5453;
          const n = (hash - Math.floor(hash)) * 2 - 1;
          v.multiplyScalar(1 + n * 0.068);
          pos.setXYZ(i, v.x, v.y, v.z);
        }

        const flatGeo = baseGeo.toNonIndexed();
        flatGeo.computeVertexNormals();
        baseGeo.dispose();
        return flatGeo;
      }

      const lowPolyCanopyGeos = [
        createLowPolyCanopyGeo('ico', 1.1),
        createLowPolyCanopyGeo('dodeca', 2.7),
        createLowPolyCanopyGeo('ico', 4.3),
        createLowPolyCanopyGeo('dodeca', 6.9)
      ];

      function createContinuousLimbGeometry(points, rStart, rEnd, radialSegments = 6, rootFlare = false) {
        const nPts = points.length;
        const radii = [];
        for (let i = 0; i < nPts; i++) {
          const u = i / Math.max(1, nPts - 1);
          let r = rStart + (rEnd - rStart) * Math.pow(u, 0.85);
          if (rootFlare && i === 0) r *= 1.18;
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
          for (let s = 0; s < radialSegments; s++) {
            const theta = (s / radialSegments) * Math.PI * 2;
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

      function createContinuousLimbMesh(points, rStart, rEnd, radialSegments = 6, rootFlare = false) {
        const geo = createContinuousLimbGeometry(points, rStart, rEnd, radialSegments, rootFlare);
        const mesh = new THREE.Mesh(geo, matBark);
        mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 28), barkEdgeMat));
        return mesh;
      }

      function sphereHitsBoxes(center, radius, boxList, extraMargin = 0.0) {
        const expanded = new THREE.Box3();
        const sphere = new THREE.Sphere(center, radius);
        for (let i = 0; i < boxList.length; i++) {
          expanded.copy(boxList[i]).expandByScalar(extraMargin);
          if (expanded.intersectsSphere(sphere)) return true;
        }
        return false;
      }

      function boxHitsBoxes(testBox, boxList, extraMargin = 0.0) {
        const expanded = new THREE.Box3();
        for (let i = 0; i < boxList.length; i++) {
          expanded.copy(boxList[i]).expandByScalar(extraMargin);
          if (expanded.intersectsBox(testBox)) return true;
        }
        return false;
      }

      function resolveSafeBranchOrCanopyPos(worldPos, radius, side) {
        const candidate = worldPos.clone();
        for (let step = 0; step < 7; step++) {
          if (!sphereHitsBoxes(candidate, radius, buildingBoxes, 0.75)) {
            return candidate;
          }
          candidate.x -= side * 0.5;
        }
        return null;
      }

      function createPetalMulchMound(rx, ry, rz, seed) {
        const geo = new THREE.IcosahedronGeometry(1, 1);
        const pos = geo.attributes.position;
        const v = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i);
          if (v.y < 0) {
            v.y = 0;
          } else {
            const h = Math.sin(v.x * 19.3 + v.z * 31.7 + seed) * 43758.5453;
            const jitter = (h - Math.floor(h)) * 0.24;
            v.y = Math.pow(v.y, 0.78) * (0.85 + jitter);
          }
          v.x *= rx;
          v.y *= ry;
          v.z *= rz;
          pos.setXYZ(i, v.x, v.y, v.z);
        }
        const flatGeo = geo.toNonIndexed();
        flatGeo.computeVertexNormals();
        geo.dispose();
        const mesh = new THREE.Mesh(flatGeo, sakuraMat);
        mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(flatGeo, 34), sakuraEdgeMat));
        return mesh;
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

      const courtyardParcels = [
        { side: -1, zMin: 30.0,  zMax: 45.0 },
        { side: -1, zMin: 5.0,   zMax: 20.0 },
        { side: -1, zMin: -20.0, zMax: -5.0 },
        { side: -1, zMin: -45.0, zMax: -30.0 },
        { side: 1,  zMin: 42.5,  zMax: 57.5 },
        { side: 1,  zMin: 17.5,  zMax: 32.5 },
        { side: 1,  zMin: -7.5,  zMax: 7.5 },
        { side: 1,  zMin: -32.5, zMax: -17.5 },
        { side: 1,  zMin: -54.0, zMax: -42.5 }
      ];

      courtyardParcels.forEach((cp) => {
        const zCenter = (cp.zMin + cp.zMax) * 0.5;
        const spanLen = (cp.zMax - cp.zMin) - 0.3;
        const fenceX = cp.side * 5.68;

        const fenceGroup = new THREE.Group();
        fenceGroup.position.set(fenceX, 0, zCenter);

        const plinth = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, spanLen), matStone));
        plinth.position.y = 0.17;
        fenceGroup.add(plinth);

        const halfSpan = spanLen * 0.5 - 0.25;
        for (let s = -halfSpan; s <= halfSpan; s += 0.42) {
          const slat = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.24, 0.22), matWood));
          slat.position.set(0, 0.96, s);
          fenceGroup.add(slat);
        }

        const coping = addEdges(new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.12, spanLen), matRoof));
        coping.position.y = 1.62;
        fenceGroup.add(coping);

        world.add(fenceGroup);
        registerBox(fenceGroup, fenceBoxes, 0.0);
      });

      courtyardParcels.forEach((cp, seedIdx) => {
        const side = cp.side;
        const zCenter = (cp.zMin + cp.zMax) * 0.5;

        const absSafeMinX = 6.42;
        const absSafeMaxX = 10.6;
        const safeMinZ = cp.zMin + 0.72;
        const safeMaxZ = cp.zMax - 0.72;

        const rawMounds = [
          { absX: 7.75, dz: 0.0,  rx: 1.15, ry: 0.30, rz: 1.55 },
          { absX: 7.55, dz: -2.1, rx: 0.85, ry: 0.24, rz: 1.65 },
          { absX: 7.60, dz: 2.0,  rx: 0.88, ry: 0.25, rz: 1.60 },
          { absX: 8.65, dz: -0.7, rx: 1.05, ry: 0.22, rz: 1.45 },
          { absX: 7.35, dz: 0.7,  rx: 0.72, ry: 0.26, rz: 1.15 }
        ];

        rawMounds.forEach((m, mi) => {
          const rx = Math.min(m.rx, (absSafeMaxX - absSafeMinX) * 0.45);
          const rz = Math.min(m.rz, (safeMaxZ - safeMinZ) * 0.45);
          const clampedAbsX = Math.max(absSafeMinX + rx, Math.min(absSafeMaxX - rx, m.absX));
          const clampedZ = Math.max(safeMinZ + rz, Math.min(safeMaxZ - rz, zCenter + m.dz));
          const worldX = side * clampedAbsX;

          const testBox = new THREE.Box3(
            new THREE.Vector3(worldX - rx, 0.0, clampedZ - rz),
            new THREE.Vector3(worldX + rx, m.ry + 0.1, clampedZ + rz)
          );
          if (boxHitsBoxes(testBox, fenceBoxes, 0.25) || boxHitsBoxes(testBox, buildingBoxes, 0.25)) {
            return;
          }

          const mound = createPetalMulchMound(rx, m.ry, rz, seedIdx * 17 + mi * 5.3);
          mound.position.set(worldX, 0.01, clampedZ);
          world.add(mound);
        });

        const petalMinAbsX = 6.22;
        const petalMaxAbsX = 9.85;
        const petalMinZ = cp.zMin + 0.55;
        const petalMaxZ = cp.zMax - 0.55;

        for (let p = 0; p < 38; p++) {
          const h1 = Math.sin(seedIdx * 71 + p * 17.3) * 43758.5453;
          const r1 = h1 - Math.floor(h1);
          const h2 = Math.sin(seedIdx * 37 + p * 29.1) * 43758.5453;
          const r2 = h2 - Math.floor(h2);
          const h3 = Math.sin(seedIdx * 19 + p * 43.7) * 43758.5453;
          const r3 = h3 - Math.floor(h3);

          const wx = side * (petalMinAbsX + r1 * (petalMaxAbsX - petalMinAbsX));
          const wz = petalMinZ + r2 * (petalMaxZ - petalMinZ);
          const pt = new THREE.Vector3(wx, 0.03, wz);

          if (sphereHitsBoxes(pt, 0.35, fenceBoxes, 0.0) || sphereHitsBoxes(pt, 0.35, buildingBoxes, 0.0)) {
            continue;
          }

          const petal = new THREE.Mesh(fallenPetalGeo, fallenPetalMats[p % 3]);
          petal.rotation.set(-Math.PI / 2, 0, r3 * Math.PI * 2);
          petal.scale.setScalar(0.85 + r3 * 0.85);
          petal.position.set(wx, 0.025 + (p % 3) * 0.006, wz);
          world.add(petal);
        }

        const tree = new THREE.Group();
        tree.position.set(side * 7.65, 0, zCenter);

        function clampLocalPt(pt, margin = 0.42) {
          const wPos = pt.clone().add(tree.position);
          const safe = resolveSafeBranchOrCanopyPos(wPos, margin, side) || wPos;
          return safe.sub(tree.position);
        }

        function embedOrigin(parentPt, targetPt, dist = 0.18) {
          const dir = new THREE.Vector3().subVectors(targetPt, parentPt).normalize();
          return parentPt.clone().addScaledVector(dir, -dist);
        }

        const t0 = new THREE.Vector3(0, -0.05, 0);
        const t1 = new THREE.Vector3(-side * 0.14, 0.82, 0.06);
        const t2 = new THREE.Vector3(-side * 0.52, 1.92, 0.15);
        const t3 = new THREE.Vector3(-side * 1.25, 3.15, -0.05);
        const t4 = clampLocalPt(new THREE.Vector3(-side * 2.25, 4.35, 0.08), 0.4);
        const t5 = clampLocalPt(new THREE.Vector3(-side * 3.15, 5.25, 0.22), 0.4);

        const rBase = 0.48 + (seedIdx % 3) * 0.04;
        tree.add(createContinuousLimbMesh([t0, t1, t2, t3, t4, t5], rBase, 0.11, 7, true));

        const boughTips = [t5];

        const a1 = clampLocalPt(new THREE.Vector3(-side * 2.45, 3.92, 0.95), 0.4);
        const a2 = clampLocalPt(new THREE.Vector3(-side * 3.65, 4.55, 1.48), 0.4);
        tree.add(createContinuousLimbMesh([embedOrigin(t3, a1, 0.20), t3.clone().lerp(a1, 0.55), a1, a2], 0.24, 0.08, 6));
        const aFork = clampLocalPt(new THREE.Vector3(-side * 3.35, 5.05, 0.48), 0.4);
        tree.add(createContinuousLimbMesh([embedOrigin(a1, aFork, 0.17), a1.clone().lerp(aFork, 0.55), aFork], 0.14, 0.065, 5));
        boughTips.push(a2, aFork);

        const b1 = clampLocalPt(new THREE.Vector3(-side * 2.15, 4.22, -1.12), 0.4);
        const b2 = clampLocalPt(new THREE.Vector3(-side * 3.25, 4.98, -1.72), 0.4);
        tree.add(createContinuousLimbMesh([embedOrigin(t3, b1, 0.20), t3.clone().lerp(b1, 0.55), b1, b2], 0.23, 0.075, 6));
        const bFork = clampLocalPt(new THREE.Vector3(-side * 2.45, 5.52, -0.95), 0.4);
        tree.add(createContinuousLimbMesh([embedOrigin(b1, bFork, 0.17), b1.clone().lerp(bFork, 0.52), bFork], 0.13, 0.06, 5));
        boughTips.push(b2, bFork);

        const c1 = clampLocalPt(new THREE.Vector3(-side * 2.75, 5.32, 0.68), 0.4);
        const c2 = clampLocalPt(new THREE.Vector3(-side * 3.85, 5.88, 0.98), 0.4);
        tree.add(createContinuousLimbMesh([embedOrigin(t4, c1, 0.18), t4.clone().lerp(c1, 0.5), c1, c2], 0.19, 0.065, 6));
        const cFork = clampLocalPt(new THREE.Vector3(-side * 3.05, 6.25, -0.15), 0.4);
        tree.add(createContinuousLimbMesh([embedOrigin(c1, cFork, 0.16), cFork], 0.11, 0.055, 5));
        boughTips.push(c2, cFork);

        const d1 = clampLocalPt(new THREE.Vector3(-side * 1.05, 4.62, 0.85), 0.4);
        const d2 = clampLocalPt(new THREE.Vector3(-side * 1.45, 5.52, 1.25), 0.4);
        tree.add(createContinuousLimbMesh([embedOrigin(t4, d1, 0.18), d1, d2], 0.17, 0.065, 5));
        boughTips.push(d2);

        const clusterCount = 15;
        for (let i = 0; i < clusterCount; i++) {
          const tip = boughTips[i % boughTips.length];
          const r = 0.86 + ((i + seedIdx) % 4) * 0.21;
          const scaleY = 0.66 + ((i * 7 + seedIdx) % 5) * 0.05;
          const angle = (i / clusterCount) * Math.PI * 2 + seedIdx * 0.7;
          const spread = i < boughTips.length ? 0.16 : 0.48;

          const localPos = new THREE.Vector3(
            tip.x + Math.cos(angle) * spread,
            tip.y + 0.18 + ((i % 3) - 1) * 0.20,
            tip.z + Math.sin(angle) * spread
          );
          const worldPos = localPos.clone().add(tree.position);
          const safeWorldPos = resolveSafeBranchOrCanopyPos(worldPos, r * 1.15, side);
          if (!safeWorldPos) continue;

          const geo = lowPolyCanopyGeos[(seedIdx + i) % lowPolyCanopyGeos.length];
          const mesh = new THREE.Mesh(geo, sakuraMat);
          mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 32), sakuraEdgeMat));

          mesh.scale.set(r * 1.14, r * scaleY, r * 1.04);
          mesh.position.copy(safeWorldPos).sub(tree.position);
          mesh.rotation.set(((i * 1.3) % 0.6) - 0.3, angle, ((i * 0.9) % 0.5) - 0.25);
          tree.add(mesh);
        }

        world.add(tree);
      });

      // 10. TASTEFUL CLEAN ROAD PETALS
      const ROAD_PETAL_TARGET = 185;
      for (let i = 0; i < ROAD_PETAL_TARGET; i++) {
        const h1 = Math.sin(i * 91.7 + 13.4) * 43758.5453;
        const r1 = h1 - Math.floor(h1);
        const h2 = Math.sin(i * 47.3 + 81.9) * 43758.5453;
        const r2 = h2 - Math.floor(h2);
        const h3 = Math.sin(i * 133.1 + 29.7) * 43758.5453;
        const r3 = h3 - Math.floor(h3);

        let rx;
        if (r3 < 0.65) {
          const edgeSide = (i % 2 === 0) ? 1 : -1;
          rx = edgeSide * (2.25 + r1 * 1.45);
        } else {
          rx = (r1 - 0.5) * 6.8;
        }
        const rz = 54.0 - r2 * 103.0;
        const pt = new THREE.Vector3(rx, 0.02, rz);

        if (
          sphereHitsBoxes(pt, 0.35, fenceBoxes, 0.0) ||
          sphereHitsBoxes(pt, 0.35, buildingBoxes, 0.0) ||
          sphereHitsBoxes(pt, 0.35, obstacleBoxes, 0.0)
        ) {
          continue;
        }

        const pMesh = new THREE.Mesh(fallenPetalGeo, fallenPetalMats[i % 3]);
        pMesh.rotation.set(-Math.PI / 2, 0, (r1 + r2 + r3) * Math.PI * 2);
        pMesh.scale.setScalar(0.68 + r3 * 0.58);
        pMesh.position.set(rx, 0.018 + (i % 3) * 0.002, rz);
        world.add(pMesh);
      }

      // 11. TRUE 3D WORLD-SPACE STACKED TEXT STATIONS + 45° CAMERA-LOCKED HALFTONE DISSOLVE
      const rootStyles = getComputedStyle(document.documentElement);
      const displayFont = (rootStyles.getPropertyValue('--font-display') || '"Archivo Black", sans-serif').trim();
      const monoFont = (rootStyles.getPropertyValue('--font-mono') || '"Space Mono", monospace').trim();

      function createCanvasTex(w, h, drawFn) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        drawFn(ctx, w, h);
        const tex = new THREE.CanvasTexture(c);
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        tex.needsUpdate = true;
        return tex;
      }

      function makeHalftoneTextMat(tex, opacityMult = 1.0, dotSize = 5.8) {
        return new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: tex },
            uDissolve: { value: 0.0 },
            uDotSize: { value: dotSize },
            uOpacityMult: { value: opacityMult }
          },
          vertexShader: textHalftoneVert,
          fragmentShader: textHalftoneFrag,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide
        });
      }

      function drawBadge(ctx, x, y, text, bg, fg, borderCol) {
        ctx.font = `700 28px ${monoFont}`;
        const padX = 22;
        const bw = ctx.measureText(text).width + padX * 2;
        const bh = 50;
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

      function drawStation1(ctx, w, h, layer, isNight) {
        ctx.clearRect(0, 0, w, h);
        const cx = w / 2;
        const ink = isNight ? '#fff8eb' : '#1b2248';
        const outline = isNight ? '#090d1e' : '#fff9ee';
        const shadowCol = isNight ? '#070a18' : '#1b2248';
        const accentCol = isNight ? '#ff9ee5' : '#ff94de';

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
            ctx, cx, 118, '[ RECRUITING // TECH DIVISION ]',
            isNight ? '#131b38' : '#fff9ee',
            isNight ? '#ff9ee5' : '#1b2248',
            isNight ? '#fff8eb' : '#1b2248'
          );
        } else {
          ctx.fillStyle = fillCol;
          ctx.fillRect(cx - 285, 93, 570, 50);
        }

        ctx.font = `900 185px ${displayFont}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (layer === 'front') {
          ctx.lineWidth = 18;
          ctx.strokeStyle = outline;
          ctx.strokeText('anime club', cx, 295);
          ctx.fillStyle = ink;
          ctx.fillText('anime club', cx, 295);
        } else {
          ctx.fillStyle = fillCol;
          ctx.fillText('anime club', cx, 295);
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
        const borderCol = isNight ? '#fff8eb' : '#1b2248';
        const panelBg = isNight ? 'rgba(15, 22, 46, 0.96)' : 'rgba(255, 249, 238, 0.96)';

        if (layer !== 'front') {
          ctx.fillStyle = layer === 'accent' ? '#ff94de' : (isNight ? '#060814' : '#1b2248');
          ctx.fillRect(60, 55, w - 120, h - 110);
          return;
        }

        ctx.fillStyle = panelBg;
        ctx.fillRect(60, 55, w - 120, h - 110);
        ctx.lineWidth = 10;
        ctx.strokeStyle = borderCol;
        ctx.strokeRect(60, 55, w - 120, h - 110);

        ctx.font = `700 28px ${monoFont}`;
        ctx.fillStyle = isNight ? '#ff9ee5' : '#5c648a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('CHAPTER 01 // THE CRAFT', cx, 128);

        ctx.font = `900 84px ${displayFont}`;
        ctx.fillStyle = isNight ? '#fff8eb' : '#1b2248';
        ctx.fillText('WE BUILD THE WEB,', cx, 232);
        ctx.fillText('TOOLS & VISUALS', cx, 326);

        const badges = [
          { text: 'FRONTEND',   bg: isNight ? '#fff8eb' : '#1b2248', fg: isNight ? '#0e142b' : '#fff9ee', x: cx - 385 },
          { text: 'BACKEND',    bg: '#ff94de',                       fg: '#1b2248',                       x: cx - 135 },
          { text: '3D / WEBGL', bg: isNight ? '#fff8eb' : '#1b2248', fg: isNight ? '#0e142b' : '#fff9ee', x: cx + 135 },
          { text: 'DESIGN',     bg: isNight ? '#1b2750' : '#fff9ee', fg: isNight ? '#fff8eb' : '#1b2248', x: cx + 385 }
        ];
        badges.forEach((b) => drawBadge(ctx, b.x, 442, b.text, b.bg, b.fg, borderCol));
      }

      function drawStation3(ctx, w, h, layer, isNight) {
        ctx.clearRect(0, 0, w, h);
        const cx = w / 2;
        const borderCol = isNight ? '#fff8eb' : '#1b2248';
        const panelBg = isNight ? 'rgba(15, 22, 46, 0.96)' : 'rgba(255, 249, 238, 0.96)';

        if (layer !== 'front') {
          ctx.fillStyle = layer === 'accent' ? '#ff94de' : (isNight ? '#060814' : '#1b2248');
          ctx.fillRect(60, 70, w - 120, h - 140);
          return;
        }

        ctx.fillStyle = panelBg;
        ctx.fillRect(60, 70, w - 120, h - 140);
        ctx.lineWidth = 10;
        ctx.strokeStyle = borderCol;
        ctx.strokeRect(60, 70, w - 120, h - 140);

        ctx.font = `700 28px ${monoFont}`;
        ctx.fillStyle = isNight ? '#ff9ee5' : '#5c648a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('CHAPTER 02 // REAL IMPACT', cx, 148);

        ctx.font = `900 72px ${displayFont}`;
        ctx.fillStyle = isNight ? '#fff8eb' : '#1b2248';
        ctx.fillText('CODE · DESIGN', cx, 246);
        ctx.fillText('SYSTEMS · EVENTS', cx, 336);

        ctx.fillStyle = '#ff94de';
        ctx.fillRect(cx - 460, 396, 920, 48);
        ctx.lineWidth = 4;
        ctx.strokeStyle = borderCol;
        ctx.strokeRect(cx - 460, 396, 920, 48);

        ctx.font = `700 25px ${monoFont}`;
        ctx.fillStyle = '#1b2248';
        ctx.fillText('SHIP REAL CLUB SITES · TOOLS · INTERACTIVE EXPERIENCES', cx, 422);
      }

      function drawStation4Header(ctx, w, h, layer, isNight) {
        ctx.clearRect(0, 0, w, h);
        const cx = w / 2;
        const borderCol = isNight ? '#fff8eb' : '#1b2248';
        const panelBg = isNight ? 'rgba(15, 22, 46, 0.97)' : 'rgba(255, 249, 238, 0.97)';

        if (layer !== 'front') {
          ctx.fillStyle = layer === 'accent' ? '#ff94de' : (isNight ? '#060814' : '#1b2248');
          ctx.fillRect(55, 40, w - 110, h - 80);
          return;
        }

        ctx.fillStyle = panelBg;
        ctx.fillRect(55, 40, w - 110, h - 80);
        ctx.lineWidth = 10;
        ctx.strokeStyle = borderCol;
        ctx.strokeRect(55, 40, w - 110, h - 80);

        ctx.font = `700 28px ${monoFont}`;
        ctx.fillStyle = isNight ? '#ff9ee5' : '#5c648a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('END OF THE ALLEY // JOIN US', cx, 118);

        ctx.font = `900 76px ${displayFont}`;
        ctx.fillStyle = isNight ? '#fff8eb' : '#1b2248';
        ctx.fillText('READY TO JOIN', cx, 212);
        ctx.fillText('THE TECH TEAM?', cx, 298);
      }

      function drawApplyButtonFace(ctx, w, h, hovered = false) {
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = hovered ? '#ff73d4' : '#ff94de';
        ctx.fillRect(0, 0, w, h);

        ctx.lineWidth = 18;
        ctx.strokeStyle = '#1b2248';
        ctx.strokeRect(9, 9, w - 18, h - 18);

        ctx.font = `900 132px ${displayFont}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 16;
        ctx.strokeStyle = '#1b2248';
        ctx.strokeText('apply', w / 2, h / 2 + 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillText('apply', w / 2, h / 2 + 4);
      }

      const stations = [];
      let applyBtnGroup = null;
      let applyBtnHitMesh = null;
      let applyBtnMatFront = null;
      let applyBtnMatBack = null;
      let applyBtnTexNormal = null;
      let applyBtnTexHover = null;

      function createStackedStation({ z, y, width, height, texW, texH, drawFn, isDestination = false }) {
        const group = new THREE.Group();
        group.position.set(0, y, z);

        const geo = new THREE.PlaneGeometry(width, height);

        const dayFront = createCanvasTex(texW, texH, (c, w, h) => drawFn(c, w, h, 'front', false));
        const dayAccent = createCanvasTex(texW, texH, (c, w, h) => drawFn(c, w, h, 'accent', false));
        const dayShadow = createCanvasTex(texW, texH, (c, w, h) => drawFn(c, w, h, 'shadow', false));

        const nightFront = createCanvasTex(texW, texH, (c, w, h) => drawFn(c, w, h, 'front', true));
        const nightAccent = createCanvasTex(texW, texH, (c, w, h) => drawFn(c, w, h, 'accent', true));
        const nightShadow = createCanvasTex(texW, texH, (c, w, h) => drawFn(c, w, h, 'shadow', true));

        const matFront = makeHalftoneTextMat(dayFront, 1.0, 5.6);
        const matMid = makeHalftoneTextMat(dayAccent, 0.96, 6.0);
        const matBack = makeHalftoneTextMat(dayShadow, 0.92, 6.4);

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
          z,
          isDestination,
          materials: [matFront, matMid, matBack],
          texSets: {
            day: [dayFront, dayAccent, dayShadow],
            night: [nightFront, nightAccent, nightShadow]
          }
        };
      }

      function clamp(val, min, max) {
        return Math.min(max, Math.max(min, val));
      }

      // Responsive 3D Camera FOV & Station Text Scaling (Mobile Portrait -> Ultrawide Desktop)
      function updateResponsiveLayout() {
        const w = window.innerWidth;
        const h = Math.max(1, window.innerHeight);
        const aspect = w / h;

        const fov = aspect < 1.0 ? Math.min(62, 46 + (1.0 - aspect) * 28) : 46;
        camera.fov = fov;
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h);

        const vHalfRad = THREE.MathUtils.degToRad(fov * 0.5);
        const visibleWidthAt6 = 2 * 6.0 * Math.tan(vHalfRad) * aspect;
        const textScale = clamp(visibleWidthAt6 / 6.3, 0.44, 1.0);

        for (let i = 0; i < stations.length; i++) {
          const st = stations[i];
          st.group.scale.setScalar(textScale);
          if (st.isDestination) {
            st.group.position.y = 3.20 + 0.25 * textScale;
          }
        }

        if (applyBtnGroup) {
          const btnScale = clamp(textScale * 1.08, 0.50, 1.0);
          applyBtnGroup.scale.setScalar(btnScale);
          const s4Y = 3.20 + 0.25 * textScale;
          applyBtnGroup.position.y = s4Y - (1.025 * textScale + 0.56 * btnScale + 0.14);
        }
      }

      function syncStationTexturesForTheme(isNight) {
        const key = isNight ? 'night' : 'day';
        for (let i = 0; i < stations.length; i++) {
          const st = stations[i];
          const set = st.texSets[key];
          for (let k = 0; k < 3; k++) {
            st.materials[k].uniforms.uMap.value = set[k];
          }
        }
      }

      function buildAll3DStations() {
        if (isDisposed) return;

        stations.push(createStackedStation({
          z: 44.0, y: 2.95, width: 6.4, height: 2.9,
          texW: 1280, texH: 580, drawFn: drawStation1, isDestination: false
        }));

        stations.push(createStackedStation({
          z: 17.0, y: 2.90, width: 6.6, height: 2.95,
          texW: 1280, texH: 570, drawFn: drawStation2, isDestination: false
        }));

        stations.push(createStackedStation({
          z: -11.0, y: 2.90, width: 6.6, height: 2.85,
          texW: 1280, texH: 550, drawFn: drawStation3, isDestination: false
        }));

        const station4 = createStackedStation({
          z: -49.5, y: 3.45, width: 5.8, height: 2.05,
          texW: 1160, texH: 410, drawFn: drawStation4Header, isDestination: true
        });
        stations.push(station4);

        applyBtnTexNormal = createCanvasTex(680, 240, (c, w, h) => drawApplyButtonFace(c, w, h, false));
        applyBtnTexHover = createCanvasTex(680, 240, (c, w, h) => drawApplyButtonFace(c, w, h, true));
        const btnBackTex = createCanvasTex(680, 240, (c, w, h) => {
          c.fillStyle = '#1b2248';
          c.fillRect(0, 0, w, h);
        });

        applyBtnMatFront = makeHalftoneTextMat(applyBtnTexNormal, 1.0, 5.4);
        applyBtnMatBack = makeHalftoneTextMat(btnBackTex, 0.98, 5.8);

        applyBtnGroup = new THREE.Group();
        applyBtnGroup.position.set(0, 1.725, -49.32);

        const btnGeo = new THREE.PlaneGeometry(3.15, 1.12);
        const btnBackMesh = new THREE.Mesh(btnGeo, applyBtnMatBack);
        btnBackMesh.position.set(0.09, -0.09, -0.18);
        btnBackMesh.renderOrder = 13;

        applyBtnHitMesh = new THREE.Mesh(btnGeo, applyBtnMatFront);
        applyBtnHitMesh.renderOrder = 14;

        applyBtnGroup.add(btnBackMesh, applyBtnHitMesh);
        scene.add(applyBtnGroup);

        station4.materials.push(applyBtnMatFront, applyBtnMatBack);

        syncStationTexturesForTheme(THEMES[activeThemeName].isNight);
        updateResponsiveLayout();
      }

      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(buildAll3DStations);
      } else {
        buildAll3DStations();
      }

      // 12. 160 DRIFTING & TUMBLING 3D AIR SAKURA PETALS
      const AIR_PETAL_COUNT = 160;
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

      // 13. DESKTOP HOVER + MOBILE TOUCH TAP RAYCASTING FOR 3D "apply" BUTTON
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2(-99, -99);
      let isHoveringApply = false;
      let applyButtonInteractable = false;
      let touchStartX = 0;
      let touchStartY = 0;
      let lastTriggerTime = 0;

      function updatePointer(clientX, clientY) {
        const rect = canvas.getBoundingClientRect();
        pointer.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        pointer.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      }

      function handlePointerMove(e) {
        if (e.pointerType === 'touch') return;
        updatePointer(e.clientX, e.clientY);
        if (!applyBtnHitMesh || !applyButtonInteractable) {
          if (isHoveringApply) {
            isHoveringApply = false;
            document.body.style.cursor = 'default';
            if (applyBtnMatFront) applyBtnMatFront.uniforms.uMap.value = applyBtnTexNormal;
          }
          return;
        }

        raycaster.setFromCamera(pointer, camera);
        const hit = raycaster.intersectObject(applyBtnHitMesh, false).length > 0;
        if (hit !== isHoveringApply) {
          isHoveringApply = hit;
          document.body.style.cursor = hit ? 'pointer' : 'default';
          applyBtnMatFront.uniforms.uMap.value = hit ? applyBtnTexHover : applyBtnTexNormal;
        }
      }

      function handlePointerDown(e) {
        touchStartX = e.clientX;
        touchStartY = e.clientY;
      }

      function tryTriggerApply(e) {
        if (!applyBtnHitMesh || !applyButtonInteractable) return;
        if (e.target && e.target.closest && e.target.closest('button, a, #applyModal, header')) return;
        const now = performance.now();
        if (now - lastTriggerTime < 250) return;

        updatePointer(e.clientX, e.clientY);
        raycaster.setFromCamera(pointer, camera);
        if (raycaster.intersectObject(applyBtnHitMesh, false).length > 0) {
          lastTriggerTime = now;
          if (onApplyClick) onApplyClick();
        }
      }

      function handlePointerUp(e) {
        if (e.pointerType !== 'touch') return;
        const dist = Math.hypot(e.clientX - touchStartX, e.clientY - touchStartY);
        if (dist < 14) tryTriggerApply(e);
      }

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerdown', handlePointerDown);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('click', tryTriggerApply);

      // 14. THEME ENGINE (RISO DAY / NIGHT), PETALS & SCROLL SYNC
      let petalsEnabled = true;
      let targetProgress = 0;
      let currentProgress = 0;

      function applyTheme(name) {
        const t = THEMES[name];
        if (!t) return;
        activeThemeName = name;

        skyUniforms.uSkyTop.value.copy(t.skyTop);
        skyUniforms.uSkyBottom.value.copy(t.skyBottom);
        skyUniforms.uSkyDot.value.copy(t.skyDot);
        starField.visible = t.isNight;
        moonGroup.visible = t.isNight;

        scene.background.setHex(t.fogHex);
        scene.fog.color.setHex(t.fogHex);
        sharedUniforms.uFogColor.value.setHex(t.fogHex);
        sharedUniforms.uInkColor.value.copy(t.inkColor);
        sharedUniforms.uAmbientTint.value.copy(t.ambientTint);
        sharedUniforms.uShadowTint.value.copy(t.shadowTint);
        sharedUniforms.uLightDir.value.copy(t.sunDir);
        sharedUniforms.uNightFactor.value = t.isNight ? 1.0 : 0.0;

        roadMat.uniforms.uRoadBase.value.copy(t.roadBase);
        matPaperGround.color.setHex(t.groundHex);
        matCleanCurb.color.setHex(t.curbHex);
        whiteLineMat.color.setHex(t.roadLineHex);
        centerDashMat.color.setHex(t.roadDashHex);
        edgeInkMat.color.setHex(t.inkHex);
        barkEdgeMat.color.setHex(t.inkHex);
        solidInkMat.color.setHex(t.inkHex);
        catEyeMat.color.setHex(t.catEyeHex);

        sakuraMat.uniforms.uHighlightColor.value.copy(t.sakuraHighlight);
        sakuraMat.uniforms.uMidColor.value.copy(t.sakuraMid);
        sakuraMat.uniforms.uShadowColor.value.copy(t.sakuraShadow);
        sakuraEdgeMat.color.setHex(t.sakuraEdgeHex);
        airPetalMat.color.setHex(t.airPetalHex);
        fallenPetalMats.forEach((m, idx) => m.color.setHex(t.fallenPetalHexes[idx]));

        for (let i = 0; i < windowEntries.length; i++) {
          const w = windowEntries[i];
          w.mat.map = t.isNight ? (w.isLitAtNight ? w.nightLitTex : winTexNightOff) : winTexRiso;
          w.mat.needsUpdate = true;
        }

        const lanternHex = t.isNight ? 0xffd27a : 0xeee4d2;
        for (let i = 0; i < lanternMats.length; i++) {
          lanternMats[i].color.setHex(lanternHex);
        }

        const vTex = t.isNight ? vendTexNight : vendTexDay;
        for (let i = 0; i < vendingMats.length; i++) {
          vendingMats[i].mat.map = vTex;
          vendingMats[i].mat.needsUpdate = true;
        }

        const lensHex = t.isNight ? t.lampLensOnHex : t.lampLensOffHex;
        for (let i = 0; i < lampLensMats.length; i++) {
          lampLensMats[i].color.setHex(lensHex);
        }

        for (let i = 0; i < nightOnlyMeshes.length; i++) {
          nightOnlyMeshes[i].visible = t.isNight;
        }

        syncStationTexturesForTheme(t.isNight);
      }

      function setPetals(enabled) {
        petalsEnabled = enabled;
        airPetalMesh.visible = petalsEnabled;
      }

      function syncScrollTarget() {
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        targetProgress = clamp(window.scrollY / maxScroll, 0, 1);
      }

      window.addEventListener('scroll', syncScrollTarget, { passive: true });
      window.addEventListener('resize', updateResponsiveLayout);
      syncScrollTarget();
      updateResponsiveLayout();

      // 15. MAIN 60FPS ANIMATION LOOP
      const clock = new THREE.Clock();

      function animate() {
        if (isDisposed) return;
        rafId = requestAnimationFrame(animate);
        const t = clock.getElapsedTime();
        sharedUniforms.uTime.value = t;

        currentProgress += (targetProgress - currentProgress) * 0.085;
        const camZ = CAM_Z_START + (CAM_Z_END - CAM_Z_START) * currentProgress;
        camera.position.set(0, 2.75, camZ);
        camera.rotation.set(-0.025, 0, 0);

        skyDome.position.set(0, 0, camZ);
        starField.position.set(0, 0, camZ);
        moonGroup.position.set(6.8, 17.5, -78.0 + (camZ - CAM_Z_START) * 0.65);

        if (onProgress) onProgress(currentProgress);

        for (let i = 0; i < stations.length; i++) {
          const st = stations[i];
          const d = camZ - st.z;
          let dissolve = 0.0;
          let isVisible = true;

          if (st.isDestination) {
            dissolve = clamp((d - 8.5) / (18.0 - 8.5), 0.0, 1.0);
            isVisible = dissolve < 0.995;
            applyButtonInteractable = dissolve < 0.22;
          } else {
            if (d <= 0.3) {
              dissolve = 1.0;
              isVisible = false;
            } else {
              const farDissolve = i === 0 ? 0.0 : clamp((d - 16.5) / (26.0 - 16.5), 0.0, 1.0);
              const nearDissolve = clamp((11.0 - d) / (11.0 - 0.5), 0.0, 1.0);
              dissolve = Math.max(farDissolve, nearDissolve);
              isVisible = dissolve < 0.995;
            }
          }

          st.group.visible = isVisible;
          if (st.isDestination && applyBtnGroup) {
            applyBtnGroup.visible = isVisible;
          }

          for (let m = 0; m < st.materials.length; m++) {
            st.materials[m].uniforms.uDissolve.value = dissolve;
          }
        }

        if (applyBtnGroup) {
          const targetZ = isHoveringApply ? -49.02 : -49.32;
          applyBtnGroup.position.z += (targetZ - applyBtnGroup.position.z) * 0.18;
        }

        if (petalsEnabled) {
          for (let i = 0; i < AIR_PETAL_COUNT; i++) {
            const p = airPetalData[i];
            p.x += p.vx + Math.sin(t * 1.15 + p.phase) * 0.0038;
            p.y += p.vy;
            p.z += p.vz;
            p.rx += p.vrx;
            p.ry += p.vry;
            p.rz += p.vrz;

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

        renderer.render(scene, camera);
      }

      animate();

      return {
        applyTheme,
        setPetals,
        dispose() {
          isDisposed = true;
          cancelAnimationFrame(rafId);
          window.removeEventListener('scroll', syncScrollTarget);
          window.removeEventListener('resize', updateResponsiveLayout);
          window.removeEventListener('pointermove', handlePointerMove);
          window.removeEventListener('pointerdown', handlePointerDown);
          window.removeEventListener('pointerup', handlePointerUp);
          window.removeEventListener('click', tryTriggerApply);
          document.body.style.cursor = 'default';
          renderer.dispose();
        }
      };
    }
