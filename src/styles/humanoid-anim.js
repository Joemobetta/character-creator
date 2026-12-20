// ============================================================================
//  humanoid-anim.js — Idle / Walk / Run clips, canvas detail textures,
//  materials and the controls schema.
// ============================================================================

import * as THREE from 'three';
import {
  HEIGHT_OPTIONS, BUILD_OPTIONS, FACE_OPTIONS, EYE_OPTIONS, HAIR_OPTIONS,
  OUTFIT_OPTIONS, SHOE_OPTIONS, ACCESSORY_OPTIONS,
} from './humanoid.js';

// ---------------------------------------------------------------------------
//  Animations: Idle, Walk, Run (bone rotation tracks, 24 fps sampling)
// ---------------------------------------------------------------------------

function idlePose(p) {
  const s = Math.sin(p);
  return {
    rot: {
      Spine: [0.012 + 0.012 * s, 0.02 * Math.sin(p + 0.5), 0],
      Chest: [0.02 * s, 0, 0],
      Neck: [-0.01 * s, 0, 0],
      Head: [0.015 * Math.sin(p + 0.8), 0.05 * Math.sin(p * 0.5), 0.012 * s],
      UpperArm_L: [0.03 * s, 0, 0.14 + 0.02 * Math.sin(p * 2)],
      UpperArm_R: [0.03 * s, 0, -0.14 - 0.02 * Math.sin(p * 2)],
      LowerArm_L: [-0.12 - 0.03 * s, 0, 0],
      LowerArm_R: [-0.12 - 0.03 * s, 0, 0],
      UpperLeg_L: [0.02 * s, 0, 0.02],
      UpperLeg_R: [-0.02 * s, 0, -0.02],
      Hips: [0, 0.02 * Math.sin(p * 0.5), 0.012 * s],
    },
    hip: [0, 0.006 * s, 0],
  };
}

function walkPose(p) {
  const s = Math.sin(p);
  const kneeL = 0.85 * Math.pow(Math.max(0, Math.sin(p + 0.35)), 1.4);
  const kneeR = 0.85 * Math.pow(Math.max(0, Math.sin(p + Math.PI + 0.35)), 1.4);
  return {
    rot: {
      Hips: [0.02, 0.10 * s, 0.03 * s],
      Spine: [0.04, -0.07 * s, -0.01 * s],
      Chest: [0.02, -0.10 * s, 0],
      Neck: [0, 0.05 * s, 0],
      Head: [-0.02, 0.04 * s, 0],
      UpperLeg_L: [-0.48 * s, 0, 0],
      UpperLeg_R: [0.48 * s, 0, 0],
      LowerLeg_L: [kneeL, 0, 0],
      LowerLeg_R: [kneeR, 0, 0],
      Foot_L: [-0.10 * s, 0, 0],
      Foot_R: [0.10 * s, 0, 0],
      UpperArm_L: [0.42 * s, 0, 0.14],
      UpperArm_R: [-0.42 * s, 0, -0.14],
      LowerArm_L: [-0.30 - 0.20 * Math.max(0, s), 0, 0],
      LowerArm_R: [-0.30 - 0.20 * Math.max(0, -s), 0, 0],
    },
    hip: [0, -0.018 + 0.02 * Math.cos(p * 2), 0],
  };
}

function runPose(p) {
  const s = Math.sin(p);
  const kneeL = 0.25 + 1.35 * Math.pow(Math.max(0, Math.sin(p + 0.6)), 1.2);
  const kneeR = 0.25 + 1.35 * Math.pow(Math.max(0, Math.sin(p + Math.PI + 0.6)), 1.2);
  return {
    rot: {
      Hips: [0.10, 0.12 * s, 0.04 * s],
      Spine: [0.14, -0.09 * s, 0],
      Chest: [0.10, -0.14 * s, 0],
      Neck: [-0.10, 0.05 * s, 0],
      Head: [-0.12, 0, 0],
      UpperLeg_L: [-0.85 * s - 0.10, 0, 0],
      UpperLeg_R: [0.85 * s - 0.10, 0, 0],
      LowerLeg_L: [kneeL, 0, 0],
      LowerLeg_R: [kneeR, 0, 0],
      Foot_L: [0.15 * s, 0, 0],
      Foot_R: [-0.15 * s, 0, 0],
      UpperArm_L: [0.75 * s, 0, 0.16],
      UpperArm_R: [-0.75 * s, 0, -0.16],
      LowerArm_L: [-1.25 + 0.25 * s, 0, 0],
      LowerArm_R: [-1.25 - 0.25 * s, 0, 0],
    },
    hip: [0, -0.03 + 0.045 * Math.abs(Math.sin(p)), 0],
  };
}

