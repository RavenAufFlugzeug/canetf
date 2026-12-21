"use client";

import { useState } from "react";
import DeckBack from "@/components/DeckBack";
import { paletteColor } from "@/lib/palette";
import LogoMark from "@/components/LogoMark";
import { LID } from "@/components/NavLogo";
import type { DeckBackName } from "@/lib/deckBack";
import { useSpring } from "@/lib/useSpring";

// The three deck designs, fanned behind the box left to right (--i: -1, 0, 1).
const CARDS: { design: DeckBackName; color: string }[] = [
  { design: "tea-party", color: paletteColor("red") },
  { design: "classic", color: paletteColor("blue") },
  { design: "magic", color: paletteColor("red") },
];

// The home page's picture: the logo's box, large, with a card of each deck design standing up
// behind it in a fan. It plays as the navbar's logo does (NavLogo): pointed at, the lid lifts,
// the cat peeks and the cards spread a little wider; clicked, the lid falls open, her head comes
// out and the cards fan right out; clicked again, she gets cross. It all goes back when the
// pointer leaves (.home-hero-card in globals.css; the cat as .logo-mark-* there). The cards'
// designs don't animate themselves.
export default function HomeHeroArt() {
  const [clicks, setClicks] = useState(0);
  const [pointedAt, setPointedAt] = useState(false);
  const lid = useSpring(clicks >= 1 ? LID.open : pointedAt ? LID.peeking : LID.closed);

  return (
    <button
      type="button"
      aria-label="Open the box"
      className="group relative mx-auto grid h-[24rem] w-full max-w-md cursor-pointer place-items-end justify-center pb-4 outline-none sm:h-[27rem]"
      data-lid
      data-pointed={pointedAt ? "" : undefined}
      data-peek={clicks >= 1 ? "" : undefined}
      data-angry={clicks >= 2 ? "" : undefined}
      onClick={() => setClicks((n) => Math.min(n + 1, 2))}
      // A real mouse or pen only: a finger scrolling the page over the box doesn't count (a tap
      // still opens it, by the click).
      onPointerEnter={(e) => e.pointerType !== "touch" && setPointedAt(true)}
      onMouseLeave={() => {
        setPointedAt(false);
        setClicks(0);
      }}
      onFocus={() => setPointedAt(true)}
      onBlur={() => {
        setPointedAt(false);
        setClicks(0);
      }}
    >
      {/* Its shadow on the floor. */}
      <span aria-hidden className="absolute bottom-11 left-1/2 h-9 w-72 sm:bottom-12 -translate-x-1/2 rounded-[50%] bg-amber-950/15 blur-xl" />

      {/* The cards, standing behind the box, each turning about its foot. */}
      <span aria-hidden className="absolute bottom-[126px] left-1/2 sm:bottom-[142px]">
        {CARDS.map(({ design, color }, i) => (
          <span
            key={design}
            className="home-hero-card absolute bottom-0 -ml-[66px] h-[170px] w-[132px] sm:-ml-[75px] sm:h-[194px] sm:w-[150px]"
            style={{ ["--i" as string]: i - 1 }}
          >
            <DeckBack design={design} color={color} />
          </span>
        ))}
      </span>

      <LogoMark id="logo-mark-hero" lid={lid} className="relative size-64 text-ink-strong sm:size-72" />
    </button>
  );
}
