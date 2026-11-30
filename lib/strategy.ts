// A strategy as the Strategies page builds it (components/StrategyBuilder.tsx) and the Sandbox
// runs it (lib/strategyRun.ts): a deck of rules ("cards"), each with its conditions and what it
// does, what the deck applies to, and its plan for money. Kept in this browser (STORE).

import type { PaletteName } from "@/components/EtfBreakdown";
import { isDeckBack, oldDeckBack, type DeckBackName } from "@/lib/deckBack";

export type Scope = "sector" | "etfs" | "single";
export type Metric =
  | "price"
  | "dayChange"
  | "weekChange"
  | "monthChange"
  | "yearChange"
  | "vsAvg50"
  | "vsAvg200"
  | "fromHigh"
  | "fromLow"
  | "yieldVsAvg"
  | "dividendChange"
  | "spreadVsAvg"
  | "cadVsAvg"
  | "navDiscount"
  | "feeChange"
  | "policyChange"
  | "gain"
  | "held"
  | "funds"
  | "quietQuarters"
  | "pausedMonths";
export type Op = "above" | "below" | "atLeast" | "atMost";
// (`lasting`: for a measure kept up over time, how many months or payouts in a row it must hold.)
export type Condition = { id: number; metric: Metric; op: Op; value: string; lasting?: string };
// What a card does. (Cards from before there were others have only `side`: buying or selling
// shares.)
export type Action =
  | "buy"
  | "sell"
  | "buyAmount"
  | "buyMonthly"
  | "buyPot"
  | "spread"
  | "move"
  | "split"
  | "pause"
  | "stop";
