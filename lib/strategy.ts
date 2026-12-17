// A strategy as the Strategies page builds it (components/StrategyBuilder.tsx) and the Sandbox
// runs it (lib/cardRun.ts): a deck of cards (its target, its starting, buy, sell and frequency
// cards, and its risk and trend monitors). Kept in this browser (STORE).

import type { PaletteName } from "@/lib/palette";
import { isDeckBack, oldDeckBack, type DeckBackName } from "@/lib/deckBack";
import { RISK_LEVELS as CSA_LEVELS } from "@/lib/risk";

// The deck's target card: what the strategy invests in. Companies, in some sectors (Yahoo
// Finance's, as the Search page's badges mark them: lib/kinds.ts) and some NAICS groups
// (lib/naics.ts), none chosen of either meaning all of it; or ETFs, of one kind by what they hold
// (mixed: any).
// A deck has one at most (none at first); a new one starts as mixed ETFs (DEFAULT_TARGET).
export const ETF_HOLDINGS = {
  mixed: "Mixed",
  funds: "Other ETFs",
  credit: "Credit (bonds)",
  companies: "Stocks",
} as const;
export type EtfHolding = keyof typeof ETF_HOLDINGS;
export type Target = { kind: "companies" | "etfs"; kinds: string[]; sectors: string[]; holding: EtfHolding };
export const DEFAULT_TARGET: Target = { kind: "etfs", kinds: [], sectors: [], holding: "mixed" };
// A kept target in this form (one kept before it had one ETF kind, or NAICS sectors, made so).
export function normalTarget(
  t: Partial<Target> & { holdings?: string[] },
  naics: readonly string[],
  kinds: readonly string[],
): Target {
  const holding = (t.holding ?? t.holdings?.[0]) as EtfHolding | undefined;
  return {
    kind: t.kind === "companies" ? "companies" : "etfs",
    kinds: (t.kinds ?? []).filter((k) => kinds.includes(k)),
    sectors: (t.sectors ?? []).filter((c) => naics.includes(c)),
    holding: holding && holding in ETF_HOLDINGS ? holding : "mixed",
  };
}

// A deck's other cards (besides its one target card): at most one starting card and one frequency
// card, and its buy and sell cards (one for each of their sections). Each is its kind and, for the kinds a deck can have several
// of, its name (no two cards in a deck share one); what it does is to come.
export type CardKind = "starting" | "buy" | "sell" | "frequency" | "risk" | "trend";
// Indicator cards (the risk and trend monitors) do nothing themselves: they watch what the deck
// targets and report on it, for other cards' logic to use (to buy only while the price is rising,
// say, or to hold while a fall is short-term but the long trend is up). Every deck has one of each,
// always: they are edited, never added or discarded. The others are action cards.
export const INDICATOR_KINDS: CardKind[] = ["risk", "trend"];
export const isIndicator = (kind: CardKind) => INDICATOR_KINDS.includes(kind);

