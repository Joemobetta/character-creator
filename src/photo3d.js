// ============================================================================
//  photo3d.js — "Photo to 3D" and "Sprite to 3D".
//  Sends pictures to Joseph's laptop (local TripoSR server reached through a
//  Cloudflare tunnel), shows progress, then loads the returned .glb into the
//  same 3D viewer as the built characters.
// ============================================================================

const API_BASE = 'https://cc-api.joemobetta.com';
const API_KEY = 'PZI1DcbpQ51pcTiesPKFc2iMLuu5_kySokMN-AFeTO0';
const HEALTH_TIMEOUT_MS = 9000;

const $ = (sel) => document.querySelector(sel);

const MODES = {
  photo: {
    eyebrow: 'Photo to 3D',
    title: 'Make a 3D model from a photo',
    note: 'Send a photo of a person or a thing. The laptop on Joseph\'s desk turns it into a 3D model and puts it in the viewer below.',
    pick: 'Choose a photo',
    pickHint: 'JPG or PNG · whole body in the picture · plain background works best · up to 3 photos',
    multiple: true,
    resultLabel: 'Your photo model is in the viewer.',
  },
  sprite: {
    eyebrow: 'Sprite to 3D',
    title: 'Make a 3D model from a 2D sprite',
    note: 'Send a 2D game sprite (a character drawing). The laptop turns the flat picture into a 3D model and puts it in the viewer below.',
    pick: 'Choose a sprite',
    pickHint: 'PNG with a transparent background works best · one character in the middle',
    multiple: false,
    resultLabel: 'Your sprite model is in the viewer.',
  },
};

let mode = 'photo';
let items = []; // { dataUrl, name, w, h }
let busy = false;
let jobId = '';
let pollTimer = 0;
let clockTimer = 0;
let startedAt = 0;
let finished = false;

// ---------------------------------------------------------------------------
//  Small helpers
// ---------------------------------------------------------------------------

function apiFetch(path, options = {}, timeoutMs = 0) {
  const ctrl = new AbortController();
  const timer = timeoutMs ? window.setTimeout(() => ctrl.abort(), timeoutMs) : 0;
  const headers = Object.assign({ 'X-CC-Key': API_KEY }, options.headers || {});
  return fetch(API_BASE + path, Object.assign({}, options, { headers, signal: ctrl.signal, cache: 'no-store' }))
    .finally(() => { if (timer) window.clearTimeout(timer); });
}

async function checkHealth(timeoutMs = HEALTH_TIMEOUT_MS) {
  try {
    const res = await apiFetch('/health', { method: 'GET' }, timeoutMs);
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || data.service !== 'cc-laptop-3d') return null;
    return data;
  } catch {
    return null;
  }
}

async function errorText(res) {
  try {
    const data = await res.json();
    if (data && data.message) return data.message;
  } catch { /* ignore */ }
  if (res.status === 401 || res.status === 403) return 'The laptop refused the request (key mismatch). Run Setup.bat on the laptop again.';
  if (res.status === 429) return 'The laptop is busy with other models right now. Wait a minute, then try again.';
  if (res.status === 413) return 'That picture is too big. Use a smaller picture (under 10 MB).';
  return `The laptop answered with an error (code ${res.status}).`;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That file is not a picture this browser can read. Use a JPG or PNG.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.readAsDataURL(file);
  });
}

/** Shrink the picture in the browser so the upload stays small and fast. */
async function prepareFile(file, keepAlpha) {
  if (!file || !/^image\//.test(file.type)) throw new Error('Please choose a picture file (JPG or PNG).');
  if (file.size > 20 * 1024 * 1024) throw new Error('That picture is larger than 20 MB. Choose a smaller one.');
  const raw = await readFileAsDataUrl(file);
  const img = await loadImage(raw);
  const max = 1024;
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!keepAlpha) {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, h);
  }
  g.drawImage(img, 0, 0, w, h);
  const keepPng = keepAlpha && (file.type === 'image/png' || file.type === 'image/webp');
  const dataUrl = keepPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.9);
  return { dataUrl, name: file.name, w, h };
}

