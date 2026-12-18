// ============================================================================
//  kit.js — shared style helpers: control schema derivation, config
//  normalize / random, and the share-link code.
//
//  A style is a plain object:
//    { id, name, blurb, fileBase, categories, defaults,
//      createMaterials(), applyColors(materials, config), build(config, materials) }
//  prepareStyle(def) adds lookup tables used by the generic code below.
// ============================================================================

const HEX = /^#[0-9a-f]{6}$/i;

/** Deep-ish copy of a config. */
export function cloneConfig(config) {
  return { ...config };
}

/** Add option sets, palettes and control lists derived from the categories. */
export function prepareStyle(def) {
  const optionSets = {};
  const optionControls = [];
  const colorControls = [];
  const colorPalettes = {};
  for (const cat of def.categories) {
    for (const c of cat.controls) {
      if (c.type === 'color') {
        colorPalettes[c.key] = c.palette;
        colorControls.push(c);
      } else {
        optionSets[c.key] = c.options;
        optionControls.push(c);
      }
    }
  }
  return { ...def, optionSets, optionControls, colorControls, colorPalettes };
}

/** Fill in missing or invalid values with the style defaults. */
export function normalizeConfig(raw, style) {
  const out = cloneConfig(style.defaults);
  out.style = style.id;
  if (!raw || typeof raw !== 'object') return out;
  for (const ctrl of style.optionControls) {
    const set = style.optionSets[ctrl.key];
    if (typeof raw[ctrl.key] === 'string' && set.some((o) => o.id === raw[ctrl.key])) out[ctrl.key] = raw[ctrl.key];
  }
  for (const ctrl of style.colorControls) {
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

/** A fresh random character in the given style. */
export function randomConfig(style) {
  const out = cloneConfig(style.defaults);
  out.style = style.id;
  for (const ctrl of style.optionControls) out[ctrl.key] = pick(style.optionSets[ctrl.key]).id;
  for (const ctrl of style.colorControls) out[ctrl.key] = pick(ctrl.palette).hex.toLowerCase();
  return out;
}

// ---------------------------------------------------------------------------
//  Share links: the config as compact JSON in base64url inside the URL hash.
//  Old links without a "style" key load as the low poly style.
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

export function encodeConfig(config, style) {
  const ordered = { style: style.id };
  for (const key of Object.keys(style.defaults)) ordered[key] = config[key] ?? style.defaults[key];
  return toBase64Url(JSON.stringify(ordered));
}

/** Returns a valid config (always with a "style" key), or null when unreadable. */
export function decodeConfig(code, getStyle) {
  try {
    const raw = JSON.parse(fromBase64Url(code));
    if (!raw || typeof raw !== 'object') return null;
    const style = (typeof raw.style === 'string' && getStyle(raw.style)) || getStyle('lowpoly');
    return normalizeConfig(raw, style);
  } catch {
    return null;
  }
}
