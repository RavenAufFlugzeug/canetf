"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { getSandboxExampleDay } from "@/app/actions/sandbox";
import DiamondLoader from "@/components/DiamondLoader";
import RangeTabs from "@/components/RangeTabs";
import SlideTabs from "@/components/SlideTabs";
import { blend, easeOut, linePath, MORPH_MS, resample, type Shape } from "@/lib/chartMorph";
import { testDayName } from "@/lib/tradingTime";
import { dateOf, dateText, useSandboxOpen, type PickDates } from "@/components/SandboxOpen";
import { DOWN, UP } from "@/lib/chartColors";

// The Sandbox test's price chart: the pick's history before the test (`history`, in grey)
// and every day of the test so far (`prices`, Day 1 to today), drawn like the Search
// page's chart (a 2px line, green when the test is up so far and red when down, over a
// light wash of the same colour) but with day numbers instead of dates, so it doesn't give
// away when the test takes place: the days before it count back from Day 1 (Day −1 is the
// trading day before it), and a line marks where it starts. Its ranges work as the Search
// page's do: the same ones (1D, 5D, 1M, 6M, YTD, 1Y, 5Y, All), a range appearing once there
// are that many days to show, and on a switch the line morphs into the new range's while the
// gridlines and day labels fade in. YTD runs from the first trading day of today's year
// (`yearStarts` says where each year begins, without giving the dates away). 1D can't show
// a day of the test (only recent days have prices through the day), so it shows an example
// instead: one recent day of the pick's, its date hidden (ExampleDay). When the test moves on, the new days slide in from the right as the chart
// scrolls along (or, showing every day, squeezes up to make room), the prices' scale easing
// to fit them, and the dot at the end rides along the line. Pointing at the chart shows the
// nearest day's price in the same white tooltip, which glides along with the crosshair and
// fades in and out.
const RANGES = [
  { key: "5D", days: 5 },
  { key: "1M", days: 21 },
  { key: "6M", days: 126 },
  { key: "YTD", days: 0 }, // from the year's first trading day (see ytdFrom)
  { key: "1Y", days: 252 },
  { key: "5Y", days: 1260 },
] as const;
// The ranges drawn as the pick's line, and with 1D (the example day) every range offered.
export type Range = (typeof RANGES)[number]["key"] | "All";
type Tab = Range | "1D";
// An example day for 1D: each point's minutes into the session and its price (the open
// first); "loading" while it is fetched, null when the pick has none, undefined before it's
// asked for.
type Example = { minute: number; price: number }[] | null | "loading" | undefined;

const PAST = "var(--theme-ink-faint)"; // slate-400: the days before the test
const GRID = "var(--theme-line)";
const INK = "var(--theme-ink-subtle)";
const HEIGHT = 220;
const MARGIN = { top: 40, right: 64, bottom: 28, left: 8 }; // the tooltip sits in the top margin
const TIP_PAD = 26; // the tooltip's horizontal padding (px-3) and border, around its text
const SLIDE_MS = 600; // how long new days take to slide in
const REPLAY_MS = 1400; // how long days take to slide in again (`replay`)

const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });

// About `count` round values covering lo..hi, for the price gridlines.
function ticks(lo: number, hi: number, count = 4): number[] {
  const span = hi - lo || Math.abs(hi) || 1;
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Number(v.toFixed(10)));
  return out;
}

// A day's name: Day 1 onwards for the test, and the days before it by how long before Day 1
// they are, in days, weeks, months or years ("−3 days", "−1 week", "≈ −3 months").
const dayName = testDayName;

// How far apart the day labels along the bottom may be, in trading days: a day or two, one,
// two or three weeks, a month or two, a quarter, half a year, a year or more. Labels sit on whole steps
// from Day 1, so those before it read as whole weeks, months or years.
const LABEL_STEPS = [1, 2, 5, 10, 15, 21, 42, 63, 126, 252, 504, 1260];

// What morphs on a range switch: the line, and where the test starts along it.
type View = { shape: Shape; start: number };
const blendView = (a: View, b: View, t: number): View => ({
  shape: blend(a.shape, b.shape, t),
  start: a.start + (b.start - a.start) * t,
});

