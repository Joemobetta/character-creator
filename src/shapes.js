// Low-poly shape helpers.
// Every geometry is converted to flat, non-indexed triangles so the browser
// preview and the exported .glb look the same in Unity and Godot.

import * as THREE from 'three';

/** Simple box, centred on its origin. */
export function box(w, h, d) {
  return new THREE.BoxGeometry(w, h, d);
}

/**
 * Tapered box (a six-sided frustum), centred on its origin.
 * wTop/dTop = width and depth at the top, wBot/dBot = at the bottom, h = height.
 */
export function frustum(wTop, dTop, wBot, dBot, h) {
  const hw = wTop / 2, hd = dTop / 2, bw = wBot / 2, bd = dBot / 2, y = h / 2;
  const v = [
    [-bw, -y, bd], [bw, -y, bd], [bw, -y, -bd], [-bw, -y, -bd], // bottom: front-left, front-right, back-right, back-left
    [-hw, y, hd], [hw, y, hd], [hw, y, -hd], [-hw, y, -hd],     // top
  ];
  const faces = [
    [4, 5, 6], [4, 6, 7], // top
    [0, 1, 5], [0, 5, 4], // front (+z)
    [3, 7, 6], [3, 6, 2], // back (-z)
    [0, 4, 7], [0, 7, 3], // left (-x)
    [1, 2, 6], [1, 6, 5], // right (+x)
    [0, 3, 2], [0, 2, 1], // bottom
  ];
  const positions = [];
  for (const f of faces) for (const i of f) positions.push(...v[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return g;
}

/**
 * Square tapered column made from a 4-sided cylinder (axis = Y, centred).
 * halfTop / halfBottom are half-widths. depth stretches the Z axis.
 */
export function taper(halfTop, halfBottom, h, depth = 1) {
  const g = new THREE.CylinderGeometry(halfTop * Math.SQRT2, halfBottom * Math.SQRT2, h, 4, 1);
  g.rotateY(Math.PI / 4);
  if (depth !== 1) g.scale(1, 1, depth);
  return g;
}

/** Low-poly ball. detail 0 = 20 faces, detail 1 = 80 faces. */
export function ico(r, detail = 0) {
  return new THREE.IcosahedronGeometry(r, detail);
}

/** Cone with a flat base, point up (+Y). spin turns it around its own axis. */
export function cone(r, h, sides = 4, spin = 0) {
  const g = new THREE.ConeGeometry(r, h, sides);
  if (spin) g.rotateY(spin);
  return g;
}

/** N-sided cylinder, axis Y. */
export function cyl(rTop, rBot, h, sides = 8) {
  return new THREE.CylinderGeometry(rTop, rBot, h, sides);
}

/** Round dome: a sphere cut at thetaLength = frac * PI (0.5 = top half). */
export function dome(r = 1, frac = 0.5) {
  return new THREE.SphereGeometry(r, 8, 4, 0, Math.PI * 2, 0, Math.PI * frac);
}

/** Convert any geometry to flat-shaded, non-indexed triangles. */
export function flatten(geometry) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.computeVertexNormals();
  return g;
}

/** Make a named mesh from a helper geometry. */
export function mesh(name, geometry, material, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(flatten(geometry), material);
  m.name = name;
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = true;
  m.receiveShadow = false;
  return m;
}
