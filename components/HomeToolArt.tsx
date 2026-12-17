import KindBadge from "@/components/KindBadge";
import { CardFace } from "@/components/StrategyCardFace";
import { moneyFormatter } from "@/lib/money";
import { field, LABEL } from "@/lib/ui";
import BreakdownKeyItem from "@/components/BreakdownKeyItem";
import BreakdownTile from "@/components/BreakdownTile";
import { ChangePercent, ListingName } from "@/components/ListingCells";
import { TradeAction, TradeBy } from "@/components/TradeCells";
import PickerOption, { PICKER_MENU } from "@/components/PickerOption";
import { UP } from "@/lib/chartColors";
import { paletteColor, shade } from "@/lib/palette";
import { squarify } from "@/lib/treemap";

// Small pictures of the Search, Holdings Map, Sandbox and Watch List pages, drawn the way those
// pages draw them, for the home page's tiles. Every listing in them is made up (cat names, for
// LitterBox), so none is mistaken for a real one.


// A line through `values`, scaled to fill a w × h box (with a little room above and below).
function scaled(values: number[], w: number, h: number, pad = 0.1) {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  return values.map((v, i) => ({
    x: (i / Math.max(values.length - 1, 1)) * w,
    y: h - (pad + ((v - lo) / span) * (1 - 2 * pad)) * h,
  }));
}

