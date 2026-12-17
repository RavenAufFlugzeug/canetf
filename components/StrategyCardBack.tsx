import { useId, useRef } from "react";
import { useSteppedAnimations } from "@/lib/useSteppedAnimations";
import { SURPRISE } from "@/components/LogoMark";

// The Teegesellschaft card back: white, with a cup of coffee on its saucer in the middle, drawn in white brush strokes: a
// thick rim round the coffee (a latte, with a heart poured on it in milk), the
// bowl's sides thickening to its foot, a handle curling back into it on the right, and a
// saucer swept round under it, thin at the back and thick at the front; round the bowl, a ring
// of black diamonds. The cup and saucer are a slightly darker white, the bowl hiding the saucer
// behind it. They are a little narrow and tall, centred on the card.
//
// Behind the cup sits the cat (the logo's head, in white, as big as on the Sandbox's decks),
// her head up over the rim, a paw on it and her tail curled round the saucer. Pointed at, she
// is surprised, as on the Sandbox's deck (three yellow strokes pop out by her ear and her mouth
// opens). Clicked (the deck marked data-happy until the pointer leaves), she is happy instead,
// as on the Sandbox's deck (her mouth a little "ω"), the roses on her hat turning: she tips the
// cup a little to the right (towards her paw) and the saucer to the left, and her tail swishes (.strategy-cat-*,
// .strategy-tail, .strategy-cup and .strategy-saucer in globals.css).

// Her head: the logo's, but with more of her face showing here, fluffy lower down too, two more
// tufts sticking out from each cheek below the first, and her jaw's corners tucked in a little.
// Inside each ear, a lighter shade of her fur.
const INNER_EARS = "M38.4 17.5 43.6 24.5H37.6ZM61.6 17.5 56.4 24.5H62.4Z";
const HEAD =
  "M35 26 37 12 47 26Q48 24.3 49 26 50 24 51 26 52 24.3 53 26L63 12 65 26V33L67.6 35.2 65 36.8 67 39.4 65 40.6V42L67.6 43.8 65 45.4 66.6 47.6 64.4 48.6Q63 52 60 52H40Q37 52 35.6 48.6L33.4 47.6 35 45.4 32.4 43.8 35 42V40.6L33 39.4 35 36.8 32.4 35.2 35 33Z";
// Her tail: bushy and furry, its outline a few soft locks of fur along both edges,
// leaning towards its tip; already thick where it starts, it fills out well towards its end, a big
// rounded plume. It starts behind the cup, comes out on its left and curls round the front of the
// saucer to the right, its tip turning up by the handle. It is drawn over the cup in one
// piece, hidden where it is behind the cup's upper part.
const TAIL =
  "M116.2 246.9Q102.9 244.8 63.6 252.9Q68.3 253.5 66.1 255.8Q49.1 261.4 24.2 300.2Q27.6 297.0 28.2 300.4Q24.0 322.5 59.0 358.8Q56.5 354.4 59.6 354.4Q72.7 365.7 110.5 374.1Q106.4 370.6 109.1 369.5Q122.9 377.0 158.5 379.7Q154.0 376.4 156.4 374.9Q170.8 381.8 206.7 381.7Q202.0 378.4 204.3 376.6Q219.0 382.8 254.5 380.5Q249.6 377.2 251.8 375.1Q267.4 379.8 307.4 370.3Q302.1 368.1 304.2 365.1Q336.5 355.7 346.3 344.9Q342.5 341.6 340.0 330.7Q347.0 326.3 346.1 313.7Q338.9 313.3 328.5 309.1Q328.9 300.8 320.3 296.0Q308.4 302.0 284.0 317.1Q281.8 315.9 285.3 310.4Q258.4 317.7 246.6 325.8Q244.3 324.2 248.6 320.0Q215.3 323.3 202.4 330.9Q200.1 329.3 204.6 325.7Q171.5 326.8 158.3 332.9Q156.1 331.2 160.9 328.3Q127.5 326.6 114.0 331.2Q112.0 329.4 117.1 327.2Q87.5 321.6 75.0 322.5Q74.0 320.5 79.6 320.5Q65.3 311.3 60.4 306.1Q61.9 305.0 62.9 310.7Q73.5 292.3 79.7 283.1Q81.7 283.4 77.8 287.4Q105.6 281.4 119.8 277.1Z";
// Her left paw (on our right), holding on to the cup's edge where it curves away at the back on
// the right, in front of the corner of her chin: rounded on top, its three toes curling over
// the rim.
const PAW = "M271 182C271 154 331 154 331 182a10 8.5 0 0 1 -20 0a10 8.5 0 0 1 -20 0a10 8.5 0 0 1 -20 0Z";
// Her hat, a fascinator worn to one side, over her left ear (on our right), her other ear
// standing up in front of it: a small round disc tilted on her head, a big rose on its right with
// ribbon loops fanning out behind and a smaller, darker rose in front of it lower on its left, and a net veil hanging from it over her brow, dotted. The disc pale
// cream, the rose and loops purple, the veil a sheer charcoal mesh; each outlined in white.
// Drawn in her head's units.
// Her right ear (on our left) on its own, to draw again in front of the hat's brim.
const LEFT_EAR = "M35 29 37 12 47 26 47 29Z";
// Its two outer sides, outlined (its foot runs into her head, so it has no outline).
const LEFT_EAR_EDGE = "M35 27 37 12 47 26";
const STRAW = "oklch(0.88 0.05 78)";
const ROSE = "oklch(0.8 0.09 305)";
const ROSE_SHADE = "oklch(0.58 0.15 305)";
const ROSE_DEEP = "oklch(0.6 0.15 305)";
// The veil: hanging from under the disc down over her brow, its lower edge a soft curve.
const VEIL = "M46.6 19.6C45.4 25.6 47.6 31.6 54 33.6 61 35.4 67.6 32.6 69.6 26.4L68.6 18.2Z";
const VEIL_DOTS: [number, number][] = [
  [50, 24.6],
  [55.6, 28.6],
  [61.8, 25.2],
  [52, 30.4],
  [64.6, 29.6],
  [58.4, 32.2],
];
// The ribbon loops behind the rose, each a long narrow loop fanning out from it: [angle, length].
const LOOPS: [number, number][] = [
  [-155, 6.4],
  [-100, 7.2],
  [-40, 7.6],
  [10, 6.4],
];
const ROSE_PETALS: [number, number][] = [
  [49.48, 14.43],
  [46.93, 16.69],
  [43.45, 15.86],
  [42.52, 12.77],
  [45.07, 10.51],
  [48.55, 11.34],
];
// Her colour, the near-black; her outline, eyes and mouth white; inside her ears, grey.
// A tri-colour (calico) cat: white fur with orange and black patches, outlined in dark ink as the
// card's other outlines are, her eyes and mouth in the same ink; pink inside her ears.
const CAT = "oklch(0.985 0.006 85)";
const CAT_INK = "#111214";
const INNER_EAR = "oklch(0.84 0.07 10)";
const CALICO_ORANGE = "oklch(0.76 0.155 55)";
// (Her dark is a warm brown-grey, as a drawn calico's is, light enough for her eyes to show on it.)
const CALICO_BLACK = "oklch(0.31 0.03 46)";
// Her calico patches, in her head's units (each clipped to her head), after a drawn calico: each
// side of her face its own colour, from her ear down her cheek, with soft rounded edges (the brown
// curving round her eye, clear of it), and a narrow white blaze between her eyes down to her white muzzle and chin. Warm brown on
// her right (on our left), orange on her left, up under the hat.
const CALICO_HEAD: [string, string][] = [
  ["M28 4L48 20Q46.5 25.5 45.6 29.5 44.6 33 41.5 34.2 38.6 35 37.6 38 37 41.5 34 43 31 42.6 28 41Z", CALICO_BLACK],
  ["M50 4H72V44Q66 45.5 61 44.5 55.8 43 53.8 40 51.8 37 51.6 33 51.4 28 50 22Z", CALICO_ORANGE],
];
// Her tail's patches, in the drawing's units (each clipped to the tail): orange where it comes out
// from behind the cup, dark over its end.
const CALICO_TAIL: [string, string][] = [
  ["M17.5 337.8A58 46 -20 1 0 126.5 298.2A58 46 -20 1 0 17.5 337.8Z", CALICO_ORANGE],
  ["M236.2 318.9A66 74 15 1 0 363.8 353.1A66 74 15 1 0 236.2 318.9Z", CALICO_BLACK],
];

