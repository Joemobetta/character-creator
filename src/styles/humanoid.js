// ============================================================================
//  humanoid.js — shared engine for the smooth, rigged character styles.
//
//  Every style (Realistic, Anime) passes a small "spec" (joint positions,
//  head size, eye shapes, torso profile). This file builds one merged,
//  skinned character from smooth primitives, paints it with canvas detail
//  textures, and makes three animation clips: Idle, Walk and Run.
//
//  Units are metres. Feet rest at y = 0. The character faces +Z.
// ============================================================================

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ---------------------------------------------------------------------------
//  Options shared by both styles
// ---------------------------------------------------------------------------

export const HEIGHT_OPTIONS = [
  { id: 'short', name: 'Short' },
  { id: 'average', name: 'Average' },
  { id: 'tall', name: 'Tall' },
];

export const BUILD_OPTIONS = [
  { id: 'slim', name: 'Slim' },
  { id: 'average', name: 'Average' },
  { id: 'athletic', name: 'Athletic' },
  { id: 'strong', name: 'Strong' },
];

export const FACE_OPTIONS = [
  { id: 'oval', name: 'Oval' },
  { id: 'round', name: 'Round' },
  { id: 'square', name: 'Square' },
  { id: 'sharp', name: 'Sharp' },
];

export const EYE_OPTIONS = {
  realistic: [
    { id: 'almond', name: 'Almond' },
    { id: 'round', name: 'Round' },
    { id: 'sharp', name: 'Sharp' },
  ],
  anime: [
    { id: 'round', name: 'Big round' },
    { id: 'sharp', name: 'Sharp' },
    { id: 'soft', name: 'Soft' },
  ],
};

export const HAIR_OPTIONS = [
  { id: 'short', name: 'Short' },
  { id: 'buzz', name: 'Buzz' },
  { id: 'fringe', name: 'Fringe' },
  { id: 'bob', name: 'Bob' },
  { id: 'long', name: 'Long' },
  { id: 'ponytail', name: 'Ponytail' },
  { id: 'bun', name: 'Bun' },
  { id: 'spiky', name: 'Spiky' },
  { id: 'curly', name: 'Curly' },
];

export const OUTFIT_OPTIONS = [
  { id: 'tee', name: 'T-shirt' },
  { id: 'hoodie', name: 'Hoodie' },
  { id: 'jacket', name: 'Jacket' },
  { id: 'suit', name: 'Suit' },
  { id: 'dress', name: 'Dress' },
  { id: 'sporty', name: 'Sporty' },
];

export const SHOE_OPTIONS = [
  { id: 'sneakers', name: 'Sneakers' },
  { id: 'boots', name: 'Boots' },
  { id: 'dress', name: 'Dress shoes' },
];

export const ACCESSORY_OPTIONS = [
  { id: 'none', name: 'None', randomWeight: 0.4 },
  { id: 'glasses', name: 'Glasses' },
  { id: 'cap', name: 'Cap' },
  { id: 'headphones', name: 'Headphones' },
  { id: 'backpack', name: 'Backpack' },
];

export const HEIGHT_SCALE = { short: 0.94, average: 1, tall: 1.06 };

export const BUILD_FACTORS = {
  slim: { limb: 0.86, shoulder: 0.95, waist: 0.86, depth: 0.92 },
  average: { limb: 1.0, shoulder: 1.0, waist: 1.0, depth: 1.0 },
  athletic: { limb: 1.1, shoulder: 1.08, waist: 0.9, depth: 1.08 },
  strong: { limb: 1.22, shoulder: 1.1, waist: 1.18, depth: 1.14 },
};

export const FACE_SHAPES = {
  oval: { w: 1.0, h: 1.0, d: 1.0, jaw: 1.0 },
  round: { w: 1.04, h: 0.96, d: 1.02, jaw: 1.06 },
  square: { w: 1.03, h: 0.99, d: 1.0, jaw: 1.22 },
  sharp: { w: 0.95, h: 1.02, d: 0.98, jaw: 0.82 },
};

// ---------------------------------------------------------------------------
//  Geometry helpers (all return smooth, indexed BufferGeometry)
// ---------------------------------------------------------------------------

