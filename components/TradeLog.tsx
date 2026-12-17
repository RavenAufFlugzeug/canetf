"use client";

import { useEffect, useId, useState } from "react";
import FoldButton from "@/components/FoldButton";
import KindMark from "@/components/KindMark";
import { BuyMark, DividendMark, SellMark } from "@/components/TestMarks";
import { moneyFormatter, rateDecimals } from "@/lib/money";
import { LABEL, FOCUS_RING, EMPTY_STATE } from "@/lib/ui";
import { useSlidingPill } from "@/lib/useSlidingPill";

// A trade, or a cash dividend received ("Dividend": `shares` held going into its ex-dividend
// date, `price` the dividend per share), as the record lists them.
export type LoggedTrade = {
  symbol: string;
  day: number;
  side: "Bought" | "Sold" | "Dividend";
  shares: number;
  price: number; // per share, in the currency the pick trades in
  rate: number; // how many CAD one unit of that currency was worth that day (1 for CAD)
};
// A dividend per share, finer than a cent when small ("0.0910").
function perShareText(t: LoggedTrade, currency: string | null) {
  const digits = t.price < 1 ? 4 : 2;
  const n = t.price.toLocaleString("en-CA", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return !currency || currency === "CAD" ? `$${n}` : `${n} ${currency}`;
}
// A trade's price per share in its own currency; in another than CAD, with that day's rate
// ("182.40 USD · 1 USD = $1.3986").
function priceText(t: LoggedTrade, currency: string | null) {
  if (!currency || currency === "CAD") return money.format(t.price);
  const { decimals } = moneyFormatter(currency);
  const price = t.price.toLocaleString("en-CA", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${price} ${currency} · 1 ${currency} = ${moneyFormatter("CAD", rateDecimals(t.rate)).format(t.rate)}`;
}
// The cash a trade moved, in the share's currency: "283.11 TWD", or as money for CAD.
function amountText(t: LoggedTrade, currency: string | null) {
  const amount = Math.round(t.shares * t.price * 100) / 100;
  if (!currency || currency === "CAD") return money.format(amount);
  const { decimals } = moneyFormatter(currency);
  return `${amount.toLocaleString("en-CA", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} ${currency}`;
}
// The cash a trade moved, in CAD at the day's rate, to the cent.
const cadOf = (t: LoggedTrade) => Math.round(t.shares * t.price * t.rate * 100) / 100;
// How a pick looks: its kind's mark, on its sector's colour.
export type PickLook = { kind: string; color: string; ink: string; currency?: string | null };

const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });
const sharesText = (n: number) => `${n.toLocaleString("en-CA")} ${n === 1 ? "share" : "shares"}`;
const tradesText = (n: number) => `${n} ${n === 1 ? "trade" : "trades"}`;
// How many trades and dividends: "3 trades", "3 trades · 2 dividends", "1 dividend".
const entriesText = (list: LoggedTrade[]) => {
  const paid = list.filter((t) => t.side === "Dividend").length;
  const traded = list.length - paid;
  const dividends = paid ? `${paid} ${paid === 1 ? "dividend" : "dividends"}` : "";
  return traded || !paid ? `${tradesText(traded)}${dividends ? ` · ${dividends}` : ""}` : dividends;
};
// Money in green, money out red.
const tone = (x: number) => (x > 0 ? "text-positive" : x < 0 ? "text-negative" : "text-ink");
const netText = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${money.format(Math.abs(x))}`;

// What a run of trades came to: bought, sold, the dividends received, and the cash it made or
// spent (dividends are cash in, as sales are).
function totals(trades: LoggedTrade[]) {
  const sum = (side: LoggedTrade["side"]) =>
    trades.filter((t) => t.side === side).reduce((total, t) => total + cadOf(t), 0);
  const bought = sum("Bought");
  const sold = sum("Sold");
  const dividends = sum("Dividend");
  return { bought, sold, dividends, net: sold + dividends - bought };
}

// A pick's badge: its kind's mark on its sector's colour.
function Badge({ look, className }: { look?: PickLook; className: string }) {
  return (
    <span
      className={`kind-badge grid shrink-0 place-items-center rounded-full ${className}`}
      style={{
        background: look?.color ?? "var(--theme-line)",
        color: look?.ink ?? "var(--theme-ink)",
        ["--badge" as string]: look?.color ?? "var(--theme-ink-faint)",
      }}
    >
      <KindMark kind={look?.kind ?? "Company"} className="size-[70%]" />
    </span>
  );
}

// The Sandbox test's trade record, above the buttons that move the test on. A summary on top
// (what is shown, how much was bought and sold); then two strips of chips to narrow it: by
// holding (every pick, or one that was traded) and by day (every day, or one that had trades,
// with arrows to step between them). Then the board: a scrollable list of trades, the latest
// first, under a header for each day that stays in view as it scrolls. A row shows the pick's
// badge (its mark moving when pointed at, as elsewhere), its name, buy or sell, how many at
// what price, and the cash it moved (money in green, money out red). Narrowing it, the board
// fades over; a new trade slides in, lit a moment. Its Fold / Open button folds all but the
// summary away, and opens it again.
export default function TradeLog({
  trades,
  looks,
  nameOf,
}: {
  trades: LoggedTrade[];
  looks: Record<string, PickLook>;
  nameOf: (symbol: string) => string;
}) {
  const [pickView, setPickView] = useState<string>("all");
  const [dayView, setDayView] = useState<number | "all">("all");
  // Whether the filters and the board are open (they start open; Fold folds them away under
  // the summary, as the Holdings Map's key does).
  const [open, setOpen] = useState(true);
  const id = useId();

  // The picks traded, in the order first traded; one no longer among them shows all.
  const symbols = [...new Set(trades.map((t) => t.symbol))];
  const pick = pickView !== "all" && symbols.includes(pickView) ? pickView : "all";
  const ofPick = pick === "all" ? trades : trades.filter((t) => t.symbol === pick);
  // The days with trades (of that pick), earliest first; likewise.
  const days = [...new Set(ofPick.map((t) => t.day))].sort((a, b) => a - b);
  const day = dayView !== "all" && days.includes(dayView) ? dayView : "all";
  const shown = day === "all" ? ofPick : ofPick.filter((t) => t.day === day);
  const sum = totals(shown);

  // The day arrows move along the chips as they are laid out (All, then the latest day first):
  // the left one to the chip on the left, the right one to the chip on the right.
  const order: (number | "all")[] = ["all", ...[...days].reverse()];
  const arrow = (dir: -1 | 1) => {
    const to = order.indexOf(day) + dir;
    const usable = days.length > 0 && to >= 0 && to < order.length;
    return (
      <RoundArrow
        dir={dir}
        label={dir === -1 ? "Day to the left (later)" : "Day to the right (earlier)"}
        disabled={!usable}
        onClick={() => usable && setDayView(order[to])}
      />
    );
  };

  const what = `${pick === "all" ? "All holdings" : nameOf(pick)} · ${day === "all" ? "every day" : `Day ${day}`}`;

  return (
    <section aria-label="Trade record" className="rounded-xl border border-line bg-surface shadow-sm">
      {/* The summary: what is shown, and what it came to. */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border-b px-4 pb-3 pt-4 transition-colors duration-500 ${open ? "border-line-faint" : "border-transparent"}`}
      >
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink">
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
              <path d="M5 2.5h10a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1ZM7 6.5h6M7 10h6M7 13.5h3.5" />
            </svg>
            Trade record
          </p>
          <p key={what} className="text-fade-in mt-0.5 truncate text-xs text-ink-subtle">
            {what} · {entriesText(shown)}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <dl className="flex gap-4 text-right text-xs tabular-nums">
            <div>
              <dt className="text-ink-subtle">Bought</dt>
              <dd className="font-semibold text-ink">{money.format(sum.bought)}</dd>
            </div>
            <div>
              <dt className="text-ink-subtle">Sold</dt>
              <dd className="font-semibold text-ink">{money.format(sum.sold)}</dd>
            </div>
            {sum.dividends > 0 && (
              <div>
                <dt className="text-ink-subtle">Dividends</dt>
                <dd className="font-semibold text-positive">{money.format(sum.dividends)}</dd>
              </div>
            )}
            <div>
              <dt className="text-ink-subtle" title="In CAD, each trade at its day's rate">Cash moved (CAD)</dt>
              <dd className={`font-semibold ${tone(sum.net)}`}>{netText(sum.net)}</dd>
            </div>
          </dl>
          <FoldButton open={open} controls={id} onClick={() => setOpen(!open)} className="text-xs" />
        </div>
      </div>

      <div id={id} className="legend-fold" data-closed={open ? undefined : ""} inert={!open}>
        <div>
          {/* Which holding: all, or one that was traded. */}
          <div className="flex items-center gap-2 px-4 pt-3">
            <span className={`w-14 shrink-0 ${LABEL}`}>
              Holding
            </span>
            <Strip
              scrolls
              label="Holding"
              chosen={pick}
              onChoose={(v) => setPickView(String(v))}
              items={[
                { value: "all", label: "All", count: trades.length },
                ...symbols.map((s) => ({
                  value: s,
                  label: nameOf(s),
                  count: trades.filter((t) => t.symbol === s).length,
                  badge: looks[s],
                })),
              ]}
            />
          </div>

          {/* Which day: all, or one that had trades, with arrows to step between them. */}
          <div className="flex items-center gap-2 px-4 pt-2">
            <span className={`w-14 shrink-0 ${LABEL}`}>
              Day
            </span>
            {arrow(-1)}
            <Strip
              label="Day"
              chosen={day}
              onChoose={(v) => setDayView(v === "all" ? "all" : Number(v))}
              items={[
                { value: "all", label: "All", count: ofPick.length },
                ...[...days].reverse().map((d) => ({
                  value: d,
                  label: `Day ${d}`,
                  count: ofPick.filter((t) => t.day === d).length,
                })),
              ]}
            />
            {arrow(1)}
          </div>

          {/* The board. Keyed by what is shown, so a change fades the new list in. */}
          <div className="trade-board mt-2 max-h-72 overflow-y-auto px-2 pb-2">
            {trades.length === 0 ? (
              <div className={`m-2 ${EMPTY_STATE}`}>
                No trades yet.
              </div>
            ) : (
              <Board
                key={`${pick}|${day}`}
                trades={trades}
                pick={pick}
                days={day === "all" ? [...days].reverse() : [day]}
                looks={looks}
                nameOf={nameOf}
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

type Item = { value: string | number; label: string; count: number; badge?: PickLook };

// A round button with an arrow pointing back (-1) or on (1), which nudges that way when
// pointed at; greyed out when there is nowhere to go.
function RoundArrow({
  dir,
  label,
  disabled,
  onClick,
}: {
  dir: -1 | 1;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`group grid size-7 shrink-0 place-items-center rounded-lg border border-line bg-surface text-ink-body transition duration-200 hover:border-line-strong hover:bg-surface-sunken hover:text-ink active:scale-90 disabled:pointer-events-none disabled:opacity-35 ${FOCUS_RING}`}
    >
      <svg
        aria-hidden
        viewBox="0 0 12 12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`size-3 transition-transform duration-300 ease-out ${
          dir === -1 ? "motion-safe:group-hover:-translate-x-0.5" : "motion-safe:group-hover:translate-x-0.5"
        }`}
      >
        <path d={dir === -1 ? "M7.5 2.5 4 6l3.5 3.5" : "M4.5 2.5 8 6 4.5 9.5"} />
      </svg>
    </button>
  );
}

// A row of chips, one chosen, scrolling sideways when they don't fit, in the look of the
// site's switch (SlideTabs): a white pill springs across a light grey track behind the
// chosen one, and the strip scrolls it into view. With `scrolls`, it has arrows at
// its ends to scroll it a stretch at a time (greyed out at either end, both while it all
// fits), and the mouse wheel scrolls it sideways while there is more that way.
function Strip({
  label,
  items,
  chosen,
  onChoose,
  scrolls = false,
}: {
  label: string;
  items: Item[];
  chosen: string | number;
  onChoose: (value: string | number) => void;
  scrolls?: boolean;
}) {
  // Whether there is more of the strip off to the left, and to the right.
  const [ends, setEnds] = useState({ left: false, right: false });
  const shape = items.map((i) => `${i.value}:${i.count}`).join(",");
  const chosenChip = `[data-value="${CSS.escape(String(chosen))}"]`;
  const { group: strip, pill } = useSlidingPill(chosenChip, shape);
  // The chosen chip scrolled to the middle of the strip, as far as it will go.
  useEffect(() => {
    const chip = strip.current?.querySelector<HTMLElement>(chosenChip);
    if (!chip) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const box = strip.current!;
    const left = chip.offsetLeft - (box.clientWidth - chip.offsetWidth) / 2;
    box.scrollTo({ left: Math.max(0, left), behavior: calm ? "auto" : "smooth" });
  }, [strip, chosenChip, shape]);

  // Keep track of where the strip is scrolled to (as it scrolls, and as it or its chips
  // change size), and turn the wheel into sideways scrolling while it can go that way.
  useEffect(() => {
    const box = strip.current;
    if (!scrolls || !box) return;
    const measure = () =>
      setEnds({ left: box.scrollLeft > 1, right: box.scrollLeft + box.clientWidth < box.scrollWidth - 1 });
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    for (const chip of box.children) observer.observe(chip);
    box.addEventListener("scroll", measure, { passive: true });
    const wheel = (e: WheelEvent) => {
      const by = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : 0;
      if (!by) return;
      const room = by > 0 ? box.scrollWidth - box.clientWidth - box.scrollLeft : box.scrollLeft;
      if (room <= 1) return; // at that end: let the page scroll on
      e.preventDefault();
      box.scrollBy({ left: by });
    };
    box.addEventListener("wheel", wheel, { passive: false });
    return () => {
      observer.disconnect();
      box.removeEventListener("scroll", measure);
      box.removeEventListener("wheel", wheel);
    };
  }, [strip, scrolls, shape]);

  const nudge = (dir: -1 | 1) => {
    const box = strip.current;
    if (!box) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.scrollBy({ left: dir * box.clientWidth * 0.7, behavior: calm ? "auto" : "smooth" });
  };

  const row = (
    <div
      ref={strip}
      role="group"
      aria-label={label}
      className="trade-strip relative flex min-w-0 flex-1 gap-0.5 overflow-x-auto px-1"
    >
      <span
        ref={pill}
        aria-hidden
        className="pointer-events-none absolute left-0 top-0 rounded-md bg-surface opacity-0 shadow-sm transition-[transform,width,height] duration-[380ms] ease-[cubic-bezier(0.3,1.3,0.5,1)]"
      />
      {items.map((item) => {
        const on = item.value === chosen;
        return (
          <button
            key={item.value}
            type="button"
            data-value={item.value}
            aria-pressed={on}
            onClick={() => onChoose(item.value)}
            className={`kind-hover relative z-10 inline-flex max-w-64 shrink-0 items-center gap-1.5 rounded-md py-1 pr-2.5 text-xs font-semibold transition-colors duration-200 ${FOCUS_RING} ${
              item.badge ? "pl-1" : "pl-2.5"
            } ${on ? "text-ink" : "text-ink-subtle hover:text-ink-body"}`}
          >
            {item.badge && <Badge look={item.badge} className="size-5" />}
            <span className="truncate">{item.label}</span>
            <span
              className={`rounded-sm px-1.5 text-[10px] tabular-nums transition-colors duration-300 ${
                on ? "bg-surface-muted text-ink-subtle" : "bg-surface-strong/70 text-ink-faint"
              }`}
            >
              {item.count}
            </span>
          </button>
        );
      })}
    </div>
  );

  // The grey track, outside the scroller so that its fading ends leave the track whole.
  const track = <div className="flex min-w-0 flex-1 rounded-lg bg-surface-muted py-0.5">{row}</div>;

  if (!scrolls) return track;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <RoundArrow
        dir={-1}
        label={`Scroll ${label.toLowerCase()} back`}
        disabled={!ends.left}
        onClick={() => nudge(-1)}
      />
      {track}
      <RoundArrow
        dir={1}
        label={`Scroll ${label.toLowerCase()} on`}
        disabled={!ends.right}
        onClick={() => nudge(1)}
      />
    </div>
  );
}

// The trades of the days given (latest day first), of one pick or all, under a header for
// each day. Rows here when it first shows rise in one after another; a trade made after that
// slides in and is lit.
function Board({
  trades,
  pick,
  days,
  looks,
  nameOf,
}: {
  trades: LoggedTrade[];
  pick: string;
  days: number[];
  looks: Record<string, PickLook>;
  nameOf: (symbol: string) => string;
}) {
  const [known] = useState(trades.length);
  let n = 0;
  return (
    <div>
      {days.map((d) => {
        const rows = trades
          .map((t, i) => ({ t, i }))
          .filter(({ t }) => t.day === d && (pick === "all" || t.symbol === pick))
          .reverse();
        const { net } = totals(rows.map(({ t }) => t));
        return (
          <div key={d}>
            <div className={`sticky top-0 z-10 flex items-center justify-between bg-surface/90 px-2 pb-1 pt-2 ${LABEL} backdrop-blur`}>
              <span>Day {d}</span>
              <span className="normal-case tracking-normal tabular-nums">
                {entriesText(rows.map(({ t }) => t))} · <span className={tone(net)}>{netText(net)}</span>
              </span>
            </div>
            <ol>
              {rows.map(({ t, i }) => {
                const fresh = i >= known;
                const buy = t.side === "Bought";
                const dividend = t.side === "Dividend";
                return (
                  <li
                    key={i}
                    className={`kind-hover group flex items-center gap-3 rounded-lg px-2 py-2 transition duration-200 ease-out hover:translate-x-0.5 hover:bg-surface-sunken ${
                      fresh ? "trade-row" : "rise-in"
                    }`}
                    style={fresh ? undefined : { animationDelay: `${Math.min(n++, 10) * 35}ms` }}
                  >
                    <Badge
                      look={looks[t.symbol]}
                      className="size-8 shadow-sm"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">
                        {nameOf(t.symbol)}
                      </span>
                      <span className="flex items-center gap-1.5 text-xs tabular-nums text-ink-subtle">
                        <span
                          className={`inline-flex items-center gap-1 rounded-sm px-1.5 py-px text-[10px] font-bold ${
                            buy
                              ? "bg-inverse text-on-inverse"
                              : dividend
                                ? "bg-positive-tint text-positive-strong ring-1 ring-positive-soft/30"
                                : "bg-surface-muted text-ink ring-1 ring-line-strong"
                          }`}
                        >
                          {buy ? (
                            <BuyMark className="size-3" />
                          ) : dividend ? (
                            <DividendMark className="size-3" />
                          ) : (
                            <SellMark className="size-3" />
                          )}
                          {buy ? "BUY" : dividend ? "DIVIDEND" : "SELL"}
                        </span>
                        {dividend
                          ? `${perShareText(t, looks[t.symbol]?.currency ?? null)} × ${sharesText(t.shares)} held`
                          : `${sharesText(t.shares)} at ${priceText(t, looks[t.symbol]?.currency ?? null)}`}
                      </span>
                    </span>
                    {/* The cash it moved, in the share's currency (a sale's stays in it); for one
                        not in CAD, about how much that was in CAD under it. */}
                    <span
                      className={`text-right text-sm font-semibold tabular-nums ${buy ? "text-negative" : "text-positive"}`}
                    >
                      {buy ? "−" : "+"}
                      {amountText(t, looks[t.symbol]?.currency ?? null)}
                      {looks[t.symbol]?.currency && looks[t.symbol]?.currency !== "CAD" && (
                        <span className="block text-[10px] font-normal text-ink-subtle">{`≈ ${money.format(cadOf(t))} CAD`}</span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        );
      })}
    </div>
  );
}