// A tabby's coat instead: warm grey-brown fur with dark stripes, an "M" of three on her brow, two
// across each cheek and a line from the outer corner of each eye, a cream muzzle and chin, and her
// tail ringed, its tip dark. In the same units as the calico's patches (each clipped likewise).
const TABBY_FUR = "oklch(0.68 0.035 70)";
const TABBY_STRIPE = "oklch(0.38 0.03 55)";
const TABBY_CREAM = "oklch(0.9 0.025 85)";
const TABBY_HEAD: [string, string][] = [
  ["M43.5 44Q50 39.5 56.5 44 57.5 50.5 50 53 42.5 50.5 43.5 44Z", TABBY_CREAM],
  ["M49.2 34.5L50 23 50.8 34.5Z", TABBY_STRIPE],
  ["M46.4 32.5L44.2 22.6 47.4 32.2Z", TABBY_STRIPE],
  ["M53.6 32.5L55.8 22.6 52.6 32.2Z", TABBY_STRIPE],
  ["M41 21.5 39.2 17.6 42.6 21.4Z", TABBY_STRIPE],
  ["M59 21.5 60.8 17.6 57.4 21.4Z", TABBY_STRIPE],
  ["M40.2 39.6 34.6 37.2 35 38.6Z", TABBY_STRIPE],
  ["M59.8 39.6 65.4 37.2 65 38.6Z", TABBY_STRIPE],
  ["M32 41.4Q36.5 41.4 40.2 43.2 36.4 43.6 32.4 43.2Z", TABBY_STRIPE],
  ["M32.6 45.4Q36.6 45.6 39.8 47.4 36.4 47.6 33 47.2Z", TABBY_STRIPE],
  ["M68 41.4Q63.5 41.4 59.8 43.2 63.6 43.6 67.6 43.2Z", TABBY_STRIPE],
  ["M67.4 45.4Q63.4 45.6 60.2 47.4 63.6 47.6 67 47.2Z", TABBY_STRIPE],
];
const TABBY_TAIL: [string, string][] = [
  ...[52, 104, 156, 208, 258].map(
    (x): [string, string] => [`M${x} 230L${x + 16} 230 ${x + 22} 400 ${x + 6} 400Z`, TABBY_STRIPE],
  ),
  ["M400 230H306L314 400H400Z", TABBY_STRIPE],
];

// Her coats: the fur under the patches, the patches on her head and tail, and her ear in front of
// the hat. COAT picks the one she wears.
const COATS = {
  calico: { fur: CAT, head: CALICO_HEAD, tail: CALICO_TAIL, ear: CALICO_BLACK },
  tabby: { fur: TABBY_FUR, head: TABBY_HEAD, tail: TABBY_TAIL, ear: TABBY_FUR },
};
const COAT: keyof typeof COATS = "calico";
const { fur: FUR, head: HEAD_PATCHES, tail: TAIL_PATCHES, ear: EAR } = COATS[COAT];
// Her veil, over white fur: a sheer charcoal mesh, edged and dotted in charcoal.
const VEIL_INK = "oklch(0.34 0.012 270)";

// The saucer: a ring thin at the back, thick at the front (the space between two ellipses).
const SAUCER =
  "M34 318a166 42 0 1 0 332 0a166 42 0 1 0 -332 0ZM44 312a156 32 0 1 0 312 0a156 32 0 1 0 -312 0Z";
// The bowl: its inside (to hide the saucer behind it), and its sides, thickening to its foot.
const INSIDE = "M66 196C68 276 120 322 200 324 280 322 332 276 334 196Z";
const SIDES =
  "M66 196C68 276 120 326 200 328 280 326 332 276 334 196L320 200C316 266 270 306 200 308 130 306 84 266 80 200Z";
// A leaf of the saucer's clover: heart-shaped, drawn pointing up with its tip at the clover's
// middle (the clover is four of them, turned a quarter at a time).
const LEAF = "M0 0C-.55-.35-.6-.95-.25-.95-.08-.95 0-.82 0-.72 0-.82.08-.95.25-.95.6-.95.55-.35 0 0Z";
const HANDLE = "M318 222Q362 200 366 228 368 254 330 282 310 296 286 300";
// The ring of black diamonds round the bowl, below its rim: along a curve dipping to the
// front, each narrowing as the bowl turns away towards its sides.
const DIAMONDS = Array.from({ length: 5 }, (_, i) => {
  const u = (i - 2) / 2.4; // about -0.83 to 0.83 across the bowl
  const x = 200 + u * 118;
  const y = 258 + 12 * (1 - u * u);
  const w = 22 * Math.sqrt(1 - u * u);
  const h = 25;
  return `M${x - w} ${y}L${x} ${y - h}L${x + w} ${y}L${x} ${y + h}Z`;
}).join("");
// The coffee, a latte: a caramel crema, deepening to brown at the rim.
const CREMA = "oklch(0.74 0.075 64)";
const CREMA_EDGE = "oklch(0.5 0.09 50)";
// The cup's and saucer's outline (the cup's rim, walls and handle, the saucer's edge): a warm
// golden yellow-orange.
const GOLD = "oklch(0.8 0.15 75)";
// The cup and saucer, a slightly darker white; the cup's inside wall (seen where the coffee dips as
// it sloshes) a little shaded.
// The cup a little smaller than drawn, about the middle of its foot (all of its parts alike: the
// bowl, the coffee and her paw on its rim, and the copy hiding her tail behind it).
const CUP_SIZE = "translate(200 324) scale(0.9) translate(-200 -324)";
const BODY = "oklch(0.965 0.004 250)";
// The cup's shadow on the saucer, a little darker than its white.
const SAUCER_WELL = "oklch(0.9 0.007 250)";
const CUP_WALL = "oklch(0.84 0.012 250)";
// Poured on it, in milk, a heart with a smaller one above it (a tulip), and the line of the
// pour running down through them, all softened so the milk seems to melt into the crema.
const MILK = "oklch(0.97 0.015 85)";
const HEART =
  "M200 197.4C200 195.2 211 192.7 226.4 193.3C252.2 194.1 250.6 202.5 200 210.7C149.4 202.5 147.8 194.1 173.6 193.3C189 192.7 200 195.2 200 197.4Z";
