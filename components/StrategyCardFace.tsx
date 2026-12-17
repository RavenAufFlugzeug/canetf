import { Suit } from "@/components/DeckBack";
import { BuyMark, MonthMark, SellMark, StartFlagMark } from "@/components/TestMarks";
import { cardName, sectionOf, sellSectionOf, type BuySection, type CardKind, type DeckCard, type SellSection } from "@/lib/strategy";
import { CARD_FACE, TAG, TAG_SHAPE } from "@/lib/ui";

// A strategy's card as it lies on the Strategies page's table (and wherever else one is shown: the
// home page), with what its face needs: the kinds and their marks, the corner letters, the tags'
// words, and a buy or sell card's section (its mark and short name).

// A card's size.
export const CARD_W = 116;
export const CARD_H = 150;

// The kinds of card a deck can add, in their order on the table: its starting card, then its buy,
// sell and frequency cards (its target card, always there, comes last), and the monitors. Each with
// its name and mark.
export type MarkComponent = (props: { className?: string }) => React.ReactNode;
export const KINDS: Record<CardKind, { label: string; Mark: MarkComponent }> = {
  starting: { label: "Starting", Mark: StartFlagMark },
  buy: { label: "Buy", Mark: BuyMark },
  sell: { label: "Sell", Mark: SellMark },
  frequency: { label: "Frequency", Mark: MonthMark },
  risk: { label: "Risk monitor", Mark: RiskMark },
  trend: { label: "Trend monitor", Mark: TrendMark },
};
// A kind's name and mark, the target's included.
export const kindInfo = (kind: CardKind | "target") => (kind === "target" ? { label: "Target", Mark: TargetMark } : KINDS[kind]);

// Each kind's letter in its card's corners (the target's: 0, for now; a buy card's, its number instead), and its word on its tag.
const CORNER: Record<CardKind, string> = { starting: "S", buy: "B", sell: "S", frequency: "F", risk: "R", trend: "T" };
const KIND_WORD: Record<CardKind | "target", string> = {
  starting: "Start",
  buy: "Buy",
  sell: "Sell",
  frequency: "Frequency",
  target: "Target",
  risk: "Risk",
  trend: "Trend",
};


// A buy or sell card's sections, by name.
export type CardSection = BuySection | SellSection;
// A card's section, if it has one (a buy or sell card's).
export const sectionOfCard = (c: DeckCard): CardSection | undefined =>
  c.kind === "buy" ? sectionOf(c.buy) : c.kind === "sell" ? sellSectionOf(c.sell) : undefined;
// (On a card's face, where there is less room.)
const SECTION_SHORT: Record<CardSection, string> = {
  risk: "Risk",
  trend: "Trend",
  portfolio: "Portfolio",
  profit: "Profit",
  loss: "Loss",
  hold: "Hold",
};

// And by mark: the risk preference a shield (what it guards against); the portfolio a pie (how it is
// shared out); cut profit a rise reaching its line, cut loss a fall reaching its; long term holding
// a safe (its dial, its hinge, its feet).
export const SECTION_MARK: Record<CardSection, MarkComponent> = {
  profit: ({ className = "" }) => (
    <svg aria-hidden viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 3.25h11" strokeDasharray="1.5 2" />
      <path d="M2 13 6 9l2.5 2.5L13 5.5" />
    </svg>
  ),
  loss: ({ className = "" }) => (
    <svg aria-hidden viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 12.75h11" strokeDasharray="1.5 2" />
      <path d="M2 3 6 7l2.5-2.5L13 10.5" />
    </svg>
  ),
  hold: ({ className = "" }) => (
    <svg aria-hidden viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="2.5" width="12" height="10" rx="1.5" />
      <circle cx="9" cy="7.5" r="2.5" />
      <circle cx="9" cy="7.5" r="0.6" fill="currentColor" stroke="none" />
      <path d="M4.5 5.5v4M4 12.5v1.25M12 12.5v1.25" />
    </svg>
  ),
  risk: ({ className = "" }) => (
    <svg aria-hidden viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 1.75 13 3.5v4c0 3.2-2.1 5.6-5 6.75C5.1 13.1 3 10.7 3 7.5v-4Z" />
      <path d="m5.75 8 1.6 1.6 2.9-3.1" />
    </svg>
  ),
  trend: ({ className = "" }) => (
    <svg aria-hidden viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 11.5 6 7.5l2.5 2.5L14 4.5" />
      <path d="M10 4.5h4v4" />
    </svg>
  ),
  portfolio: ({ className = "" }) => (
    <svg aria-hidden viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 2.5a5.5 5.5 0 1 0 6.5 6.5H7Z" />
      <path d="M9.5 1.5a5 5 0 0 1 5 5h-5Z" />
    </svg>
  ),
};


// A risk monitor's mark: a jagged line, swinging up and down, drawn in as its card appears and again
// as it is pointed at (.mark-draw).
export function RiskMark({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path className="mark-draw" pathLength={1} d="M2 13h3l2.5-7 4 13 3-9 2 5H22" />
    </svg>
  );
}

// A trend monitor's mark: a line rising across, drawn in, then its arrowhead pops on (.mark-draw,
// .mark-pop), as its card appears and again as it is pointed at.
export function TrendMark({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path className="mark-draw" pathLength={1} d="M3 17l6-6 4 4 8-8" />
      <path className="mark-pop" d="M15 7h6v6" />
    </svg>
  );
}

