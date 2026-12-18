// ============================================================================
//  builder.js — turns a config object into one named THREE.Group.
//
//  Result hierarchy (root name "Character"):
//    Torso                       (from the outfit)
//    Hips, Leg_L, Leg_R
//    Shoe_L, Shoe_R              (one group per foot)
//    Arm_L, Arm_R                (Sleeve, Forearm, Hand, plus Tool on Arm_R)
//    Head                        (Head_Base, Jaw, Eye_L, Eye_R, Hair, Hat)
//    Backpack                    (optional)
// ============================================================================

import * as THREE from 'three';
import { HEADS, HAIRS, HATS, OUTFITS, SHOE_STYLES, BACKPACKS, TOOLS, BODY, COLOR_MATERIALS } from './parts.js';
import { box, cyl, taper, ico, mesh } from './shapes.js';

// [material slot used by the parts, name that shows up in Unity / Godot]
const MATERIAL_DEFS = [
  ['skin', 'Skin'],
  ['hair', 'Hair'],
  ['outfit', 'Clothing_Main'],
  ['accent', 'Clothing_Trim'],
  ['pants', 'Pants'],
  ['shoes', 'Shoes'],
  ['gear', 'Gear'],
  ['tool', 'Tool'],
  ['eyes', 'Eyes'],
  ['flame', 'Flame'],
];

/** Shared materials. Created once, recoloured whenever the config changes. */
export function createMaterials() {
  const m = {};
  for (const [slot, name] of MATERIAL_DEFS) {
    m[slot] = new THREE.MeshStandardMaterial({ name, color: 0xffffff, roughness: 0.82, metalness: 0, flatShading: true });
  }
  m.eyes.color.set(0x1b1d24);
  m.eyes.roughness = 0.35;
  m.tool.roughness = 0.5;
  m.flame.color.set(0xffb347);
  m.flame.emissive.set(0xff7a1a);
  m.flame.emissiveIntensity = 0.7;
  m.flame.roughness = 0.6;
  return m;
}

/** Copy the colour keys of a config onto the shared materials. */
export function applyColors(materials, config) {
  for (const key of Object.keys(COLOR_MATERIALS)) {
    const value = config[key];
    if (value) materials[COLOR_MATERIALS[key]].color.set(value);
  }
}

function find(list, id) {
  return list.find((item) => item.id === id) || list[0];
}

/** Build the full character for a config. */
export function buildCharacter(config, m) {
  const head = find(HEADS, config.head);
  const hair = find(HAIRS, config.hair);
  const hat = find(HATS, config.hat);
  const outfit = find(OUTFITS, config.outfit);
  const shoes = find(SHOE_STYLES, config.shoes);
  const backpack = find(BACKPACKS, config.backpack);
  const tool = find(TOOLS, config.tool);

  const root = new THREE.Group();
  root.name = 'Character';

  // Torso front line, used by backpack straps so they sit on the chest.
  const [zTop, zBot] = outfit.front;
  const frontZ = (y) => zTop - (zTop - zBot) * ((1.46 - y) / 0.60);
  const ctx = {
    m,
    fit: head.fit,
    covered: Boolean(hat.coversTop),
    frontZ,
    frontSlope: (zTop - zBot) / 0.60,
  };

  // --- Torso (outfit) ---
  root.add(outfit.build(ctx));

  // --- Hips and legs ---
  root.add(mesh('Hips', taper(0.235, 0.225, 0.14, 0.69), m.pants, [0, 0.86, 0]));
  root.add(mesh('Leg_L', taper(0.118, 0.098, 0.78, 1.04), m.pants, [-BODY.legX, 0.49, 0]));
  root.add(mesh('Leg_R', taper(0.118, 0.098, 0.78, 1.04), m.pants, [BODY.legX, 0.49, 0]));

  // --- Shoes ---
  for (const [side, x] of [['L', -BODY.legX], ['R', BODY.legX]]) {
    const foot = new THREE.Group();
    foot.name = `Shoe_${side}`;
    shoes.build(ctx, side, x).forEach((o) => foot.add(o));
    root.add(foot);
  }

  // --- Arms ---
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? -1 : 1;
    const arm = new THREE.Group();
    arm.name = `Arm_${side}`;
    arm.position.set(s * BODY.armX, BODY.shoulderY, 0);
    arm.rotation.z = s * BODY.armTilt;
    outfit.sleeve(ctx, side).forEach((o) => arm.add(o));
    if (outfit.bareForearm) {
      arm.add(mesh(`Forearm_${side}`, taper(0.08, 0.066, 0.31, 0.95), m.skin, [0, -0.35, 0]));
    }
    arm.add(mesh(`Hand_${side}`, ico(0.078, 1), m.skin, [0, -0.55, 0], [0, 0, 0], [1, 0.92, 1.05]));
    if (side === 'R') {
      const held = tool.build(ctx);
      if (held) {
        held.position.set(0, -0.552, 0.06);
        held.rotation.z = -BODY.armTilt - 0.16;
        arm.add(held);
      }
    }
    root.add(arm);
  }

  // --- Head, eyes, hair, hat ---
  const f = head.fit;
  const headGroup = new THREE.Group();
  headGroup.name = 'Head';
  headGroup.add(mesh('Neck', cyl(0.072, 0.088, 0.13, 8), m.skin, [0, 1.50, 0]));
  head.build(ctx).forEach((o) => headGroup.add(o));
  const eyeZ = f.face - 0.008;
  headGroup.add(mesh('Eye_L', box(0.03, 0.046, 0.032), m.eyes, [-f.eyeX, f.eyeY, eyeZ]));
  headGroup.add(mesh('Eye_R', box(0.03, 0.046, 0.032), m.eyes, [f.eyeX, f.eyeY, eyeZ]));
  const hairGroup = new THREE.Group();
  hairGroup.name = 'Hair';
  hair.build(ctx).forEach((o) => hairGroup.add(o));
  if (hairGroup.children.length) headGroup.add(hairGroup);
  const hatGroup = new THREE.Group();
  hatGroup.name = 'Hat';
  hat.build(ctx).forEach((o) => hatGroup.add(o));
  if (hatGroup.children.length) headGroup.add(hatGroup);
  root.add(headGroup);

  // --- Backpack ---
  const pack = backpack.build(ctx);
  if (pack) root.add(pack);

  return root;
}

/** Free the geometries of a character that is no longer shown. Materials are shared. */
export function disposeCharacter(root) {
  root.traverse((o) => {
    if (o.isMesh) o.geometry.dispose();
  });
}