const SMALL_HEART =
  "M200 187.3C200 186.2 205.3 185 212.7 185.3C225.1 185.7 224.3 189.8 200 193.7C175.7 189.8 174.9 185.7 187.3 185.3C194.7 185 200 186.2 200 187.3Z";

// The table: its top, a diamond seen from its front corner (its corners rounded), and its left side
// (the right side is it mirrored), down from the top's front-left edge, its hem in soft waves,
// lowest at the front corner.
const TABLE_TOP =
  "M169 236Q200 222 231 236L419 323Q450 337 419 351L231 438Q200 452 169 438L-19 351Q-50 337 -19 323Z";
// The table is drawn large, then shrunk to TABLE_SCALE about the middle of its top (where the
// cup stands), so it sits under the saucer without crowding the card.
const TABLE_SCALE = 0.7;
// How much of its sides' full drop the body keeps (so it stands up off the ground on its legs), and
// its legs below: short and sturdy, dark brown, at its three front corners, the front one reaching
// lowest (nearest).
const TABLE_BODY = 0.78;
const TABLE_LEGS = ["M-48 500H-14V566H-48Z", "M183 596H217V666H183Z", "M414 500H448V566H414Z"];
const TABLE_LEG = "oklch(0.34 0.05 45)";
// On each front side, near its top, three four-pointed stars in a row, creamy white outlined in
// white, the middle one biggest, its bottom point long; slanted with the side (each about its own
// middle). The left side's [path, x, y]; the right side's are them mirrored. In the table's units.
const TABLE_STARS: [string, number, number][] = [
  ["M-8 385.3Q-5.6 397.9 7 400.3Q-5.6 402.7 -8 415.3Q-10.4 402.7 -23 400.3Q-10.4 397.9 -8 385.3Z", -8, 400.3],
  ["M68 416.3Q72 437.3 93 441.3Q72 445.3 68 488.8Q64 445.3 43 441.3Q64 437.3 68 416.3Z", 68, 441.3],
  ["M146 455.2Q148.6 468.6 162 471.2Q148.6 473.7 146 487.2Q143.4 473.7 130 471.2Q143.4 468.6 146 455.2Z", 146, 471.2],
];
const TABLE_STAR_FILL = "oklch(0.985 0.03 92)";
const TABLE_LEFT =
  "M-50 368Q-50 337-22 350L186 446Q200 452 200 466L200 686C179 676 181 654 160 644 139 634 139 662 118 652 97 642 97 616 76 606 55 596 55 624 34 614 13 604 13 578 -8 568 -29 558 -29 570 -50 560Z";

// The card's background, a garden under a pastel sky: the sky light blue fading to pink at the
// horizon, sparkles and twinkling stars in it, fluffy clouds outlined in pastel along the
// horizon, and rolling green hills, darker as they come nearer. It fills the inside of the outline
// (cropped to its shape, never stretched), with dandelion clocks in the grass. All the time there
// is a breeze (app/globals.css, "tea-"): the clouds drift with it, the stars twinkle, and the
// dandelions sway as their seeds blow away.
const SPARKLES = [
  [14, 30],
  [40, 12],
  [76, 18],
  [92, 44],
  [52, 36],
  [6, 66],
  [28, 8],
  [66, 28],
  [34, 50],
  [86, 8],
  [96, 60],
  [22, 58],
];
// Twinkles: small four-pointed stars, each where it is and how big.
const TWINKLE = "M0-1C.1-.2.2-.1 1 0 .2.1.1.2 0 1-.1.2-.2.1-1 0-.2-.1-.1-.2 0-1Z";
const TWINKLES = [
  [22, 18, 2.6],
  [70, 12, 2],
  [88, 36, 2.8],
  [8, 48, 2],
  [60, 46, 1.8],
  [46, 24, 1.6],
];
const CLOUD = "M-4 76c0-5 5-8 9-6 1-5 8-7 11-3 3-3 9-1 9 3 3 0 5 3 4 6Z";