// ---------------------------------------------------------------------------
//  Modal state helpers
// ---------------------------------------------------------------------------

function el(id) { return document.getElementById(id); }

function showOnly(id) {
  for (const box of ['p3d-status', 'p3d-offline', 'p3d-error']) {
    const node = el(box);
    if (node) node.hidden = box !== id;
  }
}

function setStatus(text, pct) {
  showOnly('p3d-status');
  const stage = el('p3d-stage');
  const bar = el('p3d-bar');
  if (stage) stage.textContent = text;
  if (bar) bar.style.width = `${Math.max(2, Math.min(100, pct))}%`;
}

function showOffline() {
  showOnly('p3d-offline');
  const conn = el('p3d-conn');
  if (conn) {
    conn.textContent = '3D laptop: offline';
    conn.className = 'p3d-conn offline';
  }
}

function showError(message) {
  showOnly('p3d-error');
  const box = el('p3d-error');
  if (box) box.textContent = message;
}

function setBusy(on) {
  busy = on;
  const go = el('p3d-go');
  const cancel = el('p3d-cancel');
  const file = el('p3d-file');
  const pick = el('p3d-drop');
  if (go) {
    go.disabled = on || !items.length;
    go.textContent = on ? 'Working…' : 'Make 3D model';
  }
  if (cancel) cancel.textContent = on ? 'Hide' : 'Close';
  if (file) file.disabled = on;
  if (pick) pick.classList.toggle('disabled', on);
}

function stopTimers() {
  if (pollTimer) window.clearTimeout(pollTimer);
  if (clockTimer) window.clearInterval(clockTimer);
  pollTimer = 0;
  clockTimer = 0;
}

function startClock() {
  if (clockTimer) window.clearInterval(clockTimer);
  const tick = () => {
    const out = el('p3d-elapsed');
    if (!out) return;
    const secs = Math.round((Date.now() - startedAt) / 1000);
    out.textContent = `Time so far: ${secs} s. The light model usually takes 1 to 2 minutes. You can hide this window; the model will still load when it is ready.`;
  };
  tick();
  clockTimer = window.setInterval(tick, 1000);
}

function renderThumbs() {
  const box = el('p3d-thumbs');
  const hint = el('p3d-file-hint');
  if (box) {
    box.textContent = '';
    items.forEach((item, i) => {
      const cell = document.createElement('div');
      cell.className = 'p3d-thumb';
      const img = document.createElement('img');
      img.src = item.dataUrl;
      img.alt = `Picture ${i + 1}: ${item.name}`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'p3d-thumb-x';
      remove.setAttribute('aria-label', `Remove picture ${i + 1}`);
      remove.textContent = '×';
      remove.addEventListener('click', () => {
        if (busy) return;
        items.splice(i, 1);
        renderThumbs();
        setBusy(false);
      });
      cell.append(img, remove);
      box.append(cell);
    });
  }
  if (hint) {
    if (mode === 'photo' && items.length > 1) {
      hint.textContent = `You picked ${items.length} photos. The light model builds from the first photo only; the others stay as reference.`;
    } else if (mode === 'sprite' && items.length === 1) {
      hint.textContent = 'Sprite ready. A transparent background gives the best shape.';
    } else if (items.length === 1) {
      hint.textContent = 'Photo ready. One person, shown large in the picture, gives the best result.';
    } else {
      hint.textContent = '';
    }
  }
  const go = el('p3d-go');
  if (go && !busy) go.disabled = !items.length;
}

