// ============================================================================
//  parts.js — the whole character kit lives in this one data file.
//
//  Every style is a small plain object: { id, name, build(ctx) }.
//  build(ctx) returns meshes or groups made with the helpers in shapes.js.
//  ctx = {
//    m:        shared materials { skin, hair, outfit, accent, pants, shoes, gear, tool, eyes, flame }
//    fit:      head size numbers (used by hair and hats)
//    covered:  true when a hat hides the top of the hair
//    frontZ(y): Z position of the torso front at height y (used by backpack straps)
//  }
//
//  To add a new style: add an object to HEADS / HAIRS / HATS / OUTFITS /
//  SHOE_STYLES / BACKPACKS / TOOLS. The controls panel builds itself from
//  the lists below, so no UI code has to change.
//  The character faces +Z. Units are metres. Feet rest at y = 0.
// ============================================================================

import * as THREE from 'three';
import { box, frustum, taper, ico, cone, cyl, dome, mesh } from './shapes.js';

export const BODY = {
  shoulderY: 1.39, // arm pivot height
  armX: 0.365,     // arm pivot distance from the centre line
  armTilt: 0.10,   // arms lean outward by this many radians
  legX: 0.128,     // leg centre distance from the centre line
};

/** Small helper: a named group that ignores empty children. */
function group(name, ...children) {
  const g = new THREE.Group();
  g.name = name;
  children.flat(3).forEach((c) => c && g.add(c));
  return g;
}

// ---------------------------------------------------------------------------
//  Colours
// ---------------------------------------------------------------------------

export const SKIN_TONES = [
  { name: 'Porcelain', hex: '#f7d9c0' },
  { name: 'Sand', hex: '#efc39c' },
  { name: 'Honey', hex: '#dca06f' },
  { name: 'Bronze', hex: '#b9774a' },
  { name: 'Umber', hex: '#8a5634' },
  { name: 'Espresso', hex: '#5c3a26' },
];

export const HAIR_COLORS = [
  { name: 'Jet', hex: '#1d1b20' },
  { name: 'Espresso', hex: '#3b2a21' },
  { name: 'Chestnut', hex: '#5a3a24' },
  { name: 'Copper', hex: '#b4552b' },
  { name: 'Blonde', hex: '#e2b455' },
  { name: 'Sand', hex: '#d8c3a0' },
  { name: 'Silver', hex: '#c5cad3' },
  { name: 'Rose', hex: '#e0649a' },
  { name: 'Sky', hex: '#4a86d8' },
  { name: 'Mint', hex: '#47b07a' },
  { name: 'Violet', hex: '#7c52d1' },
];

export const OUTFIT_COLORS = [
  { name: 'Ember', hex: '#d9542f' },
  { name: 'Amber', hex: '#f0a12d' },
  { name: 'Sunflower', hex: '#f2ca4b' },
  { name: 'Leaf', hex: '#4c9a5c' },
  { name: 'Teal', hex: '#2c9a92' },
  { name: 'Sky', hex: '#3b8ad6' },
  { name: 'Indigo', hex: '#4a56c9' },
  { name: 'Plum', hex: '#8a4dbf' },
  { name: 'Rose', hex: '#d95c8c' },
  { name: 'Slate', hex: '#343a4c' },
  { name: 'Cream', hex: '#f2ede3' },
  { name: 'Paper', hex: '#fbfaf7' },
];

export const ACCENT_COLORS = [
  { name: 'Cream', hex: '#f4efe6' },
  { name: 'Paper', hex: '#fbfaf7' },
  { name: 'Sand', hex: '#d8c7a8' },
  { name: 'Charcoal', hex: '#2b2f3a' },
  { name: 'Slate', hex: '#4a5366' },
  { name: 'Amber', hex: '#f0a12d' },
  { name: 'Ember', hex: '#d9542f' },
  { name: 'Leaf', hex: '#4c9a5c' },
  { name: 'Teal', hex: '#2c9a92' },
  { name: 'Sky', hex: '#3b8ad6' },
  { name: 'Indigo', hex: '#4a56c9' },
  { name: 'Rose', hex: '#d95c8c' },
];

