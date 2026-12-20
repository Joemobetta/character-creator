// ============================================================================
//  app.js — 3D stage, controls panel, share links and GLB export.
//  Works with any style in ./styles/index.js. The style decides the parts,
//  the materials and the character builder; this file stays generic.
// ============================================================================

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { STYLES, getStyle } from './styles/index.js';
import { cloneConfig, normalizeConfig, randomConfig, encodeConfig, decodeConfig } from './styles/kit.js';
import { disposeCharacter } from './builder.js';
import './photo3d.js';

const $ = (sel, root = document) => root.querySelector(sel);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const canvas = $('#view');
const stage = $('#stage');
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

// ---------------------------------------------------------------------------
//  State
// ---------------------------------------------------------------------------

let config = readHashConfig() || normalizeConfig(null, getStyle('lowpoly'));
let style = getStyle(config.style);

let renderer = null;
let scene = null;
let camera = null;
let controls = null;
let materials = null;
let character = null;
let webglOk = false;

// Animation state (styles with character.userData.clips get an anim bar)
let mixer = null;
let clips = [];
let currentClip = '';
let animPaused = false;
let lastFrame = 0;

// Externally generated model (Photo to 3D / Sprite to 3D) shown in the stage
let externalModel = null;
let externalBytes = null;
let externalName = '';

let needsRender = true;
let wantAutoRotate = !motionQuery.matches;
let interacting = false;
let userMoved = false;
let resumeTimer = 0;

// ---------------------------------------------------------------------------
//  Share code in the URL hash (#c=...)
// ---------------------------------------------------------------------------

function readHashConfig() {
  const match = /(?:^#|&)c=([A-Za-z0-9_-]+)/.exec(window.location.hash || '');
  return match ? decodeConfig(match[1], getStyle) : null;
}

function writeHash() {
  const code = 'c=' + encodeConfig(config, style);
  try {
    window.history.replaceState(null, '', window.location.pathname + window.location.search + '#' + code);
  } catch {
    // Some browsers block history changes on file:// pages. The hash still works.
    try { window.location.hash = code; } catch { /* ignore */ }
  }
}

function shareUrl() {
  return window.location.href.split('#')[0] + '#c=' + encodeConfig(config, style);
}

// ---------------------------------------------------------------------------
//  3D stage
// ---------------------------------------------------------------------------

function makeBlobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(22, 30, 48, 0.5)');
  grad.addColorStop(0.45, 'rgba(22, 30, 48, 0.24)');
  grad.addColorStop(1, 'rgba(22, 30, 48, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function initScene() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (err) {
    console.warn('WebGL is not available:', err);
    webglOk = false;
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  camera.position.set(2.1, 1.3, 4.6);

  controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 0.92, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 2.2;
  controls.maxDistance = 8.5;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  controls.rotateSpeed = 0.9;
  controls.zoomSpeed = 0.8;
  controls.autoRotateSpeed = 1.8;
  controls.autoRotate = false;

  // --- Lights: soft sky fill, warm key with shadow, cool fill, warm rim ---
  scene.add(new THREE.HemisphereLight(0xffffff, 0xa9b5cc, 1.5));

  const key = new THREE.DirectionalLight(0xffffff, 2.5);
  key.position.set(2.4, 5.2, 3.6);
  key.target.position.set(0, 0.9, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -1.5;
  key.shadow.camera.right = 1.5;
  key.shadow.camera.top = 1.7;
  key.shadow.camera.bottom = -1.7;
  key.shadow.camera.near = 2;
  key.shadow.camera.far = 12;
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 4;
  scene.add(key, key.target);

  const fill = new THREE.DirectionalLight(0xe4ecff, 0.85);
  fill.position.set(-3.4, 2.4, 4.0);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xffe8c8, 0.9);
  rim.position.set(-1.6, 3.4, -4.4);
  scene.add(rim);

  // --- Ground: round stage disc, real shadow, soft contact blob ---
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(2.5, 64).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ name: 'Stage', color: 0xe9eef5, roughness: 1, metalness: 0 }),
  );
  disc.name = 'Stage';
  disc.position.y = 0;
  disc.receiveShadow = true;
  scene.add(disc);

  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 1.3).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: makeBlobTexture(), transparent: true, depthWrite: false, toneMapped: false }),
  );
  blob.name = 'ContactShadow';
  blob.position.set(0, 0.004, 0.02);
  blob.renderOrder = 1;
  scene.add(blob);

  // --- Character ---
  materials = style.createMaterials();
  style.applyColors(materials, config);
  character = style.build(config, materials);
  scene.add(character);

  // --- Controls events ---
  controls.addEventListener('start', () => {
    interacting = true;
    userMoved = true;
    controls.autoRotate = false;
    window.clearTimeout(resumeTimer);
  });
  controls.addEventListener('end', () => {
    interacting = false;
    if (wantAutoRotate) {
      resumeTimer = window.setTimeout(() => { controls.autoRotate = true; }, 2500);
    }
  });
  controls.addEventListener('change', () => { needsRender = true; });

  // --- Keyboard orbit on the focused canvas ---
  canvas.addEventListener('keydown', onCanvasKey);

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    webglOk = false;
    showStageFallback();
  });

  webglOk = true;
  setupAnimation();
  placeCamera();
  resize();
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(resize).observe(stage);
  } else {
    window.addEventListener('resize', resize);
  }
  requestAnimationFrame(tick);
}