// The risk monitor: for the price and the dividend, over the short, medium and long term, two
// answers, each from a pair that can't both hold (each term's length its own: `months`):
//  - Its direction: it rose (its change over the term at least `rise`%, positive) or fell (at most
//    `fall`%, negative); between them, neither. Over more than a year, a year on average.
//  - Its movement: it was stable or else it fluctuated, by one range for both (`steady.down`% to
//    `steady.up`%; the narrower side counts). For a price, by its volatility over the term: the
//    standard deviation of its returns, as the CSA measures a fund's, scaled to the term's length
//    (a steady climb or fall isn't volatility: lib/cardRun.ts); within the range, stable. For a
//    dividend, by its change over the term.
// The dividend's terms: the short, the latest payment against the one before; the medium, the
// last twelve months' payments against the twelve before; the long, that yearly total's change.
// Standard measures to start with (RISK_STANDARD; where each comes from: RiskMonitorEditor's
// notes, StandardNotes in components/StrategyBuilder.tsx). The price's stable range is the CSA's
// low-to-medium volatility ceiling (11% a year) over the term's length (by the square root of time:
// about 3% over a month, 11% over a year, 25% over five years).
export type Term = "short" | "medium" | "long";
export const TERMS: Term[] = ["short", "medium", "long"];
export type Range = { down: number; up: number }; // down below zero, up above it
// (`days`: a price term's length, in trading days, in place of months. `setAt`: the length, in
// trading days, its figures were set for; at another length they are carried to it: figuresOf.)
// (`market`: for a company's price, the stable line against the market's own swing over the same
// term (the S&P/TSX Composite's volatility), as a multiple of it: stable while it swung no more than
// that, fluctuating past it. There is no regulator's standard for single stocks, which swing far
// more than funds; measuring against the market is the idea behind beta. Funds use `steady`.)
export type Measure = {
  months: number;
  days?: number;
  setAt?: number;
  rise: number;
  fall: number;
  steady: Range;
  market?: number;
};
// A company's stable line against the market: its standard (as much as the market swings), and
// how far it can be set.
export const MARKET_LINE = { standard: 1, min: 0.5, max: 3, step: 0.1 } as const;
// A price term's length, in trading days (about 252 a year): its standard, and how short and long it
// can be. The short term: 20 (about a month: the span of the 20-day moving average, the usual
// short-term trend line); the medium: 252 (a year, as fund fact sheets report); the long: 1,260 (five
// years, likewise).
export const TERM_DAYS: Record<Term, { standard: number; min: number; max: number }> = {
  short: { standard: 20, min: 5, max: 60 },
  medium: { standard: 252, min: 40, max: 504 },
  long: { standard: 1260, min: 150, max: 2520 },
};
// The lengths the medium and long terms can be loaded from, the standard first.
export const TERM_PRESETS: Partial<Record<Term, { days: number; name: string }[]>> = {
  medium: [
    { days: 252, name: "1 year" },
    { days: 126, name: "6 months" },
    { days: 50, name: "50-day moving average" },
  ],
  long: [
    { days: 1260, name: "5 years" },
    { days: 2520, name: "10 years" },
    { days: 756, name: "3 years" },
    { days: 200, name: "200-day moving average" },
  ],
};
// A term's length in trading days (a dividend term's months taken as 21 trading days each).
export const lengthOf = (m: Measure) => m.days ?? m.months * 21;
// Figures set for one length (in trading days), carried to another, so they mean the same over it:
//  - Rise and fall: over a year, counted a year on average, so they stay; up to a year, a total
//    change, so it scales with the length (from the yearly rate it stands for).
//  - The stable range: volatility grows with the square root of time, so it scales by that.
// Each rounded to the half point the steppers move by, and kept off zero. Always carried from where
// they were set (never step by step), so rounding never adds up.
export type Figures = Pick<Measure, "rise" | "fall" | "steady">;
export function carry(f: Figures, from: number, to: number): Figures {
  if (from === to) return { rise: f.rise, fall: f.fall, steady: f.steady };
  const yearly = (n: number) => (from > 252 ? n : (n * 252) / from);
  const over = (rate: number) => (to > 252 ? rate : (rate * to) / 252);
  const half = (n: number, sign: 1 | -1) => sign * Math.max(0.5, Math.round(Math.abs(n) * 2) / 2);
  const root = Math.sqrt(to / from);
  return {
    rise: half(over(yearly(f.rise)), 1),
    fall: half(over(yearly(f.fall)), -1),
    steady: { down: half(f.steady.down * root, -1), up: half(f.steady.up * root, 1) },
  };
}
// A term's figures at the length it has now: as set, carried from the length they were set for.
export const figuresOf = (m: Measure): Figures => carry(m, m.setAt ?? lengthOf(m), lengthOf(m));
// The standard's figures for a term, at the length it has now.
export const standardAt = (standard: Measure, m: Measure): Figures => carry(standard, lengthOf(standard), lengthOf(m));
// Whether a price term is over a year long (its rise and fall then counted a year on average).
export const overAYear = (m: Measure) => (m.days !== undefined ? m.days > 252 : m.months > 12);
export type RiskMonitor = { price: Record<Term, Measure>; dividend: Record<Term, Measure> };
export const RISK_STANDARD: RiskMonitor = {
  price: {
    short: { months: 1, days: 20, rise: 2, fall: -2, steady: { down: -3, up: 3 } },
    medium: { months: 12, days: 252, rise: 5, fall: -5, steady: { down: -11, up: 11 } },
    long: { months: 60, days: 1260, rise: 3, fall: -3, steady: { down: -25, up: 25 } },
  },
  dividend: {
    short: { months: 0, rise: 2, fall: -2, steady: { down: -2, up: 2 } },
    medium: { months: 12, rise: 2, fall: -2, steady: { down: -5, up: 5 } },
    long: { months: 60, rise: 1, fall: -1, steady: { down: -10, up: 10 } },
  },
};
// A deck's risk monitor: its own, any part it lacks (or kept in an older form) the standard's.
// The two monitors share a form (RiskMonitor): each a length and figures for each term. The risk
// monitor uses its stable range (stable or fluctuating); the trend monitor its rise and fall. Each
// kept on its own, so one's lengths don't change the other's.
export const riskOf = (s: Strategy) => monitorOf(s.riskMonitor);
// (The trend monitor's, from before it had its own: the risk monitor's, which held its rise and fall.)
export const trendOf = (s: Strategy) => monitorOf(s.trendMonitor ?? s.riskMonitor);
function monitorOf(kept: RiskMonitor | undefined): RiskMonitor {
  const r = kept as Partial<Record<"price" | "dividend", Partial<Record<Term, Partial<Measure>>>>> | undefined;
  const ok = (n: unknown, sign: 1 | -1) => typeof n === "number" && n * sign > 0;
  const okRange = (v: unknown) => !!v && ok((v as Range).down, -1) && ok((v as Range).up, 1);
  const pick = (standard: Record<Term, Measure>, kept?: Partial<Record<Term, Partial<Measure>>>) =>
    Object.fromEntries(
      TERMS.map((t) => {
        const k = kept?.[t] ?? {};
        const st = standard[t];
        return [
          t,
          {
            // (A dividend's terms follow its payment schedule: always the standard's.)
            months: standard === RISK_STANDARD.dividend || typeof k.months !== "number" ? st.months : k.months,
            // (Figures never set again were set for the standard's length.)
            setAt: typeof k.setAt === "number" && k.setAt > 0 ? k.setAt : lengthOf(st),
            ...(st.days !== undefined
              ? {
                  days:
                    typeof k.days === "number" && k.days >= TERM_DAYS[t].min && k.days <= TERM_DAYS[t].max
                      ? k.days
                      : st.days,
                }
              : {}),
            rise: ok(k.rise, 1) ? k.rise! : st.rise,
            fall: ok(k.fall, -1) ? k.fall! : st.fall,
            steady: okRange(k.steady) ? k.steady! : st.steady,
            market:
              typeof k.market === "number" && k.market >= MARKET_LINE.min && k.market <= MARKET_LINE.max
                ? k.market
                : MARKET_LINE.standard,
          },
        ];
      }),
    ) as Record<Term, Measure>;
  return { price: pick(RISK_STANDARD.price, r?.price), dividend: pick(RISK_STANDARD.dividend, r?.dividend) };
}
// A deck's two indicator cards, as cards (they are kept as settings, not among its cards).
export const RISK_CARD_ID = -2;
export const TREND_CARD_ID = -3;
export type DeckCard = { id: number; kind: CardKind; name?: string; buy?: BuyNeeds; sell?: SellNeeds; frequency?: FrequencyNeeds; starting?: StartingNeeds };

