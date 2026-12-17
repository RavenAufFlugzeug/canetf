// The site's shared looks for its buttons, text fields, links, titles, tags and small labels,
// so each kind looks and moves the same wherever it is. (Its switches are a component:
// components/SlideTabs.tsx.) Each is a class string, to which a caller adds its own layout
// (width, margins, `group`).

// One height for every control of a size, whatever kind it is (a button, a text field, a
// menu, a switch), so any of them can sit side by side and line up: xs for a compact toolbar
// (the Sandbox's investment universe), sm the usual, lg for a form's own fields and submit.
// Heights are set, not left to padding, as the browser draws menus its own way.
//
// Corners: boxes everywhere, never pills. Circles only for: a pop-up's close button, the icon
// beside a pop-up's title, a numbered list's numbers, every sector badge (a sector's mark on
// its NAICS colour, wherever it is: components/KindBadge.tsx and those drawn like it) and the
// NAICS colours in a key, true circles in a picture (a chart's point), an on/off switch's
// track and knob, and a status mark (a card kind's green check, or amber or grey dot). Otherwise one radius for each kind of thing, by its size:
//   rounded-xs (2px)   bars, dots, colour swatches and flag images (12px or less)
//   rounded-sm (4px)   tags, counts, chips and small icon boxes (up to 20px)
//   rounded-md (6px)   other small boxes (24 to 32px), and a switch's options in its track
//   rounded-lg (8px)   every control (buttons, fields, menus, switches), tooltips, and tiles
//                      inside a panel
//   rounded-xl (12px)  panels inside a card, pop-ups, and cards and decks
//   rounded-2xl (16px) a page's cards (CARD)
export type ControlSize = "xs" | "sm" | "lg";
export const CONTROL_HEIGHT: Record<ControlSize, string> = { xs: "h-8", sm: "h-9", lg: "h-12" };

// The keyboard's outline, the same round everything that can be tabbed to: a grey ring just
// outside it, shown only when the keyboard (not a click) put the focus there.
export const FOCUS_RING = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-heavy";

// A button (or a link made to look like one): primary, dark, for the main thing to do;
// secondary, white with a border, for the rest. Pointed at, it lifts a little with a soft
// shadow and darkens (or lightens) a touch; pressed, it sinks back. One that can't be used is
// faded, unless it is busy (aria-busy) working on a click, when it stays as it was with the
// waiting cursor. Its size is a control size (CONTROL_HEIGHT).
const BUTTON_BASE =
  `inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition duration-300 ease-out ${FOCUS_RING} motion-safe:not-disabled:hover:-translate-y-0.5 not-disabled:active:translate-y-0 not-disabled:active:shadow-sm disabled:not-aria-busy:opacity-40 aria-busy:cursor-wait`;

const BUTTON_TONES = {
  primary:
    "bg-inverse text-on-inverse shadow-sm not-disabled:hover:bg-inverse-hover not-disabled:hover:shadow-lg not-disabled:hover:shadow-black/25",
  secondary:
    "border border-line bg-surface text-ink not-disabled:hover:border-line-strong not-disabled:hover:bg-surface-sunken not-disabled:hover:shadow-md not-disabled:hover:shadow-line-strong/60",
  // A secondary one that leaves (Exit): it reddens when pointed at.
  leave:
    "border border-line bg-surface text-ink not-disabled:hover:border-negative-edge-strong not-disabled:hover:bg-negative-tint/40 not-disabled:hover:text-negative-strong not-disabled:hover:shadow-md not-disabled:hover:shadow-red-200/60",
  // A primary one once what it does is done (a trade confirmed).
  done: "bg-green-700 text-white shadow-sm",
} as const;

const BUTTON_SIZES: Record<ControlSize, string> = {
  xs: `${CONTROL_HEIGHT.xs} px-3 text-xs`,
  sm: `${CONTROL_HEIGHT.sm} px-4 text-sm`,
  lg: `${CONTROL_HEIGHT.lg} px-6`,
};

export function button(tone: keyof typeof BUTTON_TONES = "primary", size: ControlSize = "sm") {
  return `${BUTTON_BASE} ${BUTTON_TONES[tone]} ${BUTTON_SIZES[size]}`;
}

// A button that removes or deletes something (a watch-list entry, a strategy's deck, card or
// condition), as the Watch List's Remove is: quiet grey words that turn red, on a pale red
// ground, when pointed at, so it never draws the eye until it's wanted. One waiting for a
// second click to confirm adds REMOVE_ARMED.
export const REMOVE_BUTTON = `rounded-md px-2 py-1 text-sm text-ink-subtle transition-colors duration-500 ease-out hover:bg-negative-tint hover:text-negative disabled:pointer-events-none ${FOCUS_RING}`;
export const REMOVE_ARMED = "bg-negative-tint text-negative";

// A text field (or a menu): a grey border that darkens when pointed at, and when typed in
// turns dark with a soft ring around it. Its size is a control size (CONTROL_HEIGHT): lg for
// a form's fields and the search box, sm for fields in a row of others (the strategy
// builder's), xs in a compact toolbar.
const FIELD_BASE =
  "rounded-lg border border-line-strong bg-surface text-ink transition-[border-color,box-shadow] duration-200 outline-none placeholder:text-ink-faint hover:border-line-heavy focus:border-ink focus:ring-2 focus:ring-ink/10";

