import { LABEL_PAD, NAME_PX, PCT_PX, tileLabel, type Box } from "@/lib/treemap";

// A tile of the holdings breakdown's treemap, in SVG (components/EtfBreakdown.tsx, and the home
// page's picture of it): its colour, and on it, in `ink`, its name and share as far as they fit
// (tileLabel), never spilling out of it (clipped: `clipId` must be unique on the page). The group
// round it (its hover, its entrance) is the caller's.
export default function BreakdownTile({
  box: { x, y, w, h },
  color,
  ink,
  name,
  share,
  clipId,
}: {
  box: Box;
  color: string;
  ink: string;
  name: string;
  share: string;
  clipId: string;
}) {
  const label = tileLabel(name, share, w, h);
  return (
    <>
      {/* fill as a style, so switching colour families eases from one to the other */}
      <rect x={x} y={y} width={w} height={h} rx={4} className="breakdown-fill" style={{ fill: color }} />
      <clipPath id={clipId}>
        <rect x={x} y={y} width={Math.max(w - 2, 0)} height={h} />
      </clipPath>
      {(label.both || label.nameOnly) && (
        <text
          x={x + LABEL_PAD}
          y={y + (label.both ? 18 : h / 2)}
          dy={label.both ? 0 : "0.35em"}
          fill={ink}
          fontSize={PCT_PX}
          pointerEvents="none"
          clipPath={`url(#${clipId})`}
        >
          <tspan fontWeight={600} fontSize={NAME_PX}>
            {label.name}
          </tspan>
          {label.both && (
            <tspan x={x + LABEL_PAD} dy={15} opacity={0.85}>
              {share}
            </tspan>
          )}
        </text>
      )}
    </>
  );
}