function resetModal() {
  stopTimers();
  jobId = '';
  busy = false;
  finished = false;
  items = [];
  const conf = MODES[mode];
  el('p3d-eyebrow').textContent = conf.eyebrow;
  el('p3d-title').textContent = conf.title;
  el('p3d-note').textContent = conf.note;
  el('p3d-pick-title').textContent = conf.pick;
  el('p3d-pick-hint').textContent = conf.pickHint;
  const input = el('p3d-file');
  input.value = '';
  input.multiple = conf.multiple;
  el('p3d-thumbs').textContent = '';
  el('p3d-file-hint').textContent = '';
  showOnly('');
  const conn = el('p3d-conn');
  conn.textContent = 'Checking the 3D laptop…';
  conn.className = 'p3d-conn';
  setBusy(false);
  renderThumbs();
}

async function refreshConnection() {
  const conn = el('p3d-conn');
  const health = await checkHealth();
  if (!conn) return;
  if (health) {
    conn.textContent = health.model_ready
      ? '3D laptop: online and ready.'
      : '3D laptop: online, still loading the model (this can take a minute).';
    conn.className = 'p3d-conn online';
    showOnly('');
  } else {
    // Show the offline help right away so nobody has to guess what to do.
    showOffline();
    conn.textContent = '3D laptop: offline.';
  }
}

function openModal(nextMode) {
  mode = nextMode === 'sprite' ? 'sprite' : 'photo';
  const modal = el('p3d-modal');
  if (!modal) return;
  resetModal();
  modal.hidden = false;
  document.body.classList.add('p3d-open-body');
  refreshConnection();
  const close = el('p3d-close');
  if (close) close.focus();
}

function closeModal() {
  const modal = el('p3d-modal');
  if (!modal) return;
  stopTimers();
  modal.hidden = true;
  document.body.classList.remove('p3d-open-body');
  busy = false;
}

// ---------------------------------------------------------------------------
//  Create the model
// ---------------------------------------------------------------------------

async function startJob() {
  if (busy || !items.length) return;
  stopTimers();
  setBusy(true);
  finished = false;
  jobId = '';
  showOnly('');
  setStatus('Checking the 3D laptop…', 4);

  const health = await checkHealth();
  if (!health) {
    setBusy(false);
    showOffline();
    return;
  }
  const conn = el('p3d-conn');
  if (conn) {
    conn.textContent = health.model_ready ? '3D laptop: online and ready.' : '3D laptop: online (model still loading).';
    conn.className = 'p3d-conn online';
  }

  setStatus(
    health.model_ready
      ? 'Sending the picture to the laptop…'
      : 'Sending the picture. The laptop is still loading the model, so the wait is a little longer.',
    10,
  );
  startedAt = Date.now();
  startClock();

  let res;
  try {
    const path = mode === 'photo' ? '/api/photo' : '/api/sprite';
    res = await apiFetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ images: items.map((i) => i.dataUrl) }),
    }, 90000);
  } catch (err) {
    setBusy(false);
    if (err && err.name === 'AbortError') showError('The laptop did not answer in time. Check that it is on and online, then try again.');
    else showOffline();
    return;
  }

  if (!res.ok) {
    setBusy(false);
    showError(await errorText(res));
    return;
  }

  let data;
  try {
    data = await res.json();
  } catch {
    setBusy(false);
    showError('The laptop sent a reply this page could not read. Try again.');
    return;
  }
  jobId = data.job_id || '';
  if (!jobId) {
    setBusy(false);
    showError('The laptop did not return a job number. Try again.');
    return;
  }
  pollJob();
}

async function pollJob() {
  if (!jobId) return;
  let res;
  try {
    res = await apiFetch(`/api/jobs/${encodeURIComponent(jobId)}`, { method: 'GET' }, 15000);
  } catch (err) {
    // Network blip: keep trying a few times before giving up.
    if (Date.now() - startedAt < 8 * 60 * 1000) {
      pollTimer = window.setTimeout(pollJob, 2500);
      return;
    }
    stopTimers();
    setBusy(false);
    showOffline();
    return;
  }
  if (!res.ok) {
    stopTimers();
    setBusy(false);
    if (res.status === 404) showError('The laptop forgot this job (it may have restarted). Close this window and try again.');
    else showError(await errorText(res));
    return;
  }
  const job = await res.json();
  const pct = Math.max(6, Math.min(98, Number(job.progress) || 0));
  const text = job.message || 'Working on the laptop…';
  if (job.status === 'queued' || job.status === 'running') {
    setStatus(text, pct);
    pollTimer = window.setTimeout(pollJob, 1500);
    return;
  }
  if (job.status === 'error') {
    stopTimers();
    setBusy(false);
    showError(`${job.message || job.error || 'The laptop could not build this model.'} Try another picture, or a picture with a plainer background.`);
    return;
  }
  if (job.status === 'done') {
    await finishJob();
  }
}

