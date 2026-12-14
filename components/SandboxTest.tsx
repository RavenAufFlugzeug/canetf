"use client";

import { Fragment, useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import {
  getSandboxEtfHoldingKinds,
  getSandboxSetHistory,
  getSandboxSetPrices,
  revealSandboxSet,
} from "@/app/actions/sandbox";
import DiamondLoader from "@/components/DiamondLoader";
import BadgeInfo from "@/components/BadgeInfo";
import { NAICS_GROUPS } from "@/lib/naics";
import EtfHoldings from "@/components/EtfHoldings";
import { Flag, Place } from "@/components/FlagPair";
import FoldButton from "@/components/FoldButton";
import DeckPile, { cardColor, deckBack, deckColor } from "@/components/DeckPile";
import { DeckDesign } from "@/components/DeckBack";
import { DEFAULT_BACK } from "@/lib/deckBack";
import { CARD_H, CARD_W, RuleCardFace } from "@/components/StrategyBuilder";
import SlideTabs from "@/components/SlideTabs";
import HoldingsDeck from "@/components/HoldingsDeck";
import KindMark from "@/components/KindMark";
import PickBoard, { FilterMenu, type MenuOption } from "@/components/PickBoard";
import ResultChart from "@/components/ResultChart";
import {
  type Figures,
  amountText,
  countText as figureCount,
  dayText as figureDay,
} from "@/components/PickCards";
import { AliasName, useAliases } from "@/components/SandboxAliases";
import { markTestUnderway, useStage } from "@/components/SandboxStage";
import SandboxChart, { type Range as ChartRange } from "@/components/SandboxChart";
import { EaseHeight, useSandboxSwap } from "@/components/SandboxSwap";
import StartMark from "@/components/StartMark";
import {
  BuyMark,
  ChipMark,
  DayMark,
  DividendMark,
  ExitMark,
  FinishMark,
  MonthMark,
  MoonMark,
  ReportMark,
  RetryMark,
  SellMark,
  WarnMark,
  WeekMark,
} from "@/components/TestMarks";
import TradeLog, { type LoggedTrade } from "@/components/TradeLog";
import Tween from "@/components/Tween";
import { currencyName, usedIn } from "@/lib/fx";
import { moneyFormatter, rateDecimals } from "@/lib/money";
import { POPUP_OUT_MS } from "@/lib/popup";
import Popup from "@/components/Popup";
import StrategyReport, { ReportList } from "@/components/StrategyReport";
import { naicsCode, usesCards, type RunReport } from "@/lib/cardRun";
import { addedBy, MONTH_DAYS, monthlyAmounts, newSeed, sandboxHref, saveLastSet, type Choices, type Monthly } from "@/lib/sandbox";
import { tradingSpan } from "@/lib/tradingTime";
import { actionText, conditionText, loadDecks, SAMPLE_ID, type Rule, type Strategy } from "@/lib/strategy";
import {
  type Note,
  type Why,
  addMoney,
  decide,
  nextCheck,
  nothingToTrade,
  runnable,
  startRun,
  unfinished,
  type Order,
  type RunPick,
  type RunState,
} from "@/lib/strategyRun";
import { dateOf, dateText, useSandboxOpen } from "@/components/SandboxOpen";
import {
  button as buttonLook,
  field,
  LABEL,
  PANEL_TITLE,
  FOCUS_RING,
  SECTION_TITLE,
  TAG,
  TAG_SHAPE,
} from "@/lib/ui";
import { FADE_MS } from "@/lib/motion";

// The Sandbox's trading test, over a set of companies and ETFs (`picks`, named by their kind,
// not their names) all trading through the same stretch of time. Starting with `amount`
// dollars, the player sees Day 1's closing prices, buys or sells whole shares of any of them
// at those prices, then moves on a day, a week (5 trading days) or a month (21) at a time to
// Day `days`, seeing how the account does and a chart of whichever pick is chosen, and is
// rated at the end on the account's value. Prices count as dollars as they are (no exchange
// rate). Each day's prices are fetched only when that day comes, so the days ahead aren't in
// the page. Moving on is smooth: the day, the prices and what the account is worth count to
// their new figures (Tween) as the chart's new days slide in (SandboxChart). The picks sit in a
// grid (their prices, the day's change and the shares held); choosing one shows its chart and
// its order tickets, one to buy and one to sell (OrderTicket), one in use at a time (clicking
// the other switches, each keeping its number until the test moves on): a number of shares,
// typed in or stepped up and down by 1 or 10, its estimated cost or proceeds and where the
// cash and the position would end up shown as it changes (MoneyTiles); then reviewed and
// confirmed (ConfirmTrade), which places the order, for good: once made, a badge floats up
// from the position, the figures count to their new values, the trade slides into the log
// and a mark pops up on the chart where it was made.
// A pick: its symbol, its name ("TechCompany (1)": the player may give it an alias), the
// trading day its test starts on, for its card in the holdings deck its kind and its sector's
// colour and ink, and its general figures today (for a company; null for a fund).
type Pick = {
  symbol: string;
  name: string;
  from: string;
  kind: string;
  color: string;
  ink: string;
  mark: string; // its kind's mark's colour, on its colour
  line: string; // its industry and place
  industry: string | null;
  place: string | null; // where it is based
  country: string | null; // that country, for its flag
  note: string | null; // for a fund, what it holds in a few words
  about: string | null; // what it does, its name hidden
  sector: string | null; // its NAICS group's name
  currency: string | null; // what it trades in
  figures: Figures;
  // In a custom set, one not listed yet on Day 1: how many days pass before its first (its
  // `from`); until then it can't be traded, and its chart starts there. 0 for any other.
  offset: number;
};
type Side = "Bought" | "Sold";
// A trade: its price per share in the currency the pick trades in, and `rate`, how many
// Canadian dollars one unit of that currency was worth that day (1 for CAD): the cash moved
// is shares × price × rate.
type Trade = {
  symbol: string;
  name: string;
  day: number;
  side: Side;
  shares: number;
  price: number;
  rate: number;
  // Made by the strategy (else by the player), and why.
  auto?: boolean;
  why?: Why;
};
// The cash, by currency: CAD to begin with, and any other a share was sold for or bought with,
// or exchanged into.
type Wallet = Record<string, number>;
// A currency exchange: on Day `day`, `paid` of `from` for `got` of `to` (`auto`: made to pay for
// a share in that currency, when the cash in it fell short).
type Exchange = { day: number; from: string; to: string; paid: number; got: number; auto: boolean };
// A purchase's payment: its cost in the share's currency, how much of that comes from the cash
// already held in it, and the rest, exchanged from CAD (`short` in that currency, for `cadPaid`).
type Payment = { cost: number; fromHeld: number; short: number; cadPaid: number };
// A trade waiting to be confirmed.
type Ask = { symbol: string; name: string; side: Side; shares: number };
// What is held of a pick: how many shares, and what they cost in Canadian dollars (for their
// average price; a sale takes its shares out at that average).
type Holding = { shares: number; cost: number };
// A cash dividend received: on Day `day` (its ex-dividend date), for the `shares` of `symbol`
// held at the close of the day before, `perShare` each in the pick's currency (paid into the
// cash in that currency); `rate`, that currency's CAD rate that day (1 for CAD).
type Payout = { symbol: string; day: number; shares: number; perShare: number; rate: number };
// A payout's cash, in the pick's currency (to the cent) and in CAD at its day's rate.
const payoutAmount = (x: Payout) => cents(x.shares * x.perShare);
const payoutCad = (x: Payout) => cents(x.shares * x.perShare * x.rate);
// What happened over the days just passed, summed up once they have come in: from Day `from` to
// Day `to`, the account's value on each of those days (at the shares held throughout), how
// each pick moved, and how each position did; with each pick's new closes and which of
// those days (by number) begin a new year, to bring in once it is seen.
type Recap = {
  from: number;
  to: number;
  values: number[];
  // The monthly contributions added over the days (in the values, but not a gain): in all, and
  // by each day of `values`, counted from `from` (so the little chart can leave them out).
  added?: number;
  contrib?: number[];
  // What a strategy did over the days (each with why, where it says).
  actions?: StrategyAct[];
  // Come up while a strategy trades: it goes by itself after a while, with no Continue.
  timed?: boolean;
  // Each pick held: its shares, how its worth in CAD moved over the days (its price and its
  // currency's rate together), and what that made or lost.
  // `pricePct`: its price's change alone; `pct`: its worth in CAD (the same for a CAD pick).
  positions: {
    symbol: string;
    name: string;
    shares: number;
    foreign: boolean;
    // Its currency, and its price where it trades at the start and the end of the days.
    currency: string;
    startPrice: number;
    endPrice: number;
    pricePct: number;
    pct: number;
    gain: number;
  }[];
  days: Record<string, { closes: number[]; rates: number[]; yearStarts: number[]; dividends: number[] }>;
  // The cash dividends the shares held earned over the days (each on its ex-dividend date).
  payouts: (Payout & { name: string; currency: string })[];
};

// Something a strategy did on a day, with why (lib/strategyRun.ts).
type StrategyAct = Note & { day: number };

// How often a strategy's summary comes up while it trades: after each move, or once a week or a
// month of trading days has passed (in which case it sums up the moves since).
type SummaryEvery = "day" | "week" | "month";
const SUMMARY_DAYS: Record<SummaryEvery, number> = {
  day: 1,
  week: 5,
  month: 21,
};
const SUMMARY_OPTIONS = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
] as const;

// Recaps one after another as one: the days end to end, the money added and dividends together,
// and each holding's moves compounded, what it made added up (its shares as last held).
function mergeRecaps(a: Recap, b: Recap): Recap {
  const added = a.added ?? 0;
  const positions = [...a.positions];
  for (const q of b.positions) {
    const i = positions.findIndex((p) => p.symbol === q.symbol);
    if (i < 0) positions.push(q);
    else {
      const p = positions[i];
      positions[i] = {
        ...q,
        startPrice: p.startPrice,
        pricePct: ((1 + p.pricePct / 100) * (1 + q.pricePct / 100) - 1) * 100,
        pct: ((1 + p.pct / 100) * (1 + q.pct / 100) - 1) * 100,
        gain: cents(p.gain + q.gain),
      };
    }
  }
  return {
    from: a.from,
    to: b.to,
    values: [...a.values, ...b.values.slice(1)],
    added: added + (b.added ?? 0),
    contrib: [
      ...(a.contrib ?? a.values.map(() => 0)),
      ...(b.contrib ?? b.values.map(() => 0)).slice(1).map((c) => c + added),
    ],
    positions,
    days: b.days,
    payouts: [...a.payouts, ...b.payouts],
  };
}

// How long a strategy's summary stays up before it goes by itself.
const TIMED_RECAP_MS = 5000;

// How long a recap takes to fade away (.recap-out in globals.css).
const RECAP_OUT_MS = POPUP_OUT_MS;
// How long a strategy considers each day before it decides.
const THINK_MS = 4000;
// The walk through new days: how long the test takes to fade out; how long the page then takes
// to move up to its top, unseen; how long the days passed show on their own; how long the test
// takes to fade back in, on the new day; how long the page takes to glide to a holding's chart,
// and how long after that its new days slide in again; how long it stays after; and how long
// the walk's guide takes to go.
const TOUR_FADE_MS = FADE_MS;
const TOUR_UP_MS = 650;
const TOUR_DAY_MS = 1700;
const TOUR_IN_MS = FADE_MS;
const TOUR_GLIDE_MS = 1100;
const TOUR_REPLAY_MS = 450;
const TOUR_HOLD_MS = 2600;
const TOUR_OUT_MS = FADE_MS;
// How long the page takes to glide to the holdings after a purchase, before it is dealt in.
const HAND_GLIDE_MS = 1100;
// How long passed, for a recap's heading: "A day passes", "A week passes", "3 days pass".
function passedText(n: number) {
  const { text } = tradingSpan(n);
  return text.startsWith("1 ") ? `A ${text.slice(2)} passes` : `${text} pass`;
}

// How a test went, by its return: a gain or loss of 10% or more, average within 5%, and
// above or below average in between.
// Each grade's colours: S+ holographic on dark (pastels flowing like water), S a bright gold, A
// purple, B deep blue, C green, F red (`text` for the letter on white, `fill` for the grade
// earned, filled in on the scale). By the whole grade, else its letter.
const GRADE_LOOK: Record<string, { text: string; fill: string }> = {
  "S+": { text: "grade-holo", fill: "grade-holo-fill text-white" },
  S: { text: "text-[#f5a00b]", fill: "bg-[#f5a00b] text-white shadow-amber-900/25" },
  A: { text: "text-violet-700", fill: "bg-violet-700 text-white shadow-violet-900/20" },
  B: { text: "text-blue-900", fill: "bg-blue-900 text-white shadow-blue-950/20" },
  C: { text: "text-green-700", fill: "bg-green-700 text-white shadow-green-900/20" },
  F: { text: "text-red-600", fill: "bg-red-600 text-white shadow-red-900/20" },
};
// A grade's letter in its colours; an S+ with sparkles twinkling round it, one after another.
function GradeLetter({ grade, className }: { grade: string; className: string }) {
  if (grade !== "S+") return <span className={`font-bold leading-none ${className}`}>{grade}</span>;
  return (
    <span className="relative inline-block">
      <span className={`font-bold leading-none ${className}`}>{grade}</span>
      {[
        { left: "-30%", top: "-25%", size: "0.5em", delay: "0s" },
        { left: "95%", top: "-35%", size: "0.38em", delay: "0.9s" },
        { left: "88%", top: "70%", size: "0.32em", delay: "1.8s" },
      ].map((p, i) => (
        <svg
          key={i}
          aria-hidden
          viewBox="0 0 10 10"
          className="grade-sparkle pointer-events-none absolute"
          style={{ left: p.left, top: p.top, width: p.size, height: p.size, animationDelay: p.delay }}
        >
          <path d="M5 0c.4 2.6 2 4.4 5 5-3 .6-4.6 2.4-5 5-.4-2.6-2-4.4-5-5 3-.6 4.6-2.4 5-5Z" fill="#fff" />
        </svg>
      ))}
    </span>
  );
}

const lookOf = (grade: string) => GRADE_LOOK[grade] ?? GRADE_LOOK[grade[0]] ?? GRADE_LOOK.C;

// The test's grade, as a teacher would mark it, by how much the account's value changed:
// S+ for more than doubling it (over 100%), S for 25% or more, A for 10% or more, A− for 5% or more, B+ for up to 5% (or no change),
// B for a loss of up to 5%, B− up to 10%, C up to 25%, and F for more than that.
const GRADES: { min: number; grade: string; label: string; note: string; range: string }[] = [
  {
    min: 100.000001,
    grade: "S+",
    label: "Exceptional",
    note: "You more than doubled your money.",
    range: "over +100%",
  },
  {
    min: 25,
    grade: "S",
    label: "Exceptional",
    note: "You grew your money by 25% or more.",
    range: "+25% to +100%",
  },
  {
    min: 10,
    grade: "A",
    label: "Excellent",
    note: "You grew your money by 10% or more.",
    range: "+10% to +25%",
  },
  { min: 5, grade: "A−", label: "Excellent", note: "Up between 5% and 10%.", range: "+5% to +10%" },
  {
    min: 0,
    grade: "B+",
    label: "Good",
    note: "Up to 5% better than where you started, or level.",
    range: "0 to +5%",
  },
  { min: -5, grade: "B", label: "Good", note: "Down by less than 5%.", range: "0 to −5%" },
  { min: -10, grade: "B−", label: "Good", note: "Down between 5% and 10%.", range: "−5% to −10%" },
  { min: -25, grade: "C", label: "Satisfactory", note: "Down between 10% and 25%.", range: "−10% to −25%" },
  {
    min: -Infinity,
    grade: "F",
    label: "Needs improvement",
    note: "You lost more than 25% of your money.",
    range: "below −25%",
  },
];

function verdict(pct: number) {
  const g = GRADES.find((x) => pct >= x.min - 1e-9) ?? GRADES[GRADES.length - 1];
  return { ...g, tone: pct > 0 ? "text-green-700" : pct < 0 ? "text-red-600" : "text-slate-900" };
}

