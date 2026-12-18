// ============================================================================
//  anime.js — Anime style. A stylised toon character with big eyes and a
//  cel-shaded look.
//
//  Preview materials are MeshToonMaterial with a 3-step gradient map. glTF has
//  no toon material, so every toon material carries a matching
//  MeshStandardMaterial in userData.exportMaterial. The export step swaps to
//  those, so the .glb opens cleanly in Unity and Godot with the same material
//  names (Skin, Hair, Clothing_Main, ...).
//
//  Units are metres. Feet rest at y = 0. The character faces +Z.
// ============================================================================

import * as THREE from 'three';
import { box, frustum, taper, ico, cone, cyl, dome, mesh } from '../shapes.js';

export const BODY = {
  shoulderY: 1.34,
  armX: 0.30,
  armTilt: 0.13,
  legX: 0.105,
};

function group(name, ...children) {
  const g = new THREE.Group();
  g.name = name;
  children.flat(3).forEach((c) => c && g.add(c));
  return g;
}

function find(list, id) {
  return list.find((item) => item.id === id) || list[0];
}

// ---------------------------------------------------------------------------
//  Colours
// ---------------------------------------------------------------------------

export const SKIN_TONES = [
  { name: 'Porcelain', hex: '#fbe3d1' },
  { name: 'Sand', hex: '#f3cba8' },
  { name: 'Honey', hex: '#e0aa7c' },
  { name: 'Bronze', hex: '#c08a5c' },
  { name: 'Umber', hex: '#93603e' },
  { name: 'Espresso', hex: '#66422d' },
];