function showStageFallback() {
  const box = $('#stage-fallback');
  if (box) box.hidden = false;
}

/** Camera distance that keeps the whole character in view at any screen shape. */
function fitDistance() {
  const aspect = Math.max(0.3, stage.clientWidth / Math.max(1, stage.clientHeight));
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const forHeight = 2.45 / (2 * half);
  const forWidth = 1.95 / (2 * half * aspect);
  return clamp(Math.max(forHeight, forWidth), controls.minDistance, controls.maxDistance);
}

function placeCamera() {
  const dir = camera.position.clone().sub(controls.target);
  if (dir.lengthSq() < 1e-6) dir.set(0.42, 0.07, 0.9);
  dir.normalize();
  camera.position.copy(controls.target).addScaledVector(dir, fitDistance());
  controls.update();
  needsRender = true;
}

function resize() {
  if (!webglOk) return;
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (!userMoved) placeCamera();
  needsRender = true;
}

function tick(now = 0) {
  requestAnimationFrame(tick);
  if (!webglOk) return;
  const delta = lastFrame ? Math.min(0.05, Math.max(0, (now - lastFrame) / 1000)) : 0;
  lastFrame = now;
  if (mixer && !animPaused) {
    mixer.update(delta);
    needsRender = true;
  }
  if (externalModel && wantAutoRotate && !interacting) {
    externalModel.rotation.y += delta * 0.6;
    needsRender = true;
  }
  const moved = controls.update();
  if (moved || needsRender) {
    renderer.render(scene, camera);
    needsRender = false;
  }
}

function orbitBy(dTheta, dPhi, zoomFactor) {
  const offset = camera.position.clone().sub(controls.target);
  const sph = new THREE.Spherical().setFromVector3(offset);
  sph.theta += dTheta;
  sph.phi = clamp(sph.phi + dPhi, controls.minPolarAngle, controls.maxPolarAngle);
  sph.radius = clamp(sph.radius * zoomFactor, controls.minDistance, controls.maxDistance);
  camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sph));
  controls.update();
  needsRender = true;
}

function onCanvasKey(event) {
  let used = true;
  switch (event.key) {
    case 'ArrowLeft': orbitBy(-0.16, 0, 1); break;
    case 'ArrowRight': orbitBy(0.16, 0, 1); break;
    case 'ArrowUp': orbitBy(0, -0.08, 1); break;
    case 'ArrowDown': orbitBy(0, 0.08, 1); break;
    case '+': case '=': orbitBy(0, 0, 0.9); break;
    case '-': case '_': orbitBy(0, 0, 1.1); break;
    case 'Home': camera.position.set(2.1, 1.3, 4.6); controls.target.set(0, 0.92, 0); placeCamera(); break;
    default: used = false;
  }
  if (used) event.preventDefault();
}

// ---------------------------------------------------------------------------
//  Rebuild and recolour
// ---------------------------------------------------------------------------