function makeClip(name, duration, steps, poseFn, hipsBase) {
  const times = new Float32Array(steps + 1);
  const rot = new Map();
  let hipVals = null;
  const euler = new THREE.Euler();
  const q = new THREE.Quaternion();
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * duration;
    times[i] = t;
    const pose = poseFn((i / steps) * Math.PI * 2);
    const names = new Set(Object.keys(pose.rot || {}));
    if (!rot.size) for (const n of names) rot.set(n, new Float32Array((steps + 1) * 4));
    for (const n of names) {
      const r = pose.rot[n];
      euler.set(r[0], r[1], r[2]);
      q.setFromEuler(euler);
      if (!rot.has(n)) rot.set(n, new Float32Array((steps + 1) * 4));
      const arr = rot.get(n);
      arr[i * 4] = q.x; arr[i * 4 + 1] = q.y; arr[i * 4 + 2] = q.z; arr[i * 4 + 3] = q.w;
    }
    const hp = pose.hip || [0, 0, 0];
    if (!hipVals) hipVals = new Float32Array((steps + 1) * 3);
    hipVals[i * 3] = hipsBase.x + hp[0];
    hipVals[i * 3 + 1] = hipsBase.y + hp[1];
    hipVals[i * 3 + 2] = hipsBase.z + hp[2];
  }
  const tracks = [new THREE.VectorKeyframeTrack('Hips.position', times, hipVals)];
  for (const [n, arr] of rot) tracks.push(new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, times, arr));
  return new THREE.AnimationClip(name, duration, tracks);
}

export function buildClips(hipsBase) {
  return [
    makeClip('Idle', 2.4, 20, idlePose, hipsBase),
    makeClip('Walk', 1.0, 20, walkPose, hipsBase),
    makeClip('Run', 0.68, 16, runPose, hipsBase),
  ];
}

