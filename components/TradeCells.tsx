import { BuyMark, SellMark } from "@/components/TestMarks";
import { TAG, TAG_SHAPE } from "@/lib/ui";

// Pieces of a trade's row in the Sandbox test's record (components/SandboxTest.tsx, and the home
// page's picture of it).

// What it was: a buy or a sell, with its mark (a box taking in or giving out).
export function TradeAction({ buy, markClassName = "size-3.5" }: { buy: boolean; markClassName?: string }) {
  const Mark = buy ? BuyMark : SellMark;
  return (
    <span className="flex items-center gap-1.5 text-ink">
      <Mark className={`${markClassName} shrink-0 text-ink-subtle`} />
      {buy ? "Buy" : "Sell"}
    </span>
  );
}

// Who made it: the strategy (dark) or the player (Manual, quiet).
export function TradeBy({ auto }: { auto: boolean }) {
  return (
    <span className={auto ? TAG : `${TAG_SHAPE} bg-surface-muted text-ink-muted`}>{auto ? "Strategy" : "Manual"}</span>
  );
}