function rebuildCharacter() {
  if (!webglOk) return;
  clearExternalModel();
  const next = style.build(config, materials);
  scene.remove(character);
  disposeCharacter(character);
  character = next;
  scene.add(character);
  setupAnimation();
  needsRender = true;
}

// ---------------------------------------------------------------------------
//  External models (Photo to 3D / Sprite to 3D)
// ---------------------------------------------------------------------------

function clearExternalModel() {
  if (externalModel && scene) {
    scene.remove(externalModel);
    externalModel.traverse((o) => {
      if (!o.isMesh) return;
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m) continue;
        for (const key of Object.keys(m)) {
          const v = m[key];
          if (v && v.isTexture) v.dispose();
        }
        m.dispose();
      }
    });
  }
  const had = !!externalModel;
  externalModel = null;
  externalBytes = null;
  externalName = '';
  if (character) character.visible = true;
  if (controls && camera && had) {
    controls.target.set(0, 0.92, 0);
    controls.autoRotate = false;
    placeCamera();
  }
  const result = $('#p3d-result');
  if (result) result.hidden = true;
  const animBar = $('#anim-bar');
  if (animBar && clips.length) animBar.hidden = false;
  if (mixer) mixer.timeScale = animPaused ? 0 : 1;
  needsRender = true;
}

/** Put a generated .glb (from the laptop) in the stage instead of the builder character. */
async function loadExternalGLB(buffer, opts = {}) {
  if (!webglOk) throw new Error('The 3D view is not available in this browser.');
  const gltf = await new GLTFLoader().parseAsync(buffer, '');
  const root = gltf.scene || (gltf.scenes && gltf.scenes[0]);
  if (!root) throw new Error('The model file is empty.');
  clearExternalModel();
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const span = Math.max(size.x, size.y, size.z);
  if (!isFinite(span) || span <= 0.0001) throw new Error('The model file has no shape in it.');
  const targetHeight = opts.height || 1.7;
  const scale = Math.min(targetHeight / Math.max(0.0001, size.y), 1.9 / span);
  // Centre on the vertical axis and stand it on the ground.
  root.position.set(-center.x, -box.min.y, -center.z);
  root.scale.multiplyScalar(scale);
  const holder = new THREE.Group();
  holder.name = 'ExternalModel';
  holder.add(root);
  scene.add(holder);
  externalModel = holder;
  externalBytes = buffer.slice(0);
  externalName = opts.filename || 'photo3d-model.glb';
  if (character) character.visible = false;
  if (mixer) mixer.timeScale = 0;
  const animBar = $('#anim-bar');
  if (animBar) animBar.hidden = true;

  const top = size.y * scale;
  controls.target.set(0, top * 0.5, 0);
  controls.autoRotate = false;
  const dir = camera.position.clone().sub(controls.target);
  if (dir.lengthSq() < 1e-6) dir.set(0.35, 0.12, 0.93);
  dir.normalize();
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const aspect = Math.max(0.3, stage.clientWidth / Math.max(1, stage.clientHeight));
  const need = top * 1.3 + 0.35;
  const dist = clamp(Math.max(need / (2 * half), need / (2 * half * aspect)), controls.minDistance, controls.maxDistance);
  camera.position.copy(controls.target).addScaledVector(dir, dist);
  controls.update();

  const result = $('#p3d-result');
  const text = $('#p3d-result-text');
  if (result) result.hidden = false;
  if (text) text.textContent = opts.label || 'Your model is in the viewer. It is a static mesh (no skeleton). Turn it, then download the .glb.';
  needsRender = true;
  announce('3D model loaded in the viewer.');
  return { height: top, meshes: (() => { let n = 0; root.traverse((o) => { if (o.isMesh) n += 1; }); return n; })() };
}

// ---------------------------------------------------------------------------
//  Animation bar (Idle / Walk / Run, when the style provides clips)
// ---------------------------------------------------------------------------

