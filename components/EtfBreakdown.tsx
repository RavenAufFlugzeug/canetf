"use client";

import { useId, useState, useSyncExternalStore } from "react";
import type { EtfBreakdown as Breakdown } from "@/lib/db";
import { SECTION_TITLE } from "@/lib/ui";
import { DEFAULT_PALETTE, oklch, PALETTES, shade, type PaletteName } from "@/lib/palette";
import { squarify } from "@/lib/treemap";
import BreakdownKeyItem from "@/components/BreakdownKeyItem";
import BreakdownTile from "@/components/BreakdownTile";

// The breakdown is drawn as a treemap: one square split into tiles sized by weight.
// Tiles are ordered (largest share first), so they share one family of
// colours, from a deep shade for the first to a light one for the last. The steps are
// interpolated in OKLCH, which keeps them evenly spaced to the eye, and spread over
// however many tiles there are. Past 7 holdings fold into one pale grey "Other" tile.
// The viewer picks the family with the diamonds under the chart.
const OTHER = "var(--theme-line)";
const OTHER_INK = "var(--theme-ink-body)";

// The chosen family is remembered in this browser (localStorage) and shared by every chart.
const STORAGE_KEY = "canetf:pie-palette";
const CHANGE_EVENT = "canetf:pie-palette";
const isPalette = (v: string | null): v is PaletteName => v !== null && v in PALETTES;

function subscribePalette(onChange: () => void) {
  window.addEventListener("storage", onChange); // other tabs
  window.addEventListener(CHANGE_EVENT, onChange); // this tab
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function readPalette(): PaletteName {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isPalette(stored) ? stored : DEFAULT_PALETTE;
  } catch {
    return DEFAULT_PALETTE; // storage blocked: just use the default
  }
}

