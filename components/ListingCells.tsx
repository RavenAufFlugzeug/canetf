import { listingOf } from "@/lib/exchanges";
import { countryFlag } from "@/lib/fx";
import type { Company } from "@/lib/db";

// Pieces of a listing's row, as the Watch List's table shows them (components/WatchlistTable.tsx,
// and the home page's picture of it).

type Named = Pick<Company, "name" | "hqCountry" | "exchange" | "fundFamily" | "category">;

// Its name, after the flag of where it is from: where a company is based, or where a fund is
// listed. A long name wraps, or with `truncate` is cut short to one line.
export function ListingName({ listing, truncate = false }: { listing: Named; truncate?: boolean }) {
  const fund = Boolean(listing.fundFamily || listing.category) && listing.category !== "Currency";
  const country = listing.hqCountry ?? (fund ? (listingOf(listing.exchange)?.country ?? null) : null);
  const src = countryFlag(country, true);
  return (
    <span className={`flex items-center gap-2 ${truncate ? "min-w-0" : ""}`}>
      {src && (
        // eslint-disable-next-line @next/next/no-img-element -- a tiny static SVG
        <img
          src={src}
          alt={country ?? ""}
          title={`${fund ? "Listed in" : "Based in"} ${country}`}
          className="h-3.5 w-auto shrink-0 rounded-xs ring-1 ring-black/10"
        />
      )}
      <span className={`min-w-0 ${truncate ? "truncate" : ""}`}>{listing.name ?? "—"}</span>
    </span>
  );
}

// The day's change, signed, in green for a rise and red for a fall ("—" without one).
export function ChangePercent({ value }: { value: number | null }) {
  return (
    <span className={(value ?? 0) < 0 ? "text-negative" : "text-positive"}>
      {value === null ? "—" : `${value > 0 ? "+" : ""}${value.toFixed(2)}%`}
    </span>
  );
}