// The starting card: what happens as the strategy starts (`then`): it simply starts, by its first
// ranking, to start with; or, as it runs in the Sandbox's test, with a report shown there: that
// ranking, and how it plans to allocate the money it has to start with (no trades yet, so no trade
// record).
export type StartingNeeds = { then?: "silent" | "report" };
export const startThenOf = (needs: StartingNeeds | undefined) => needs?.then ?? "silent";

// The frequency card: the buy cards rank what could be bought by the deck's preferences; this card
// says how long before that ranking is worked out afresh (`every`: a month, to start), and what
// happens as it is (`then`): the new ranking simply takes effect, to start; or, as the strategy runs
// in the Sandbox's test, with a report of the period just ended shown there: its ranking, its trades,
// and each holding's share of the fund. And whether the
// fund is reallocated then (`reallocate`): if so, what is no longer at the top of the ranking is sold
// and the rest bought and sold to the shares the new ranking gives each, whatever its gain or loss;
// if not, as to start, what is held stays, and only money added from then on follows the new
// ranking. A deck has one at most.
export type Period = "week" | "month" | "quarter" | "year";
export type FrequencyNeeds = { every?: Period; then?: "silent" | "report"; reallocate?: boolean };
export const everyOf = (needs: FrequencyNeeds | undefined): Period => needs?.every ?? "month";
export const thenOf = (needs: FrequencyNeeds | undefined) => needs?.then ?? "silent";
export const reallocates = (needs: FrequencyNeeds | undefined) => !!needs?.reallocate;

// A buy card: what it buys, out of the target's range, by what the deck's indicators report. So far,
// by risk, in key lines: each risk level of the price and of the dividend (read from the risk
// monitor, by how many of its three terms fluctuated: none, low; one, medium; two or three, high).
// The lines are ranked, first valued most: among what it could buy, one on a higher line comes
// first. A line can be avoided: then nothing on it is ever bought (avoided lines kept last). In
// each group (price, dividend) at least one line is never avoided, so something is left.
// Apart from them, and only once turned on (`csa`), for a target of ETFs: the CSA's five risk
// ratings (lib/risk.ts, the rating in a fund's ETF Facts), ranked and avoided the same way, in a
// table of their own, ranking after the lines above.
export type Source = "price" | "dividend";
export const SOURCES: Source[] = ["price", "dividend"];
export type RiskLevel = "low" | "medium" | "high";
export const RISK_LEVELS: RiskLevel[] = ["low", "medium", "high"];
// A trend preference card's lines, in two tables, the price's and the dividend's: for each of the
// trend monitor's three terms, whether it rose, held steady (neither), or fell: nine lines a table,
// each `level` its term's place times three plus its direction's. Ranked and avoided as the risk
// lines are; one stock or ETF is on three lines a table, one a term (so of a term's three, at least
// one is never avoided).
export type TrendLevel = "rising" | "steady" | "falling";
export const TREND_LEVELS: TrendLevel[] = ["rising", "steady", "falling"];
export type TrendGroup = "priceTrend" | "dividendTrend";
export const TREND_SOURCE: Record<TrendGroup, Source> = { priceTrend: "price", dividendTrend: "dividend" };
export type LineGroup = Source | "csa" | TrendGroup;
export type KeyLine = { id: string; group: LineGroup; level: number };
export const KEY_LINES: KeyLine[] = [
  ...SOURCES.flatMap((group) => RISK_LEVELS.map((_, level) => ({ id: `${group}:${level}`, group, level }))),
  ...CSA_LEVELS.map((_, level) => ({ id: `csa:${level}`, group: "csa" as const, level })),
  ...(["priceTrend", "dividendTrend"] as const).flatMap((group) =>
    Array.from({ length: 9 }, (_, level) => ({ id: `${group}:${level}`, group, level })),
  ),
];
export const isTrendGroup = (g: LineGroup): g is TrendGroup => g === "priceTrend" || g === "dividendTrend";
// A trend line's term and direction.
export const trendTermOf = (l: KeyLine) => TERMS[Math.floor(l.level / 3)];
export const trendDirOf = (l: KeyLine) => TREND_LEVELS[l.level % 3];
// A sell card is for one section, as a buy card is, and a deck has one of each at most:
//  - Cut profit: sells a holding once its gain since it was bought reaches `gain`% (10 to start).
//  - Cut loss: sells a holding once it has lost `loss`% since it was bought (−15 to start).
//  - Long term holding: keeps a holding from ever being sold (by either of those) while it is one to
//    hold for the long term: its dividend stable (its dividend's risk level, from the risk monitor,
//    no higher than `dividendRisk`: low, stable over every term, to start) and its dividend worth
//    enough against its price (its yield, the last year's dividends over today's price, at least
//    `yieldMin`%: 3 to start). And whatever is in `keep`, by name, is never sold (none to start).
export type SellSection = "profit" | "loss" | "hold";
export const SELL_SECTIONS: SellSection[] = ["profit", "loss", "hold"];
// (A listing kept by name: enough to show it as the Sandbox's chosen ones are, its badge and all.)
export type KeptListing = { symbol: string; name: string; kind: string; color: string; mark: string };
// (`every`: how often a cut profit or cut loss card checks what is held: each day, week or month;
// each day, to start.)
export type SellCheck = "day" | "week" | "month";
export const SELL_CHECKS: SellCheck[] = ["day", "week", "month"];
export type SellNeeds = {
  section?: SellSection;
  every?: SellCheck;
  gain?: number;
  loss?: number;
  dividendRisk?: "low" | "medium";
  yieldMin?: number;
  keep?: KeptListing[];
};
export const GAIN_RANGE = { standard: 10, min: 1, max: 500, step: 1, big: 5 } as const;
export const LOSS_RANGE = { standard: -15, min: -95, max: -1, step: 1, big: 5 } as const;
export const YIELD_RANGE = { standard: 3, min: 0.5, max: 15, step: 0.5 } as const;
const within = (n: unknown, r: { standard: number; min: number; max: number }) =>
  typeof n === "number" && n >= r.min && n <= r.max ? n : r.standard;
