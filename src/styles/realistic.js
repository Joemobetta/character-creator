// ============================================================================
//  realistic.js — Realistic style. Modern game look: natural human proportions
//  (about 7.4 heads tall), sculpted face with nose, lips and ears, textured
//  skin and cloth, practical outfits. Smooth skinned meshes with Idle / Walk /
//  Run clips. Faces +Z, feet at y = 0.
// ============================================================================

import { buildHumanoid, createHumanoidMaterials, applyHumanoidColors, makeCategories } from './humanoid-build.js';

const SKIN = [
  { name: 'Fair', hex: '#f1d0b5' },
  { name: 'Light', hex: '#e4b794' },
  { name: 'Tan', hex: '#c98f6b' },
  { name: 'Olive', hex: '#b98a62' },
  { name: 'Bronze', hex: '#9c6a48' },
  { name: 'Brown', hex: '#7a4e33' },
  { name: 'Deep', hex: '#5a3826' },
  { name: 'Rich', hex: '#3f281d' },
];

const HAIR = [
  { name: 'Black', hex: '#1e1b1a' },
  { name: 'Dark brown', hex: '#3a2a20' },
  { name: 'Brown', hex: '#5c3b24' },
  { name: 'Auburn', hex: '#7a3b22' },
  { name: 'Blonde', hex: '#d9b166' },
  { name: 'Platinum', hex: '#e8e1cf' },
  { name: 'Red', hex: '#a3341f' },
  { name: 'Gray', hex: '#9a9a9a' },
  { name: 'White', hex: '#e8e8e8' },
];

const IRIS = [
  { name: 'Brown', hex: '#5a3a22' },
  { name: 'Hazel', hex: '#7a6a3a' },
  { name: 'Green', hex: '#4f7a4a' },
  { name: 'Blue', hex: '#4a7a9e' },
  { name: 'Gray', hex: '#7a8a94' },
  { name: 'Amber', hex: '#b07a2a' },
  { name: 'Dark', hex: '#2c2420' },
];

const OUTFIT = [
  { name: 'Navy', hex: '#2f3f5e' },
  { name: 'Slate', hex: '#4a5568' },
  { name: 'Olive', hex: '#5c6444' },
  { name: 'Burgundy', hex: '#6e2b33' },
  { name: 'Charcoal', hex: '#2b2e34' },
  { name: 'Sand', hex: '#c2b193' },
  { name: 'Cream', hex: '#ece5d8' },
  { name: 'Steel', hex: '#5b7286' },
  { name: 'Rust', hex: '#a04a2a' },
  { name: 'Forest', hex: '#2f4f3a' },
  { name: 'Plum', hex: '#553a5e' },
  { name: 'White', hex: '#f4f2ec' },
];

const ACCENT = [
  { name: 'Off-white', hex: '#e9e4d8' },
  { name: 'Black', hex: '#1d1f22' },
  { name: 'Tan', hex: '#b89364' },
  { name: 'Navy', hex: '#27344f' },
  { name: 'Red', hex: '#a6332b' },
  { name: 'Olive', hex: '#6a7048' },
  { name: 'Gray', hex: '#8b8f94' },
  { name: 'Gold', hex: '#c9a24a' },
  { name: 'Teal', hex: '#2f6f72' },
  { name: 'Charcoal', hex: '#33363b' },
];

const PANTS = [
  { name: 'Indigo', hex: '#2f3a52' },
  { name: 'Black', hex: '#24262a' },
  { name: 'Charcoal', hex: '#3a3d42' },
  { name: 'Khaki', hex: '#9c8a66' },
  { name: 'Olive', hex: '#545c3e' },
  { name: 'Gray', hex: '#6f747a' },
  { name: 'Brown', hex: '#5a4332' },
  { name: 'Navy', hex: '#26314a' },
  { name: 'Stone', hex: '#b3a88f' },
  { name: 'Wine', hex: '#5c2c35' },
];

