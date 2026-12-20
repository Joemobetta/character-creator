// ============================================================================
//  humanoid-rig.js — skeleton, skin weights and the body builders (legs,
//  shoes, torso, outfits, arms and sleeves).
// ============================================================================

import * as THREE from 'three';
import { V, lerp, clamp, ellipsoid, lock, oriented, limbBetween, lathe, torus } from './humanoid.js';

const interpProfile = (points, y) => {
  if (y <= points[0][1]) return points[0][0];
  for (let i = 1; i < points.length; i++) {
    const [r1, y1] = points[i];
    const [r0, y0] = points[i - 1];
    if (y <= y1) return lerp(r0, r1, (y - y0) / Math.max(1e-6, y1 - y0));
  }
  return points[points.length - 1][0];
};

const torsoFactor = (y, J, hb) => {
  const waistF = hb.waist;
  const chestF = hb.shoulder;
  const hipF = (hb.waist + 1) / 2;
  const w0 = J.spine.y - 0.10;
  const w1 = J.spine.y + 0.02;
  if (y <= w0) return hipF;
  if (y <= w1) return lerp(hipF, waistF, (y - w0) / (w1 - w0));
  if (y <= J.chest.y) return lerp(waistF, chestF, (y - w1) / Math.max(1e-6, J.chest.y - w1));
  return chestF;
};

// ---------------------------------------------------------------------------
//  Rig: 19 bones with real skin weights, so joints bend smoothly
// ---------------------------------------------------------------------------

export function makeJoints(spec) {
  return {
    hips: V(0, spec.hipY),
    spine: V(0, spec.spineY),
    chest: V(0, spec.chestY),
    neck: V(0, spec.neckY),
    head: V(0, spec.headBaseY),
    headCenter: V(0, spec.headY),
    headR: [spec.headW, spec.headH, spec.headD],
    headBaseY: spec.headBaseY,
    shX: spec.shX,
    shY: spec.shY,
    elbow: V(spec.shX + spec.elbowDx, spec.elbowY),
    wrist: V(spec.shX + spec.elbowDx + spec.wristDx, spec.wristY),
    handTip: V(spec.shX + spec.elbowDx + spec.wristDx + spec.handDx, spec.wristY - spec.handLen),
    hipX: spec.hipX,
    knee: V(spec.hipX + 0.01, spec.kneeY, 0.006),
    ankle: V(spec.ankleX, spec.ankleY),
    toe: V(spec.ankleX, spec.ankleY - 0.06, 0.17),
  };
}

export function createRig(J) {
  const left = (v) => V(-v.x, v.y, v.z);
  const right = (v) => V(v.x, v.y, v.z);
  const shBase = (s) => V(s * J.shX * 0.45, J.shY);
  const upper = (s) => V(s * J.shX, J.shY);
  const lower = (s) => V(s * J.elbow.x, J.elbow.y, J.elbow.z);
  const hand = (s) => V(s * J.wrist.x, J.wrist.y, J.wrist.z);
  const tip = (s) => V(s * J.handTip.x, J.handTip.y, J.handTip.z);
  const leg = (s) => V(s * J.hipX, J.hips.y);
  const knee = (s) => V(s * J.knee.x, J.knee.y, J.knee.z);
  const ankle = (s) => V(s * J.ankle.x, J.ankle.y);
  const toe = (s) => V(s * J.toe.x, J.toe.y, J.toe.z);
  const headTop = V(0, J.headCenter.y + J.headR[1] * 1.25);

  const defs = [
    ['Hips', null, J.hips, J.spine, 0],
    ['Spine', 'Hips', J.spine, J.chest, 0],
    ['Chest', 'Spine', J.chest, J.neck, 0],
    ['Neck', 'Chest', J.neck, J.head, 0],
    ['Head', 'Neck', J.head, headTop, 0],
  ];
  for (const [side, s, sg] of [['L', 0, -1], ['R', 1, 1]]) {
    defs.push(
      [`Shoulder_${side}`, 'Chest', shBase(sg), upper(sg), s],
      [`UpperArm_${side}`, `Shoulder_${side}`, upper(sg), lower(sg), s],
      [`LowerArm_${side}`, `UpperArm_${side}`, lower(sg), hand(sg), s],
      [`Hand_${side}`, `LowerArm_${side}`, hand(sg), tip(sg), s],
    );
  }
  for (const [side, sg] of [['L', -1], ['R', 1]]) {
    defs.push(
      [`UpperLeg_${side}`, 'Hips', leg(sg), knee(sg), sg],
      [`LowerLeg_${side}`, `UpperLeg_${side}`, knee(sg), ankle(sg), sg],
      [`Foot_${side}`, `LowerLeg_${side}`, ankle(sg), toe(sg), sg],
    );
  }

  const bones = {};
  const list = [];
  const segs = [];
  for (const [name, parent, head, tail, side] of defs) {
    const b = new THREE.Bone();
    b.name = name;
    b.userData.world = head.clone();
    const pw = parent ? bones[parent].userData.world : V(0, 0, 0);
    b.position.set(head.x - pw.x, head.y - pw.y, head.z - pw.z);
    bones[name] = b;
    list.push(b);
    segs.push({ name, index: list.length - 1, a: head, b: tail, side });
  }
  for (const [name, parent] of defs) {
    if (parent) bones[parent].add(bones[name]);
  }
  return { bones, list, segs };
}