export const PANTS_COLORS = [
  { name: 'Denim', hex: '#3d5170' },
  { name: 'Slate', hex: '#343b4b' },
  { name: 'Charcoal', hex: '#23262e' },
  { name: 'Khaki', hex: '#b29a6c' },
  { name: 'Olive', hex: '#5c6b3a' },
  { name: 'Chestnut', hex: '#6b4630' },
  { name: 'Cream', hex: '#e7dfcd' },
  { name: 'Burgundy', hex: '#6e2f3d' },
  { name: 'Teal', hex: '#2a5d63' },
  { name: 'Sand', hex: '#c9b48e' },
];

export const SHOE_COLORS = [
  { name: 'White', hex: '#f2efe9' },
  { name: 'Black', hex: '#1d1f24' },
  { name: 'Brown', hex: '#6b452c' },
  { name: 'Tan', hex: '#c69a63' },
  { name: 'Red', hex: '#c8402f' },
  { name: 'Blue', hex: '#34508f' },
  { name: 'Green', hex: '#3c7a4e' },
  { name: 'Yellow', hex: '#e8b33a' },
  { name: 'Gray', hex: '#8a919c' },
];

export const GEAR_COLORS = [
  { name: 'Olive', hex: '#5c6b3a' },
  { name: 'Tan', hex: '#c49a62' },
  { name: 'Charcoal', hex: '#2f3440' },
  { name: 'Navy', hex: '#2c3e63' },
  { name: 'Red', hex: '#bf3b32' },
  { name: 'Teal', hex: '#2e8c86' },
  { name: 'Yellow', hex: '#e6b33c' },
  { name: 'Cream', hex: '#f2ede0' },
  { name: 'Purple', hex: '#6f4aa8' },
];

export const TOOL_COLORS = [
  { name: 'Steel', hex: '#a9b2bd' },
  { name: 'Iron', hex: '#5b6470' },
  { name: 'Bronze', hex: '#b5793e' },
  { name: 'Gold', hex: '#dfb13c' },
  { name: 'Copper', hex: '#c96f45' },
  { name: 'Obsidian', hex: '#2a2d36' },
  { name: 'Crystal', hex: '#5fd0e0' },
  { name: 'Emerald', hex: '#3fae7a' },
  { name: 'Ruby', hex: '#d8455a' },
  { name: 'Violet', hex: '#8a5be0' },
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
  toolColor: 'tool',
};

// ---------------------------------------------------------------------------
//  Head shapes
//  fit describes the head in numbers so hair and hats can sit on any shape:
//    cy = centre height, top = top of the skull, rad = radius used for headwear,
//    side = half-width at the ears, face = front Z, eyeY / eyeX = eye placement.
// ---------------------------------------------------------------------------

export const HEADS = [
  {
    id: 'round', name: 'Round',
    fit: { cy: 1.645, top: 1.805, rad: 0.155, side: 0.15, face: 0.152, eyeY: 1.675, eyeX: 0.058 },
    build(ctx) {
      return [mesh('Head_Base', ico(0.155, 1), ctx.m.skin, [0, 1.645, 0], [0, 0, 0], [1, 1.03, 0.98])];
    },
  },
  {
    id: 'blocky', name: 'Blocky',
    fit: { cy: 1.65, top: 1.80, rad: 0.185, side: 0.135, face: 0.135, eyeY: 1.675, eyeX: 0.06 },
    build(ctx) {
      return [
        mesh('Head_Base', box(0.27, 0.30, 0.27), ctx.m.skin, [0, 1.65, 0]),
        mesh('Jaw', box(0.235, 0.07, 0.235), ctx.m.skin, [0, 1.535, 0.004]),
      ];
    },
  },
  {
    id: 'wide', name: 'Wide',
    fit: { cy: 1.635, top: 1.782, rad: 0.185, side: 0.17, face: 0.161, eyeY: 1.665, eyeX: 0.072 },
    build(ctx) {
      return [mesh('Head_Base', ico(0.155, 1), ctx.m.skin, [0, 1.635, 0], [0, 0, 0], [1.19, 0.95, 1.04])];
    },
  },
];

