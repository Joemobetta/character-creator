// ============================================================================
//  styles/index.js — the style registry.
//  To add a style: create ./yourstyle.js with the shape shown in kit.js,
//  import it here and add it to the list. See STYLES.md.
// ============================================================================

import { prepareStyle } from './kit.js';
import { lowpoly } from './lowpoly.js';
import { anime } from './anime.js';

export const STYLES = [lowpoly, anime].map(prepareStyle);

export function getStyle(id) {
  return STYLES.find((s) => s.id === id) || STYLES[0];
}