export function skinGeometry(geo, rig, forcedName) {
  const pos = geo.getAttribute('position');
  const n = pos.count;
  const idx = new Uint16Array(n * 4);
  const wts = new Float32Array(n * 4);
  const forced = forcedName && rig.bones[forcedName] ? rig.segs.find((s) => s.name === forcedName).index : -1;
  const p = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ap = new THREE.Vector3();
  const q = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (forced >= 0) {
      idx[o] = forced;
      wts[o] = 1;
      continue;
    }
    p.fromBufferAttribute(pos, i);
    const best = [];
    for (const s of rig.segs) {
      if (s.side < 0 && p.x > 0.035) continue;
      if (s.side > 0 && p.x < -0.035) continue;
      ab.subVectors(s.b, s.a);
      const t = clamp(ap.subVectors(p, s.a).dot(ab) / Math.max(1e-8, ab.lengthSq()), 0, 1);
      const d = q.copy(s.a).addScaledVector(ab, t).distanceTo(p);
      best.push([s.index, d]);
    }
    best.sort((a, b) => a[1] - b[1]);
    const top = best.slice(0, 3);
    let sum = 0;
    const ws = top.map(([, d]) => {
      const w = 1 / Math.pow(d + 0.015, 5);
      sum += w;
      return w;
    });
    for (let k = 0; k < top.length; k++) {
      idx[o + k] = top[k][0];
      wts[o + k] = ws[k] / sum;
    }
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4));
  return geo;
}

export function headDims(ctx) {
  const { J, face } = ctx;
  const [hw, hh, hd] = J.headR;
  return {
    C: J.headCenter,
    rx: hw * face.w,
    ry: hh * face.h,
    rz: hd * face.d,
    jaw: face.jaw,
  };
}

export function eyeShapeFor(ctx) {
  const shapes = ctx.spec.eyeShapes;
  return shapes[ctx.config.eyes] || shapes[Object.keys(shapes)[0]];
}

// ---------------------------------------------------------------------------
//  Legs and shoes
// ---------------------------------------------------------------------------

function buildShoe(ctx, s, ankle, side) {
  const { B, config } = ctx;
  const x = ankle.x;
  const bone = `Foot_${side}`;
  const shoe = config.shoes;
  if (shoe === 'boots') {
    B.add('shoes', ellipsoid(0.062, 0.024, 0.142, x, 0.024, 0.052, 16, 8), bone);
    B.add('shoes', ellipsoid(0.056, 0.062, 0.118, x, 0.075, 0.038, 16, 10), bone);
    B.add('shoes', limbBetween(ankle.clone().add(V(0, -0.02, 0)), ankle.clone().add(V(0, 0.17, 0)), 0.052, 0.058, 14), bone);
    B.add('accent', oriented(0.062, 0.016, 0.062, ankle.clone().add(V(0, 0.17, 0)), V(0, 1, 0), 14, 8), bone);
  } else if (shoe === 'dress') {
    B.add('shoes', ellipsoid(0.055, 0.018, 0.135, x, 0.018, 0.050, 16, 8), bone);
    B.add('shoes', ellipsoid(0.050, 0.048, 0.108, x, 0.058, 0.032, 16, 8), bone);
    B.add('shoes', ellipsoid(0.040, 0.050, 0.045, x, 0.095, -0.02, 12, 8), bone);
  } else {
    B.add('shirt', ellipsoid(0.060, 0.022, 0.140, x, 0.022, 0.052, 16, 8), bone);
    B.add('shoes', ellipsoid(0.055, 0.055, 0.115, x, 0.070, 0.036, 16, 10), bone);
    B.add('shoes', ellipsoid(0.045, 0.060, 0.050, x, 0.10, -0.015, 12, 8), bone);
    B.add('accent', ellipsoid(0.052, 0.030, 0.060, x, 0.070, 0.085, 12, 8), bone);
    for (let i = 0; i < 2; i++) {
      B.add('accent', ellipsoid(0.030, 0.006, 0.010, x, 0.112 - i * 0.012, 0.045 - i * 0.03, 8, 6), bone);
    }
  }
}