// A day written out: "Mar 4, 2019".
const longDay = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });
const cents = (x: number) => Math.round(x * 100) / 100;
// `x` with its sign; `x` is already rounded as shown, so a "0.00" never reads "−0.00".
const signed = (x: number, text: string) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${text}`;
const pctText = (x: number) => {
  const shown = Number(x.toFixed(2));
  return signed(shown, `${Math.abs(shown).toFixed(2)}%`);
};
const tone = (x: number) => (x > 0 ? "text-green-700" : x < 0 ? "text-red-600" : "text-slate-500");
const moneyText = (x: number) => money.format(x);
// A price in the currency a pick trades in, with that currency's decimals (none for yen),
// its code beside it: "182.40 USD"; for CAD, as other money is.
const nativeText = (x: number, currency: string | null) => {
  if (!currency || currency === "CAD") return money.format(x);
  const { decimals } = moneyFormatter(currency);
  return `${x.toLocaleString("en-CA", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} ${currency}`;
};
// A price's figure alone, with its currency's decimals (its code is shown beside it).
const plainText = (x: number, currency: string | null) => {
  const { decimals } = moneyFormatter(currency);
  return x.toLocaleString("en-CA", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
};
// An exchange rate as written beside a price: "1 USD = $1.3986".
const rateText = (rate: number, currency: string | null) =>
  `1 ${currency} = ${moneyFormatter("CAD", rateDecimals(rate)).format(rate)}`;
const changeText = (x: number) => signed(cents(x), money.format(Math.abs(cents(x))));
const dayText = (x: number) => String(Math.round(x));
const countText = (x: number) => Math.round(x).toLocaleString("en-CA");
const sharesWord = (n: number) => (n === 1 ? "share" : "shares");

// The site's buttons (lib/ui.ts); one that can't be used shows the warning cursor
// (.warn-cursor in globals.css).
const DARK = `${buttonLook("primary")} warn-cursor`;
const LIGHT = `${buttonLook("secondary")} warn-cursor`;
const LEAVE = `${buttonLook("leave")} warn-cursor`;
const DONE = buttonLook("done");
// The test's main actions (buying and selling, moving on, finishing), each with its mark
// (TestMarks), which comes alive when the button is pointed at.
const ACTION = "group";
// The start button: dark, with its play mark. Pointed at, it lifts a little and the mark
// springs forwards, ready to go; clicked, the mark launches (shooting forwards out of
// sight) as a ripple spreads from where it was clicked, then the loading mark shows until
// Day 1 is in (see begin).
const START = `group relative overflow-hidden ${buttonLook("primary")}`;
// How long the play mark takes to launch (.start-mark-launch in globals.css).
const LAUNCH_MS = 380;
// Starting the test is unhurried: the loading mark shows for at least START_WAIT_MS from
// the click, then the start panel fades away over LEAVE_MS; the trading panel takes its place
// out of sight as the page settles on it, then fades in, its parts rising in one by one.
const START_WAIT_MS = 1100;
const LEAVE_MS = FADE_MS;
// How long the shown pick's parts take to fade out when another is chosen (.pick-swap-out).
const SWAP_OUT_MS = FADE_MS;
const GROW_MS = 750;
const pause = (ms: number) => new Promise((done) => window.setTimeout(done, ms));

// One part of the trading panel rising in, `i` parts after the first, as the test starts.
const enter = (i: number) => ({
  className: "rise-in",
  style: { animationDelay: `${200 + i * 160}ms` },
});

// The same, further apart: the results coming in once the test has faded away.
const enterSlow = (i: number) => ({
  className: "rise-in",
  style: { animationDelay: `${500 + i * 280}ms` },
});

const NO_ORDERS: Record<Side, string> = { Bought: "", Sold: "" };
const sizeOf = (text: string) => {
  const n = Number(text);
  return Number.isInteger(n) && n > 0 ? n : 0;
};

export default function SandboxTest({
  picks,
  days,
  amount,
  monthly = 0,
  setKey,
  choices,
  signedIn,
}: {
  picks: Pick[];
  days: number;
  amount: number;
  // What is added to the cash (in CAD) at the end of each month (21 trading days), if anything:
  // a set amount, or a random one each month.
  monthly?: Monthly;
  // The key of the Sandbox's area this test is in (the set's: see SandboxSwap), and the
  // choices it was made with, for trying again (a new set) or leaving (no set).
  setKey: string;
  choices: Choices;
  // Signed out, only the ETF sample can be brought in.
  signedIn: boolean;
}) {
  const { change } = useSandboxSwap();
  // Whether the test is under way, for the set-up above to fold away (SetupArea); said as it
  // starts, as it is left, and when this test goes (a new set, a new amount).
  const { setTesting } = useStage();
  useEffect(() => () => setTesting(false), [setTesting]);
  const [status, setStatus] = useState<"ready" | "trading" | "done">("ready");
  // Whether the card asking to leave the test early is up, and whether it is going away.
  const [quitting, setQuitting] = useState(false);
  // Whether the card congratulating the player on finishing is up, and whether it is going.
  const [finishing, setFinishing] = useState(false);
  const [finishLeaving, setFinishLeaving] = useState(false);
  const [quitLeaving, setQuitLeaving] = useState(false);
  const panelTop = useRef<HTMLDivElement>(null);
  // The pick shown (its name, figures and chart), to glide to when a card drawn is viewed.
  const shownTop = useRef<HTMLDivElement>(null);
  // Each pick's closes so far, Day 1 first (today is the last); its closes before Day 1, for
  // the chart to look back on; and where each year begins among them all (by index), for
  // the chart's YTD range.
  const [prices, setPrices] = useState<Record<string, number[]>>({});
  // Each pick's rate to Canadian dollars on each of those days (1 for CAD): the cash is in
  // CAD, so a price in another currency is paid and valued at that day's rate.
  const [rates, setRates] = useState<Record<string, number[]>>({});
  const [history, setHistory] = useState<Record<string, number[]>>({});
  const [yearStarts, setYearStarts] = useState<Record<string, number[]>>({});
  // For each pick in another currency than CAD, its CAD rate on the days before Day 1 (from the
  // first the rate has) and where years begin among them, for the chart of its rate.
  const [rateHistory, setRateHistory] = useState<Record<string, { rates: number[]; yearStarts: number[] }>>(
    {},
  );
  // The range and scope the charts show, shared by a pick's price chart and its rate's, so the
  // two always cover the same days.
  const [chartRange, setChartRange] = useState<ChartRange>("1M");
  const [chartScope, setChartScope] = useState<"all" | "test">("all");
  // The cash, by currency (CAD to begin with), and the exchanges made, by hand or to pay.
  const [wallet, setWallet] = useState<Wallet>({ CAD: amount });
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  // A note on what was done with the cash (an exchange made to pay for shares, a sale kept in
  // its currency), keyed so each comes in anew; it goes by itself after a while.
  const [moneyNote, setMoneyNote] = useState<{ key: number; text: string; dividend?: boolean } | null>(null);
  useEffect(() => {
    if (!moneyNote) return;
    const gone = window.setTimeout(() => setMoneyNote(null), 7000);
    return () => window.clearTimeout(gone);
  }, [moneyNote]);
  const [holdings, setHoldings] = useState<Record<string, Holding>>({});
  // The pick shown (its chart and its order tickets).
  const [selected, setSelected] = useState(picks[0].symbol);
  // Which way the last change of pick went (1: to a later pick, -1: an earlier one), for the
  // pick's parts to slide in from that side.
  const [swapDir, setSwapDir] = useState(1);
  // The pick being changed to while the shown one's parts fade out, before it is shown.
  const [swapTo, setSwapTo] = useState<string | null>(null);
  const swapTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(swapTimer.current), []);
  // Whether the chosen pick's general info is open (folded to begin with; it can be opened).
  const [infoOpen, setInfoOpen] = useState(false);
  // How many times it has been opened, so what plays as it opens (an ETF's map) plays each time.
  const [infoOpenings, setInfoOpenings] = useState(0);
  // A trade asked for and waiting to be confirmed, and whether its card is going away.
  const [ask, setAsk] = useState<Ask | null>(null);
  const [askLeaving, setAskLeaving] = useState(false);
  // How many errors there have been, so each one comes in anew.
  const [errors, setErrors] = useState(0);
  // Each pick's two order tickets' numbers of shares, as typed (or stepped), kept until the
  // test moves on; the ticket in use (clicking the other switches to it); and the tickets'
  // boxes, which give a little bump when stepped so the change is seen.
  const [orders, setOrders] = useState<Record<string, Record<Side, string>>>({});
  const [working, setWorking] = useState<Side>("Bought");
  const boxes = { Bought: useRef<HTMLInputElement>(null), Sold: useRef<HTMLInputElement>(null) };
  // What the account was worth on the day moved on from (Day 0: the start), for the change since.
  const [before, setBefore] = useState({ day: 0, value: amount });
  const [trades, setTrades] = useState<Trade[]>([]);
  // The cash dividends received, and everything for the trade record in the order it happened
  // (trades and dividends together).
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [ledger, setLedger] = useState<LoggedTrade[]>([]);
  // Each pick's cash dividend per share on each day before Day 1 and since (else 0), for a
  // strategy's yields.
  const [divHistory, setDivHistory] = useState<Record<string, number[]>>({});
  const [divs, setDivs] = useState<Record<string, number[]>>({});
  // A strategy from the Strategies page (lib/strategy.ts, read once the page is up): the one
  // chosen to bring in (none: the player trades), whether it is on (deciding each day, then
  // moving on) or the player has taken over, what it keeps from day to day (and up to which day
  // it has counted the money come in), the day it last decided, and what it did then.
  const [decks, setDecks] = useState<Strategy[]>([]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setDecks(loadDecks(signedIn)));
    return () => cancelAnimationFrame(frame);
  }, [signedIn]);
  // (The ETF sample, the default strategy, chosen to start with.)
  const [strategyId, setStrategyId] = useState<number | null>(SAMPLE_ID);
  // What each ETF in the test holds (for a deck of cards' target), and the strategy's reports so
  // far (as its starting and frequency cards ask), the one open if any; whether the starting
  // report has been shown, as the test starts.
  const [etfKinds, setEtfKinds] = useState<Record<string, "credit" | "funds" | "companies" | null>>({});
  const [reports, setReports] = useState<RunReport[]>([]);
  const [openReport, setOpenReport] = useState<number | null>(null);
  const startShown = useRef(false);
  const [auto, setAuto] = useState(false);
  const [run, setRun] = useState<{ state: RunState; seen: number; paid: number } | null>(null);
  const [decidedDay, setDecidedDay] = useState(0);
  const [decision, setDecision] = useState<{
    day: number;
    notes: Note[];
    key: string;
  } | null>(null);
  // How often its summary comes up; the days moved on since the last one (summed up), and what
  // it did over them.
  const [summaryEvery, setSummaryEvery] = useState<SummaryEvery>("day");
  const pendingRecap = useRef<Recap | null>(null);
  const [periodActs, setPeriodActs] = useState<StrategyAct[]>([]);
  // A full backtest: the strategy runs on to the last day at once (no pauses, no summaries),
  // and the test finishes. The days left are loaded once, from Day `from` on, and taken from
  // there as it goes.
  const [rushing, setRushing] = useState(false);
  const rushDays = useRef<{ from: number; days: Recap["days"] } | null>(null);
  // The strategy's trade opened among the results' actions, to show why it was made.
  const [openTrade, setOpenTrade] = useState<number | null>(null);
  const strategy = decks.find((d) => d.id === strategyId) ?? null;
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // The start button's ripple (where it was clicked, keyed so each click starts a new one),
  // and whether its play mark is launching.
  const [ripple, setRipple] = useState<{ x: number; y: number; size: number; key: number } | null>(null);
  const [launching, setLaunching] = useState(false);
  // Whether the start panel's contents are fading away, the test about to start.
  const [leaving, setLeaving] = useState(false);
  // The days just loaded, summed up before they come in, and whether that summary is fading.
  const [recap, setRecap] = useState<Recap | null>(null);
  const [recapLeaving, setRecapLeaving] = useState(false);
  // The last recap shown, to see again.
  const [lastRecap, setLastRecap] = useState<Recap | null>(null);
  const openRecap = (r: Recap) => {
    setRecap(r);
    setLastRecap(r);
  };
  // The walk through days just come in: the test fading out ("out"), the days passed shown on
  // their own ("day"), the test fading back in on the new day ("in"), then each holding's chart
  // in turn ("walk", `at` its place among the recap's positions), before the recap sums them up.
  // Whether the test is fading away (finished, for the results to come in; or left), and
  // whether the trading panel, just started, is waiting out of sight to fade in.
  const [ending, setEnding] = useState(false);
  const [arriving, setArriving] = useState(false);
  const [tour, setTour] = useState<{
    recap: Recap;
    stage: "out" | "day" | "in" | "walk";
    at: number;
    leaving: boolean;
  } | null>(null);
  // Each holding's chart's new days sliding in again, as the walk comes to it.
  const [replay, setReplay] = useState({ key: 0, days: 0, hold: false });
  const chartTop = useRef<HTMLDivElement>(null);
  // The holdings, for the page to glide to as shares bought are dealt in.
  const handTop = useRef<HTMLDivElement>(null);
  const tourTimer = useRef<number | undefined>(undefined);
  // The pick shown or on its way, for the walk's timers (which outlive the render they began in).
  const showing = useRef("");
  // Whether the walk through new days is under way.
  const walking = useRef(false);
  // Stops the page's glide under way (easeTo), if any.
  const stopEase = useRef(() => {});

  const entries = picks.map(({ symbol, from, offset }) => ({ symbol, from, ...(offset ? { offset } : {}) }));
  // A pick listed late: its days in the test from its first (a list of the test's days, or
  // where years begin among its history's and the test's).
  const offsetOf = (symbol: string) => picks.find((p) => p.symbol === symbol)?.offset ?? 0;
  const ownDays = <T,>(symbol: string, list: T[]) => list.slice(offsetOf(symbol));
  const ownYears = (symbol: string, starts: number[], before: number) => {
    const off = offsetOf(symbol);
    return starts.filter((i) => i < before || i >= before + off).map((i) => (i >= before ? i - off : i));
  };
  // Once the test is over: the stretch of time it ran over, and each pick's real name.
  // The pick opened in the result's table, to see its price over the test (and before).
  const [resultPick, setResultPick] = useState<string | null>(null);
  // Whether the result's scale of grades is open (it starts open; its Fold / Open button folds it).
  const [gradesOpen, setGradesOpen] = useState(true);
  // How many times each pick's chart has been opened, so each opening draws its line in afresh.
  const [openings, setOpenings] = useState<Record<string, number>>({});
  const [reveal, setReveal] = useState<Awaited<ReturnType<typeof revealSandboxSet>>>(null);
  useEffect(() => {
    if (status !== "done") return;
    let live = true;
    revealSandboxSet(entries, days).then((r) => live && setReveal(r));
    return () => {
      live = false;
    };
    // Asked for once, as the test ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);
  // A pick's name, or the alias the player has given it.
  const { aliases } = useAliases();
  const nameOf = (symbol: string) =>
    aliases[symbol] ?? picks.find((p) => p.symbol === symbol)?.name ?? symbol;
  const day = prices[picks[0].symbol]?.length ?? 0;
  // A set chosen by hand hides nothing: each day's date (by the first pick's days), when known.
  const { dates: openDates } = useSandboxOpen();
  const dateOn = (d: number) => {
    const date = dateOf(openDates?.[(picks.find((p) => !p.offset) ?? picks[0]).symbol], d);
    return date ? dateText(date) : null;
  };
  // Being traded right now, for leaving the page to ask first (LeaveGuard); no longer once it
  // is finished or left, or this test goes.
  useEffect(() => {
    markTestUnderway(status === "trading");
    return () => markTestUnderway(false);
  }, [status]);
  // A pick's price today, to the cent, as shown (what its shares are bought and sold at), and
  // the day before's.
  const priceOf = (symbol: string) => cents(prices[symbol]?.[day - 1] ?? 0);
  const lastOf = (symbol: string) => cents(prices[symbol]?.[day - 2] ?? history[symbol]?.at(-1) ?? 0);
  const heldOf = (symbol: string) => holdings[symbol] ?? { shares: 0, cost: 0 };
  // A pick's currency's rate to CAD today, and a share's price today in CAD.
  const rateOf = (symbol: string) => rates[symbol]?.[day - 1] ?? 1;
  const cadOf = (symbol: string) => priceOf(symbol) * rateOf(symbol);
  // Today's change of a share's worth in CAD (its price and its rate together), in percent;
  // null on Day 1.
  const cadMoveOf = (symbol: string) => {
    const then = lastOf(symbol) * (rates[symbol]?.[day - 2] ?? 1);
    return day > 1 && then ? ((cadOf(symbol) - then) / then) * 100 : null;
  };
  const invested = picks.reduce((sum, p) => sum + heldOf(p.symbol).shares * cadOf(p.symbol), 0);
  // The currencies there are: CAD, and each one a pick trades in.
  const currencies = [
    "CAD",
    ...new Set(picks.flatMap((p) => (p.currency && p.currency !== "CAD" ? [p.currency] : []))),
  ];
  const currencyOf = (symbol: string) => picks.find((p) => p.symbol === symbol)?.currency ?? "CAD";
  // A currency's rate to CAD on a test day (by index, from 0), from a pick that trades in it,
  // in `from` (the rates loaded so far, or days just loaded).
  const fxOn = (c: string, k: number, from: Record<string, number[]> = rates) => {
    if (c === "CAD") return 1;
    const by = picks.find((p) => p.currency === c);
    const list = by ? from[by.symbol] : undefined;
    return list?.[k] ?? list?.at(-1) ?? rates[by?.symbol ?? ""]?.at(-1) ?? 1;
  };
  const fxNow = (c: string) => fxOn(c, day - 1);
  // The cash, all of it, in CAD at today's rates.
  const cashCad = Object.entries(wallet).reduce((sum, [c, v]) => sum + v * fxNow(c), 0);
  const value = cents(cashCad + invested);
  // What has been put in by Day `d`: the starting amount, and each month's added at the end of
  // it (so in the cash from the next day on); the return is on all of it.
  // Each month's amount (random ones, the same for this set every time), and whether any comes in.
  const monthlyIn = monthlyAmounts(monthly, Math.ceil(days / MONTH_DAYS), setKey);
  const contributes = monthlyIn.some((m) => m > 0);
  const addedOn = (d: number) => addedBy(monthlyIn, d - 1);
  // The next day after `d` that new money comes in (a month's contribution), or the last day.
  const nextMoneyDay = (d: number) => {
    for (let next = d + 1; next < days; next++) if (addedOn(next) > addedOn(next - 1)) return next;
    return days;
  };
  // The next day the strategy looks: a day its cards (or rules) check, or new money comes in, for a
  // deck of cards (it buys with money come in).
  const nextLook = (deck: Strategy) =>
    Math.min(nextCheck(deck, day, days, run?.state), usesCards(deck) ? nextMoneyDay(day) : days);
  const putIn = amount + addedOn(day);
  const sinceStart = ((value - putIn) / putIn) * 100;

  // The pick shown, and its figures.
  const pick = picks.find((p) => p.symbol === selected) ?? picks[0];
  // Not listed yet today: it can't be traded until it is.
  const unlisted = pick.offset >= day;
  const price = priceOf(pick.symbol);
  const rate = rateOf(pick.symbol);
  const foreign = Boolean(pick.currency && pick.currency !== "CAD");
  // Its price as Search writes it, with its currency's symbol ("US$67.40", "$21.61").
  const priceText = foreign ? moneyFormatter(pick.currency).format : moneyText;
  const { shares } = heldOf(pick.symbol);
  // How `n` shares of `symbol` would be paid for today: from the cash already in its currency,
  // then, for one not in CAD, the rest exchanged from CAD (rounded up to the cent); null when the
  // cash doesn't stretch to it.
  function paymentFor(symbol: string, n: number, w: Wallet = wallet): Payment | null {
    const cur = currencyOf(symbol);
    const cost = cents(n * priceOf(symbol));
    const fromHeld = Math.min(w[cur] ?? 0, cost);
    const short = cents(cost - fromHeld);
    if (cur === "CAD") return short > 0 ? null : { cost, fromHeld, short: 0, cadPaid: 0 };
    const cadPaid = Math.ceil(short * rateOf(symbol) * 100 - 1e-6) / 100;
    return cadPaid <= (w.CAD ?? 0) + 1e-9 ? { cost, fromHeld, short, cadPaid } : null;
  }
  // As many shares as the cash pays for: the cash in the share's currency, and for one not in
  // CAD, the CAD it can be exchanged for too.
  const held = wallet[pick.currency ?? "CAD"] ?? 0;
  const budget = held + (foreign ? (wallet.CAD ?? 0) / rate : 0);
  let affordable = price > 0 ? Math.floor(budget / price) : 0;
  while (affordable > 0 && !paymentFor(pick.symbol, affordable)) affordable--;
  const ticket = orders[pick.symbol] ?? NO_ORDERS;
  const sizes = { Bought: sizeOf(ticket.Bought), Sold: sizeOf(ticket.Sold) };

  function start(event: React.MouseEvent<HTMLButtonElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    // A click from the keyboard has no position: the ripple spreads from the middle.
    const [x, y] = event.detail
      ? [event.clientX - box.left, event.clientY - box.top]
      : [box.width / 2, box.height / 2];
    setRipple({ x, y, size: box.width * 2.2, key: Date.now() });
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setLaunching(true);
      window.setTimeout(() => setLaunching(false), LAUNCH_MS);
    }
    begin();
  }

  // Starts the test: loads every pick's Day 1 price and the history before it, with the
  // loading mark showing for a moment at least, then fades the start panel's contents away
  // and moves on to trading. With reduced motion, it moves on as soon as the prices are in.
  function begin() {
    setError(null);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    startTransition(async () => {
      const [[dayOne, past, kinds]] = await Promise.all([
        Promise.all([
          getSandboxSetPrices(entries, 1, 1),
          getSandboxSetHistory(entries),
          getSandboxEtfHoldingKinds(picks.filter((p) => p.kind === "ETF").map((p) => p.symbol)).catch(() => ({})),
        ]),
        pause(calm ? 0 : START_WAIT_MS),
      ]);
      if (dayOne === null || past === null) {
        setError("Those days' prices couldn't be loaded. Try again.");
        return;
      }
      if (!calm) {
        setLeaving(true);
        await pause(LEAVE_MS);
      }
      const each = <T,>(f: (symbol: string) => T) =>
        Object.fromEntries(picks.map((p) => [p.symbol, f(p.symbol)]));
      setHistory(each((s) => past[s].closes));
      setYearStarts(each((s) => past[s].yearStarts));
      setRateHistory(
        Object.fromEntries(
          picks.flatMap((p) =>
            past[p.symbol].rates
              ? [
                  [
                    p.symbol,
                    { rates: past[p.symbol].rates!, yearStarts: past[p.symbol].rateYearStarts ?? [] },
                  ],
                ]
              : [],
          ),
        ),
      );
      setBefore({ day: 0, value: amount });
      setPrices(each((s) => dayOne[s].closes));
      setDivHistory(each((s) => past[s].dividends));
      setEtfKinds(kinds);
      setReports([]);
      setOpenReport(null);
      startShown.current = false;
      setDivs(each((s) => dayOne[s].dividends));
      // The strategy brought in, if any, waits for the player to let it trade.
      setAuto(false);
      setRun(null);
      setDecidedDay(0);
      setDecision(null);
      pendingRecap.current = null;
      setPeriodActs([]);
      setRushing(false);
      rushDays.current = null;
      setSummaryEvery("day");
      setOpenTrade(null);
      setLastRecap(null);
      setRates(each((s) => dayOne[s].rates));
      setOrders({});
      setStatus("trading");
      // (A custom set, kept to use again.)
      if (choices.custom && choices.symbols?.length && choices.start)
        saveLastSet({ symbols: choices.symbols, start: choices.start, range: choices.range });
      setLeaving(false);
      setTesting(true);
      // The set-up folds away above; the page glides to the test's top as it does, out of
      // sight, and then the test fades in.
      if (!calm) {
        setArriving(true);
        window.setTimeout(() => setArriving(false), GROW_MS + 700);
      }
      toPanelTop();
    });
  }

  // Steps the shown pick's ticket's number of shares: by `by` (never below none), or to `to`.
  // Each step builds on the latest number, so quick clicks all count.
  function step(side: Side, { by, to }: { by?: number; to?: number }) {
    const symbol = pick.symbol;
    setOrders((o) => {
      const now = sizeOf((o[symbol] ?? NO_ORDERS)[side]);
      const next = Math.max(to ?? now + (by ?? 0), 0);
      return { ...o, [symbol]: { ...(o[symbol] ?? NO_ORDERS), [side]: next ? String(next) : "" } };
    });
    setError(null);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      boxes[side].current?.animate(
        [{ transform: "scale(1)" }, { transform: "scale(1.08)" }, { transform: "scale(1)" }],
        { duration: 260, easing: "ease-out" },
      );
    }
  }

  // Moves on to Day `next`, in two beats: the days since are loaded and summed up first (a
  // recap over the panel: how the account went, how the picks moved, and how each position
  // did); then, as it fades, they come in (moveOn), the chart sliding on and the figures
  // counting.
  function goTo(next: number, quiet = false) {
    setError(null);
    startTransition(async () => {
      const loaded = rushing
        ? await rushPrices(day + 1, next)
        : await getSandboxSetPrices(entries, day + 1, next);
      if (loaded === null) {
        setError("Those days' prices couldn't be loaded. Try again.");
        return;
      }
      const steps = next - day;
      const loadedRates = Object.fromEntries(picks.map((p) => [p.symbol, loaded[p.symbol].rates]));
      // The dividends earned: each share held (the holdings stay as they are over the days
      // passed) gets each dividend whose ex-dividend date falls on one of them.
      const paid: Recap["payouts"] = picks.flatMap((p) => {
        const n = heldOf(p.symbol).shares;
        return n
          ? loaded[p.symbol].dividends.flatMap((perShare, j) =>
              perShare > 0
                ? [
                    {
                      symbol: p.symbol,
                      name: nameOf(p.symbol),
                      currency: p.currency ?? "CAD",
                      day: day + 1 + j,
                      shares: n,
                      perShare,
                      rate: loaded[p.symbol].rates[j],
                    },
                  ]
                : [],
            )
          : [];
      });
      const values = Array.from({ length: steps + 1 }, (_, k) =>
        cents(
          // Each month's contribution, from the day after it ends.
          addedOn(day + k) -
            addedOn(day) +
          // The cash, each currency at that day's rate, then the shares.
          Object.entries(wallet).reduce(
            (sum, [c, v]) =>
              sum +
              v *
                (k === 0
                  ? fxNow(c)
                  : fxOn(c, k - 1, Object.fromEntries(picks.map((p) => [p.symbol, loaded[p.symbol].rates])))),
            0,
          ) +
            picks.reduce(
              (sum, p) =>
                sum +
                heldOf(p.symbol).shares *
                  (k === 0
                    ? cadOf(p.symbol)
                    : loaded[p.symbol].closes[k - 1] * loaded[p.symbol].rates[k - 1]),
              0,
            ) +
            // The dividends received by then, in cash in their currencies at that day's rates.
            paid
              .filter((x) => k > 0 && x.day - day <= k)
              .reduce((sum, x) => sum + payoutAmount(x) * fxOn(x.currency, k - 1, loadedRates), 0),
        ),
      );
      // A share's worth in CAD at the end of the days.
      const endOf = (s: string) => loaded[s].closes[steps - 1] * loaded[s].rates[steps - 1];
      const done: Recap = {
        from: day,
        to: next,
        values,
        added: addedOn(next) - addedOn(day),
        contrib: Array.from(
          { length: steps + 1 },
          (_, k) => addedOn(day + k) - addedOn(day),
        ),
        positions: picks
          .filter((p) => heldOf(p.symbol).shares > 0)
          .map((p) => ({
            symbol: p.symbol,
            name: nameOf(p.symbol),
            shares: heldOf(p.symbol).shares,
            foreign: Boolean(p.currency && p.currency !== "CAD"),
            currency: p.currency ?? "CAD",
            startPrice: priceOf(p.symbol),
            endPrice: cents(loaded[p.symbol].closes[steps - 1]),
            pricePct: ((loaded[p.symbol].closes[steps - 1] - priceOf(p.symbol)) / priceOf(p.symbol)) * 100,
            pct: ((endOf(p.symbol) - cadOf(p.symbol)) / cadOf(p.symbol)) * 100,
            gain: cents(heldOf(p.symbol).shares * (endOf(p.symbol) - cadOf(p.symbol))),
          })),
        days: loaded,
        payouts: paid,
      };
      // (Moved on by a strategy: the days come in at once, without the walk through each
      // holding's chart; the recap sums them up once its summary's period has passed, or the
      // test's last day has come.)
      if (quiet && rushing) bringIn(done);
      else if (quiet) {
        bringIn(done);
        const sum = pendingRecap.current
          ? mergeRecaps(pendingRecap.current, done)
          : done;
        pendingRecap.current = sum;
        if (sum.to - sum.from >= SUMMARY_DAYS[summaryEvery] || next >= days)
          showPending(true);
      } else play(done, trades.at(-1)?.symbol);
    });
  }

  // Days `first` to `last`, in a full backtest: from the days left, loaded once.
  async function rushPrices(first: number, last: number) {
    if (!rushDays.current) {
      const all = await getSandboxSetPrices(entries, first, days);
      if (!all) return null;
      rushDays.current = { from: first, days: all };
    }
    const { from, days: all } = rushDays.current;
    const a = first - from;
    const b = last - from + 1;
    return Object.fromEntries(
      Object.entries(all).map(([symbol, d]) => [
        symbol,
        {
          closes: d.closes.slice(a, b),
          rates: d.rates.slice(a, b),
          dividends: d.dividends.slice(a, b),
          yearStarts: d.yearStarts.filter((y) => y >= first && y <= last),
        },
      ]),
    );
  }

  // The strategy's days moved on since its last summary, summed up (with what it did), if any.
  function showPending(timed = false) {
    const sum = pendingRecap.current;
    pendingRecap.current = null;
    setPeriodActs([]);
    if (sum) openRecap({ ...sum, actions: periodActs, timed });
  }

  // Brings the days in and walks through them. The test fades out; then the page moves up to its
  // top, unseen; the days passed show on their own, the day counting up; the test fades back
  // in on the new day. Then, for each pick held, the page glides to its chart and its new days
  // slide in, the guide at the foot of the screen saying how its price moved. Once through them
  // all, it shows the pick last traded (`last`); skipped (the guide's Skip, or Escape), it stays
  // on the holding it had come to. Then the recap sums the days up. Holding nothing, the walk
  // ends once the test is back. With reduced motion, the days come in and the recap comes up.
  function play(done: Recap, last?: string) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      bringIn(done);
      openRecap(done);
      return;
    }
    const at = (stage: "out" | "day" | "in" | "walk", i = -1) =>
      setTour({ recap: done, stage, at: i, leaving: false });
    const later = (ms: number, then: () => void) => {
      tourTimer.current = window.setTimeout(then, ms);
    };
    const order = done.positions.map((p) => p.symbol);
    // (Not once the walk is over: skipped as a pick was on its way in.)
    const hold = () =>
      walking.current && setReplay((r) => ({ key: r.key + 1, days: done.to - done.from, hold: true }));
    walking.current = true;
    const walk = (i: number) => {
      if (i >= order.length) {
        if (last && order.length) {
          showPick(last, undefined, TOUR_GLIDE_MS);
          easeTo(chartTop, TOUR_GLIDE_MS);
        }
        return endTour(done);
      }
      at("walk", i);
      // A pick come to anew fades out as the page glides to it, and swaps in, gone back to
      // before the days, once the page is there (drawing it then rather than on the way, which
      // would stall the glide); the one already shown went back as the test faded in. A moment
      // after, the days slide in.
      showPick(order[i], hold, TOUR_GLIDE_MS);
      easeTo(chartTop, TOUR_GLIDE_MS);
      later(TOUR_GLIDE_MS + TOUR_REPLAY_MS, () => {
        setReplay((r) => ({ ...r, hold: false }));
        later(TOUR_HOLD_MS, () => walk(i + 1));
      });
    };
    at("out");
    later(TOUR_FADE_MS, () => {
      easeTo(panelTop, TOUR_UP_MS);
      later(TOUR_UP_MS, () => {
        at("day");
        later(TOUR_DAY_MS, () => {
          at("in");
          bringIn(done);
          if (order.length) hold();
          later(TOUR_IN_MS, () => walk(0));
        });
      });
    });
  }

  // Glides the page to the pick shown and its chart (a card clicked): slowly, easing in and
  // out, taking longer the further it goes. Gives how long it takes.
  function toShown() {
    const el = shownTop.current;
    if (!el) return 0;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      glideTo(shownTop);
      return 0;
    }
    const far = Math.abs(el.getBoundingClientRect().top - 96);
    const ms = Math.min(Math.max(700 + far * 0.6, 900), 1600);
    easeTo(shownTop, ms);
    return ms;
  }

  // Scrolls the page to `target`'s top (less its scroll margin) over `ms`, easing in and out;
  // where the target is, is measured afresh each frame, so it is met even as the page around it
  // changes size on the way. Its clock starts on its first frame, so a slow one doesn't make it
  // jump; a new glide takes over from one under way; and scrolling by hand stops it.
  function easeTo(target: React.RefObject<HTMLDivElement | null>, ms: number) {
    stopEase.current();
    const from = window.scrollY;
    let t0 = -1;
    let frame = 0;
    const stop = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
      window.removeEventListener("keydown", stop);
      stopEase.current = () => {};
    };
    stopEase.current = stop;
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchstart", stop, { passive: true });
    window.addEventListener("keydown", stop);
    const step = (now: number) => {
      const el = target.current;
      if (!el) return stop();
      if (t0 < 0) t0 = now;
      const want = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
      const to = Math.min(
        el.getBoundingClientRect().top + window.scrollY - want,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const t = Math.min((now - t0) / ms, 1);
      const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      window.scrollTo(0, from + (to - from) * e);
      if (t < 1) frame = requestAnimationFrame(step);
      else stop();
    };
    frame = requestAnimationFrame(step);
  }

  // The walk's guide fades away and the recap comes up in its place.
  function endTour(done: Recap) {
    walking.current = false;
    window.clearTimeout(tourTimer.current);
    setTour((t) => (t ? { ...t, leaving: true } : t));
    setReplay((r) => (r.hold ? { ...r, hold: false } : r));
    tourTimer.current = window.setTimeout(() => {
      setTour(null);
      openRecap(done);
    }, TOUR_OUT_MS);
  }

  // Shows a pick, as choosing it does, from the walk's timers; `then`, as it swaps in, after
  // `wait` (at least the fade out).
  function showPick(symbol: string, then?: () => void, wait = SWAP_OUT_MS) {
    if (symbol === showing.current) return;
    setSwapDir(1);
    setSwapTo(symbol);
    window.clearTimeout(swapTimer.current);
    swapTimer.current = window.setTimeout(
      () => {
        setSelected(symbol);
        setSwapTo(null);
        then?.();
      },
      Math.max(wait, SWAP_OUT_MS),
    );
  }

  // Brings the days in, with the value the day before them to measure the change from: the
  // chart sliding on and the figures counting.
  function bringIn(done: Recap) {
    setBefore({ day: done.from, value: done.values[0] });
    // Each month ended since: its contribution, in the cash.
    const extra = addedOn(done.to) - addedOn(done.from);
    if (extra > 0) {
      setWallet((w) => ({ ...w, CAD: cents((w.CAD ?? 0) + extra) }));
      setMoneyNote({ key: Date.now(), text: `Monthly contribution: ${money.format(extra)} CAD added.` });
    }
    if (done.payouts.length) {
      // Paid into the cash in each pick's currency (kept there, as a sale's is).
      setWallet((w) => {
        const next = { ...w };
        for (const x of done.payouts) next[x.currency] = cents((next[x.currency] ?? 0) + payoutAmount(x));
        return next;
      });
      const received = done.payouts.map(({ symbol, day, shares, perShare, rate }) => ({
        symbol,
        day,
        shares,
        perShare,
        rate,
      }));
      setPayouts((all) => [...all, ...received]);
      // Said so, with the coin dropping in: one payment by name, several in total.
      const total = done.payouts.reduce((sum, x) => sum + payoutCad(x), 0);
      const one = done.payouts.length === 1 ? done.payouts[0] : null;
      setMoneyNote({
        key: Date.now(),
        dividend: true,
        text:
          (one
          ? `Dividend received: +${nativeText(payoutAmount(one), one.currency)} from ${one.name} (${one.perShare.toLocaleString("en-CA", { minimumFractionDigits: one.perShare < 1 ? 4 : 2, maximumFractionDigits: one.perShare < 1 ? 4 : 2 })} × ${one.shares.toLocaleString("en-CA")} ${sharesWord(one.shares)}), into your ${one.currency} cash.`
          : `${done.payouts.length} dividends received: +${money.format(total)} in all, into your cash.`) +
          (extra > 0 ? ` Monthly contribution: ${money.format(extra)} CAD added.` : ""),
      });
      setLedger((all) => [
        ...all,
        ...received.map((x) => ({ symbol: x.symbol, day: x.day, side: "Dividend" as const, shares: x.shares, price: x.perShare, rate: x.rate })),
      ]);
    }
    setPrices((all) =>
      Object.fromEntries(picks.map((p) => [p.symbol, [...all[p.symbol], ...done.days[p.symbol].closes]])),
    );
    setDivs((all) =>
      Object.fromEntries(picks.map((p) => [p.symbol, [...(all[p.symbol] ?? []), ...done.days[p.symbol].dividends]])),
    );
    setRates((all) =>
      Object.fromEntries(picks.map((p) => [p.symbol, [...all[p.symbol], ...done.days[p.symbol].rates]])),
    );
    setYearStarts((all) =>
      Object.fromEntries(
        picks.map((p) => [
          p.symbol,
          [...all[p.symbol], ...done.days[p.symbol].yearStarts.map((d) => history[p.symbol].length + d - 1)],
        ]),
      ),
    );
    setOrders({});
  }

  // Closes the recap, the days it sums up already in.
  function moveOn() {
    if (!recap || recapLeaving) return;
    setRecapLeaving(true);
    window.setTimeout(() => {
      setRecap(null);
      setRecapLeaving(false);
    }, RECAP_OUT_MS);
  }

  // After the test: a new set, with the same choices (the page gliding up to the picks as the
  // set below them fades and the new one comes in); or out, back to before any set.
  function tryAgain() {
    setTesting(false);
    change(setKey, () => sandboxHref({ ...choices, seed: newSeed() }));
    document.getElementById("sandbox-picks")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function exit() {
    setTesting(false);
    change(setKey, () => sandboxHref(choices));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Before the test: back to the Sandbox as it first opens, everything cleared (the amount,
  // timeframe and number back to their defaults, the set gone), the page gliding up to it.
  function reset() {
    setTesting(false);
    change(setKey, () => sandboxHref({}));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Brings the page to the top of the test's panel (as the test starts, and to the summary as
  // it ends) and keeps it there while what is around it settles (the set-up folding away above,
  // the panel easing to its new size): each frame the page eases a part of the way to where the
  // panel's top sits just under the header, so it glides there and follows it, rather than the
  // panel sliding out of sight and being fetched back. With motion reduced, it jumps there.
  function toPanelTop() {
    glideTo(panelTop);
  }

  // Glides the page to `target`'s top (less its scroll margin), following it for a while as
  // the page around it eases to new sizes.
  function glideTo(target: React.RefObject<HTMLDivElement | null>) {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const until = performance.now() + GROW_MS + 600;
    const step = () => {
      const el = target.current;
      if (!el) return;
      const want = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
      const off = el.getBoundingClientRect().top - want;
      const last = performance.now() >= until;
      if (calm || last || Math.abs(off) < 1) window.scrollBy(0, off);
      else window.scrollBy(0, off * 0.16);
      if (!calm && !last) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // Finishing: the congratulating card goes, the summary comes in in its place, and the page
  // glides to the summary's top, so it is read from the start.
  // With motion, the test fades away as the card goes, as it does when days pass; the results
  // take its place and the page moves up to them, unseen; then they come in slowly, a part at a
  // time.
  function finish() {
    if (finishLeaving) return;
    setFinishLeaving(true);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      window.setTimeout(() => {
        setFinishing(false);
        setFinishLeaving(false);
        setStatus("done");
        toPanelTop();
      }, RECAP_OUT_MS);
      return;
    }
    setEnding(true);
    window.setTimeout(
      () => {
        // The results come in out of sight (their parts waiting to rise in), the page following
        // them up as the set-up opens above; then they show.
        setFinishing(false);
        setFinishLeaving(false);
        setStatus("done");
        toPanelTop();
        window.setTimeout(() => setEnding(false), GROW_MS + 700);
      },
      Math.max(RECAP_OUT_MS, TOUR_FADE_MS),
    );
  }

  // Leaving the test early, once the player has said so on the card that warns them: the test
  // goes back to just before it started (the same picks and choices, the Start button ready),
  // everything done in it gone; the set-up opens again above, and the page glides up to it.
  // With motion, the test fades away as the card goes, then comes back as it was before it
  // started, out of sight as the page glides up, and fades in.
  function quit(confirmed: boolean) {
    if (quitLeaving) return;
    setQuitLeaving(true);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (confirmed && !calm) setEnding(true);
    window.setTimeout(() => {
      setQuitting(false);
      setQuitLeaving(false);
      if (!confirmed) return;
      if (!calm) window.setTimeout(() => setEnding(false), 900);
      setStatus("ready");
      setPrices({});
      setRates({});
      setHistory({});
      setYearStarts({});
      setRateHistory({});
      setWallet({ CAD: amount });
      setExchanges([]);
      setMoneyNote(null);
      setHoldings({});
      setSelected(picks[0].symbol);
      setAsk(null);
      setOrders({});
      setWorking("Bought");
      setBefore({ day: 0, value: amount });
      setTrades([]);
      setPayouts([]);
      setLedger([]);
      setError(null);
      setRecap(null);
      window.clearTimeout(tourTimer.current);
      setTour(null);
      setRipple(null);
      setTesting(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }, calm || !confirmed ? RECAP_OUT_MS : Math.max(RECAP_OUT_MS, TOUR_FADE_MS));
  }

  useEffect(() => {
    showing.current = swapTo ?? selected;
  }, [swapTo, selected]);
  useEffect(
    () => () => {
      window.clearTimeout(tourTimer.current);
      stopEase.current();
    },
    [],
  );

  // Changing the pick shown: its parts fade out and slide away first (SWAP_OUT_MS, or `wait`,
  // when the page is gliding to it: the new pick is drawn once it is there, as drawing it on the
  // way would stall the glide), then the new pick's fade and slide in from its side. Choosing
  // again meanwhile just changes where it is going; the board and the deck mark the new choice
  // at once.
  function choosePick(symbol: string, wait = SWAP_OUT_MS) {
    if (symbol === (swapTo ?? pick.symbol)) return;
    const at = (s: string) => picks.findIndex((p) => p.symbol === s);
    setSwapDir(at(symbol) < at(pick.symbol) ? -1 : 1);
    setError(null);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm) {
      setSelected(symbol);
      return;
    }
    setSwapTo(symbol);
    window.clearTimeout(swapTimer.current);
    swapTimer.current = window.setTimeout(
      () => {
        setSelected(symbol);
        setSwapTo(null);
      },
      Math.max(wait, SWAP_OUT_MS),
    );
  }

  function fail(message: string) {
    setError(message);
    setErrors((n) => n + 1);
  }

  // Asks to buy or sell `n` shares of the pick shown at today's price: if it can be done, the
  // confirming card comes up; if not, why not.
  function request(side: Side, n: number) {
    if (unlisted) return fail(`It isn't listed until ${longDay(pick.from)}.`);
    if (!Number.isInteger(n) || n < 1) return fail("Enter a whole number of shares.");
    if (side === "Bought" && n > affordable)
      return fail(`Your cash stretches to at most ${affordable} ${sharesWord(affordable)} on Day ${day}.`);
    if (side === "Sold" && n > shares) return fail(`You only hold ${shares} ${sharesWord(shares)}.`);
    setError(null);
    setAsk({ symbol: pick.symbol, name: nameOf(pick.symbol), side, shares: n });
  }

  // Exchanges `paid` of one currency for another, at today's rates (by way of CAD), the amount
  // got rounded down to the cent (the panel's list and its button say so; no notice).
  function exchange(from: string, to: string, paid: number) {
    const amountPaid = cents(Math.min(paid, wallet[from] ?? 0));
    if (from === to || amountPaid <= 0) return;
    const got = Math.floor(((amountPaid * fxNow(from)) / fxNow(to)) * 100 + 1e-6) / 100;
    setWallet((w) => ({
      ...w,
      [from]: cents((w[from] ?? 0) - amountPaid),
      [to]: cents((w[to] ?? 0) + got),
    }));
    setExchanges((e) => [...e, { day, from, to, paid: amountPaid, got, auto: false }]);
  }

  // Closes the confirming card; confirmed, the trade is made as it goes, for good.
  // With motion, a purchase is shown being dealt into the hand: once the card has gone, the page
  // glides to the holdings, slowly, and the shares come in once it is there.
  function settle(confirmed: boolean) {
    if (!ask || askLeaving) return;
    const done = ask;
    setAskLeaving(true);
    const toHand =
      confirmed && done.side === "Bought" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => {
      if (toHand) easeTo(handTop, HAND_GLIDE_MS);
    }, RECAP_OUT_MS);
    window.setTimeout(() => {
      if (confirmed) {
        const { symbol, name, side, shares: n } = done;
        const at = priceOf(symbol);
        const fx = rateOf(symbol);
        const cur = currencyOf(symbol);
        const amountThere = cents(n * at); // in the share's currency
        const held = heldOf(symbol);
        const average = held.shares ? held.cost / held.shares : 0;
        if (side === "Bought") {
          // Paid from the cash in its currency first, the rest exchanged from CAD (and said so).
          const pay = paymentFor(symbol, n);
          if (!pay) {
            fail("Your cash no longer stretches to that.");
            setAsk(null);
            setAskLeaving(false);
            return;
          }
          setWallet((w) => {
            const next = { ...w };
            if (pay.short > 0) {
              next.CAD = cents((next.CAD ?? 0) - pay.cadPaid);
              next[cur] = cents((next[cur] ?? 0) + pay.short);
            }
            next[cur] = cents((next[cur] ?? 0) - pay.cost);
            return next;
          });
          if (pay.short > 0) {
            setExchanges((e) => [
              ...e,
              { day, from: "CAD", to: cur, paid: pay.cadPaid, got: pay.short, auto: true },
            ]);
            setMoneyNote({
              key: Date.now(),
              text: `Exchanged ${money.format(pay.cadPaid)} CAD for ${nativeText(pay.short, cur)} at ${rateText(fx, cur)}${
                pay.fromHeld > 0 ? `, with ${nativeText(pay.fromHeld, cur)} you already had,` : ""
              } to pay for ${n} ${sharesWord(n)}.`,
            });
          } else if (cur !== "CAD") {
            setMoneyNote({
              key: Date.now(),
              text: `Paid ${nativeText(pay.cost, cur)} from your ${cur} cash.`,
            });
          }
        } else {
          // Kept in the share's currency, not exchanged back: that is for the player to do.
          setWallet((w) => ({ ...w, [cur]: cents((w[cur] ?? 0) + amountThere) }));
          if (cur !== "CAD")
            setMoneyNote({
              key: Date.now(),
              text: `Sold for ${nativeText(amountThere, cur)}, kept in ${cur}. Exchange it to CAD whenever you like.`,
            });
        }
        // What the shares cost, in CAD at the day's rate (for the average paid).
        const total = cents(amountThere * fx);
        setHoldings((h) => ({
          ...h,
          [symbol]:
            side === "Bought"
              ? { shares: held.shares + n, cost: held.cost + total }
              : { shares: held.shares - n, cost: held.shares === n ? 0 : held.cost - n * average },
        }));
        setTrades((t) => [...t, { symbol, name, day, side, shares: n, price: at, rate: fx }]);
        setLedger((l) => [...l, { symbol, day, side, shares: n, price: at, rate: fx }]);
      }
      setAsk(null);
      setAskLeaving(false);
    }, RECAP_OUT_MS + (toHand ? HAND_GLIDE_MS : 0));
  }

  // Makes a strategy's orders at today's prices, one after another, as the player's are made
  // (a purchase paid from the cash in its currency, the rest exchanged from CAD; a sale's money
  // kept in its currency), each cut to what the cash still stretches to.
  function applyOrders(orders: Order[]) {
    const w: Wallet = { ...wallet };
    const h: Record<string, Holding> = { ...holdings };
    const made: Trade[] = [];
    const swaps: Exchange[] = [];
    for (const o of orders) {
      const at = priceOf(o.symbol);
      const fx = rateOf(o.symbol);
      const cur = currencyOf(o.symbol);
      const was = h[o.symbol] ?? { shares: 0, cost: 0 };
      let n = o.shares;
      if (o.side === "Bought") {
        while (n > 0 && !paymentFor(o.symbol, n, w)) n--;
        const pay = n > 0 ? paymentFor(o.symbol, n, w) : null;
        if (!pay) continue;
        if (pay.short > 0) {
          w.CAD = cents((w.CAD ?? 0) - pay.cadPaid);
          w[cur] = cents((w[cur] ?? 0) + pay.short);
          swaps.push({ day, from: "CAD", to: cur, paid: pay.cadPaid, got: pay.short, auto: true });
        }
        w[cur] = cents((w[cur] ?? 0) - pay.cost);
        h[o.symbol] = { shares: was.shares + n, cost: was.cost + cents(n * at * fx) };
      } else {
        n = Math.min(n, was.shares);
        if (n < 1) continue;
        w[cur] = cents((w[cur] ?? 0) + cents(n * at));
        h[o.symbol] = {
          shares: was.shares - n,
          cost: was.shares === n ? 0 : was.cost - n * (was.cost / was.shares),
        };
      }
      made.push({
        symbol: o.symbol,
        name: nameOf(o.symbol),
        day,
        side: o.side,
        shares: n,
        price: at,
        rate: fx,
        auto: true,
        why: o.why,
      });
    }
    if (!made.length) return;
    setWallet(w);
    setHoldings(h);
    setTrades((t) => [...t, ...made]);
    setLedger((l) => [...l, ...made.map(({ symbol, day: d, side, shares: n, price: at, rate: fx }) => ({ symbol, day: d, side, shares: n, price: at, rate: fx }))]);
    if (swaps.length) setExchanges((e) => [...e, ...swaps]);
  }

  // The strategy's decision for today: the money come in since it last decided shared out (all
  // the cash, as it starts), then what to buy and sell, made at once.
  function act() {
    if (!strategy) return;
    const reinvest = strategy.plan?.dividends !== "cash";
    const fresh = run
      ? addedOn(day) -
        addedOn(run.seen) +
        (reinvest ? payouts.slice(run.paid).reduce((sum, x) => sum + payoutCad(x), 0) : 0)
      : cashCad;
    const state = addMoney(strategy, run?.state ?? startRun(day), fresh);
    const market = marketToday();
    const { orders, state: after, notes, report } = decide(strategy, { day, picks: market, held: holdings, cash: cashCad }, state);
    applyOrders(orders);
    setRun({ state: after, seen: day, paid: payouts.length });
    const acts = notes.filter((n) => n.acted).map((n) => ({ ...n, day }));
    if (acts.length && !rushing) setPeriodActs((all) => [...all, ...acts]);
    setDecidedDay(day);
    setDecision({ day, notes, key: `${strategy.id}-${day}` });
    // Its report, kept to see again; shown at once (not in a full backtest). The starting one, if
    // shown already as the test started, takes the place of that one quietly.
    if (report) {
      const replaces = report.kind === "start" && startShown.current;
      setReports((all) => (replaces ? [...all.filter((x) => x.kind !== "start"), report] : [...all, report]));
      if (!replaces && !rushing) setOpenReport(replaces ? null : reports.length);
    }
  }

  // Each pick as the strategy sees it today: its closes (the history before Day 1, then the test's
  // days), dividends and rates lined up, and for a deck of cards, its NAICS group and what an ETF
  // holds.
  function marketToday(): RunPick[] {
    return picks.map((p) => {
      const past = history[p.symbol] ?? [];
      const pastRates = rateHistory[p.symbol]?.rates ?? [];
      return {
        symbol: p.symbol,
        name: nameOf(p.symbol),
        kind: p.kind,
        currency: p.currency,
        offset: p.offset,
        start: past.length,
        closes: [...past, ...(prices[p.symbol] ?? [])],
        dividends: [...(divHistory[p.symbol] ?? past.map(() => 0)), ...(divs[p.symbol] ?? [])],
        rates: [
          ...past.map((_, i) => pastRates[i - (past.length - pastRates.length)] ?? (p.currency === "CAD" ? 1 : null)),
          ...(rates[p.symbol] ?? []),
        ],
        naics: naicsCode(p.sector),
        holding: etfKinds[p.symbol] ?? null,
      };
    });
  }

  // As the test starts with a deck of cards whose starting card asks for a report: its ranking and
  // plan for the money it has, shown before anything else can be done (worked out as it would
  // start; nothing is traded until it does).
  useEffect(() => {
    if (status !== "trading" || !strategy || !usesCards(strategy) || startShown.current || run || !prices[picks[0]?.symbol]) return;
    const { report } = decide(
      strategy,
      { day, picks: marketToday(), held: holdings, cash: cashCad },
      addMoney(strategy, startRun(day), cashCad),
    );
    if (report?.kind !== "start") {
      startShown.current = true;
      return;
    }
    const frame = requestAnimationFrame(() => {
      startShown.current = true;
      setReports([report]);
      setOpenReport(0);
    });
    return () => cancelAnimationFrame(frame);
    // (Once, as trading begins.)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, strategy, prices]);

  // While a strategy is on: each day, it considers for a while (THINK_MS, a card saying so),
  // decides, and then the next day comes in; on the last day it decides and hands back. Not
  // while anything else is going on (days loading or walking through, a card up).
  const busy =
    pending ||
    recap !== null ||
    openReport !== null ||
    tour !== null ||
    ask !== null ||
    quitting ||
    finishing;
  // (It considers every day, its cards' checks or not, so there is always a moment to step in
  // between one day and the next.)
  const looks = strategy !== null;
  const considering =
    status === "trading" &&
    auto &&
    !rushing &&
    strategy !== null &&
    !busy &&
    decidedDay !== day &&
    looks;
  useEffect(() => {
    if (status !== "trading" || !auto || !strategy || busy) return;
    // Today not yet decided: decide (after considering, on a day it looks). Decided (with the
    // trades made by now): on at once to the next day it looks (the days between come in
    // together: nothing to decide on them); on the last, the strategy hands back.
    const timer = window.setTimeout(
      () => {
        if (decidedDay !== day) act();
        // (With no finished card it has nothing to look at, so it hands back rather than
        // running to the end.)
        // (On to the next day it checks, but no further than its summary's period goes: a day
        // at a time with a summary each day.)
        // (A full backtest: on to the next day it checks, and at the end, the results.)
        else if (rushing) {
          if (day < days) goTo(nextLook(strategy), true);
          else {
            setRushing(false);
            setAuto(false);
            rushDays.current = null;
            finish();
          }
        } else if (day < days && runnable(strategy))
          goTo(
            Math.min(
              nextLook(strategy),
              (pendingRecap.current?.from ?? day) + SUMMARY_DAYS[summaryEvery],
            ),
            true,
          );
        else {
          setAuto(false);
          showPending();
        }
      },
      decidedDay !== day && looks && !rushing ? THINK_MS : 0,
    );
    return () => window.clearTimeout(timer);
    // (`act` and `goTo` read the day's state as it is when this runs.)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    status,
    auto,
    strategy,
    busy,
    decidedDay,
    day,
    looks,
    summaryEvery,
    rushing,
  ]);

  // The strategy off (taken over, or handed back) with days moved on since its last summary
  // (some still loading as it went off): they're summed up once they're in.
  useEffect(() => {
    if (!auto && !busy && pendingRecap.current) showPending();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, busy]);

  // The picks as a deck's target sees them (their NAICS groups; what the ETFs hold, once known).
  const targetPicks = picks.map((p) => ({
    ...p,
    naics: naicsCode(p.sector),
    holding: p.symbol in etfKinds ? etfKinds[p.symbol] : undefined,
  }));
  // The trades, as the strategy's reports list those since the ranking before.
  const reportTrades = trades.map((t) => ({
    day: t.day,
    side: t.side,
    symbol: t.symbol,
    shares: t.shares,
    cad: cents(t.shares * t.price * t.rate),
  }));

  // The panel, by stage. It is the same box throughout, easing to each stage's height
  // (EaseHeight) as that stage's parts rise in one after another.
  return (
    <EaseHeight changeKey={status} duration={GROW_MS}>
      {panel()}
    </EaseHeight>
  );

  function panel() {
    if (status === "ready") {
      return (
        <div
          data-hidden={leaving || ending ? "" : undefined}
          className="tour-panel result-in rise-in mt-5"
        >
          {/* A strategy to bring in (from the Strategies page), as its deck: one at most, chosen
              by clicking it (clicking it again puts it back, to trade by hand). It trades each
              day for you, until you take over. */}
          {decks.length > 0 && (
            <div className="mb-5">
              <p className={LABEL}>Strategy</p>
              <div className="mt-3 flex flex-wrap gap-x-6 gap-y-5">
                {decks.map((d) => (
                  <DeckPile
                    key={d.id}
                    deck={d}
                    open={d.id === strategyId}
                    tag="Chosen"
                    disabled={pending}
                    onOpen={() =>
                      setStrategyId(d.id === strategyId ? null : d.id)
                    }
                  />
                ))}
              </div>
              {/* (Said if it would have nothing to trade here.) */}
              {strategy &&
                (nothingToTrade(strategy, targetPicks) ||
                  unfinished(strategy) > 0) && (
                  <p className="mt-3 flex items-center gap-1.5 text-sm text-amber-800">
                    <WarnMark className="size-4 shrink-0" />
                    {nothingToTrade(strategy, targetPicks) ??
                      `${unfinished(strategy)} of its cards ${unfinished(strategy) === 1 ? "is" : "are"} unfinished and will be skipped.`}
                  </p>
                )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={start} disabled={pending} aria-busy={pending} className={START}>
              {ripple && (
                <span
                  key={ripple.key}
                  aria-hidden
                  className="start-ripple pointer-events-none absolute rounded-full bg-white/35"
                  style={{ left: ripple.x, top: ripple.y, width: ripple.size, height: ripple.size }}
                />
              )}
              <span className="grid size-4 place-items-center">
                {launching ? (
                  <StartMark className="start-mark-launch size-3.5" />
                ) : pending ? (
                  <DiamondLoader className="size-4" />
                ) : (
                  <StartMark className="size-3.5 transition-transform duration-300 ease-[cubic-bezier(0.3,1.6,0.5,1)] motion-safe:group-hover:translate-x-[3px]" />
                )}
              </span>
              {pending ? "Starting…" : "Start the test"}
            </button>
            {/* Beside it, clearing everything chosen so far. */}
            <button type="button" onClick={reset} disabled={pending} className={`${LIGHT} ${ACTION}`}>
              <RetryMark className="size-4" />
              Reset
            </button>
            {error && <p className="w-full text-sm text-red-600">{error}</p>}
          </div>
        </div>
      );
    }

    if (status === "done") {
      const result = verdict(sinceStart);
      // How each pick did over the test, and what trading it made (sales and what is still
      // held, less what was paid).
      const rows = picks.map((p) => {
        const first = prices[p.symbol][0];
        const last = priceOf(p.symbol);
        // Its worth in CAD on Day 1 and at the end: the price and its currency's rate together.
        const firstRate = rates[p.symbol]?.[0] ?? 1;
        const lastRate = rateOf(p.symbol);
        const firstCad = first * firstRate;
        const lastCad = cadOf(p.symbol);
        const traded = trades.filter((t) => t.symbol === p.symbol);
        // The dividends its shares earned, in CAD at each one's day's rate.
        const dividends = payouts.filter((x) => x.symbol === p.symbol).reduce((sum, x) => sum + payoutCad(x), 0);
        const made =
          traded.reduce(
            (sum, t) => sum + (t.side === "Sold" ? 1 : -1) * cents(t.shares * t.price * t.rate),
            0,
          ) +
          dividends +
          heldOf(p.symbol).shares * lastCad;
        return {
          ...p,
          first,
          last,
          firstRate,
          lastRate,
          firstCad,
          lastCad,
          pct: ((last - first) / first) * 100,
          cadPct: ((lastCad - firstCad) / firstCad) * 100,
          made: traded.length ? cents(made) : null,
        };
      });
      // The account's value at the close of each day of the test: the cash and shares after
      // that day's trades, at that day's prices.
      const valueByDay = Array.from({ length: days }, (_, k) => {
        // The cash by currency then, from the trades (in each share's currency) and exchanges
        // made by then, each at that day's rate; and the shares then, at that day's prices.
        const walletThen: Wallet = { CAD: amount + addedOn(k + 1) };
        const owned: Record<string, number> = {};
        for (const t of trades) {
          if (t.day > k + 1) continue;
          const sign = t.side === "Bought" ? 1 : -1;
          const cur = currencyOf(t.symbol);
          walletThen[cur] = (walletThen[cur] ?? 0) - sign * cents(t.shares * t.price);
          owned[t.symbol] = (owned[t.symbol] ?? 0) + sign * t.shares;
        }
        for (const x of payouts) {
          if (x.day > k + 1) continue;
          const cur = currencyOf(x.symbol);
          walletThen[cur] = (walletThen[cur] ?? 0) + payoutAmount(x);
        }
        for (const e of exchanges) {
          if (e.day > k + 1) continue;
          walletThen[e.from] = (walletThen[e.from] ?? 0) - e.paid;
          walletThen[e.to] = (walletThen[e.to] ?? 0) + e.got;
        }
        const cashThen = Object.entries(walletThen).reduce((sum, [c, v]) => sum + v * fxOn(c, k), 0);
        return Object.entries(owned).reduce(
          (sum, [symbol, n]) =>
            // At the price to the cent, as shares are traded and valued in the test.
            sum + n * cents(prices[symbol]?.[k] ?? priceOf(symbol)) * (rates[symbol]?.[k] ?? rateOf(symbol)),
          cashThen,
        );
      });
      const dayName = (k: number) =>
        k === 0 && reveal
          ? `Day 1 · ${longDay(reveal.first)}`
          : k === days - 1 && reveal
            ? `Day ${days} · ${longDay(reveal.last)}`
            : `Day ${k + 1}`;
      return (
        <div
          ref={panelTop}
          data-hidden={ending ? "" : undefined}
          className="tour-panel result-in rise-in mt-5 scroll-mt-24"
        >
          {/* The grade, marked in red as on a test paper: a paper with a tick beside the result,
              and the letter on a tile, which opens what the grades mean. */}
          <div className="flex items-center gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-white text-slate-900 shadow-sm ring-1 ring-slate-200">
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-6"
              >
                <path d="M6 3h8.5L19 7.5V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM14 3v5h5M8 12h5M8 15.5h4" />
                <path
                  className="grade-tick"
                  pathLength={1}
                  d="m13.5 16.5 2 2 3.5-4"
                  stroke="#dc2626"
                  strokeWidth="1.9"
                />
              </svg>
            </span>
            <div className="min-w-0 flex-1">
              <p className="result-pop text-2xl font-bold text-slate-900">{result.label}</p>
              <p className="text-sm text-slate-600">{result.note}</p>
            </div>
            {/* The grade on its tile; under it, the button that folds the scale of grades. */}
            <div className="flex shrink-0 flex-col items-center gap-2">
              <span
                aria-label={`Grade ${result.grade}`}
                className={`grade-tile flex size-16 flex-col items-center justify-center rounded-2xl shadow-md shadow-slate-900/10 ring-1 ${
                  result.grade === "S+" ? "bg-slate-900 ring-slate-700" : "bg-white ring-slate-200"
                }`}
              >
                <span
                  className={`text-[9px] font-semibold uppercase tracking-wider ${result.grade === "S+" ? "text-slate-400" : "text-slate-500"}`}
                >
                  Grade
                </span>
                <GradeLetter grade={result.grade} className={`text-2xl ${lookOf(result.grade).text}`} />
              </span>
              <FoldButton
                open={gradesOpen}
                controls="sandbox-grades"
                onClick={() => setGradesOpen(!gradesOpen)}
                className="text-xs"
              />
            </div>
          </div>
          {/* Every grade, worst on the left to best on the right, in their tiers (F; C; B; A; S; S+),
              each with the change in value it stands for, the one earned filled in its colour.
              Every grade's box is the same width (a tier as wide as its grades), so the boxes
              and their ranges line up. Open to begin with; its Fold / Open button folds it. */}
          <div
            id="sandbox-grades"
            className="legend-fold"
            data-closed={gradesOpen ? undefined : ""}
            inert={!gradesOpen}
          >
            <div>
              <ol aria-label="Grades" className="flex items-stretch gap-1.5 pt-3">
                {[["F"], ["C"], ["B−", "B", "B+"], ["A−", "A"], ["S"], ["S+"]].map((tier, t) => (
                  <li
                    key={tier[0]}
                    className="legend-row flex min-w-0 basis-0 gap-0.5 rounded-xl bg-white p-0.5 shadow-sm ring-1 ring-slate-200"
                    style={
                      {
                        "--d": `${gradesOpen ? 80 + t * 50 : (5 - t) * 30}ms`,
                        flexGrow: tier.length,
                      } as React.CSSProperties
                    }
                  >
                    {tier.map((grade) => {
                      const g = GRADES.find((x) => x.grade === grade)!;
                      const mine = grade === result.grade;
                      return (
                        <span
                          key={grade}
                          title={`${g.label}: ${g.note}`}
                          className={`flex min-w-0 flex-1 basis-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 transition-colors duration-200 ${
                            mine
                              ? `${lookOf(grade).fill} shadow-sm`
                              : grade === "S+"
                                ? "bg-slate-900 text-slate-300"
                                : "text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <GradeLetter
                            grade={grade}
                            className={`text-base ${mine && grade !== "S+" ? "text-white" : lookOf(grade).text}`}
                          />
                          <span
                            className={`whitespace-nowrap text-[10px] leading-none tabular-nums ${mine ? "text-white/85" : grade === "S+" ? "text-slate-400" : "text-slate-500"}`}
                          >
                            {g.range}
                          </span>
                        </span>
                      );
                    })}
                  </li>
                ))}
              </ol>
            </div>
          </div>
          {/* The stretch of time it ran over, now that it can be told. */}
          <div className="mt-3 flex min-h-9 flex-wrap items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm shadow-sm">
            {reveal ? (
              <span key="period" className="text-fade-in font-semibold text-slate-900">
                {`${longDay(reveal.first)} to ${longDay(reveal.last)}`}
                <span className="ml-2 font-normal text-slate-500">{`${days} trading days`}</span>
              </span>
            ) : (
              <span className="flex items-center gap-2 text-slate-500">
                <DiamondLoader className="size-3" />
                Revealing…
              </span>
            )}
          </div>
          <dl
            {...enterSlow(0)}
            className={`rise-in mt-4 grid grid-cols-2 gap-4 text-sm ${
              ["sm:grid-cols-3", "sm:grid-cols-4", "sm:grid-cols-5"][(payouts.length ? 1 : 0) + (contributes ? 1 : 0)]
            }`}
          >
            <Stat label="Initial Amount" value={money.format(amount)} />
            {contributes && (
              <Stat
                label="Monthly Contribution"
                value={money.format(addedOn(days))}
              />
            )}
            <Stat
              label="Final Amount"
              value={<Tween value={value} format={moneyText} />}
            />
            <Stat
              label="Return"
              value={<span className={tone(sinceStart)}>{pctText(sinceStart)}</span>}
              note={signed(value - putIn, money.format(Math.abs(value - putIn)))}
            />
            {/* The cash dividends the shares earned while held (part of the return). */}
            {payouts.length > 0 && (
              <Stat
                label="Dividends"
                value={
                  <span className="text-green-700">
                    +{money.format(payouts.reduce((sum, x) => sum + payoutCad(x), 0))}
                  </span>
                }
                note={`${payouts.length} ${payouts.length === 1 ? "payment" : "payments"}, in your cash`}
              />
            )}
          </dl>
          {/* What the account was worth each day: gains above the starting line, losses below. */}
          <div
            {...enterSlow(1)}
            className="rise-in mt-5 rounded-lg border border-slate-200 bg-white p-4"
          >
            <p className="text-sm font-semibold text-slate-900">Results</p>
            <p className="text-xs text-slate-500">
              Its value at each day&apos;s close, with your buys (▲) and sales (▼) marked under it. Point
              along it for any day.
            </p>
            <div className="mt-3">
              <ResultChart
                values={
                  contributes
                    ? valueByDay.map((v, k) => v - addedOn(k + 1))
                    : valueByDay
                }
                format={moneyText}
                dayLabel={dayName}
                markers={trades.map((t) => ({ i: t.day - 1, side: t.side }))}
              />
            </div>
          </div>
          {/* How each pick did, and what trading it made. */}
          <div
            {...enterSlow(1)}
            className="rise-in mt-5 overflow-hidden rounded-lg border border-slate-200 bg-white"
          >
            <table className="w-full text-sm tabular-nums">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Pick, revealed</th>
                  <th className="px-3 py-2 text-right font-medium">Start</th>
                  <th className="px-3 py-2 text-right font-medium">End</th>
                  <th className="px-3 py-2 text-right font-medium">Over the test</th>
                  <th className="px-3 py-2 text-right font-medium">Your trading</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const open = resultPick === r.symbol;
                  // Its closes before the test, for context (twice the test's length, at least
                  // 40 days, as far as there are any), then the test's own.
                  const before = history[r.symbol] ?? [];
                  const context = Math.min(before.length, Math.max(days * 2, 40));
                  const closes = [...before.slice(before.length - context), ...(prices[r.symbol] ?? [])];
                  return (
                    <Fragment key={r.symbol}>
                      <tr
                        tabIndex={0}
                        onClick={() => {
                          if (!open) setOpenings((o) => ({ ...o, [r.symbol]: (o[r.symbol] ?? 0) + 1 }));
                          setResultPick(open ? null : r.symbol);
                        }}
                        onKeyDown={(e) => {
                          if (e.key !== "Enter" && e.key !== " ") return;
                          e.preventDefault();
                          if (!open) setOpenings((o) => ({ ...o, [r.symbol]: (o[r.symbol] ?? 0) + 1 }));
                          setResultPick(open ? null : r.symbol);
                        }}
                        aria-expanded={open}
                        className="result-row group kind-hover cursor-pointer border-t border-slate-100 outline-none focus-visible:bg-slate-50"
                        style={{ "--accent": r.color } as React.CSSProperties}
                      >
                        <td className="px-3 py-2">
                          {/* What it was called in the test, then what it really is; a chevron that
                              points down when its chart is open. */}
                          <span className="flex items-center gap-2">
                            <svg
                              aria-hidden
                              viewBox="0 0 12 12"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.6"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className={`size-3 shrink-0 text-slate-400 transition duration-300 ease-out group-hover:text-slate-900 ${
                                open ? "rotate-90 text-slate-900" : "motion-safe:group-hover:translate-x-0.5"
                              }`}
                            >
                              <path d="M4.5 2.5 8 6 4.5 9.5" />
                            </svg>
                            <span
                              className="kind-badge grid size-7 shrink-0 place-items-center rounded-full shadow-sm"
                              style={{ background: r.color, color: r.mark, ["--badge" as string]: r.color }}
                            >
                              <KindMark kind={r.kind} className="size-3.5" />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-xs text-slate-500">{nameOf(r.symbol)}</span>
                              {reveal ? (
                                <span key="real" className="text-fade-in block font-semibold text-slate-900">
                                  {reveal.names[r.symbol] ?? r.symbol}
                                  <span className="ml-1.5 text-xs font-normal text-slate-500">
                                    {r.symbol}
                                  </span>
                                </span>
                              ) : (
                                <span className="block h-4 w-32 animate-pulse rounded-sm bg-slate-100" />
                              )}
                            </span>
                          </span>
                        </td>
                        {/* Its price on Day 1 and at the end; for one in another currency, under
                            each, that day's exchange rate and so the price in CAD. */}
                        {(
                          [
                            [r.first, r.firstRate, r.firstCad, "text-slate-700"],
                            [r.last, r.lastRate, r.lastCad, "font-semibold text-slate-900"],
                          ] as const
                        ).map(([at, fx, inCad, look], i) => (
                          <td key={i} className="whitespace-nowrap px-3 py-2 text-right">
                            <span className={`block ${look}`}>{nativeText(at, r.currency)}</span>
                            {r.currency && r.currency !== "CAD" && (
                              <>
                                <span className="block text-[11px] text-slate-400">
                                  {rateText(fx, r.currency)}
                                </span>
                                <span className="block text-[11px] font-semibold text-slate-700">
                                  {`${money.format(inCad)} CAD`}
                                </span>
                              </>
                            )}
                          </td>
                        ))}
                        {/* Its price's change alone; for one in another currency, under it, the
                            change with the exchange rate's move too (what it did in CAD). */}
                        <td className="whitespace-nowrap px-3 py-2 text-right">
                          {r.currency && r.currency !== "CAD" ? (
                            <>
                              <span className={`block ${tone(r.pct)}`}>
                                <span className="text-[11px] text-slate-400">Price </span>
                                {pctText(r.pct)}
                              </span>
                              <span className={`block ${tone(r.cadPct)}`}>
                                <span className="text-[11px] text-slate-400">With FX </span>
                                {pctText(r.cadPct)}
                              </span>
                            </>
                          ) : (
                            <span className={tone(r.pct)}>{pctText(r.pct)}</span>
                          )}
                        </td>
                        <td
                          className={`px-3 py-2 text-right ${r.made === null ? "text-slate-400" : tone(r.made)}`}
                        >
                          {r.made === null ? "—" : changeText(r.made)}
                        </td>
                      </tr>
                      <tr aria-hidden={!open}>
                        <td colSpan={5} className="p-0">
                          <div className="legend-fold" data-closed={open ? undefined : ""} inert={!open}>
                            <div>
                              <div className="border-t border-slate-100 bg-slate-50/60 px-3 pb-4 pt-3">
                                <p className="text-xs text-slate-500">
                                  {`${reveal?.names[r.symbol] ?? nameOf(r.symbol)}: its price before and over the test, the test shaded.`}
                                </p>
                                <div className="mt-2">
                                  <ResultChart
                                    key={openings[r.symbol] ?? 0}
                                    values={closes}
                                    band={[context, closes.length - 1]}
                                    bandLabel="Your test"
                                    format={moneyText}
                                    dayLabel={(k) =>
                                      k < context
                                        ? `${context - k} ${context - k === 1 ? "day" : "days"} before`
                                        : dayName(k - context)
                                    }
                                    markers={trades
                                      .filter((t) => t.symbol === r.symbol)
                                      .map((t) => ({ i: context + t.day - 1, side: t.side }))}
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          {/* The strategy's reports (as its starting and frequency cards asked), each to open again. */}
          {reports.length > 0 && (
            <div {...enterSlow(1)} className="rise-in mt-5">
              <p className={LABEL}>Reports · {reports.length}</p>
              <div className="mt-2">
                <ReportList reports={reports} onOpen={setOpenReport} />
              </div>
              {openReport !== null && reports[openReport] && (
                <StrategyReport
            report={reports[openReport]}
            trades={reportTrades}
            onClose={() => setOpenReport(null)}
            blind={!choices.custom}
            nameOf={nameOf}
          />
              )}
            </div>
          )}
          {/* Every trade made, in order: its day, what was done, how many shares at what price,
              what it came to in CAD, and whether the strategy made it or the player did. A
              strategy's trade opens (as the summaries' actions do) to show why it was made. */}
          {trades.length > 0 && (
            <div
              {...enterSlow(1)}
              className="rise-in mt-5 overflow-hidden rounded-lg border border-slate-200 bg-white"
            >
              <p className="border-b border-slate-100 px-3 py-2.5 text-sm font-semibold text-slate-900">
                Actions · {trades.length}
              </p>
              <div className={trades.length > 12 ? "max-h-96 overflow-y-auto" : ""}>
                <table className="w-full text-sm tabular-nums">
                  <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">Day</th>
                      <th className="px-3 py-2 text-left font-medium">Action</th>
                      <th className="px-3 py-2 text-left font-medium">Pick</th>
                      <th className="px-3 py-2 text-right font-medium">Shares</th>
                      <th className="px-3 py-2 text-right font-medium">Price</th>
                      <th className="px-3 py-2 text-right font-medium">Amount (CAD)</th>
                      <th className="px-3 py-2 text-right font-medium">By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trades.map((t, i) => {
                      const cur = currencyOf(t.symbol);
                      const Mark = t.side === "Bought" ? BuyMark : SellMark;
                      const shown = openTrade === i;
                      const toggle = () => setOpenTrade(shown ? null : i);
                      return (
                        <Fragment key={i}>
                          <tr
                            onClick={t.why ? toggle : undefined}
                            className={`border-t border-slate-100 ${t.why ? "cursor-pointer hover:bg-slate-50" : ""}`}
                          >
                            <td className="whitespace-nowrap px-3 py-2 text-slate-500">{dayName(t.day - 1)}</td>
                            <td className="px-3 py-2">
                              <span className="flex items-center gap-1.5 text-slate-900">
                                <Mark className="size-3.5 shrink-0 text-slate-500" />
                                {t.side === "Bought" ? "Buy" : "Sell"}
                              </span>
                            </td>
                            <td className="max-w-48 truncate px-3 py-2 text-slate-900">
                              {reveal?.names[t.symbol] ?? t.name}
                            </td>
                            <td className="px-3 py-2 text-right">{t.shares.toLocaleString("en-CA")}</td>
                            <td className="whitespace-nowrap px-3 py-2 text-right">
                              {cur === "CAD"
                                ? money.format(t.price)
                                : `${t.price.toLocaleString("en-CA", {
                                    minimumFractionDigits: moneyFormatter(cur).decimals,
                                    maximumFractionDigits: moneyFormatter(cur).decimals,
                                  })} ${cur}`}
                            </td>
                            <td className="px-3 py-2 text-right">{money.format(cents(t.shares * t.price * t.rate))}</td>
                            <td className="px-3 py-2 text-right">
                              <span className="inline-flex items-center gap-1.5">
                                <span className={t.auto ? TAG : `${TAG_SHAPE} bg-slate-100 text-slate-600`}>
                                  {t.auto ? "Strategy" : "Manual"}
                                </span>
                                {t.why && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggle();
                                    }}
                                    aria-expanded={shown}
                                    aria-label="Why it was made"
                                    className="rounded-sm text-slate-400"
                                  >
                                    <svg
                                      aria-hidden
                                      viewBox="0 0 16 16"
                                      className={`size-3 transition-transform duration-200 ${shown ? "rotate-180" : ""}`}
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="2"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    >
                                      <path d="m4 6 4 4 4-4" />
                                    </svg>
                                  </button>
                                )}
                              </span>
                            </td>
                          </tr>
                          {t.why && (
                            <tr aria-hidden={!shown}>
                              <td colSpan={7} className="p-0">
                                <div className="legend-fold" data-closed={shown ? undefined : ""} inert={!shown}>
                                  <div>
                                    <WhyDetail why={t.why} deck={strategy} className="mx-3 mb-2.5" />
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {/* What next: a new set with the same choices, or out, back to before any set. */}
          <div {...enterSlow(2)} className="rise-in mt-5 flex flex-wrap items-center gap-2">
            <button type="button" onClick={tryAgain} className={`${DARK} ${ACTION}`}>
              <RetryMark className="size-4" />
              Try a new set
            </button>
            <button type="button" onClick={exit} className={`${LIGHT} ${ACTION}`}>
              <ExitMark className="size-4" />
              Exit
            </button>
          </div>
        </div>
      );
    }

    // (Less what was added since: a contribution isn't a gain.)
    const sinceBefore = cents(value - before.value - (addedOn(day) - addedOn(before.day)));
    const left = days - day;
    const canTrade = !pending && !recap && !ask;
    // Moving on: a day, a week or a month, each while that many days are left (all kept drawn,
    // so one no longer possible folds away rather than vanishing; see StepSlot).
    // Every pick as a card: held (its shares, worth and gain) or not (one share's price).
    const cards = picks.map((p) => {
      const shares = heldOf(p.symbol).shares;
      return {
        symbol: p.symbol,
        name: nameOf(p.symbol),
        short: aliases[p.symbol] ?? p.kind.replace(/(.)Company$/, "$1"),
        number: p.name.match(/\((\d+)\)$/)?.[1] ?? "",
        kind: p.kind,
        color: p.color,
        ink: p.ink,
        mark: p.mark,
        shares,
        value: shares ? shares * cadOf(p.symbol) : cadOf(p.symbol),
        gain: shares ? cents(shares * cadOf(p.symbol) - heldOf(p.symbol).cost) : 0,
      };
    });
    const steps = [
      { label: "Next day", days: 1, Mark: DayMark },
      { label: "Next week", days: 5, Mark: WeekMark },
      { label: "Next month", days: 21, Mark: MonthMark },
    ];
    return (
      <div
        ref={panelTop}
        data-hidden={
          ending || arriving || (tour && (tour.stage === "out" || tour.stage === "day")) ? "" : undefined
        }
        data-touring={tour ? "" : undefined}
        className="tour-panel rise-in relative mt-5 scroll-mt-24"
      >
        <div {...enter(0)}>
          <div className="flex items-baseline justify-between gap-4">
            <p className={`flex items-center gap-2 ${SECTION_TITLE}`}>
              {/* A calendar page, its date turning over as the days go by. */}
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white text-slate-900 shadow-sm ring-1 ring-slate-200">
                <svg
                  aria-hidden
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-4"
                >
                  <path d="M4.5 4.5h11a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1ZM3.5 8.5h13M7 2.5v4M13 2.5v4" />
                  <path key={day} className="calendar-tick" d="M7.5 12.5h2M11 12.5h1.5" />
                </svg>
              </span>
              <span>
                Day <Tween value={day} format={dayText} />{" "}
                <span className="font-normal text-slate-500">
                  of {days}
                  {dateOn(day) && <span key={day} className="text-fade-in">{` · ${dateOn(day)}`}</span>}
                </span>
              </span>
            </p>
            <p className="text-sm text-slate-500">
              Account{" "}
              <span className="text-lg font-semibold tabular-nums text-slate-900">
                <Tween value={value} format={moneyText} />
              </span>
            </p>
          </div>
          {/* How far through the test, filling up day by day. */}
          <div className="mt-2 h-1.5 overflow-hidden rounded-xs bg-slate-200">
            <div
              className="h-full rounded-xs bg-slate-900 transition-[width] duration-[600ms] ease-out"
              style={{ width: `${(day / days) * 100}%` }}
            />
          </div>
          {/* The strategy brought in (kept for the whole test): on (trading for you) or off (you
              trade), how often its summary comes up, and what it did last. */}
          {strategy && (
            <div className="mt-4 rounded-lg bg-white px-3 py-2.5 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`${LABEL} mr-1`}>Strategy</span>
                <span className="min-w-0 truncate text-sm font-semibold text-slate-900">
                  {strategy.name.trim() || "Untitled strategy"}
                </span>
                <span id="summary-every-test" className={`${LABEL} ml-auto`}>
                  Summary
                </span>
                <SlideTabs
                  options={SUMMARY_OPTIONS}
                  value={summaryEvery}
                  onChange={setSummaryEvery}
                  labelledBy="summary-every-test"
                  size="xs"
                />
                <div className="flex flex-col items-stretch gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (auto) showPending();
                      setAuto(!auto);
                    }}
                    disabled={rushing}
                    aria-pressed={auto}
                    className={`${auto ? LIGHT : DARK} ${ACTION} justify-center`}
                  >
                    {auto ? "Stop auto-trading" : "Start auto-trading"}
                  </button>
                  {/* The strategy trades every day left at once, and the test finishes. */}
                  <button
                    type="button"
                    onClick={() => {
                      pendingRecap.current = null;
                      setPeriodActs([]);
                      setRushing(true);
                      setAuto(true);
                    }}
                    disabled={rushing || busy || day >= days}
                    className={`${LIGHT} ${ACTION} justify-center`}
                  >
                    <ChipMark className="size-4" />
                    Run Strategy to Completion
                  </button>
                </div>
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                {auto
                  ? "Auto-trading is on: the strategy trades each day and advances the test."
                  : "Manual trading. Select Start auto-trading to have the strategy trade for you."}
              </p>
              {decision && (
                <ul
                  key={decision.key}
                  className="text-fade-in mt-2 space-y-0.5 border-t border-slate-100 pt-2 text-xs text-slate-700"
                >
                  <li className="text-slate-500">Day {decision.day}:</li>
                  {decision.notes.map((n, i) => (
                    <li key={i}>{n.text}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* The picks: each one's price, the day's change and the shares held; choosing one
            shows its chart and its order tickets below. */}
        <div {...enter(1)} className="rise-in mt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className={`${PANEL_TITLE}`}>
              Investment universe
            </p>
          </div>
          <div className="mt-2">
            <PickBoard
              chosen={swapTo ?? pick.symbol}
              onChoose={choosePick}
              // Beside the filters: what the badges mean, in a pop-up, the chosen pick's
              // mark and colour picked out.
              info={
                <BadgeInfo
                  labelled
                  mark={pick.kind}
                  colour={NAICS_GROUPS.find((g) => g.name === pick.sector)?.code ?? null}
                />
              }
              picks={picks.map((p) => {
                const then = lastOf(p.symbol);
                const now = priceOf(p.symbol);
                return {
                  symbol: p.symbol,
                  name: nameOf(p.symbol),
                  kind: p.kind,
                  color: p.color,
                  ink: p.mark,
                  naics: NAICS_GROUPS.find((g) => g.name === p.sector)?.code ?? null,
                  country: p.country,
                  fund: p.kind === "ETF",
                  currency: p.currency,
                  price: now,
                  rate: rateOf(p.symbol),
                  cadMove: cadMoveOf(p.symbol),
                  move: day > 1 && then ? ((now - then) / then) * 100 : null,
                  held: heldOf(p.symbol).shares,
                };
              })}
            />
          </div>
        </div>

        {/* The pick shown: its name, its general figures and its chart. Choosing another, its
            parts slide in from that side as they fade up (.pick-swap-in), and the space they
            take eases to the new size rather than jumping. */}
        <div ref={shownTop} {...enter(2)} className="rise-in mt-5 scroll-mt-24">
          <EaseHeight changeKey={pick.symbol} duration={600}>
            <div
              key={pick.symbol}
              className={`pick-swap-in ${swapTo ? "pick-swap-out" : ""}`}
              style={{ "--dir": swapDir } as React.CSSProperties}
            >
              <div className="flex items-baseline justify-between gap-4">
                <AliasName
                  symbol={pick.symbol}
                  name={pick.name}
                  className="text-base font-semibold text-slate-900"
                />
                {/* Its price, in the currency it trades in, with its symbol as Search has it ("US$67.40"),
                    its code beside it; never squeezed onto more lines, even with the alias box open. */}
                {unlisted ? (
                  <p className="shrink-0 whitespace-nowrap rounded-md bg-amber-50 px-2 py-0.5 text-sm font-semibold text-amber-800">
                    Listed {longDay(pick.from)}
                  </p>
                ) : (
                  <p className="shrink-0 whitespace-nowrap text-sm text-slate-500">
                    Price{" "}
                    <span className="text-lg font-semibold tabular-nums text-slate-900">
                      <Tween value={price} format={priceText} />
                    </span>
                    {pick.currency && (
                      <span className="ml-1 rounded-sm bg-slate-200 px-1 py-px text-[10px] font-bold text-slate-700">
                        {pick.currency}
                      </span>
                    )}
                  </p>
                )}
              </div>
              {/* Its general info, as the Search page's About has it (but with its name hidden):
                folded to begin with, a line saying it opens. */}
              <PickInfo
                pick={pick}
                day={day}
                open={infoOpen}
                openings={infoOpenings}
                onToggle={() => {
                  if (!infoOpen) setInfoOpenings((n) => n + 1);
                  setInfoOpen(!infoOpen);
                }}
              />
              <div ref={chartTop} className="scroll-mt-24" />
              {/* (Listed late: its chart from its first day, once it has one.) */}
              {unlisted ? (
                <p className="mt-4 rounded-lg bg-white px-3 py-6 text-center text-sm text-slate-500 shadow-sm">
                  {`Not listed yet. It can be traded from ${longDay(pick.from)} (Day ${pick.offset + 1}).`}
                </p>
              ) : (
                <SandboxChart
                  symbol={pick.symbol}
                  replay={replay}
                  history={history[pick.symbol] ?? []}
                  prices={ownDays(pick.symbol, prices[pick.symbol] ?? [])}
                  yearStarts={ownYears(pick.symbol, yearStarts[pick.symbol] ?? [], history[pick.symbol]?.length ?? 0)}
                  trades={trades.filter((t) => t.symbol === pick.symbol)}
                  // A price in another currency, as its figure alone (its currency is named above).
                  format={foreign ? (x) => plainText(x, pick.currency) : undefined}
                  range={chartRange}
                  onRange={setChartRange}
                  scope={chartScope}
                  onScope={setChartScope}
                />
              )}
            </div>
          </EaseHeight>
        </div>

        {/* Where the money is: the cash, what is invested, the account, and the change since
            the last move; then what is held, as a deck of cards. */}
        <div {...enter(3)} className="rise-in mt-5 border-t border-slate-200 pt-4">
          <dl className="mt-0 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <Stat
              label="Cash"
              value={
                <span className="block">
                  {/* Each currency held (CAD always), with its flag. */}
                  {currencies
                    .filter((c) => c === "CAD" || Math.abs(wallet[c] ?? 0) >= 0.005)
                    .map((c) => (
                      <span key={c} className="flex items-center gap-1.5">
                        <Flag code={c} className="size-3.5" />
                        <Tween
                          value={wallet[c] ?? 0}
                          format={(x) => nativeText(x, c === "CAD" ? "CAD" : c)}
                        />
                        {c === "CAD" && <span className="text-[10px] font-bold text-slate-500">CAD</span>}
                      </span>
                    ))}
                </span>
              }
              note={
                currencies.some((c) => c !== "CAD" && Math.abs(wallet[c] ?? 0) >= 0.005) ? (
                  <>
                    {"≈ "}
                    <Tween value={cashCad} format={moneyText} />
                    {" in CAD, all of it"}
                  </>
                ) : undefined
              }
            />
            <Stat label="Invested" value={<Tween value={invested} format={moneyText} />} />
            <Stat
              label="Account value"
              value={<Tween value={value} format={moneyText} />}
              note={
                <span className={`transition-colors duration-500 ${tone(sinceStart)}`}>
                  <Tween value={sinceStart} format={pctText} /> since Day 1
                </span>
              }
            />
            <Stat
              label={before.day ? `Since Day ${before.day}` : "Since the start"}
              value={
                <span className={`transition-colors duration-500 ${tone(sinceBefore)}`}>
                  <Tween value={sinceBefore} format={changeText} />
                </span>
              }
              note={<Tween value={before.value ? (sinceBefore / before.value) * 100 : 0} format={pctText} />}
            />
          </dl>

          {/* What was just done with the cash (an exchange made to pay, a sale kept in its
              currency), coming in anew each time and going by itself. */}
          {moneyNote && (
            <p
              key={moneyNote.key}
              role="status"
              className={`notice-in mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-xs shadow-md ${
                moneyNote.dividend ? "bg-green-50 text-green-900 ring-1 ring-green-600/25" : "bg-slate-900 text-white"
              }`}
            >
              {moneyNote.dividend ? (
                // A coin dropping into place, turning over as it lands.
                <DividendMark className="coin-drop mt-px size-4 text-green-700" />
              ) : (
                <svg
                  aria-hidden
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="mt-px size-4 shrink-0"
                >
                  <path d="M3.5 7.5h12M12.5 4.5l3 3-3 3M16.5 12.5h-12M7.5 9.5l-3 3 3 3" />
                </svg>
              )}
              <span className="min-w-0 flex-1">{moneyNote.text}</span>
              <button
                type="button"
                onClick={() => setMoneyNote(null)}
                aria-label="Dismiss"
                className={`shrink-0 rounded-sm px-1 ${moneyNote.dividend ? "text-green-800/60 hover:text-green-900" : "text-white/70 hover:text-white"}`}
              >
                ×
              </button>
            </p>
          )}

          {/* For the pick shown, in another currency than CAD: its price there times the day's
              rate, and its rate over the same days as its price; then the exchange. Changing the
              pick, it fades out and in with the pick's other parts, and the space it takes eases
              open or shut (as it comes or goes, between a pick in CAD and one not). */}
          <EaseHeight changeKey={pick.symbol} duration={600}>
            {foreign && (
              <div
                key={pick.symbol}
                className={`pick-swap-in pt-3 ${swapTo ? "pick-swap-out" : ""}`}
                style={{ "--dir": swapDir } as React.CSSProperties}
              >
                {/* In another currency: its price there, today's exchange rate, and so its price in
                CAD; then today's change on its price alone, and with the rate's move too. */}
                {foreign && (
                  <FxStrip
                    day={day}
                    price={price}
                    currency={pick.currency}
                    rate={rate}
                    pricePct={
                      day > 1 && lastOf(pick.symbol)
                        ? ((price - lastOf(pick.symbol)) / lastOf(pick.symbol)) * 100
                        : null
                    }
                    cadPct={cadMoveOf(pick.symbol)}
                  />
                )}
                {/* In another currency than CAD: its rate to CAD over the same days, folded to
                begin with. */}
                {foreign && !unlisted && rateHistory[pick.symbol] && (
                  <FxChart
                    symbol={pick.symbol}
                    day={day}
                    currency={pick.currency}
                    history={rateHistory[pick.symbol].rates}
                    rates={ownDays(pick.symbol, rates[pick.symbol] ?? [])}
                    // Where years begin: the history's, then the test's (as the price chart has
                    // them, moved to the rate's history's length).
                    yearStarts={[
                      ...rateHistory[pick.symbol].yearStarts,
                      ...ownYears(pick.symbol, yearStarts[pick.symbol] ?? [], history[pick.symbol]?.length ?? 0)
                        .filter((i) => i >= (history[pick.symbol]?.length ?? 0))
                        .map(
                          (i) =>
                            i - (history[pick.symbol]?.length ?? 0) + rateHistory[pick.symbol].rates.length,
                        ),
                    ]}
                    range={chartRange}
                    onRange={setChartRange}
                    scope={chartScope}
                    onScope={setChartScope}
                  />
                )}
              </div>
            )}
          </EaseHeight>

          {/* Exchanging currencies, whenever the player likes, at the day's rates. */}
          {currencies.length > 1 && (
            <ExchangePanel
              day={day}
              wallet={wallet}
              currencies={currencies}
              fxNow={fxNow}
              exchanges={exchanges}
              usable={canTrade}
              onExchange={exchange}
            />
          )}

          {/* What is held, as a hand of cards, and the picks not held, as a deck to draw from
              (HoldingsDeck); clicking a card chooses its pick. */}
          <div ref={handTop} className="mt-5 scroll-mt-40">
            {/* In the design and colour of the strategy brought in, if any (else Classic, each
                back in its pick's colour). */}
            <DeckDesign value={strategy ? { back: deckBack(strategy), color: deckColor(strategy) } : { back: DEFAULT_BACK }}>
              <HoldingsDeck
                cards={cards.filter((c) => c.shares > 0)}
                pile={cards.filter((c) => c.shares === 0)}
                selected={swapTo ?? pick.symbol}
                // A card held or drawn, clicked: its pick shown, the page gliding up to it.
                onSelect={(symbol) => choosePick(symbol, toShown())}
                onView={(symbol) => choosePick(symbol, toShown())}
              />
            </DeckDesign>
          </div>
        </div>

        {/* Trading the pick shown: likewise, a beat behind. */}
        <div {...enter(4)} className="rise-in mt-5">
          <EaseHeight changeKey={pick.symbol} duration={600}>
            {/* Trading it at the day's price: a ticket to buy and a ticket to sell, side by side
              (where the money is shows once, above the holdings). */}
            <div className="mt-3 rounded-lg bg-white p-4 shadow-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                {(["Bought", "Sold"] as const).map((side) => (
                  <OrderTicket
                    key={side}
                    side={side}
                    text={ticket[side]}
                    size={sizes[side]}
                    most={side === "Bought" ? affordable : shares}
                    price={price}
                    format={(x) => nativeText(x, pick.currency)}
                    box={boxes[side]}
                    locked={working !== side}
                    onActivate={() => {
                      setWorking(side);
                      setError(null);
                    }}
                    usable={canTrade && !unlisted}
                    onText={(text) => {
                      setOrders((o) => ({
                        ...o,
                        [pick.symbol]: { ...(o[pick.symbol] ?? NO_ORDERS), [side]: text },
                      }));
                      setError(null);
                    }}
                    onStep={(change) => step(side, change)}
                    onReview={() => request(side, sizes[side])}
                  />
                ))}
              </div>
              <Notice message={error} attempt={errors} />
            </div>
          </EaseHeight>
        </div>

        {/* Every trade so far, to read by holding and by day (TradeLog). */}
        <div {...enter(5)} className="rise-in mt-5">
          <TradeLog
            trades={ledger}
            looks={Object.fromEntries(
              picks.map((p) => [
                p.symbol,
                { kind: p.kind, color: p.color, ink: p.mark, currency: p.currency },
              ]),
            )}
            nameOf={nameOf}
          />
        </div>

        {/* Moving on: by a day, a week or a month while that many are left; then finishing. */}
        <div
          {...enter(5)}
          className="rise-in mt-4 flex flex-wrap items-center justify-end gap-y-2 border-t border-slate-200 pt-4"
        >
          {/* Leaving the test early (it asks first: nothing done in it is kept). */}
          <button
            type="button"
            onClick={() => setQuitting(true)}
            disabled={
              pending || recap !== null || tour !== null || ask !== null
            }
            className={`${LIGHT} ${ACTION} ${lastRecap ? "" : "mr-auto"}`}
          >
            <ExitMark className="size-4" />
            Exit
          </button>
          {reports.length > 0 && (
            <button
              type="button"
              onClick={() => setOpenReport(reports.length - 1)}
              disabled={pending || recap !== null || tour !== null || ask !== null || openReport !== null}
              className={`${LIGHT} ${ACTION} ${lastRecap ? "" : "mr-auto"}`}
            >
              <ReportMark className="size-4" />
              Last report
            </button>
          )}
          {lastRecap && (
            <button
              type="button"
              onClick={() => setRecap({ ...lastRecap, timed: false })}
              disabled={
                pending || recap !== null || tour !== null || ask !== null
              }
              className={`${LIGHT} ${ACTION} mr-auto`}
            >
              <MoonMark className="size-4" />
              Last summary
            </button>
          )}
          {pending && (
            <span className="ml-2 flex items-center gap-2 text-sm text-slate-500">
              <DiamondLoader className="size-3.5" />
              Loading…
            </span>
          )}
          {steps.map((s, i) => (
            <StepSlot key={s.label} on={s.days <= left}>
              <button
                type="button"
                onClick={() => goTo(day + s.days)}
                disabled={s.days > left || pending || recap !== null || tour !== null || ask !== null || auto}
                className={`${i === 0 ? DARK : LIGHT} ${ACTION}`}
              >
                <s.Mark className="size-4" />
                {s.label}
              </button>
            </StepSlot>
          ))}
          <StepSlot on={left === 0}>
            <button
              type="button"
              onClick={() => setFinishing(true)}
              disabled={left !== 0 || recap !== null || tour !== null}
              className={`${DARK} ${ACTION}`}
            >
              <FinishMark className="size-4" />
              Finish
            </button>
          </StepSlot>
        </div>
        {tour && (tour.stage === "day" || tour.stage === "in") && (
          <DaysPassed recap={tour.recap} leaving={tour.stage === "in"} />
        )}
        {rushing && strategy && (
          <Backtesting
            name={strategy.name.trim() || "Your strategy"}
            day={day}
            days={days}
            onStop={() => {
              setRushing(false);
              setAuto(false);
              rushDays.current = null;
            }}
          />
        )}
        {considering && strategy && (
          <Considering
            key={day}
            name={strategy.name.trim() || "Your strategy"}
            day={day}
            onStop={() => {
              showPending();
              setAuto(false);
            }}
          />
        )}
        {tour?.stage === "walk" && (
          <TourGuide
            recap={tour.recap}
            at={tour.at}
            leaving={tour.leaving}
            onSkip={() => endTour(tour.recap)}
          />
        )}
        {recap && <RecapCard recap={recap} leaving={recapLeaving} onDone={moveOn} deck={strategy} />}
        {openReport !== null && reports[openReport] && (
          <StrategyReport
            report={reports[openReport]}
            trades={reportTrades}
            onClose={() => setOpenReport(null)}
            blind={!choices.custom}
            nameOf={nameOf}
          />
        )}
        {finishing && (
          <FinishCard days={days} start={putIn} end={value} leaving={finishLeaving} onDone={finish} />
        )}
        {quitting && <QuitCard day={day} trades={trades.length} leaving={quitLeaving} onDone={quit} />}
        {ask && (
          <ConfirmTrade
            ask={ask}
            day={day}
            price={priceOf(ask.symbol)}
            rate={rateOf(ask.symbol)}
            currency={picks.find((p) => p.symbol === ask.symbol)?.currency ?? null}
            cash={cashCad}
            cad={wallet.CAD ?? 0}
            held={wallet[currencyOf(ask.symbol)] ?? 0}
            payment={ask.side === "Bought" ? paymentFor(ask.symbol, ask.shares) : null}
            shares={heldOf(ask.symbol).shares}
            leaving={askLeaving}
            onDone={settle}
          />
        )}
      </div>
    );
  }
}

// For a pick in another currency than CAD, under its name: its price in that currency, times
// the day's exchange rate, makes its price in CAD, as three tiles; then today's change, on its
// price alone and with the exchange rate's move too (what a holding of it did in CAD). The
// figures count to each new day's.
function FxStrip({
  day,
  price,
  currency,
  rate,
  pricePct,
  cadPct,
}: {
  day: number;
  price: number;
  currency: string | null;
  rate: number;
  pricePct: number | null;
  cadPct: number | null;
}) {
  const tile = "min-w-0 flex-1 rounded-lg bg-white px-3 py-2 shadow-sm ring-1 ring-slate-200";
  const sign = "shrink-0 self-center text-sm font-semibold text-slate-400";
  return (
    <div className="mt-3 text-sm tabular-nums">
      <div className="flex items-stretch gap-2">
        <div className={tile}>
          <p
            className="flex items-center gap-1.5 text-[11px] text-slate-500"
            title={
              currency
                ? `${currencyName(currency)}${usedIn(currency) ? `, used in ${usedIn(currency)}` : ""}`
                : undefined
            }
          >
            <span className="truncate">Price in {currency}</span>
          </p>
          <p className="font-semibold text-slate-900">
            <Tween value={price} format={(x) => plainText(x, currency)} />
            <span className="ml-1 text-[10px] font-bold text-slate-500">{currency}</span>
          </p>
        </div>
        <span aria-hidden className={sign}>
          ×
        </span>
        <div className={tile}>
          <p className="text-[11px] text-slate-500">Exchange rate, Day {day}</p>
          <p className="font-semibold text-slate-900">
            <Tween value={rate} format={(x) => rateText(x, currency)} />
          </p>
        </div>
        <span aria-hidden className={sign}>
          =
        </span>
        <div className={`${tile} ring-slate-900`}>
          <p className="text-[11px] text-slate-500">Price in CAD</p>
          <p className="font-semibold text-slate-900">
            <Tween value={price * rate} format={moneyText} />
          </p>
        </div>
      </div>
      {pricePct !== null && cadPct !== null && (
        <p className="mt-1.5 flex flex-wrap justify-end gap-x-4 text-xs text-slate-500">
          <span>
            {`Day ${day}, price alone `}
            <span className={`font-semibold ${tone(pricePct)}`}>
              <Tween value={pricePct} format={pctText} />
            </span>
          </span>
          <span>
            With the exchange rate{" "}
            <span className={`font-semibold ${tone(cadPct)}`}>
              <Tween value={cadPct} format={pctText} />
            </span>
          </span>
        </p>
      )}
    </div>
  );
}

// The chosen pick's general info, above its chart, as the Search page's About has it but with
// nothing that names it (its name, its website): its sector (its badge and NAICS group), its
// industry and place, what it does, and its figures with what funds it; for an ETF, what it
// holds instead (EtfHoldings), its holdings' names hidden. Folded away to begin
// with under a line saying what it holds; its Fold / Open button (or that line) opens it, and
// it stays open or folded as other picks are chosen.
function PickInfo({
  pick,
  day,
  open,
  openings,
  onToggle,
}: {
  pick: Pick;
  day: number;
  open: boolean;
  openings: number;
  onToggle: () => void;
}) {
  const f = pick.figures;
  const funded =
    f && f.totalAssets && f.totalLiabilities !== null && f.totalAssets > 0
      ? Math.min(100, Math.max(0, (f.totalLiabilities / f.totalAssets) * 100))
      : null;
  return (
    <div className="mt-2 rounded-lg bg-white px-3 py-2.5 shadow-sm">
      <div className="flex items-center gap-3">
        <span
          className="kind-badge grid size-8 shrink-0 place-items-center rounded-full shadow-sm"
          style={{ background: pick.color, color: pick.mark, ["--badge" as string]: pick.color }}
        >
          <KindMark kind={pick.kind} className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900">General info</span>
          <span className="block truncate text-xs text-slate-500">
            {open
              ? pick.line || "About this pick"
              : (pick.sector ?? (pick.kind === "ETF" ? "A fund" : "Sector unknown"))}
          </span>
        </div>
        <FoldButton open={open} controls={`info-${pick.symbol}`} onClick={onToggle} className="text-xs" />
      </div>
      <div
        id={`info-${pick.symbol}`}
        className="legend-fold"
        data-closed={open ? undefined : ""}
        inert={!open}
      >
        <div>
          <dl className="mt-3 grid gap-x-6 gap-y-2.5 border-t border-slate-100 pt-3 text-xs sm:grid-cols-2">
            <div className="legend-row" style={{ "--d": open ? "60ms" : "0ms" } as React.CSSProperties}>
              <dt className="text-slate-500">Sector</dt>
              <dd className="font-semibold text-slate-900">
                {pick.sector ?? (pick.kind === "ETF" ? "A fund (no NAICS group)" : "Unknown")}
              </dd>
            </div>
            <div className="legend-row" style={{ "--d": open ? "100ms" : "0ms" } as React.CSSProperties}>
              <dt className="text-slate-500">Industry</dt>
              <dd className="font-semibold text-slate-900">{pick.industry ?? "—"}</dd>
            </div>
            {/* Where it is from, by its country's flag, as the Search page's About has it: where
                a company is based, or where a fund is listed. */}
            <div className="legend-row" style={{ "--d": open ? "110ms" : "0ms" } as React.CSSProperties}>
              <dt className="text-slate-500">{pick.kind === "ETF" ? "Listed in" : "Based in"}</dt>
              <dd className="font-semibold text-slate-900">
                {pick.place ? <Place place={pick.place} country={pick.country} /> : "—"}
              </dd>
            </div>
            {/* The currency it trades in, and where that currency is from, by its flag. */}
            {pick.currency && (
              <div className="legend-row" style={{ "--d": open ? "120ms" : "0ms" } as React.CSSProperties}>
                <dt className="text-slate-500">Trades in</dt>
                <dd className="flex items-center gap-1.5 font-semibold text-slate-900">
                  <Flag code={pick.currency} className="size-3.5" />
                  {`${pick.currency} · ${currencyName(pick.currency)}`}
                  {usedIn(pick.currency) && (
                    <span className="font-normal text-slate-500">{`used in ${usedIn(pick.currency)}`}</span>
                  )}
                </dd>
              </div>
            )}
            {pick.about && (
              <div
                className="legend-row sm:col-span-2"
                style={{ "--d": open ? "140ms" : "0ms" } as React.CSSProperties}
              >
                <dt className="text-slate-500">What it does</dt>
                <dd className="mt-0.5 line-clamp-4 text-slate-700">{pick.about}</dd>
              </div>
            )}
          </dl>
          <div
            className="legend-row mt-3 border-t border-slate-100 pt-3"
            style={{ "--d": open ? "180ms" : "0ms" } as React.CSSProperties}
          >
            {f ? (
              <>
                <FigureRow figures={f} />
                {funded !== null && (
                  <div className="mt-2.5">
                    <p className="text-xs text-slate-500">Funded by</p>
                    <div className="mt-1 flex h-2 overflow-hidden rounded-xs bg-slate-200">
                      <div
                        className="h-full rounded-xs bg-slate-700 transition-[width] duration-700 ease-out"
                        style={{ width: open ? `${funded}%` : "0%" }}
                      />
                    </div>
                    <p className="mt-1 flex justify-between text-[11px] tabular-nums text-slate-600">
                      <span>Liabilities {Math.round(funded)}%</span>
                      <span>Equity {100 - Math.round(funded)}%</span>
                    </p>
                  </div>
                )}
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Today&apos;s figures
                  {f.balanceDate ? ` (balance sheet as of ${figureDay(f.balanceDate)})` : ""}, not from your
                  test&apos;s stretch of time: none are on record for then.
                </p>
              </>
            ) : (
              <>
                <div>
                  {/* Fetched while still folded (and again each new day), so it is ready, at its
                      full size, as the info opens, and stays as it folds; its map slides in
                      afresh at each opening. */}
                  <EtfHoldings
                    entry={{ symbol: pick.symbol, from: pick.from }}
                    day={day}
                    name={pick.name}
                    country={pick.country}
                    replay={openings}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// A company's general figures in a row, above its chart: revenue, total assets, total
// liabilities and employees, counting up as they come into view.
function FigureRow({ figures }: { figures: NonNullable<Figures> }) {
  const items: [string, string][] = [
    ["Total assets", amountText(figures.totalAssets, figures.currency)],
    ["Revenue", amountText(figures.revenue, figures.currency)],
    ["Total liabilities", amountText(figures.totalLiabilities, figures.currency)],
    ["Employees", figureCount(figures.employees)],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs tabular-nums sm:grid-cols-4">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-slate-500">{label}</dt>
          <dd className="text-sm font-semibold text-slate-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// The card that asks before the test is left early, over the trading panel (which it dims),
// as the order card does: a warning that nothing done in the test is kept (how far it got,
// how many trades), and that the set-up comes back with the same picks and choices. Keep
// testing (or Escape, or a click beside it) closes it; Exit leaves.
function QuitCard({
  day,
  trades,
  leaving,
  onDone,
}: {
  day: number;
  trades: number;
  leaving: boolean;
  onDone: (confirmed: boolean) => void;
}) {
  // Opened with the keyboard on the safe choice.
  const button = useRef<HTMLButtonElement>(null);

  return (
    <Popup
      label="Leave the test?"
      leaving={leaving}
      onClose={() => onDone(false)}
      initialFocus={button}
      className="max-w-sm overflow-hidden p-5"
    >
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-red-50 text-red-600">
          <WarnMark className="warn-pop size-5" />
        </span>
        <div>
          <p className={`${LABEL}`}>
            Day {day} · leaving early
          </p>
          <p className={SECTION_TITLE}>Leave the test?</p>
        </div>
      </div>
      <p className="rise-in mt-4 text-sm text-slate-600" style={{ animationDelay: "100ms" }}>
        Your progress won&apos;t be saved:{" "}
        {day > 1 ? `the ${day - 1} ${day === 2 ? "day" : "days"} gone by` : "this day"}
        {trades ? ` and your ${trades} ${trades === 1 ? "trade" : "trades"}` : ""} will be lost.
      </p>
      <p className="rise-in mt-2 text-sm text-slate-600" style={{ animationDelay: "170ms" }}>
        You&apos;ll go back to the set-up with the same picks and choices, ready to start again.
      </p>
      <div className="rise-in mt-5 flex gap-2" style={{ animationDelay: "240ms" }}>
        <button
          ref={button}
          type="button"
          onClick={() => onDone(false)}
          className={`${DARK} ${ACTION} flex-1 justify-center`}
        >
          Keep testing
        </button>
        <button
          type="button"
          onClick={() => onDone(true)}
          className={`${LEAVE} ${ACTION} flex-1`}
        >
          <ExitMark className="size-4" />
          Exit
        </button>
      </div>
    </Popup>
  );
}

// One of the test's move-on buttons (Next day / week / month, Finish), kept in place while it
// isn't possible so it can come and go smoothly: it fades and shrinks, then folds its width
// away (the others sliding over to fill it); coming back, it opens out, then fades in
// (.step-slot in globals.css). The gap before it is its own, folding away with it.
function StepSlot({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <div className="step-slot" data-on={on} aria-hidden={!on} inert={!on}>
      <div>{children}</div>
    </div>
  );
}

// The days passed, shown on their own in the middle of the screen while the test is faded out:
// a day, week or month's mark, how long passed, and the day counting from the old to the new.
// It springs in, and fades as the test comes back.
function DaysPassed({ recap, leaving }: { recap: Recap; leaving: boolean }) {
  const { from, to } = recap;
  const passed = to - from;
  const Mark = passed === 1 ? MoonMark : passed <= 5 ? WeekMark : MonthMark;
  const [after, setAfter] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setAfter(true), 350);
    return () => window.clearTimeout(timer);
  }, []);
  return createPortal(
    <div
      role="status"
      className="pointer-events-none fixed inset-0 z-40 grid place-items-center p-4"
    >
      <div
        data-leaving={leaving || undefined}
        className="days-passed flex flex-col items-center rounded-2xl border border-slate-200 bg-white px-10 py-7 text-center shadow-xl shadow-slate-900/10"
      >
        <span className="test-mark-live grid size-14 place-items-center rounded-full bg-slate-100 text-slate-900">
          <Mark className="size-7" />
        </span>
        <p className={`mt-3 ${LABEL}`}>{passedText(passed)}</p>
        <p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">
          Day <Tween value={after ? to : from} format={dayText} />
        </p>
        <p className="mt-1 text-sm tabular-nums text-slate-500">
          from Day {from}
        </p>
      </div>
    </div>,
    document.body,
  );
}

// The guide at the foot of the screen while the page walks through the charts of the picks
// held: the holding come to (its name and shares), how its price moved over the days, and what
// that made or lost, with a dot for each holding and a Skip button (or Escape) to go straight to
// the recap. It rises in, its words fade from one holding to the next, and it sinks away as the
// recap comes up.
// While the strategy runs to completion: a pop-up with the chip at work (ChipMark), how far it has got, and a button to stop it (you trade from there).
function Backtesting({
  name,
  day,
  days,
  onStop,
}: {
  name: string;
  day: number;
  days: number;
  onStop: () => void;
}) {
  const stop = useRef<HTMLButtonElement>(null);
  return (
    <Popup
      label="Running strategy to completion"
      onClose={onStop}
      initialFocus={stop}
      className="max-w-xs p-6 text-center"
    >
      <div role="status" className="flex flex-col items-center">
        <ChipMark className="test-mark-busy size-14 text-slate-900" />
        <p className="mt-5 font-semibold text-slate-900">
          Running strategy to completion
        </p>
        <p className="mt-0.5 truncate text-sm text-slate-500">{name}</p>
        <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-slate-900 transition-[width] duration-300 ease-out"
            style={{ width: `${(day / days) * 100}%` }}
          />
        </div>
        <p className="mt-2 text-xs tabular-nums text-slate-500">
          Day {day} of {days}
        </p>
        <button
          ref={stop}
          type="button"
          onClick={onStop}
          className={`${LIGHT} ${ACTION} mt-4`}
        >
          Stop
        </button>
      </div>
    </Popup>
  );
}

// While a strategy considers the day (THINK_MS): a card at the foot of the screen saying so, a
// bar filling as it does, and a button to take over (the strategy goes off, and you trade).
function Considering({ name, day, onStop }: { name: string; day: number; onStop: () => void }) {
  return createPortal(
    <div
      role="status"
      className="tour-guide fixed inset-x-0 bottom-5 z-40 mx-auto w-[min(26rem,calc(100%-2rem))] rounded-xl border border-slate-200 bg-white/95 p-3 pl-4 shadow-xl shadow-slate-900/10 backdrop-blur"
    >
      <div className="flex items-center gap-3">
        <DiamondLoader className="size-4 shrink-0" />
        <p className="min-w-0 flex-1 text-sm">
          <span className="block truncate font-semibold text-slate-900">{name}</span>
          <span className="text-slate-500">Considering Day {day}…</span>
        </p>
        <button
          type="button"
          onClick={onStop}
          className={`${LIGHT} ${ACTION} shrink-0`}
        >
          Stop auto-trading
        </button>
      </div>
      <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-slate-100">
        <div className="considering-bar h-full rounded-full bg-slate-900" style={{ animationDuration: `${THINK_MS}ms` }} />
      </div>
    </div>,
    document.body,
  );
}

function TourGuide({
  recap,
  at,
  leaving,
  onSkip,
}: {
  recap: Recap;
  at: number;
  leaving: boolean;
  onSkip: () => void;
}) {
  const { positions } = recap;
  const p = positions[at];
  const priceOf = (x: number) => (p.foreign ? `${plainText(x, p.currency)} ${p.currency}` : money.format(x));
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onSkip();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onSkip]);
  return createPortal(
    <div
      role="status"
      data-leaving={leaving || undefined}
      className="tour-guide fixed inset-x-0 bottom-5 z-40 mx-auto flex w-[min(30rem,calc(100%-2rem))] items-center gap-3 rounded-xl border border-slate-200 bg-white/95 p-3 pl-4 shadow-xl shadow-slate-900/10 backdrop-blur"
    >
      <div key={at} className="text-fade-in min-w-0 flex-1">
        <p className={`flex items-baseline justify-between gap-3 ${LABEL}`}>
          <span>
            Your holdings · {at + 1} of {positions.length}
          </span>
          <span className="normal-case tracking-normal">You made (CAD)</span>
        </p>
        <p className="flex items-baseline justify-between gap-3 text-sm">
          <span className="min-w-0 truncate">
            <span className="font-semibold text-slate-900">{p.name}</span>{" "}
            <span className="text-slate-500">
              · {p.shares.toLocaleString("en-CA")} {sharesWord(p.shares)}
            </span>
          </span>
          <span className={`shrink-0 font-semibold tabular-nums ${tone(p.gain)}`}>{changeText(p.gain)}</span>
        </p>
        <p className="flex items-baseline gap-2 text-xs tabular-nums text-slate-500">
          <span>
            {priceOf(p.startPrice)} <span className="text-slate-400">→</span>{" "}
            <span className="font-semibold text-slate-900">{priceOf(p.endPrice)}</span>
          </span>
          <span className={`font-semibold ${tone(p.pricePct)}`}>{pctText(p.pricePct)}</span>
        </p>
        <span aria-hidden className="mt-1.5 flex gap-1">
          {positions.map((_, i) => (
            <span
              key={i}
              className={`h-1 rounded-xs transition-all duration-500 ease-out ${
                i === at ? "w-4 bg-slate-900" : i < at ? "w-1.5 bg-slate-400" : "w-1.5 bg-slate-200"
              }`}
            />
          ))}
        </span>
      </div>
      <button type="button" onClick={onSkip} className={`${LIGHT} ${ACTION} shrink-0`}>
        {at === positions.length - 1 ? "Summary" : "Skip"}
      </button>
    </div>,
    document.body,
  );
}

// Why a strategy did something (lib/strategyRun.ts): the card that did it and how often that card
// checks, then each of its conditions, ticked or crossed, with its figure that day, and why
// that pick was chosen.
function WhyDetail({ why, deck, className = "" }: { why: Why; deck?: Strategy | null; className?: string }) {
  // The card shown below the row: the one that did it, until another is clicked.
  const [picked, setPicked] = useState(why.number !== undefined ? why.number - 1 : -1);
  const cards = deck && why.number !== undefined ? deck.rules : [];
  const other = picked >= 0 && picked + 1 !== why.number ? cards[picked] : undefined;
  return (
    <div className={`rounded-md bg-slate-50 px-2.5 py-2 text-xs text-slate-600 ${className}`}>
      {/* The strategy's cards, as on the Strategies page (the same size): the one that did it lifted,
          ringed and tagged, the others greyed out. Clicking one shows its rule below. */}
      {deck && cards.length > 0 && (
        <div className="-mx-1 mb-2 flex gap-2.5 overflow-x-auto px-1 pb-2 pt-5">
          {cards.map((r, i) => {
            const used = i + 1 === why.number;
            const shown = i === picked;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setPicked(i)}
                aria-pressed={shown}
                aria-label={`Card ${i + 1}: ${r.name.trim() || "Untitled card"}`}
                className={`relative shrink-0 rounded-xl transition-[opacity,filter] duration-200 ${
                  used || shown ? "" : "opacity-45 grayscale hover:opacity-80"
                } ${shown && !used ? "ring-2 ring-slate-400 ring-offset-2" : ""}`}
                style={{ width: CARD_W, height: CARD_H }}
              >
                <span className="pointer-events-none block size-full">
                  <DeckDesign value={{ back: deckBack(deck) }}>
                    <RuleCardFace rule={r} n={i} color={cardColor(deck)} on={used} tag="Used" />
                  </DeckDesign>
                </span>
              </button>
            );
          })}
        </div>
      )}
      {other && deck ? (
        <CardRule rule={other} n={picked} deck={deck} />
      ) : (
        <>
          {/* The card: its place in the deck and its name; then what it does, and how often it checks. */}
          <p className="flex items-center gap-1.5">
            {why.number !== undefined && (
              <span className={`${TAG_SHAPE} bg-slate-200 text-slate-700`}>
                Card {why.number} of {why.of}
              </span>
            )}
            <span className="min-w-0 truncate font-semibold text-slate-900">{why.card}</span>
          </p>
          {(why.does || why.check) && (
            <p className="mt-0.5 text-slate-500">{[why.does, why.check].filter(Boolean).join(" · ")}</p>
          )}
          {why.conditions.length > 0 ? (
            <>
              {why.conditions.length > 1 && (
                <p className="mt-1 text-slate-500">
                  {why.match === "any" ? "Any of these" : "All of these"}
                  {why.pick ? ` for ${why.pick}` : ""}:
                </p>
              )}
              <ul className="mt-1 space-y-0.5">
                {why.conditions.map((c, j) => (
                  <li key={j} className="flex gap-1.5">
                    <span aria-label={c.met ? "Held" : "Didn't hold"} className={c.met ? "text-green-700" : "text-slate-400"}>
                      {c.met ? "✓" : "✗"}
                    </span>
                    <span>
                      {capital(c.text)}
                      {c.now !== null && <span className="tabular-nums text-slate-500"> (it was {c.now})</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            why.card !== "The plan" && (
              <p className="mt-1 text-slate-500">It has no conditions, so it acts every time it checks.</p>
            )
          )}
          {why.chosen && <p className="mt-1 text-slate-500">{why.chosen}</p>}
        </>
      )}
    </div>
  );
}

// Another card of the strategy's, clicked among them: its place and name, what it does and how
// often it checks, and its conditions (as the Strategies page words them). It didn't do this.
function CardRule({ rule, n, deck }: { rule: Rule; n: number; deck: Strategy }) {
  const conditions = rule.conditions.map(conditionText);
  return (
    <>
      <p className="flex items-center gap-1.5">
        <span className={`${TAG_SHAPE} bg-slate-200 text-slate-700`}>
          Card {n + 1} of {deck.rules.length}
        </span>
        <span className="min-w-0 truncate font-semibold text-slate-900">{rule.name.trim() || "Untitled card"}</span>
      </p>
      <p className="mt-0.5 text-slate-500">
        {capital(actionText(rule, deck))} · Checks every {rule.check ?? "day"}
      </p>
      {conditions.length > 0 ? (
        <>
          {conditions.length > 1 && (
            <p className="mt-1 text-slate-500">{rule.match === "any" ? "When any of these hold:" : "When all of these hold:"}</p>
          )}
          <ul className="mt-1 space-y-0.5">
            {conditions.map((c, j) => (
              <li key={j} className="flex gap-1.5">
                <span aria-hidden className="text-slate-400">
                  •
                </span>
                <span>{capital(c)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-1 text-slate-500">It has no conditions, so it acts every time it checks.</p>
      )}
      <p className="mt-1 text-slate-400">Not used for this action.</p>
    </>
  );
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

// What a strategy did over a recap's days, a line each (its day and what it did). One with a
// reason opens to show it: the card that did it and how often that card checks, then each of
// its conditions, ticked or crossed, with its figure that day, and why that pick was chosen.
function StrategyActs({ actions, deck }: { actions: StrategyAct[]; deck?: Strategy | null }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="mt-3 border-t border-slate-100 pt-3 text-sm text-slate-600">
      <p className="text-xs text-slate-500">What your strategy did</p>
      <ul
        className={`mt-1 space-y-0.5 ${actions.length > 5 ? "max-h-48 overflow-y-auto pr-1" : ""}`}
      >
        {actions.map((a, i) => {
          const shown = open === i;
          const Mark = a.text.startsWith("Bought")
            ? BuyMark
            : a.text.startsWith("Sold")
              ? SellMark
              : null;
          return (
            <li key={i}>
              <button
                type="button"
                disabled={!a.why}
                onClick={() => setOpen(shown ? null : i)}
                aria-expanded={a.why ? shown : undefined}
                className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-slate-50 disabled:hover:bg-transparent"
              >
                <span className="w-12 shrink-0 text-xs tabular-nums text-slate-400">
                  Day {a.day}
                </span>
                {Mark && <Mark className="size-3.5 shrink-0 text-slate-500" />}
                <span className="min-w-0 flex-1 text-slate-900">{a.text}</span>
                {a.why && (
                  <svg
                    aria-hidden
                    viewBox="0 0 16 16"
                    className={`size-3 shrink-0 text-slate-400 transition-transform duration-200 ${shown ? "rotate-180" : ""}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m4 6 4 4 4-4" />
                  </svg>
                )}
              </button>
              {a.why && (
                <div
                  className="legend-fold"
                  data-closed={shown ? undefined : ""}
                  inert={!shown}
                >
                  <div>
                    <WhyDetail why={a.why} deck={deck} className="mb-1 mt-0.5" />
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// The recap of the days just passed, over the trading panel (which it dims): how long passed;
// what the account was worth then and now, with a little chart of it over those days (over
// more than one day, while anything was held); and how each of the shares held did, by how
// much its price moved and what that made or lost (nothing on the picks not held). It comes alive as it opens: its day, week or month mark
// plays, its rows rise in one after another, and its figures count from where the days began
// to where they ended as the little chart draws itself. Pointing along the little chart shows
// each day's value. Continue (or a click outside it, or Escape) closes it.
function RecapCard({
  recap,
  leaving,
  onDone,
  deck,
}: {
  recap: Recap;
  leaving: boolean;
  onDone: () => void;
  deck?: Strategy | null;
}) {
  const {
    from,
    to,
    values,
    positions,
    payouts,
    added = 0,
    contrib,
    actions = [],
    timed = false,
  } = recap;
  // A timed one goes by itself (TIMED_RECAP_MS), its bar filling as the considering card's does.
  useEffect(() => {
    if (!timed) return;
    const timer = window.setTimeout(onDone, TIMED_RECAP_MS);
    return () => window.clearTimeout(timer);
    // (`onDone` closes this recap whenever it is called.)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timed]);
  // The dividends received over the days, in CAD (each at its day's rate).
  const dividendTotal = payouts.reduce((sum, x) => sum + payoutCad(x), 0);
  const button = useRef<HTMLButtonElement>(null);
  const chart = useRef<HTMLDivElement>(null);
  // Whether the figures have moved on to where the days ended (just after it opens), and the
  // day pointed at along the little chart (an index into `values`), if any.
  const [after, setAfter] = useState(false);
  const [spot, setSpot] = useState<number | null>(null);
  const passed = to - from;
  const start = values[0];
  const end = values[values.length - 1];
  const move = end - start - added;
  const pct = start ? (move / start) * 100 : 0;
  const Mark = passed === 1 ? MoonMark : passed <= 5 ? WeekMark : MonthMark;
  // The positions, biggest gain first; past SHOWN of them, the list scrolls.
  const held = [...positions].sort((a, b) => b.gain - a.gain);
  const SHOWN = 5;

  // The little chart: the account's value on Day `from` and every day since, in a 100 by 36
  // box, less the monthly contributions added over them (which would look like gains).
  const net = values.map((v, i) => v - (contrib?.[i] ?? 0));
  const low = Math.min(...net);
  const high = Math.max(...net);
  const span = high - low || 1;
  const px = (i: number) =>
    net.length === 1 ? 50 : (i / (net.length - 1)) * 100;
  const py = (v: number) => 32 - ((v - low) / span) * 28;
  const line = net
    .map((v, i) => `${i ? "L" : "M"}${px(i).toFixed(2)},${py(v).toFixed(2)}`)
    .join("");
  const color = move >= 0 ? "#15803d" : "#dc2626";
  const shown = spot ?? values.length - 1;

  // Just after it opens, the figures move on.
  useEffect(() => {
    const timer = window.setTimeout(() => setAfter(true), 300);
    return () => window.clearTimeout(timer);
  }, []);

  // The day nearest the pointer along the little chart.
  function point(clientX: number) {
    const rect = chart.current?.getBoundingClientRect();
    if (!rect) return;
    const share = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1);
    setSpot(Math.round(share * (values.length - 1)));
  }

  // One row of the card rising in, `i` rows after the first.
  const row = (i: number) => ({ className: "rise-in", style: { animationDelay: `${100 + i * 70}ms` } });

  return (
    <Popup
      label={`Day ${from} to Day ${to}`}
      leaving={leaving}
      onClose={onDone}
      initialFocus={timed ? undefined : button}
      className="max-w-sm overflow-hidden"
      overlayClassName="recap"
    >
      <div className="p-5">
        <div className="flex items-center gap-3">
          <span className="test-mark-live grid size-10 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-900">
            <Mark className="size-5" />
          </span>
          <div>
            <p className={`${LABEL}`}>
              {passedText(passed)}
            </p>
            <p className="text-lg font-semibold tabular-nums text-slate-900">
              Day {from} <span className="text-slate-400">→</span> Day{" "}
              <Tween value={after ? to : from} format={dayText} />
            </p>
          </div>
        </div>

        <div {...row(0)}>
          <div className="mt-4 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500">Account value</p>
              <p className="tabular-nums text-slate-900">
                {money.format(start)} <span className="text-slate-400">→</span>{" "}
                <span className="font-semibold">
                  <Tween value={after ? end : start} format={moneyText} />
                </span>
              </p>
            </div>
            <p className={`flex items-center gap-1 text-lg font-bold tabular-nums ${tone(move)}`}>
              <svg
                aria-hidden
                viewBox="0 0 10 10"
                className={`recap-arrow size-2.5 fill-current ${move < 0 ? "rotate-180" : ""}`}
              >
                {move === 0 ? <rect x="1" y="4" width="8" height="2" rx="1" /> : <path d="M5 1.5 9 8H1Z" />}
              </svg>
              <Tween value={after ? pct : 0} format={pctText} />
            </p>
          </div>
        </div>

        {/* The account over the days just passed, as a little line; pointing along it shows
            each day. Not for a single day, nor while nothing was held (it would be flat). */}
        {passed > 1 && positions.length > 0 && (
          <div {...row(1)}>
            <div
              ref={chart}
              className="relative mt-3 h-16 cursor-crosshair touch-none"
              onPointerMove={(e) => point(e.clientX)}
              onPointerDown={(e) => point(e.clientX)}
              onPointerLeave={() => setSpot(null)}
            >
              <svg
                aria-hidden
                viewBox="0 0 100 36"
                preserveAspectRatio="none"
                className="size-full overflow-visible"
              >
                <path
                  d={`${line}L100,36L0,36Z`}
                  fill={color}
                  fillOpacity={0.1}
                  className="chart-area-in"
                  style={{ animationDelay: "400ms" }}
                />
                <path
                  d={line}
                  fill="none"
                  stroke={color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  className="recap-draw"
                />
              </svg>
              <span
                className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow transition-[left,top] duration-150 ease-out"
                style={{
                  left: `${px(shown)}%`,
                  top: `${(py(net[shown]) / 36) * 100}%`,
                  backgroundColor: color,
                }}
              />
              <span
                className={`pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-sm bg-white px-1.5 text-[11px] tabular-nums text-slate-600 shadow-sm transition-[left,opacity] duration-150 ease-out ${
                  spot === null ? "opacity-0" : "opacity-100"
                }`}
                style={{ left: `${Math.min(Math.max(px(shown), 14), 86)}%` }}
              >
                Day {from + shown}: {money.format(net[shown])}
              </span>
            </div>
          </div>
        )}

        {/* How each of the shares held did. */}
        <div {...row(2)}>
          <div className="mt-3 border-t border-slate-100 pt-3 text-sm text-slate-600">
            {positions.length ? (
              <>
                <p className="flex justify-between text-xs text-slate-500">
                  <span>Your shares</span>
                  <span>Change · You made (CAD)</span>
                </p>
                <ul
                  className={`mt-1 space-y-1 tabular-nums ${held.length > SHOWN ? "max-h-36 overflow-y-auto pr-1" : ""}`}
                >
                  {held.map((p, i) => (
                    <li
                      key={p.name}
                      className="rise-in flex items-center justify-between gap-3"
                      style={{ animationDelay: `${300 + Math.min(i, 8) * 60}ms` }}
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-medium text-slate-900">{p.name}</span> ·{" "}
                        {p.shares.toLocaleString("en-CA")} {sharesWord(p.shares)}
                      </span>
                      <span className="flex shrink-0 items-baseline gap-3">
                        {/* Its price's change; for one in another currency, then the change
                            with the exchange rate's move too, which is what it made in CAD. */}
                        <span className="text-right text-xs leading-tight">
                          <span className={`block ${tone(p.pricePct)}`}>
                            {p.foreign && <span className="text-slate-400">Price </span>}
                            <Tween value={after ? p.pricePct : 0} format={pctText} />
                          </span>
                          {p.foreign && (
                            <span className={`block ${tone(p.pct)}`}>
                              <span className="text-slate-400">With FX </span>
                              <Tween value={after ? p.pct : 0} format={pctText} />
                            </span>
                          )}
                        </span>
                        <span className={`w-20 text-right font-semibold ${tone(p.gain)}`}>
                          <Tween value={after ? p.gain : 0} format={changeText} />
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              "You held no shares, so your money stayed as it was."
            )}
          </div>
        </div>

        {/* What the strategy did over the days; each with why, opened by clicking it. */}
        {actions.length > 0 && (
          <div {...row(3)}>
            <StrategyActs actions={actions} deck={deck} />
          </div>
        )}

        {/* The cash dividends the shares held earned over the days: each payment (a share held
            at the close before its ex-dividend date gets it), paid into the cash in the
            share's currency, and in the account value above. */}
        {payouts.length > 0 && (
          <div {...row(4)}>
            <div className="mt-3 border-t border-slate-100 pt-3 text-sm text-slate-600">
              <p className="flex items-center justify-between text-xs text-slate-500">
                <span className="flex items-center gap-1.5">
                  <DividendMark className="coin-drop size-3.5 text-green-700" />
                  Dividends received
                </span>
                <span className="dividend-pop font-semibold tabular-nums text-green-700" style={{ animationDelay: "350ms" }}>
                  +<Tween value={after ? dividendTotal : 0} format={moneyText} />
                </span>
              </p>
              <ul className="mt-1 space-y-1 tabular-nums">
                {payouts.map((x, i) => (
                  <li
                    key={`${x.symbol}-${x.day}`}
                    className="rise-in flex items-center justify-between gap-3"
                    style={{ animationDelay: `${400 + Math.min(i, 8) * 60}ms` }}
                  >
                    <span className="min-w-0 truncate">
                      <span className="font-medium text-slate-900">{x.name}</span> · Day {x.day} ·{" "}
                      {x.perShare.toLocaleString("en-CA", {
                        minimumFractionDigits: x.perShare < 1 ? 4 : 2,
                        maximumFractionDigits: x.perShare < 1 ? 4 : 2,
                      })}
                      {x.currency !== "CAD" ? ` ${x.currency}` : ""} × {x.shares.toLocaleString("en-CA")}
                    </span>
                    <span
                      className="dividend-pop shrink-0 font-semibold text-green-700"
                      style={{ animationDelay: `${520 + Math.min(i, 8) * 60}ms` }}
                    >
                      +{money.format(payoutCad(x))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Timed: the time it stays, filling up. Else: Continue. */}
        {timed ? (
          <div className="mt-4 h-1 overflow-hidden rounded-full bg-slate-100">
            <div
              className="considering-bar h-full rounded-full bg-slate-900"
              style={{ animationDuration: `${TIMED_RECAP_MS}ms` }}
            />
          </div>
        ) : (
          <div {...row(5)} className="rise-in mt-4 flex gap-2">
            <button
              ref={button}
              type="button"
              onClick={onDone}
              className={`${DARK} ${ACTION} flex-1 justify-center`}
            >
              Continue
              <svg
                aria-hidden
                viewBox="0 0 16 16"
                className="size-3.5 transition-transform duration-300 group-hover:translate-x-1"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 8h10M9 4l4 4-4 4" />
              </svg>
            </button>
          </div>
        )}
      </div>
    </Popup>
  );
}

// For a pick in another currency than CAD, under its price chart: how many Canadian dollars
// one unit of that currency was worth, day by day, on the same chart as the price's (its
// ranges and With history / Test only shared with it, so the two line up, Day 1 on Day 1),
// with the currency's flag. It changes what a holding is worth in CAD as much as the price
// does. Folded to begin with; its Fold / Open button opens it, the chart easing open.
function FxChart({
  symbol,
  day,
  currency,
  history,
  rates,
  yearStarts,
  range,
  onRange,
  scope,
  onScope,
}: {
  symbol: string;
  day: number; // the test's day now
  currency: string | null;
  history: number[];
  rates: number[];
  yearStarts: number[];
  range: ChartRange;
  onRange: (r: ChartRange) => void;
  scope: "all" | "test";
  onScope: (s: "all" | "test") => void;
}) {
  const [open, setOpen] = useState(false);
  const id = `fx-${symbol}`;
  const now = rates[rates.length - 1] ?? history[history.length - 1] ?? 1;
  const format = (x: number) => moneyFormatter("CAD", rateDecimals(now)).format(x);
  const change = rates.length > 1 ? (rates[rates.length - 1] / rates[0] - 1) * 100 : null;
  return (
    <div className="mt-3 rounded-lg bg-white px-3 py-2.5 shadow-sm">
      <div className="flex items-center gap-3">
        {currency && <Flag code={currency} className="size-6" />}
        <div className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900">Exchange rate</span>
          <span className="block truncate text-xs text-slate-500">
            {`1 ${currency} = ${format(now)} on Day ${day}`}
            {change !== null && <span className={tone(change)}>{` · ${pctText(change)} since Day 1`}</span>}
          </span>
        </div>
        <FoldButton open={open} controls={id} onClick={() => setOpen(!open)} className="text-xs" />
      </div>
      <div id={id} className="legend-fold" data-closed={open ? undefined : ""} inert={!open}>
        <div>
          <p className="mt-2 text-xs text-slate-500">
            {`The value of one ${currency} in Canadian dollars on each trading day. A stronger ${currency} raises the CAD value of ${currency} holdings; a weaker one lowers it, regardless of price movements.`}
          </p>
          <SandboxChart
            symbol={`${symbol}-fx`}
            exampleDay={false}
            history={history}
            prices={rates}
            yearStarts={yearStarts}
            format={format}
            range={range}
            onRange={onRange}
            scope={scope}
            onScope={onScope}
          />
        </div>
      </div>
    </div>
  );
}

// Exchanging currencies, above the holdings: folded to a line with a button; opened, a "from"
// and a "to" (each a menu of the currencies there are, as the investment universe's filters
// are: each with its flag, its name and what is held of it), how much to exchange (or all of
// it), what that comes to at the day's rates, and the button to do it; under it, the exchanges
// made so far, those made to pay for shares marked so. It eases open and shut, and once open
// lets its menus and outlines reach past its edges. Swapping spins its button as the two menus
// slide past each other into place; All fills the amount with a bump; the amounts count to
// their new values; and an exchange marks its button done as it slides into the list.
function ExchangePanel({
  day,
  wallet,
  currencies,
  fxNow,
  exchanges,
  usable,
  onExchange,
}: {
  day: number;
  wallet: Wallet;
  currencies: string[];
  fxNow: (c: string) => number;
  exchanges: Exchange[];
  usable: boolean;
  onExchange: (from: string, to: string, paid: number) => void;
}) {
  const [open, setOpen] = useState(false);
  // A set chosen by hand hides nothing: each exchange by its date (the first pick's days).
  const { dates: openDates } = useSandboxOpen();
  const dateOn = (d: number) => {
    const date = dateOf(openDates ? Object.values(openDates)[0] : null, d);
    return date ? dateText(date) : null;
  };
  // Whether it is open and done opening: only then may what is in it reach past its edges.
  const [settled, setSettled] = useState(false);
  const firstHeld = currencies.find((c) => c !== "CAD" && (wallet[c] ?? 0) > 0);
  const [from, setFrom] = useState(firstHeld ?? "CAD");
  const [to, setTo] = useState(firstHeld ? "CAD" : (currencies.find((c) => c !== "CAD") ?? "CAD"));
  const [text, setText] = useState("");
  // How many times the two have been swapped (the button turns half a turn each time), and
  // whether an exchange has just been made (its button says so for a moment).
  const [swaps, setSwaps] = useState(0);
  const [done, setDone] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const have = wallet[from] ?? 0;
  const paid = Math.min(Number(text.replace(/,/g, "")) || 0, have);
  const rate = fxNow(from) / fxNow(to);
  const got = Math.floor(paid * rate * 100 + 1e-6) / 100;
  const id = "sandbox-exchange";
  const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function toggle() {
    setSettled(false);
    setOpen(!open);
  }
  // A small bump of the amount's box, so a change made for the player is seen.
  function bump() {
    if (calm()) return;
    box.current?.animate(
      [{ transform: "scale(1)" }, { transform: "scale(1.05)" }, { transform: "scale(1)" }],
      { duration: 280, easing: "ease-out" },
    );
  }
  // The currencies as menu options: flag, code, name, and what is held of it.
  const options = (list: string[]): MenuOption[] =>
    list.map((c) => ({
      value: c,
      label: c,
      hint: `${currencyName(c)} · ${nativeText(wallet[c] ?? 0, c)} held`,
      swatch: <Flag code={c} className="size-5" />,
    }));

  return (
    <div className="mt-3 rounded-lg bg-white px-3 py-2.5 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-900">
          <svg
            aria-hidden
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-4"
          >
            <path d="M3.5 7.5h12M12.5 4.5l3 3-3 3M16.5 12.5h-12M7.5 9.5l-3 3 3 3" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900">Exchange currency</span>
        </div>
        <FoldButton open={open} controls={id} onClick={toggle} className="text-xs" />
      </div>
      <div
        id={id}
        className="legend-fold"
        data-closed={open ? undefined : ""}
        inert={!open}
        onTransitionEnd={(e) => {
          if (e.target === e.currentTarget && open) setSettled(true);
        }}
      >
        <div style={settled ? { overflow: "visible" } : undefined}>
          <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-slate-100 px-0.5 pt-3 pb-0.5 text-sm">
            <div className="grid gap-1 text-xs text-slate-500">
              From
              <span key={`from-${swaps}`} className={swaps ? "fx-swap-from" : ""}>
                <FilterMenu
                  label="Exchange from"
                  value={from}
                  options={options(currencies)}
                  onChange={(c) => {
                    setFrom(c);
                    if (c === to) setTo(currencies.find((x) => x !== c) ?? "CAD");
                  }}
                />
              </span>
            </div>
            <button
              type="button"
              aria-label="Swap from and to"
              onClick={() => {
                setFrom(to);
                setTo(from);
                setText("");
                setSwaps((n) => n + 1);
              }}
              className={`mb-0.5 grid size-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-slate-400 hover:text-slate-900 active:scale-90 ${FOCUS_RING}`}
            >
              <svg
                aria-hidden
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-4 transition-transform duration-500 ease-[cubic-bezier(0.3,1.4,0.5,1)]"
                style={{ transform: `rotate(${swaps * 180}deg)` }}
              >
                <path d="M3.5 7.5h12M12.5 4.5l3 3-3 3M16.5 12.5h-12M7.5 9.5l-3 3 3 3" />
              </svg>
            </button>
            <div className="grid gap-1 text-xs text-slate-500">
              To
              <span key={`to-${swaps}`} className={swaps ? "fx-swap-to" : ""}>
                <FilterMenu
                  label="Exchange to"
                  value={to}
                  options={options(currencies.filter((c) => c !== from))}
                  onChange={setTo}
                />
              </span>
            </div>
            <label className="grid min-w-36 flex-1 gap-1 text-xs text-slate-500">
              {`Amount in ${from}`}
              <span className="flex gap-1">
                <input
                  ref={box}
                  inputMode="decimal"
                  value={text}
                  onChange={(e) => setText(e.target.value.replace(/[^\d.,]/g, ""))}
                  placeholder="0.00"
                  className={`w-full min-w-0 ${field("sm")} font-semibold tabular-nums`}
                />
                <button
                  type="button"
                  onClick={() => {
                    setText(String(have));
                    bump();
                  }}
                  disabled={have <= 0}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:border-slate-400 hover:text-slate-900 active:scale-95 disabled:opacity-40"
                >
                  All
                </button>
              </span>
            </label>
            <button
              type="button"
              disabled={!usable || done || paid <= 0 || got <= 0}
              onClick={() => {
                onExchange(from, to, paid);
                setText("");
                setDone(true);
                window.setTimeout(() => setDone(false), calm() ? 0 : 1100);
              }}
              className={`${DARK} ${ACTION} min-w-28 justify-center`}
            >
              {/* Its words change with a fade: Exchange, then Exchanged with a check drawn in. */}
              <span key={done ? "done" : "go"} className="text-fade-in inline-flex items-center gap-1.5">
                {done && (
                  <svg
                    aria-hidden
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="size-3.5"
                  >
                    <path className="confirm-check" pathLength={1} d="M3.5 8.5 6.5 11.5 12.5 5" />
                  </svg>
                )}
                {done ? "Exchanged" : "Exchange"}
              </span>
            </button>
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <Flag code={from} className="size-3.5" />
              <span className="font-semibold tabular-nums text-slate-900">
                <Tween value={paid} format={(x) => nativeText(x, from)} />
              </span>
              {" → "}
              <Flag code={to} className="size-3.5" />
              <span className="font-semibold tabular-nums text-slate-900">
                <Tween value={got} format={(x) => nativeText(x, to)} />
              </span>
            </span>
            <span key={`${from}-${to}`} className="text-fade-in">
              {`1 ${from} = ${rate.toFixed(rateDecimals(rate))} ${to}, Day ${day}`}
            </span>
          </p>
          {exchanges.length > 0 && (
            <ul className="mt-2 max-h-28 space-y-0.5 overflow-y-auto border-t border-slate-100 pt-2 text-xs text-slate-600">
              {[...exchanges].reverse().map((e, i) => (
                <li
                  key={exchanges.length - i}
                  className={`flex justify-between gap-3 tabular-nums ${i === 0 ? "fx-row-in" : ""}`}
                >
                  <span>{`${dateOn(e.day) ?? `Day ${e.day}`}: ${nativeText(e.paid, e.from)} → ${nativeText(e.got, e.to)}`}</span>
                  <span className="text-slate-400">{e.auto ? "Share Purchase" : "Currency Exchange"}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

// The card that comes up when the test is finished, as each day's recap does (the night sky's
// moon swinging up as its stars twinkle): congratulations, the days traded, and the account
// from its start to its end with how much that is up or down; then on, by its button, to the
// summary. Over the page wherever it is scrolled, the page
// dimmed and softened behind it.
function FinishCard({
  days,
  start,
  end,
  leaving,
  onDone,
}: {
  days: number;
  start: number;
  end: number;
  leaving: boolean;
  onDone: () => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  // Whether the figures have counted on to the end (just after the card opens).
  const [after, setAfter] = useState(false);
  const pct = start ? ((end - start) / start) * 100 : 0;

  // Just after it opens, the figures count on to the end.
  useEffect(() => {
    const timer = window.setTimeout(() => setAfter(true), 300);
    return () => window.clearTimeout(timer);
  }, []);

  // One row of the card rising in, `i` rows after the first.
  const row = (i: number) => ({ className: "rise-in", style: { animationDelay: `${100 + i * 80}ms` } });

  // Over the screen (Popup's portal), not in the test's panel (whose entrance leaves a
  // transform that would hold it there).
  return (
    <Popup
      label="The test is finished"
      leaving={leaving}
      onClose={onDone}
      initialFocus={button}
      className="max-w-sm overflow-hidden"
      overlayClassName="recap"
    >
      <div className="p-5">
        <div className="flex items-center gap-3">
          <span className="test-mark-live grid size-10 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-900">
            <MoonMark className="size-5" />
          </span>
          <div>
            <p className={`${LABEL}`}>
              Day {days} · the test is over
            </p>
            <p className={SECTION_TITLE}>Congratulations!</p>
          </div>
        </div>

        <p {...row(0)} className="rise-in mt-3 text-sm text-slate-600">
          {`You traded through all ${days} days. Here's how it went.`}
        </p>

        <div {...row(1)}>
          <div className="mt-4 flex items-end justify-between gap-4 rounded-lg bg-slate-50 px-3 py-2.5">
            <div>
              <p className="text-xs text-slate-500">Your account</p>
              <p className="tabular-nums text-slate-900">
                {money.format(start)} <span className="text-slate-400">→</span>{" "}
                <span className="font-semibold">
                  <Tween value={after ? end : start} format={moneyText} />
                </span>
              </p>
            </div>
            <p className={`text-lg font-bold tabular-nums ${tone(pct)}`}>
              <Tween value={after ? pct : 0} format={pctText} />
            </p>
          </div>
        </div>

        <div {...row(2)}>
          <button
            ref={button}
            type="button"
            onClick={onDone}
            className={`${DARK} ${ACTION} mt-4 w-full justify-center`}
          >
            See your results
            <svg
              aria-hidden
              viewBox="0 0 16 16"
              className="size-3.5 transition-transform duration-300 group-hover:translate-x-1"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 8h10M9 4l4 4-4 4" />
            </svg>
          </button>
        </div>
      </div>
    </Popup>
  );
}

// A ticket for one side of an order, buying or selling. Its number of shares is typed in, or
// stepped by 1 or 10 with the buttons either side of it (fewer on the left, more on the
// right), or set to the most there could be (Max: as many as the cash buys; All: every share
// held); a cross clears it. Below, the order's estimated cost or proceeds, or why it can't
// be filled, fading into each other; then Review, which opens the confirming card. One
// ticket is in use at a time: the other is locked, faded but keeping its number, and a click
// anywhere on it (a button laid over it) switches to it.
function OrderTicket({
  side,
  text,
  size,
  most,
  price,
  format = moneyText,
  box,
  locked,
  usable,
  onText,
  onStep,
  onReview,
  onActivate,
}: {
  side: Ask["side"];
  text: string;
  size: number;
  most: number;
  price: number;
  format?: (x: number) => string; // how an amount is written (in the share's currency)
  box: React.RefObject<HTMLInputElement | null>;
  locked: boolean;
  usable: boolean;
  onText: (text: string) => void;
  onStep: (change: { by?: number; to?: number }) => void;
  onReview: () => void;
  onActivate: () => void;
}) {
  const buying = side === "Bought";
  const can = size <= most;
  // A ticket with nothing it could trade (no cash for a share, or no shares) rests unused, as
  // a locked one does, saying why; so it never holds a number that would lock the other.
  const empty = most === 0 && size === 0;
  const resting = locked || empty;
  const live = usable && !resting;
  // A ticket with nothing to trade, in use, says why (a locked one just fades).
  const quiet = empty && !locked;
  const why = buying ? "Not enough cash for a share." : "You hold no shares to sell.";
  // While it rests, its controls fade (a locked one less, under its veil).
  const dim = locked ? "opacity-60" : resting ? "opacity-40" : "";
  const id = `sandbox-${buying ? "buy" : "sell"}-shares`;

  // A button stepping the number by `by`: a round-ended chip with a chevron (up for more, down
  // for fewer) and how many, removing light and adding black. Pointed at, it lifts a touch
  // and its chevron nudges the way it goes; pressed, it dips.
  const nudge = (by: number) => {
    const adding = by > 0;
    return (
      <button
        type="button"
        aria-label={`${adding ? "Add" : "Remove"} ${Math.abs(by)}`}
        title={`${adding ? "Add" : "Remove"} ${Math.abs(by)}`}
        disabled={!live || (!adding && size === 0)}
        onClick={() => onStep({ by })}
        className={`group/nudge flex h-8 min-w-12 items-center justify-center gap-1 rounded-lg px-2.5 text-xs font-semibold tabular-nums shadow-sm transition duration-200 ease-out motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0 motion-safe:active:scale-90 warn-cursor disabled:opacity-35 disabled:shadow-none disabled:hover:translate-y-0 ${
          adding
            ? "bg-slate-900 text-white hover:bg-slate-700"
            : "border border-slate-300 bg-white text-slate-700 hover:border-slate-500 hover:text-slate-900"
        }`}
      >
        <svg
          aria-hidden
          viewBox="0 0 12 12"
          className={`size-2.5 transition-transform duration-300 ease-[cubic-bezier(0.3,1.6,0.5,1)] ${
            adding
              ? "group-enabled/nudge:group-hover/nudge:-translate-y-0.5"
              : "group-enabled/nudge:group-hover/nudge:translate-y-0.5"
          }`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        >
          <path d={adding ? "M2 8 6 4l4 4" : "M2 4l4 4 4-4"} />
        </svg>
        {Math.abs(by)}
      </button>
    );
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onReview();
      }}
      className={`group/ticket relative rounded-xl border p-3 transition duration-300 ${
        locked
          ? "border-slate-100 bg-slate-50/60 hover:border-slate-300"
          : "border-slate-900/20 shadow-md shadow-slate-900/5"
      }`}
    >
      {/* Locked: a soft frosted veil over it, saying so, and a click anywhere on it switches
          to it. Its words drift in out of a blur; pointed at, the veil thins, the words grow a
          touch and their arrows turn half a circle. */}
      {locked && (
        <button
          type="button"
          onClick={onActivate}
          aria-label={`Switch to ${buying ? "buying" : "selling"}`}
          className={`group/switch absolute inset-0 z-10 grid cursor-pointer place-items-center rounded-xl bg-white/45 backdrop-blur-[1.5px] transition-colors duration-300 hover:bg-white/25 ${FOCUS_RING}`}
        >
          <span className="switch-in flex items-center gap-2 rounded-lg bg-slate-900/90 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-white shadow-lg shadow-slate-900/20 transition-transform duration-300 ease-[cubic-bezier(0.3,1.5,0.5,1)] group-hover/switch:scale-105">
            {/* Two arrows chasing each other round: pointed at, they turn half a circle. */}
            <svg
              aria-hidden
              viewBox="0 0 16 16"
              className="size-3.5 transition-transform duration-500 ease-[cubic-bezier(0.3,1.3,0.5,1)] group-hover/switch:rotate-180"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M13.2 6.4A5.4 5.4 0 0 0 3.6 4.6M2.8 9.6a5.4 5.4 0 0 0 9.6 1.8" />
              <path d="M3.4 1.9v2.9h2.9M12.6 14.1v-2.9H9.7" />
            </svg>
            Click to switch
          </span>
        </button>
      )}
      <div className={`flex items-center justify-between gap-2 transition-opacity duration-300 ${dim}`}>
        <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <span
            className={`grid size-6 place-items-center rounded-md ${
              buying ? "bg-slate-900 text-white" : "border border-slate-300 text-slate-900"
            }`}
          >
            {buying ? <BuyMark className="size-3.5" /> : <SellMark className="size-3.5" />}
          </span>
          {buying ? "Buy" : "Sell"}
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!live || most === 0 || size === most}
            onClick={() => onStep({ to: most })}
            className="rounded-sm bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-600 transition hover:bg-slate-200 hover:text-slate-900 active:scale-95 warn-cursor disabled:opacity-40"
          >
            {buying ? "Max" : "All"} · {most.toLocaleString("en-CA")}
          </button>
          <button
            type="button"
            aria-label={`Clear the ${buying ? "buy" : "sell"} order`}
            disabled={!live || !text}
            onClick={() => onStep({ to: 0 })}
            className={`grid size-6 place-items-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-900 ${
              text ? "opacity-100" : "pointer-events-none opacity-0"
            }`}
          >
            <svg
              aria-hidden
              viewBox="0 0 16 16"
              className="size-3"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="m4 4 8 8M12 4l-8 8" />
            </svg>
          </button>
        </div>
      </div>

      {/* The number of shares: fewer on the left of it, more on the right. */}
      <div className={`mt-3 flex items-center justify-center gap-1.5 transition-opacity duration-300 ${dim}`}>
        {nudge(-10)}
        {nudge(-1)}
        <label className="sr-only" htmlFor={id}>
          Shares to {buying ? "buy" : "sell"}
        </label>
        <input
          ref={box}
          id={id}
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          disabled={!live}
          value={text}
          onChange={(e) => onText(e.target.value)}
          placeholder="0"
          aria-invalid={!can}
          className={`h-9 w-20 rounded-lg border bg-white px-2 text-center text-sm font-semibold tabular-nums outline-none transition-colors duration-300 [appearance:textfield] disabled:bg-slate-50 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
            can ? "border-slate-200 text-slate-900 focus:border-slate-400" : "border-red-300 text-red-600"
          }`}
        />
        {nudge(1)}
        {nudge(10)}
      </div>

      {/* The estimate; or why the order can't be filled; or, for a ticket with nothing to
          trade, why: each fades into the next. */}
      <div className={`mt-2 grid text-xs tabular-nums transition-opacity duration-300 ${locked ? dim : ""}`}>
        <p
          aria-hidden={!can || quiet}
          className={`col-start-1 row-start-1 text-center text-slate-500 transition duration-300 ease-out ${
            can && !quiet ? "" : "-translate-y-1 opacity-0"
          }`}
        >
          {buying ? "Est. cost" : "Est. proceeds"}{" "}
          <span className="text-sm font-semibold text-slate-900">
            <Tween value={size * price} format={format} />
          </span>{" "}
          ({size.toLocaleString("en-CA")} × {format(price)})
        </p>
        <p
          aria-hidden={can || quiet}
          className={`col-start-1 row-start-1 flex items-center justify-center gap-1.5 font-medium text-red-600 transition duration-300 ease-out ${
            can || quiet ? "translate-y-1 opacity-0" : ""
          }`}
        >
          <WarnMark className={`size-4 ${can ? "" : "warn-pop"}`} />
          {buying
            ? `Insufficient funds: max ${most.toLocaleString("en-CA")} ${sharesWord(most)}`
            : `Insufficient shares: you hold ${most.toLocaleString("en-CA")}`}
        </p>
        <p
          aria-hidden={!quiet}
          className={`col-start-1 row-start-1 flex items-center justify-center gap-1.5 font-medium text-red-600 transition duration-300 ease-out ${
            quiet ? "" : "translate-y-1 opacity-0"
          }`}
        >
          <WarnMark className={`size-4 ${quiet ? "warn-pop" : ""}`} />
          {why}
        </p>
      </div>

      <button
        type="submit"
        disabled={!live || size === 0 || !can}
        className={`${buying ? DARK : LIGHT} ${ACTION} mt-3 w-full justify-center ${resting ? "opacity-40" : ""}`}
      >
        {buying ? <BuyMark className="size-4" /> : <SellMark className="size-4" />}
        Review {buying ? "buy" : "sell"} order
      </button>
    </form>
  );
}

// The card that confirms a trade, over the trading panel (which it dims), as the recap does:
// buying or selling how many shares, at what price, for how much in all, and the cash and
// shares there will be after; once confirmed it can't be undone. It comes alive as it opens:
// its buy or sell mark keeps moving (the arrow dropping into the box, or rising out of it),
// its rows rise in one after another, the cash and shares count from now to after, and a bar
// of the money (cash, and what the shares are worth) slides to its split after the trade.
// Pointing at Confirm closes the padlock on the warning. Confirmed, a check draws itself on
// the button before the card goes; Escape, or a click beside it, cancels.
function ConfirmTrade({
  ask,
  day,
  price,
  rate,
  currency,
  cash,
  cad,
  held,
  payment,
  shares,
  leaving,
  onDone,
}: {
  ask: Ask;
  day: number;
  price: number; // per share, in the currency it trades in
  rate: number; // CAD for one unit of that currency today (1 for CAD)
  currency: string | null; // what it trades in
  cash: number; // all the cash, in CAD at today's rates
  cad: number; // the cash in CAD
  held: number; // the cash in the share's currency (the same as `cad` for one in CAD)
  payment: Payment | null; // a purchase's: from the cash in its currency, the rest exchanged
  shares: number;
  leaving: boolean;
  onDone: (confirmed: boolean) => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const buying = ask.side === "Bought";
  const foreign = Boolean(currency && currency !== "CAD");
  const cur = currency ?? "CAD";
  // What it comes to in the share's currency, and in CAD at today's rate.
  const amount = cents(ask.shares * price);
  const total = cents(amount * rate);
  const cashAfter = cents(buying ? cash - total : cash + total);
  // The cash in CAD and in the share's currency, after: a purchase takes from the share's
  // currency first, exchanging the rest from CAD; a sale's money stays in its currency.
  const cadAfter = cents(
    buying ? cad - (foreign ? (payment?.cadPaid ?? 0) : amount) : foreign ? cad : cad + amount,
  );
  const heldAfter = cents(buying ? held - (payment?.fromHeld ?? 0) : held + amount);
  const sharesAfter = buying ? shares + ask.shares : shares - ask.shares;
  // Whether the figures have moved on to after the trade (just after the card opens), and
  // whether it has been confirmed (the check drawing itself).
  const [after, setAfter] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  // The share of the money in cash, now and after.
  const worth = (c: number, n: number) => c + n * price * rate || 1;
  const cashShare =
    ((after ? cashAfter : cash) / worth(after ? cashAfter : cash, after ? sharesAfter : shares)) * 100;

  // Just after it opens, the figures move on to after the trade.
  useEffect(() => {
    const timer = window.setTimeout(() => setAfter(true), 350);
    return () => window.clearTimeout(timer);
  }, []);

  function confirm() {
    if (confirmed) return;
    setConfirmed(true);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => onDone(true), calm ? 0 : 520);
  }

  // One row of the card rising in, `i` rows after the first.
  const row = (i: number) => ({ className: "rise-in", style: { animationDelay: `${120 + i * 60}ms` } });

  return (
    <Popup
      label={`${buying ? "Buy" : "Sell"} ${ask.shares} ${sharesWord(ask.shares)}`}
      leaving={leaving}
      // Once confirmed, it can't be called off.
      onClose={() => !confirmed && onDone(false)}
      initialFocus={button}
      className="confirm-card max-w-sm overflow-hidden p-5"
    >
      <div className="flex items-center gap-3">
        <span
          className={`test-mark-live grid size-10 shrink-0 place-items-center rounded-full ${
            buying ? "bg-slate-900 text-white" : "border border-slate-300 bg-white text-slate-900"
          }`}
        >
          {buying ? <BuyMark className="size-5" /> : <SellMark className="size-5" />}
        </span>
        <div>
          <p className={`${LABEL}`}>
            Day {day} · review your order
          </p>
          <p className={SECTION_TITLE}>
            {buying ? "Buy" : "Sell"} {ask.shares.toLocaleString("en-CA")} {sharesWord(ask.shares)}?
          </p>
          <p className="text-xs text-slate-500">{ask.name}</p>
        </div>
      </div>

      <dl className="mt-4 space-y-1.5 text-sm tabular-nums">
        <div {...row(0)}>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Price per share</dt>
            <dd className="text-slate-900">{nativeText(price, currency)}</dd>
          </div>
        </div>
        {/* In another currency: today's rate, which turns it into the CAD paid or received. */}
        {foreign && (
          <div {...row(1)}>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">Exchange rate</dt>
              <dd className="text-slate-900">{rateText(rate, currency)}</dd>
            </div>
          </div>
        )}
        <div {...row(1)}>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">{buying ? "Total cost" : "You receive"}</dt>
            <dd className="text-right font-semibold text-slate-900">
              {ask.shares.toLocaleString("en-CA")} × {nativeText(price, currency)} ={" "}
              <span className="text-base">{nativeText(amount, cur)}</span>
              {foreign && (
                <span className="block text-xs font-normal text-slate-500">{`≈ ${money.format(total)} CAD`}</span>
              )}
            </dd>
          </div>
        </div>
        {/* How a purchase in another currency is paid: from the cash in it, then exchanged
            from CAD for the rest; a sale's money is kept in its currency. */}
        {foreign && buying && payment && (
          <div {...row(2)}>
            <div className="space-y-0.5 rounded-md bg-slate-50 px-2 py-1.5 text-xs text-slate-600">
              {payment.fromHeld > 0 && (
                <p className="flex justify-between gap-3">
                  <span>{`From your ${cur} cash`}</span>
                  <span className="font-semibold text-slate-900">{nativeText(payment.fromHeld, cur)}</span>
                </p>
              )}
              {payment.short > 0 && (
                <p className="flex justify-between gap-3">
                  <span>Exchanged from CAD for you</span>
                  <span className="font-semibold text-slate-900">
                    {`${money.format(payment.cadPaid)} → ${nativeText(payment.short, cur)}`}
                  </span>
                </p>
              )}
            </div>
          </div>
        )}
        {foreign && !buying && (
          <div {...row(2)}>
            <p className="rounded-md bg-slate-50 px-2 py-1.5 text-xs text-slate-600">
              {`The money is kept in ${cur}, not exchanged back: exchange it to CAD whenever you like.`}
            </p>
          </div>
        )}
        <div {...row(2)}>
          <div className="flex justify-between gap-4 border-t border-slate-100 pt-1.5">
            <dt className="text-slate-500">{foreign ? "Cash in CAD" : "Cash"}</dt>
            <dd className="text-slate-900">
              {money.format(cad)} <span className="text-slate-400">→</span>{" "}
              <span className="font-semibold">
                <Tween value={after ? cadAfter : cad} format={moneyText} />
              </span>
            </dd>
          </div>
          {foreign && (
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">{`Cash in ${cur}`}</dt>
              <dd className="text-slate-900">
                {nativeText(held, cur)} <span className="text-slate-400">→</span>{" "}
                <span className="font-semibold">
                  <Tween value={after ? heldAfter : held} format={(x) => nativeText(x, cur)} />
                </span>
              </dd>
            </div>
          )}
        </div>
        <div {...row(3)}>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">Shares</dt>
            <dd className="text-slate-900">
              {shares.toLocaleString("en-CA")} <span className="text-slate-400">→</span>{" "}
              <span className="font-semibold">
                <Tween value={after ? sharesAfter : shares} format={countText} />
              </span>
            </dd>
          </div>
        </div>
      </dl>

      {/* The money, split between cash and shares: sliding from now to after the trade. */}
      <div {...row(4)} className="rise-in mt-3">
        <div className="flex h-2 overflow-hidden rounded-xs bg-slate-200" aria-hidden>
          <span
            className="h-full bg-slate-400 transition-[width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ width: `${cashShare}%` }}
          />
          <span className="h-full flex-1 border-l-2 border-white bg-slate-900" />
        </div>
        <p className="mt-1 flex justify-between text-xs tabular-nums text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-xs bg-slate-400" />
            Cash <Tween value={cashShare} format={(x) => `${Math.round(x)}%`} />
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-xs bg-slate-900" />
            In shares <Tween value={100 - cashShare} format={(x) => `${Math.round(x)}%`} />
          </span>
        </p>
      </div>

      <p
        {...row(5)}
        className="confirm-warning rise-in mt-4 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 transition-colors duration-300"
      >
        <svg aria-hidden viewBox="0 0 16 16" className="size-3.5 shrink-0 overflow-visible">
          <path
            className="confirm-shackle"
            d="M5.5 7V4.5a2.5 2.5 0 0 1 5 0V7"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <rect x="3" y="6.5" width="10" height="7.5" rx="1.5" fill="currentColor" />
        </svg>
        Once confirmed, this trade can&apos;t be undone.
      </p>

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={() => onDone(false)}
          disabled={confirmed}
          className={`${LIGHT} ${ACTION} flex-1 justify-center`}
        >
          <svg
            aria-hidden
            viewBox="0 0 16 16"
            className="size-3.5 transition-transform duration-300 group-enabled:group-hover:rotate-90"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            <path d="m4 4 8 8M12 4l-8 8" />
          </svg>
          Cancel
        </button>
        <button
          ref={button}
          type="button"
          onClick={confirm}
          className={`confirm-go ${confirmed ? DONE : DARK} ${ACTION} flex-1 justify-center`}
        >
          <svg
            aria-hidden
            viewBox="0 0 16 16"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path
              key={confirmed ? "drawn" : "rest"}
              className={confirmed ? "confirm-check" : ""}
              pathLength={1}
              d="m3 8.5 3.2 3.2L13 4.8"
            />
          </svg>
          {confirmed ? "Order placed" : `Place ${buying ? "buy" : "sell"} order`}
        </button>
      </div>
    </Popup>
  );
}

// A warning under the trading controls (why a trade can't be made, or why prices didn't
// load), with its warning mark. It fades and slides in, opening up room for itself, and when
// it is cleared it fades out as the room closes, keeping its words until it has gone; each
// new attempt (`attempt`) brings it in afresh, so a repeat is noticed.
function Notice({ message, attempt }: { message: string | null; attempt: number }) {
  const [last, setLast] = useState(message);
  if (message && message !== last) setLast(message);
  const open = Boolean(message);
  return (
    <div
      role="alert"
      className={`grid transition-[grid-template-rows,opacity] duration-(--fade) ease-out ${
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      }`}
    >
      <div className="overflow-hidden">
        {last && (
          <p
            key={attempt}
            className="notice-in mt-3 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            <WarnMark className="size-4 text-red-600" />
            {open ? message : last}
          </p>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-semibold tabular-nums text-slate-900">{value}</dd>
      {note && <dd className="text-xs text-slate-500">{note}</dd>}
    </div>
  );
}