// ---------------------------------------------------------------------------
//  Textures and materials
// ---------------------------------------------------------------------------

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function detailTexture(kind, tone) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 256);
  const rnd = mulberry32(1234 + kind.length * 97 + (tone === 'anime' ? 11 : 0));

  if (kind === 'skin') {
    const a = tone === 'anime' ? 0.022 : 0.045;
    for (let i = 0; i < 1300; i++) {
      g.fillStyle = rnd() < 0.5 ? `rgba(120,70,50,${a})` : `rgba(255,240,225,${a})`;
      g.beginPath();
      g.arc(rnd() * 256, rnd() * 256, 1 + rnd() * (tone === 'anime' ? 1.4 : 2.8), 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === 'hair') {
    for (let i = 0; i < 420; i++) {
      const x = rnd() * 256;
      g.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(60,45,35,0.14)';
      g.lineWidth = 0.6 + rnd() * 1.6;
      g.beginPath();
      g.moveTo(x, -6);
      g.bezierCurveTo(x + (rnd() - 0.5) * 10, 80, x + (rnd() - 0.5) * 10, 170, x + (rnd() - 0.5) * 8, 262);
      g.stroke();
    }
  } else if (kind === 'fabric') {
    for (let i = 0; i < 256; i += 4) {
      g.fillStyle = 'rgba(0,0,0,0.045)';
      g.fillRect(i, 0, 1, 256);
      g.fillStyle = 'rgba(0,0,0,0.035)';
      g.fillRect(0, i, 256, 1);
    }
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(255,255,255,${0.05 + rnd() * 0.05})`;
      g.fillRect(rnd() * 256, rnd() * 256, 1.5, 1.5);
    }
  } else if (kind === 'denim') {
    for (let i = -256; i < 256; i += 3) {
      g.strokeStyle = 'rgba(0,0,0,0.05)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + 256, 256);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.05)';
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i - 256, 256);
      g.stroke();
    }
  } else {
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + rnd() * 0.04})`;
      g.fillRect(rnd() * 256, rnd() * 256, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function createHumanoidMaterials(tone = 'realistic') {
  const skinTex = detailTexture('skin', tone);
  const hairTex = detailTexture('hair', tone);
  const fabricTex = detailTexture('fabric', tone);
  const denimTex = detailTexture('denim', tone);
  const leatherTex = detailTexture('leather', tone);
  const std = (name, opts) => new THREE.MeshStandardMaterial({ name, color: 0xffffff, roughness: 0.8, metalness: 0, ...opts });
  return {
    skin: std('Skin', { map: skinTex, roughness: tone === 'anime' ? 0.5 : 0.58 }),
    hair: std('Hair', { map: hairTex, roughness: tone === 'anime' ? 0.42 : 0.6 }),
    outfit: std('Clothing_Main', { map: fabricTex, roughness: 0.86 }),
    accent: std('Clothing_Trim', { map: fabricTex, roughness: 0.84 }),
    pants: std('Pants', { map: denimTex, roughness: 0.88 }),
    shoes: std('Shoes', { map: leatherTex, roughness: 0.6 }),
    accessory: std('Accessory', { map: fabricTex, roughness: 0.75 }),
    shirt: std('Shirt', { map: fabricTex, roughness: 0.8, color: 0xf4f1ea }),
    eyeWhite: std('Eye_White', { color: 0xfbfbff, roughness: 0.25 }),
    iris: std('Eye_Iris', { roughness: 0.18 }),
    dark: std('Eye_Lash', { color: 0x1c1718, roughness: 0.5 }),
    lips: std('Lips', { roughness: 0.42, color: tone === 'anime' ? 0xd77b80 : 0xb05c58 }),
    metal: std('Metal_Trim', { color: 0x8b8f96, roughness: 0.32, metalness: 0.85 }),
  };
}

export function applyHumanoidColors(m, config) {
  const map = {
    skin: 'skin', hairColor: 'hair', outfitColor: 'outfit', accentColor: 'accent',
    pantsColor: 'pants', shoeColor: 'shoes', accessoryColor: 'accessory', irisColor: 'iris',
  };
  for (const key of Object.keys(map)) {
    const value = config[key];
    if (value && m[map[key]]) m[map[key]].color.set(value);
  }
}

// ---------------------------------------------------------------------------
//  Controls schema
// ---------------------------------------------------------------------------

export function makeCategories(p, tone) {
  return [
    {
      id: 'body', label: 'Body',
      controls: [
        { type: 'option', key: 'height', label: 'Height', options: HEIGHT_OPTIONS },
        { type: 'option', key: 'build', label: 'Build', options: BUILD_OPTIONS },
        { type: 'color', key: 'skin', label: 'Skin tone', palette: p.skin },
      ],
    },
    {
      id: 'face', label: 'Face',
      controls: [
        { type: 'option', key: 'face', label: 'Face shape', options: FACE_OPTIONS },
        { type: 'option', key: 'eyes', label: 'Eyes', options: EYE_OPTIONS[tone] },
        { type: 'color', key: 'irisColor', label: 'Eye color', palette: p.iris },
      ],
    },
    {
      id: 'hair', label: 'Hair',
      controls: [
        { type: 'option', key: 'hair', label: 'Style', options: HAIR_OPTIONS },
        { type: 'color', key: 'hairColor', label: 'Color', palette: p.hair },
      ],
    },
    {
      id: 'outfit', label: 'Outfit',
      controls: [
        { type: 'option', key: 'outfit', label: 'Outfit', options: OUTFIT_OPTIONS },
        { type: 'color', key: 'outfitColor', label: 'Main color', palette: p.outfit },
        { type: 'color', key: 'accentColor', label: 'Trim color', palette: p.accent },
        { type: 'color', key: 'pantsColor', label: 'Pants / legs', palette: p.pants },
      ],
    },
    {
      id: 'shoes', label: 'Shoes',
      controls: [
        { type: 'option', key: 'shoes', label: 'Style', options: SHOE_OPTIONS },
        { type: 'color', key: 'shoeColor', label: 'Color', palette: p.shoes },
      ],
    },
    {
      id: 'extras', label: 'Extras',
      controls: [
        { type: 'option', key: 'accessory', label: 'Accessory', options: ACCESSORY_OPTIONS },
        { type: 'color', key: 'accessoryColor', label: 'Color', palette: p.accessory },
      ],
    },
  ];
}