export const sellSectionOf = (needs: SellNeeds | undefined): SellSection => needs?.section ?? "profit";
export const gainOf = (needs: SellNeeds | undefined) => within(needs?.gain, GAIN_RANGE);
export const lossOf = (needs: SellNeeds | undefined) => within(needs?.loss, LOSS_RANGE);
export const yieldMinOf = (needs: SellNeeds | undefined) => within(needs?.yieldMin, YIELD_RANGE);
export const dividendRiskOf = (needs: SellNeeds | undefined) => needs?.dividendRisk ?? "low";
export const keepOf = (needs: SellNeeds | undefined) => needs?.keep ?? [];
export const sellCheckOf = (needs: SellNeeds | undefined): SellCheck => needs?.every ?? "day";
// Whether a sell card checks on day `day`: the long term holding card (which only keeps) always; a
// cut profit or cut loss card on the first day of its every day, week (5 trading days) or month (21).
const SELL_CHECK_DAYS: Record<SellCheck, number> = { day: 1, week: 5, month: 21 };
export const sellChecksOn = (card: DeckCard, day: number) =>
  sellSectionOf(card.sell) === "hold" || (day - 1) % SELL_CHECK_DAYS[sellCheckOf(card.sell)] === 0;
// The sections the deck's sell cards don't have yet.
export const freeSellSections = (cards: DeckCard[]) =>
  SELL_SECTIONS.filter((k) => !cards.some((c) => c.kind === "sell" && sellSectionOf(c.sell) === k));
// Whether a long term holding card keeps this one: named in its list, or its dividend stable enough
// (`reports`: the risk monitor's) and its yield (`yieldPct`, the last year's dividends over today's
// price, in percent; none without dividends) high enough.
export function heldLongTerm(
  needs: SellNeeds | undefined,
  c: { symbol: string; reports: Reports; yieldPct: number | null },
) {
  if (keepOf(needs).some((k) => k.symbol === c.symbol)) return true;
  const level = riskLevelOf(c.reports, "dividend");
  const stable = level === "low" || (level === "medium" && dividendRiskOf(needs) === "medium");
  return stable && c.yieldPct !== null && c.yieldPct >= yieldMinOf(needs);
}
// Whether the deck's sell cards sell a holding today, and which card does (its gain since it was
// bought, `gainPct`, in percent): none while a long term holding card keeps it; else cut loss at its
// loss or past it, cut profit at its gain or past it.
export function sellDecision(
  cards: DeckCard[],
  c: { symbol: string; gainPct: number; reports: Reports; yieldPct: number | null },
): DeckCard | null {
  const sells = cards.filter((k) => k.kind === "sell");
  const of = (s: SellSection) => sells.find((k) => sellSectionOf(k.sell) === s);
  const hold = of("hold");
  if (hold && heldLongTerm(hold.sell, c)) return null;
  const loss = of("loss");
  if (loss && c.gainPct <= lossOf(loss.sell)) return loss;
  const profit = of("profit");
  if (profit && c.gainPct >= gainOf(profit.sell)) return profit;
  return null;
}
// A buy card is for one section at a time (`section`; a card from before there were sections is
// for its risk preference). The others count for nothing: a card not for its risk preference buys
// regardless of risk.
export type BuySection = "risk" | "trend" | "portfolio";
export const BUY_SECTIONS: BuySection[] = ["risk", "trend", "portfolio"];
export type BuyNeeds = {
  section?: BuySection;
  // (The risk preference: its key lines' order, those avoided, and the CSA's table on or off.)
  order?: string[];
  avoid?: string[];
  csa?: boolean;
  // (The trend preference: its dividend table on or off; off, as at first, it counts for nothing.)
  dividendTrend?: boolean;
  // (The portfolio: its plan, and how many it tries to hold.)
  plan?: PortfolioPlan;
  hold?: number;
  // (The custom plan: how many pieces the fund is cut into, and how many each plate gets: plate 1
  // the best placed, and so on. Pieces on no plate are the reserve fund: kept, never invested.)
  slices?: number;
  portions?: number[];
};
// A portfolio card's plan: how many to hold (the top `hold` of what could be bought, by how well
// each meets the deck's risk preference), and what it evens out among them. Plan A, their value;
// plan B, their shares. Each round it buys the one of those with the least (the best placed, of
// two level), worked out afresh each round, as selling may have changed what is held. Plan C,
// custom: the fund cut like a cake into pieces (1 to 24), each of the top `hold` given its own on a
// plate; it buys the one furthest below its share (the least held for its pieces), none for a
// plate with none.
export type PortfolioPlan = "value" | "shares" | "custom";
export const PORTFOLIO_PLANS: PortfolioPlan[] = ["value", "shares", "custom"];
export const SLICE_RANGE = { min: 1, max: 24, start: 12 } as const;
export const slicesOf = (needs: BuyNeeds | undefined) =>
  Math.min(SLICE_RANGE.max, Math.max(SLICE_RANGE.min, Math.round(needs?.slices ?? SLICE_RANGE.start)));
