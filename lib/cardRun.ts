// A deck of cards (the Strategies page's: its target, its starting, buy, sell and frequency cards,
// and its risk and trend monitors) run in the Sandbox's test (components/SandboxTest.tsx), a day at a
// time: given the deck, what the market has shown up to today and what is held, it says what to buy
// and sell today, and why.
//
// Each day:
//  - The monitors read each pick, from its closes and dividends up to today (the five years before
//    the test, then the test's days): the risk monitor whether its price and dividend stayed stable
//    or fluctuated over each term, the trend monitor whether they rose, held or fell. A term longer
//    than the history there is is read over what there is (at least half of it), its figures carried
//    to that length (lib/strategy.ts's carry). (A company's price is read against its own stable
//    range: the market's swing it would be measured against isn't among the picks.) An ETF's CSA
//    rating is read from its monthly returns, as lib/risk.ts rates a fund.
//  - The ranking: what the target takes in (its kinds, its NAICS groups, or ETFs of what they hold),
//    ranked by the buy cards' preferences. With a risk and a trend preference both, anything either
//    avoids is out, and the rest go by their two places averaged (the risk's place breaking a tie).
//    With neither, by outlook (the price's change over 6 and 12 months, averaged, plus twice its
//    yield). Worked out as the strategy starts, then each period the
//    frequency card sets (a month, without one).
//  - Selling: each holding a sell card sells (cut loss, cut profit: its gain since purchase), unless
//    a long term holding card keeps it. What a sell card sold isn't bought again until the ranking
//    is next worked out.
//  - The frequency card's allocation: reallocating all, at each new ranking, sells what is no longer
//    in the top (not what a long term holding card keeps) and buys and sells the rest to their
//    shares; else only new money follows the new ranking.
//  - Buying, with the money come in (and what selling brought): the top of the ranking (the
//    portfolio card's hold, 3 without one), each towards its share by the portfolio card's plan
//    (even value, even shares, or the custom plan's plates, the rest kept as the reserve fund).
//    Only with a buy card in the deck.
//  - A report, as the starting and frequency cards ask: as the strategy starts (its ranking and how
//    it plans to allocate the money it has) and at each new ranking (its ranking, against the last,
//    and each holding's share of the fund; the trades since are the test's own record).

import { NAICS_GROUPS } from "@/lib/naics";
import { levelOf, MIN_MONTHS, RISK_LEVELS as CSA_LEVELS, RISK_YEARS } from "@/lib/risk";
import {
  buyChoices,
  cardName,
  csaOn,
  riskLevelOf,
  RISK_LEVELS,
  SOURCES,
  trendLevelsOf,
  carry,
  deckCards,
  everyOf,
  figuresOf,
  gainOf,
  heldLongTerm,
  holdOf,
  lengthOf,
  lossOf,
  planOf,
  portionsOf,
  reallocates,
  riskOf,
  sectionOf,
  sellDecision,
  sellChecksOn,
  sellSectionOf,
  slicesOf,
  startThenOf,
  thenOf,
  trendOf,
  TERMS,
  type BuyNeeds,
  type DeckCard,
  type Measure,
  type Period,
  type Reports,
  type Strategy,
  type Target,
  type Term,
  type TrendReports,
} from "@/lib/strategy";

// A pick as the strategy sees it: its closes (the days before the test, then Day 1 to today),
// each day's cash dividend per share (else 0) and its currency's rate to CAD (null where none is
// known), all lined up; where Day 1 is among them; and from which day it can be traded. (For the
// target: its NAICS group's code, and for an ETF, what it holds.)
export type RunPick = {
  symbol: string;
  name: string;
  kind: string;
  currency: string | null;
  offset: number;
  start: number;
  closes: number[];
  dividends: number[];
  rates: (number | null)[];
  naics?: string | null;
  holding?: "credit" | "funds" | "companies" | null;
};

export type RunMarket = {
  day: number;
  picks: RunPick[];
  held: Record<string, { shares: number; cost: number }>;
  cash: number; // all the cash, in CAD at today's rates
};

// What the strategy keeps from day to day: money come in and not yet invested (`fresh`); its
// ranking, best first, and the day it was worked out; and what its sell cards have sold since.
export type RunState = {
  fresh: number;
  ranking?: string[];
  rankedOn?: number;
  soldSince?: string[];
};

export type Order = { symbol: string; side: "Bought" | "Sold"; shares: number; why?: Why };

// Why something was done: the card that did it (its id, to show it among the deck's cards, and its
// name), what it does, the pick it looked at, and each condition with its figure that day and
// whether it held; and, where several picks qualified, why this one was chosen.
export type Why = {
  cardId?: number;
  card: string;
  does?: string;
  pick: string | null;
  check: string | null;
  match: "all" | "any";
  conditions: { text: string; now: string | null; met: boolean }[];
  chosen?: string;
};
// What the strategy says of a day: each thing it did (`acted`, with why), or why it did nothing.
export type Note = { text: string; acted: boolean; why?: Why };

