// ============================================================================
//  humanoid-head.js — head, face, eyes, hair and accessories.
// ============================================================================

import * as THREE from 'three';
import { V, ellipsoid, lock, limbBetween, torus } from './humanoid.js';
import { headDims, eyeShapeFor } from './humanoid-rig.js';

// ---------------------------------------------------------------------------
//  Head, face and eyes
// ---------------------------------------------------------------------------

export function buildHead(ctx) {
  const { B, J, config, spec, hb } = ctx;
  const H = headDims(ctx);
  const { C, rx, ry, rz } = H;
  const bone = 'Head';
  const surfZ = (x, y) => rz * Math.sqrt(Math.max(0.04, 1 - (x / rx) ** 2 - ((y - C.y) / ry) ** 2));

  B.add('skin', ellipsoid(rx, ry, rz, C.x, C.y, C.z, 24, 18), bone);
  B.add('skin', ellipsoid(rx * 0.72 * H.jaw, ry * 0.5, rz * 0.78, 0, C.y - ry * 0.52, rz * 0.16, 18, 12), bone);
  B.add('skin', ellipsoid(rx * 0.5, ry * 0.28, rz * 0.45, 0, C.y - ry * 0.70, rz * 0.42, 14, 10), bone);
  B.add('skin', limbBetween(V(0, J.neck.y - 0.06, -0.01), V(0, C.y - ry * 0.55, 0), 0.050 * hb.limb, 0.044 * hb.limb, 14));

  if (spec.ears) {
    for (const s of [-1, 1]) {
      B.add('skin', ellipsoid(rx * 0.16, ry * 0.30, rz * 0.24, s * rx * 0.99, C.y - ry * 0.02, -rz * 0.02, 12, 10), bone);
    }
  }

  if (spec.eyeStyle === 'anime') {
    B.add('skin', ellipsoid(rx * 0.055, ry * 0.08, rz * 0.10, 0, C.y - ry * 0.14, rz * 0.99, 8, 6), bone);
    B.add('lips', lock(rx * 0.16, ry * 0.05, rz * 0.06, 0, C.y - ry * 0.54, rz * 0.80, 0, 0, 0, 10, 6), bone);
  } else {
    B.add('skin', ellipsoid(rx * 0.17, ry * 0.26, rz * 0.26, 0, C.y - ry * 0.12, rz * 0.93, 12, 8), bone);
    B.add('skin', ellipsoid(rx * 0.13, ry * 0.11, rz * 0.16, 0, C.y - ry * 0.16, rz * 1.02, 10, 8), bone);
    B.add('lips', lock(rx * 0.24, ry * 0.055, rz * 0.09, 0, C.y - ry * 0.56, rz * 0.845, 0, 0, 0, 12, 6), bone);
    B.add('lips', lock(rx * 0.20, ry * 0.07, rz * 0.10, 0, C.y - ry * 0.60, rz * 0.84, 0, 0, 0, 12, 6), bone);
  }

  const es = eyeShapeFor(ctx);
  const scale = ry / spec.headH;
  const gap = es.gap * (rx / spec.headW);
  const eyeY = C.y + es.up * scale;
  const wz = es.white[2] * scale;
  const anime = spec.eyeStyle === 'anime';

  for (const s of [-1, 1]) {
    const x = s * gap;
    const sy = surfZ(x, eyeY);
    const tilt = -s * es.tilt;
    B.add('eyeWhite', ellipsoid(es.white[0] * scale, es.white[1] * scale, wz, x, eyeY, sy - wz * 0.45, 16, 12), bone);
    B.add('iris', ellipsoid(es.iris[0] * scale, es.iris[1] * scale, wz * 0.55, x, eyeY, sy + wz * 0.55, 16, 12), bone);
    B.add('dark', ellipsoid(es.iris[0] * 0.42 * scale, es.iris[1] * 0.46 * scale, wz * 0.34, x, eyeY, sy + wz * 0.92, 10, 8), bone);
    B.add('dark', lock(es.lash[0] * scale, es.lash[1] * scale, wz * 0.75, x, eyeY + es.white[1] * scale * 0.92, sy + wz * 0.2, 0, 0, tilt, 12, 8), bone);
    const browY = eyeY + es.browY * scale;
    B.add('hair', lock(es.brow[0] * scale, es.brow[1] * scale, wz * 0.5, s * (gap + 0.003), browY, surfZ(x, browY) + wz * 0.15, 0, 0, tilt * 0.7, 12, 8), bone);
    if (anime) {
      B.add('eyeWhite', ellipsoid(0.008 * scale, 0.009 * scale, wz * 0.3, x - s * 0.011 * scale, eyeY + es.white[1] * scale * 0.40, sy + wz * 1.15, 8, 6), bone);
    }
  }
}

