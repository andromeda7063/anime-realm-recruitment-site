// Shared 3D performance engine: adaptive device tiering, FPS watchdog,
// spatial static geometry/edge merging, and full GPU resource disposal.
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Detects device capability tier automatically (no UI toggle required).
 * Returns safe rendering budgets for desktop and mobile GPUs.
 */
export function detectPerfTier() {
  if (typeof window === 'undefined') {
    return {
      tier: 'high',
      isMobile: false,
      reducedMotion: false,
      maxDpr: 2,
      minDpr: 1.0,
      antialias: true,
      maxAnisotropy: 4,
      petalCount: 190,
      emberCount: 240,
      fullVehicleEdges: true,
    };
  }

  const nav = window.navigator || {};
  const ua = nav.userAgent || '';
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const smallViewport = Math.min(window.innerWidth, window.innerHeight) <= 820;
  const isMobile = isMobileUA || (coarsePointer && smallViewport);
  const viewportArea = window.innerWidth * window.innerHeight;
  const isPhoneSized = isMobile && viewportArea <= 550000;

  const cores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 4;
  const mem = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 4;

  let tier = 'high';
  if (reducedMotion || (isMobile && (cores <= 4 || mem <= 3)) || cores <= 2 || mem <= 2) {
    tier = 'low';
  } else if (isMobile || cores <= 4 || mem <= 4) {
    tier = 'medium';
  }

  if (tier === 'low') {
    return {
      tier,
      isMobile,
      reducedMotion,
      maxDpr: isPhoneSized ? 1.5 : 1.25,
      minDpr: 1.0,
      antialias: false,
      maxAnisotropy: 2,
      petalCount: reducedMotion ? 40 : 60,
      emberCount: reducedMotion ? 45 : 70,
      fullVehicleEdges: false,
    };
  }

  if (tier === 'medium') {
    return {
      tier,
      isMobile,
      reducedMotion,
      maxDpr: 1.75,
      minDpr: 1.0,
      antialias: true,
      maxAnisotropy: isPhoneSized ? 2 : 4,
      petalCount: 110,
      emberCount: 130,
      fullVehicleEdges: false,
    };
  }

  return {
    tier: 'high',
    isMobile,
    reducedMotion,
    maxDpr: 2,
    minDpr: 1.0,
    antialias: true,
    maxAnisotropy: 4,
    petalCount: 190,
    emberCount: 240,
    fullVehicleEdges: true,
  };
}

/**
 * Runtime FPS watchdog: smoothly steps pixel ratio down if sustained frame times
 * drop below ~38fps for >1.5s, preventing stutter on weak/throttled GPUs.
 */
export function createFpsWatchdog(renderer, initialDpr, onDprChange, minDpr = 1.0) {
  let currentDpr = initialDpr;
  let emaDt = 1 / 60;
  let slowAccum = 0;
  let warmupFrames = 30;
  const MIN_DPR = Math.min(initialDpr, Math.max(1.0, minDpr));

  return {
    getCurrentDpr() {
      return currentDpr;
    },
    setBaseDpr(nextDpr) {
      currentDpr = Math.min(currentDpr, nextDpr);
    },
    reset() {
      emaDt = 1 / 60;
      slowAccum = 0;
      warmupFrames = 20;
    },
    tick(dt) {
      if (currentDpr <= MIN_DPR + 0.01) return;
      if (warmupFrames > 0) {
        warmupFrames--;
        return;
      }
      // Ignore single-frame spikes (e.g. tab switch or GC pause)
      const clampedDt = Math.min(0.08, Math.max(0.004, dt));
      emaDt = emaDt * 0.92 + clampedDt * 0.08;

      if (emaDt > 0.0265) {
        slowAccum += clampedDt;
        if (slowAccum >= 1.5) {
          const stepped = Math.max(MIN_DPR, Number((currentDpr - 0.25).toFixed(2)));
          if (stepped < currentDpr) {
            currentDpr = stepped;
            renderer.setPixelRatio(currentDpr);
            if (onDprChange) onDprChange(currentDpr);
          }
          slowAccum = 0;
          emaDt = 1 / 60;
          warmupFrames = 25;
        }
      } else {
        slowAccum = Math.max(0, slowAccum - clampedDt * 0.5);
      }
    },
  };
}

/**
 * Normalizes a non-indexed BufferGeometry so mergeGeometries never fails due to
 * attribute mismatch (missing normal/uv or stray custom attributes).
 */