// A strategy starting, with nothing invested yet.
export const startRun = (): RunState => ({ fresh: 0 });

// Money come in (the cash as the strategy starts, each month's contribution), to invest.
export const addMoney = (state: RunState, amount: number): RunState =>
  amount > 0 ? { ...state, fresh: state.fresh + amount } : state;


const YEAR = 252;
const MONTH = 21;
// How long each frequency is, in trading days.
const PERIOD_DAYS: Record<Period, number> = { week: 5, month: MONTH, quarter: 63, year: YEAR };
const RANK_SHOWN = 10;

const cardsOf = (deck: Strategy) => deckCards(deck);
const buyCard = (deck: Strategy, section: "risk" | "trend" | "portfolio") =>
  cardsOf(deck).find((c) => c.kind === "buy" && sectionOf(c.buy) === section);
const hasBuy = (deck: Strategy) => cardsOf(deck).some((c) => c.kind === "buy");
const hasSell = (deck: Strategy) => cardsOf(deck).some((c) => c.kind === "sell");
const frequencyCard = (deck: Strategy) => cardsOf(deck).find((c) => c.kind === "frequency");
const startingCard = (deck: Strategy) => cardsOf(deck).find((c) => c.kind === "starting");

// Whether a pick is in the target's range (no target: anything).
export function inTarget(target: Target | undefined, p: Pick<RunPick, "kind" | "naics" | "holding">) {
  if (!target) return p.kind !== "Currency";
  // (What an ETF holds is known once the test has started: before, any might be.)
  if (target.kind === "etfs")
    return p.kind === "ETF" && (target.holding === "mixed" || p.holding === undefined || p.holding === target.holding);
  if (p.kind === "ETF" || p.kind === "Currency") return false;
  if (target.kinds.length && !target.kinds.includes(p.kind)) return false;
  if (target.sectors.length && !(p.naics && target.sectors.includes(p.naics))) return false;
  return true;
}
// A pick's NAICS group's code, from its name (as the Sandbox gives it).
export const naicsCode = (name: string | null) => NAICS_GROUPS.find((g) => g.name === name)?.code ?? null;

// Whether a deck of cards has anything to do, and why not.
export const cardsRunnable = (deck: Strategy) => hasBuy(deck) || hasSell(deck);
export function cardsNothing(deck: Strategy, picks: Pick<RunPick, "kind" | "naics" | "holding">[]) {
  if (!cardsRunnable(deck)) return "It has no buy or sell cards yet, so it can't do anything. Add some on the Strategies page.";
  if (!picks.some((p) => inTarget(deck.target, p))) return "Nothing in this set is in its target, so it has nothing to trade.";
  return null;
}

// A report: as the strategy starts, or at a new ranking. Its ranking (the top of it, each with its
// place before, at a new ranking), what it holds the top of, its plan (each of the top's share of
// the fund to aim for), and the fund after the day's trades (each holding's share, and the cash's);
// `since`, the day of the ranking before (its trades are those after it, to this day's).
export type RunReport = {
  kind: "start" | "update";
  day: number;
  since: number;
  of: number;
  hold: number;
  ranking: {
    symbol: string;
    name: string;
    place: number;
    was: number | null;
    // (What the monitors read of it: its price's and dividend's risk levels, its CSA rating (an
    // ETF's), its price's direction each term, its yield and its change over the past year.)
    detail: {
      priceRisk: string | null;
      dividendRisk: string | null;
      csa: string | null;
      trend: Record<Term, "rise" | "stable" | "fall" | null>;
      yieldPct: number | null;
      yearPct: number | null;
    };
  }[];
  // (How the deck works, in a few words each: its target, what ranks, how it holds, how often.)
  setup: { label: string; value: string }[];
  // (Why each one ranked, or left out by a buy card, is at its risk levels.)
  why: Record<string, RiskWhy>;
  // (As it starts: what it bought of each of the top, at what price a share, in CAD.)
  bought: { symbol: string; shares: number; price: number; cost: number }[];
  plan: { symbol: string; name: string; pct: number }[];
  fund: { symbol: string; name: string; pct: number; value: number }[];
  cash: number;
  total: number;
  reallocated: boolean;
  // (What was left out of the ranking, and why: not in the target, or on a line a buy card avoids.)
  left: { reason: string; symbols: string[]; by?: "risk" | "trend" }[];
  // (What was in the ranking shown before, and has dropped out of it: each with its place then.)
  dropped: { symbol: string; name: string; was: number }[];
};