function setupAnimation() {
  if (mixer) {
    mixer.stopAllAction();
    mixer = null;
  }
  clips = (character && character.userData && character.userData.clips) || [];
  currentClip = '';
  const bar = $('#anim-bar');
  ui.pauseBtn = null;
  if (!webglOk || !clips.length || !bar) {
    if (bar) {
      bar.hidden = true;
      bar.textContent = '';
    }
    ui.animButtons = [];
    return;
  }
  mixer = new THREE.AnimationMixer(character);
  animPaused = motionQuery.matches;
  bar.hidden = false;
  bar.textContent = '';
  ui.animButtons = clips.map((clip) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'anim-btn';
    btn.textContent = clip.name;
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', () => playClip(clip.name, true));
    bar.append(btn);
    return { el: btn, name: clip.name };
  });
  const pause = document.createElement('button');
  pause.type = 'button';
  pause.className = 'anim-btn anim-pause';
  pause.addEventListener('click', toggleAnimPause);
  bar.append(pause);
  ui.pauseBtn = pause;
  playClip(clips[0].name, true);
}

function playClip(name, restart = false) {
  if (!mixer) return;
  const clip = clips.find((c) => c.name === name);
  if (!clip) return;
  if (currentClip === name && !restart) return;
  currentClip = name;
  mixer.stopAllAction();
  const action = mixer.clipAction(clip);
  action.reset();
  action.setLoop(THREE.LoopRepeat, Infinity);
  action.play();
  mixer.timeScale = animPaused ? 0 : 1;
  syncAnimUI();
  needsRender = true;
}

function toggleAnimPause() {
  if (!mixer) return;
  animPaused = !animPaused;
  mixer.timeScale = animPaused ? 0 : 1;
  syncAnimUI();
  needsRender = true;
  announce(animPaused ? 'Animation paused.' : `Animation playing: ${currentClip}.`);
}

function syncAnimUI() {
  for (const b of ui.animButtons || []) {
    b.el.setAttribute('aria-pressed', b.name === currentClip ? 'true' : 'false');
  }
  if (ui.pauseBtn) {
    ui.pauseBtn.textContent = animPaused ? 'Play' : 'Pause';
    ui.pauseBtn.setAttribute('aria-pressed', animPaused ? 'true' : 'false');
  }
}

function setAnimation(name) {
  playClip(name, false);
  return currentClip;
}

function applyMotionPreference() {
  wantAutoRotate = !motionQuery.matches;
  if (controls) {
    controls.autoRotate = wantAutoRotate && !interacting;
    window.clearTimeout(resumeTimer);
  }
  needsRender = true;
}

if (typeof motionQuery.addEventListener === 'function') {
  motionQuery.addEventListener('change', applyMotionPreference);
} else if (typeof motionQuery.addListener === 'function') {
  motionQuery.addListener(applyMotionPreference);
}

// ---------------------------------------------------------------------------
//  Style picker
// ---------------------------------------------------------------------------

function buildStylePicker() {
  const bar = $('#style-picker');
  if (!bar) return;
  bar.textContent = '';
  for (const s of STYLES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'style-btn';
    btn.dataset.style = s.id;
    btn.setAttribute('aria-pressed', s.id === style.id ? 'true' : 'false');
    btn.title = s.blurb;
    const name = document.createElement('span');
    name.className = 'style-btn-name';
    name.textContent = s.name;
    const blurb = document.createElement('span');
    blurb.className = 'style-btn-blurb';
    blurb.textContent = s.blurb;
    btn.append(name, blurb);
    btn.addEventListener('click', () => switchStyle(s.id));
    bar.append(btn);
  }
}

function switchStyle(id) {
  if (id === style.id) return;
  style = getStyle(id);
  config = normalizeConfig(null, style);
  materials = style.createMaterials();
  style.applyColors(materials, config);
  rebuildCharacter();
  buildControlsPanel();
  buildStylePicker();
  syncUI();
  writeHash();
  setExportStatus(`${style.name} style loaded. Pick the parts, then download the .glb.`, '');
  announce(`${style.name} style loaded.`);
}

// ---------------------------------------------------------------------------
//  Controls panel (built from the style's category list)
// ---------------------------------------------------------------------------

const ui = { buttons: [], tabs: [], panels: [], animButtons: [], pauseBtn: null };

