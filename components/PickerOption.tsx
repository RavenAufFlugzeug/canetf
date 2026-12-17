import type { ReactNode } from "react";

// The search menu's look (components/CompanyPicker.tsx, and the home page's picture of it): a white
// panel under the box. The caller places it (CompanyPicker drops it under its box).
export const PICKER_MENU = "overflow-hidden rounded-lg border bg-surface shadow-lg";

// One of the search menu's listings: by ticker, the ticker first and then the name; by name, the
// name first (the caller picks out the part typed) and then the ticker. The one picked out (by the
// pointer or the arrow keys) is shaded; one already added (to the Watch List) says so, and can't
// be chosen. The list item round it (its events, its folding) is the caller's.
export default function PickerOption({
  primary,
  secondary,
  byName = false,
  active = false,
  added = false,
}: {
  primary: ReactNode;
  secondary: ReactNode;
  byName?: boolean;
  active?: boolean;
  added?: boolean;
}) {
  return (
    <div
      className={`flex justify-between gap-4 px-4 py-2 transition-colors ${added ? "cursor-default" : "cursor-pointer"} ${
        active ? (added ? "bg-surface-sunken" : "bg-surface-muted") : ""
      }`}
    >
      <span className={byName ? "min-w-0 truncate font-semibold text-ink" : "font-semibold text-ink"}>{primary}</span>
      <span className="flex min-w-0 shrink-0 items-center gap-3">
        <span className="truncate text-ink-subtle">{secondary}</span>
        {added && (
          <span className="shrink-0 rounded-sm bg-surface-muted px-2 py-0.5 text-xs font-medium text-ink-muted">
            Added
          </span>
        )}
      </span>
    </div>
  );
}