function savePalette(palette: PaletteName) {
  try {
    localStorage.setItem(STORAGE_KEY, palette);
  } catch {
    // Storage blocked: the choice lasts until the page is left.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

// The family chosen in this browser, for any other chart that should follow it.
// The server always renders the default; the stored choice applies once in the browser.
export const useChartPalette = () =>
  useSyncExternalStore(subscribePalette, readPalette, () => DEFAULT_PALETTE);

// The colour family picker for the treemap: flat diamonds in each family's
// main shade. The chosen one is full size with a soft glow of its own colour; the rest
// sit back, faded (all of them, when none is chosen).
export function PalettePicker({
  current,
  onPick,
  label = "Chart colours",
}: {
  current: PaletteName | null;
  onPick: (name: PaletteName) => void;
  label?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex items-center gap-3.5 py-1">
      {(Object.keys(PALETTES) as PaletteName[]).map((name) => {
        const { label, deep } = PALETTES[name];
        const selected = name === current;
        return (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={`${label} colours`}
            title={label}
            onClick={() => onPick(name)}
            // A small square turned 45 degrees.
            className={`size-3 rotate-45 rounded-xs transition duration-300 ease-out focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-line-heavy ${
              selected ? "scale-125 opacity-100" : "scale-90 opacity-40 hover:scale-110 hover:opacity-80"
            }`}
            style={{
              backgroundColor: oklch(deep),
              boxShadow: selected ? `0 0 0 4px ${oklch(deep, 0.18)}, 0 2px 8px ${oklch(deep, 0.35)}` : "none",
            }}
          />
        );
      })}
    </div>
  );
}

// Picks a colour family for every chart in this browser.
export { savePalette };

const MAX_SLICES = 7;

const SIZE = 240; // the treemap's width and height
const GAP = 2; // white space between tiles

type Row = { key: string; label: string; symbol: string | null; weight: number; color: string; slice: string };
// `short` is what goes on a tile: the ticker (shortened to fit, see fitName), the rating,
// or "Other".
type Slice = { key: string; label: string; short: string; weight: number; color: string; ink: string };

const pct = (w: number) => `${(w * 100).toFixed(1)}%`;

function build({ kind, items }: Breakdown, palette: PaletteName): { slices: Slice[]; rows: Row[] } {
  if (kind === "rating") {
    const shades = items.map((_, i) => shade(palette, i, items.length));
    const rows = items.map((it, i) => ({
      key: it.label,
      label: it.label,
      symbol: null,
      weight: it.weight,
      color: shades[i].color,
      slice: it.label,
    }));
    const slices = rows.map(({ key, label, weight, color }, i) => ({
      key, label, short: label, weight, color, ink: shades[i].ink,
    }));
    return { slices, rows };
  }

  // Holdings: the largest 7 get a tile each; the rest of the listed ones and the part of
  // the fund Yahoo doesn't list share the grey "Other" tile.
  const shades = items.map((_, i) => shade(palette, i, Math.min(items.length, MAX_SLICES)));
  const rows: Row[] = items.map((it, i) => ({
    key: `${it.symbol ?? it.label}-${i}`,
    label: it.label,
    symbol: it.symbol,
    weight: it.weight,
    color: i < MAX_SLICES ? shades[i].color : OTHER,
    slice: i < MAX_SLICES ? `${it.symbol ?? it.label}-${i}` : "other",
  }));
  const listed = items.reduce((sum, it) => sum + it.weight, 0);
  const unlisted = Math.max(0, 1 - listed);
  if (unlisted > 0.001) {
    rows.push({ key: "unlisted", label: "Rest of the fund (not listed)", symbol: null, weight: unlisted, color: OTHER, slice: "other" });
  }
  const slices: Slice[] = rows
    .filter((r) => r.slice !== "other")
    .map(({ key, label, symbol, weight, color }, i) => ({
      // On a tile the exchange suffix is dropped (BMO.TO -> BMO); the list shows it in full.
      key, label, short: symbol ?? label, weight, color, ink: shades[i].ink,
    }));
  const other = rows.filter((r) => r.slice === "other").reduce((sum, r) => sum + r.weight, 0);
  if (other > 0.001) {
    slices.push({ key: "other", label: "Other", short: "Other", weight: other, color: OTHER, ink: OTHER_INK });
  }
  return { slices, rows };
}

// ---------------------------------------------------------------------------
// Squarified treemap (Bruls, Huizing & van Wijk): fills the square with rectangles
// whose areas match the weights, keeping each as close to square as possible.
// ---------------------------------------------------------------------------
// Each tile's box, laid out largest first (which squarify needs to work well).
function withBoxes(slices: Slice[]) {
  const total = slices.reduce((sum, s) => sum + s.weight, 0) || 1;
  const order = slices.map((s, i) => ({ s, i })).sort((a, b) => b.s.weight - a.s.weight);
  const boxes = squarify(
    order.map(({ s }) => (s.weight / total) * SIZE * SIZE),
    { x: 0, y: 0, w: SIZE, h: SIZE },
  );
  return order.map(({ s, i }, k) => ({ ...s, box: boxes[k], order: i }));
}

export default function EtfBreakdown({ breakdown }: { breakdown: Breakdown }) {
  const [active, setActive] = useState<string | null>(null);
  // The list row under the pointer, which shows its tooltip.
  const [hoveredRow, setHoveredRow] = useState<string | null>(null);
  const palette = useChartPalette();
  // If storage is blocked, the choice still applies on this page.
  const [picked, setPicked] = useState<PaletteName | null>(null);
  const current = picked ?? palette;
  const { slices, rows } = build(breakdown, current);
  const listed = breakdown.items.reduce((sum, it) => sum + it.weight, 0);

  const heading = breakdown.kind === "holding" ? "Top holdings" : "Credit quality";
  const note =
    breakdown.kind === "rating"
      ? "The fund's bonds by credit rating, largest share first."
      : breakdown.items.length === 1
        ? "The whole fund is in this one holding."
        : `Its ${breakdown.items.length} largest holdings make up ${pct(Math.min(listed, 1))} of the fund.`;

  const tiles = withBoxes(slices);
  const clipId = useId(); // unique per chart, for clipping each tile's label
  return (
    <div className="mt-8 border-t border-line pt-6">
      <h3 className={SECTION_TITLE}>{heading}</h3>
      <p className="mt-1 text-sm text-ink-subtle">{note}</p>

      <div className="mt-6 flex flex-col items-center gap-8 sm:flex-row sm:items-start">
        <div className="flex shrink-0 flex-col items-center gap-4">
          <svg
            width={SIZE}
            height={SIZE}
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            role="img"
            aria-label={`${heading}: ${slices.map((s) => `${s.label} ${pct(s.weight)}`).join(", ")}`}
            className="shrink-0 overflow-visible"
          >
            {tiles.map((t) => {
              const lit = active === t.key;
              const dimmed = active !== null && !lit;
              // Inset by half the gap on each side, so neighbouring tiles sit apart.
              const x = t.box.x + GAP / 2;
              const y = t.box.y + GAP / 2;
              const w = Math.max(t.box.w - GAP, 0);
              const h = Math.max(t.box.h - GAP, 0);
              return (
                <g
                  key={t.key}
                  onPointerEnter={() => setActive(t.key)}
                  onPointerLeave={() => setActive(null)}
                  // Hover state drives the lift / fade-back styles in globals.css.
                  data-state={lit ? "lit" : dimmed ? "dimmed" : undefined}
                  className="tile-in breakdown-tile"
                  style={{ animationDelay: `${450 + t.order * 60}ms` }}
                >
                  <BreakdownTile
                    box={{ x, y, w, h }}
                    color={t.color}
                    ink={t.ink}
                    name={t.short}
                    share={pct(t.weight)}
                    clipId={`${clipId}-${t.order}`}
                  />
                  <title>{`${t.label}: ${pct(t.weight)}`}</title>
                </g>
              );
            })}
          </svg>

          <PalettePicker
            current={current}
            onPick={(name) => {
              setPicked(name);
              savePalette(name);
            }}
          />
        </div>

        <ul className="w-full min-w-0 flex-1 text-sm">
          {rows.map((r, i) => {
            const lit = active !== null && active === r.slice;
            const shown = hoveredRow === r.key;
            // A line of context under the full name.
            const context =
              breakdown.kind === "rating"
                ? `Share of the fund's bonds rated ${r.label}`
                : r.key === "unlisted"
                  ? `Everything outside the ${breakdown.items.length} largest holdings`
                  : r.slice === "other"
                    ? `#${i + 1} holding · in the grey "Other" slice`
                    : `#${i + 1} holding`;
            return (
              <li
                key={r.key}
                onPointerEnter={() => {
                  setActive(r.slice);
                  setHoveredRow(r.key);
                }}
                onPointerLeave={() => {
                  setActive(null);
                  setHoveredRow(null);
                }}
                className={`relative flex items-center gap-3 rounded-md px-2 py-1.5 transition-colors duration-200 ${
                  lit ? "bg-surface-muted" : ""
                }`}
              >
                <BreakdownKeyItem color={r.color} symbol={r.symbol} label={r.label} share={pct(r.weight)} />

                {/* Tooltip: the full name (the row may cut it off) and where it sits in the fund. */}
                <div
                  role="tooltip"
                  aria-hidden={!shown}
                  className={`pointer-events-none absolute bottom-full left-5 z-20 mb-1.5 w-max max-w-72 rounded-lg border border-line bg-surface px-3 py-2 shadow-lg transition duration-150 ease-out ${
                    shown ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="size-2.5 shrink-0 rounded-xs transition-colors duration-500" style={{ backgroundColor: r.color }} />
                    <span className="font-semibold text-ink">{r.symbol ?? r.label}</span>
                    <span className="ml-auto pl-4 font-semibold tabular-nums text-ink">{pct(r.weight)}</span>
                  </div>
                  {r.symbol && <p className="mt-1 text-ink-body">{r.label}</p>}
                  <p className="mt-1 text-xs text-ink-subtle">{context}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