const FIELD_SIZES: Record<ControlSize, string> = {
  xs: `${CONTROL_HEIGHT.xs} px-2.5 text-sm`,
  sm: `${CONTROL_HEIGHT.sm} px-2.5 text-sm`,
  lg: `${CONTROL_HEIGHT.lg} px-3`,
};

export function field(size: ControlSize = "sm") {
  return `${FIELD_BASE} ${FIELD_SIZES[size]}`;
}

// A white card on the page (components/Page.tsx): each page's main panels. CARD_COMPACT, with
// less padding, for the smaller panels laid side by side (the strategy builder's).
export const CARD = "rounded-2xl bg-surface p-8 shadow";
export const CARD_COMPACT = "rounded-2xl bg-surface p-6 shadow";

// A link in running text (or round what it names): an underline, light until pointed at.
// Words in a sentence add LINK_TEXT, so they stand out from it.
export const LINK = `rounded-sm underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-ink ${FOCUS_RING}`;
export const LINK_TEXT = `${LINK} font-semibold text-ink`;

// A small tag in capitals (OPEN, EDITING, a card's BUY or SELL, the pick being traded): its
// own height, the capitals centred in it (trimmed to their height where the browser can, so
// the room kept for letters below the line doesn't push them up). TAG is dark; TAG_SHAPE is
// for a tag in colours of its own.
export const TAG_SHAPE =
  "inline-flex h-4 shrink-0 items-center justify-center whitespace-nowrap rounded-sm px-1.5 text-[9px] leading-none font-bold uppercase tracking-wide [text-box:trim-both_cap_alphabetic]";
export const TAG = `${TAG_SHAPE} bg-inverse text-on-inverse`;

// A small button with no box until pointed at, for a quiet step aside (All cards, Reset):
// grey words that darken on a light grey ground.
export const QUIET_BUTTON = `inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-ink-subtle transition-colors duration-300 hover:bg-surface-muted hover:text-ink ${FOCUS_RING}`;

// A number set with a minus and a plus (a stepper): one bordered box, an xs control's height,
// its buttons (STEP_BUTTON, given their own width) on either side of the figure.
export const STEPPER = "inline-flex items-center overflow-hidden rounded-lg border border-line bg-surface shadow-sm";
export const STEP_BUTTON = `grid ${CONTROL_HEIGHT.xs} place-items-center text-ink-subtle transition duration-150 hover:bg-surface-muted hover:text-ink active:scale-90 disabled:pointer-events-none disabled:opacity-30 ${FOCUS_RING}`;

// One of a few choices laid out as tiles, each with its mark (OPTION_MARK) and a few words: the
// chosen one dark-edged and lifted, the others plain until pointed at.
export function optionTile(on: boolean) {
  return `flex items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${FOCUS_RING} ${
    on ? "border-ink bg-surface shadow-md shadow-black/10" : "border-line bg-surface hover:border-line-strong"
  }`;
}
export function optionMark(on: boolean) {
  return `grid size-8 shrink-0 place-items-center rounded-md transition-colors duration-300 ${
    on ? "bg-inverse text-on-inverse" : "bg-surface-muted text-ink-muted"
  }`;
}

// A small chip naming something chosen (a sector, a NAICS group), not itself clickable;
// CHIP_ALL for the "all of them" one, dashed.
export const CHIP = "inline-flex items-center gap-1.5 rounded-sm border border-line bg-surface px-2 py-0.5 text-xs text-ink-body";
export const CHIP_ALL = "inline-flex items-center rounded-sm border border-dashed border-line-strong px-2 py-0.5 text-xs text-ink-subtle";

// A short note under what it is about, in a light grey box ("Every section already has…").
export const NOTE = "rounded-lg border border-line bg-surface-sunken px-3 py-2 text-xs leading-relaxed text-ink-muted";

// An empty list's message, in a dashed box where the list would be ("No trades yet.").
export const EMPTY_STATE = "rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-subtle";

// A dashed space the shape of a card or deck: one that's empty, or one to add another in.
export const CARD_SLOT =
  "grid place-items-center rounded-xl border-2 border-dashed border-line-strong text-center text-ink-faint";

// A playing card's face (a strategy's card, a holding in the Sandbox, the cards stacked behind
// them): white, and in dark mode near black, darker than the panels and the page, its printing
// following the theme. (Not the cards' backs: their own designs, kept light, keep-light.)
export const CARD_FACE = "bg-card-face";

// Titles: a page's own (its h1), and a section's or a pop-up's.
export const PAGE_TITLE = "text-2xl font-bold text-ink";
export const SECTION_TITLE = "text-lg font-semibold text-ink";

// A small label in capitals over (or beside) what it names: a filter, a group of fields.
// LABEL_SHAPE is the same without its colour, for a label in a colour of its own.
export const LABEL_SHAPE = "text-xs font-semibold uppercase tracking-wide";
export const LABEL = `${LABEL_SHAPE} text-ink-subtle`;

// The same, darker, as the title of a small panel ("In plain words", the legend's parts).
export const PANEL_TITLE = "text-xs font-semibold uppercase tracking-wide text-ink";
