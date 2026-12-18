// ============================================================================
//  lowpoly.js — the original Low Poly style.
//  The part lists live in ../parts.js and the character assembly lives in
//  ../builder.js. This file wraps them as one named style for the registry.
// ============================================================================

import { CATEGORIES, DEFAULT_CONFIG } from '../parts.js';
import { createMaterials, applyColors, buildCharacter } from '../builder.js';

export const lowpoly = {
  id: 'lowpoly',
  name: 'Low Poly',
  blurb: 'Chunky flat-shaded game character. Under 2,000 triangles.',
  fileBase: 'lowpoly-character',
  categories: CATEGORIES,
  defaults: DEFAULT_CONFIG,
  createMaterials,
  applyColors,
  build: buildCharacter,
};
