// Pure 3D overhead clearance configuration and geometry helpers for Sakura Street.
// Shared between src/lib/sakuraScene.js and tests/sakuraScene.test.ts so that
// utility poles, power lines, railway catenary wires, and plaza lantern strings
// maintain a guaranteed collision-free clearance corridor around all sakura trees.

export const UTILITY_POLE_CONFIG = {
  height: 11.4,
  xOffset: 4.02,
  upperArmOffset: 0.62,
  lowerArmOffset: 1.32,
  transformerOffset: 2.15,
  cableSags: {
    left: 0.56,
    right: 0.64,
    lower: 0.48,
  },
  // Staggered onto building-wall boundaries so every pole is clear of same-side
  // sakura tree pockets and the Fumikiri railway crossing gates (z = -24.5 +/- 2.35).
  poleZList: [49.2, 32.4, 15.8, 6.4, -11.2, -17.6, -32.8, -42.5],
};

// Conservative vertex-extent multiplier for sculpted dodeca/ico sakura puffs
// (accounts for procedural noise amp <= 0.082 and dome <= 1.04 => ~1.125).
export const PUFF_GEOMETRY_EXTENT = 1.13;

function evalQuadraticBezier(p0, p1, p2, t) {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    z: u * u * p0.z + 2 * u * t * p1.z + t * t * p2.z,
  };
}

function addBezierSegments(out, p0, p1, p2, segments, radius, kind, label) {
  let prev = p0;
  for (let i = 1; i <= segments; i++) {
    const curr = evalQuadraticBezier(p0, p1, p2, i / segments);
    out.push({
      ax: prev.x,
      ay: prev.y,
      az: prev.z,
      bx: curr.x,
      by: curr.y,
      bz: curr.z,
      radius,
      kind,
      label,
    });
    prev = curr;
  }
}

/**
 * Builds the complete list of overhead wire & utility pole hazard capsules along Sakura Street.
 * Each hazard is a line segment (a -> b) with a bounding radius and kind ('wire' | 'pole').
 */