export function buildLegs(ctx) {
  const { B, config, J, hb } = ctx;
  const lr = hb.limb;
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'L' : 'R';
    const hip = V(s * J.hipX, J.hips.y);
    const knee = V(s * J.knee.x, J.knee.y, J.knee.z);
    const ankle = V(s * J.ankle.x, J.ankle.y);
    B.add('skin', limbBetween(hip, knee, 0.080 * lr, 0.057 * lr));
    B.add('skin', limbBetween(knee, ankle, 0.056 * lr, 0.038 * lr));
    const o = config.outfit;
    if (o !== 'dress') {
      B.add('pants', limbBetween(hip, knee, 0.092 * lr, 0.068 * lr));
      if (o === 'sporty') {
        const cut = knee.clone().lerp(ankle, 0.30);
        B.add('pants', limbBetween(knee, cut, 0.070 * lr, 0.062 * lr));
      } else {
        B.add('pants', limbBetween(knee, ankle, 0.068 * lr, 0.048 * lr));
      }
    }
    buildShoe(ctx, s, ankle, side);
  }
}

// ---------------------------------------------------------------------------
//  Torso and outfits
// ---------------------------------------------------------------------------

export function buildTorso(ctx) {
  const { B, config, J, spec, hb } = ctx;
  const o = config.outfit;
  const inflate = { tee: 0.008, hoodie: 0.028, jacket: 0.022, suit: 0.018, dress: 0.008, sporty: 0.008 }[o] ?? 0.012;
  const depth = spec.depth * hb.depth + (inflate > 0.02 ? 0.03 : 0.01);
  const frontZ = (y) => (interpProfile(spec.torso, y) * torsoFactor(y, J, hb) + inflate) * depth;

  if (o !== 'dress') {
    const hipF = (hb.waist + 1) / 2;
    const raw = [
      [0.001, J.hips.y - 0.155], [0.105, J.hips.y - 0.15], [0.158, J.hips.y - 0.075],
      [0.170, J.hips.y], [0.163, J.hips.y + 0.07], [0.140, J.hips.y + 0.105], [0.001, J.hips.y + 0.11],
    ];
    const pts = raw.map(([r, y]) => [r > 0.005 ? r * hipF + inflate : 0.001, y]);
    B.add('pants', lathe(pts, 22, spec.depth * hb.depth + 0.004));
  }

  const pts = spec.torso.map(([r, y]) => {
    const f = torsoFactor(y, J, hb);
    return [r > 0.005 ? r * f + inflate : 0.001, y];
  });
  B.add('outfit', lathe(pts, 24, depth));

  if (o === 'hoodie') {
    const zn = frontZ(J.neck.y - 0.12);
    for (const s of [-1, 1]) {
      B.add('accent', limbBetween(V(s * 0.035, J.neck.y - 0.05, zn - 0.01), V(s * 0.042, J.neck.y - 0.20, zn + 0.012), 0.0055, 0.0055, 6));
    }
    B.add('outfit', ellipsoid(0.10, 0.062, 0.05, 0, J.neck.y - 0.02, -0.075, 18, 12));
  } else if (o === 'jacket') {
    B.add('accent', torus(0.085, 0.02, 0, J.neck.y - 0.015, -0.005, Math.PI / 2, 0, 0, Math.PI * 2, 8, 22));
    const yTop = J.neck.y - 0.06;
    const yBot = J.hips.y + 0.06;
    B.add('accent', limbBetween(V(0, yTop, frontZ(yTop) + 0.004), V(0, yBot, frontZ(yBot) + 0.002), 0.013, 0.013, 8));
    for (const s of [-1, 1]) {
      B.add('accent', ellipsoid(0.04, 0.012, 0.015, s * 0.10, J.hips.y + 0.14, frontZ(J.hips.y + 0.14) - 0.02, 10, 6));
    }
  } else if (o === 'suit') {
    const yT = J.neck.y - 0.07;
    const mid = (J.chest.y + yT) / 2;
    B.add('shirt', ellipsoid(0.042, 0.15, 0.015, 0, mid + 0.02, frontZ(J.chest.y) - 0.003, 12, 10));
    for (const s of [-1, 1]) {
      const lap = lock(0.030, 0.125, 0.014, 0, 0, 0, 0, 0, 0, 12, 8);
      lap.rotateZ(-s * 0.32);
      lap.rotateY(-s * 0.18);
      lap.translate(s * 0.052, mid + 0.01, frontZ(J.chest.y) + 0.004);
      B.add('accent', lap);
    }
    B.add('accent', lock(0.016, 0.11, 0.012, 0, mid - 0.02, frontZ(J.chest.y) + 0.012, 0, 0, 0, 10, 8));
  } else if (o === 'dress') {
    const wY = J.spine.y - 0.01;
    const bottom = J.knee.y + 0.02;
    const sk = [
      [0.001, bottom], [0.30, bottom], [0.285, bottom + 0.05], [0.235, (bottom + wY) / 2],
      [0.175, wY - 0.10], [0.148, wY], [0.14, wY + 0.03], [0.001, wY + 0.04],
    ];
    B.add('outfit', lathe(sk, 26, 0.82), 'Hips');
    const belt = new THREE.TorusGeometry(0.152, 0.016, 8, 26);
    belt.rotateX(Math.PI / 2);
    belt.scale(1, 1, 0.66);
    belt.translate(0, wY, 0);
    B.add('accent', belt, 'Spine');
  } else if (o === 'sporty') {
    B.add('accent', torus(0.080, 0.016, 0, J.neck.y - 0.02, -0.005, Math.PI / 2, 0, 0, Math.PI * 2, 8, 22));
  } else if (o === 'tee') {
    B.add('accent', torus(0.078, 0.012, 0, J.neck.y - 0.025, -0.005, Math.PI / 2, 0, 0, Math.PI * 2, 8, 22));
  }
}

