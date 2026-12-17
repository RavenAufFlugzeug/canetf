// The charts' colour families (the holdings breakdown's treemap, and the Strategies page's decks,
// which take a family's main shade): each runs from a deep shade to a light one, interpolated in
// OKLCH, which keeps the steps evenly spaced to the eye. Plain data and functions (no React), so
// server and client code alike can colour things to match the charts. The same in light and dark
// mode: tiles carry their own ink (`shade`), and decks are drawn as real cards.
export type Oklch = { l: number; c: number; h: number };
export const PALETTES = {
  red: { label: "Red", deep: { l: 0.56, c: 0.21, h: 25 }, light: { l: 0.89, c: 0.09, h: 40 } },
  green: { label: "Green", deep: { l: 0.56, c: 0.16, h: 152 }, light: { l: 0.92, c: 0.13, h: 128 } },
  teal: { label: "Teal", deep: { l: 0.58, c: 0.12, h: 176 }, light: { l: 0.92, c: 0.09, h: 166 } },
  // Its deep shade is the finance sector's blue (lib/naics.ts).
  blue: { label: "Blue", deep: { l: 0.44, c: 0.15, h: 258 }, light: { l: 0.76, c: 0.11, h: 248 } },
} satisfies Record<string, { label: string; deep: Oklch; light: Oklch }>;
export type PaletteName = keyof typeof PALETTES;
export const DEFAULT_PALETTE: PaletteName = "blue";

export const oklch = ({ l, c, h }: Oklch, alpha = 1) =>
  `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${h.toFixed(1)} / ${alpha})`;
// A family's main (deepest) shade, as its diamond shows it: for anything else coloured to match
// the charts (the Strategies page's decks).
export const paletteColor = (palette: PaletteName) => oklch(PALETTES[palette].deep);
export const isPaletteName = (v: unknown): v is PaletteName => typeof v === "string" && v in PALETTES;

// The colour for tile i of n, and the text colour that reads on it.
export const shade = (palette: PaletteName, i: number, n: number) => {
  const { deep, light } = PALETTES[palette];
  const t = n <= 1 ? 0 : i / (n - 1);
  const mix = (a: number, b: number) => a + (b - a) * t;
  const l = mix(deep.l, light.l);
  return {
    color: oklch({ l, c: mix(deep.c, light.c), h: mix(deep.h, light.h) }),
    ink: l < 0.72 ? "#ffffff" : "#0f172a",
  };
};
