"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import LogoMark from "@/components/LogoMark";
import { useSpring } from "@/lib/useSpring";

// The lid's front flap's angle (degrees) for each state: closed, lifted a little as the
// cat peeks, and fallen right open once she is out (see LogoMark).
export const LID = { closed: 0, peeking: 40, open: 200 };

// The navbar's logo: the box, by the site's name, linking home. Pointed at (or tabbed to),
// the box's lid lifts a little and its cat peeks out, ears first. Clicked, the lid falls
// open and her whole head comes out (data-peek); clicked again, she gets cross, an angry
// mark popping up by her head (data-angry). A click on another page goes home (asking first
// while a Sandbox test is under way, as every link does: LeaveGuard). The navbar stays in place as the page changes (it is built once, in
// the site's layout), so she stays as she was. All of it goes back only when the pointer leaves
// (.logo-mark-* in globals.css; the lid's angle is sprung here). The name folds away like
// the links' labels once the page is scrolled, and opens again while the logo is pointed
// at (.nav-label in globals.css).
export default function NavLogo() {
  // How many times it has been clicked since the pointer came over it, up to two.
  const [clicks, setClicks] = useState(0);
  const [pointedAt, setPointedAt] = useState(false);
  const pathname = usePathname();
  const target = clicks >= 1 ? LID.open : pointedAt ? LID.peeking : LID.closed;

  // The lid's angle as it swings, sprung towards the target.
  const lid = useSpring(target);

  function onClick(event: React.MouseEvent) {
    // Opening the link elsewhere (a new tab or window) is left to the browser.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    setClicks((n) => Math.min(n + 1, 2));
    // Already home: just the cat, no reload of the page. Elsewhere it goes home, as any link
    // does (asking first while a Sandbox test is under way: LeaveGuard).
    if (pathname === "/") event.preventDefault();
  }

  return (
    <>
      <Link
        href="/"
        className="group flex items-center font-bold text-xl text-ink-strong"
        data-lid
        data-pointed={pointedAt ? "" : undefined}
        data-peek={clicks >= 1 ? "" : undefined}
        data-angry={clicks >= 2 ? "" : undefined}
        onClick={onClick}
        // A real mouse or pen only: a finger scrolling over it doesn't count (a tap still works,
        // by the click).
        onPointerEnter={(e) => e.pointerType !== "touch" && setPointedAt(true)}
        // (Moving over it too: during and after a page change the browser may not tell it the
        // pointer came in. The cat peeks by the same (data-pointed), so she and the lid go together.)
        onPointerMove={(e) => e.pointerType !== "touch" && setPointedAt(true)}
        onMouseLeave={() => {
          setPointedAt(false);
          setClicks(0);
        }}
        onFocus={() => setPointedAt(true)}
        onBlur={() => setPointedAt(false)}
      >
        {/* Larger than the bar's other icons; its negative margins keep the bar its height. */}
        <LogoMark id="logo-mark-nav" lid={lid} className="-my-2 size-[68px]" />
        <span className="nav-label">
          <span>
            <span className="nav-label-text">LitterBox</span>
          </span>
        </span>
      </Link>
    </>
  );
}