// ---------------------------------------------------------------------------
//  Hair
// ---------------------------------------------------------------------------

function hairCap(H, scale = 1.07, theta = 0.56) {
  const g = new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * theta);
  g.scale(H.rx * scale, H.ry * scale * 1.02, H.rz * scale);
  g.rotateX(-0.10);
  g.translate(H.C.x, H.C.y + H.ry * 0.03, H.C.z - H.rz * 0.03);
  return g;
}

function bangs(H, count = 3, len = 0.46) {
  const C = H.C;
  const xs = count === 3 ? [-0.50, 0.02, 0.52] : count === 4 ? [-0.66, -0.22, 0.22, 0.66] : [-0.78, -0.40, 0.0, 0.40, 0.78];
  return xs.map((x) => {
    const px = x * H.rx * 0.95;
    const y = C.y + H.ry * (0.50 - Math.abs(x) * 0.16);
    const z = H.rz * Math.sqrt(Math.max(0.05, 1 - (px / H.rx) ** 2 - ((y - C.y) / H.ry) ** 2)) + 0.012;
    return lock(H.rx * 0.17, H.ry * len, H.rz * 0.24, px, y, z, -0.12, 0, x * 0.35, 12, 8);
  });
}

function sideLocks(H, len = 0.55, x = 0.94, z = 0.05) {
  return [-1, 1].map((s) => lock(H.rx * 0.20, H.ry * len, H.rz * 0.34, s * H.rx * x, H.C.y - H.ry * 0.12, H.C.z + H.rz * z, 0, 0, 0, 12, 8));
}