const SHOES = [
  { name: 'White', hex: '#e9e6df' },
  { name: 'Black', hex: '#1b1c1f' },
  { name: 'Brown', hex: '#5a3d28' },
  { name: 'Tan', hex: '#a97c4c' },
  { name: 'Gray', hex: '#7c8086' },
  { name: 'Navy', hex: '#2a3550' },
  { name: 'Red', hex: '#9c3228' },
  { name: 'Olive', hex: '#5a6140' },
];

const ACCESSORY = [
  { name: 'Black', hex: '#1c1d20' },
  { name: 'Navy', hex: '#26314a' },
  { name: 'Olive', hex: '#545c3e' },
  { name: 'Tan', hex: '#a97c4c' },
  { name: 'Gray', hex: '#6f747a' },
  { name: 'Red', hex: '#9c3228' },
  { name: 'Cream', hex: '#e9e4d8' },
  { name: 'Brown', hex: '#5a3d28' },
];

export const REALISTIC_SPEC = {
  hipY: 0.96,
  spineY: 1.08,
  chestY: 1.24,
  neckY: 1.48,
  headBaseY: 1.55,
  headY: 1.68,
  headW: 0.105,
  headH: 0.128,
  headD: 0.112,
  shX: 0.185,
  shY: 1.44,
  elbowDx: 0.09,
  elbowY: 1.185,
  wristDx: 0.06,
  wristY: 0.95,
  handDx: 0.025,
  handLen: 0.16,
  hipX: 0.095,
  kneeY: 0.52,
  ankleX: 0.11,
  ankleY: 0.10,
  depth: 0.62,
  torso: [
    [0.001, 0.85], [0.13, 0.86], [0.165, 0.92], [0.166, 0.99], [0.142, 1.08],
    [0.150, 1.17], [0.172, 1.27], [0.183, 1.36], [0.172, 1.42], [0.12, 1.465],
    [0.06, 1.485], [0.001, 1.495],
  ],
  ears: true,
  eyeStyle: 'real',
  eyeShapes: {
    almond: { white: [0.021, 0.0125, 0.010], iris: [0.0095, 0.0095], gap: 0.041, up: 0.006, tilt: 0.10, lash: [0.024, 0.0032], brow: [0.027, 0.0045], browY: 0.043 },
    round: { white: [0.020, 0.0155, 0.011], iris: [0.0105, 0.0105], gap: 0.041, up: 0.008, tilt: 0.04, lash: [0.023, 0.0034], brow: [0.026, 0.0045], browY: 0.048 },
    sharp: { white: [0.0235, 0.010, 0.010], iris: [0.009, 0.009], gap: 0.042, up: 0.006, tilt: 0.22, lash: [0.026, 0.003], brow: [0.029, 0.0045], browY: 0.040 },
  },
};

export const DEFAULT_CONFIG = {
  height: 'average',
  build: 'athletic',
  face: 'oval',
  skin: '#c98f6b',
  eyes: 'almond',
  irisColor: '#4a7a9e',
  hair: 'short',
  hairColor: '#3a2a20',
  outfit: 'jacket',
  outfitColor: '#2f3f5e',
  accentColor: '#e9e4d8',
  pantsColor: '#2f3a52',
  shoes: 'sneakers',
  shoeColor: '#e9e6df',
  accessory: 'none',
  accessoryColor: '#1c1d20',
};

export const realistic = {
  id: 'realistic',
  name: 'Realistic',
  blurb: 'Modern game look: sculpted face, natural proportions, textured skin and cloth.',
  fileBase: 'realistic-character',
  categories: makeCategories(
    { skin: SKIN, hair: HAIR, iris: IRIS, outfit: OUTFIT, accent: ACCENT, pants: PANTS, shoes: SHOES, accessory: ACCESSORY },
    'realistic',
  ),
  defaults: DEFAULT_CONFIG,
  createMaterials: () => createHumanoidMaterials('realistic'),
  applyColors: applyHumanoidColors,
  build: (config, materials) => buildHumanoid(config, materials, REALISTIC_SPEC),
};