// ("once": the first day it can act, and never again.)
export type Check = "once" | "day" | "month" | "quarter" | "year";
export type Limit = "none" | "month" | "quarter" | "year";
export type Phase = "always" | "build" | "hold";
export type Rule = {
  id: number;
  name: string;
  conditions: Condition[];
  side: "buy" | "sell";
  shares: string;
  action?: Action;
  amount?: string; // dollars (buyAmount), percent (move, split), months (pause) or funds (spread)
  target?: string; // the fund moved or sent to (move, split)
  match?: "all" | "any";
  check?: Check;
  limit?: Limit;
  phase?: Phase;
};
// How money comes in and is kept; each figure left empty is not part of the plan.
export type Plan = {
  monthlyMin: string;
  monthlyMax: string;
  reserve: string;
  pot: string;
  dividends: "reinvest" | "cash";
  buildYears: string;
  averagesFrom: string;
  averagesYears: string;
  noDebt: boolean;
};
// The deck's target card: what the strategy invests in. Companies, in some sectors (Yahoo
// Finance's, as the Search page's badges mark them: lib/kinds.ts) and some NAICS groups
// (lib/naics.ts), none chosen of either meaning all of it; or ETFs, of one kind by what they hold
// (mixed: any).
// A deck has one at most (none at first); a new one starts as mixed ETFs (DEFAULT_TARGET).
export const ETF_HOLDINGS = {
  mixed: "Mixed",
  funds: "Other ETFs",
  credit: "Credit (bonds)",
  companies: "Companies",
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

// A deck's other cards (besides its one target card): at most one starting card, and as many buy,
// sell and monthly cards as it needs. Each is its kind and, for the kinds a deck can have several
// of, its name (no two cards in a deck share one); what it does is to come.
export type CardKind = "starting" | "buy" | "sell" | "monthly";
export type DeckCard = { id: number; kind: CardKind; name?: string };
// The kinds a deck can have several of: these cards are named.
export const named = (kind: CardKind) => kind !== "starting";
// A card's name: its own, or its kind's (the starting card's, which has none of its own).
export const cardName = (c: DeckCard) => c.name?.trim() || (c.kind === "starting" ? "Starting" : `New ${c.kind} card`);
// A name for a new card of a kind, not yet used in the deck: "New buy card", then "New buy card 2"...
export function freshName(cards: DeckCard[], kind: CardKind) {
  const taken = new Set(cards.map((c) => cardName(c).toLowerCase()));
  const base = `New ${kind} card`;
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
// Whether a card of this kind can be added: a deck has one starting card at most.
export const canAdd = (cards: DeckCard[], kind: CardKind) => kind !== "starting" || !cards.some((c) => c.kind === kind);
// How many cards a deck holds: its cards and its target card, if it has one.
export const cardCount = (s: Strategy) => (s.cards?.length ?? 0) + (s.target ? 1 : 0);

export type Strategy = {
  id: number;
  name: string;
  scope: Scope;
  sector: string;
  symbol: string;
  rules: Rule[];
  palette?: PaletteName; // its colour, one of the Search charts' families (blue, as theirs, if none is chosen)
  sample?: boolean; // the ETF sample (etfSample): always kept, and can't be deleted
  back?: DeckBackName; // its cards' design (lib/deckBack.ts); kept from before decks had one, the account's old choice
  plan?: Plan;
  target?: Target; // its target card (none, until one is made)
  cards?: DeckCard[]; // its other cards (none, if none kept)
};
// What is kept: the decks, the one open, and the card being edited in each.

// What a condition can look at: each measure's group in the menu, its label, how it reads, and
// how its value is written.
// (An event has no figure: it either happens or not. `span`: what a measure kept up over time
// is counted in.)
export type Unit = "$" | "%" | "pts" | "shares" | "funds" | "quarters" | "months" | "event";
export type MetricInfo = { group: string; label: string; phrase: string; unit: Unit; span?: "months" | "payouts" };
export const METRICS: Record<Metric, MetricInfo> = {
  price: {
    group: "Price and trend",
    label: "Price",
    phrase: "the price",
    unit: "$",
  },
  dayChange: {
    group: "Price and trend",
    label: "Day's change",
    phrase: "the day's change",
    unit: "%",
  },
  weekChange: {
    group: "Price and trend",
    label: "Change over 5 days",
    phrase: "the change over the past 5 days",
    unit: "%",
  },
  monthChange: {
    group: "Price and trend",
    label: "Change over 1 month",
    phrase: "the change over the past month",
    unit: "%",
  },
  yearChange: {
    group: "Price and trend",
    label: "Change over 1 year",
    phrase: "the change over the past year",
    unit: "%",
  },
  vsAvg50: {
    group: "Price and trend",
    label: "Price vs 50-day average",
    phrase: "the price against its 50-day average",
    unit: "%",
  },
  vsAvg200: {
    group: "Price and trend",
    label: "Price vs 200-day average",
    phrase: "the price against its 200-day average",
    unit: "%",
  },
  fromHigh: {
    group: "Price and trend",
    label: "Distance from 52-week high",
    phrase: "the price against its 52-week high",
    unit: "%",
  },
  fromLow: {
    group: "Price and trend",
    label: "Distance from 52-week low",
    phrase: "the price against its 52-week low",
    unit: "%",
  },
  yieldVsAvg: {
    group: "Dividends and the fund",
    label: "Yield vs its average",
    phrase: "the dividend yield against its average",
    unit: "%",
  },
  dividendChange: {
    group: "Dividends and the fund",
    label: "Dividend change",
    phrase: "the dividend's change from a year before",
    unit: "%",
    span: "payouts",
  },
  spreadVsAvg: {
    group: "Dividends and the fund",
    label: "Yield over 5-year bond vs its average",
    phrase: "the yield over the 5-year Government of Canada bond's, against its average",
    unit: "pts",
  },
  cadVsAvg: {
    group: "Dividends and the fund",
    label: "CAD vs USD against its average",
    phrase: "the CAD against the USD, compared with its average",
    unit: "%",
  },
  navDiscount: {
    group: "Dividends and the fund",
    label: "Discount to NAV",
    phrase: "the price's discount to the value of its holdings",
    unit: "%",
    span: "months",
  },
  feeChange: {
    group: "Dividends and the fund",
    label: "Fee change",
    phrase: "the change in the fund's fee",
    unit: "pts",
  },
  policyChange: {
    group: "Dividends and the fund",
    label: "Policy change on foreign dividends",
    phrase: "a new tax, higher withholding or a limit on foreign holdings comes in",
    unit: "event",
  },
  gain: {
    group: "Your position",
    label: "Gain on shares held",
    phrase: "the gain on the shares held",
    unit: "%",
  },
  held: {
    group: "Your position",
    label: "Shares held",
    phrase: "the number of shares held",
    unit: "shares",
  },
  funds: {
    group: "Your position",
    label: "Funds held",
    phrase: "the number of funds held",
    unit: "funds",
  },
  quietQuarters: {
    group: "Your position",
    label: "Quarters since the pot was used",
    phrase: "the quarters since the pot was last used",
    unit: "quarters",
  },
  pausedMonths: {
    group: "Your position",
    label: "Months buying has been paused",
    phrase: "the months buying has been paused",
    unit: "months",
  },
};

export const filled = (v: string) => v.trim() !== "" && Number.isFinite(Number(v));
export const wholeShares = (v: string) => /^\d+$/.test(v.trim()) && Number(v) > 0;
export const positive = (v: string | undefined) => filled(v ?? "") && Number(v) > 0;

// What a card does (cards from before there were other actions only buy or sell shares), and
// whether it has all it needs: each condition's figure, and its action's.
export const actionOf = (r: Rule): Action => r.action ?? r.side;
export const conditionDone = (c: Condition) =>
  METRICS[c.metric].unit === "event" || (filled(c.value) && (!c.lasting?.trim() || positive(c.lasting)));
export function actionDone(r: Rule) {
  const a = actionOf(r);
  if (a === "buy" || a === "sell") return wholeShares(r.shares);
  if (a === "buyAmount" || a === "pause") return positive(r.amount);
  if (a === "spread") return wholeShares(r.amount ?? "");
  if (a === "move" || a === "split")
    return positive(r.amount) && Number(r.amount) <= 100 && !!r.target?.trim();
  return true;
}
export const complete = (r: Rule) => r.conditions.every(conditionDone) && actionDone(r);

// The plan's figures as numbers, or null where left empty.
export const num = (v: string | undefined) => (filled(v ?? "") ? Number(v) : null);

// The plan a deck starts with: nothing set, dividends reinvested.
export const EMPTY_PLAN: Plan = {
  monthlyMin: "",
  monthlyMax: "",
  reserve: "",
  pot: "",
  dividends: "reinvest",
  buildYears: "",
  averagesFrom: "",
  averagesYears: "",
  noDebt: false,
};

// Where the decks are kept in this browser, with the one open and the card edited in each.

// How a condition reads in words ("today's move is under −3%"), and a figure of a measure.
export function valueText(metric: Metric, value: string) {
  const n = Number(value);
  const unit = METRICS[metric].unit;
  if (unit === "$")
    return `$${n.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (unit === "shares") return `${n.toLocaleString("en-CA")} ${n === 1 ? "share" : "shares"}`;
  if (unit === "funds" || unit === "quarters" || unit === "months")
    return `${n.toLocaleString("en-CA")} ${n === 1 ? unit.slice(0, -1) : unit}`;
  if (unit === "pts") return `${n.toLocaleString("en-CA", { maximumFractionDigits: 2 }).replace("-", "−")} points`;
  return `${n.toLocaleString("en-CA", { maximumFractionDigits: 2 }).replace("-", "−")}%`;
}

export const OP_TEXT: Record<Op, string> = { above: "over", below: "under", atLeast: "at least", atMost: "at most" };

// What each measure is called in a card's words: short, as one would say it.
export const SUBJECT: Record<Metric, string> = {
  price: "the price",
  dayChange: "today's move",
  weekChange: "the 5-day move",
  monthChange: "the 1-month move",
  yearChange: "the 1-year move",
  vsAvg50: "the price vs its 50-day average",
  vsAvg200: "the price vs its 200-day average",
  fromHigh: "the price vs its 52-week high",
  fromLow: "the price vs its 52-week low",
  yieldVsAvg: "the dividend yield vs usual",
  dividendChange: "the dividend vs a year ago",
  spreadVsAvg: "the yield's lead over bonds vs usual",
  cadVsAvg: "the Canadian dollar vs usual",
  navDiscount: "the discount to its holdings' value",
  feeChange: "the fund's fee change",
  policyChange: "a new tax or limit on foreign holdings",
  gain: "your gain",
  held: "shares held",
  funds: "funds held",
  quietQuarters: "quarters since the pot was used",
  pausedMonths: "months buying has been paused",
};

// Counts read better said their own way ("the pot hasn't been used for at least 4 quarters").
const COUNT_OP: Record<Op, string> = { above: "more than", below: "fewer than", atLeast: "at least", atMost: "at most" };
const COUNTS: Partial<Record<Metric, (count: string) => string>> = {
  quietQuarters: (n) => `the pot hasn't been used for ${n} quarters`,
  pausedMonths: (n) => `buying has been paused for ${n} months`,
  funds: (n) => `you hold ${n} funds`,
  held: (n) => `you hold ${n} shares`,
};

export function conditionText(c: Condition) {
  const info = METRICS[c.metric];
  if (info.unit === "event") return SUBJECT[c.metric];
  const count = COUNTS[c.metric];
  if (count) return count(`${COUNT_OP[c.op]} ${Number(c.value).toLocaleString("en-CA")}`);
  const n = Number(c.lasting);
  const lasting =
    info.span && positive(c.lasting)
      ? ` for ${n} ${n === 1 ? info.span.slice(0, -1) : info.span} in a row`
      : "";
  return `${SUBJECT[c.metric]} is ${OP_TEXT[c.op]} ${valueText(c.metric, c.value)}${lasting}`;
}

// How a rule's shares are said of what the strategy applies to; a sum of money.
const ofWhat = (s: Strategy) => (s.scope === "single" ? (s.symbol ? ` of ${s.symbol}` : "") : " of it");
const dollars = (n: number) => `$${n.toLocaleString("en-CA", { maximumFractionDigits: 2 })}`;

// What a card does, in words.
export function actionText(rule: Rule, s: Strategy) {
  const n = Number(rule.shares);
  const amount = Number(rule.amount);
  const what = s.scope === "single" && s.symbol ? s.symbol : "it";
  switch (actionOf(rule)) {
    case "buy":
    case "sell":
      return `${actionOf(rule)} ${n.toLocaleString("en-CA")} ${n === 1 ? "share" : "shares"}${ofWhat(s)}`;
    case "buyAmount":
      return `buy ${dollars(amount)}${ofWhat(s)}`;
    case "buyMonthly":
      return `buy ${what} with this month's money`;
    case "buyPot":
      return `buy ${what} with the pot`;
    case "spread":
      return `spread the money across the top ${amount} ${amount === 1 ? "fund" : "funds"}, evenly`;
    case "move":
      return amount >= 100
        ? `move all of ${what} to ${rule.target?.trim()}`
        : `move ${amount}% of ${what} to ${rule.target?.trim()}`;
    case "split":
      return `send ${amount}% of new money to ${rule.target?.trim()}`;
    case "pause":
      return `pause buying for ${amount} ${amount === 1 ? "month" : "months"}`;
    case "stop":
      return "stop buying";
  }
}

export const STORE = "canetf-strategy-decks";
export type Saved = { decks: Strategy[]; open: number; editing: Record<number, number> };

// A deck kept from before decks had their own design, given the one the account page chose for
// every deck (read from this browser, so only once the page is up).
export const withBack = (d: Strategy): Strategy => (isDeckBack(d.back) ? d : { ...d, back: oldDeckBack() });

// The ETF sample: the deck every shelf starts with, kept first and never deleted. For now it is
// empty: no cards (not even a target) and no plan. Its id is its own (below zero, where
// the decks made on the page never go). A shelf with an older one (SAMPLE_VERSION) has it replaced
// as it is read.
export const SAMPLE_ID = -1;
const SAMPLE_VERSION = "4";
const SAMPLE_KEY = "canetf-strategy-sample";
const OLD_EXAMPLES = ["Tech dip buyer", "New grad dividends"];
export const etfSample = (): Strategy => ({
  id: SAMPLE_ID,
  name: "ETF SAMPLE",
  sample: true,
  scope: "etfs",
  sector: "Technology",
  symbol: "",
  palette: "green",
  back: "classic",
  plan: { ...EMPTY_PLAN },
  rules: [],
});
// The decks with the ETF sample first (its kept form, unless older than this one's), the old
// examples taken off.
export function withSample(decks: Strategy[], current = sampleCurrent()) {
  const kept = decks.find((d) => d.sample);
  const rest = decks.filter((d) => !d.sample && !OLD_EXAMPLES.includes(d.name));
  return [kept && current ? kept : etfSample(), ...rest];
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

// The decks kept in this browser (the ETF sample, at least).
export function loadDecks(): Strategy[] {
  try {
    const kept = JSON.parse(localStorage.getItem(STORE) ?? "null") as Saved | null;
    return withSample((kept?.decks ?? []).map(withBack));
  } catch {
    return [etfSample()];
  }
}