// What the chart spans: from day `lo` to day `hi` (indices into every day, the days before
// the test first; fractional while sliding) and from price `yMin` to `yMax`.
type Span = { lo: number; hi: number; yMin: number; yMax: number };
const blendSpan = (a: Span, b: Span, t: number): Span => ({
  lo: a.lo + (b.lo - a.lo) * t,
  hi: a.hi + (b.hi - a.hi) * t,
  yMin: a.yMin + (b.yMin - a.yMin) * t,
  yMax: a.yMax + (b.yMax - a.yMax) * t,
});

export default function SandboxChart({
  symbol,
  history,
  prices,
  yearStarts,
  trades = [],
  exampleDay = true,
  format = money.format,
  range: rangeShared,
  onRange,
  scope: scopeShared,
  onScope,
  replay,
  dates: datesGiven,
}: {
  symbol: string;
  // The days' dates, for a set chosen by hand (where nothing is hidden): given (an ETF's
  // holding's), or else its pick's (by `symbol`, less a "-fx" or "-before" of its own charts').
  // Without them, days go by their number.
  dates?: PickDates;
  history: number[];
  prices: number[];
  yearStarts: number[];
  // The player's trades, marked on the line where they were made: a green triangle pointing
  // up for a buy, a red one pointing down for a sale, each popping up as it is made.
  trades?: { day: number; side: "Bought" | "Sold"; price: number }[];
  // Whether the 1D tab (an example day of `symbol`'s) is offered: not for a listing named
  // only by an id, such as a holding of an ETF in the test.
  exampleDay?: boolean;
  // How a value is written (on the axis, in the tooltip): money by default; an exchange rate's
  // chart gives its own, with a rate's decimals.
  format?: (x: number) => string;
  // A range and scope shared with another chart (an exchange rate's, under its pick's), so the
  // two show the same stretch of days: when given, they are used and changes are passed on.
  range?: Range;
  onRange?: (r: Range) => void;
  scope?: "all" | "test";
  onScope?: (s: "all" | "test") => void;
  // Each time `key` changes, the chart goes back to before the last `days` days and stays there
  // while `hold` is on; let go, they slide in again, a little slower than new days do, so they
  // are seen coming in (as the test walks through the days just passed).
  replay?: { key: number; days: number; hold: boolean };
}) {
  const { dates: openDates } = useSandboxOpen();
  const dates = datesGiven ?? openDates?.[symbol.replace(/-(fx|before)$/, "")];
  const [ownRange, setOwnRange] = useState<Range>("1M");
  const range = rangeShared ?? ownRange;
  const setRange = (r: Range) => {
    setOwnRange(r);
    onRange?.(r);
  };
  // Whether the days before the test are shown (With history) or only the test's own (Test
  // only): the range chosen is cut to the test's days.
  const [ownScope, setOwnScope] = useState<"all" | "test">("all");
  const scope = scopeShared ?? ownScope;
  const setScope = (s2: "all" | "test") => {
    setOwnScope(s2);
    onScope?.(s2);
  };
  // Whether 1D (the example day) is showing instead of the line, and that day once fetched
  // (once per chart, so going back to 1D shows the same day).
  const [showDay, setShowDay] = useState(false);
  const [example, setExample] = useState<Example>(undefined);
  // The day pointed at (an index into the days shown), and whether the pointer is on the
  // chart: the crosshair and tooltip stay at the last day pointed at while they fade out.
  const [hover, setHover] = useState<{ at: number; on: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);

  // The chart fills its container's width.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const series = useMemo(() => [...history, ...prices], [history, prices]);
  const total = series.length;
  // Where today's year begins, for YTD: offered once that year has two days or more.
  const ytdFrom = yearStarts.findLast((i) => i < total) ?? null;
  const offered = RANGES.filter((r) =>
    r.key === "YTD" ? ytdFrom !== null && total - ytdFrom >= 2 : total >= r.days,
  );
  // The range chosen (1M to begin with), or "All" while there aren't that many days.
  const chosen = offered.find((r) => r.key === range);
  const current: Range = chosen?.key ?? "All";
  // The index of the first day shown (with Test only, no earlier than Day 1).
  const rangeFirst = !chosen ? 0 : chosen.key === "YTD" ? (ytdFrom ?? 0) : total - chosen.days;
  const first = scope === "test" ? Math.min(Math.max(rangeFirst, history.length), total - 1) : rangeFirst;
  // What is shown: the range, and the scope; a change of either morphs the line.
  const key = `${current}|${scope}`;
  const slice = useMemo(() => series.slice(first), [series, first]);
  const last = slice.length - 1;
  // The day an index into `slice` is (Day 1 is the test's first), and where the test's
  // days begin in it (0 when the range shows none of the days before).
  const dayOf = (i: number) => first + i - history.length + 1;
  // A day's name: its date when known (shorter on the axis, `step` days apart), else its number.
  const dayText = (d: number, step = 1) => {
    const date = dateOf(dates, d);
    return date ? dateText(date, step) : dayName(d);
  };
  const testFrom = Math.max(history.length - first, 0);

  const plotW = Math.max(width - MARGIN.left - MARGIN.right, 1);
  const plotH = HEIGHT - MARGIN.top - MARGIN.bottom;
  const bottom = MARGIN.top + plotH;
  const { yTicks, yMin, yMax } = useMemo(() => {
    const lo = Math.min(...slice);
    const hi = Math.max(...slice);
    const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.02 || 1;
    const t = ticks(lo - pad, hi + pad);
    return { yTicks: t, yMin: Math.min(lo - pad, t[0]), yMax: Math.max(hi + pad, t[t.length - 1]) };
  }, [slice]);
  const color = prices[prices.length - 1] >= prices[0] ? UP : DOWN;

  // This range's line in pixels, resampled so it can morph into the next range's, and
  // where the test starts along it.
  const view = useMemo((): View => {
    const px = slice.map((_, i) => MARGIN.left + (last === 0 ? plotW / 2 : (i / last) * plotW));
    const py = slice.map((v) => MARGIN.top + (1 - (v - yMin) / (yMax - yMin)) * plotH);
    return { shape: resample(px, py), start: px[Math.min(testFrom, last)] };
  }, [slice, last, plotW, plotH, yMin, yMax, testFrom]);

  // While a morph runs, `frame` holds the in-between view for `range` (as on the Search
  // page's chart: components/PriceChart.tsx).
  const [frame, setFrame] = useState<{ range: string; view: View } | null>(null);
  const shown = useRef<{ range: string; view: View | null }>({ range: key, view });
  const frameRef = useRef<View | null>(null);

  useEffect(() => {
    const from = frameRef.current ?? shown.current.view;
    const rangeChanged = shown.current.range !== key;
    shown.current = { range: key, view };

    let raf = 0;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!from || !rangeChanged || reduceMotion) {
      // Nothing to animate (first render, a new day, a resize): settle on the final shape.
      if (frameRef.current) {
        raf = requestAnimationFrame(() => {
          frameRef.current = null;
          setFrame(null);
        });
      }
      return () => cancelAnimationFrame(raf);
    }

    // Timed from the first frame.
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      const t = Math.min((now - start) / MORPH_MS, 1);
      if (t < 1) {
        frameRef.current = blendView(from, view, easeOut(t));
        setFrame({ range: key, view: frameRef.current });
        raf = requestAnimationFrame(step);
      } else {
        frameRef.current = null;
        setFrame(null);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [key, view]);

  // New days: while the range stays the same, `slide` holds the in-between span as the
  // chart eases from what it spanned before to what it spans now.
  const [slide, setSlide] = useState<Span | null>(null);
  const slideRef = useRef<Span | null>(null);
  const replayKey = replay?.key ?? 0;
  const replayDays = replay?.days ?? 0;
  const replayHold = replay?.hold ?? false;
  // Days to slide in again, held back until let go (`replay.hold`).
  const waiting = useRef(false);
  const settled = useRef({
    span: { lo: first, hi: total - 1, yMin, yMax } as Span,
    range: key,
    total,
    // A chart that comes in held (a new pick swapped in) holds from the start.
    replay: replayHold ? NaN : replayKey,
  });

  useEffect(() => {
    const before = settled.current;
    const to: Span = { lo: first, hi: total - 1, yMin, yMax };
    // Days slid in again start from where the chart stood before them: as far back as there
    // were days, the line beyond its right edge.
    // Held, the chart stays there (any change meanwhile, such as the pick shown, held there too)
    // until let go, then they slide in.
    if (replayKey !== before.replay && replayDays > 0) waiting.current = true;
    const replayed = waiting.current;
    const from: Span = replayed
      ? { lo: Math.max(first - replayDays, 0), hi: Math.max(total - 1 - replayDays, first), yMin, yMax }
      : (slideRef.current ?? before.span);
    settled.current = { span: to, range: key, total, replay: replayKey };

    let raf = 0;
    if (replayed && replayHold) {
      raf = requestAnimationFrame(() => {
        slideRef.current = from;
        setSlide(from);
      });
      return () => cancelAnimationFrame(raf);
    }
    waiting.current = false;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!replayed && (before.range !== key || total <= before.total || reduceMotion)) {
      // Not new days (a range switch morphs instead): settle on the final span.
      if (slideRef.current) {
        raf = requestAnimationFrame(() => {
          slideRef.current = null;
          setSlide(null);
        });
      }
      return () => cancelAnimationFrame(raf);
    }

    let start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      const t = Math.min((now - start) / (replayed ? REPLAY_MS : SLIDE_MS), 1);
      // Slid in again, it eases in as well as out, so it sets off gently.
      const e = replayed ? (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2) : easeOut(t);
      if (t < 1) {
        slideRef.current = blendSpan(from, to, e);
        setSlide(slideRef.current);
        raf = requestAnimationFrame(step);
      } else {
        slideRef.current = null;
        setSlide(null);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [first, total, yMin, yMax, key, replayKey, replayDays, replayHold]);

  // Where a day (an index into every day) and a price fall, on the span shown.
  const span = slide ?? { lo: first, hi: total - 1, yMin, yMax };
  const gx = (g: number) =>
    MARGIN.left + (span.hi - span.lo < 1e-9 ? plotW / 2 : ((g - span.lo) / (span.hi - span.lo)) * plotW);
  const sy = (v: number) => MARGIN.top + (1 - (v - span.yMin) / (span.yMax - span.yMin)) * plotH;
  const sx = (i: number) => gx(first + i); // a day by its index into the days shown
  // The price at a (fractional) day, along the line between days.
  const priceAt = (g: number) => {
    const a = Math.min(Math.max(Math.floor(g), 0), total - 1);
    const b = Math.min(a + 1, total - 1);
    return series[a] + (series[b] - series[a]) * (g - a);
  };

  // Mid-morph, the in-between line; otherwise the exact one, from the first day in view
  // (while sliding, the days sliding out too, cut off at the edge) to the last (while
  // sliding, the days still to slide in too). With more days than pixels, only every so
  // many are drawn, always both ends, which looks the same.
  const morph = frame?.range === key ? frame.view : null;
  const from0 = Math.max(Math.floor(span.lo), 0);
  const every = Math.max(1, Math.floor((total - from0) / (plotW * 1.5)));
  const drawn = Array.from({ length: total - from0 }, (_, k) => from0 + k).filter(
    (g) => (g - from0) % every === 0 || g === total - 1,
  );
  const line = morph
    ? linePath(morph.shape.xs, morph.shape.ys)
    : linePath(
        drawn.map(gx),
        drawn.map((g) => sy(series[g])),
      );
  const startX = morph ? morph.start : gx(Math.min(Math.max(history.length, span.lo), total - 1));
  const [left, right] = morph
    ? [morph.shape.xs[0], morph.shape.xs[morph.shape.xs.length - 1]]
    : [gx(from0), gx(total - 1)];
  const area = `${line}L${right.toFixed(1)},${bottom}L${left.toFixed(1)},${bottom}Z`;
  // The plot's edges, past which the line is cut off (a little beyond, for its stroke).
  const plotLeft = MARGIN.left - 2;
  const plotRight = MARGIN.left + plotW + 2;
  // The line is drawn twice, each kept to its side of where the test starts: grey before
  // it, coloured (with the wash under it) from Day 1 on. Ids unique to this chart.
  const [clip] = useState(() => `sandbox-${Math.random().toString(36).slice(2)}`);

  // Day labels along the bottom, as many as fit: on whole steps from Day 1 (so a week, a
  // month, a year apart), and today's at the end when it isn't close to one of them. Each
  // is the day's number into the days shown.
  const fit = Math.max(2, Math.floor(plotW / 80));
  const labelStep = LABEL_STEPS.find((step) => last / step <= fit - 1) ?? LABEL_STEPS[LABEL_STEPS.length - 1];
  const firstDay = dayOf(0);
  const xLabels: number[] = [];
  for (let d = 1 + Math.ceil((firstDay - 1) / labelStep) * labelStep; d <= dayOf(last); d += labelStep) {
    xLabels.push(d - firstDay);
  }
  if (!xLabels.length || last - xLabels[xLabels.length - 1] >= labelStep * 0.6) xLabels.push(last);
  // A label near an edge of the chart is set inside it rather than centred on its day.
  const labelAnchor = (x: number) =>
    x - MARGIN.left < 28 ? "start" : MARGIN.left + plotW - x < 28 ? "end" : "middle";

  // The day nearest the pointer, as an index into `slice`.
  function point(clientX: number) {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    const x = clientX - rect.left - MARGIN.left;
    const i = last === 0 ? 0 : Math.round((x / plotW) * last);
    setHover({ at: Math.min(Math.max(i, 0), last), on: true });
  }
  const at = hover && hover.at <= last ? hover.at : null;
  const visible = Boolean(hover?.on) && at !== null && !morph && !slide && !showDay;
  const tone = (i: number) => (i >= testFrom ? color : PAST);
  // The tooltip's text, and about how wide it is, to keep it within the chart's edges.
  const tipPrice = at !== null ? format(slice[at]) : "";
  const tipDay = at !== null ? dayText(dayOf(at)) : "";
  const tipWidth = (tipPrice.length + tipDay.length + 1) * 7.6 + TIP_PAD;
  const tipLeft = at !== null ? Math.min(Math.max(sx(at), tipWidth / 2), width - tipWidth / 2) : 0;
  const markerRight = startX > MARGIN.left + plotW - 70;

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
      <RangeTabs
        ranges={[...(exampleDay ? ["1D"] : []), ...offered.map((r) => r.key), "All"] as Tab[]}
        range={showDay ? "1D" : current}
        onPick={(r) => {
          setHover(null);
          if (r === "1D") {
            setShowDay(true);
            if (example === undefined) {
              setExample("loading");
              getSandboxExampleDay(symbol).then(setExample, () => setExample(null));
            }
            return;
          }
          setShowDay(false);
          // Keep showing the current line until the morph starts, so the new range's
          // final line never flashes for a frame first.
          const now = frameRef.current ?? view;
          if (r !== current) {
            frameRef.current = now;
            setFrame({ range: `${r}|${scope}`, view: now });
          }
          setRange(r);
          setHover(null);
        }}
      />
        {/* With the days before the test, or the test's own only (not when it has none): its pill
            sliding as the range tabs' does (SlideTabs). */}
        {prices.length > 0 && (
          <div className={`transition-opacity duration-300 ${showDay ? "pointer-events-none opacity-40" : ""}`}>
            <SlideTabs
              label="Days shown"
              value={scope}
              onChange={(s2) => {
                if (s2 === scope) return;
                setHover(null);
                // As for a range: keep the current line until the morph starts.
                const now = frameRef.current ?? view;
                frameRef.current = now;
                setFrame({ range: `${current}|${s2}`, view: now });
                setScope(s2);
              }}
              options={(
                [
                  ["all", "With history"],
                  ["test", "Test only"],
                ] as const
              ).map(([s2, text]) => ({
                value: s2,
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <svg
                      aria-hidden
                      viewBox="0 0 14 14"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="size-3.5"
                    >
                      {s2 === "all" ? (
                        <path d="M1.5 10 4.5 6.5l2 2L9 5l3.5 4.5M1.5 12.5h11" />
                      ) : (
                        <path d="M4 2v10M10 2v10M4 7h6M2.5 3.5 4 2l1.5 1.5M8.5 3.5 10 2l1.5 1.5" />
                      )}
                    </svg>
                    {text}
                  </span>
                ),
              }))}
            />
          </div>
        )}
      </div>

      <div
        ref={box}
        className="relative mt-2 touch-none select-none"
        onPointerMove={(e) => !showDay && point(e.clientX)}
        onPointerDown={(e) => !showDay && point(e.clientX)}
        onPointerLeave={() => setHover((h) => h && { ...h, on: false })}
      >
        {showDay ? (
          <ExampleDay day={example} width={width} />
        ) : (
          <>
            <svg
              width={width}
              height={HEIGHT}
              role="img"
              aria-label={`Closing price from ${dayText(dayOf(0))} to ${dayText(dayOf(last))}: ${format(slice[0])} to ${format(slice[last])}`}
              className="block"
            >
              <defs>
                <clipPath id={`${clip}-past`}>
                  <rect
                    x={plotLeft}
                    y={0}
                    width={Math.max(Math.min(startX, plotRight) - plotLeft, 0)}
                    height={HEIGHT}
                  />
                </clipPath>
                <clipPath id={`${clip}-test`}>
                  <rect x={startX} y={0} width={Math.max(plotRight - startX, 0)} height={HEIGHT} />
                </clipPath>
              </defs>

              {/* Gridlines and day labels fade in with each range, as on the Search page. */}
              <g key={key} className="chart-fade">
                {yTicks.map((v) => (
                  <g key={v}>
                    <line x1={MARGIN.left} x2={MARGIN.left + plotW} y1={sy(v)} y2={sy(v)} stroke={GRID} />
                    <text x={MARGIN.left + plotW + 8} y={sy(v)} dy="0.32em" fontSize={12} fill={INK}>
                      {format(v)}
                    </text>
                  </g>
                ))}
                {xLabels.map((i) => (
                  <text
                    key={i}
                    x={sx(i)}
                    y={bottom + 18}
                    fontSize={12}
                    fill={INK}
                    textAnchor={labelAnchor(sx(i))}
                  >
                    {dayText(dayOf(i), labelStep)}
                  </text>
                ))}
              </g>

              {/* Where the test starts, when the days before it are in view. */}
              {startX > MARGIN.left + 0.5 && (
                <g>
                  <line x1={startX} x2={startX} y1={MARGIN.top - 14} y2={bottom} stroke="var(--theme-line-strong)" />
                  {/* Its label above the plot, where the line never goes. */}
                  <text
                    x={startX + (markerRight ? -4 : 4)}
                    y={MARGIN.top - 6}
                    fontSize={11}
                    fontWeight={600}
                    fill={INK}
                    textAnchor={markerRight ? "end" : "start"}
                    stroke="#f8fafc"
                    strokeWidth={4}
                    paintOrder="stroke"
                  >
                    Test starts
                  </text>
                </g>
              )}

              {/* On first appearance the line draws itself and the wash fades in under it, as
              on the Search page. */}
              {last > 0 && (
                <>
                  <path
                    d={area}
                    clipPath={`url(#${clip}-test)`}
                    fillOpacity={0.1}
                    className="chart-area-in"
                    style={{ fill: color, transition: "fill 300ms" }}
                  />
                  <path
                    d={line}
                    pathLength={1}
                    clipPath={`url(#${clip}-past)`}
                    className="chart-draw"
                    fill="none"
                    stroke={PAST}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  <path
                    d={line}
                    pathLength={1}
                    clipPath={`url(#${clip}-test)`}
                    className="chart-draw"
                    fill="none"
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    style={{ stroke: color, transition: "stroke 300ms" }}
                  />
                </>
              )}
              {/* The player's trades, where they were made (those in view). */}
              {!morph &&
                trades.map((t, i) => {
                  const g = history.length + t.day - 1;
                  if (g < span.lo - 0.5) return null;
                  const cx = gx(g);
                  const cy = sy(t.price);
                  const buy = t.side === "Bought";
                  return (
                    <path
                      key={i}
                      className="trade-mark"
                      d={buy ? `M${cx} ${cy + 6}l5 8h-10Z` : `M${cx} ${cy - 6}l5 -8h-10Z`}
                      fill={buy ? UP : DOWN}
                      stroke="var(--theme-surface)"
                      strokeWidth={1.5}
                      strokeLinejoin="round"
                    >
                      <title>{`Day ${t.day}: ${buy ? "bought" : "sold"} at ${money.format(t.price)}`}</title>
                    </path>
                  );
                })}

              {/* Today, at the end of the line (while sliding, riding along it to the new today). */}
              {!morph && (
                <circle
                  cx={gx(span.hi)}
                  cy={sy(priceAt(span.hi))}
                  r={4}
                  fill={color}
                  stroke="var(--theme-surface)"
                  strokeWidth={2}
                />
              )}

              {/* Crosshair and dot, as on the Search page's chart: they fade in, glide from day
              to day and fade out. */}
              {at !== null && (
                <g pointerEvents="none" className="chart-hover" style={{ opacity: visible ? 1 : 0 }}>
                  <line
                    x1={0}
                    x2={0}
                    y1={MARGIN.top}
                    y2={bottom}
                    stroke="var(--theme-ink-faint)"
                    className="chart-follow"
                    style={{ transform: `translateX(${sx(at)}px)` }}
                  />
                  <circle
                    r={5}
                    stroke="var(--theme-surface)"
                    strokeWidth={2}
                    className="chart-follow"
                    style={{ transform: `translate(${sx(at)}px, ${sy(slice[at])}px)`, fill: tone(at) }}
                  />
                </g>
              )}
            </svg>

            {at !== null && (
              // The day's price in the top margin, over the crosshair, kept within the chart.
              <div
                aria-live="polite"
                aria-hidden={!visible}
                className="chart-tip pointer-events-none absolute top-0 overflow-hidden whitespace-nowrap rounded-lg border bg-surface px-3 py-1.5 text-sm shadow"
                style={{ left: tipLeft, opacity: visible ? 1 : 0, transform: "translateX(-50%)" }}
              >
                <span className="font-semibold tabular-nums text-ink">{tipPrice}</span>{" "}
                <span className="text-ink-subtle">{tipDay}</span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// The session an example day spans, in minutes (9:30 to 16:00, as on the TSX and the US
// exchanges), and how the time of day of a point that many minutes in reads.
const SESSION = 390;
const clock = (minute: number) => {
  const m = 9 * 60 + 30 + Math.round(minute);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
};
// A change, as a signed percentage ("+0.42%", "−1.30%").
const changeText = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x * 100).toFixed(2)}%`;

// The Sandbox chart's 1D range: an example of a day of the pick's trading, since the test's
// own days have only their closing prices. It is one of the recent days the pick has prices
// for every 5 minutes, chosen at random, its date hidden. Above it, the day's opening and
// closing prices and the change between; drawn like the main line (green when the day ended
// up, red when down, over a light wash), with the open marked, times of day along the
// bottom, and the price and time of the point nearest the pointer in the same white tooltip.
function ExampleDay({ day, width }: { day: Example; width: number }) {
  const [at, setAt] = useState<{ i: number; on: boolean } | null>(null);
  const plot = useRef<HTMLDivElement>(null);
  const ready = Array.isArray(day) ? day : null;
  const opened = ready?.[0].price;
  const closed = ready?.[ready.length - 1].price;
  const caption = (
    <div className="chart-fade mb-1 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
      <div>
        <p className="text-sm font-semibold text-ink">Example: 1-day fluctuation of ??? on ???</p>
        <p className="text-xs text-ink-subtle">
          A real trading day from its recent history, its date hidden, every 5 minutes. It isn&apos;t one of
          your test&apos;s days.
        </p>
      </div>
      {opened !== undefined && closed !== undefined && (
        <p className="text-sm tabular-nums text-ink-muted">
          Opened <span className="font-semibold text-ink">{money.format(opened)}</span>
          <span className="text-ink-faint"> → </span>
          closed <span className="font-semibold text-ink">{money.format(closed)}</span>{" "}
          <span className={`font-semibold ${closed >= opened ? "text-positive" : "text-negative"}`}>
            {changeText(closed / opened - 1)}
          </span>
        </p>
      )}
    </div>
  );

  if (day === undefined || day === "loading" || day === null) {
    return (
      <div>
        {caption}
        <div className="grid place-items-center text-sm text-ink-subtle" style={{ height: HEIGHT }}>
          {day === null ? (
            "There's no example day on record for ???."
          ) : (
            <span className="flex items-center gap-2">
              <DiamondLoader className="size-4" />
              Finding an example day…
            </span>
          )}
        </div>
      </div>
    );
  }

  const points = day;
  const plotW = Math.max(width - MARGIN.left - MARGIN.right, 1);
  const plotH = HEIGHT - MARGIN.top - MARGIN.bottom;
  const bottom = MARGIN.top + plotH;
  const span = Math.max(SESSION, day[day.length - 1].minute);
  const prices = day.map((p) => p.price);
  const open = day[0].price;
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.002 || 0.01;
  const yTicks = ticks(lo - pad, hi + pad);
  const yMin = Math.min(lo - pad, yTicks[0]);
  const yMax = Math.max(hi + pad, yTicks[yTicks.length - 1]);
  const x = (minute: number) => MARGIN.left + (minute / span) * plotW;
  const y = (price: number) => MARGIN.top + (1 - (price - yMin) / (yMax - yMin)) * plotH;
  const line = linePath(
    day.map((p) => x(p.minute)),
    day.map((p) => y(p.price)),
  );
  const end = day[day.length - 1];
  const area = `${line}L${x(end.minute).toFixed(1)},${bottom}L${x(0).toFixed(1)},${bottom}Z`;
  const color = end.price >= open ? UP : DOWN;
  // The point pointed at, kept while the crosshair and tooltip fade out after the pointer leaves.
  const point = at !== null ? day[at.i] : null;
  const shown = Boolean(at?.on);
  const tip = point ? `${money.format(point.price)} ${clock(point.minute)}` : "";
  const tipWidth = tip.length * 7.6 + TIP_PAD;
  const tipLeft = point ? Math.min(Math.max(x(point.minute), tipWidth / 2), width - tipWidth / 2) : 0;

  // The point nearest the pointer.
  function near(clientX: number) {
    const rect = plot.current?.getBoundingClientRect();
    if (!rect) return;
    const minute = ((clientX - rect.left - MARGIN.left) / plotW) * span;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(p.minute - minute) < Math.abs(points[best].minute - minute)) best = i;
    });
    setAt({ i: best, on: true });
  }

  return (
    <div>
      {caption}
      <div
        ref={plot}
        className="relative"
        onPointerMove={(e) => near(e.clientX)}
        onPointerDown={(e) => near(e.clientX)}
        onPointerLeave={() => setAt((a) => a && { ...a, on: false })}
      >
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`An example day: opened at ${money.format(open)}, closed at ${money.format(end.price)}`}
          className="block"
        >
          <g className="chart-fade">
            {yTicks.map((v) => (
              <g key={v}>
                <line x1={MARGIN.left} x2={MARGIN.left + plotW} y1={y(v)} y2={y(v)} stroke={GRID} />
                <text x={MARGIN.left + plotW + 8} y={y(v)} dy="0.32em" fontSize={12} fill={INK}>
                  {money.format(v)}
                </text>
              </g>
            ))}
            {[0, 90, 180, 270, SESSION].map((m) => (
              <text
                key={m}
                x={x(m)}
                y={bottom + 18}
                fontSize={12}
                fill={INK}
                textAnchor={m === 0 ? "start" : m === SESSION ? "end" : "middle"}
              >
                {clock(m)}
              </text>
            ))}
          </g>
          {/* The day's opening price. */}
          <line
            x1={MARGIN.left}
            x2={MARGIN.left + plotW}
            y1={y(open)}
            y2={y(open)}
            stroke="var(--theme-ink-faint)"
            strokeDasharray="3 3"
          />
          <text x={MARGIN.left + 4} y={y(open) - 5} fontSize={11} fill={INK}>
            Open
          </text>
          <path d={area} fillOpacity={0.1} className="chart-area-in" style={{ fill: color }} />
          <path
            d={line}
            pathLength={1}
            className="chart-draw"
            fill="none"
            stroke={color}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {/* The crosshair and dot, as on the main line: they fade in, glide from point to
              point as the pointer moves, and fade out. */}
          {point && (
            <g pointerEvents="none" className="chart-hover" style={{ opacity: shown ? 1 : 0 }}>
              <line
                x1={0}
                x2={0}
                y1={MARGIN.top}
                y2={bottom}
                stroke="var(--theme-ink-faint)"
                className="chart-follow"
                style={{ transform: `translateX(${x(point.minute)}px)` }}
              />
              <circle
                r={5}
                fill={color}
                stroke="var(--theme-surface)"
                strokeWidth={2}
                className="chart-follow"
                style={{ transform: `translate(${x(point.minute)}px, ${y(point.price)}px)` }}
              />
            </g>
          )}
        </svg>
        {point && (
          // The price and time, gliding along above the crosshair.
          <div
            aria-hidden={!shown}
            className="chart-tip pointer-events-none absolute top-0 whitespace-nowrap rounded-lg border bg-surface px-3 py-1.5 text-sm shadow"
            style={{ left: tipLeft, opacity: shown ? 1 : 0, transform: "translateX(-50%)" }}
          >
            <span className="font-semibold tabular-nums text-ink">{money.format(point.price)}</span>{" "}
            <span className="text-ink-subtle">{clock(point.minute)}</span>
          </div>
        )}
      </div>
    </div>
  );
}
