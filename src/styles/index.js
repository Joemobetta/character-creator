// ============================================================================
//  styles/index.js — the style registry.
//  To add a style: create ./yourstyle.js with the shape shown in kit.js,
//  import it here and add it to the list. See STYLES.md.
// ============================================================================

import { prepareStyle } from './kit.js';
import { anime } from './anime.js';
import { realistic } from './realistic.js';

export const STYLES = [anime, realistic].map(prepareStyle);

export function getStyle(id) {
  return STYLES.find((s) => s.id === id) || STYLES[0];
}
