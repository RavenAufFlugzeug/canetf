// A row of the holdings breakdown's key (components/EtfBreakdown.tsx, and the home page's picture of
// it): its tile's colour, then its ticker and name (a rating or "Other" by its name alone), then its
// share of the fund. The row round it (its hover, its tooltip) is the caller's.
export default function BreakdownKeyItem({
  color,
  symbol,
  label,
  share,
}: {
  color: string;
  symbol: string | null;
  label: string;
  share: string;
}) {
  return (
    <>
      <span className="size-3 shrink-0 rounded-xs transition-colors duration-500" style={{ backgroundColor: color }} />
      <span className="min-w-0 flex-1 truncate">
        {symbol && <span className="font-semibold text-ink">{symbol} </span>}
        <span className={symbol ? "text-ink-subtle" : "text-ink-body"}>{label}</span>
      </span>
      <span className="font-semibold tabular-nums text-ink">{share}</span>
    </>
  );
}
