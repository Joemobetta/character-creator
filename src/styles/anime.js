// ============================================================================
//  anime.js — Anime style. Stylised game proportions: larger head, slim body,
//  big expressive eyes, bold hair shapes, clean bright colours. Smooth skinned
//  meshes, canvas textures, Idle / Walk / Run clips. Faces +Z, feet at y = 0.
// ============================================================================

import { buildHumanoid, createHumanoidMaterials, applyHumanoidColors, makeCategories } from './humanoid-build.js';

const SKIN = [
  { name: 'Porcelain', hex: '#fbe3d1' },
  { name: 'Sand', hex: '#f3cba8' },
  { name: 'Honey', hex: '#e0aa7c' },
  { name: 'Bronze', hex: '#c08a5c' },
  { name: 'Umber', hex: '#93603e' },
  { name: 'Espresso', hex: '#66422d' },
];

const HAIR = [
  { name: 'Ink', hex: '#22202b' },
  { name: 'Espresso', hex: '#402c22' },
  { name: 'Chestnut', hex: '#6a4327' },
  { name: 'Blonde', hex: '#f0cf72' },
  { name: 'Silver', hex: '#d9dde8' },
  { name: 'Sakura', hex: '#f39ab8' },
  { name: 'Crimson', hex: '#c93a4c' },
  { name: 'Sunset', hex: '#f08a3e' },
  { name: 'Sky', hex: '#5aa9e6' },
  { name: 'Mint', hex: '#67d4ad' },
  { name: 'Violet', hex: '#8b6ce8' },
  { name: 'Midnight', hex: '#3a4a9a' },
];

const IRIS = [
  { name: 'Azur', hex: '#3b8be0' },
  { name: 'Amber', hex: '#d9962e' },
  { name: 'Emerald', hex: '#2f9e6e' },
  { name: 'Crimson', hex: '#c83a4a' },
  { name: 'Violet', hex: '#7f5be0' },
  { name: 'Rose', hex: '#d95c94' },
  { name: 'Gold', hex: '#e6bd3c' },
  { name: 'Steel', hex: '#5f7089' },
];

const OUTFIT = [
  { name: 'Cream', hex: '#f4efe6' },
  { name: 'Paper', hex: '#fbfaf7' },
  { name: 'Sky', hex: '#4a90e2' },
  { name: 'Ember', hex: '#d9542f' },
  { name: 'Rose', hex: '#e26a9a' },
  { name: 'Violet', hex: '#8358d6' },
  { name: 'Mint', hex: '#4fbf94' },
  { name: 'Teal', hex: '#2c9a92' },
  { name: 'Amber', hex: '#f0a12d' },
  { name: 'Navy', hex: '#2f3f70' },
  { name: 'Ink', hex: '#2b2f3a' },
  { name: 'Lemon', hex: '#f2d95c' },
];

const ACCENT = [
  { name: 'Navy', hex: '#3b4a86' },
  { name: 'Crimson', hex: '#c03a3a' },
  { name: 'Ink', hex: '#2b2f3a' },
  { name: 'Cream', hex: '#f4efe6' },
  { name: 'Gold', hex: '#e6bd3c' },
  { name: 'Teal', hex: '#2c9a92' },
  { name: 'Rose', hex: '#e26a9a' },
  { name: 'Violet', hex: '#8358d6' },
  { name: 'Emerald', hex: '#2f9e6e' },
  { name: 'Slate', hex: '#5a6478' },
  { name: 'Ember', hex: '#d9542f' },
  { name: 'Sand', hex: '#d8c7a8' },
];

const PANTS = [
  { name: 'Ink', hex: '#23262e' },
  { name: 'Navy', hex: '#2f3f70' },
  { name: 'Gray', hex: '#8a919c' },
  { name: 'White', hex: '#ece9e2' },
  { name: 'Sand', hex: '#c9b48e' },
  { name: 'Rose', hex: '#e8a6bd' },
  { name: 'Sky', hex: '#7fb4e6' },
  { name: 'Teal', hex: '#3f8f8a' },
  { name: 'Olive', hex: '#6a7a44' },
  { name: 'Brown', hex: '#6b4a33' },
];