// A target's mark: a bullseye, two rings round a dot. The rings open out one after the other and the
// dot lands in the middle, as its card appears and again as it is pointed at (.mark-ring,
// .mark-pop).
export function TargetMark({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2">
      <circle className="mark-ring" style={{ "--i": 1 } as React.CSSProperties} cx="12" cy="12" r="9" />
      <circle className="mark-ring" style={{ "--i": 0 } as React.CSSProperties} cx="12" cy="12" r="5" />
      <circle className="mark-pop" cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

// A card, face up: its face (CARD_FACE), edged in the deck's colour, its kind's letter
// over the deck's suit in two corners (top left, and bottom right turned over, as a playing card's
// rank), its mark on a tile of the deck's colour, its
// kind tagged in white on black, and its name (for the kinds a deck can have several of). Chosen, it is lifted and tagged "Editing".
export function CardFace({
  label,
  kind,
  color,
  on = false,
  tag = "Editing",
  faded = false,
  rank,
  section,
}: {
  label: string;
  kind: CardKind | "target";
  // (Its corners' figure, where not its kind's: a buy card's number, from 0 in the order made.)
  rank?: string;
  // (A buy or sell card's section: its mark and short name, under its name.)
  section?: CardSection;
  color: string;
  on?: boolean;
  tag?: string;
  // (Not in the deck yet, being set up: faded a little, and a little grey.)
  faded?: boolean;
}) {
  const { Mark } = kindInfo(kind);
  const corner = (flip?: boolean) => (
    <span
      className={`absolute flex flex-col items-center leading-none ${flip ? "bottom-1.5 right-1.5 rotate-180" : "left-1.5 top-1.5"}`}
    >
      {/* Its figure, as a playing card's rank: the target's a placeholder 0 for now; the
          others', their kind's letter. */}
      <span className="text-base font-bold tabular-nums text-ink">{rank ?? (kind === "target" ? "0" : CORNER[kind])}</span>
      <Suit color={color} />
    </span>
  );
  return (
    <span
      className={`relative block rounded-xl text-left transition-[box-shadow,translate] duration-500 ease-[cubic-bezier(0.3,1.25,0.5,1)] ${
        on ? "-translate-y-2 shadow-xl ring-2 ring-ink ring-offset-2" : "group-hover:-translate-y-1"
      }`}
      style={{ width: CARD_W, height: CARD_H }}
    >
      <span
        className={`${CARD_FACE} absolute inset-0 rounded-xl border-[2.5px] shadow-md transition-[border-color,opacity,filter] duration-500 ease-[ease] ${
          faded ? "opacity-60 grayscale-[60%]" : ""
        }`}
        style={{ borderColor: color }}
      >
        {corner()}
        {corner(true)}
        <span className="flex size-full flex-col items-center justify-center gap-1 px-6 text-center">
          <span
            className="mark-tile grid size-7 place-items-center rounded-lg text-white ring-1 ring-black/5 transition-[background-color] duration-500 ease-[ease]"
            style={{ backgroundColor: color }}
          >
            <Mark className="size-4" />
          </span>
          <span className={`${TAG_SHAPE} bg-inverse text-on-inverse`}>
            {KIND_WORD[kind]}
          </span>
          {/* Its name: the kinds a deck can have several of have their own; the target card's is
              always "Range of Application"; the starting card has none (its tag says enough). */}
          {kind !== "starting" && (
            <span className="w-full truncate text-[10px] font-medium leading-tight text-ink-subtle">
              {kind === "target" ? "Range of Application" : label}
            </span>
          )}
          {section &&
            (() => {
              const Mark = SECTION_MARK[section];
              return (
                <span className={`${TAG_SHAPE} max-w-full gap-1 bg-surface-muted text-ink-body`}>
                  <Mark className="size-2.5 shrink-0" />
                  <span className="min-w-0 truncate">{SECTION_SHORT[section]}</span>
                </span>
              );
            })()}
        </span>
      </span>
      {/* Being edited: tagged on its top edge. */}
      <span
        aria-hidden
        className={`pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 ${TAG} shadow transition-[opacity,scale] duration-(--fade) ease-[cubic-bezier(0.3,1.25,0.5,1)] ${
          on ? "scale-100 opacity-100" : "scale-75 opacity-0"
        }`}
      >
        {tag}
      </span>
    </span>
  );
}


// One of a deck's cards (lib/strategy.ts DeckCard), face up as on the Strategies page: its name,
// kind and section, a buy card ranked by its place among the deck's buy cards (from 0, in the order
// made). `on` lifts it, tagged `tag`.
export function DeckCardFace({
  card,
  cards,
  color,
  on = false,
  tag,
}: {
  card: DeckCard;
  cards: DeckCard[]; // the deck's cards, for a buy card's place among its kind
  color: string;
  on?: boolean;
  tag?: string;
}) {
  const place = cards.filter((c) => c.kind === card.kind).indexOf(card);
  return (
    <CardFace
      label={cardName(card)}
      kind={card.kind}
      color={color}
      on={on}
      tag={tag}
      rank={card.kind === "buy" ? String(Math.max(place, 0)) : undefined}
      section={sectionOfCard(card)}
    />
  );
}