function normalizeMeshGeoForMerge(THREE, rawGeo, matrixWorld, needUv, extraAttrs = []) {
  const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  const posAttr = g.getAttribute('position');
  if (!posAttr || posAttr.count === 0) {
    g.dispose();
    return null;
  }

  // Strip any extra attributes not shared across all geometries in the bucket
  const keep = { position: true, normal: true };
  if (needUv) keep.uv = true;
  for (let i = 0; i < extraAttrs.length; i++) {
    keep[extraAttrs[i]] = true;
  }
  for (const name of Object.keys(g.attributes)) {
    if (!keep[name]) g.deleteAttribute(name);
  }

  g.applyMatrix4(matrixWorld);

  // If mirrored transform inverted winding, flip triangle order so normals & culling stay valid
  if (matrixWorld.determinant() < 0) {
    for (const name of Object.keys(g.attributes)) {
      if (name === 'normal') continue;
      const attr = g.attributes[name];
      if (!attr || !attr.array || !attr.itemSize) continue;
      const itemSize = attr.itemSize;
      const arr = attr.array;
      for (let i = 0; i < posAttr.count; i += 3) {
        const i1 = (i + 1) * itemSize;
        const i2 = (i + 2) * itemSize;
        for (let k = 0; k < itemSize; k++) {
          const tmp = arr[i1 + k];
          arr[i1 + k] = arr[i2 + k];
          arr[i2 + k] = tmp;
        }
      }
      attr.needsUpdate = true;
    }
    g.computeVertexNormals();
  } else if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }

  const count = posAttr.count;
  if (needUv && !g.getAttribute('uv')) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }

  g.clearGroups();
  return g;
}

function normalizeLineGeoForMerge(THREE, rawGeo, matrixWorld) {
  const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  const posAttr = g.getAttribute('position');
  if (!posAttr || posAttr.count === 0) {
    g.dispose();
    return null;
  }
  g.applyMatrix4(matrixWorld);
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position') g.deleteAttribute(name);
  }
  g.clearGroups();
  return g;
}

/**
 * Merges all static Mesh and LineSegments descendants inside `rootGroup` grouped
 * by material, renderOrder, and optional spatial bucket (`getBucket(obj, worldCenter)`).
 *
 * - Skips any subtree with `userData.dynamic === true` and any `InstancedMesh`.
 * - Separates meshes tagged `userData.nightStatic === true` into a returned `nightGroup`
 *   so toggling Night Mode is a single `.visible` flip with ~5 draw calls.
 * - Immediately disposes merged source geometries (protecting geometries still used
 *   by dynamic objects) and freezes matrices (`matrixAutoUpdate = false`) on merged outputs.
 */