/** Ellipsoid centred at (x, y, z). */
export function ellipsoid(rx, ry, rz, x = 0, y = 0, z = 0, ws = 16, hs = 12) {
  return lock(rx, ry, rz, x, y, z, 0, 0, 0, ws, hs);
}

/** Ellipsoid with a rotation, used for hair locks, brows and details. */
export function lock(rx, ry, rz, x, y, z, rotX = 0, rotY = 0, rotZ = 0, ws = 14, hs = 10) {
  const g = new THREE.SphereGeometry(1, ws, hs);
  g.scale(rx, ry, rz);
  if (rotX || rotY || rotZ) {
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rotX, rotY, rotZ)));
  }
  g.translate(x, y, z);
  return g;
}

/** Ellipsoid whose Y axis points along `dir` (cuffs, hands, feet details). */
export function oriented(rx, ry, rz, center, dir, ws = 12, hs = 8) {
  const g = new THREE.SphereGeometry(1, ws, hs);
  g.scale(rx, ry, rz);
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize());
  g.applyQuaternion(q);
  g.translate(center.x, center.y, center.z);
  return g;
}

/** Smooth tapered limb from point a to point b, rounded at both ends. */
export function limbBetween(a, b, r1, r2, radial = 14) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const pts = [];
  const rBot = r1;
  const rTop = r2;
  pts.push(new THREE.Vector2(0.0001, -len / 2 - rBot * 0.85));
  pts.push(new THREE.Vector2(rBot * 0.62, -len / 2 - rBot * 0.62));
  pts.push(new THREE.Vector2(rBot, -len / 2));
  const segs = 4;
  for (let i = 1; i <= segs; i++) {
    const t = i / (segs + 1);
    pts.push(new THREE.Vector2(lerp(rBot, rTop, t * 0.9), -len / 2 + len * t));
  }
  pts.push(new THREE.Vector2(rTop, len / 2));
  pts.push(new THREE.Vector2(rTop * 0.62, len / 2 + rTop * 0.62));
  pts.push(new THREE.Vector2(0.0001, len / 2 + rTop * 0.85));
  const g = new THREE.LatheGeometry(pts, radial);
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize());
  g.applyQuaternion(q);
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}

/** Lathe from [radius, y] profile points. `depth` squashes Z (torso ellipse). */
export function lathe(points, radial = 22, depth = 1) {
  const pts = points.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y));
  const g = new THREE.LatheGeometry(pts, radial);
  if (depth !== 1) g.scale(1, 1, depth);
  return g;
}

/** Torus ring, optionally rotated before it is moved. */
export function torus(R, r, x, y, z, rotX = 0, rotY = 0, rotZ = 0, arc = Math.PI * 2, radial = 8, tubular = 24) {
  const g = new THREE.TorusGeometry(R, r, radial, tubular, arc);
  if (rotX || rotY || rotZ) {
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rotX, rotY, rotZ)));
  }
  g.translate(x, y, z);
  return g;
}

function interpProfile(points, y) {
  if (y <= points[0][1]) return points[0][0];
  for (let i = 1; i < points.length; i++) {
    const [r1, y1] = points[i];
    const [r0, y0] = points[i - 1];
    if (y <= y1) return lerp(r0, r1, (y - y0) / Math.max(1e-6, y1 - y0));
  }
  return points[points.length - 1][0];
}

/** Width scale for the torso at height y, from the build option. */
function torsoFactor(y, J, hb) {
  const waistF = hb.waist;
  const chestF = hb.shoulder;
  const hipF = (hb.waist + 1) / 2;
  const w0 = J.spine.y - 0.10;
  const w1 = J.spine.y + 0.02;
  if (y <= w0) return hipF;
  if (y <= w1) return lerp(hipF, waistF, (y - w0) / (w1 - w0));
  if (y <= J.chest.y) return lerp(waistF, chestF, (y - w1) / Math.max(1e-6, J.chest.y - w1));
  return chestF;
}

/** Geometry bucket: one list per material slot, with an optional forced bone. */
class Bucket {
  constructor() {
    this.map = new Map();
  }

  add(slot, geometry, bone = null) {
    if (!geometry.getAttribute('uv')) {
      const n = geometry.getAttribute('position').count;
      geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    let list = this.map.get(slot);
    if (!list) {
      list = [];
      this.map.set(slot, list);
    }
    list.push({ geometry, bone });
  }
}