// ---------------------------------------------------------------------------
//  Hair
// ---------------------------------------------------------------------------

/** Round hair cap that sits on any head shape. */
function hairCap(ctx, scale = 1.06) {
  const f = ctx.fit;
  const r = f.rad * scale;
  return mesh('Hair_Cap', dome(1, 0.50), ctx.m.hair, [0, f.cy + 0.012, -0.004], [-0.40, 0, 0], [r, r * 1.10, r]);
}

/** Back curtain and face-framing locks (shared by the long hair style). */
function longHairBack(ctx) {
  const f = ctx.fit;
  const w = Math.min(f.rad * 1.6, 0.44);
  return [
    mesh('Hair_Back', frustum(w, 0.12, w * 1.08, 0.10, 0.34), ctx.m.hair, [0, 1.50, -f.rad * 0.70]),
    mesh('Hair_Lock_L', frustum(0.07, 0.15, 0.06, 0.13, 0.28), ctx.m.hair, [-(f.side + 0.022), 1.57, 0]),
    mesh('Hair_Lock_R', frustum(0.07, 0.15, 0.06, 0.13, 0.28), ctx.m.hair, [(f.side + 0.022), 1.57, 0]),
  ];
}

export const HAIRS = [
  { id: 'bald', name: 'Bald', randomWeight: 0.2, build: () => [] },
  {
    id: 'short', name: 'Short',
    build(ctx) { return ctx.covered ? [] : [hairCap(ctx)]; },
  },
  {
    id: 'spiky', name: 'Spiky',
    build(ctx) {
      if (ctx.covered) return [];
      const f = ctx.fit;
      // [x, z, lean forward, lean sideways, height] in units of the head radius
      const spikes = [
        [0.00, 0.52, 0.45, 0.00, 0.15],
        [-0.54, 0.14, 0.10, 0.50, 0.14],
        [0.54, 0.14, 0.10, -0.50, 0.14],
        [-0.36, -0.36, -0.35, 0.35, 0.13],
        [0.36, -0.36, -0.35, -0.35, 0.13],
        [0.00, -0.62, -0.50, 0.00, 0.13],
      ];
      return [hairCap(ctx, 1.05)].concat(spikes.map(([x, z, tx, tz, h], i) => {
        const y = f.cy + 0.02 + Math.sqrt(Math.max(0.05, 1 - x * x - z * z)) * f.rad * 0.94;
        return mesh(`Hair_Spike_${i + 1}`, cone(0.058, h, 5), ctx.m.hair, [x * f.rad, y + h * 0.32, z * f.rad], [tx, 0, tz]);
      }));
    },
  },
  {
    id: 'long', name: 'Long',
    build(ctx) { return ctx.covered ? longHairBack(ctx) : [hairCap(ctx)].concat(longHairBack(ctx)); },
  },
  {
    id: 'bun', name: 'Top bun',
    build(ctx) {
      if (ctx.covered) return [];
      const f = ctx.fit;
      return [hairCap(ctx), mesh('Hair_Bun', ico(f.rad * 0.5, 1), ctx.m.hair, [0, f.top + 0.06, -f.rad * 0.5])];
    },
  },
  {
    id: 'mohawk', name: 'Mohawk',
    build(ctx) {
      if (ctx.covered) return [];
      const f = ctx.fit;
      // A row of thin blades along the centre line forms one serrated fin.
      const zs = [0.62, 0.42, 0.21, 0.00, -0.21, -0.43, -0.65];
      const hs = [0.10, 0.14, 0.18, 0.20, 0.19, 0.16, 0.12];
      return zs.map((zn, i) => {
        const h = hs[i];
        const y = f.cy + 0.03 + Math.sqrt(1 - zn * zn) * f.rad;
        return mesh(`Hair_Mohawk_${i + 1}`, cone(0.06, h, 4, Math.PI / 4), ctx.m.hair,
          [0, y + h * 0.3, zn * f.rad * 0.95], [zn * 0.3, 0, 0], [0.72, 1, 1.7]);
      });
    },
  },
];