function buildControlsPanel() {
  const tablist = $('#tabs');
  const body = $('#panel-body');
  tablist.textContent = '';
  body.textContent = '';
  ui.buttons.length = 0;
  ui.tabs.length = 0;
  ui.panels.length = 0;

  style.categories.forEach((cat, index) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'tab';
    tab.id = `tab-${cat.id}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', `panel-${cat.id}`);
    tab.setAttribute('aria-selected', index === 0 ? 'true' : 'false');
    tab.tabIndex = index === 0 ? 0 : -1;
    tab.textContent = cat.label;
    tab.addEventListener('click', () => selectTab(index, false));
    tablist.append(tab);
    ui.tabs.push(tab);

    const panel = document.createElement('div');
    panel.className = 'part-tabpanel';
    panel.id = `panel-${cat.id}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.hidden = index !== 0;
    for (const ctrl of cat.controls) panel.append(buildControl(ctrl));
    body.append(panel);
    ui.panels.push(panel);
  });

  if (!tablist.dataset.bound) {
    tablist.addEventListener('keydown', onTabKey);
    tablist.dataset.bound = '1';
  }
}

function selectTab(index, focusTab) {
  ui.tabs.forEach((tab, i) => {
    const on = i === index;
    tab.setAttribute('aria-selected', on ? 'true' : 'false');
    tab.tabIndex = on ? 0 : -1;
    ui.panels[i].hidden = !on;
  });
  if (focusTab) ui.tabs[index].focus();
}

function onTabKey(event) {
  const current = ui.tabs.indexOf(document.activeElement);
  if (current < 0) return;
  const last = ui.tabs.length - 1;
  let next = null;
  switch (event.key) {
    case 'ArrowRight': next = current === last ? 0 : current + 1; break;
    case 'ArrowLeft': next = current === 0 ? last : current - 1; break;
    case 'Home': next = 0; break;
    case 'End': next = last; break;
    default: return;
  }
  event.preventDefault();
  selectTab(next, true);
}

function buildControl(ctrl) {
  const wrap = document.createElement('div');
  wrap.className = 'control';

  const head = document.createElement('div');
  head.className = 'control-head';
  const label = document.createElement('span');
  label.className = 'control-label';
  label.id = `label-${ctrl.key}`;
  label.textContent = ctrl.label;
  const value = document.createElement('span');
  value.className = 'control-value';
  value.dataset.valueFor = ctrl.key;
  head.append(label, value);

  const group = document.createElement('div');
  group.className = ctrl.type === 'color' ? 'swatches' : 'chips';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-labelledby', label.id);

  const items = ctrl.type === 'color'
    ? ctrl.palette.map((c) => ({ id: c.hex.toLowerCase(), name: c.name }))
    : ctrl.options.map((o) => ({ id: o.id, name: o.name }));

  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.key = ctrl.key;
    btn.dataset.value = item.id;
    btn.setAttribute('aria-pressed', 'false');
    if (ctrl.type === 'color') {
      btn.className = 'swatch';
      btn.style.backgroundColor = item.id;
      btn.setAttribute('aria-label', item.name);
      btn.title = item.name;
    } else {
      btn.className = 'chip';
      btn.textContent = item.name;
    }
    btn.addEventListener('click', () => setValue(ctrl.key, item.id, ctrl.type === 'option'));
    group.append(btn);
    ui.buttons.push({ el: btn, key: ctrl.key, value: item.id, name: item.name });
  }

  wrap.append(head, group);
  return wrap;
}

function syncUI() {
  for (const b of ui.buttons) {
    b.el.setAttribute('aria-pressed', config[b.key] === b.value ? 'true' : 'false');
  }
  for (const ctrl of style.optionControls) {
    const selected = style.optionSets[ctrl.key].find((o) => o.id === config[ctrl.key]);
    setValueLabel(ctrl.key, selected ? selected.name : '');
  }
  for (const ctrl of style.colorControls) {
    const match = ctrl.palette.find((c) => c.hex.toLowerCase() === config[ctrl.key]);
    setValueLabel(ctrl.key, match ? match.name : config[ctrl.key]);
  }
}

function setValueLabel(key, text) {
  const el = document.querySelector(`[data-value-for="${key}"]`);
  if (el) el.textContent = text;
}

