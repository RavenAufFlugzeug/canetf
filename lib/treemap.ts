// A treemap's layout and labels, for the holdings breakdown (components/EtfBreakdown.tsx), the
// Sandbox's set composition (components/SetComposition.tsx) and the home page's picture of the
// breakdown: plain functions (no React), for server and client code alike.

// Tile labels: their sizes, and the space kept clear between a label and its tile's edges.
export const NAME_PX = 11.5;
export const PCT_PX = 11;
export const LABEL_PAD = 6;

// Arial Bold's capital letter widths, in em (the regular weight's are the same or a
// little narrower, so these serve for both).
const CAPS: Record<string, number> = {
  A: 0.722, B: 0.722, C: 0.722, D: 0.722, E: 0.667, F: 0.611, G: 0.778, H: 0.722, I: 0.278,
  J: 0.556, K: 0.722, L: 0.611, M: 0.833, N: 0.722, O: 0.778, P: 0.667, Q: 0.778, R: 0.722,
  S: 0.667, T: 0.611, U: 0.722, V: 0.667, W: 0.944, X: 0.667, Y: 0.667, Z: 0.611,
};

// About how wide `text` is in Arial (the page font) at `px`, rounded up a little so a
// label never ends up touching its tile's edge.
export function textWidth(text: string, px: number) {
  let em = 0;
  for (const ch of text) {
    if (ch in CAPS) em += CAPS[ch];
    else if (/[0-9]/.test(ch)) em += 0.556;
    else if (/[ijlf.,' ]/.test(ch)) em += 0.278;
    else if (/[rt-]/.test(ch)) em += 0.389;
    else if (ch === "%") em += 0.889;
    else if (/[mw]/.test(ch)) em += 0.889;
    else em += 0.611; // other lowercase letters (bold), and anything else
  }
  return em * px * 1.05;
}

// A tile's place: its top left corner, width and height.
export type Box = { x: number; y: number; w: number; h: number };

// How far from square the worst tile in a row would be, laid along a side of this length.
function worstRatio(row: number[], side: number) {
  const sum = row.reduce((a, b) => a + b, 0);
  const max = Math.max(...row);
  const min = Math.min(...row);
  return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min));
}

export function squarify(areas: number[], box: Box): Box[] {
  const out: Box[] = [];
  let free = { ...box };
  let i = 0;
  while (i < areas.length) {
    // Grow a row along the free area's shorter side while that keeps the tiles squarer.
    const side = Math.min(free.w, free.h);
    const row = [areas[i]];
    let next = i + 1;
    while (next < areas.length && worstRatio([...row, areas[next]], side) <= worstRatio(row, side)) {
      row.push(areas[next]);
      next++;
    }
    const sum = row.reduce((a, b) => a + b, 0);
    // No room left (or nothing to place): the rest get no size, rather than 0 ÷ 0.
    if (!(sum > 0) || !(free.w > 0) || !(free.h > 0)) {
      for (let k = i; k < areas.length; k++) out.push({ x: free.x, y: free.y, w: 0, h: 0 });
      break;
    }
    if (free.w >= free.h) {
      // A column down the left of the free area.
      const width = sum / free.h;
      let y = free.y;
      for (const a of row) {
        out.push({ x: free.x, y, w: width, h: a / width });
        y += a / width;
      }
      free = { x: free.x + width, y: free.y, w: free.w - width, h: free.h };
    } else {
      // A row along the top of the free area.
      const height = sum / free.w;
      let x = free.x;
      for (const a of row) {
        out.push({ x, y: free.y, w: a / height, h: height });
        x += a / height;
      }
      free = { x: free.x, y: free.y + height, w: free.w, h: free.h - height };
    }
    i = next;
  }
  return out;
}


// What of `name` fits in `room` px, or null: the whole of it, or else it shortened a
// dot-separated part at a time from the end (ASML.AS -> ASML, ABCD.EF.HI -> ABCD.EF), never
// cut mid-word.
export function fitName(name: string, room: number) {
  const parts = name.split(".");
  for (let n = parts.length; n >= 1; n--) {
    const shown = parts.slice(0, n).join(".");
    if (textWidth(shown, NAME_PX) <= room) return shown;
  }
  return null;
}

// What a tile of this size shows of its name and share: both (two lines) when there's room, else
// just the name (shortened to fit, fitName), centred, else nothing (the key and tooltip still
// have it all). LABEL_PAD stays clear on every side.
export function tileLabel(name: string, share: string, w: number, h: number) {
  const room = w - 2 * LABEL_PAD;
  const fitted = fitName(name, room);
  // Two lines: baselines 18 and 33px down, then the descent and the padding.
  const both = fitted !== null && textWidth(share, PCT_PX) <= room && h >= 33 + 3 + LABEL_PAD;
  // One line, centred: the text's box is about 1.15em tall, with 4px clear above and below it.
  const nameOnly = !both && fitted !== null && h >= NAME_PX * 1.15 + 2 * 4;
  return { name: fitted, both, nameOnly };
}