// ---------------------------------------------------------------------------
//  Hats
//  coversTop: true tells the hair styles to hide the part that sits under the hat.
// ---------------------------------------------------------------------------

export const HATS = [
  { id: 'none', name: 'None', randomWeight: 0.35, build: () => [] },
  {
    id: 'cap', name: 'Cap', coversTop: true,
    build(ctx) {
      const f = ctx.fit, r = f.rad, rim = f.eyeY + 0.055;
      return [
        mesh('Hat_Dome', dome(1, 0.5), ctx.m.gear, [0, rim, 0], [0, 0, 0], [r * 1.10, 0.135, r * 1.10]),
        mesh('Hat_Brim', box(r * 1.6, 0.024, r * 0.95), ctx.m.gear, [0, rim - 0.004, f.face + r * 0.30], [0.07, 0, 0]),
        mesh('Hat_Button', ico(0.025, 0), ctx.m.gear, [0, rim + 0.142, 0]),
      ];
    },
  },
  {
    id: 'beanie', name: 'Beanie', coversTop: true,
    build(ctx) {
      const f = ctx.fit, r = f.rad, rim = f.eyeY + 0.062;
      const top = rim - 0.015 + r * 1.15;
      return [
        mesh('Hat_Dome', dome(1, 0.58), ctx.m.gear, [0, rim - 0.015, 0], [0, 0, 0], [r * 1.13, r * 1.15, r * 1.13]),
        mesh('Hat_Cuff', cyl(r * 1.15, r * 1.16, 0.075, 8), ctx.m.gear, [0, rim - 0.005, 0]),
        mesh('Hat_Pompom', ico(r * 0.36, 1), ctx.m.accent, [0, top + 0.01, 0]),
      ];
    },
  },
  {
    id: 'hardhat', name: 'Hard hat', coversTop: true,
    build(ctx) {
      const f = ctx.fit, r = f.rad, rim = f.eyeY + 0.075;
      return [
        mesh('Hat_Dome', dome(1, 0.5), ctx.m.gear, [0, rim, 0], [0, 0, 0], [r * 1.12, 0.125, r * 1.12]),
        mesh('Hat_Brim', cyl(r * 1.58, r * 1.62, 0.03, 8), ctx.m.gear, [0, rim - 0.002, f.face * 0.12]),
        mesh('Hat_Ridge', box(0.055, 0.055, r * 1.95), ctx.m.gear, [0, rim + 0.10, 0]),
      ];
    },
  },
];

// ---------------------------------------------------------------------------
//  Outfits
//  build(ctx) makes the torso. sleeve(ctx, side) makes the arm covering in
//  arm-local space (shoulder at 0,0,0 and the arm pointing down -Y).
//  front: [z at the top of the chest, z at the waist] for backpack straps.
// ---------------------------------------------------------------------------