// Each plate's pieces (as many plates as it holds): as kept, those past the pieces there are taken
// back from the last plates; none kept yet, none (the cake whole, to be shared out).
export function portionsOf(needs: BuyNeeds | undefined) {
  const hold = holdOf(needs);
  const slices = slicesOf(needs);
  const kept = needs?.portions;
  let left = slices;
  return Array.from({ length: hold }, (_, i) => {
    const want = Math.max(0, Math.round(kept?.[i] ?? 0));
    const got = Math.min(want, left);
    left -= got;
    return got;
  });
}
export const HOLD_RANGE = { min: 1, max: 12, start: 3 } as const;
export const planOf = (needs: BuyNeeds | undefined): PortfolioPlan => needs?.plan ?? "value";
export const holdOf = (needs: BuyNeeds | undefined) =>
  Math.min(HOLD_RANGE.max, Math.max(HOLD_RANGE.min, Math.round(needs?.hold ?? HOLD_RANGE.start)));
// The one a portfolio card buys this round, out of `ranked` (best first: the risk preference card's
// order, buyChoices; or as given, with none), by what is held of each (`value`, `shares`; none held
// is 0). None with nothing to choose from.
export function portfolioNext<C extends { value: number; shares: number }>(needs: BuyNeeds | undefined, ranked: C[]) {
  const top = ranked.slice(0, holdOf(needs));
  if (planOf(needs) === "custom") {
    const portions = portionsOf(needs);
    const fill = (i: number) => top[i].value / portions[i];
    let best = -1;
    top.forEach((_, i) => {
      if (portions[i] > 0 && (best === -1 || fill(i) < fill(best))) best = i;
    });
    return best === -1 ? null : top[best];
  }
  const by = planOf(needs) === "value" ? (c: C) => c.value : (c: C) => c.shares;
  return top.reduce<C | null>((best, c) => (best === null || by(c) < by(best) ? c : best), null);
}
export const sectionOf = (needs: BuyNeeds | undefined): BuySection => needs?.section ?? "risk";
export const riskOn = (needs: BuyNeeds | undefined) => sectionOf(needs) === "risk";
// A deck has one buy card for each section at most: the sections its buy cards don't have yet.
export const freeSections = (cards: DeckCard[]) =>
  BUY_SECTIONS.filter((k) => !cards.some((c) => c.kind === "buy" && sectionOf(c.buy) === k));
// The two tables' groups.
export const RISK_GROUPS: LineGroup[] = ["price", "dividend"];
export const CSA_GROUPS: LineGroup[] = ["csa"];
export const TREND_GROUPS: LineGroup[] = ["priceTrend", "dividendTrend"];
// Whether the CSA's lines count: turned on, and the target is ETFs.
export const csaOn = (needs: BuyNeeds | undefined, target: Target | undefined) =>
  riskOn(needs) && !!needs?.csa && target?.kind === "etfs";
// A table's lines (those of these groups), in the card's order (any it has never ordered after, in
// their own), the avoided last.
export function keyLinesOf(needs: BuyNeeds | undefined, groups: LineGroup[]) {
  const shown = KEY_LINES.filter((l) => groups.includes(l.group));
  const rank = (l: KeyLine) => {
    const i = needs?.order?.indexOf(l.id) ?? -1;
    return i === -1 ? Infinity : i;
  };
  const avoided = (l: KeyLine) => !!needs?.avoid?.includes(l.id);
  return shown
    .map((line, i) => ({ line, i, avoided: avoided(line) }))
    .sort((x, y) => +x.avoided - +y.avoided || rank(x.line) - rank(y.line) || x.i - y.i)
    .map(({ line, avoided }) => ({ line, avoided }));
}
// Whether a line can be avoided: not the last of its group left.
export const canAvoid = (needs: BuyNeeds | undefined, line: KeyLine) =>
  KEY_LINES.some(
    (l) =>
      l.group === line.group &&
      l.id !== line.id &&
      (!isTrendGroup(l.group) || Math.floor(l.level / 3) === Math.floor(line.level / 3)) &&
      !needs?.avoid?.includes(l.id),
  );