// What the monitors read of a pick: its risk monitor's answers, its trend monitor's, its CSA rating
// (an ETF's), and its yield (the last year's dividends over today's price, in percent).
type Readings = { reports: Reports; trends: TrendReports; csa: number | null; yieldPct: number | null; why: RiskWhy };
// Why a pick's price and dividend are at their risk levels: each term's reading against its line.
// The price's, its volatility (a year's) against the most its swings may be; the dividend's, its
// change against its stable range. Fluctuating over no term, low; one, medium; two or three, high.
export type RiskWhy = {
  price: { term: Term; days: number | null; vol: number | null; limit: number | null; answer: "stable" | "fluctuate" | null }[];
  dividend: { term: Term; change: number | null; down: number; up: number; answer: "stable" | "fluctuate" | null }[];
  priceLevel: string | null;
  dividendLevel: string | null;
  // (Whether it paid any dividend in the history there is.)
  pays: boolean;
  // The trend monitor's: each term's change (a year's on average, over more than a year) against its
  // rise and fall lines.
  trend: Record<
    "price" | "dividend",
    { term: Term; days: number | null; change: number | null; rise: number | null; fall: number | null; answer: "rise" | "stable" | "fall" | null }[]
  >;
};

// Whether a deck of cards looks at the market on day `day` (with what it keeps, `state`): as it
// starts; when its ranking is due again (its frequency card's period); and when one of its sell
// cards checks (each day, week or month, as set). New money is looked at as it comes in too: the
// Sandbox adds those days (nextMoneyDay). On other days nothing can change what it does.
export function cardChecksOn(deck: Strategy, day: number, state?: RunState) {
  if (!state || state.rankedOn === undefined) return true;
  if (day - state.rankedOn >= PERIOD_DAYS[everyOf(frequencyCard(deck)?.frequency)]) return true;
  return cardsOf(deck).some((c) => c.kind === "sell" && sellSectionOf(c.sell) !== "hold" && sellChecksOn(c, day));
}

// The next day after `day` (before `last`) that the deck looks at the market: the days between, it
// has nothing to decide.
export function nextCheck(deck: Strategy, day: number, last: number, state?: RunState) {
  for (let d = day + 1; d < last; d++) if (cardChecksOn(deck, d, state)) return d;
  return last;
}

