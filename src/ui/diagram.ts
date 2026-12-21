// Draws a case as seen from above, with F at the bottom, like the diagrams in JPerm's video.

import type { Pattern } from '../cube/oll.ts';
import { svgElement } from './dom.ts';

const SIDE = 8;
const CELL = 28;
const GAP = 3;
const SIZE = SIDE * 2 + GAP * 4 + CELL * 3;

// The left edge (or top edge) of each of the 5 grid lines, along one axis.
function cellStart(index: number): number {
  if (index === 0) {
    return 0;
  }
  return SIDE + GAP + (index - 1) * (CELL + GAP);
}

function cellLength(index: number): number {
  return index === 0 || index === 4 ? SIDE : CELL;
}

export function caseDiagram(pattern: Pattern, size = 96): SVGElement {
  const svg = svgElement('svg', {
    viewBox: `-2 -2 ${SIZE + 4} ${SIZE + 4}`,
    width: size,
    height: size,
    class: 'diagram',
    role: 'img',
  });
  svg.append(svgElement('rect', { x: SIDE - 1, y: SIDE - 1, width: SIZE - 2 * SIDE + 2, height: SIZE - 2 * SIDE + 2, rx: 4, class: 'diagram-body' }));
  for (let row = 0; row < 5; row++) {
    for (let column = 0; column < 5; column++) {
      const value = pattern[row * 5 + column];
      if (value === '.') {
        continue;
      }
      const isSide = row === 0 || row === 4 || column === 0 || column === 4;
      // Side stickers only show when they have the top color, as in the video's diagrams.
      if (isSide && value !== '1') {
        continue;
      }
      svg.append(
        svgElement('rect', {
          x: cellStart(column),
          y: cellStart(row),
          width: cellLength(column),
          height: cellLength(row),
          rx: isSide ? 2 : 3,
          class: value === '1' ? 'sticker-top' : 'sticker-other',
        }),
      );
    }
  }
  return svg;
}