// A trend preference card's presets, for its price table: lines put first (in this order), and lines
// avoided; the rest after, in their own order. (Levels: a term's place times three, then rising 0,
// steady 1, falling 2.) Buying at a dip: growing over the long term, best fallen lately (over the
// medium term, then the short), never one steady or falling over the long term. Buying steady: rising
// over each term, falling lately (over the medium term, then the short) last, never one falling over
// the long term. (`last`: put at the bottom, in this order, above those avoided.)
export type TrendPreset = "dip" | "steady";
export const TREND_PRESETS: Record<TrendPreset, { first: number[]; last?: number[]; avoid: number[] }> = {
  dip: { first: [6, 5, 2], avoid: [7, 8] },
  steady: { first: [0, 3, 6], last: [5, 2], avoid: [8] },
};
const presetLines = (p: TrendPreset) => {
  const id = (level: number) => `priceTrend:${level}`;
  const { first, last = [], avoid } = TREND_PRESETS[p];
  const rest = Array.from({ length: 9 }, (_, l) => l).filter((l) => !first.includes(l) && !last.includes(l) && !avoid.includes(l));
  return { order: [...first, ...rest, ...last].map(id), avoid: avoid.map(id) };
};
// The dividend table's one preset, a stable dividend: the longer the term it grew or held over, the
// better (rising, then steady: long term, medium, then short); falling over the short term, then the
// medium, last; never one falling over the long term. Set, it turns the table on.
const STABLE_DIVIDEND = { first: [6, 7, 3, 4, 0, 1, 2, 5], avoid: [8] };
const tableLines = (group: TrendGroup, { first, avoid }: { first: number[]; avoid: number[] }) => {
  const id = (level: number) => `${group}:${level}`;
  const rest = Array.from({ length: 9 }, (_, l) => l).filter((l) => !first.includes(l) && !avoid.includes(l));
  return { order: [...first, ...rest].map(id), avoid: avoid.map(id) };
};
const setTable = (needs: BuyNeeds, group: LineGroup | LineGroup[], lines: { order: string[]; avoid: string[] }): BuyNeeds => {
  const groups = Array.isArray(group) ? group : [group];
  const mine = (id: string) => groups.some((g) => id.startsWith(`${g}:`));
  return {
    ...needs,
    order: [...lines.order, ...(needs.order ?? []).filter((id) => !mine(id))],
    avoid: [...(needs.avoid ?? []).filter((id) => !mine(id)), ...lines.avoid],
  };
};
const tableIs = (needs: BuyNeeds, group: LineGroup | LineGroup[], want: { order: string[]; avoid: string[] }) => {
  const lines = keyLinesOf(needs, Array.isArray(group) ? group : [group]);
  const order = lines.filter((l) => !l.avoided).map((l) => l.line.id);
  const avoided = lines.filter((l) => l.avoided).map((l) => l.line.id).sort();
  return want.order.join() === order.join() && [...want.avoid].sort().join() === avoided.join();
};
// A card set to a price preset (its price table's lines; the dividend's kept).
export const withTrendPreset = (needs: BuyNeeds, p: TrendPreset) => setTable(needs, "priceTrend", presetLines(p));
// The price preset a card is set to, as it stands (none: changed from them).
export const trendPresetOf = (needs: BuyNeeds): TrendPreset | null =>
  (Object.keys(TREND_PRESETS) as TrendPreset[]).find((p) => tableIs(needs, "priceTrend", presetLines(p))) ?? null;
// A card set to a stable dividend (its dividend table on, and so), and whether it is.
export const withStableDividend = (needs: BuyNeeds) => ({
  ...setTable(needs, "dividendTrend", tableLines("dividendTrend", STABLE_DIVIDEND)),
  dividendTrend: true,
});
export const isStableDividend = (needs: BuyNeeds) =>
  !!needs.dividendTrend && tableIs(needs, "dividendTrend", tableLines("dividendTrend", STABLE_DIVIDEND));
// A risk preference card's preset, risk averse, one for each of its tables: the key lines' (low risk
// first, price then dividend, then medium; a high-risk dividend last; a high-risk price avoided), and
// the CSA's (low, then low to medium, then medium; medium to high and high avoided).
export type RiskTable = "risk" | "csa";
const RISK_AVERSE: Record<RiskTable, { order: string[]; avoid: string[] }> = {
  risk: { order: ["price:0", "dividend:0", "price:1", "dividend:1", "dividend:2"], avoid: ["price:2"] },
  csa: { order: ["csa:0", "csa:1", "csa:2"], avoid: ["csa:3", "csa:4"] },
};
const RISK_TABLE_GROUPS: Record<RiskTable, LineGroup[]> = { risk: ["price", "dividend"], csa: ["csa"] };
export const withRiskAverse = (needs: BuyNeeds, table: RiskTable) => setTable(needs, RISK_TABLE_GROUPS[table], RISK_AVERSE[table]);
export const isRiskAverse = (needs: BuyNeeds, table: RiskTable) => tableIs(needs, RISK_TABLE_GROUPS[table], RISK_AVERSE[table]);

