"use client";

import { createContext, Fragment, useContext, useRef, useState } from "react";
import Popup from "@/components/Popup";
import type { RiskWhy, RunReport } from "@/lib/cardRun";
import { POPUP_OUT_MS } from "@/lib/popup";
import { button, EMPTY_STATE, FOCUS_RING, LABEL, PANEL_TITLE, SECTION_TITLE, TAG_SHAPE } from "@/lib/ui";

// A trade, as the report lists those since the ranking before.
export type ReportTrade = { day: number; side: "Bought" | "Sold"; symbol: string; shares: number; cad: number };

const cad = (n: number) => `$${n.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (n: number) => `${n.toLocaleString("en-CA", { maximumFractionDigits: 1 })}%`;

const HEAD = "px-2.5 py-1.5 text-right text-xs font-semibold uppercase tracking-wide text-ink-subtle";
const CELL = "px-2.5 py-2 text-right text-ink-muted";
const signed = (n: number | null) => (n === null ? "—" : `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`);
const LEVEL_TONE: Record<string, string> = {
  Low: "bg-success-tint text-success",
  Medium: "bg-caution-tint text-caution",
  High: "bg-alert-tint text-alert",
};
// A risk level as a small tag in its colour (none: a dash).
function Level({ level }: { level: string | null }) {
  if (!level) return <span className="text-ink-faint">—</span>;
  const tone = LEVEL_TONE[level] ?? "bg-surface-muted text-ink-body";
  return <span className={`${TAG_SHAPE} ${tone}`}>{level}</span>;
}
// A price's direction over a term: an arrow, up green, down red, level grey.
function Direction({ dir }: { dir: "rise" | "stable" | "fall" | null }) {
  if (!dir) return <span className="text-ink-ghost">·</span>;
  return dir === "rise" ? (
    <span className="text-success-soft">↑</span>
  ) : dir === "fall" ? (
    <span className="text-negative">↓</span>
  ) : (
    <span className="text-ink-faint">→</span>
  );
}

// The starting report's ranking: each of the top with what the monitors read of it (its price's
// and dividend's risk levels, an ETF's CSA rating, its price's direction over the short, medium and
// long terms), its yield and its change over the past year; those it holds marked.
function RankTable({ report }: { report: RunReport }) {
  const csa = report.ranking.some((r) => r.detail.csa !== null);
  // The one opened, to show why it is at its risk levels.
  const [open, setOpen] = useState<string | null>(null);
  const columns = csa ? 8 : 7;
  return (
    <div className="mt-2 overflow-x-auto rounded-lg border border-line">
      <table className="w-full text-sm tabular-nums">
        <thead className="bg-surface-sunken">
          <tr>
            <th className={`${HEAD} text-left`}>#</th>
            <th className={`${HEAD} text-left`}>Holding</th>
            <th className={HEAD}>Price risk</th>
            <th className={HEAD}>Dividend risk</th>
            {csa && <th className={HEAD}>CSA</th>}
            <th className={HEAD} title="Short, medium and long term">
              Trend
            </th>
            <th className={HEAD}>Yield</th>
            <th className={HEAD}>1 year</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line-faint">
          {report.ranking.map((r) => {
            const held = r.place <= report.hold;
            const d = r.detail;
            const shown = open === r.symbol;
            const why = report.why[r.symbol];
            return (
              <Fragment key={r.symbol}>
              <tr
                tabIndex={why ? 0 : undefined}
                aria-expanded={why ? shown : undefined}
                onClick={why ? () => setOpen(shown ? null : r.symbol) : undefined}
                onKeyDown={(e) => {
                  if (why && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    setOpen(shown ? null : r.symbol);
                  }
                }}
                className={`${held ? "bg-surface" : "bg-surface-sunken/60"} ${why ? `cursor-pointer transition-colors hover:bg-surface-sunken ${FOCUS_RING}` : ""}`}
              >
                <td className="px-2.5 py-2">
                  <span
                    className={`grid size-5 place-items-center rounded-full text-[11px] font-semibold ${
                      held ? "bg-inverse text-on-inverse" : "bg-surface-strong text-ink-muted"
                    }`}
                  >
                    {r.place}
                  </span>
                </td>
                <td className="max-w-44 truncate px-2.5 py-2 font-semibold text-ink">
                  {r.name}
                  <Ticker symbol={r.symbol} />
                </td>
                <td className={CELL}>
                  <Level level={d.priceRisk} />
                </td>
                <td className={CELL}>
                  <Level level={d.dividendRisk} />
                </td>
                {csa && <td className={`${CELL} whitespace-nowrap text-xs`}>{d.csa ?? "—"}</td>}
                <td className={`${CELL} whitespace-nowrap`}>
                  <span className="inline-flex gap-1" aria-label={`Short ${d.trend.short}, medium ${d.trend.medium}, long ${d.trend.long}`}>
                    <Direction dir={d.trend.short} />
                    <Direction dir={d.trend.medium} />
                    <Direction dir={d.trend.long} />
                  </span>
                </td>
                <td className={CELL}>{d.yieldPct === null ? "—" : `${d.yieldPct.toFixed(1)}%`}</td>
                <td className={`${CELL} ${d.yearPct === null ? "" : d.yearPct >= 0 ? "text-success" : "text-negative-strong"}`}>
                  {signed(d.yearPct)}
                </td>
              </tr>
              {shown && why && (
                <tr>
                  <td colSpan={columns} className="bg-surface-sunken px-3 py-3">
                    <Breakdown why={why} />
                  </td>
                </tr>
              )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const TERM_NAME = { short: "Short", medium: "Medium", long: "Long" } as const;
const ANSWER_TONE = { stable: "bg-success-tint text-success", fluctuate: "bg-caution-tint text-caution" } as const;
const days = (n: number | null) => (n === null ? "" : n >= 252 ? `${+(n / 252).toFixed(1)} yr` : `${n} days`);
// A term's answer as a small tag (none known: a dash).
function Answer({ answer }: { answer: "stable" | "fluctuate" | null }) {
  if (!answer) return <span className="text-ink-faint">Not enough history</span>;
  return <span className={`${TAG_SHAPE} ${ANSWER_TONE[answer]}`}>{answer === "stable" ? "Stable" : "Fluctuate"}</span>;
}
const DIRECTION_TONE = {
  rise: "bg-success-tint text-success",
  stable: "bg-surface-muted text-ink-body",
  fall: "bg-alert-tint text-alert",
} as const;
const DIRECTION_NAME = { rise: "Rising", stable: "Steady", fall: "Falling" } as const;
// A term's direction as a small tag (none known: a note).
function Heading({ dir }: { dir: "rise" | "stable" | "fall" | null }) {
  if (!dir) return <span className="text-ink-faint">Not enough history</span>;
  return <span className={`${TAG_SHAPE} ${DIRECTION_TONE[dir]}`}>{DIRECTION_NAME[dir]}</span>;
}
// Why a pick is where it is: what the risk monitor read (`risk`), what the trend monitor read
// (`trend`), or both, one after the other.
function Breakdown({ why, show = "both" }: { why: RiskWhy; show?: "risk" | "trend" | "both" }) {
  return (
    <div className="space-y-4">
      {show !== "trend" && (
        <div>
          <p className="text-xs font-semibold text-ink">Risk monitor</p>
          <div className="mt-1.5">
            <RiskBreakdown why={why} />
          </div>
        </div>
      )}
      {show !== "risk" && (
        <div className={show === "both" ? "border-t border-line pt-3" : undefined}>
          <p className="text-xs font-semibold text-ink">Trend monitor</p>
          <div className="mt-1.5">
            <TrendBreakdown why={why} />
          </div>
        </div>
      )}
    </div>
  );
}
// What the trend monitor read: for the price and the dividend, each term's change (a year's on
// average, over more than a year) against the lines it must reach to have risen or fallen.
function TrendBreakdown({ why }: { why: RiskWhy }) {
  const rows = (list: RiskWhy["trend"]["price"], withDays: boolean) =>
    list.map((t) => (
      <tr key={t.term}>
        <td className="py-1.5 text-ink-body">
          {TERM_NAME[t.term]} {withDays && <span className="text-ink-faint">{days(t.days)}</span>}
        </td>
        <td className="py-1.5 text-right text-ink">{signed(t.change)}</td>
        <td className="whitespace-nowrap py-1.5 text-right text-ink-subtle">
          {t.fall === null || t.rise === null ? "—" : `${signed(t.fall).replace(".0", "")} / ${signed(t.rise).replace(".0", "")}`}
        </td>
        <td className="py-1.5 pl-2 text-right">
          <Heading dir={t.answer} />
        </td>
      </tr>
    ));
  const table = (title: string, body: React.ReactNode) => (
    <div>
      <p className={PANEL_TITLE}>{title}</p>
      <table className="mt-1.5 w-full text-xs tabular-nums">
        <thead>
          <tr className="text-ink-subtle">
            <th className="py-1 text-left font-medium">Term</th>
            <th className="py-1 text-right font-medium">Change</th>
            <th className="py-1 text-right font-medium">Fall / rise</th>
            <th className="py-1 text-right font-medium" />
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">{body}</tbody>
      </table>
    </div>
  );
  return (
    <div className="text-left">
      <div className="grid gap-4 sm:grid-cols-2">
        {table("Price", rows(why.trend.price, true))}
        {why.pays ? (
          table("Dividend", rows(why.trend.dividend, false))
        ) : (
          <div>
            <p className={PANEL_TITLE}>Dividend</p>
            <p className="mt-1.5 text-xs text-ink-subtle">Pays no dividend, so it is on no dividend line.</p>
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-ink-subtle">
        Over more than a year, the change is a year&apos;s on average. At or past the rise line it rose; at or past the
        fall line it fell; between them, it held steady.
      </p>
    </div>
  );
}

// Why a pick is at its risk levels: for the price, each term's swings (its volatility, a year's)
// against the most they may be; for the dividend, each term's change against its stable range.
function RiskBreakdown({ why }: { why: RiskWhy }) {
  const table = (title: string, level: string | null, head: [string, string], rows: React.ReactNode) => (
    <div>
      <p className="flex items-center gap-2">
        <span className={PANEL_TITLE}>{title}</span>
        <Level level={level} />
      </p>
      <table className="mt-1.5 w-full text-xs tabular-nums">
        <thead>
          <tr className="text-ink-subtle">
            <th className="py-1 text-left font-medium">Term</th>
            <th className="py-1 text-right font-medium">{head[0]}</th>
            <th className="py-1 text-right font-medium">{head[1]}</th>
            <th className="py-1 text-right font-medium" />
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">{rows}</tbody>
      </table>
    </div>
  );
  return (
    <div className="text-left">
      <div className="grid gap-4 sm:grid-cols-2">
        {table(
          "Price",
          why.priceLevel,
          ["Swings", "Stable up to"],
          why.price.map((t) => (
            <tr key={t.term}>
              <td className="py-1.5 text-ink-body">
                {TERM_NAME[t.term]} <span className="text-ink-faint">{days(t.days)}</span>
              </td>
              <td className="py-1.5 text-right text-ink">{t.vol === null ? "—" : `${t.vol.toFixed(1)}%`}</td>
              <td className="py-1.5 text-right text-ink-subtle">{t.limit === null ? "—" : `${t.limit.toFixed(1)}%`}</td>
              <td className="py-1.5 pl-2 text-right">
                <Answer answer={t.answer} />
              </td>
            </tr>
          )),
        )}
        {!why.pays ? (
          <div>
            <p className={PANEL_TITLE}>Dividend</p>
            <p className="mt-1.5 text-xs text-ink-subtle">Pays no dividend, so it is on no dividend line.</p>
          </div>
        ) : table(
          "Dividend",
          why.dividendLevel,
          ["Change", "Stable range"],
          why.dividend.map((t) => (
            <tr key={t.term}>
              <td className="py-1.5 text-ink-body">{TERM_NAME[t.term]}</td>
              <td className="py-1.5 text-right text-ink">{signed(t.change)}</td>
              <td className="whitespace-nowrap py-1.5 text-right text-ink-subtle">
                {signed(t.down).replace(".0", "")} to {signed(t.up).replace(".0", "")}
              </td>
              <td className="py-1.5 pl-2 text-right">
                <Answer answer={t.answer} />
              </td>
            </tr>
          )),
        )}
      </div>
      <p className="mt-2 text-xs text-ink-subtle">
        Swings are the price&apos;s volatility, a year&apos;s, as the CSA measures a fund&apos;s. Fluctuating over no term
        is low risk; one, medium; two or three, high.
      </p>
    </div>
  );
}

// What the ranking left out and why; each ticker a buy card avoided opens why it is at its risk levels.
function LeftOut({ report }: { report: RunReport }) {
  const [open, setOpen] = useState<string | null>(null);
  const { blind, nameOf } = useBlind();
  const label = (s: string) => (blind ? nameOf(s) : s);
  return (
    <div className="mt-2 space-y-2 text-sm">
      {report.left.map((l) => (
        <div key={l.reason}>
          <p className="text-ink-muted">{l.reason}</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {l.symbols.map((s) =>
              report.why[s] ? (
                <button
                  key={s}
                  type="button"
                  aria-expanded={open === s}
                  onClick={() => setOpen(open === s ? null : s)}
                  className={`rounded-sm border px-2 py-0.5 text-xs transition-colors ${FOCUS_RING} ${
                    open === s
                      ? "border-ink bg-inverse text-on-inverse"
                      : "border-line bg-surface text-ink-body hover:border-line-strong"
                  }`}
                >
                  {label(s)}
                </button>
              ) : (
                <span key={s} className="rounded-sm border border-line bg-surface px-2 py-0.5 text-xs text-ink-subtle">
                  {label(s)}
                </span>
              ),
            )}
          </div>
          {open && l.symbols.includes(open) && report.why[open] && (
            <div key={open} className="text-fade-in mt-2 rounded-lg border border-line bg-surface-sunken p-3">
              <Breakdown why={report.why[open]} show={l.by ?? "both"} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// A strategy's report, in a pop-up (lib/cardRun.ts's RunReport): as it starts, its ranking and how
// it plans to allocate the money it has; at a new ranking, its ranking against the last, the
// trades since, and each holding's share of the fund. Its parts rise in one after another.
// In a blind test (the Sandbox's random sets): no ticker shown, as they would name what is held;
// each one by the name the test gives it (`nameOf`: its kind's, or the player's alias) instead.
const Blind = createContext<{ blind: boolean; nameOf: (symbol: string) => string }>({ blind: false, nameOf: (s) => s });
const useBlind = () => useContext(Blind);
// (A ticker beside a name: none, when blind.)
function Ticker({ symbol, className = "ml-1.5 text-xs font-normal text-ink-subtle" }: { symbol: string; className?: string }) {
  const { blind } = useBlind();
  return blind ? null : <span className={className}>{symbol}</span>;
}

export default function StrategyReport({
  report,
  trades,
  onClose,
  blind = false,
  nameOf = (s) => s,
}: {
  report: RunReport;
  trades: ReportTrade[];
  onClose: () => void;
  blind?: boolean;
  nameOf?: (symbol: string) => string;
}) {
  return (
    <Blind.Provider value={{ blind, nameOf }}>
      <ReportPopup report={report} trades={trades} onClose={onClose} />
    </Blind.Provider>
  );
}
function ReportPopup({ report, trades, onClose }: { report: RunReport; trades: ReportTrade[]; onClose: () => void }) {
  const { blind, nameOf } = useBlind();
  const [leaving, setLeaving] = useState(false);
  const ok = useRef<HTMLButtonElement>(null);
  const close = () => {
    if (leaving) return;
    setLeaving(true);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(onClose, calm ? 0 : POPUP_OUT_MS);
  };
  const start = report.kind === "start";
  const since = trades.filter((t) => t.day > report.since && t.day <= report.day);
  const row = (i: number) => ({ className: "rise-in", style: { animationDelay: `${80 + i * 70}ms` } });
  const bar = (value: number, dark: boolean) => (
    <span className="relative h-1.5 w-24 shrink-0 overflow-hidden rounded-xs bg-surface-muted">
      <span
        className={`absolute inset-y-0 left-0 rounded-xs ${dark ? "bg-inverse" : "bg-track-strong"}`}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </span>
  );

  return (
    <Popup
      label={start ? "Starting report" : `Ranking update, Day ${report.day}`}
      leaving={leaving}
      onClose={close}
      initialFocus={ok}
      className={`flex max-h-[85vh] w-full flex-col overflow-hidden ${start ? "max-w-2xl" : "max-w-lg"}`}
    >
      <div className="overflow-y-auto p-6">
        <p className={LABEL}>{start ? "Starting report" : "Ranking update"}</p>
        <p className={`mt-1 ${SECTION_TITLE}`}>Day {report.day}</p>
        <p className="mt-1 text-sm text-ink-muted">
          {report.of
            ? `${report.of} in its target ranked. It holds the top ${Math.min(report.hold, report.of)}.`
            : "Nothing in its target could be ranked."}
        </p>

        {start && report.setup.length > 0 && (
          <div {...row(0)}>
            <p className={`mt-5 ${PANEL_TITLE}`}>Strategy</p>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg border border-line bg-surface-sunken px-3 py-2.5 text-sm">
              {report.setup.map((x) => (
                <div key={x.label} className="contents">
                  <dt className="text-ink-subtle">{x.label}</dt>
                  <dd className="text-ink">{x.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {/* The ranking: the top of it; as it starts, what the monitors read of each; after, each
            one's move since the ranking before. */}
        <div {...row(1)}>
          <p className={`mt-5 ${PANEL_TITLE}`}>Ranking</p>
          {report.ranking.length && start ? (
            <RankTable report={report} />
          ) : report.ranking.length ? (
            <ol className="mt-2 divide-y divide-line-faint rounded-lg border border-line">
              {report.ranking.map((r) => {
                const moved = r.was === null ? null : r.was - r.place;
                return (
                  <li
                    key={r.symbol}
                    className={`flex items-center gap-3 px-3 py-2 text-sm ${r.place <= report.hold ? "bg-surface" : "bg-surface-sunken"}`}
                  >
                    <span
                      className={`grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold tabular-nums ${
                        r.place <= report.hold ? "bg-inverse text-on-inverse" : "bg-surface-strong text-ink-muted"
                      }`}
                    >
                      {r.place}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-semibold text-ink">
                      {r.name}
                      <Ticker symbol={r.symbol} />
                    </span>
                    {!start &&
                      (moved === null ? (
                        <span className={`${TAG_SHAPE} tag-unlocked`}>New</span>
                      ) : moved > 0 ? (
                        <span className="text-xs font-semibold tabular-nums text-success">↑{moved}</span>
                      ) : moved < 0 ? (
                        <span className="text-xs font-semibold tabular-nums text-negative-strong">↓{-moved}</span>
                      ) : (
                        <span className="text-xs text-ink-faint">–</span>
                      ))}
                  </li>
                );
              })}
              {/* Dropped out of the ranking shown since the one before: greyed, at its foot, each
                  with its place then. */}
              {!start &&
                (report.dropped ?? []).map((d) => (
                  <li key={`out-${d.symbol}`} className="row-dropped flex items-center gap-3 bg-surface-sunken px-3 py-2 text-sm">
                    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-surface-strong text-[11px] font-semibold tabular-nums text-ink-faint">
                      –
                    </span>
                    <span className="min-w-0 flex-1 truncate font-semibold text-ink-faint">
                      {d.name}
                      <Ticker symbol={d.symbol} className="ml-1.5 text-xs font-normal text-ink-faint" />
                    </span>
                    <span className="text-xs tabular-nums text-ink-faint">was {d.was}</span>
                    <span className={`${TAG_SHAPE} tag-dropped`}>Out</span>
                  </li>
                ))}
            </ol>
          ) : (
            <p className={`mt-2 ${EMPTY_STATE}`}>None</p>
          )}
        </div>

        {/* What the ranking left out, and why. */}
        {report.left.length > 0 && (
          <div {...row(2)}>
            <p className={`mt-5 ${PANEL_TITLE}`}>Left out</p>
            <LeftOut report={report} />
          </div>
        )}

        {/* As it starts, its plan: each of the top's share to aim for, and what it bought of it with
            the money it has. */}
        {start ? (
          <div {...row(3)}>
            <p className={`mt-5 ${PANEL_TITLE}`}>Allocation plan</p>
            <p className="mt-1 text-sm text-ink-muted">
              {report.total > 0 ? `With ${cad(report.total)} available.` : "No money available yet."}
            </p>
            {report.plan.length > 0 && (
              <div className="mt-2 overflow-x-auto rounded-lg border border-line">
                <table className="w-full text-sm tabular-nums">
                  <thead className="bg-surface-sunken">
                    <tr>
                      <th className={`${HEAD} text-left`}>Holding</th>
                      <th className={HEAD}>Target</th>
                      <th className={HEAD}>Price</th>
                      <th className={HEAD}>Est. shares</th>
                      <th className={HEAD}>Est. amount</th>
                      <th className={HEAD}>% of total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-faint">
                    {report.plan.map((p) => {
                      const got = report.bought.find((b) => b.symbol === p.symbol);
                      const now = report.fund.find((f) => f.symbol === p.symbol);
                      return (
                        <tr key={p.symbol}>
                          <td className="max-w-48 truncate px-2.5 py-2 text-ink">
                            {p.name}
                            <Ticker symbol={p.symbol} className="ml-1.5 text-xs text-ink-subtle" />
                          </td>
                          <td className={CELL}>{pct(p.pct)}</td>
                          <td className={CELL}>{got ? cad(got.price) : "—"}</td>
                          <td className={CELL}>{got ? got.shares.toLocaleString("en-CA") : "—"}</td>
                          <td className={CELL}>{got ? cad(got.cost) : "—"}</td>
                          <td className={`${CELL} font-semibold text-ink`}>{now ? pct(now.pct) : "—"}</td>
                        </tr>
                      );
                    })}
                    <tr className="bg-surface-sunken/60 text-ink-subtle">
                      <td className="px-2.5 py-2">Kept as cash</td>
                      <td className={CELL} colSpan={3} />
                      <td className={CELL}>{cad(report.cash)}</td>
                      <td className={CELL}>{pct(report.total ? (report.cash / report.total) * 100 : 0)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* The trades since the ranking before. */}
            <div {...row(1)}>
              <p className={`mt-5 ${PANEL_TITLE}`}>Trades since Day {report.since}</p>
              {since.length ? (
                <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-sm tabular-nums">
                  {since.map((t, i) => (
                    <li key={i} className="flex items-center gap-3">
                      <span className="w-14 shrink-0 text-xs text-ink-subtle">Day {t.day}</span>
                      <span className={`w-12 shrink-0 font-semibold ${t.side === "Bought" ? "text-success" : "text-negative-strong"}`}>
                        {t.side}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-ink">
                        {t.shares.toLocaleString("en-CA")} {blind ? nameOf(t.symbol) : t.symbol}
                      </span>
                      <span className="text-right text-ink-muted">{cad(t.cad)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={`mt-2 ${EMPTY_STATE}`}>None</p>
              )}
            </div>
            {/* The fund now: each holding's share, and the cash's. */}
            <div {...row(2)}>
              <p className={`mt-5 ${PANEL_TITLE}`}>Fund</p>
              {report.reallocated && <p className="mt-1 text-sm text-ink-muted">Reallocated by the new ranking.</p>}
              <ul className="mt-2 space-y-1.5 text-sm">
                {report.fund.map((f) => (
                  <li key={f.symbol} className="flex items-center gap-3">
                    <span className="min-w-0 flex-1 truncate text-ink">{f.name}</span>
                    {bar(f.pct, true)}
                    <span className="w-12 text-right tabular-nums text-ink-muted">{pct(f.pct)}</span>
                  </li>
                ))}
                <li className="flex items-center gap-3 text-ink-subtle">
                  <span className="flex-1">Cash</span>
                  {bar(report.total ? (report.cash / report.total) * 100 : 0, false)}
                  <span className="w-12 text-right tabular-nums">
                    {pct(report.total ? (report.cash / report.total) * 100 : 0)}
                  </span>
                </li>
              </ul>
            </div>
          </>
        )}
      </div>
      <div className="flex justify-end border-t border-line-faint px-6 py-4">
        <button ref={ok} type="button" onClick={close} className={button("primary")}>
          Continue
        </button>
      </div>
    </Popup>
  );
}

// The reports so far, to open again: each a row (its kind and day).
export function ReportList({ reports, onOpen }: { reports: RunReport[]; onOpen: (i: number) => void }) {
  return (
    <ul className="divide-y divide-line-faint overflow-hidden rounded-lg border border-line bg-surface">
      {reports.map((r, i) => (
        <li key={`${r.kind}-${r.day}`}>
          <button
            type="button"
            onClick={() => onOpen(i)}
            className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-surface-sunken"
          >
            <span className="font-semibold text-ink">{r.kind === "start" ? "Starting report" : "Ranking update"}</span>
            <span className="tabular-nums text-ink-subtle">Day {r.day}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
