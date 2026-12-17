"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import type { Company } from "@/lib/db";
import { moneyFormatter } from "@/lib/money";
import BadgeInfo from "@/components/BadgeInfo";
import KindBadge from "@/components/KindBadge";
import { REMOVE_BUTTON } from "@/lib/ui";
import { FADE_MS } from "@/lib/motion";
import { ChangePercent, ListingName } from "@/components/ListingCells";

const ROW_LEAVE_MS = FADE_MS + 50; // .picker-collapse in globals.css, and a moment more

const money = (value: number | null, currency: string | null) =>
  value === null ? "—" : moneyFormatter(currency).format(value);

const compact = (value: number | null) =>
  value === null
    ? "—"
    : value.toLocaleString("en-CA", { notation: "compact", maximumFractionDigits: 1 });

// Table rows can't fold their height directly, so each cell's content sits in a
// folding wrapper (.picker-collapse) and the padding lives inside it.
function Cell({
  folded,
  className = "",
  children,
}: {
  folded: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <td className="p-0">
      <div className="picker-collapse" data-closed={folded ? "" : undefined}>
        <div>
          <div className={`p-4 ${className}`}>{children}</div>
        </div>
      </div>
    </td>
  );
}

export default function WatchlistTable({
  companies,
  justAdded,
  remove,
}: {
  companies: Company[];
  justAdded: string[]; // added moments ago: unfold in with a highlight
  remove: (symbol: string) => Promise<void>;
}) {
  // Rows folding away; they are removed once the fold has played.
  const [leaving, setLeaving] = useState<string[]>([]);
  const [, startRemoval] = useTransition();

  function onRemove(symbol: string) {
    setLeaving((l) => [...l, symbol]);
    setTimeout(
      () =>
        startRemoval(async () => {
          await remove(symbol);
          setLeaving((l) => l.filter((s) => s !== symbol));
        }),
      ROW_LEAVE_MS,
    );
  }

  return (
    // Scrolls sideways if the table is too wide, but never vertically: a vertical scrollbar
    // (e.g. while rows rise in, or from a 1px rounding overflow) would take 15px of width
    // and make the columns re-wrap.
    // Its card is the page's (app/watchlist/page.tsx), which has the badge legend under it.
    // Relative, so the hidden "Remove" heading (sr-only, absolutely placed) is held inside it:
    // otherwise it sits off past the table's right edge and widens the whole page on a phone.
    <div className="relative overflow-x-auto overflow-y-hidden rounded-t-2xl">
      {/* Fixed column widths, so adding or removing a row never resizes the columns and
          re-wraps the names; the name column takes the rest. Narrower than min-w, the
          table scrolls sideways instead of squeezing the names. */}
      <table className="w-full min-w-[53rem] table-fixed text-left text-sm text-ink-body">
        <colgroup>
          <col className="w-[6.5rem]" />
          <col />
          <col className="w-[8rem]" />
          <col className="w-[6.5rem]" />
          <col className="w-[5.5rem]" />
          <col className="w-[5.5rem]" />
          <col className="w-[4rem]" />
          <col className="w-[7.75rem]" />
        </colgroup>
        <thead className="border-b border-line text-ink-subtle">
          <tr>
            <th className="p-4">Symbol</th>
            <th className="p-4">Name</th>
            <th className="p-4">
              {/* Beside it, what the icons mean, in a pop-up (none picked out: there are many). */}
              <span className="inline-flex items-center gap-2">
                Sector
                <BadgeInfo labelled highlight={false} />
              </span>
            </th>
            <th className="p-4 text-right">Price</th>
            <th className="p-4 text-right">Change</th>
            <th className="p-4 text-right">Market cap</th>
            <th className="p-4 text-right">P/E</th>
            <th className="p-4">
              <span className="sr-only">Remove</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {companies.map((c) => {
            const folded = leaving.includes(c.symbol);
            return (
              <tr
                key={c.symbol}
                className={`border-b border-line last:border-0 ${
                  justAdded.includes(c.symbol) ? "row-added" : "row-rise"
                }`}
              >
                <Cell folded={folded} className="font-semibold">
                  <Link
                    href={`/search?symbol=${encodeURIComponent(c.symbol)}`}
                    className="underline-offset-4 hover:text-ink-strong hover:underline"
                  >
                    {c.symbol}
                  </Link>
                </Cell>
                <Cell folded={folded}>
                  {/* Its name, after the flag of where it is from: where a company is based, or
                      where a fund is listed. */}
                  <ListingName listing={c} />
                </Cell>
                <Cell folded={folded}>
                  {/* Its badge (sector colour, kind mark), then its sector. */}
                  <span className="flex items-center gap-2">
                    <KindBadge
                      sector={c.sector}
                      industry={c.industry}
                      fundFamily={c.fundFamily}
                      category={c.category}
                      className="size-6"
                      markClassName="size-3.5"
                    />
                    {c.sector ??
                      (c.category === "Currency" ? "Exchange rate" : c.fundFamily || c.category ? "Fund" : "—")}
                  </span>
                </Cell>
                <Cell folded={folded} className="text-right">
                  {money(c.price, c.currency)}
                </Cell>
                <Cell folded={folded} className="text-right">
                  <ChangePercent value={c.changePct} />
                </Cell>
                <Cell folded={folded} className="text-right">
                  {compact(c.marketCap)}
                </Cell>
                <Cell folded={folded} className="text-right">
                  {c.peTrailing === null ? "—" : c.peTrailing.toFixed(1)}
                </Cell>
                <Cell folded={folded} className="pr-10 text-right">
                  <button
                    type="button"
                    disabled={folded}
                    onClick={() => onRemove(c.symbol)}
                    aria-label={`Remove ${c.symbol} from watch list`}
                    className={REMOVE_BUTTON}
                  >
                    Remove
                  </button>
                </Cell>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