// What the risk monitor reports for one stock or ETF, over each term (null: not known, as a fund
// without dividends).
export type Reports = Record<Source, Record<Term, "stable" | "fluctuate" | null>>;
// What the trend monitor reports for one, over each term (null: not known).
export type TrendReports = Record<Source, Record<Term, "rise" | "stable" | "fall" | null>>;
// (Each term's line, as its level in a trend table; none for a term not known.)
export function trendLevelsOf(reports: TrendReports, source: Source): number[] {
  return TERMS.flatMap((t, i) => {
    const r = reports[source][t];
    return r === null ? [] : [i * 3 + (r === "rise" ? 0 : r === "stable" ? 1 : 2)];
  });
}
export function riskLevelOf(reports: Reports, source: Source): RiskLevel | null {
  const r = TERMS.map((t) => reports[source][t]);
  if (r.some((x) => x === null)) return null;
  const n = r.filter((x) => x === "fluctuate").length;
  return n === 0 ? "low" : n === 1 ? "medium" : "high";
}
// Which of these a buy card would buy, best first: none on a line it avoids; the rest by the
// highest line each is on, then its next, then its CSA line (ties kept in the order given). (`csa`:
// an ETF's CSA rating, its index in lib/risk.ts's RISK_LEVELS; none for a stock, or a fund too new
// to rate.)
// (A trend preference card the same, by the trend lines, from each one's `trends`.)
export function buyChoices<C extends { reports: Reports; trends?: TrendReports; csa?: number | null }>(
  needs: BuyNeeds | undefined,
  candidates: C[],
  target: Target | undefined,
) {
  const section = sectionOf(needs);
  if (section === "portfolio") return [...candidates];
  const trend = section === "trend";
  const etfs = !trend && csaOn(needs, target);
  const dividends = trend && !!needs?.dividendTrend;
  const lines = trend
    ? [...keyLinesOf(needs, ["priceTrend"]), ...(dividends ? keyLinesOf(needs, ["dividendTrend"]) : [])]
    : [...keyLinesOf(needs, RISK_GROUPS), ...(etfs ? keyLinesOf(needs, CSA_GROUPS) : [])];
  const place = (id: string) => lines.findIndex((l) => l.line.id === id);
  return candidates
    .map((c, i) => {
      const ids = (
        trend
          ? (dividends ? (["priceTrend", "dividendTrend"] as const) : (["priceTrend"] as const)).flatMap((g) =>
              c.trends ? trendLevelsOf(c.trends, TREND_SOURCE[g]).map((level) => `${g}:${level}`) : [],
            )
          : [
              ...SOURCES.map((s) => {
                const level = riskLevelOf(c.reports, s);
                return level ? `${s}:${RISK_LEVELS.indexOf(level)}` : null;
              }),
              etfs && typeof c.csa === "number" ? `csa:${c.csa}` : null,
            ]
      ).filter((id) => id !== null);
      if (ids.some((id) => needs?.avoid?.includes(id))) return null;
      return { candidate: c, ranks: ids.map(place).sort((x, y) => x - y), i };
    })
    .filter((x) => x !== null)
    .sort((a, b) => {
      for (let k = 0; k < Math.max(a.ranks.length, b.ranks.length); k++) {
        const d = (a.ranks[k] ?? Infinity) - (b.ranks[k] ?? Infinity);
        if (d) return d;
      }
      return a.i - b.i;
    })
    .map(({ candidate }) => candidate);
}
// What a card of each kind is called, in a default name ("New buy card", "New risk monitor").
const NOUN: Record<CardKind, string> = {
  starting: "starting card",
  buy: "buy card",
  sell: "sell card",
  frequency: "frequency card",
  risk: "risk monitor",
  trend: "trend monitor",
};
// The kinds a deck can have several of: these cards are named.
export const named = (kind: CardKind) => kind !== "starting" && !isIndicator(kind);
// A card's name: its own, or its kind's (the starting card's, which has none of its own).
export const cardName = (c: DeckCard) => c.name?.trim() || (c.kind === "starting" ? "Starting" : `New ${NOUN[c.kind]}`);
// A name for a new card of a kind, not yet used in the deck: "New buy card", then "New buy card 2"...
export function freshName(cards: DeckCard[], kind: CardKind) {
  const taken = new Set(cards.map((c) => cardName(c).toLowerCase()));
  const base = `New ${NOUN[kind]}`;
  for (let n = 1; ; n++) {
    const name = n === 1 ? base : `${base} ${n}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
}
// What is wrong with a name for a card (none: it can be used), against the deck's other cards.
export function nameProblem(name: string, cards: DeckCard[], self?: number) {
  const trimmed = name.trim();
  if (!trimmed) return "Give it a name.";
  if (cards.some((c) => c.id !== self && cardName(c).toLowerCase() === trimmed.toLowerCase()))
    return "Another card in this deck has that name.";
  return null;
}
// Whether a card of this kind can be added: a deck has one starting card and one frequency card at
// most, one buy card
// and one sell card for each of their sections (so none once every section has one), and its indicators always (never added).
export const canAdd = (cards: DeckCard[], kind: CardKind) =>
  isIndicator(kind)
    ? false
    : kind === "buy"
      ? freeSections(cards).length > 0
      : kind === "sell"
        ? freeSellSections(cards).length > 0
        : (kind !== "starting" && kind !== "frequency") || !cards.some((c) => c.kind === kind);
// A deck's own cards (its action cards: any indicator kept among them before is left out).
export const deckCards = (s: Strategy) => (s.cards ?? []).filter((c) => !isIndicator(c.kind));
// How many cards a deck holds: its action cards, its target card if it has one, and its two
// indicators.
export const cardCount = (s: Strategy) => deckCards(s).length + (s.target ? 1 : 0) + INDICATOR_KINDS.length;

export type Strategy = {
  id: number;
  name: string;
  palette?: PaletteName; // its colour, one of the Search charts' families (blue, as theirs, if none is chosen)
  sample?: boolean; // the ETF sample (etfSample): always kept, and can't be deleted
  back?: DeckBackName; // its cards' design (lib/deckBack.ts); kept from before decks had one, the account's old choice
  target?: Target; // its target card (none, until one is made)
  cards?: DeckCard[]; // its other cards (none, if none kept)
  riskMonitor?: RiskMonitor; // its risk monitor's settings (riskOf: the standard's, if none)
  trendMonitor?: RiskMonitor; // its trend monitor's (trendOf)
};

// What is kept: the decks, the one open, and the card being edited in each.

export const STORE = "canetf-strategy-decks";
export type Saved = { decks: Strategy[]; open: number; editing: Record<number, number> };

// A deck kept from before decks had their own design, given the one the account page chose for
// every deck (read from this browser, so only once the page is up).
export const withBack = (d: Strategy): Strategy => (isDeckBack(d.back) ? d : { ...d, back: oldDeckBack() });

// The ETF sample: the default strategy, the same for everyone (signed in or not), built here and
// never kept or changed in a browser: read-only on the Strategies page (a copy can be made to edit),
// first on every shelf, and the Sandbox's strategy to start with. A cautious, all-round ETF
// strategy: any ETF; it starts with a report, then reviews its ranking every month; it buys low
// risk (risk averse, the CSA's ratings too), steady trends with a stable dividend, and keeps the top
// four in a custom split of its cake cut in 12 (4, 3, 2 and 2 pieces, and 1 left on the cake as the
// reserve fund); it takes profit at +25% and cuts a loss at −20% (wider than a new card's, to let steady winners grow and ride out ordinary dips), each checked monthly, and
// holds a steady dividend payer for the long term. Its id is its own (below zero, where the decks made on the page never
// go), and so are its cards'.
export const SAMPLE_ID = -1;
const SAMPLE_VERSION = "4";
const SAMPLE_KEY = "canetf-strategy-sample";
const OLD_EXAMPLES = ["Tech dip buyer", "New grad dividends"];
export const etfSample = (): Strategy => ({
  id: SAMPLE_ID,
  name: "ETF SAMPLE",
  sample: true,
  palette: "red",
  back: "classic",
  target: { ...DEFAULT_TARGET },
  cards: [
    { id: -101, kind: "starting", starting: { then: "report" } },
    { id: -102, kind: "frequency", name: "Monthly review", frequency: { every: "month", then: "report", reallocate: false } },
    {
      id: -103,
      kind: "buy",
      name: "Low risk",
      buy: withRiskAverse(withRiskAverse({ section: "risk", csa: true }, "risk"), "csa"),
    },
    { id: -104, kind: "buy", name: "Steady trend", buy: withStableDividend(withTrendPreset({ section: "trend" }, "steady")) },
    {
      id: -105,
      kind: "buy",
      name: "Custom split",
      buy: { section: "portfolio", plan: "custom", hold: 4, slices: 12, portions: [4, 3, 2, 2] },
    },
    { id: -106, kind: "sell", name: "Take profit", sell: { section: "profit", gain: 25, every: "month" } },
    { id: -107, kind: "sell", name: "Cut loss", sell: { section: "loss", loss: -20, every: "month" } },
    { id: -108, kind: "sell", name: "Long term holds", sell: { section: "hold", dividendRisk: "low", yieldMin: 3 } },
  ],
});
// The decks with the ETF sample first (always this one, whatever was kept of it before), the old
// examples taken off. (`current`: kept for callers from before the sample was fixed.)
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function withSample(decks: Strategy[], current = true) {
  const rest = decks.filter((d) => !d.sample && !OLD_EXAMPLES.includes(d.name));
  return [etfSample(), ...rest];
}
// A copy of the ETF sample to keep and edit: a deck of one's own (`id`, and its cards' ids from
// `nextId`), no longer the sample.
export function sampleCopy(id: number, nextId: () => number): Strategy {
  const sample = etfSample();
  return {
    ...sample,
    id,
    name: "My ETF strategy",
    sample: false,
    cards: (sample.cards ?? []).map((c) => ({ ...c, id: nextId() })),
  };
}
// Whether the shelf kept in this browser has this version of the sample. (Read before the shelf
// is marked with it, markSample.)
export function sampleCurrent() {
  try {
    return localStorage.getItem(SAMPLE_KEY) === SAMPLE_VERSION;
  } catch {
    return true;
  }
}
// (Once the shelf is kept with this version of it.)
export function markSample() {
  try {
    localStorage.setItem(SAMPLE_KEY, SAMPLE_VERSION);
  } catch {}
}

// A deck kept from before the monthly card became the frequency card, its monthly cards made so.
export const withFrequency = (d: Strategy): Strategy =>
  (d.cards ?? []).some((c) => (c.kind as string) === "monthly")
    ? { ...d, cards: d.cards!.map((c) => ((c.kind as string) === "monthly" ? { ...c, kind: "frequency" as const } : c)) }
    : d;
// The decks kept in this browser (the ETF sample, at least). Signed out: the ETF sample alone.
// Decks kept from before strategies were made of cards still carry the old rules, what they applied
// to and their plan for money: dropped as they are read (nothing uses them now), so they aren't
// kept again.
const OLD_FIELDS = new Set(["rules", "scope", "sector", "symbol", "plan"]);
export const withoutOld = (d: Strategy): Strategy =>
  Object.fromEntries(Object.entries(d).filter(([k]) => !OLD_FIELDS.has(k))) as Strategy;

export function loadDecks(signedIn = true): Strategy[] {
  if (!signedIn) return [etfSample()];
  try {
    const kept = JSON.parse(localStorage.getItem(STORE) ?? "null") as Saved | null;
    return withSample((kept?.decks ?? []).map(withoutOld).map(withBack).map(withFrequency));
  } catch {
    return [etfSample()];
  }
}