export const OUTFITS = [
  {
    id: 'tee', name: 'T-Shirt', bareForearm: true, front: [0.205, 0.155],
    build(ctx) {
      const m = ctx.m;
      return group('Torso',
        mesh('Torso_Shirt', frustum(0.58, 0.41, 0.41, 0.31, 0.60), m.outfit, [0, 1.16, 0]),
        mesh('Torso_Collar', cyl(0.105, 0.12, 0.04, 8), m.accent, [0, 1.45, 0]),
      );
    },
    sleeve(ctx, side) {
      return [mesh(`Sleeve_${side}`, frustum(0.19, 0.185, 0.18, 0.175, 0.245), ctx.m.outfit, [0, -0.0825, 0])];
    },
  },
  {
    id: 'vest', name: 'Vest', bareForearm: false, front: [0.213, 0.163],
    build(ctx) {
      const m = ctx.m;
      return group('Torso',
        mesh('Torso_Shirt', frustum(0.56, 0.40, 0.42, 0.30, 0.58), m.accent, [0, 1.17, 0]),
        mesh('Torso_Vest', frustum(0.595, 0.425, 0.455, 0.325, 0.62), m.outfit, [0, 1.16, 0]),
        mesh('Torso_Vest_Opening', frustum(0.115, 0.05, 0.085, 0.05, 0.615), m.accent, [0, 1.16, 0.1935]),
      );
    },
    sleeve(ctx, side) {
      return [mesh(`Sleeve_${side}`, frustum(0.185, 0.18, 0.155, 0.155, 0.50), ctx.m.accent, [0, -0.25, 0])];
    },
  },
  {
    id: 'jacket', name: 'Jacket', bareForearm: false, front: [0.218, 0.168],
    build(ctx) {
      const m = ctx.m;
      return group('Torso',
        mesh('Torso_Jacket', frustum(0.61, 0.435, 0.465, 0.335, 0.60), m.outfit, [0, 1.16, 0]),
        mesh('Torso_Shirt', frustum(0.115, 0.05, 0.09, 0.05, 0.60), m.accent, [0, 1.16, 0.1995]),
        mesh('Collar_L', box(0.115, 0.075, 0.045), m.outfit, [-0.088, 1.47, 0.075], [0.15, -0.5, 0.1]),
        mesh('Collar_R', box(0.115, 0.075, 0.045), m.outfit, [0.088, 1.47, 0.075], [0.15, 0.5, -0.1]),
      );
    },
    sleeve(ctx, side) {
      const m = ctx.m;
      return [
        mesh(`Sleeve_${side}`, frustum(0.19, 0.185, 0.16, 0.16, 0.43), m.outfit, [0, -0.21, 0]),
        mesh(`Cuff_${side}`, frustum(0.18, 0.175, 0.172, 0.172, 0.08), m.accent, [0, -0.46, 0]),
      ];
    },
  },
  {
    id: 'overalls', name: 'Overalls', bareForearm: false, front: [0.203, 0.153],
    build(ctx) {
      const m = ctx.m;
      return group('Torso',
        mesh('Torso_Shirt', frustum(0.57, 0.405, 0.43, 0.305, 0.60), m.accent, [0, 1.16, 0]),
        mesh('Torso_Bib', frustum(0.30, 0.055, 0.34, 0.055, 0.30), m.outfit, [0, 1.16, 0.166]),
        mesh('Strap_L', box(0.055, 0.19, 0.035), m.outfit, [-0.105, 1.385, 0.196], [0.085, 0, 0]),
        mesh('Strap_R', box(0.055, 0.19, 0.035), m.outfit, [0.105, 1.385, 0.196], [0.085, 0, 0]),
      );
    },
    sleeve(ctx, side) {
      return [mesh(`Sleeve_${side}`, frustum(0.185, 0.18, 0.155, 0.155, 0.50), ctx.m.accent, [0, -0.25, 0])];
    },
  },
];

// ---------------------------------------------------------------------------
//  Shoes
//  build(ctx, side, x) returns the meshes for ONE foot. x is the foot's X offset.
// ---------------------------------------------------------------------------

export const SHOE_STYLES = [
  {
    id: 'sneakers', name: 'Sneakers',
    build(ctx, side, x) {
      const m = ctx.m;
      return [
        mesh(`Shoe_${side}_Sole`, box(0.21, 0.035, 0.34), m.shoes, [x, 0.0175, 0.05]),
        mesh(`Shoe_${side}_Upper`, frustum(0.19, 0.29, 0.20, 0.31, 0.085), m.shoes, [x, 0.0775, 0.05]),
        mesh(`Shoe_${side}_Ankle`, taper(0.106, 0.108, 0.10, 1.10), m.shoes, [x, 0.165, -0.005]),
      ];
    },
  },
  {
    id: 'boots', name: 'Boots',
    build(ctx, side, x) {
      const m = ctx.m;
      return [
        mesh(`Shoe_${side}_Sole`, box(0.215, 0.04, 0.34), m.shoes, [x, 0.02, 0.05]),
        mesh(`Shoe_${side}_Foot`, frustum(0.195, 0.28, 0.205, 0.32, 0.10), m.shoes, [x, 0.09, 0.055]),
        mesh(`Shoe_${side}_Shaft`, taper(0.115, 0.12, 0.24, 1.0), m.shoes, [x, 0.26, -0.012]),
        mesh(`Shoe_${side}_Cuff`, frustum(0.25, 0.27, 0.25, 0.27, 0.045), m.shoes, [x, 0.3725, -0.012]),
      ];
    },
  },
];