const SHOES = [
  { name: 'White', hex: '#f2efe9' },
  { name: 'Black', hex: '#1d1f24' },
  { name: 'Red', hex: '#c8402f' },
  { name: 'Navy', hex: '#2f3f70' },
  { name: 'Pink', hex: '#e88fb0' },
  { name: 'Tan', hex: '#c69a63' },
  { name: 'Gray', hex: '#8a919c' },
  { name: 'Brown', hex: '#5a3826' },
];

const ACCESSORY = [
  { name: 'Ink', hex: '#23262e' },
  { name: 'Cream', hex: '#f4efe6' },
  { name: 'Red', hex: '#c03a3a' },
  { name: 'Sky', hex: '#4a90e2' },
  { name: 'Rose', hex: '#e88fb0' },
  { name: 'Gold', hex: '#e6bd3c' },
  { name: 'Teal', hex: '#2c9a92' },
  { name: 'Violet', hex: '#8358d6' },
  { name: 'Olive', hex: '#6a7a44' },
];

export const ANIME_SPEC = {
  hipY: 0.93,
  spineY: 1.04,
  chestY: 1.19,
  neckY: 1.40,
  headBaseY: 1.47,
  headY: 1.59,
  headW: 0.127,
  headH: 0.145,
  headD: 0.125,
  shX: 0.155,
  shY: 1.365,
  elbowDx: 0.078,
  elbowY: 1.10,
  wristDx: 0.05,
  wristY: 0.87,
  handDx: 0.022,
  handLen: 0.14,
  hipX: 0.085,
  kneeY: 0.48,
  ankleX: 0.098,
  ankleY: 0.09,
  depth: 0.6,
  torso: [
    [0.001, 0.82], [0.115, 0.83], [0.145, 0.89], [0.144, 0.96], [0.116, 1.05],
    [0.120, 1.12], [0.136, 1.21], [0.144, 1.28], [0.135, 1.34], [0.09, 1.385],
    [0.045, 1.405], [0.001, 1.415],
  ],
  ears: false,
  eyeStyle: 'anime',
  eyeShapes: {
    round: { white: [0.034, 0.042, 0.016], iris: [0.025, 0.031], gap: 0.050, up: -0.004, tilt: 0.10, lash: [0.040, 0.0075], brow: [0.030, 0.0045], browY: 0.078 },
    sharp: { white: [0.037, 0.032, 0.016], iris: [0.024, 0.028], gap: 0.050, up: 0.000, tilt: 0.26, lash: [0.042, 0.0075], brow: [0.032, 0.0045], browY: 0.068 },
    soft: { white: [0.033, 0.035, 0.016], iris: [0.026, 0.030], gap: 0.050, up: -0.002, tilt: 0.02, lash: [0.038, 0.007], brow: [0.028, 0.004], browY: 0.070 },
  },
};

export const DEFAULT_CONFIG = {
  height: 'average',
  build: 'slim',
  face: 'sharp',
  skin: '#f3cba8',
  eyes: 'round',
  irisColor: '#3b8be0',
  hair: 'spiky',
  hairColor: '#5aa9e6',
  outfit: 'hoodie',
  outfitColor: '#d9542f',
  accentColor: '#f4efe6',
  pantsColor: '#23262e',
  shoes: 'sneakers',
  shoeColor: '#f2efe9',
  accessory: 'none',
  accessoryColor: '#23262e',
};

export const anime = {
  id: 'anime',
  name: 'Anime',
  blurb: 'Stylised hero: big eyes, bold hair, slim game proportions.',
  fileBase: 'anime-character',
  categories: makeCategories(
    { skin: SKIN, hair: HAIR, iris: IRIS, outfit: OUTFIT, accent: ACCENT, pants: PANTS, shoes: SHOES, accessory: ACCESSORY },
    'anime',
  ),
  defaults: DEFAULT_CONFIG,
  createMaterials: () => createHumanoidMaterials('anime'),
  applyColors: applyHumanoidColors,
  build: (config, materials) => buildHumanoid(config, materials, ANIME_SPEC),
};