export function buildOverheadHazards(config = UTILITY_POLE_CONFIG) {
  const {
    height: h,
    xOffset,
    upperArmOffset,
    lowerArmOffset,
    transformerOffset,
    cableSags,
    poleZList,
  } = config;

  const hazards = [];
  const poleTops = [];
  const cableCurves = [];

  poleZList.forEach((z, idx) => {
    const side = idx % 2 === 0 ? 1 : -1;
    const x = side * xOffset;
    const inDir = -side;
    const upperY = h - upperArmOffset;
    const lowerY = h - lowerArmOffset;
    const transY = h - transformerOffset;

    poleTops.push({ x, y: upperY, z, side });

    // Pole vertical shaft
    hazards.push({
      ax: x,
      ay: 0,
      az: z,
      bx: x,
      by: h,
      bz: z,
      radius: 0.18,
      kind: 'pole',
      label: `pole-${idx}-shaft`,
    });

    // Upper & lower crossarms + insulators
    [upperY, lowerY].forEach((cy, armIdx) => {
      hazards.push({
        ax: x - 0.90,
        ay: cy + 0.04,
        az: z,
        bx: x + 0.90,
        by: cy + 0.04,
        bz: z,
        radius: 0.14,
        kind: 'pole',
        label: `pole-${idx}-arm-${armIdx}`,
      });
    });

    // Cylindrical transformer drum
    const tx = x - side * 0.32;
    const tz = z + 0.12;
    hazards.push({
      ax: tx,
      ay: transY - 0.35,
      az: tz,
      bx: tx,
      by: transY + 0.35,
      bz: tz,
      radius: 0.24,
      kind: 'pole',
      label: `pole-${idx}-transformer`,
    });

    // Curved streetlight bracket + hood (kept at cozy pedestrian height y = 5.28..6.20)
    hazards.push({
      ax: x,
      ay: 5.65,
      az: z,
      bx: x + inDir * 1.82,
      by: 6.14,
      bz: z,
      radius: 0.20,
      kind: 'pole',
      label: `pole-${idx}-lamp-arm`,
    });
  });

  // 3 sagging cables per inter-pole span
  const spanSpecs = [
    { dx: -0.56, dy: 0, sag: cableSags.left, name: 'left' },
    { dx: 0.56, dy: 0, sag: cableSags.right, name: 'right' },
    { dx: 0, dy: -(lowerArmOffset - upperArmOffset), sag: cableSags.lower, name: 'lower' },
  ];

  for (let i = 0; i < poleTops.length - 1; i++) {
    const a = poleTops[i];
    const b = poleTops[i + 1];
    for (const sp of spanSpecs) {
      const p0 = { x: a.x + sp.dx, y: a.y + sp.dy, z: a.z };
      const p2 = { x: b.x + sp.dx, y: b.y + sp.dy, z: b.z };
      const p1 = {
        x: (p0.x + p2.x) * 0.5,
        y: (p0.y + p2.y) * 0.5 - sp.sag,
        z: (p0.z + p2.z) * 0.5,
      };
      const midY = evalQuadraticBezier(p0, p1, p2, 0.5).y;
      cableCurves.push({ p0, p1, p2, minY: midY, label: `cable-${i}-${sp.name}` });
      addBezierSegments(hazards, p0, p1, p2, 16, 0.025, 'wire', `cable-${i}-${sp.name}`);
    }
  }

  // Fumikiri railway crossing overhead catenary wires (z = -24.5, y = 5.15 & 5.75)
  const CROSSING_Z = -24.5;
  [5.15, 5.75].forEach((wy, idx) => {
    hazards.push({
      ax: -46,
      ay: wy,
      az: CROSSING_Z,
      bx: 46,
      by: wy,
      bz: CROSSING_Z,
      radius: 0.04,
      kind: 'wire',
      label: `railway-catenary-${idx}`,
    });
  });

  // Destination plaza festive chōchin lantern string & timber poles (z = -45.5)
  const LANTERN_Z = -45.5;
  const LANTERN_X = 4.58;
  addBezierSegments(
    hazards,
    { x: -LANTERN_X, y: 5.45, z: LANTERN_Z },
    { x: 0, y: 4.75, z: LANTERN_Z },
    { x: LANTERN_X, y: 5.45, z: LANTERN_Z },
    12,
    0.18,
    'wire',
    'plaza-lantern-string'
  );
  [-LANTERN_X, LANTERN_X].forEach((px, idx) => {
    hazards.push({
      ax: px,
      ay: 0.14,
      az: LANTERN_Z,
      bx: px,
      by: 5.79,
      bz: LANTERN_Z,
      radius: 0.14,
      kind: 'pole',
      label: `plaza-lantern-pole-${idx}`,
    });
  });

  return { hazards, poleTops, cableCurves };
}

/**
 * Closest point on segment A->B to point P, returning { cx, cy, cz, distSq }.
 */
function closestPointOnSegment(px, py, pz, seg) {
  const abx = seg.bx - seg.ax;
  const aby = seg.by - seg.ay;
  const abz = seg.bz - seg.az;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  let t = 0;
  if (abLenSq > 1e-9) {
    t = ((px - seg.ax) * abx + (py - seg.ay) * aby + (pz - seg.az) * abz) / abLenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }
  const cx = seg.ax + abx * t;
  const cy = seg.ay + aby * t;
  const cz = seg.az + abz * t;
  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  return { cx, cy, cz, dx, dy, dz, distSq: dx * dx + dy * dy + dz * dz };
}

/**
 * Computes the signed clearance between a sakura puff ellipsoid (centered at worldPos
 * with mesh scale sx, sy, sz) and a single hazard capsule.
 * Positive => clear; negative => penetrating.
 */