export const HAIR_COLORS = [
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

export const EYE_COLORS = [
  { name: 'Azur', hex: '#3b8be0' },
  { name: 'Amber', hex: '#d9962e' },
  { name: 'Emerald', hex: '#2f9e6e' },
  { name: 'Crimson', hex: '#c83a4a' },
  { name: 'Violet', hex: '#7f5be0' },
  { name: 'Rose', hex: '#d95c94' },
  { name: 'Gold', hex: '#e6bd3c' },
  { name: 'Steel', hex: '#5f7089' },
];

export const OUTFIT_COLORS = [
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

export const ACCENT_COLORS = [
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

export const LEG_COLORS = [
  { name: 'White', hex: '#ece9e2' },
  { name: 'Ink', hex: '#23262e' },
  { name: 'Navy', hex: '#2f3f70' },
  { name: 'Gray', hex: '#8a919c' },
  { name: 'Sand', hex: '#c9b48e' },
  { name: 'Rose', hex: '#e8a6bd' },
  { name: 'Sky', hex: '#7fb4e6' },
  { name: 'Teal', hex: '#3f8f8a' },
  { name: 'Olive', hex: '#6a7a44' },
  { name: 'Brown', hex: '#6b4a33' },
];

export const SHOE_COLORS = [
  { name: 'Brown', hex: '#5a3826' },
  { name: 'Black', hex: '#1d1f24' },
  { name: 'Red', hex: '#c8402f' },
  { name: 'Navy', hex: '#2f3f70' },
  { name: 'White', hex: '#f2efe9' },
  { name: 'Pink', hex: '#e88fb0' },
  { name: 'Tan', hex: '#c69a63' },
  { name: 'Gray', hex: '#8a919c' },
];

export const GEAR_COLORS = [
  { name: 'Chestnut', hex: '#8a4d3a' },
  { name: 'Navy', hex: '#2f3f70' },
  { name: 'Black', hex: '#23262e' },
  { name: 'Red', hex: '#c03a3a' },
  { name: 'Pink', hex: '#e88fb0' },
  { name: 'Teal', hex: '#2c9a92' },
  { name: 'Gold', hex: '#e6bd3c' },
  { name: 'Cream', hex: '#f4efe6' },
  { name: 'Violet', hex: '#8358d6' },
  { name: 'Olive', hex: '#6a7a44' },
];

// Which config key paints which material slot.
export const COLOR_MATERIALS = {
  skin: 'skin',
  hairColor: 'hair',
  outfitColor: 'outfit',
  accentColor: 'accent',
  pantsColor: 'pants',
  shoeColor: 'shoes',
  gearColor: 'gear',
  irisColor: 'iris',
};

// ---------------------------------------------------------------------------
//  Materials: toon for the preview, standard for the .glb export
// ---------------------------------------------------------------------------

const MATERIAL_DEFS = [
  ['skin', 'Skin'],
  ['hair', 'Hair'],
  ['outfit', 'Clothing_Main'],
  ['accent', 'Clothing_Trim'],
  ['pants', 'Leggings'],
  ['shoes', 'Shoes'],
  ['gear', 'Gear'],
  ['eyeWhite', 'Eye_White'],
  ['iris', 'Iris'],
  ['eyes', 'Eye_Lash'],
  ['shine', 'Eye_Shine'],
  ['mouth', 'Mouth'],
];

const FIXED_COLORS = {
  eyeWhite: '#ffffff',
  eyes: '#25242e',
  shine: '#ffffff',
  mouth: '#cf7f7f',
};

function makeGradientMap() {
  // Three steps: shadow, mid, light. Nearest filtering keeps the edges hard.
  const data = new Uint8Array([124, 124, 124, 255, 200, 200, 200, 255, 255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createMaterials() {
  const gradientMap = makeGradientMap();
  const m = {};
  for (const [slot, name] of MATERIAL_DEFS) {
    m[slot] = new THREE.MeshToonMaterial({ name, color: 0xffffff, gradientMap });
    const std = new THREE.MeshStandardMaterial({ name, color: 0xffffff, roughness: 0.88, metalness: 0, flatShading: true });
    m[slot].userData.exportMaterial = std;
    if (FIXED_COLORS[slot]) {
      m[slot].color.set(FIXED_COLORS[slot]);
      std.color.set(FIXED_COLORS[slot]);
    }
  }
  return m;
}

export function applyColors(m, config) {
  for (const key of Object.keys(COLOR_MATERIALS)) {
    const value = config[key];
    if (!value) continue;
    const mat = m[COLOR_MATERIALS[key]];
    mat.color.set(value);
    if (mat.userData.exportMaterial) mat.userData.exportMaterial.color.set(value);
  }
}

// ---------------------------------------------------------------------------
//  Head shapes
//  fit: cy centre, top skull top, rad headwear radius, side half-width,
//  face front Z, eyeY / eyeX / eyeW / eyeH eye placement and size.
// ---------------------------------------------------------------------------

export const HEADS = [
  {
    id: 'classic', name: 'Classic',
    fit: { cy: 1.60, top: 1.765, rad: 0.168, side: 0.16, face: 0.15, eyeY: 1.605, eyeX: 0.068, eyeW: 0.052, eyeH: 0.064 },
    build(ctx) {
      return [
        mesh('Head_Base', ico(0.155, 1), ctx.m.skin, [0, 1.60, 0], [0, 0, 0], [1.0, 1.05, 0.96]),
        mesh('Jaw', taper(0.095, 0.032, 0.145, 0.90), ctx.m.skin, [0, 1.495, 0.012]),
      ];
    },
  },
  {
    id: 'chibi', name: 'Chibi',
    fit: { cy: 1.58, top: 1.76, rad: 0.19, side: 0.18, face: 0.176, eyeY: 1.585, eyeX: 0.076, eyeW: 0.058, eyeH: 0.074 },
    build(ctx) {
      return [mesh('Head_Base', ico(0.18, 1), ctx.m.skin, [0, 1.58, 0], [0, 0, 0], [1.0, 1.0, 0.98])];
    },
  },
  {
    id: 'sharp', name: 'Sharp',
    fit: { cy: 1.61, top: 1.77, rad: 0.16, side: 0.148, face: 0.146, eyeY: 1.612, eyeX: 0.062, eyeW: 0.048, eyeH: 0.06 },
    build(ctx) {
      return [
        mesh('Head_Base', ico(0.15, 1), ctx.m.skin, [0, 1.61, 0], [0, 0, 0], [0.94, 1.07, 0.95]),
        mesh('Jaw', taper(0.085, 0.022, 0.17, 0.85), ctx.m.skin, [0, 1.495, 0.010]),
      ];
    },
  },
];

// ---------------------------------------------------------------------------
//  Hair
// ---------------------------------------------------------------------------

function hairCap(ctx, scale = 1.06) {
  const f = ctx.fit;
  const r = f.rad * scale;
  return mesh('Hair_Cap', dome(1, 0.56), ctx.m.hair, [0, f.cy + 0.014, -0.006], [-0.38, 0, 0], [r, r * 1.06, r]);
}

/** Fringe: pointed locks over the forehead. */
function bangs(ctx, count = 3, len = 0.12, w = 0.055) {
  const f = ctx.fit;
  const xs = count === 3 ? [-0.070, 0, 0.070] : [-0.098, -0.049, 0, 0.049, 0.098];
  return xs.map((x, i) => {
    const k = x / (f.rad * 0.62);
    return mesh(`Hair_Bang_${i + 1}`, cone(w, len, 4, Math.PI / 4), ctx.m.hair,
      [x * (f.rad / 0.165), f.eyeY + 0.142 + Math.abs(k) * 0.012, f.face + 0.02 - Math.abs(k) * 0.024],
      [0.10, 0, Math.PI + k * 0.28], [1, 1, 0.5]);
  });
}

function sideLocks(ctx, len = 0.24, w = 0.055) {
  const f = ctx.fit;
  return [
    mesh('Hair_Side_L', frustum(w, 0.15, w * 0.8, 0.11, len), ctx.m.hair, [-(f.side + 0.008), f.cy - 0.02 - (len - 0.24) / 2, 0.008]),
    mesh('Hair_Side_R', frustum(w, 0.15, w * 0.8, 0.11, len), ctx.m.hair, [(f.side + 0.008), f.cy - 0.02 - (len - 0.24) / 2, 0.008]),
  ];
}

export const HAIRS = [
  {
    id: 'bob', name: 'Bob',
    build(ctx) {
      const f = ctx.fit;
      return [
        hairCap(ctx), bangs(ctx, 5),
        ...sideLocks(ctx, 0.26, 0.06),
        mesh('Hair_Back', frustum(f.rad * 1.5, 0.10, f.rad * 1.62, 0.09, 0.26), ctx.m.hair, [0, f.cy - 0.07, -f.rad * 0.52]),
      ];
    },
  },
  {
    id: 'twin', name: 'Twin tails',
    build(ctx) {
      const f = ctx.fit;
      const m = ctx.m;
      const tails = [-1, 1].map((s) => [
        mesh(`Hair_Twin_${s < 0 ? 'L' : 'R'}`, frustum(0.085, 0.10, 0.03, 0.045, 0.42), m.hair,
          [s * (f.side + 0.085), f.cy - 0.20, -0.045], [0.05, 0, s * 0.22]),
        mesh(`Hair_Tie_${s < 0 ? 'L' : 'R'}`, cyl(0.04, 0.04, 0.035, 6), m.accent,
          [s * (f.side + 0.05), f.cy + 0.015, -0.035], [0, 0, s * 0.55]),
      ]);
      return [hairCap(ctx), bangs(ctx, 3), ...tails];
    },
  },
  {
    id: 'long', name: 'Long straight',
    build(ctx) {
      const f = ctx.fit;
      return [
        hairCap(ctx), bangs(ctx, 5),
        ...sideLocks(ctx, 0.40, 0.05),
        mesh('Hair_Back', frustum(f.rad * 1.55, 0.12, f.rad * 1.78, 0.09, 0.64), ctx.m.hair, [0, f.cy - 0.25, -f.rad * 0.52]),
      ];
    },
  },
  {
    id: 'ponytail', name: 'Ponytail',
    build(ctx) {
      const f = ctx.fit;
      const m = ctx.m;
      return [
        hairCap(ctx), bangs(ctx, 3),
        mesh('Hair_Tie', ico(0.045, 0), m.accent, [0, f.cy + 0.05, -f.rad * 0.82]),
        mesh('Hair_Tail', frustum(0.065, 0.075, 0.025, 0.03, 0.36), m.hair, [0, f.cy + 0.10, -f.rad * 1.22], [-0.85, 0, 0]),
      ];
    },
  },
  {
    id: 'spiky', name: 'Hero spikes',
    build(ctx) {
      const f = ctx.fit;
      const m = ctx.m;
      // [x, z, lean forward, lean sideways, height] in units of head radius
      const spikes = [
        [0.00, 0.55, 0.55, 0.00, 0.19],
        [-0.56, 0.18, 0.12, 0.55, 0.18],
        [0.56, 0.18, 0.12, -0.55, 0.18],
        [-0.38, -0.38, -0.40, 0.42, 0.17],
        [0.38, -0.38, -0.40, -0.42, 0.17],
        [0.00, -0.62, -0.55, 0.00, 0.17],
        [0.00, 0.02, -0.12, 0.30, 0.20],
      ];
      return [hairCap(ctx, 1.04)].concat(spikes.map(([x, z, tx, tz, h], i) => {
        const y = f.cy + 0.02 + Math.sqrt(Math.max(0.06, 1 - x * x - z * z)) * f.rad * 0.95;
        return mesh(`Hair_Spike_${i + 1}`, cone(0.072, h, 5), m.hair, [x * f.rad, y + h * 0.30, z * f.rad], [tx, 0, tz]);
      }));
    },
  },
  {
    id: 'antenna', name: 'Short + antenna',
    build(ctx) {
      const f = ctx.fit;
      const m = ctx.m;
      return [
        hairCap(ctx), bangs(ctx, 3),
        ...sideLocks(ctx, 0.16, 0.04),
        mesh('Hair_Ahoge', cone(0.024, 0.17, 4), m.hair, [0.02, f.top + 0.07, 0.015], [0.30, 0, -0.50]),
      ];
    },
  },
];

// ---------------------------------------------------------------------------
//  Headwear
// ---------------------------------------------------------------------------

export const HATS = [
  { id: 'none', name: 'None', randomWeight: 0.35, build: () => [] },
  {
    id: 'headband', name: 'Headband',
    build(ctx) {
      const f = ctx.fit, r = f.rad * 1.05 + 0.008;
      return [
        mesh('Hat_Band', new THREE.TorusGeometry(r, 0.024, 6, 16), ctx.m.accent, [0, f.eyeY + 0.088, -0.002], [Math.PI / 2, 0, 0]),
      ];
    },
  },
  {
    id: 'ribbon', name: 'Ribbon',
    build(ctx) {
      const f = ctx.fit, m = ctx.m;
      const x = f.rad * 0.46, y = f.eyeY + 0.18, z = -0.02;
      return [
        mesh('Hat_Ribbon_Center', ico(0.03, 0), m.accent, [x, y, z]),
        mesh('Hat_Ribbon_L', cone(0.052, 0.11, 4, Math.PI / 4), m.accent, [x - 0.078, y, z], [0, 0, Math.PI / 2], [1, 1, 0.6]),
        mesh('Hat_Ribbon_R', cone(0.052, 0.11, 4, Math.PI / 4), m.accent, [x + 0.078, y, z], [0, 0, -Math.PI / 2], [1, 1, 0.6]),
      ];
    },
  },
];

// ---------------------------------------------------------------------------
//  Outfits
//  build(ctx) makes the torso (plus skirt, cape or coat tails).
//  sleeve(ctx, side) makes the arm covering in arm-local space.
//  front: [z at chest top, z at waist] for backpack straps.
// ---------------------------------------------------------------------------

export const OUTFITS = [
  {
    id: 'sailor', name: 'School uniform', bareForearm: true, front: [0.19, 0.145],
    build(ctx) {
      const m = ctx.m;
      return group('Torso',
        mesh('Torso_Skirt', frustum(0.40, 0.28, 0.60, 0.42, 0.30), m.accent, [0, 0.79, 0]),
        mesh('Torso_Blouse', frustum(0.46, 0.32, 0.37, 0.27, 0.50), m.outfit, [0, 1.13, 0]),
        mesh('Torso_SailorCollar', frustum(0.50, 0.36, 0.46, 0.33, 0.075), m.accent, [0, 1.365, -0.006]),
        mesh('Torso_CollarFront', box(0.16, 0.08, 0.03), m.accent, [0, 1.31, 0.166], [0.15, 0, 0]),
        mesh('Torso_Scarf', box(0.07, 0.12, 0.035), m.accent, [0, 1.25, 0.176], [0.1, 0, 0]),
        mesh('Torso_Belt', frustum(0.38, 0.28, 0.39, 0.29, 0.045), m.accent, [0, 0.94, 0]),
      );
    },
    sleeve(ctx, side) {
      const m = ctx.m;
      return [
        mesh(`Sleeve_${side}`, frustum(0.16, 0.16, 0.13, 0.13, 0.20), m.outfit, [0, -0.07, 0]),
        mesh(`Cuff_${side}`, frustum(0.135, 0.135, 0.12, 0.12, 0.035), m.accent, [0, -0.165, 0]),
      ];
    },
  },
  {
    id: 'hero', name: 'Hero suit', bareForearm: false, front: [0.195, 0.15],
    build(ctx) {
      const m = ctx.m;
      return group('Torso',
        mesh('Torso_Suit', frustum(0.48, 0.33, 0.37, 0.27, 0.52), m.outfit, [0, 1.12, 0]),
        mesh('Torso_Belt', frustum(0.385, 0.285, 0.395, 0.295, 0.055), m.accent, [0, 0.90, 0]),
        mesh('Torso_Buckle', box(0.075, 0.06, 0.03), m.gear, [0, 0.90, 0.152]),
        mesh('Torso_Emblem', ico(0.058, 0), m.accent, [0, 1.25, 0.158], [0, 0, 0], [1, 1, 0.4]),
        mesh('Torso_CapeCollar', frustum(0.56, 0.36, 0.50, 0.34, 0.06), m.accent, [0, 1.375, -0.012]),
        mesh('Cape', frustum(0.40, 0.05, 0.68, 0.07, 0.66), m.accent, [0, 1.03, -0.20], [0.15, 0, 0]),
      );
    },
    sleeve(ctx, side) {
      const m = ctx.m;
      return [
        mesh(`Sleeve_${side}`, frustum(0.165, 0.16, 0.13, 0.13, 0.42), m.outfit, [0, -0.20, 0]),
        mesh(`Cuff_${side}`, frustum(0.155, 0.15, 0.145, 0.145, 0.09), m.accent, [0, -0.435, 0]),
      ];
    },
  },
  {
    id: 'hoodie', name: 'Hoodie', bareForearm: false, front: [0.215, 0.17],
    build(ctx) {
      const m = ctx.m;
      return group('Torso',
        mesh('Torso_Hoodie', frustum(0.52, 0.36, 0.42, 0.30, 0.56), m.outfit, [0, 1.11, 0]),
        mesh('Torso_Hood', ico(0.12, 1), m.outfit, [0, 1.40, -0.10], [0, 0, 0], [1.35, 0.72, 1.0]),
        mesh('Torso_Pocket', box(0.24, 0.11, 0.03), m.accent, [0, 1.00, 0.168]),
        mesh('Torso_String_L', box(0.015, 0.13, 0.015), m.accent, [-0.045, 1.26, 0.185]),
        mesh('Torso_String_R', box(0.015, 0.13, 0.015), m.accent, [0.045, 1.26, 0.185]),
      );
    },
    sleeve(ctx, side) {
      const m = ctx.m;
      return [
        mesh(`Sleeve_${side}`, frustum(0.19, 0.185, 0.15, 0.15, 0.50), m.outfit, [0, -0.235, 0]),
        mesh(`Cuff_${side}`, frustum(0.16, 0.155, 0.15, 0.15, 0.07), m.accent, [0, -0.47, 0]),
      ];
    },
  },
  {
    id: 'coat', name: 'Adventure coat', bareForearm: false, front: [0.195, 0.15],
    build(ctx) {
      const m = ctx.m;
      return group('Torso',
        mesh('Torso_Coat', frustum(0.48, 0.33, 0.40, 0.29, 0.54), m.outfit, [0, 1.11, 0]),
        mesh('Torso_Shirt', frustum(0.10, 0.04, 0.08, 0.04, 0.50), m.accent, [0, 1.12, 0.158]),
        mesh('Torso_Belt', frustum(0.41, 0.30, 0.42, 0.31, 0.05), m.gear, [0, 0.895, 0]),
        mesh('Torso_Buckle', box(0.07, 0.055, 0.03), m.accent, [0, 0.895, 0.158]),
        mesh('Torso_Lapel_L', box(0.09, 0.16, 0.03), m.accent, [-0.075, 1.29, 0.158], [0.1, 0, 0.28]),
        mesh('Torso_Lapel_R', box(0.09, 0.16, 0.03), m.accent, [0.075, 1.29, 0.158], [0.1, 0, -0.28]),
        mesh('Coat_Tail_Back', frustum(0.40, 0.06, 0.52, 0.08, 0.42), m.outfit, [0, 0.70, -0.15], [0.10, 0, 0]),
        mesh('Coat_Tail_L', frustum(0.10, 0.24, 0.13, 0.28, 0.38), m.outfit, [-0.20, 0.72, -0.06], [0, 0, 0.10]),
        mesh('Coat_Tail_R', frustum(0.10, 0.24, 0.13, 0.28, 0.38), m.outfit, [0.20, 0.72, -0.06], [0, 0, -0.10]),
      );
    },
    sleeve(ctx, side) {
      const m = ctx.m;
      return [
        mesh(`Sleeve_${side}`, frustum(0.17, 0.165, 0.14, 0.14, 0.44), m.outfit, [0, -0.21, 0]),
        mesh(`Cuff_${side}`, frustum(0.16, 0.155, 0.15, 0.15, 0.07), m.accent, [0, -0.45, 0]),
      ];
    },
  },
];

// ---------------------------------------------------------------------------
//  Shoes
//  build(ctx, side, x) returns the meshes for ONE foot.
// ---------------------------------------------------------------------------

export const SHOE_STYLES = [
  {
    id: 'maryjane', name: 'Mary Janes',
    build(ctx, side, x) {
      const m = ctx.m;
      return [
        mesh(`Shoe_${side}_Sole`, box(0.18, 0.03, 0.28), m.shoes, [x, 0.015, 0.04]),
        mesh(`Shoe_${side}_Upper`, frustum(0.16, 0.25, 0.17, 0.27, 0.075), m.shoes, [x, 0.0675, 0.04]),
        mesh(`Shoe_${side}_Strap`, box(0.19, 0.028, 0.035), m.accent, [x, 0.115, 0.065]),
        mesh(`Shoe_${side}_Ankle`, taper(0.085, 0.09, 0.07, 1.05), m.shoes, [x, 0.135, -0.01]),
      ];
    },
  },
  {
    id: 'sneakers', name: 'Sneakers',
    build(ctx, side, x) {
      const m = ctx.m;
      return [
        mesh(`Shoe_${side}_Sole`, box(0.19, 0.035, 0.31), m.shoes, [x, 0.0175, 0.045]),
        mesh(`Shoe_${side}_Upper`, frustum(0.17, 0.27, 0.18, 0.29, 0.08), m.shoes, [x, 0.075, 0.045]),
        mesh(`Shoe_${side}_Tongue`, box(0.085, 0.05, 0.05), m.accent, [x, 0.125, 0.12]),
        mesh(`Shoe_${side}_Ankle`, taper(0.095, 0.10, 0.09, 1.05), m.shoes, [x, 0.15, -0.005]),
      ];
    },
  },
  {
    id: 'boots', name: 'Boots',
    build(ctx, side, x) {
      const m = ctx.m;
      return [
        mesh(`Shoe_${side}_Sole`, box(0.20, 0.04, 0.31), m.shoes, [x, 0.02, 0.045]),
        mesh(`Shoe_${side}_Foot`, frustum(0.18, 0.26, 0.19, 0.29, 0.09), m.shoes, [x, 0.085, 0.05]),
        mesh(`Shoe_${side}_Shaft`, taper(0.10, 0.11, 0.30, 1.0), m.shoes, [x, 0.29, -0.01]),
        mesh(`Shoe_${side}_Cuff`, frustum(0.225, 0.24, 0.225, 0.24, 0.05), m.accent, [x, 0.42, -0.01]),
      ];
    },
  },
];

// ---------------------------------------------------------------------------
//  Backpacks
// ---------------------------------------------------------------------------

function backpackStrap(ctx, side, x) {
  const z = ctx.frontZ(1.17) + 0.004;
  const tilt = Math.atan(ctx.frontSlope);
  return mesh(`Pack_Strap_${side}`, box(0.045, 0.46, 0.026), ctx.m.gear, [x, 1.17, z], [tilt, 0, 0]);
}

export const BACKPACKS = [
  { id: 'none', name: 'None', randomWeight: 0.4, build: () => null },
  {
    id: 'schoolbag', name: 'School bag',
    build(ctx) {
      const m = ctx.m;
      return group('Backpack',
        mesh('Pack_Body', frustum(0.30, 0.16, 0.32, 0.17, 0.34), m.gear, [0, 1.17, -0.235]),
        mesh('Pack_Flap', frustum(0.325, 0.18, 0.33, 0.185, 0.09), m.gear, [0, 1.335, -0.235]),
        mesh('Pack_Buckle', box(0.055, 0.065, 0.024), m.accent, [0, 1.27, -0.328]),
        mesh('Pack_Pocket', box(0.20, 0.10, 0.05), m.gear, [0, 1.07, -0.26]),
        backpackStrap(ctx, 'L', -0.105),
        backpackStrap(ctx, 'R', 0.105),
      );
    },
  },
];

// ---------------------------------------------------------------------------
//  Controls schema
// ---------------------------------------------------------------------------

export const CATEGORIES = [
  {
    id: 'head', label: 'Head',
    controls: [
      { type: 'option', key: 'head', label: 'Shape', options: HEADS },
      { type: 'color', key: 'skin', label: 'Skin tone', palette: SKIN_TONES },
      { type: 'color', key: 'irisColor', label: 'Eye color', palette: EYE_COLORS },
    ],
  },
  {
    id: 'hair', label: 'Hair',
    controls: [
      { type: 'option', key: 'hair', label: 'Style', options: HAIRS },
      { type: 'color', key: 'hairColor', label: 'Color', palette: HAIR_COLORS },
    ],
  },
  {
    id: 'outfit', label: 'Outfit',
    controls: [
      { type: 'option', key: 'outfit', label: 'Style', options: OUTFITS },
      { type: 'color', key: 'outfitColor', label: 'Main color', palette: OUTFIT_COLORS },
      { type: 'color', key: 'accentColor', label: 'Trim / second color', palette: ACCENT_COLORS },
    ],
  },
  {
    id: 'legs', label: 'Legs',
    controls: [
      { type: 'color', key: 'pantsColor', label: 'Leggings / socks', palette: LEG_COLORS },
      { type: 'option', key: 'shoes', label: 'Shoes', options: SHOE_STYLES },
      { type: 'color', key: 'shoeColor', label: 'Shoe color', palette: SHOE_COLORS },
    ],
  },
  {
    id: 'gear', label: 'Gear',
    controls: [
      { type: 'option', key: 'hat', label: 'Headwear', options: HATS },
      { type: 'option', key: 'backpack', label: 'Backpack', options: BACKPACKS },
      { type: 'color', key: 'gearColor', label: 'Bag color', palette: GEAR_COLORS },
    ],
  },
];

export const DEFAULT_CONFIG = {
  head: 'classic',
  skin: '#f3cba8',
  hair: 'bob',
  hairColor: '#402c22',
  irisColor: '#3b8be0',
  outfit: 'sailor',
  outfitColor: '#f4efe6',
  accentColor: '#3b4a86',
  pantsColor: '#ece9e2',
  shoes: 'maryjane',
  shoeColor: '#5a3826',
  hat: 'none',
  gearColor: '#8a4d3a',
  backpack: 'none',
};

// ---------------------------------------------------------------------------
//  Character assembly
//  Result root "Character": Torso, Hips, Leg_L, Leg_R, Shoe_L, Shoe_R,
//  Arm_L, Arm_R, Head (Head_Base, Jaw, Eye_*, Mouth, Hair, Hat), Backpack.
// ---------------------------------------------------------------------------

function eyeGroup(ctx, side, s) {
  const f = ctx.fit, m = ctx.m;
  const g = new THREE.Group();
  g.name = `Eyes_${side}`;
  const x = s * f.eyeX;
  const aspect = f.eyeH / f.eyeW;
  g.add(
    mesh(`Eye_White_${side}`, ico(f.eyeW, 1), m.eyeWhite, [x, f.eyeY, f.face - 0.012], [0, 0, 0], [1, aspect, 0.35]),
    mesh(`Eye_Iris_${side}`, ico(f.eyeW * 0.78, 1), m.iris, [x, f.eyeY - 0.004, f.face + 0.008], [0, 0, 0], [1, aspect, 0.28]),
    mesh(`Eye_Pupil_${side}`, ico(f.eyeW * 0.34, 0), m.eyes, [x, f.eyeY + 0.002, f.face + 0.022], [0, 0, 0], [1, 1.15, 0.5]),
    mesh(`Eye_Shine_${side}`, ico(f.eyeW * 0.20, 0), m.shine, [x - s * 0.013, f.eyeY + f.eyeH * 0.40, f.face + 0.026]),
    mesh(`Eye_Lash_${side}`, box(f.eyeW * 2.15, 0.013, 0.02), m.eyes, [x, f.eyeY + f.eyeH + 0.004, f.face + 0.002], [0, 0, -s * 0.08]),
    mesh(`Eye_Brow_${side}`, box(f.eyeW * 1.7, 0.013, 0.016), m.hair, [x, f.eyeY + f.eyeH + 0.048, f.face + 0.006], [0, 0, -s * 0.12]),
  );
  return g;
}

export function build(config, m) {
  const head = find(HEADS, config.head);
  const hair = find(HAIRS, config.hair);
  const hat = find(HATS, config.hat);
  const outfit = find(OUTFITS, config.outfit);
  const shoes = find(SHOE_STYLES, config.shoes);
  const backpack = find(BACKPACKS, config.backpack);

  const root = new THREE.Group();
  root.name = 'Character';

  // Torso front line, used by backpack straps so they sit on the chest.
  const [zTop, zBot] = outfit.front;
  const frontZ = (y) => zTop - (zTop - zBot) * ((1.40 - y) / 0.52);
  const ctx = {
    m,
    fit: head.fit,
    covered: false,
    frontZ,
    frontSlope: (zTop - zBot) / 0.52,
  };

  // --- Torso (outfit) ---
  root.add(outfit.build(ctx));

  // --- Hips and legs ---
  root.add(mesh('Hips', taper(0.20, 0.19, 0.14, 0.68), m.pants, [0, 0.86, 0]));
  root.add(mesh('Leg_L', taper(0.088, 0.070, 0.78, 1.0), m.pants, [-BODY.legX, 0.49, 0]));
  root.add(mesh('Leg_R', taper(0.088, 0.070, 0.78, 1.0), m.pants, [BODY.legX, 0.49, 0]));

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
      arm.add(mesh(`Forearm_${side}`, taper(0.072, 0.06, 0.31, 0.95), m.skin, [0, -0.35, 0]));
    }
    arm.add(mesh(`Hand_${side}`, ico(0.075, 1), m.skin, [0, -0.55, 0], [0, 0, 0], [1, 0.92, 1.05]));
    root.add(arm);
  }

  // --- Head, face, hair, headwear ---
  const f = head.fit;
  const headGroup = new THREE.Group();
  headGroup.name = 'Head';
  headGroup.add(mesh('Neck', cyl(0.06, 0.075, 0.12, 8), m.skin, [0, 1.42, 0]));
  head.build(ctx).forEach((o) => headGroup.add(o));
  headGroup.add(eyeGroup(ctx, 'L', -1), eyeGroup(ctx, 'R', 1));
  headGroup.add(mesh('Mouth', box(0.04, 0.012, 0.014), m.mouth, [0, f.cy - 0.074, f.face * 0.86]));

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

export const anime = {
  id: 'anime',
  name: 'Anime',
  blurb: 'Toon look with big eyes, cel shading and anime hair. Same .glb export.',
  fileBase: 'anime-character',
  categories: CATEGORIES,
  defaults: DEFAULT_CONFIG,
  createMaterials,
  applyColors,
  build,
};