// ---------------------------------------------------------------------------
//  Changing the character
// ---------------------------------------------------------------------------

function setValue(key, value, rebuild) {
  if (config[key] === value) return;
  config[key] = value;
  commit(rebuild);
}

function commit(rebuild) {
  if (webglOk) {
    style.applyColors(materials, config);
    if (rebuild) rebuildCharacter();
    needsRender = true;
  }
  writeHash();
  syncUI();
}

function onRandomize() {
  config = randomConfig(style);
  commit(true);
  announce('New random character.');
}

function onReset() {
  config = normalizeConfig(null, style);
  commit(true);
  announce('Character reset to the starter look.');
  setExportStatus('Character reset to the starter look.', '');
}

function onHashChange() {
  const next = readHashConfig();
  if (!next) return;
  const changedStyle = next.style !== style.id;
  config = next;
  if (changedStyle) {
    style = getStyle(config.style);
    materials = style.createMaterials();
    style.applyColors(materials, config);
    rebuildCharacter();
    buildControlsPanel();
    buildStylePicker();
    syncUI();
  } else {
    commit(true);
  }
  announce('Character loaded from the link.');
}

// ---------------------------------------------------------------------------
//  Messages
// ---------------------------------------------------------------------------

function setExportStatus(text, tone) {
  const el = $('#export-status');
  if (!el) return;
  el.textContent = text;
  el.className = 'export-status' + (tone ? ' ' + tone : '');
}

function announce(text) {
  const el = $('#sr-status');
  if (el) el.textContent = text;
}

// ---------------------------------------------------------------------------
//  Share link
// ---------------------------------------------------------------------------

function legacyCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.append(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

async function onShare() {
  const url = shareUrl();
  writeHash();
  let ok = false;
  try {
    await navigator.clipboard.writeText(url);
    ok = true;
  } catch {
    ok = legacyCopy(url);
  }
  const label = $('#btn-share-label');
  if (ok) {
    setExportStatus('Share link copied. Send it to someone and they will see this same character.', 'ok');
    announce('Share link copied to the clipboard.');
    if (label) {
      label.textContent = 'Link copied';
      window.setTimeout(() => { label.textContent = 'Copy share link'; }, 2000);
    }
  } else {
    setExportStatus('Copy this link to share the character: ' + url, 'error');
  }
}

// ---------------------------------------------------------------------------
//  GLB export (and reload check with GLTFLoader)
// ---------------------------------------------------------------------------

/**
 * Styles with toon materials (like Anime) give each preview material a
 * standard material in userData.exportMaterial. glTF has no toon material,
 * so the export swaps to those for the parse and swaps back afterwards.
 */
function swapForExport(root) {
  const backup = [];
  root.traverse((o) => {
    if (o.isMesh && o.material && o.material.userData && o.material.userData.exportMaterial) {
      backup.push([o, o.material]);
      o.material = o.material.userData.exportMaterial;
    }
  });
  return () => {
    for (const [o, mat] of backup) o.material = mat;
  };
}

async function buildGLB() {
  const exporter = new GLTFExporter();
  const restore = swapForExport(character);
  try {
    return await exporter.parseAsync(character, { binary: true, onlyVisible: true, animations: clips });
  } finally {
    restore();
  }
}

/** Load the exported bytes back and report what a game engine will see. */
async function inspectGLB(buffer) {
  const gltf = await new GLTFLoader().parseAsync(buffer, '');
  let meshes = 0;
  let triangles = 0;
  const names = [];
  const materialsSeen = new Set();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (o.isMesh) {
      meshes += 1;
      names.push(o.name);
      const pos = o.geometry.getAttribute('position');
      triangles += pos ? pos.count / 3 : 0;
      if (o.material && o.material.name) materialsSeen.add(o.material.name);
    }
  });
  const bounds = new THREE.Box3().setFromObject(gltf.scene);
  const animationNames = (gltf.animations || []).map((a) => a.name);
  let bones = 0;
  gltf.scene.traverse((o) => { if (o.isBone) bones += 1; });
  return {
    meshes,
    triangles,
    names,
    materials: [...materialsSeen],
    bones,
    animations: animationNames.length,
    animationNames,
    minY: bounds.min.y,
    maxY: bounds.max.y,
    minX: bounds.min.x,
    maxX: bounds.max.x,
    minZ: bounds.min.z,
    maxZ: bounds.max.z,
    height: bounds.max.y - bounds.min.y,
  };
}

