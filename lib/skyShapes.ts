// The Magic deck back's sky (components/MagicCardBack.tsx): its moon and sun, each in its own
// drawing, 20 square. Shared with the navbar's switch between light and dark (ThemeToggle).

// The moon: a crescent, with a few round spots, like a cheese's holes ([x, y, radius]), and two
// little stars by it (strokes).
export const MOON_SHAPE = "M10 3.5a5 5 0 0 0 6.5 6.5 6.5 6.5 0 1 1-6.5-6.5Z";
export const MOON_SPOTS: [number, number, number][] = [
  [6.4, 11.6, 1.3],
  [9.6, 15.2, 0.95],
  [5.4, 7.9, 0.7],
  [12.6, 14, 0.6],
];
export const MOON_STARS = ["M15.5 2v2.4M14.3 3.2h2.4", "M18.2 6.4v1.6M17.4 7.2H19"];

// The sun: a disc (r 5, at the middle) and eight triangular rays round it, a little apart from
// it, their corners softened (drawn with a thin stroke of the same colour).
export const SUN_RAYS =
  "M11.70 3.50L10.00 0.40L8.30 3.50ZM15.80 6.61L16.79 3.21L13.39 4.20ZM16.50 11.70L19.60 10.00L16.50 8.30ZM13.39 15.80L16.79 16.79L15.80 13.39ZM8.30 16.50L10.00 19.60L11.70 16.50ZM4.20 13.39L3.21 16.79L6.61 15.80ZM3.50 8.30L0.40 10.00L3.50 11.70ZM6.61 4.20L3.21 3.21L4.20 6.61Z";