export function computePuffHazardClearance(px, py, pz, sx, sy, sz, seg) {
  const effHoriz = Math.max(sx, sz) * PUFF_GEOMETRY_EXTENT;
  const effY = sy * PUFF_GEOMETRY_EXTENT;
  const maxR = Math.max(effHoriz, effY) + seg.radius;

  // Fast AABB reject
  const minX = (seg.ax < seg.bx ? seg.ax : seg.bx) - maxR - 0.5;
  const maxX = (seg.ax > seg.bx ? seg.ax : seg.bx) + maxR + 0.5;
  if (px < minX || px > maxX) return Infinity;
  const minZ = (seg.az < seg.bz ? seg.az : seg.bz) - maxR - 0.5;
  const maxZ = (seg.az > seg.bz ? seg.az : seg.bz) + maxR + 0.5;
  if (pz < minZ || pz > maxZ) return Infinity;
  const minY = (seg.ay < seg.by ? seg.ay : seg.by) - maxR - 0.5;
  const maxY = (seg.ay > seg.by ? seg.ay : seg.by) + maxR + 0.5;
  if (py < minY || py > maxY) return Infinity;

  const cp = closestPointOnSegment(px, py, pz, seg);
  const dist = Math.sqrt(cp.distSq);

  let rPuff;
  if (dist > 1e-6) {
    const inv = 1 / dist;
    const nx = cp.dx * inv;
    const ny = cp.dy * inv;
    const nz = cp.dz * inv;
    // Exact support radius of the axis-aligned ellipsoid along direction n
    rPuff = Math.sqrt(
      (nx * effHoriz) * (nx * effHoriz) +
      (ny * effY) * (ny * effY) +
      (nz * effHoriz) * (nz * effHoriz)
    );
  } else {
    rPuff = Math.max(effHoriz, effY);
  }

  return dist - (rPuff + seg.radius);
}

/**
 * Returns the minimum clearance (in world meters) from a sakura puff to all overhead hazards.
 */
export function getMinPuffClearance(worldPos, sx, sy, sz, hazards) {
  let minClearance = Infinity;
  let nearestHazard = null;
  for (let i = 0; i < hazards.length; i++) {
    const c = computePuffHazardClearance(
      worldPos.x,
      worldPos.y,
      worldPos.z,
      sx,
      sy,
      sz,
      hazards[i]
    );
    if (c < minClearance) {
      minClearance = c;
      nearestHazard = hazards[i];
    }
  }
  return { minClearance, nearestHazard };
}

/**
 * Resolves any encroachment between a sakura puff and overhead wires / utility poles
 * by gently nudging the puff away from the nearest hazard (and trimming scale as a last resort).
 * Returns { x, y, z, sx, sy, sz, adjusted }.
 */
export function resolvePuffClearance(worldPos, sx, sy, sz, hazards, margin = 0.25) {
  let x = worldPos.x;
  let y = worldPos.y;
  let z = worldPos.z;
  let curSx = sx;
  let curSy = sy;
  let curSz = sz;
  let adjusted = false;

  for (let iter = 0; iter < 8; iter++) {
    let worstClearance = Infinity;
    let worstSeg = null;

    for (let i = 0; i < hazards.length; i++) {
      const seg = hazards[i];
      const c = computePuffHazardClearance(x, y, z, curSx, curSy, curSz, seg);
      if (c < worstClearance) {
        worstClearance = c;
        worstSeg = seg;
      }
    }

    if (!worstSeg || worstClearance >= margin) {
      break;
    }

    adjusted = true;
    const push = (margin - worstClearance) + 0.03;
    const cp = closestPointOnSegment(x, y, z, worstSeg);

    if (worstSeg.kind === 'wire') {
      // Overhead power lines are high (y >= 9.8m): always tuck puffs cleanly underneath.
      // Low crossing wires (railway y <= 5.75m, lantern y <= 5.45m): push away vertically on whichever side the puff already sits.
      const isLowWire = cp.cy < 7.0;
      if (isLowWire && cp.dy > 0.05) {
        y += push;
      } else {
        y -= push;
      }
    } else {
      // Utility pole shaft / arm / transformer: push horizontally away from the pole
      const hLen = Math.hypot(cp.dx, cp.dz);
      if (hLen > 1e-4) {
        x += (cp.dx / hLen) * push;
        z += (cp.dz / hLen) * push;
      } else {
        // Fallback: shift along Z away from the pole center
        z += z >= cp.cz ? push : -push;
      }
    }

    // If still tight after several pushes (e.g. wedged between two hazards), softly trim puff radius
    if (iter >= 4) {
      curSx *= 0.92;
      curSy *= 0.92;
      curSz *= 0.92;
    }
  }

  return { x, y, z, sx: curSx, sy: curSy, sz: curSz, adjusted };
}