export function buildHair(ctx) {
  const { B, config } = ctx;
  const H = headDims(ctx);
  const C = H.C;
  const add = (g, slot = 'hair') => B.add(slot, g, 'Head');
  const back = (scale = 0.98, yOff = -0.3, zOff = -0.42, ry = 0.8) => lock(H.rx * scale, H.ry * ry, H.rz * scale * 0.8, 0, C.y + H.ry * yOff, C.z + H.rz * zOff, 0, 0, 0, 20, 14);
  const cap = hairCap(H);

  switch (config.hair) {
    case 'buzz':
      add(hairCap(H, 1.025, 0.5));
      break;
    case 'short':
      add(cap);
      add(lock(H.rx * 0.92, H.ry * 0.36, H.rz * 0.82, 0.01, C.y + H.ry * 0.86, C.z + H.rz * 0.16, -0.18, 0, 0.04));
      add(back(0.94, -0.16, -0.34, 0.62));
      for (const s of [-1, 1]) add(lock(H.rx * 0.14, H.ry * 0.30, H.rz * 0.26, s * H.rx * 0.97, C.y + H.ry * 0.16, C.z + H.rz * 0.10));
      break;
    case 'fringe':
      add(cap);
      bangs(H, 5, 0.46).forEach((g) => add(g));
      sideLocks(H, 0.55).forEach((g) => add(g));
      add(back(0.97, -0.2, -0.4, 0.7));
      break;
    case 'bob':
      add(cap);
      bangs(H, 5, 0.50).forEach((g) => add(g));
      add(back(1.02, -0.34, -0.44, 0.92));
      for (const s of [-1, 1]) add(lock(H.rx * 0.26, H.ry * 0.92, H.rz * 0.56, s * H.rx * 0.90, C.y - H.ry * 0.28, C.z - H.rz * 0.04));
      break;
    case 'long':
      add(cap);
      bangs(H, 5, 0.52).forEach((g) => add(g));
      add(back(1.02, -0.4, -0.44, 1.05));
      add(lock(H.rx * 1.02, 0.27, H.rz * 0.62, 0, C.y - 0.44, C.z - H.rz * 0.62, 0, 0, 0, 20, 14));
      for (const s of [-1, 1]) add(lock(H.rx * 0.24, 0.28, H.rz * 0.46, s * H.rx * 0.92, C.y - 0.24, C.z - H.rz * 0.02, 0, 0, 0, 16, 12));
      break;
    case 'ponytail':
      add(cap);
      bangs(H, 3, 0.46).forEach((g) => add(g));
      sideLocks(H, 0.45, 0.95, 0.02).forEach((g) => add(g));
      add(lock(H.rx * 0.30, H.ry * 0.30, H.rz * 0.30, 0, C.y + H.ry * 0.42, C.z - H.rz * 0.98), 'accent');
      add(lock(H.rx * 0.44, 0.085, H.rz * 0.40, 0, C.y + H.ry * 0.30, C.z - H.rz * 1.25, -0.5));
      add(lock(H.rx * 0.48, 0.11, H.rz * 0.42, 0, C.y - 0.02, C.z - H.rz * 1.40, -0.15));
      add(lock(H.rx * 0.36, 0.10, H.rz * 0.32, 0, C.y - 0.30, C.z - H.rz * 1.42, 0.1));
      break;
    case 'bun':
      add(cap);
      bangs(H, 3, 0.44).forEach((g) => add(g));
      add(back(0.96, -0.15, -0.3, 0.6));
      add(lock(H.rx * 0.48, H.ry * 0.46, H.rz * 0.46, 0, C.y + H.ry * 0.86, C.z - H.rz * 0.62));
      add(lock(H.rx * 0.22, H.ry * 0.16, H.rz * 0.22, 0, C.y + H.ry * 0.62, C.z - H.rz * 0.54), 'accent');
      break;
    case 'spiky': {
      add(hairCap(H, 1.04, 0.58));
      const spikes = [
        [0.0, 1.02, 0.34, -0.55, 0.0], [0.0, 1.12, -0.05, -0.8, 0.0],
        [-0.46, 0.98, 0.12, -0.5, 0.36], [0.46, 0.98, 0.12, -0.5, -0.36],
        [-0.78, 0.72, -0.10, -0.45, 0.62], [0.78, 0.72, -0.10, -0.45, -0.62],
        [-0.34, 0.95, -0.55, -1.0, 0.28], [0.34, 0.95, -0.55, -1.0, -0.28],
        [0.0, 0.82, -0.80, -1.15, 0.0],
      ];
      for (const [x, y, z, tx, tz] of spikes) {
        add(lock(H.rx * 0.30, H.ry * 0.72, H.rz * 0.32, x * H.rx, C.y + y * H.ry * 0.95, C.z + z * H.rz, tx, 0, tz));
      }
      for (const s of [-1, 1]) add(lock(H.rx * 0.15, H.ry * 0.28, H.rz * 0.26, s * H.rx * 0.97, C.y + H.ry * 0.18, C.z + H.rz * 0.08));
      break;
    }
    case 'curly': {
      add(hairCap(H, 1.03));
      const curls = [
        [0, 1.0, 0.25], [0.5, 0.92, 0.3], [-0.5, 0.92, 0.3], [0.82, 0.72, 0.0], [-0.82, 0.72, 0.0],
        [0.55, 0.9, -0.42], [-0.55, 0.9, -0.42], [0, 0.98, -0.55], [0.9, 0.45, -0.25], [-0.9, 0.45, -0.25],
        [0.4, 0.62, -0.82], [-0.4, 0.62, -0.82], [0, 0.55, -0.95],
      ];
      for (const [x, y, z] of curls) {
        add(ellipsoid(H.rx * 0.42, H.ry * 0.42, H.rz * 0.44, C.x + x * H.rx, C.y + y * H.ry * 0.95, C.z + z * H.rz * 0.95, 14, 10));
      }
      break;
    }
    default:
      add(cap);
  }
}