// ---------------------------------------------------------------------------
//  Backpacks
//  build(ctx) returns a group named 'Backpack' or null for none.
// ---------------------------------------------------------------------------

/** Shoulder strap that follows the slope of the outfit's chest. */
function backpackStrap(ctx, side, x) {
  const z = ctx.frontZ(1.17) + 0.004;
  const tilt = Math.atan(ctx.frontSlope);
  return mesh(`Pack_Strap_${side}`, box(0.05, 0.50, 0.026), ctx.m.gear, [x, 1.17, z], [tilt, 0, 0]);
}

export const BACKPACKS = [
  { id: 'none', name: 'None', randomWeight: 0.35, build: () => null },
  {
    id: 'pack', name: 'Backpack',
    build(ctx) {
      const g = group('Backpack');
      const pack = new THREE.Group();
      pack.name = 'Pack';
      pack.position.set(0, 1.17, -0.29);
      pack.rotation.x = -0.085;
      pack.add(
        mesh('Pack_Body', frustum(0.36, 0.18, 0.34, 0.19, 0.42), ctx.m.gear, [0, 0, 0]),
        mesh('Pack_Flap', frustum(0.385, 0.205, 0.375, 0.205, 0.10), ctx.m.gear, [0, 0.18, 0]),
        mesh('Pack_Pocket', box(0.22, 0.15, 0.06), ctx.m.gear, [0, -0.11, -0.105]),
        mesh('Pack_Buckle', box(0.055, 0.07, 0.024), ctx.m.accent, [0, 0.10, -0.10]),
      );
      g.add(pack, backpackStrap(ctx, 'L', -0.135), backpackStrap(ctx, 'R', 0.135));
      return g;
    },
  },
  {
    id: 'bedroll', name: 'Bedroll',
    build(ctx) {
      const g = group('Backpack');
      const roll = new THREE.Group();
      roll.name = 'Roll';
      roll.position.set(0, 1.33, -0.285);
      roll.rotation.x = -0.06;
      roll.add(
        mesh('Roll_Body', cyl(0.09, 0.09, 0.46, 8), ctx.m.gear, [0, 0, 0], [0, 0, Math.PI / 2]),
        mesh('Roll_Band_L', cyl(0.096, 0.096, 0.05, 8), ctx.m.accent, [-0.12, 0, 0], [0, 0, Math.PI / 2]),
        mesh('Roll_Band_R', cyl(0.096, 0.096, 0.05, 8), ctx.m.accent, [0.12, 0, 0], [0, 0, Math.PI / 2]),
      );
      g.add(roll, backpackStrap(ctx, 'L', -0.135), backpackStrap(ctx, 'R', 0.135));
      return g;
    },
  },
];

// ---------------------------------------------------------------------------
//  Held tools
//  build(ctx) returns a group named 'Tool' or null for none. The group origin
//  is the grip inside the right hand and the tool points up (+Y).
// ---------------------------------------------------------------------------