async function onDownload() {
  const btn = $('#btn-download');
  const label = $('#btn-download-label');
  if (!webglOk || btn.disabled) return;
  if (externalModel && externalBytes) {
    // The stage shows a generated model: download that exact file.
    const blob = new Blob([externalBytes], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = externalName;
    a.rel = 'noopener';
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    setExportStatus(`${externalName} saved (${Math.max(1, Math.round(externalBytes.byteLength / 1024))} KB). This is the model the laptop made, unchanged.`, 'ok');
    announce(`Download started: ${externalName}.`);
    return;
  }
  const fileBase = style.fileBase;
  btn.disabled = true;
  if (label) label.textContent = 'Building .glb…';
  setExportStatus('Building your .glb file…', '');
  try {
    const buffer = await buildGLB();
    const info = await inspectGLB(buffer);
    const wantsAnim = clips.length > 0;
    const sane = info.meshes > 0
      && Math.abs(info.minY) < 0.02
      && info.maxY > 1.6
      && info.maxY < 2.3
      && (!wantsAnim || info.animations > 0);
    if (!sane) {
      throw new Error(`the reload check failed (${info.meshes} meshes, feet at ${info.minY.toFixed(2)}, top at ${info.maxY.toFixed(2)}, ${info.animations} animations)`);
    }

    // If the style changed while the export was running, use its name if possible.
    const fileName = `${style.id === config.style ? fileBase : fileBase}.glb`;
    const blob = new Blob([buffer], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);

    const kb = Math.max(1, Math.round(buffer.byteLength / 1024));
    const animText = info.animations
      ? `, ${info.animations} animations (${info.animationNames.join(', ')}), ${info.bones} bones`
      : '';
    setExportStatus(
      `${fileName} saved: ${kb} KB, ${Math.round(info.triangles).toLocaleString('en-US')} triangles, ${info.meshes} named meshes${animText}, `
      + `${info.height.toFixed(2)} m tall, feet at 0. Reload check passed.`,
      'ok',
    );
    announce(`Download started: ${fileName}.`);
  } catch (err) {
    console.error('GLB export failed:', err);
    setExportStatus('The .glb file could not be made. ' + (err && err.message ? err.message : String(err)), 'error');
  } finally {
    btn.disabled = false;
    if (label) label.textContent = 'Download .glb';
  }
}

// ---------------------------------------------------------------------------
//  Start
// ---------------------------------------------------------------------------

function init() {
  buildStylePicker();
  buildControlsPanel();
  syncUI();

  const hint = $('#stage-hint');
  if (hint && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
    hint.textContent = 'Drag to rotate · Pinch to zoom';
  }

  initScene();

  // Put the share code in the address bar right away, and once more after load
  // (some preview frames tidy the URL after the page has started).
  writeHash();
  if (document.readyState === 'complete') window.setTimeout(writeHash, 0);
  else window.addEventListener('load', writeHash, { once: true });

  $('#btn-randomize').addEventListener('click', onRandomize);
  $('#btn-reset').addEventListener('click', onReset);
  $('#btn-share').addEventListener('click', onShare);
  $('#btn-download').addEventListener('click', onDownload);
  window.addEventListener('hashchange', onHashChange);

  if (!webglOk) {
    showStageFallback();
    $('#btn-download').disabled = true;
    setExportStatus('The 3D preview is not available in this browser, so the download is off.', 'error');
  } else {
    applyMotionPreference();
  }

  // Small handle for debugging and automated checks.
  window.characterBuilder = {
    getConfig: () => cloneConfig(config),
    getStyleId: () => style.id,
    switchStyle,
    buildGLB,
    inspectGLB,
    getAnimations: () => clips.map((c) => c.name),
    getCurrentAnimation: () => currentClip,
    setAnimation,
    playClip,
    toggleAnimPause,
    loadExternalGLB,
    clearExternalModel,
    hasExternalModel: () => !!externalModel,
  };
}

init();