export function mergeStaticGroup(THREE, rootGroup, options = {}) {
  const { getBucket = null, targetParent = rootGroup } = options;

  rootGroup.updateMatrixWorld(true);
  targetParent.updateMatrixWorld(true);

  const invTargetMatrix = new THREE.Matrix4().copy(targetParent.matrixWorld).invert();
  const relMatrix = new THREE.Matrix4();

  const dynamicGeos = new Set();
  const staticMeshes = [];
  const staticLines = [];
  const nightMeshes = [];

  function walk(obj, insideDynamic) {
    const isDyn = insideDynamic || Boolean(obj.userData && obj.userData.dynamic);

    if (isDyn) {
      if ((obj.isMesh || obj.isLineSegments) && obj.geometry) {
        dynamicGeos.add(obj.geometry);
      }
      for (let i = 0; i < obj.children.length; i++) {
        walk(obj.children[i], true);
      }
      return;
    }

    if (obj.isInstancedMesh) {
      if (obj.geometry) dynamicGeos.add(obj.geometry);
      return;
    }

    if (obj.isMesh && obj.geometry && obj.material && !Array.isArray(obj.material)) {
      if (obj.userData && obj.userData.nightStatic) {
        nightMeshes.push(obj);
      } else if (obj.visible) {
        staticMeshes.push(obj);
      }
    } else if (obj.isLineSegments && obj.geometry && obj.material && !Array.isArray(obj.material)) {
      if (obj.visible) {
        staticLines.push(obj);
      }
    }

    for (let i = 0; i < obj.children.length; i++) {
      walk(obj.children[i], false);
    }
  }

  walk(rootGroup, false);

  const tmpPos = new THREE.Vector3();
  const matIds = new WeakMap();
  let nextMatId = 1;
  function getMatKey(mat) {
    let id = matIds.get(mat);
    if (!id) {
      id = nextMatId++;
      matIds.set(mat, id);
    }
    return id;
  }

  function getSpatialKey(obj) {
    if (!getBucket) return 'all';
    tmpPos.setFromMatrixPosition(obj.matrixWorld);
    if (tmpPos.lengthSq() < 0.0001 && obj.geometry) {
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      if (obj.geometry.boundingBox) {
        obj.geometry.boundingBox.getCenter(tmpPos);
        tmpPos.applyMatrix4(obj.matrixWorld);
      }
    }
    return getBucket(obj, tmpPos) || 'all';
  }

  function bucketMeshes(list) {
    const buckets = new Map();
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const spatialKey = getSpatialKey(m);
      const extraNames = [];
      const attrs = m.geometry.attributes;
      for (const name of Object.keys(attrs)) {
        if (name !== 'position' && name !== 'normal' && name !== 'uv') {
          extraNames.push(name);
        }
      }
      extraNames.sort();
      const attrSig = extraNames.join(',');
      const noUv = Boolean(m.material.userData && m.material.userData.noUv);
      const key = `${spatialKey}|${getMatKey(m.material)}|${m.renderOrder || 0}|${attrSig}`;
      let entry = buckets.get(key);
      if (!entry) {
        entry = {
          material: m.material,
          renderOrder: m.renderOrder || 0,
          meshes: [],
          needUv: Boolean(m.material.map || (m.material.isShaderMaterial && !noUv)),
          extraAttrs: extraNames,
        };
        buckets.set(key, entry);
      }
      if (!entry.needUv && !noUv && m.geometry.getAttribute('uv')) {
        entry.needUv = true;
      }
      entry.meshes.push(m);
    }
    return buckets;
  }

  function buildMergedMeshes(buckets, destinationGroup) {
    const mergedOutputs = [];
    const sourceToDetach = [];
    const sourceGeos = new Set();

    buckets.forEach((entry) => {
      const geos = [];
      for (let i = 0; i < entry.meshes.length; i++) {
        const m = entry.meshes[i];
        relMatrix.multiplyMatrices(invTargetMatrix, m.matrixWorld);
        const norm = normalizeMeshGeoForMerge(
          THREE,
          m.geometry,
          relMatrix,
          entry.needUv,
          entry.extraAttrs
        );
        if (norm) geos.push(norm);
      }
      if (geos.length === 0) return;

      const mergedGeo = mergeGeometries(geos, false);
      for (let i = 0; i < geos.length; i++) geos[i].dispose();
      if (!mergedGeo) return;

      mergedGeo.computeBoundingSphere();

      const mergedMesh = new THREE.Mesh(mergedGeo, entry.material);
      mergedMesh.renderOrder = entry.renderOrder;
      mergedMesh.matrixAutoUpdate = false;
      mergedMesh.updateMatrix();
      destinationGroup.add(mergedMesh);
      mergedOutputs.push(mergedMesh);

      for (let i = 0; i < entry.meshes.length; i++) {
        sourceToDetach.push(entry.meshes[i]);
        sourceGeos.add(entry.meshes[i].geometry);
      }
    });

    return { mergedOutputs, sourceToDetach, sourceGeos };
  }

  function buildMergedLines(list, destinationGroup) {
    const buckets = new Map();
    for (let i = 0; i < list.length; i++) {
      const l = list[i];
      const spatialKey = getSpatialKey(l);
      const key = `${spatialKey}|${getMatKey(l.material)}|${l.renderOrder || 0}`;
      let entry = buckets.get(key);
      if (!entry) {
        entry = { material: l.material, renderOrder: l.renderOrder || 0, lines: [] };
        buckets.set(key, entry);
      }
      entry.lines.push(l);
    }

    const mergedOutputs = [];
    const sourceToDetach = [];
    const sourceGeos = new Set();

    buckets.forEach((entry) => {
      const geos = [];
      for (let i = 0; i < entry.lines.length; i++) {
        const l = entry.lines[i];
        relMatrix.multiplyMatrices(invTargetMatrix, l.matrixWorld);
        const norm = normalizeLineGeoForMerge(THREE, l.geometry, relMatrix);
        if (norm) geos.push(norm);
      }
      if (geos.length === 0) return;

      const mergedGeo = mergeGeometries(geos, false);
      for (let i = 0; i < geos.length; i++) geos[i].dispose();
      if (!mergedGeo) return;

      mergedGeo.computeBoundingSphere();

      const mergedLine = new THREE.LineSegments(mergedGeo, entry.material);
      mergedLine.renderOrder = entry.renderOrder;
      mergedLine.matrixAutoUpdate = false;
      mergedLine.updateMatrix();
      destinationGroup.add(mergedLine);
      mergedOutputs.push(mergedLine);

      for (let i = 0; i < entry.lines.length; i++) {
        sourceToDetach.push(entry.lines[i]);
        sourceGeos.add(entry.lines[i].geometry);
      }
    });

    return { mergedOutputs, sourceToDetach, sourceGeos };
  }

  const staticGroup = new THREE.Group();
  staticGroup.name = `${rootGroup.name || 'chunk'}_merged_static`;
  staticGroup.matrixAutoUpdate = false;
  staticGroup.updateMatrix();

  const nightGroup = new THREE.Group();
  nightGroup.name = `${rootGroup.name || 'chunk'}_merged_night`;
  nightGroup.visible = false;
  nightGroup.matrixAutoUpdate = false;
  nightGroup.updateMatrix();

  const staticMeshRes = buildMergedMeshes(bucketMeshes(staticMeshes), staticGroup);
  const staticLineRes = buildMergedLines(staticLines, staticGroup);
  const nightMeshRes = buildMergedMeshes(bucketMeshes(nightMeshes), nightGroup);

  // Detach all merged sources (reverse order so children detach before parents)
  const allToDetach = [
    ...staticLineRes.sourceToDetach,
    ...nightMeshRes.sourceToDetach,
    ...staticMeshRes.sourceToDetach,
  ];
  for (let i = 0; i < allToDetach.length; i++) {
    const obj = allToDetach[i];
    if (obj.parent) obj.parent.remove(obj);
  }

  // Prune empty non-dynamic groups to keep the scene graph lean
  function pruneEmpty(node) {
    for (let i = node.children.length - 1; i >= 0; i--) {
      const child = node.children[i];
      if (child === staticGroup || child === nightGroup) continue;
      if (child.userData && child.userData.dynamic) continue;
      if (child.isGroup) {
        pruneEmpty(child);
        if (child.children.length === 0) {
          node.remove(child);
        }
      }
    }
  }
  pruneEmpty(rootGroup);

  // Dispose unique source geometries not shared by dynamic objects
  const disposedGeos = new Set();
  [staticMeshRes.sourceGeos, staticLineRes.sourceGeos, nightMeshRes.sourceGeos].forEach((set) => {
    set.forEach((geo) => {
      if (geo && !dynamicGeos.has(geo) && !disposedGeos.has(geo)) {
        geo.dispose();
        disposedGeos.add(geo);
      }
    });
  });

  if (staticGroup.children.length > 0) {
    targetParent.add(staticGroup);
  }
  if (nightGroup.children.length > 0) {
    targetParent.add(nightGroup);
  }

  return {
    staticGroup,
    nightGroup,
    mergedCount:
      staticMeshRes.mergedOutputs.length +
      staticLineRes.mergedOutputs.length +
      nightMeshRes.mergedOutputs.length,
    sourceMeshCount: staticMeshes.length + nightMeshes.length,
    sourceLineCount: staticLines.length,
  };
}