async function finishJob() {
  setStatus('Almost done: fetching the 3D model…', 99);
  let res;
  try {
    res = await apiFetch(`/api/result/${encodeURIComponent(jobId)}.glb`, { method: 'GET' }, 60000);
  } catch {
    stopTimers();
    setBusy(false);
    showOffline();
    return;
  }
  if (!res.ok) {
    stopTimers();
    setBusy(false);
    showError(await errorText(res));
    return;
  }
  let buffer;
  try {
    buffer = await res.arrayBuffer();
  } catch {
    stopTimers();
    setBusy(false);
    showError('The model download was cut off. Try again.');
    return;
  }
  stopTimers();
  finished = true;
  const cb = window.characterBuilder;
  if (!cb || typeof cb.loadExternalGLB !== 'function') {
    setBusy(false);
    showError('The 3D viewer is not ready in this browser, so the model cannot be shown. The laptop built it, but this page cannot load it.');
    return;
  }
  try {
    await cb.loadExternalGLB(buffer, {
      filename: mode === 'photo' ? 'photo-model.glb' : 'sprite-model.glb',
      label: `${MODES[mode].resultLabel} This is a static mesh (no skeleton). Turn it, then download the .glb.`,
    });
  } catch (err) {
    setBusy(false);
    showError('The model came back but the viewer could not open it. Try again. ' + (err && err.message ? err.message : ''));
    return;
  }
  closeModal();
  const status = el('export-status');
  if (status) {
    status.textContent = `${MODES[mode].resultLabel} It is a static mesh made by the light model on the laptop (no skeleton, no animations). Turn it with a drag, then click Download .glb, or click Back to builder.`;
    status.className = 'export-status ok';
  }
}

// ---------------------------------------------------------------------------
//  Wiring
// ---------------------------------------------------------------------------

function bind() {
  const modal = el('p3d-modal');
  if (!modal) return;

  document.querySelectorAll('.p3d-open').forEach((btn) => {
    btn.addEventListener('click', () => openModal(btn.dataset.mode));
  });
  el('p3d-close').addEventListener('click', closeModal);
  el('p3d-cancel').addEventListener('click', closeModal);
  modal.addEventListener('click', (event) => {
    if (event.target === modal) closeModal();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !modal.hidden) closeModal();
  });

  const input = el('p3d-file');
  input.addEventListener('change', async () => {
    const files = Array.from(input.files || []);
    input.value = '';
    if (!files.length || busy) return;
    showOnly('');
    try {
      const list = MODES[mode].multiple ? files.slice(0, 3) : files.slice(0, 1);
      if (!MODES[mode].multiple) items = [];
      for (const file of list) {
        if (items.length >= (MODES[mode].multiple ? 3 : 1)) break;
        const prepared = await prepareFile(file, mode === 'sprite' || file.type === 'image/png');
        items.push(prepared);
      }
      renderThumbs();
      setBusy(false);
    } catch (err) {
      showError(err && err.message ? err.message : 'Could not read that picture.');
    }
  });

  el('p3d-go').addEventListener('click', startJob);

  const back = el('btn-p3d-back');
  if (back) {
    back.addEventListener('click', () => {
      const cb = window.characterBuilder;
      if (cb && typeof cb.clearExternalModel === 'function') cb.clearExternalModel();
      const status = el('export-status');
      if (status) {
        status.textContent = 'Back in the builder. Pick the parts, then download the .glb.';
        status.className = 'export-status';
      }
    });
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
else bind();