// ---------------------------------------------------------------------------
//  Arms, hands and sleeves
// ---------------------------------------------------------------------------

export function buildArms(ctx) {
  const { B, config, J, hb } = ctx;
  const lr = hb.limb;
  const longSleeve = ['hoodie', 'jacket', 'suit', 'sporty'].includes(config.outfit);
  for (const s of [-1, 1]) {
    const Sh = V(s * J.shX, J.shY);
    const E = V(s * J.elbow.x, J.elbow.y, J.elbow.z);
    const W = V(s * J.wrist.x, J.wrist.y, J.wrist.z);
    const T = V(s * J.handTip.x, J.handTip.y, J.handTip.z);

    B.add('skin', limbBetween(Sh, E, 0.050 * lr, 0.043 * lr));
    B.add('skin', limbBetween(E, W, 0.042 * lr, 0.033 * lr));

    const dirH = T.clone().sub(W).normalize();
    const Hc = W.clone().addScaledVector(dirH, 0.055);
    B.add('skin', oriented(0.040 * lr, 0.070, 0.030 * lr, Hc, dirH, 14, 10));
    B.add('skin', ellipsoid(0.013 * lr, 0.028, 0.015 * lr, Hc.x - s * 0.035 * lr, Hc.y + 0.010, Hc.z + 0.018, 8, 6));

    const rIn = Sh.clone().add(V(-s * 0.015, 0.005, 0));
    if (longSleeve) {
      B.add('outfit', limbBetween(rIn, E, 0.068 * lr, 0.057 * lr));
      const Wc = E.clone().lerp(W, 0.92);
      B.add('outfit', limbBetween(E, Wc, 0.056 * lr, 0.046 * lr));
      const dirF = W.clone().sub(E).normalize();
      B.add('accent', oriented(0.048 * lr, 0.014, 0.048 * lr, Wc, dirF, 12, 8));
      if (config.outfit === 'sporty') {
        const off = V(s * 0.050 * lr, 0, 0);
        B.add('accent', limbBetween(rIn.clone().add(off), E.clone().lerp(Sh, 0.15).add(off), 0.010, 0.010, 6));
      }
    } else {
      const Ee = Sh.clone().lerp(E, 0.55);
      B.add('outfit', limbBetween(rIn, Ee, 0.066 * lr, 0.060 * lr));
      B.add('accent', oriented(0.060 * lr, 0.012, 0.060 * lr, Ee, E.clone().sub(Sh).normalize(), 12, 8));
    }
  }
}