// ---------------------------------------------------------------------------
//  Accessories
// ---------------------------------------------------------------------------

export function buildAccessory(ctx) {
  const { B, config, J, spec } = ctx;
  const H = headDims(ctx);
  const C = H.C;
  const bone = 'Head';

  if (config.accessory === 'glasses') {
    const es = eyeShapeFor(ctx);
    const r = spec.eyeStyle === 'anime' ? 0.040 : 0.027;
    const gap = es.gap * (H.rx / spec.headW);
    const ey = C.y + es.up * (H.ry / spec.headH);
    const gz = H.rz * 0.99;
    for (const s of [-1, 1]) {
      B.add('dark', torus(r, 0.0045, s * gap, ey, gz + 0.012), bone);
      B.add('dark', limbBetween(V(s * (gap + r), ey, gz + 0.012), V(s * H.rx * 0.98, ey, -0.01), 0.0035, 0.0035, 6), bone);
    }
    B.add('dark', limbBetween(V(-(gap - r), ey + 0.004, gz + 0.012), V(gap - r, ey + 0.004, gz + 0.012), 0.0035, 0.0035, 6), bone);
  } else if (config.accessory === 'cap') {
    const crown = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.44);
    crown.scale(H.rx * 1.12, H.ry * 1.12, H.rz * 1.12);
    crown.translate(0, C.y + H.ry * 0.10, C.z - H.rz * 0.02);
    B.add('accessory', crown, bone);
    const visor = lock(H.rx * 0.82, 0.012, H.rz * 0.68, 0, 0, 0, 18, 8);
    visor.rotateX(0.16);
    visor.translate(0, C.y + H.ry * 0.72, C.z + H.rz * 0.88);
    B.add('accessory', visor, bone);
    B.add('accessory', ellipsoid(H.rx * 0.14, H.ry * 0.08, H.rz * 0.14, 0, C.y + H.ry * 1.13, C.z - H.rz * 0.02), bone);
  } else if (config.accessory === 'headphones') {
    const band = new THREE.TorusGeometry(H.rx * 1.14, 0.014, 8, 28, Math.PI);
    band.translate(0, C.y + H.ry * 0.04, C.z - H.rz * 0.02);
    B.add('accessory', band, bone);
    for (const s of [-1, 1]) {
      B.add('accessory', ellipsoid(0.030, H.ry * 0.40, H.rz * 0.42, s * H.rx * 1.10, C.y - H.ry * 0.02, C.z - H.rz * 0.02, 14, 10), bone);
      B.add('accent', ellipsoid(0.012, H.ry * 0.30, H.rz * 0.30, s * H.rx * 1.26, C.y - H.ry * 0.02, C.z - H.rz * 0.02, 12, 8), bone);
    }
  } else if (config.accessory === 'backpack') {
    const cy = J.chest.y - 0.02;
    B.add('accessory', ellipsoid(0.135, 0.195, 0.085, 0, cy, -0.17, 18, 12), 'Chest');
    B.add('accent', ellipsoid(0.09, 0.075, 0.035, 0, cy - 0.11, -0.245, 14, 10), 'Chest');
    for (const s of [-1, 1]) {
      B.add('accent', limbBetween(V(s * 0.095, J.shY + 0.005, 0.045), V(s * 0.115, J.chest.y - 0.17, 0.098), 0.016, 0.014, 8), 'Chest');
    }
  }
}
