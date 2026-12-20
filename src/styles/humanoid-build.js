// ============================================================================
//  humanoid-build.js — assembles one rigged character: builds every part,
//  skins it, binds the skeleton and attaches the animation clips.
// ============================================================================

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILD_FACTORS, FACE_SHAPES, HEIGHT_SCALE, Bucket } from './humanoid.js';
import { makeJoints, createRig, skinGeometry, buildLegs, buildTorso, buildArms } from './humanoid-rig.js';
import { buildHead, buildHair, buildAccessory } from './humanoid-head.js';
import { buildClips, createHumanoidMaterials, applyHumanoidColors, makeCategories } from './humanoid-anim.js';

export { createHumanoidMaterials, applyHumanoidColors, makeCategories };

// ---------------------------------------------------------------------------
//  Assembly: build geometry, skin it, bind the skeleton, add clips
// ---------------------------------------------------------------------------

const SLOT_ORDER = ['shirt', 'pants', 'outfit', 'accent', 'accessory', 'shoes', 'skin', 'hair', 'eyeWhite', 'iris', 'dark', 'lips', 'metal'];
const SLOT_NAMES = {
  skin: 'Body_Skin', hair: 'Hair', outfit: 'Clothing_Main', accent: 'Clothing_Trim', pants: 'Pants',
  shoes: 'Shoes', accessory: 'Accessory', shirt: 'Shirt', eyeWhite: 'Eye_White', iris: 'Eye_Iris',
  dark: 'Eye_Lash', lips: 'Lips', metal: 'Metal_Trim',
};

export function buildHumanoid(config, materials, spec) {
  const J = makeJoints(spec);
  const hb = BUILD_FACTORS[config.build] || BUILD_FACTORS.average;
  const face = FACE_SHAPES[config.face] || FACE_SHAPES.oval;
  const rig = createRig(J);
  const B = new Bucket();
  const ctx = { config, materials, J, spec, hb, face, B, rig };

  buildLegs(ctx);
  buildTorso(ctx);
  buildArms(ctx);
  buildHead(ctx);
  buildHair(ctx);
  buildAccessory(ctx);

  const root = new THREE.Group();
  root.name = 'Character';
  root.add(rig.bones.Hips);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(rig.list);

  const meshes = [];
  for (const slot of SLOT_ORDER) {
    const list = B.map.get(slot);
    if (!list || !list.length) continue;
    const geos = list.map((entry) => skinGeometry(entry.geometry, rig, entry.bone));
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (!merged) continue;
    const mesh = new THREE.SkinnedMesh(merged, materials[slot]);
    mesh.name = SLOT_NAMES[slot] || slot;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    root.add(mesh);
    meshes.push(mesh);
  }
  root.updateMatrixWorld(true);
  for (const mesh of meshes) mesh.bind(skeleton);

  const heightScale = HEIGHT_SCALE[config.height] || 1;
  root.scale.setScalar(heightScale);
  root.userData.clips = buildClips(rig.bones.Hips.position);
  root.userData.rig = { bones: rig.list.map((b) => b.name), triangles: 0 };
  let tris = 0;
  root.traverse((o) => {
    if (o.isMesh) tris += o.geometry.getAttribute('position').count / 3;
  });
  root.userData.rig.triangles = Math.round(tris);
  return root;
}