// Dandelion clocks in the grass: a thin teal stem up to a round orange centre (its left side a
// deeper orange), and pale lavender seeds spoking out round it, each ending in a little fork. A few
// spokes at the top right are gone: those seeds float away (.tea-seed), rising off to the right
// and fading, over and over, while the head sways on its stem (.tea-dandelion). Drawn about the
// foot of its stem, its head DANDELION_STEM up, in the garden's units: [x, y (where it stands),
// size, which way it leans (degrees)]. A few scattered over the hills, smaller further off (and
// clear of the corner clovers). The wind comes from the left in waves: each
// bends with it a moment after the one to its left (by its x), so the gust runs across the field.
const DANDELION_STEM = 13;
// All of them drawn this much bigger than their listed sizes (which keep them smaller further off).
const DANDELION_SCALE = 1.25;
// Its colours: a teal stem, and white seeds edged in lavender, so they show against the pastel
// sky and the pale hills (the centre is an orange, its left side deeper).
const DANDELION_STEM_INK = "oklch(0.58 0.12 175)";
const DANDELION_SEED_INK = "oklch(0.84 0.06 300)";
const DANDELION_R = 4.6;
const WAVE_S = 4.2; // one gust's round (.tea-dandelion)
// The table's red cloth in the wind keeps time with the grass, a little after it.
const CLOTH_WIND = { animationDelay: `${-WAVE_S + 0.4}s`, animationDuration: `${WAVE_S}s` };
const WAVE_CROSS_S = 1.8; // how long a gust takes to cross the garden
const DANDELIONS: [number, number, number, number][] = [
  // Far off, on the back hill (the first BACK_HILL of them, behind the middle hill).
  [2, 83, 0.4, -3],
  [7, 80, 0.5, -5],
  [17, 83.5, 0.42, 2],
  [85, 80.5, 0.44, 2],
  [91, 77.5, 0.56, 4],
  // On the middle hill.
  [11, 103, 0.85, -4],
  [84, 106, 0.92, 3],
];
const BACK_HILL = 5;
// In front of the table (drawn over it, in the meadow: Meadow), scattered across its foot and the
// front of the card, bigger as they come nearer. Clear of the clover in the bottom right corner.
const FRONT_DANDELIONS: [number, number, number, number][] = [
  [38, 111, 0.8, -2],
  [63, 107, 0.72, 4],
  [27, 124, 1.15, -3],
  [52, 127.5, 1.05, 2],
  [70, 119.5, 0.95, 5],
];
// A full head's spokes: twelve, every 30 degrees (0 to the right, clockwise), from the top.
const SPOKE_COUNT = 12;
const spokeAngle = (i: number) => -90 + i * (360 / SPOKE_COUNT);
// How many neighbouring spokes a head has lost to the wind, picked by its own number: about two in
// five are still full (0), the rest are missing two to four.
const GAPS = [0, 0, 2, 3, 4];
// A number from 0 to 1 that stays the same for the same dandelion and `k` (from where it stands),
// so each head's gap is its own but never changes.
const settled = (x: number, y: number, k: number) => {
  const v = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453;
  return v - Math.floor(v);
};
// A spoke from the centre's edge out to its fork, in the head's units (centred on it).
const spokePath = (deg: number) => {
  const a = (deg * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const end = DANDELION_R;
  const [x, y] = [c * end, s * end];
  const fork = (turn: number) => {
    const b = a + turn;
    return `M${x.toFixed(2)} ${y.toFixed(2)}l${(Math.cos(b) * 1.3).toFixed(2)} ${(Math.sin(b) * 1.3).toFixed(2)}`;
  };
  return `M${(c * 1.1).toFixed(2)} ${(s * 1.1).toFixed(2)}L${x.toFixed(2)} ${y.toFixed(2)}${fork(-0.75)}${fork(0.75)}`;
};
// The leaves at a dandelion's foot: long pointed blades curving out either side, two shades of
// green (each blade [path, darker]), in its own units about the stem's foot. Each dandelion has
// its own tuft (leavesOf): some of these blades, each its own length and slant, the tuft
// sometimes mirrored.
const LEAVES: [string, boolean][] = [
  ["M-0.4 0.5C-1.2-2-2.8-4.2-4.6-5.2-3.4-3.4-2.6-1.4-2 0.6Z", true],
  ["M0.6 0.6C1.6-0.8 3-1.8 4.6-2 3.4-1 2.6 0 2.2 0.8Z", true],
  ["M0 0.6C-0.6-1.2-1.8-2.6-3.4-3-2.4-1.8-1.7-0.4-1.4 0.7Z", false],
  ["M0.2 0.6C0.8-2.2 2-4.6 3.6-6 2.8-4 2.2-1.8 1.8 0.7Z", false],
  ["M-0.2 0.6C-0.4-1.8-0.4-3.6-1.2-5.6-0.2-3.8 0.4-1.8 0.6 0.6Z", false],
  ["M-0.8 0.7C-2.2-0.2-3.6-0.6-5.2-0.4-3.8 0.2-2.6 0.8-1.8 1.1Z", true],
];
// A dandelion's own tuft, from where it stands: which blades (two at least), how long and how
// slanted each, and whether it is mirrored.
function leavesOf(x: number, y: number) {
  const blades = LEAVES.map(([d, dark], i) => ({
    d,
    dark,
    keep: settled(x, y, 10 + i) > 0.4,
    scale: 0.75 + settled(x, y, 20 + i) * 0.55,
    slant: (settled(x, y, 30 + i) - 0.5) * 18,
  }));
  const kept = blades.filter((b) => b.keep);
  const tuft = kept.length >= 2 ? kept : blades.slice(0, 2);
  return { tuft, mirror: settled(x, y, 40) > 0.5 };
}
// Tufts of grass in the bare spots: [x, y (where it grows), size, which hill (0 back, 1 middle,
// 2 front)], in the garden's units. Each tuft its own (grassOf): three to six thin blades, each its
// own height, curve and lean, in two tones of its hill's green (lighter further off). They
// rustle in the same gusts as the dandelions.
const GRASS: [number, number, number, number][] = [
  // Behind the table: on the back hill and the middle hill.
  [26, 80.5, 0.55, 0],
  [74, 77, 0.6, 0],
  [3, 108, 0.9, 1],
  [96, 101, 0.85, 1],
];
const FRONT_GRASS: [number, number, number, number][] = [
  // In front of the table: at its foot, and along the front of the card (the dark hill at the left).
  [31, 117, 0.85, 1],
  [80, 113, 0.8, 1],
  [16, 129, 0.9, 2],
  [64, 126, 0.95, 1],
];
// Each hill's grass and leaves: [darker, lighter], each close to the hill's own green (so they sit
// in it rather than standing out), a little darker and a little lighter.
const GRASS_TONES: [string, string][] = [
  ["oklch(0.79 0.1 148)", "oklch(0.84 0.09 140)"],
  ["oklch(0.68 0.11 165)", "oklch(0.72 0.11 156)"],
  ["oklch(0.45 0.08 208)", "oklch(0.57 0.085 198)"],
];
// The tops of the middle and front hills (their outlines, sampled), for which hill a spot is on.
const MIDDLE_HILL: [number, number][] = [
  [0, 102], [10, 98.5], [18, 97.5], [34, 100], [50, 103], [60, 105], [70, 106], [86, 99.5], [100, 100],
];
const FRONT_HILL: [number, number][] = [
  [0, 117], [14, 112.5], [28, 115], [40, 121], [52, 126.5], [60, 125.5], [62, 130],
];
const along = (line: [number, number][], x: number) => {
  for (let i = 1; i < line.length; i++) {
    const [x0, y0] = line[i - 1];
    const [x1, y1] = line[i];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return null;
};
// Which hill (x, y) stands on: 0 the back, 1 the middle, 2 the front.
function hillAt(x: number, y: number) {
  const front = along(FRONT_HILL, x);
  if (front !== null && y >= front) return 2;
  const middle = along(MIDDLE_HILL, x);
  return middle !== null && y >= middle ? 1 : 0;
}

function Grass({ x, y, size }: { x: number; y: number; size: number; hill?: number }) {
  // Its blades, from where it grows: how many, and each one's place, height, lean and tone.
  const count = 3 + Math.floor(settled(x, y, 50) * 4);
  const blades = Array.from({ length: count }, (_, i) => {
    const dx = (settled(x, y, 60 + i) - 0.5) * 3.2;
    const h = 2.2 + settled(x, y, 70 + i) * 3.2;
    const lean = (settled(x, y, 80 + i) - 0.45) * 3.4 + dx * 0.35;
    const w = 0.42 + settled(x, y, 90 + i) * 0.25;
    return {
      d: `M${(dx - w).toFixed(2)} 0.4Q${(dx + lean * 0.25).toFixed(2)} ${(-h * 0.55).toFixed(2)} ${(dx + lean).toFixed(2)} ${(-h).toFixed(2)}Q${(dx + lean * 0.25 + w * 0.6).toFixed(2)} ${(-h * 0.5).toFixed(2)} ${(dx + w).toFixed(2)} 0.4Z`,
      light: settled(x, y, 100 + i) > 0.5,
    };
  });
  // In tones of the hill it grows on.
  const [dark, light] = GRASS_TONES[hillAt(x, y)];
  // In the same gusts as the dandelions, bending as their stems do.
  const wave = (x / 100) * WAVE_CROSS_S - WAVE_S;
  return (
    <g transform={`translate(${x} ${y}) scale(${size * DANDELION_SCALE})`}>
      <g className="tea-grass" style={{ animationDelay: `${wave}s`, animationDuration: `${WAVE_S}s` }}>
        {blades.map((b) => (
          <path key={b.d} d={b.d} fill={b.light ? light : dark} />
        ))}
      </g>
    </g>
  );
}

// A loose seed: its stalk and its fork, upright.
const SEED = "M0 1.6V-1M0-1-1.1-2.1M0-1 1.1-2.1";
// A seed in the air (blowing off a head, or across the garden in a gust): a fine white stroke,
// light against the sky. `className` moves it.
function FlyingSeed({ className, style }: { className: string; style: React.CSSProperties }) {
  return (
    <path
      d={SEED}
      className={className}
      style={style}
      fill="none"
      stroke="white"
      strokeWidth="0.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}
// The seeds blowing away from each head: where each starts (by the head), and how long after
// the head's others it sets off (s).
// Gusts of wind: now and then a seed sails right across the garden from the left, bobbing and
// tumbling, then is gone a while (.tea-gust): at what height it crosses, how big it is, how long
// its whole round takes (crossing, then waiting) and when it first sets off (s).
const GUSTS: [number, number, number, number][] = [
  [44, 1.3, 11, 1.5],
  [62, 1.1, 14, 6],
  [30, 0.95, 17, 10.5],
];
// The seeds blowing away from a head with a gap: up to three, each setting off from the gap (at
// its middle, or a spoke either side), a while after the one before (s).
const LOOSE_AFTER = [0, 1.6, 3.1];

function Dandelion({ x, y, size, lean }: { x: number; y: number; size: number; lean: number }) {
  // Where it is in the gust: the further right, the later the wind reaches it (a negative delay,
  // so all are moving from the start).
  const wave = (x / 100) * WAVE_CROSS_S - WAVE_S;
  // When its loose seeds set off: scattered, but the same each time.
  const delay = (x * 0.37 + y * 0.11) % 3;
  // Its gap: how many spokes it has lost, and where round the head they were.
  const missing = GAPS[Math.floor(settled(x, y, 1) * GAPS.length)];
  const start = Math.floor(settled(x, y, 2) * SPOKE_COUNT);
  const gone = (i: number) => (i - start + SPOKE_COUNT) % SPOKE_COUNT < missing;
  const spokes = Array.from({ length: SPOKE_COUNT }, (_, i) => i)
    .filter((i) => !gone(i))
    .map((i) => spokePath(spokeAngle(i)))
    .join("");
  // Its own tuft of leaves, in tones of the hill it stands on.
  const leaves = leavesOf(x, y);
  const leafTones = GRASS_TONES[hillAt(x, y)];
  // Its loose seeds, setting off from where the gap is.
  const loose = Array.from({ length: Math.min(missing, LOOSE_AFTER.length) }, (_, k) => {
    const a = (spokeAngle(start + (missing - 1) / 2 + (k - 1) * 0.8) * Math.PI) / 180;
    // (Rounded, so the server's and the browser's sums agree to the last digit when it is drawn.)
    const at = (v: number) => Math.round(v * 100) / 100;
    return { x: at(Math.cos(a) * 4.4), y: at(Math.sin(a) * 4.4), after: LOOSE_AFTER[k] };
  });
  return (
    <g transform={`translate(${x} ${y}) scale(${size * DANDELION_SCALE}) rotate(${lean})`}>
      {/* The stem, bending with the wind: rooted at its foot, it bows over to the right as the gust
          reaches it and straightens again with a little overshoot (.tea-stem animates its curve);
          the head rides on its tip, tipping with it (.tea-head). Each leans its own way. */}
      <path
        d={`M0 0Q0 ${-DANDELION_STEM / 2} 0 ${-DANDELION_STEM}`}
        className="tea-stem"
        fill="none"
        stroke={DANDELION_STEM_INK}
        strokeWidth="0.8"
        strokeLinecap="round"
        style={{ animationDelay: `${wave}s`, animationDuration: `${WAVE_S}s` }}
      />
      <g transform={`translate(0 ${-DANDELION_STEM})`}>
        <g className="tea-head" style={{ animationDelay: `${wave}s`, animationDuration: `${WAVE_S}s` }}>
          {/* The seeds: white, over a soft lavender edge so they show against the pale sky. */}
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={spokes} stroke={DANDELION_SEED_INK} strokeWidth="1.05" />
            <path d={spokes} stroke="white" strokeWidth="0.55" />
          </g>
          <circle r="1.35" fill="oklch(0.8 0.17 75)" />
          <path d="M0-1.35A1.35 1.35 0 0 0 0 1.35 1.65 1.65 0 0 1 0-1.35Z" fill="oklch(0.7 0.18 52)" />
        </g>
      </g>
      {/* Its leaves, round the stem's foot (in front of it), rustling in the same gust. */}
      <g className="tea-leaves" style={{ animationDelay: `${wave + 0.15}s`, animationDuration: `${WAVE_S}s` }}>
        <g transform={leaves.mirror ? "scale(-1 1)" : undefined}>
          {leaves.tuft.map((b) => (
            <path
              key={b.d}
              d={b.d}
              fill={b.dark ? leafTones[0] : leafTones[1]}
              transform={`rotate(${b.slant.toFixed(1)}) scale(${b.scale.toFixed(2)})`}
            />
          ))}
        </g>
      </g>
      {/* Its seeds blowing away, up to the right. */}
      {loose.map(({ x: sx, y: sy, after }) => (
        <g key={`${sx}-${sy}`} transform={`translate(${sx} ${sy - DANDELION_STEM})`}>
          <FlyingSeed className="tea-seed" style={{ animationDelay: `${-(delay * 1.3 + after)}s` }} />
        </g>
      ))}
    </g>
  );
}
function Garden({ id }: { id: string }) {
  return (
    <span aria-hidden className="absolute inset-[3px] overflow-hidden rounded-[6px]">
      <svg viewBox="0 0 100 130" preserveAspectRatio="xMidYMid slice" className="block size-full">
        <defs>
          <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="oklch(0.83 0.075 230)" />
            <stop offset="0.28" stopColor="oklch(0.9 0.045 255)" />
            <stop offset="0.41" stopColor="oklch(0.92 0.05 330)" />
            <stop offset="0.5" stopColor="oklch(0.93 0.06 15)" />
          </linearGradient>
        </defs>
        <rect width="100" height="130" fill={`url(#${id}-sky)`} />
        {SPARKLES.map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="0.55" fill="white" />
        ))}
        {TWINKLES.map(([x, y, size], i) => (
          <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${size})`}>
            <path
              d={TWINKLE}
              fill="white"
              className="tea-twinkle"
              style={{ animationDelay: `${-i * 0.3}s` }}
            />
          </g>
        ))}
        <g
          fill="white"
          stroke="oklch(0.84 0.07 10)"
          strokeWidth="0.6"
          strokeLinejoin="round"
          className="tea-cloud"
        >
          <path d={CLOUD} />
          <path d={CLOUD} transform="translate(100 -5) scale(-1 1)" />
        </g>
        <path d="M0 77C20 71 40 75 55 73 72 71 88 69 100 72V130H0Z" fill="oklch(0.87 0.08 145)" />
        {/* Seeds blown across the garden now and then, showing the wind. */}
        {GUSTS.map(([y, size, round, start]) => (
          <g key={y} transform={`translate(-6 ${y}) scale(${size})`}>
            <FlyingSeed className="tea-gust" style={{ animationDuration: `${round}s`, animationDelay: `${start}s` }} />
          </g>
        ))}
        {/* Dandelions far off on the back hill, in front of it. */}
        {GRASS.filter((g) => g[3] === 0).map(([x, y, size, hill]) => (
          <Grass key={`${x}-${y}`} x={x} y={y} size={size} hill={hill} />
        ))}
        {DANDELIONS.slice(0, BACK_HILL).map(([x, y, size, lean]) => (
          <Dandelion key={`${x}-${y}`} x={x} y={y} size={size} lean={lean} />
        ))}
        <path d="M0 102C18 96 34 100 50 103 70 107 86 98 100 100V130H0Z" fill="oklch(0.76 0.1 165)" />
        {/* And nearer, on the middle hill. */}
        {GRASS.filter((g) => g[3] === 1).map(([x, y, size, hill]) => (
          <Grass key={`${x}-${y}`} x={x} y={y} size={size} hill={hill} />
        ))}
        {DANDELIONS.slice(BACK_HILL).map(([x, y, size, lean]) => (
          <Dandelion key={`${x}-${y}`} x={x} y={y} size={size} lean={lean} />
        ))}
        <path d="M0 117C14 111 28 115 40 121 52 127 60 125 62 130H0Z" fill="oklch(0.52 0.08 210)" />
      </svg>
    </span>
  );
}

// The meadow in front of the table: dandelions drawn over the scene, in the garden's units and
// framing (so they stand on its hills), in the same wind.
function Meadow() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-[3px] overflow-hidden rounded-[6px]">
      <svg viewBox="0 0 100 130" preserveAspectRatio="xMidYMid slice" className="block size-full">
        {FRONT_GRASS.map(([x, y, size, hill]) => (
          <Grass key={`${x}-${y}`} x={x} y={y} size={size} hill={hill} />
        ))}
        {FRONT_DANDELIONS.map(([x, y, size, lean]) => (
          <Dandelion key={`${x}-${y}`} x={x} y={y} size={size} lean={lean} />
        ))}
      </svg>
    </span>
  );
}

export default function StrategyCardBack({ color }: { color: string }) {
  const id = `coffee-${useId().replace(/:/g, "")}`;
  // Its many moving parts run at 30 frames a second, and stop while it is off screen: any of them
  // moving repaints the whole drawing, which at the screen's full rate slows the page.
  const card = useRef<HTMLSpanElement>(null);
  useSteppedAnimations(card, 30);
  return (
    <span ref={card} className="keep-light absolute inset-0 rounded-xl bg-surface p-[5px] shadow-md ring-1 ring-black/15">
      {/* Its field: a garden under a pastel sky (see Garden), outlined in black. */}
      <span className="relative block size-full">
        <Garden id={id} />
        <Clover color="white" className="absolute left-[8px] top-[8px] size-4" />
        <Clover color="white" className="absolute bottom-[8px] right-[8px] size-4 rotate-180" />
        <span className="absolute inset-0 grid place-items-center">
          <svg aria-hidden viewBox="40 145 320 240" className="w-[47.2%] translate-y-[-1%] overflow-visible">
            {/* The table they are on, in the deck's colour: its top seen from a corner, its body down
                its two front sides, its hem in soft waves, lowest at the front corner, standing on
                short dark legs; the sides a little darker, all parted by white lines. */}
            <g
              stroke="white"
              strokeWidth="14"
              strokeLinejoin="round"
              className="transition-[fill] duration-500 ease-[ease]"
              transform={`translate(200 337) scale(${TABLE_SCALE}) translate(-200 -337)`}
            >
              {/* Its legs, dark brown, at its three front corners, under the body. */}
              {TABLE_LEGS.map((d) => (
                <path key={d} d={d} fill={TABLE_LEG} strokeWidth="8" />
              ))}
              {/* Its body down its two front sides, shortened (squashed up from the top's edge), so
                  it stands up off the ground on its legs. */}
              <g transform={`translate(0 368) scale(1 ${TABLE_BODY}) translate(0 -368)`}>
                {/* (Its hem swaying in the wind: .tea-cloth-*.) */}
                <path
                  d={TABLE_LEFT}
                  className="tea-cloth-left"
                  style={CLOTH_WIND}
                  fill={`color-mix(in oklch, ${color} 85%, black)`}
                />
                <g transform="translate(400 0) scale(-1 1)">
                  <path
                    d={TABLE_LEFT}
                    className="tea-cloth-right"
                    style={CLOTH_WIND}
                    fill={`color-mix(in oklch, ${color} 70%, black)`}
                  />
                </g>
              </g>
              {/* Its stars, on both front sides (the right's mirrored). */}
              {[undefined, "translate(400 0) scale(-1 1)"].map((mirror) => (
                <g key={mirror ?? "left"} transform={mirror} fill={TABLE_STAR_FILL} strokeWidth="5">
                  {/* (Going along a little as the cloth sways: .tea-stars-*.) */}
                  <g className={mirror ? "tea-stars-right" : "tea-stars-left"} style={CLOTH_WIND}>
                    {TABLE_STARS.map(([d, x, y]) => (
                      <path key={d} d={d} transform={`translate(${x} ${y}) skewY(24.7) translate(${-x} ${-y})`} />
                    ))}
                  </g>
                </g>
              ))}
              <path d={TABLE_TOP} fill={color} />
            </g>
            {/* Drawn wide, then narrowed and stretched up about its centre, so it stands taller. */}
            <g transform="translate(200 263) scale(0.86 1.12) translate(-200 -263)">
              <g className="strategy-saucer">
                <ellipse cx="200" cy="318" rx="166" ry="42" fill={BODY} />
                <path fillRule="evenodd" fill={GOLD} d={SAUCER} />
                {/* The cup's shadow on it: a soft oval round where the cup stands, a slightly darker
                    white, fading out at its edge. */}
                <radialGradient id={`${id}-cup-shadow`}>
                  <stop offset="0.55" stopColor={SAUCER_WELL} />
                  <stop offset="1" stopColor={SAUCER_WELL} stopOpacity="0" />
                </radialGradient>
                <ellipse cx="198" cy="315" rx="112" ry="23" fill={`url(#${id}-cup-shadow)`} />
              </g>
              {/* The cat, behind the cup, her head up over its rim, breathing: it bobs gently up
                  and down, drifting the least bit side to side (.tea-cat-bob). */}
              <g className="tea-cat-bob">
                {/* (Scaled to the Sandbox cat's size, undoing the cup's narrowing so she isn't stretched; set
                    down to sit just behind the smaller cup's rim; then made a little smaller, about
                    her chin, so she stays seated there.) */}
                <g transform="translate(200 184) scale(0.9) translate(-200 -184) translate(-91 -42) scale(5.819 4.469)">
                  <path d={HEAD} stroke={CAT_INK} strokeWidth="2.6" strokeLinejoin="round" />
                  <path d={HEAD} fill={FUR} stroke={FUR} strokeWidth="1.2" strokeLinejoin="round" />
                  {/* Her calico patches, inside her outline. */}
                  <clipPath id={`${id}-head`}>
                    <path d={HEAD} />
                  </clipPath>
                  <g clipPath={`url(#${id}-head)`}>
                    {HEAD_PATCHES.map(([d, fill]) => (
                      <path key={d} d={d} fill={fill} />
                    ))}
                  </g>
                  <path d={INNER_EARS} fill={INNER_EAR} />
                  {/* Her hat: the veil (a sheer mesh, dotted), then the disc, the ribbon loops, and the
                      rose on top; each outlined in white. */}
                  <defs>
                    <pattern
                      id={`${id}-mesh`}
                      width="1.6"
                      height="1.6"
                      patternUnits="userSpaceOnUse"
                      patternTransform="rotate(45)"
                    >
                      <path d="M0 0H1.6M0 0V1.6" stroke={VEIL_INK} strokeWidth="0.28" opacity="0.7" />
                    </pattern>
                  </defs>
                  <g
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    transform="translate(57 38.8) rotate(9) scale(1.15) translate(-57 -31.6)"
                  >
                    <path d={VEIL} fill={VEIL_INK} fillOpacity="0.1" />
                    <path d={VEIL} fill={`url(#${id}-mesh)`} stroke={VEIL_INK} strokeWidth="0.5" />
                    {VEIL_DOTS.map(([x, y]) => (
                      <circle key={`${x}-${y}`} cx={x} cy={y} r="0.75" fill={VEIL_INK} />
                    ))}
                    <ellipse
                      cx="58"
                      cy="18.4"
                      rx="11.4"
                      ry="4.4"
                      transform="rotate(8 58 18.4)"
                      fill={STRAW}
                      stroke="white"
                      strokeWidth="1.3"
                    />
                    <ellipse
                      cx="58.6"
                      cy="19.4"
                      rx="8.6"
                      ry="2.2"
                      transform="rotate(8 58 18.4)"
                      fill="oklch(0.82 0.06 72)"
                    />
                    <g transform="translate(61.5 14)">
                      {LOOPS.map(([a, l]) => (
                        <ellipse
                          key={a}
                          cx={l / 2}
                          cy="0"
                          rx={l / 2}
                          ry="1.7"
                          transform={`rotate(${a})`}
                          fill={ROSE}
                          stroke="white"
                          strokeWidth="1.1"
                        />
                      ))}
                      {LOOPS.map(([a, l]) => (
                        <path
                          key={`i${a}`}
                          d={`M1 0H${l - 1.6}`}
                          transform={`rotate(${a})`}
                          stroke={ROSE_SHADE}
                          strokeWidth="0.5"
                        />
                      ))}
                    </g>
                    {/* (Each rose turns about its middle when she is happy: .strategy-rose.) */}
                    <g transform="translate(61.5 14) scale(1.25) translate(-46 -13.6)">
                      <g className="strategy-rose">
                        {ROSE_PETALS.map(([x, y]) => (
                          <circle key={`o${x}-${y}`} cx={x} cy={y} r="3" fill="white" />
                        ))}
                        {ROSE_PETALS.map(([x, y]) => (
                          <circle key={`p${x}-${y}`} cx={x} cy={y} r="2.4" fill={ROSE} />
                        ))}
                        <circle cx="46" cy="13.6" r="3.4" fill={ROSE} />
                        <circle cx="46" cy="13.6" r="1.7" fill="#facc15" stroke="white" strokeWidth="0.7" />
                      </g>
                    </g>
                    {/* A smaller rose, darker, in front of the big one and lower on its left. */}
                    <g transform="translate(54.6 18) scale(0.72) translate(-46 -13.6)">
                      <g className="strategy-rose strategy-rose-back">
                        {ROSE_PETALS.map(([x, y]) => (
                          <circle key={`so${x}-${y}`} cx={x} cy={y} r="3" fill="white" />
                        ))}
                        {ROSE_PETALS.map(([x, y]) => (
                          <circle key={`sp${x}-${y}`} cx={x} cy={y} r="2.4" fill={ROSE_DEEP} />
                        ))}
                        <circle cx="46" cy="13.6" r="3.4" fill={ROSE_DEEP} />
                        <circle cx="46" cy="13.6" r="1.7" fill="#facc15" stroke="white" strokeWidth="0.7" />
                      </g>
                    </g>
                  </g>
                  {/* Her right ear (on our left), standing up beside the hat, in front of its brim. */}
                  <path
                    d={LEFT_EAR_EDGE}
                    fill="none"
                    stroke={CAT_INK}
                    strokeWidth="2.6"
                    strokeLinejoin="round"
                  />
                  <path d={LEFT_EAR} fill={EAR} />
                  <path d={LEFT_EAR_EDGE} fill="none" stroke={EAR} strokeWidth="1.2" strokeLinejoin="round" />
                  <path d="M38.4 17.5 43.6 24.5H37.6Z" fill={INNER_EAR} />
                  <circle cx="43" cy="39" r="2.8" fill={CAT_INK} />
                  <circle cx="57" cy="39" r="2.8" fill={CAT_INK} />
                  <path
                    d="M47.9 46.5 50 44.3 52.1 46.5"
                    className="strategy-cat-mouth"
                    fill="none"
                    stroke={CAT_INK}
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M48.15 46.25H51.85L50 44.55Z"
                    className="strategy-cat-gasp"
                    fill={CAT_INK}
                    stroke={CAT_INK}
                    strokeWidth="2.1"
                    strokeLinejoin="round"
                  />
                  <g className="strategy-cat-surprise" fill="none" strokeLinecap="round">
                    <path d={SURPRISE} stroke="white" strokeWidth="4.6" />
                    <path d={SURPRISE} stroke="#facc15" strokeWidth="2.4" />
                  </g>
                  {/* Happy: a little "ω" for her mouth, as on the Sandbox's deck (the roses on her
                      hat turn too). */}
                  <path
                    d="M46.8 45C47 47.9 49.7 48 50 45.6 50.3 48 53 47.9 53.2 45"
                    className="strategy-cat-smile"
                    fill="none"
                    stroke={CAT_INK}
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              </g>
              {/* The cup, in two parts with the tail between them; both tip together. */}
              <clipPath id={`${id}-bowl`}>
                <path d={INSIDE} />
              </clipPath>
              <g transform={CUP_SIZE}><g className="strategy-cup">
                <path d={HANDLE} fill="none" stroke={GOLD} strokeWidth="18" strokeLinecap="round" />
                <path d={INSIDE} fill={BODY} />
                <path d={DIAMONDS} fill="#111214" clipPath={`url(#${id}-bowl)`} />
                <path d={SIDES} fill={GOLD} />
                <ellipse cx="200" cy="196" rx="134" ry="30" fill={BODY} stroke={GOLD} strokeWidth="14" />
              </g></g>
              {/* Her tail, hidden behind the cup's upper part (the start of it), in front of its foot
                  (the rest, curling round it). */}
              <mask id={`${id}-tail`}>
                <rect x="0" y="0" width="400" height="400" fill="white" />
                <clipPath id={`${id}-upper`}>
                  <rect x="0" y="0" width="400" height="292" />
                </clipPath>
                <g clipPath={`url(#${id}-upper)`} fill="black">
                  <g transform={CUP_SIZE}><g className="strategy-cup">
                    <path d={INSIDE} />
                    <path d={SIDES} />
                  </g></g>
                </g>
              </mask>
              <g mask={`url(#${id}-tail)`}>
                <g className="strategy-tail">
                  <path d={TAIL} stroke={CAT_INK} strokeWidth="7" strokeLinejoin="round" />
                  <path d={TAIL} fill={FUR} stroke={FUR} strokeWidth="1.5" strokeLinejoin="round" />
                  <clipPath id={`${id}-tail-shape`}>
                    <path d={TAIL} />
                  </clipPath>
                  <g clipPath={`url(#${id}-tail-shape)`}>
                    {TAIL_PATCHES.map(([d, fill]) => (
                      <path key={d} d={d} fill={fill} />
                    ))}
                  </g>
                </g>
              </g>
              <defs>
                <radialGradient id={`${id}-coffee`}>
                  <stop offset="0.5" stopColor={CREMA} />
                  <stop offset="1" stopColor={CREMA_EDGE} />
                </radialGradient>
                <filter id={`${id}-soft`} x="-20%" y="-60%" width="140%" height="220%">
                  <feGaussianBlur stdDeviation="1.1" />
                </filter>
              </defs>
              <clipPath id={`${id}-latte`}>
                <ellipse cx="200" cy="199" rx="110" ry="19" />
              </clipPath>
              <g transform={CUP_SIZE}><g className="strategy-cup">
                {/* The cup's inside wall, under the coffee: seen where the coffee's surface dips as it
                    sloshes (the cup's white, a little shaded). */}
                <ellipse cx="200" cy="199" rx="110" ry="19" fill={CUP_WALL} />
                {/* The coffee, inside the cup's opening (never past it). The surface keeps nearer
                    level than the cup: as the cup tips, it tips back the other way inside it, with a
                    slosh (.strategy-coffee). On it, all the time, it moves as liquid: a ripple
                    spreads now and then (.strategy-ripple), and the pour slowly turns (.strategy-swirl,
                    in the surface's unflattened plane, so it sweeps round the oval). */}
                <g clipPath={`url(#${id}-latte)`}>
                  <g className="strategy-coffee">
                    <ellipse cx="200" cy="200" rx="114" ry="21" fill={`url(#${id}-coffee)`} />
                    <g>
                      <ellipse
                        className="strategy-ripple"
                        cx="200"
                        cy="199"
                        rx="96"
                        ry="16.5"
                        fill="none"
                        stroke={MILK}
                        strokeWidth="2.6"
                      />
                      <g transform="translate(200 199) scale(1 0.2)">
                        <g className="strategy-swirl">
                          <g filter={`url(#${id}-soft)`} transform="rotate(-28) scale(1 5) translate(-200 -199)">
                            <path d={HEART} fill={MILK} />
                            <path d={SMALL_HEART} fill={MILK} />
                            <path d="M200 184V209" stroke={CREMA} strokeWidth="1.6" strokeLinecap="round" />
                          </g>
                        </g>
                      </g>
                    </g>
                  </g>
                </g>
                {/* Her left paw, holding on to the cup's edge at the back on the right. */}
                <path d={PAW} stroke={CAT_INK} strokeWidth="7" strokeLinejoin="round" />
                <path d={PAW} fill={FUR} stroke={FUR} strokeWidth="1.5" strokeLinejoin="round" />
              </g></g>
            </g>
          </svg>
        </span>
        {/* Dandelions in front of the table, in the same wind. */}
        <Meadow />
        {/* The outline, over everything, so nothing in the meadow runs over it. */}
        <span aria-hidden className="absolute inset-0 rounded-lg border-[4px] border-[#111214]" />
      </span>
    </span>
  );
}

// A four-leaf clover, where the Classic back has fish (and, on the card faces, the Teegesellschaft
// back's suit): four solid heart-shaped leaves (the saucer's clover leaf) in the given colour,
// their tips turned in to the middle, a little apart, so what is behind shows between them as a
// cross.
export function Clover({ color, className }: { color: string; className: string }) {
  return (
    <svg aria-hidden viewBox="-8.6 -8.6 17.2 17.2" className={className}>
      <g transform="scale(8)">
        {[45, 135, 225, 315].map((turn) => (
          <path
            key={turn}
            d={LEAF}
            transform={`rotate(${turn}) translate(0 -0.09) scale(0.98)`}
            fill={color}
            className="transition-[fill] duration-500 ease-[ease]"
          />
        ))}
      </g>
    </svg>
  );
}