export const TOOLS = [
  { id: 'none', name: 'None', randomWeight: 0.35, build: () => null },
  {
    id: 'sword', name: 'Sword',
    build(ctx) {
      const m = ctx.m;
      return group('Tool',
        mesh('Sword_Grip', cyl(0.024, 0.026, 0.17, 6), m.gear, [0, 0, 0]),
        mesh('Sword_Pommel', ico(0.036, 0), m.gear, [0, -0.095, 0]),
        mesh('Sword_Guard', box(0.17, 0.036, 0.055), m.gear, [0, 0.095, 0]),
        mesh('Sword_Blade', frustum(0.022, 0.022, 0.10, 0.028, 0.62), m.tool, [0, 0.405, 0]),
      );
    },
  },
  {
    id: 'axe', name: 'Axe',
    build(ctx) {
      const m = ctx.m;
      return group('Tool',
        mesh('Axe_Handle', cyl(0.026, 0.03, 0.74, 6), m.gear, [0, 0.20, 0]),
        mesh('Axe_Head', box(0.055, 0.10, 0.10), m.tool, [0, 0.46, 0.02]),
        mesh('Axe_Blade', frustum(0.045, 0.24, 0.045, 0.07, 0.22), m.tool, [0, 0.46, 0.15], [Math.PI / 2, 0, 0]),
      );
    },
  },
  {
    id: 'pickaxe', name: 'Pickaxe',
    build(ctx) {
      const m = ctx.m;
      return group('Tool',
        mesh('Pick_Handle', cyl(0.026, 0.03, 0.74, 6), m.gear, [0, 0.20, 0]),
        mesh('Pick_Head', box(0.06, 0.08, 0.13), m.tool, [0, 0.50, 0]),
        mesh('Pick_Front', cone(0.058, 0.30, 4, Math.PI / 4), m.tool, [0, 0.50, 0.21], [Math.PI / 2, 0, 0], [1, 1, 0.9]),
        mesh('Pick_Back', cone(0.058, 0.26, 4, Math.PI / 4), m.tool, [0, 0.50, -0.19], [-Math.PI / 2, 0, 0], [1, 1, 0.9]),
      );
    },
  },
  {
    id: 'wrench', name: 'Wrench',
    build(ctx) {
      const m = ctx.m;
      return group('Tool',
        mesh('Wrench_Handle', frustum(0.052, 0.034, 0.064, 0.036, 0.46), m.tool, [0, 0.06, 0]),
        mesh('Wrench_Jaw', box(0.14, 0.075, 0.042), m.tool, [0, 0.32, 0]),
        mesh('Wrench_Prong_L', box(0.042, 0.14, 0.042), m.tool, [-0.049, 0.41, 0]),
        mesh('Wrench_Prong_R', box(0.042, 0.14, 0.042), m.tool, [0.049, 0.41, 0]),
        mesh('Wrench_Ring', ico(0.048, 0), m.tool, [0, -0.20, 0]),
      );
    },
  },
  {
    id: 'torch', name: 'Torch',
    build(ctx) {
      const m = ctx.m;
      return group('Tool',
        mesh('Torch_Handle', cyl(0.03, 0.038, 0.52, 6), m.gear, [0, 0.04, 0]),
        mesh('Torch_Cup', frustum(0.17, 0.17, 0.085, 0.085, 0.11), m.gear, [0, 0.355, 0]),
        mesh('Torch_Flame', ico(0.07, 1), m.flame, [0, 0.49, 0], [0, 0, 0], [1, 1.3, 1]),
      );
    },
  },
];

// ---------------------------------------------------------------------------
//  Controls schema — the panel builds itself from this list.
//  A control is either { type:'option', key, label, options } or
//  { type:'color', key, label, palette }.
// ---------------------------------------------------------------------------

export const CATEGORIES = [
  {
    id: 'head', label: 'Head',
    controls: [
      { type: 'option', key: 'head', label: 'Shape', options: HEADS },
      { type: 'color', key: 'skin', label: 'Skin tone', palette: SKIN_TONES },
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
      { type: 'color', key: 'accentColor', label: 'Trim / shirt', palette: ACCENT_COLORS },
    ],
  },
  {
    id: 'legs', label: 'Legs',
    controls: [
      { type: 'color', key: 'pantsColor', label: 'Pants color', palette: PANTS_COLORS },
      { type: 'option', key: 'shoes', label: 'Shoes', options: SHOE_STYLES },
      { type: 'color', key: 'shoeColor', label: 'Shoe color', palette: SHOE_COLORS },
    ],
  },
  {
    id: 'gear', label: 'Gear',
    controls: [
      { type: 'option', key: 'hat', label: 'Hat', options: HATS },
      { type: 'option', key: 'backpack', label: 'Backpack', options: BACKPACKS },
      { type: 'option', key: 'tool', label: 'Held tool', options: TOOLS },
      { type: 'color', key: 'gearColor', label: 'Hat & pack color', palette: GEAR_COLORS },
      { type: 'color', key: 'toolColor', label: 'Tool color', palette: TOOL_COLORS },
    ],
  },
];