/**
 * Recursively disposes all geometries, materials, and textures attached to a
 * Three.js scene/group tree (including ShaderMaterial texture uniforms).
 */
export function disposeSceneTree(root) {
  if (!root) return;
  const geos = new Set();
  const mats = new Set();
  const texs = new Set();

  function collectMaterial(mat) {
    if (!mat || mats.has(mat)) return;
    mats.add(mat);

    for (const key of Object.keys(mat)) {
      const val = mat[key];
      if (val && val.isTexture) texs.add(val);
    }
    if (mat.uniforms) {
      for (const uKey of Object.keys(mat.uniforms)) {
        const uVal = mat.uniforms[uKey] && mat.uniforms[uKey].value;
        if (uVal && uVal.isTexture) texs.add(uVal);
      }
    }
  }

  root.traverse((obj) => {
    if (obj.geometry) geos.add(obj.geometry);
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        for (let i = 0; i < obj.material.length; i++) collectMaterial(obj.material[i]);
      } else {
        collectMaterial(obj.material);
      }
    }
  });

  texs.forEach((t) => {
    try {
      t.dispose();
    } catch {
      // ignore
    }
  });
  mats.forEach((m) => {
    try {
      m.dispose();
    } catch {
      // ignore
    }
  });
  geos.forEach((g) => {
    try {
      g.dispose();
    } catch {
      // ignore
    }
  });
}