export function decideCards(deck: Strategy, market: RunMarket, start: RunState) {
  const { day, picks } = market;
  const state: RunState = {
    ...start,
    soldSince: [...(start.soldSince ?? [])],
  };
  const orders: Order[] = [];
  const notes: Note[] = [];
  const held: Record<string, { shares: number; cost: number }> = { ...market.held };
  let cash = market.cash;
  const risk = riskOf(deck);
  const trend = trendOf(deck);
  const target = deck.target;

  const listed = (p: RunPick) => day > p.offset;
  const idx = (p: RunPick) => p.start + day - 1;
  const priceOf = (p: RunPick) => p.closes[idx(p)];
  const perShare = (p: RunPick) => priceOf(p) * (p.rates[idx(p)] ?? 1);
  const sharesOf = (p: RunPick) => held[p.symbol]?.shares ?? 0;
  const valueOf = (p: RunPick) => sharesOf(p) * perShare(p);
  const bySymbol = new Map(picks.map((p) => [p.symbol, p]));
  const usable = (p: RunPick) => listed(p) && priceOf(p) > 0 && Number.isFinite(perShare(p));

  // A year's dividends per share up to day `i`.
  const ttm = (p: RunPick, i: number) =>
    i < YEAR - 1 ? null : p.dividends.slice(i - YEAR + 1, i + 1).reduce((a, b) => a + b, 0);
  const yieldOf = (p: RunPick) => {
    const i = idx(p);
    const d = ttm(p, i);
    return d === null || !p.closes[i] ? null : (d / p.closes[i]) * 100;
  };

  // A price term: whether it was stable, and its direction (its change, a year's on average over more
  // than a year, against rise and fall). Stable, as the CSA measures a fund's risk: its volatility (the
  // standard deviation of its returns, a year's) no more than its range's narrower side a year (the
  // range is a year's volatility over the term's length, by the square root of time). Over a year or
  // more, from its monthly returns (each 21 trading days), as the CSA's; shorter, from its daily ones.
  // A steady climb or fall isn't a swing: only how much its returns jump about their own average.
  function priceTerm(p: RunPick, riskM: Measure, trendM: Measure) {
    const i = idx(p);
    const c = p.closes;
    const read = (m: Measure) => {
      const want = lengthOf(m);
      const span = Math.min(want, i);
      if (span < want / 2 || span < 2) return null;
      return { span, f: carry(figuresOf(m), want, span) };
    };
    const rk = read(riskM);
    const tr = read(trendM);
    let stable: "stable" | "fluctuate" | null = null;
    let vol: number | null = null;
    let limit: number | null = null;
    if (rk) {
      vol = volatility(c, i, rk.span);
      const band = Math.min(-rk.f.steady.down, rk.f.steady.up);
      limit = band / Math.sqrt(rk.span / YEAR);
      if (vol !== null) stable = vol <= limit ? "stable" : "fluctuate";
    }
    let dir: "rise" | "stable" | "fall" | null = null;
    let move: number | null = null;
    if (tr) {
      const base = c[i - tr.span];
      const ratio = c[i] / base;
      move = (tr.span > YEAR ? ratio ** (YEAR / tr.span) - 1 : ratio - 1) * 100;
      dir = move >= tr.f.rise ? "rise" : move <= tr.f.fall ? "fall" : "stable";
    }
    const lines = { rise: tr?.f.rise ?? null, fall: tr?.f.fall ?? null, trendDays: tr?.span ?? null };
    return Number.isFinite(c[i])
      ? { stable, dir, vol, limit, days: rk?.span ?? null, move, ...lines }
      : { stable: null, dir: null, vol: null, limit, days: rk?.span ?? null, move: null, ...lines };
  }

  // A dividend term's change, in percent: the short, the latest payment against the one before;
  // the medium, the last year's payments against the year's before; the long, that yearly total's
  // change over up to five years (at least two), a year's on average. None where it can't be told.
  function dividendChange(p: RunPick, term: Term): number | null {
    const i = idx(p);
    if (term === "short") {
      const paid: number[] = [];
      for (let k = i; k >= 0 && paid.length < 2; k--) if (p.dividends[k] > 0) paid.push(p.dividends[k]);
      return paid.length < 2 ? null : (paid[0] / paid[1] - 1) * 100;
    }
    const now = ttm(p, i);
    if (!now) return null;
    if (term === "medium") {
      const before = ttm(p, i - YEAR);
      return before ? (now / before - 1) * 100 : null;
    }
    const back = Math.min(5 * YEAR, i - (YEAR - 1));
    if (back < 2 * YEAR) return null;
    const before = ttm(p, i - back);
    return before ? ((now / before) ** (YEAR / back) - 1) * 100 : null;
  }
  function dividendTerm(p: RunPick, term: Term, riskM: Measure, trendM: Measure) {
    const change = dividendChange(p, term);
    const rf = figuresOf(riskM);
    const tf = figuresOf(trendM);
    if (change === null) return { stable: null, dir: null, change, range: rf.steady, rise: tf.rise, fall: tf.fall };
    return {
      stable: change >= rf.steady.down && change <= rf.steady.up ? ("stable" as const) : ("fluctuate" as const),
      dir: change >= tf.rise ? ("rise" as const) : change <= tf.fall ? ("fall" as const) : ("stable" as const),
      change,
      range: rf.steady,
      rise: tf.rise,
      fall: tf.fall,
    };
  }

  // An ETF's CSA rating: its monthly returns (each 21 trading days), up to ten years of them,
  // their standard deviation a year (lib/risk.ts's levels); none with fewer than three years.
  function csaOf(p: RunPick) {
    if (p.kind !== "ETF") return null;
    const i = idx(p);
    const closes: number[] = [];
    for (let k = i; k >= 0 && closes.length <= RISK_YEARS * 12; k -= MONTH) if (p.closes[k] > 0) closes.unshift(p.closes[k]);
    const returns = closes.slice(1).map((c, j) => c / closes[j] - 1);
    if (returns.length < MIN_MONTHS) return null;
    const avg = returns.reduce((a, b) => a + b, 0) / returns.length;
    const variance = returns.reduce((a, r) => a + (r - avg) ** 2, 0) / (returns.length - 1);
    return levelOf(Math.sqrt(variance) * Math.sqrt(12) * 100);
  }

  const readCache = new Map<string, Readings>();
  function readingsOf(p: RunPick): Readings {
    const kept = readCache.get(p.symbol);
    if (kept) return kept;
    const reports = { price: {}, dividend: {} } as Reports;
    const trends = { price: {}, dividend: {} } as TrendReports;
    const why: RiskWhy = {
      price: [],
      dividend: [],
      priceLevel: null,
      dividendLevel: null,
      pays: p.dividends.slice(0, idx(p) + 1).some((d) => d > 0),
      trend: { price: [], dividend: [] },
    };
    for (const t of TERMS) {
      const pr = priceTerm(p, risk.price[t], trend.price[t]);
      reports.price[t] = pr.stable;
      trends.price[t] = pr.dir;
      why.price.push({ term: t, days: pr.days, vol: pr.vol, limit: pr.limit, answer: pr.stable });
      why.trend.price.push({ term: t, days: pr.trendDays, change: pr.move, rise: pr.rise, fall: pr.fall, answer: pr.dir });
      const dv = dividendTerm(p, t, risk.dividend[t], trend.dividend[t]);
      reports.dividend[t] = dv.stable;
      trends.dividend[t] = dv.dir;
      why.dividend.push({ term: t, change: dv.change, down: dv.range.down, up: dv.range.up, answer: dv.stable });
      why.trend.dividend.push({ term: t, days: null, change: dv.change, rise: dv.rise, fall: dv.fall, answer: dv.dir });
    }
    const levelName = (source: "price" | "dividend") => {
      const l = riskLevelOf(reports, source);
      return l ? LEVEL[RISK_LEVELS.indexOf(l)] : null;
    };
    why.priceLevel = levelName("price");
    why.dividendLevel = levelName("dividend");
    const r = { reports, trends, csa: csaOf(p), yieldPct: yieldOf(p), why };
    readCache.set(p.symbol, r);
    return r;
  }
  // (For a long term holding card: only the dividend's answers, and the yield.)
  function dividendReadings(p: RunPick) {
    const reports = { price: { short: null, medium: null, long: null }, dividend: {} } as Reports;
    for (const t of TERMS) reports.dividend[t] = dividendTerm(p, t, risk.dividend[t], trend.dividend[t]).stable;
    return { reports, yieldPct: yieldOf(p) };
  }

  // The outlook, for a ranking without preferences.
  const change = (p: RunPick, n: number) => {
    const i = idx(p);
    return i - n >= 0 && p.closes[i - n] ? (p.closes[i] / p.closes[i - n] - 1) * 100 : null;
  };
  const outlook = (p: RunPick) => {
    const moves = [change(p, 126), change(p, YEAR)].filter((x): x is number => x !== null);
    const growth = moves.length ? moves.reduce((a, b) => a + b, 0) / moves.length : 0;
    return growth + 2 * (yieldOf(p) ?? 0);
  };

  // The ranking, best first, of the picks in the target that can be traded today.
  // (What the latest ranking left out, and why.)
  let left: RunReport["left"] = [];
  const leave = (reason: string, symbol: string, by?: "risk" | "trend") => {
    const kept = left.find((l) => l.reason === reason);
    if (kept) kept.symbols.push(symbol);
    else left.push({ reason, symbols: [symbol], by });
  };
  function rank(): RunPick[] {
    left = [];
    const open = picks.filter(usable);
    const cands = open.filter((p) => inTarget(target, p));
    for (const p of open) if (!cands.includes(p)) leave("Not in its target", p.symbol);
    const prefs = [buyCard(deck, "risk"), buyCard(deck, "trend")].filter((c): c is DeckCard => !!c);
    if (!prefs.length) return [...cands].sort((a, b) => outlook(b) - outlook(a));
    const items = cands.map((p, i) => ({ p, i, ...readingsOf(p) }));
    const places = prefs.map((c) => new Map(buyChoices(c.buy as BuyNeeds, items, target).map((x, k) => [x.p.symbol, k])));
    // Each one a card avoids: on which of its avoided lines.
    prefs.forEach((c, k) => {
      for (const x of items)
        if (!places[k].has(x.p.symbol)) {
          const on = lineIds(c.buy as BuyNeeds, x, target).filter((id) => c.buy?.avoid?.includes(id));
          leave(
            `Avoided by ${cardName(c)}: ${on.map(lineLabel).join(", ") || "an avoided line"}`,
            x.p.symbol,
            sectionOf(c.buy) === "trend" ? "trend" : "risk",
          );
        }
    });
    return items
      .filter((x) => places.every((m) => m.has(x.p.symbol)))
      .map((x) => {
        const at = places.map((m) => m.get(x.p.symbol)!);
        return { x, score: at.reduce((a, b) => a + b, 0) / at.length, first: at[0] };
      })
      .sort((a, b) => a.score - b.score || a.first - b.first || a.x.i - b.x.i)
      .map(({ x }) => x.p);
  }

  const portfolio = buyCard(deck, "portfolio")?.buy;
  const holdN = holdOf(portfolio);
  const plan = planOf(portfolio);
  // Each of the top's share of the fund to aim for (by value; even shares, by their prices).
  function weights(top: RunPick[]) {
    if (plan === "custom") {
      const portions = portionsOf(portfolio);
      const slices = slicesOf(portfolio);
      return top.map((_, i) => (portions[i] ?? 0) / slices);
    }
    if (plan === "shares") {
      const sum = top.reduce((a, p) => a + perShare(p), 0);
      return top.map((p) => (sum ? perShare(p) / sum : 0));
    }
    return top.map(() => (top.length ? 1 / top.length : 0));
  }

  const say = (text: string, why?: Why) => notes.push({ text, acted: true, why });
  const fmtPct = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`;
  function order(p: RunPick, side: "Bought" | "Sold", n: number, why: Why) {
    if (n < 1) return 0;
    const amount = n * perShare(p);
    const was = held[p.symbol] ?? { shares: 0, cost: 0 };
    if (side === "Bought") {
      held[p.symbol] = { shares: was.shares + n, cost: was.cost + amount };
      cash -= amount;
    } else {
      held[p.symbol] = { shares: was.shares - n, cost: was.shares === n ? 0 : was.cost - n * (was.cost / was.shares) };
      cash += amount;
    }
    orders.push({ symbol: p.symbol, side, shares: n, why });
    say(`${side === "Bought" ? "Bought" : "Sold"} ${n.toLocaleString("en-CA")} ${n === 1 ? "share" : "shares"} of ${p.name}`, why);
    return amount;
  }

  // Buying towards each of the top's share, with `money` (best placed first), and, rebalancing,
  // selling what is over its share first. What it spent, less what it sold.
  function allocate(top: RunPick[], money: number, rebalance: boolean, why: (p: RunPick, place: number) => Why) {
    const w = weights(top);
    let left = Math.min(money, Math.max(0, cash));
    const base = top.reduce((a, p) => a + valueOf(p), 0) + left;
    const want = top.map((_, i) => base * w[i]);
    let spent = 0;
    if (rebalance)
      top.forEach((p, i) => {
        const over = valueOf(p) - want[i];
        const n = Math.floor(over / perShare(p));
        if (n > 0) {
          const got = order(p, "Sold", Math.min(n, sharesOf(p)), why(p, i + 1));
          left += got;
          spent -= got;
        }
      });
    top.forEach((p, i) => {
      const short = Math.min(want[i] - valueOf(p), left);
      const n = Math.floor(short / perShare(p));
      if (n > 0) {
        const paid = order(p, "Bought", n, why(p, i + 1));
        left -= paid;
        spent += paid;
      }
    });
    // What is left, a share at a time to the one furthest below its share that it buys (never past
    // the money left, nor beyond its share by more than that share's price).
    for (let k = 0; k < top.length * 2; k++) {
      let best = -1;
      top.forEach((p, i) => {
        if (w[i] <= 0 || perShare(p) > left) return;
        const short = want[i] - valueOf(p);
        if (short <= 0) return;
        if (best === -1 || short > want[best] - valueOf(top[best])) best = i;
      });
      if (best === -1) break;
      const paid = order(top[best], "Bought", 1, why(top[best], best + 1));
      left -= paid;
      spent += paid;
    }
    return spent;
  }

  const sells = cardsOf(deck).filter((c) => c.kind === "sell");
  const hold = sells.find((c) => sellSectionOf(c.sell) === "hold");
  const keeps = (p: RunPick) => !!hold && heldLongTerm(hold.sell, { symbol: p.symbol, ...dividendReadings(p) });

  // 1. The ranking, as it starts and each period after.
  const freq = frequencyCard(deck);
  const first = state.rankedOn === undefined;
  const due = first || day - (state.rankedOn ?? 0) >= PERIOD_DAYS[everyOf(freq?.frequency)];
  let report: RunReport | null = null;
  const before = state.ranking ?? [];
  const since = state.rankedOn ?? day;
  let reallocated = false;
  if (due) {
    const ranked = rank();
    state.ranking = ranked.map((p) => p.symbol);
    state.rankedOn = day;
    state.soldSince = [];
    // Reallocating all: what is no longer in the top sold (unless kept), the rest to its share.
    if (!first && freq && reallocates(freq.frequency) && hasBuy(deck)) {
      reallocated = true;
      const top = ranked.slice(0, holdN);
      const why = (p: RunPick, place: number | null): Why => ({
        cardId: freq.id,
        card: cardName(freq),
        does: "Reallocates the fund by the new ranking",
        pick: p.name,
        check: null,
        match: "all",
        conditions: [
          place
            ? { text: `${p.name} is ${placeText(place)} of the new ranking`, now: null, met: true }
            : { text: `${p.name} is no longer in the top ${holdN} of the ranking`, now: null, met: true },
        ],
      });
      for (const [symbol, h] of Object.entries(held)) {
        const p = bySymbol.get(symbol);
        if (!p || h.shares < 1 || !usable(p) || top.includes(p) || keeps(p)) continue;
        state.fresh += order(p, "Sold", h.shares, why(p, null));
      }
      const net = allocate(top, state.fresh, true, why);
      state.fresh = Math.max(0, state.fresh - net);
    }
  }

  // 2. Selling, by the sell cards.
  if (sells.length)
    for (const [symbol, h] of Object.entries(held)) {
      const p = bySymbol.get(symbol);
      if (!p || h.shares < 1 || h.cost <= 0 || !usable(p)) continue;
      const gainPct = (valueOf(p) / h.cost - 1) * 100;
      const card = sellDecision((deck.cards ?? []).filter((c) => c.kind !== "sell" || sellChecksOn(c, day)), { symbol, gainPct, ...dividendReadings(p) });
      if (!card) continue;
      const section = sellSectionOf(card.sell);
      const why: Why = {
        cardId: card.id,
        card: cardName(card),
        does: section === "loss" ? "Cut loss" : "Cut profit",
        pick: p.name,
        check: null,
        match: "all",
        conditions: [
          section === "loss"
            ? { text: `it has lost ${fmtPct(lossOf(card.sell)).slice(1)} or more since it was bought`, now: fmtPct(gainPct), met: true }
            : { text: `it has gained ${fmtPct(gainOf(card.sell))} or more since it was bought`, now: fmtPct(gainPct), met: true },
        ],
      };
      state.fresh += order(p, "Sold", h.shares, why);
      state.soldSince!.push(symbol);
    }

  // 3. Buying, with the money come in, by the ranking.
  if (hasBuy(deck) && state.fresh > 0) {
    const ranked = (state.ranking ?? [])
      .map((s) => bySymbol.get(s))
      .filter((p): p is RunPick => !!p && usable(p) && !state.soldSince!.includes(p.symbol));
    const top = ranked.slice(0, holdN);
    if (top.length) {
      const card = buyCard(deck, "portfolio") ?? buyCard(deck, "risk") ?? buyCard(deck, "trend")!;
      const planText =
        plan === "custom" ? "each towards its plate's share" : plan === "shares" ? "evening out their shares" : "evening out their value";
      const why = (p: RunPick, place: number): Why => ({
        cardId: card.id,
        card: cardName(card),
        does: `Buys the top ${holdN} of its ranking, ${planText}`,
        pick: p.name,
        check: null,
        match: "all",
        conditions: [{ text: `${p.name} is ${placeText(place)} of the ranking`, now: null, met: true }],
      });
      const spent = allocate(top, state.fresh, false, why);
      state.fresh = Math.max(0, state.fresh - spent);
    }
  }

  // 4. The report, as the starting or frequency card asks.
  const wantReport = due && (first ? startThenOf(startingCard(deck)?.starting) === "report" : thenOf(freq?.frequency) === "report");
  if (wantReport) {
    const ranked = state.ranking ?? [];
    const top = ranked
      .slice(0, holdN)
      .map((s) => bySymbol.get(s))
      .filter((p): p is RunPick => !!p);
    const w = weights(top);
    const positions = Object.entries(held)
      .map(([symbol, h]) => ({ p: bySymbol.get(symbol), h }))
      .filter((x): x is { p: RunPick; h: { shares: number; cost: number } } => !!x.p && x.h.shares > 0)
      .map(({ p, h }) => ({ symbol: p.symbol, name: p.name, value: h.shares * perShare(p) }));
    const total = positions.reduce((a, x) => a + x.value, 0) + Math.max(0, cash);
    report = {
      kind: first ? "start" : "update",
      day,
      since,
      of: ranked.length,
      hold: holdN,
      ranking: ranked.slice(0, RANK_SHOWN).map((s, i) => {
        const was = before.indexOf(s);
        const p = bySymbol.get(s)!;
        const r = readingsOf(p);
        const level = (source: "price" | "dividend") => {
          const l = riskLevelOf(r.reports, source);
          return l ? LEVEL[RISK_LEVELS.indexOf(l)] : null;
        };
        return {
          symbol: s,
          name: p.name,
          place: i + 1,
          // (New to the ranking shown: not in it before.)
          was: first || was === -1 || was >= RANK_SHOWN ? null : was + 1,
          detail: {
            priceRisk: level("price"),
            dividendRisk: level("dividend"),
            csa: r.csa === null ? null : CSA_LEVELS[r.csa].name,
            trend: r.trends.price,
            yieldPct: r.yieldPct,
            yearPct: change(p, YEAR),
          },
        };
      }),
      dropped: first
        ? []
        : before
            .slice(0, RANK_SHOWN)
            .map((s, i) => ({ s, i }))
            .filter(({ s }) => !ranked.slice(0, RANK_SHOWN).includes(s))
            .map(({ s, i }) => ({ symbol: s, name: bySymbol.get(s)?.name ?? s, was: i + 1 })),
      setup: setupOf(deck, holdN),
      why: Object.fromEntries(
        [...ranked.slice(0, RANK_SHOWN), ...left.filter((l) => l.reason.startsWith("Avoided")).flatMap((l) => l.symbols)]
          .map((s) => bySymbol.get(s))
          .filter((p): p is RunPick => !!p)
          .map((p) => [p.symbol, readingsOf(p).why]),
      ),
      bought: orders
        .filter((o) => o.side === "Bought")
        .reduce<RunReport["bought"]>((all, o) => {
          const p = bySymbol.get(o.symbol)!;
          const kept = all.find((b) => b.symbol === o.symbol);
          if (kept) {
            kept.shares += o.shares;
            kept.cost += o.shares * perShare(p);
          } else all.push({ symbol: o.symbol, shares: o.shares, price: perShare(p), cost: o.shares * perShare(p) });
          return all;
        }, []),
      plan: top.map((p, i) => ({ symbol: p.symbol, name: p.name, pct: w[i] * 100 })),
      left: left.map((l) => ({ ...l, symbols: [...new Set(l.symbols)] })),
      fund: positions
        .map((x) => ({ ...x, pct: total ? (x.value / total) * 100 : 0 }))
        .sort((a, b) => b.value - a.value),
      cash: Math.max(0, cash),
      total,
      reallocated,
    };
  }

  if (!notes.length) notes.push({ text: "Nothing to do today.", acted: false });
  return { orders, state, notes, report };
}

// A price's volatility over the `span` days to day `i`, a year's, in percent: the standard deviation of
// its monthly returns (each 21 trading days) times √12, over a year or more (at least 12 of them);
// else of its daily ones times √252. None with too few.
function volatility(c: number[], i: number, span: number) {
  const step = span >= YEAR ? MONTH : 1;
  const returns: number[] = [];
  for (let k = i; k - step >= i - span; k -= step) if (c[k] > 0 && c[k - step] > 0) returns.push(c[k] / c[k - step] - 1);
  if (returns.length < (step === MONTH ? 12 : 2)) return null;
  const avg = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, r) => a + (r - avg) ** 2, 0) / (returns.length - 1);
  return Math.sqrt(variance) * Math.sqrt(step === MONTH ? 12 : YEAR) * 100;
}

// The key lines a pick is on, for a buy card (as buyChoices reads them), and a line's name.
function lineIds(
  needs: BuyNeeds,
  c: { reports: Reports; trends: TrendReports; csa: number | null; p: RunPick },
  target: Target | undefined,
) {
  if (sectionOf(needs) === "trend") {
    const groups = needs.dividendTrend ? (["priceTrend", "dividendTrend"] as const) : (["priceTrend"] as const);
    return groups.flatMap((g) => trendLevelsOf(c.trends, g === "priceTrend" ? "price" : "dividend").map((l) => `${g}:${l}`));
  }
  const ids = SOURCES.flatMap((s) => {
    const level = riskLevelOf(c.reports, s);
    return level ? [`${s}:${RISK_LEVELS.indexOf(level)}`] : [];
  });
  if (csaOn(needs, target) && c.csa !== null) ids.push(`csa:${c.csa}`);
  return ids;
}
const LEVEL = ["Low", "Medium", "High"];
// How a deck works, in a few words each, for its reports.
const PERIOD_NAME: Record<Period, string> = { week: "Weekly", month: "Monthly", quarter: "Quarterly", year: "Yearly" };
const HOLDING_NAME = { mixed: "any", funds: "holding other ETFs", credit: "holding bonds", companies: "holding stocks" } as const;
function setupOf(deck: Strategy, holdN: number): RunReport["setup"] {
  const t = deck.target;
  const prefs = (["risk", "trend"] as const).filter((s) => buyCard(deck, s));
  const portfolio = buyCard(deck, "portfolio")?.buy;
  const plan = planOf(portfolio);
  const freq = frequencyCard(deck)?.frequency;
  const sells = cardsOf(deck).filter((c) => c.kind === "sell");
  const sellText = sells.map((c) => {
    const s = sellSectionOf(c.sell);
    return s === "profit" ? `cut profit at +${gainOf(c.sell)}%` : s === "loss" ? `cut loss at ${lossOf(c.sell)}%` : "long term holding kept";
  });
  return [
    {
      label: "Target",
      value: !t
        ? "Any stock or ETF"
        : t.kind === "etfs"
          ? `ETFs, ${HOLDING_NAME[t.holding]}`
          : `Stocks${t.kinds.length || t.sectors.length ? `, ${t.kinds.length + t.sectors.length} filters` : ", any sector"}`,
    },
    {
      label: "Ranked by",
      value: prefs.length
        ? prefs.map((s) => (s === "risk" ? "risk preference" : "trend preference")).join(" and ") + (prefs.length > 1 ? ", equally" : "")
        : "outlook (growth and yield)",
    },
    {
      label: "Holds",
      value: `The top ${holdN}, ${plan === "custom" ? "by the custom plan's plates" : plan === "shares" ? "even shares" : "even value"}`,
    },
    {
      label: "Re-ranks",
      value: `${PERIOD_NAME[everyOf(freq)]}, ${reallocates(freq) ? "reallocating all" : "with new money only"}`,
    },
    { label: "Sells", value: sellText.length ? sellText.join("; ") : "No sell cards" },
  ];
}
const DIRECTION = ["Rising", "Steady", "Falling"];
function lineLabel(id: string) {
  const [group, n] = id.split(":");
  const level = Number(n);
  if (group === "csa") return `${CSA_LEVELS[level].name} risk (CSA rating)`;
  if (group === "priceTrend" || group === "dividendTrend")
    return `${DIRECTION[level % 3]}, ${TERMS[Math.floor(level / 3)]} term (${group === "priceTrend" ? "price" : "dividend"})`;
  return `${LEVEL[level]} risk (${group})`;
}

const ORDINAL = ["first", "second", "third"];
const placeText = (n: number) => (n <= 3 ? ORDINAL[n - 1] : `number ${n}`);