// The starter character.
export const DEFAULT_CONFIG = {
  head: 'round',
  skin: '#efc39c',
  hair: 'short',
  hairColor: '#5a3a24',
  outfit: 'tee',
  outfitColor: '#d9542f',
  accentColor: '#f4efe6',
  pantsColor: '#3d5170',
  shoes: 'sneakers',
  shoeColor: '#f2efe9',
  hat: 'none',
  gearColor: '#5c6b3a',
  backpack: 'none',
  tool: 'none',
  toolColor: '#a9b2bd',
};

export const OPTION_SETS = { head: HEADS, hair: HAIRS, outfit: OUTFITS, shoes: SHOE_STYLES, hat: HATS, backpack: BACKPACKS, tool: TOOLS };

export const COLOR_PALETTES = {};
export const OPTION_CONTROLS = [];
export const COLOR_CONTROLS = [];
for (const cat of CATEGORIES) {
  for (const c of cat.controls) {
    if (c.type === 'color') { COLOR_PALETTES[c.key] = c.palette; COLOR_CONTROLS.push(c); } else { OPTION_CONTROLS.push(c); }
  }
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Deep-ish copy of a config. */
export function cloneConfig(config) {
  return { ...config };
}

/** Fill in missing or invalid values with the defaults. */
export function normalizeConfig(raw) {
  const out = cloneConfig(DEFAULT_CONFIG);
  if (!raw || typeof raw !== 'object') return out;
  for (const ctrl of OPTION_CONTROLS) {
    const set = OPTION_SETS[ctrl.key];
    if (typeof raw[ctrl.key] === 'string' && set.some((o) => o.id === raw[ctrl.key])) out[ctrl.key] = raw[ctrl.key];
  }
  for (const ctrl of COLOR_CONTROLS) {
    if (typeof raw[ctrl.key] === 'string' && HEX.test(raw[ctrl.key])) out[ctrl.key] = raw[ctrl.key].toLowerCase();
  }
  return out;
}

function pick(list) {
  let total = 0;
  for (const item of list) total += item.randomWeight ?? 1;
  let roll = Math.random() * total;
  for (const item of list) {
    roll -= item.randomWeight ?? 1;
    if (roll <= 0) return item;
  }
  return list[list.length - 1];
}

/** A fresh random character. Options with a low randomWeight (like "None") show up less often. */
export function randomConfig() {
  const out = cloneConfig(DEFAULT_CONFIG);
  for (const ctrl of OPTION_CONTROLS) out[ctrl.key] = pick(OPTION_SETS[ctrl.key]).id;
  for (const ctrl of COLOR_CONTROLS) out[ctrl.key] = pick(ctrl.palette).hex.toLowerCase();
  return out;
}

// ---------------------------------------------------------------------------
//  Share links: the config as compact JSON in base64url inside the URL hash.
// ---------------------------------------------------------------------------

function toBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeConfig(config) {
  const ordered = {};
  for (const key of Object.keys(DEFAULT_CONFIG)) ordered[key] = config[key];
  return toBase64Url(JSON.stringify(ordered));
}

/** Returns a valid config, or null when the code is not readable. */
export function decodeConfig(code) {
  try {
    const raw = JSON.parse(fromBase64Url(code));
    if (!raw || typeof raw !== 'object') return null;
    return normalizeConfig(raw);
  } catch {
    return null;
  }
}