const pathOf = (points: { x: number; y: number }[]) =>
  points.map(({ x, y }, i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");

// Search: the search box with a few letters typed (as capitals, as it shows a ticker), and the
// menu of listings starting with them under it, the first one picked out: the search's own menu
// and listings (PickerOption, as components/CompanyPicker.tsx shows them).
const MATCHES = [
  { symbol: "PAWS.TO", name: "Paws Bank of Canada" },
  { symbol: "PAWN.TO", name: "Pawn & Knight Holdings" },
  { symbol: "PAWX.TO", name: "Pawprint Global ETF" },
];

export function SearchArt() {
  return (
    <div aria-hidden>
      <div className={`${field("lg")} flex items-center border-ink ring-2 ring-ink/10`}>
        PAW
        <span className="ml-px h-5 w-px animate-pulse bg-ink" />
      </div>
      <div className={`mt-1 ${PICKER_MENU}`}>
        {MATCHES.map((m, i) => (
          <PickerOption key={m.symbol} primary={m.symbol} secondary={m.name} active={i === 0} />
        ))}
      </div>
    </div>
  );
}

// A made-up fund's top holdings, largest first.
const HOLDINGS = [
  { symbol: "MEOW.TO", name: "Meow Canada Index ETF", weight: 34.2 },
  { symbol: "PURR.TO", name: "Purr U.S. Total Market ETF", weight: 26.1 },
  { symbol: "NAPS.TO", name: "Nap International ETF", weight: 19.8 },
  { symbol: "KBBL.TO", name: "Kibble Bond ETF", weight: 12.4 },
  { symbol: "YARN.TO", name: "Yarn Emerging Markets ETF", weight: 7.5 },
];

// Holdings: a fund's top holdings as the Search page breaks them down (components/EtfBreakdown.tsx),
// with its own pieces: the treemap laid out by the same squarify, in the blue family's shades
// (BreakdownTile), and beside it the key, a row each (BreakdownKeyItem).
const TREEMAP = { w: 150, h: 112 };
const GAP = 2;
const pctOf = (weight: number) => `${weight.toFixed(1)}%`;

export function BreakdownArt() {
  const total = HOLDINGS.reduce((sum, h) => sum + h.weight, 0);
  const boxes = squarify(
    HOLDINGS.map((h) => (h.weight / total) * TREEMAP.w * TREEMAP.h),
    { x: 0, y: 0, ...TREEMAP },
  );
  const shades = HOLDINGS.map((_, i) => shade("blue", i, HOLDINGS.length));
  return (
    <div aria-hidden className="flex items-center gap-3">
      <svg viewBox={`0 0 ${TREEMAP.w} ${TREEMAP.h}`} width={TREEMAP.w} height={TREEMAP.h} className="shrink-0">
        {HOLDINGS.map((h, i) => (
          <BreakdownTile
            key={h.symbol}
            box={{
              x: boxes[i].x + GAP / 2,
              y: boxes[i].y + GAP / 2,
              w: Math.max(boxes[i].w - GAP, 0),
              h: Math.max(boxes[i].h - GAP, 0),
            }}
            color={shades[i].color}
            ink={shades[i].ink}
            name={h.symbol}
            share={pctOf(h.weight)}
            clipId={`home-breakdown-${i}`}
          />
        ))}
      </svg>
      <ul className="min-w-0 flex-1 space-y-1 text-[11px]">
        {HOLDINGS.map((h, i) => (
          <li key={h.symbol} className="flex items-center gap-1.5">
            <BreakdownKeyItem color={shades[i].color} symbol={h.symbol} label={h.name} share={pctOf(h.weight)} />
          </li>
        ))}
      </ul>
    </div>
  );
}

// Watch List: its table's first rows, as the page lays them out, with its own cells: the ticker,
// the flag of where it is from and its name (ListingName), its sector's badge (KindBadge), and the
// day's change (ChangePercent).
const WATCHED = [
  { symbol: "WHSK.TO", name: "Whisker All-Equity ETF", sector: null, industry: null, fundFamily: "Whisker", change: 0.84 },
  { symbol: "PAWS.TO", name: "Paws Bank of Canada", sector: "Financial Services", industry: "Banks - Diversified", fundFamily: null, change: -0.42 },
  { symbol: "PURR.TO", name: "Purrfect Software Inc.", sector: "Technology", industry: "Software - Application", fundFamily: null, change: 2.15 },
].map((c) => ({ ...c, hqCountry: "Canada", exchange: null, category: null }));

export function WatchArt() {
  return (
    <div aria-hidden className="overflow-hidden rounded-lg border border-line text-xs text-ink-body">
      <div className="flex gap-2 border-b border-line bg-surface-sunken px-3 py-1.5 font-semibold text-ink-subtle">
        <span className="w-16">Symbol</span>
        <span className="flex-1">Name</span>
        <span className="w-14 text-right">Change</span>
      </div>
      {WATCHED.map((c) => (
        <div key={c.symbol} className="flex items-center gap-2 border-b border-line-faint px-3 py-2 last:border-0">
          <span className="w-16 truncate font-semibold text-ink">{c.symbol}</span>
          <span className="min-w-0 flex-1">
            <ListingName listing={c} truncate />
          </span>
          <KindBadge
            sector={c.sector}
            industry={c.industry}
            fundFamily={c.fundFamily}
            className="size-5"
            markClassName="size-3"
          />
          <span className="w-14 text-right tabular-nums">
            <ChangePercent value={c.change} />
          </span>
        </div>
      ))}
    </div>
  );
}

// The Sandbox's made-up test: the pick's history before it (grey), then its days so far.
const HISTORY = [52, 51.2, 52.4, 53.1, 52.2, 51.6, 52.8, 53.6, 53.1, 54, 53.4, 52.9, 53.8, 54.6];
const TEST = [54.2, 55.1, 54.6, 55.8, 56.9, 56.2, 57.4, 58.6, 58.1, 59.3, 60.2, 61.1];

const cad = moneyFormatter("CAD");

// The trades a strategy made by itself, as the test's record lists them (components/
// SandboxTest.tsx): the day, buy or sell, the pick, the shares, and who made it (Strategy).
const AUTO_TRADES = [
  { day: 1, buy: true, pick: "Bank 1", shares: 4 },
  { day: 1, buy: true, pick: "Tech 2", shares: 2 },
  { day: 1, buy: true, pick: "Energy 1", shares: 6 },
  { day: 6, buy: false, pick: "Tech 2", shares: 1 },
  { day: 11, buy: true, pick: "Tech 2", shares: 1 },
];

function AutoTrades() {
  return (
    <div className="overflow-hidden rounded-lg border border-line text-xs tabular-nums">
      <p className="border-b border-line-faint px-3 py-2 text-sm font-semibold text-ink">
        Actions · {AUTO_TRADES.length}
      </p>
      <table className="w-full">
        <thead className="bg-surface-sunken text-ink-subtle">
          <tr>
            <th className="px-3 py-1.5 text-left font-medium">Day</th>
            <th className="px-2 py-1.5 text-left font-medium">Action</th>
            <th className="px-2 py-1.5 text-left font-medium">Pick</th>
            <th className="hidden px-2 py-1.5 text-right font-medium sm:table-cell">Shares</th>
            <th className="px-3 py-1.5 text-right font-medium">By</th>
          </tr>
        </thead>
        <tbody>
          {AUTO_TRADES.map((t, i) => {
            return (
              <tr key={i} className="border-t border-line-faint">
                <td className="whitespace-nowrap px-3 py-1.5 text-ink-subtle">Day {t.day}</td>
                <td className="px-2 py-1.5">
                  <TradeAction buy={t.buy} markClassName="size-3" />
                </td>
                <td className="truncate px-2 py-1.5 text-ink">{t.pick}</td>
                <td className="hidden px-2 py-1.5 text-right text-ink sm:table-cell">{t.shares}</td>
                <td className="px-3 py-1.5 text-right">
                  <TradeBy auto />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// Sandbox: a test under way, as its page shows one: the day and what the account is worth, the
// chosen pick's chart (its history in grey, a line where the test starts, then the test's days),
// and beside it the record of the trades a strategy has made by itself (AutoTrades).
export function SandboxArt() {
  const w = 400;
  const h = 110;
  const all = [...HISTORY, ...TEST];
  const points = scaled(all, w, h);
  const before = points.slice(0, HISTORY.length);
  const during = points.slice(HISTORY.length - 1);
  const start = points[HISTORY.length - 1];
  return (
    <div aria-hidden className="grid gap-6 sm:grid-cols-[1fr_1fr] sm:items-start">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <span className={LABEL}>Day 12 of 30</span>
          <span className="text-right">
            <span className="text-lg font-bold tabular-nums text-ink">{cad.format(1084.2)}</span>
            <span className="ml-2 text-xs font-semibold text-positive">+8.42%</span>
          </span>
        </div>
        <svg viewBox={`0 0 ${w} ${h + 16}`} className="mt-2 h-auto w-full overflow-visible">
          <defs>
            <linearGradient id="home-sandbox-wash" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={UP} stopOpacity="0.14" />
              <stop offset="1" stopColor={UP} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <path
            d={`${pathOf(during)} L${w} ${h} L${start.x} ${h}Z`}
            fill="url(#home-sandbox-wash)"
          />
          <path d={pathOf(before)} fill="none" stroke="var(--theme-ink-faint)" strokeWidth="2" strokeLinejoin="round" />
          <line x1={start.x} x2={start.x} y1="0" y2={h} stroke="var(--theme-ink-subtle)" strokeDasharray="3 3" />
          <path
            d={pathOf(during)}
            fill="none"
            stroke={UP}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <circle cx={w} cy={points[points.length - 1].y} r="4" fill={UP} stroke="var(--theme-surface)" strokeWidth="2" />
          <text x="0" y={h + 14} fontSize="10" fill="var(--theme-ink-faint)">
            Day −13
          </text>
          <text x={start.x} y={h + 14} fontSize="10" fill="var(--theme-ink-muted)" textAnchor="middle" fontWeight="600">
            Day 1
          </text>
          <text x={w} y={h + 14} fontSize="10" fill="var(--theme-ink-faint)" textAnchor="end">
            Day 12
          </text>
        </svg>
      </div>
      <AutoTrades />
    </div>
  );
}

// Strategies: three of the ETF SAMPLE deck's cards (lib/strategy.ts), drawn as the Strategies
// page draws them (CardFace), in its red, fanning out when the tile is pointed at.
const SAMPLE_RED = paletteColor("red");

export function StrategyCardsArt() {
  const cards = [
    {
      key: "frequency",
      face: <CardFace kind="frequency" label="Monthly review" color={SAMPLE_RED} />,
      turn: "-translate-x-14 -rotate-[10deg] group-hover:-translate-x-[4.5rem] group-hover:-rotate-[16deg]",
    },
    {
      key: "sell",
      face: <CardFace kind="sell" label="Take profit" section="profit" color={SAMPLE_RED} />,
      turn: "translate-x-14 rotate-[10deg] group-hover:translate-x-[4.5rem] group-hover:rotate-[16deg]",
    },
    {
      key: "buy",
      face: <CardFace kind="buy" label="Low risk" rank="0" section="risk" color={SAMPLE_RED} />,
      turn: "group-hover:-translate-y-2",
    },
  ];
  return (
    <div aria-hidden className="relative mx-auto h-[158px] w-[116px]">
      {/* The middle card last, so it lies on top. */}
      {cards.map(({ key, face, turn }) => (
        <span
          key={key}
          className={`absolute bottom-0 left-0 origin-bottom transition-transform duration-500 ease-[cubic-bezier(0.3,1.45,0.5,1)] ${turn}`}
        >
          {face}
        </span>
      ))}
    </div>
  );
}
