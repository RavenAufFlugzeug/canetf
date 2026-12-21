"use client";

import { NAV_MIN_GAP, navTooNarrow } from "@/lib/navFit";
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

// The navbar's outer element, which knows whether the page has been scrolled. At the top
// of the page its links show their labels; once scrolled, `data-scrolled` folds them away
// to their icons (.nav-label in globals.css), each opening again while pointed at.
function subscribe(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  return () => window.removeEventListener("scroll", onChange);
}

const isScrolled = () => window.scrollY > 8;

export default function NavShell({
  className,
  style,
  children,
}: {
  className: string;
  style: React.CSSProperties;
  children: React.ReactNode;
}) {
  // The server renders the top of the page: labels open.
  const scrolled = useSyncExternalStore(subscribe, isScrolled, () => false);

  // Too narrow for every label at once (a phone): `data-narrow` keeps them folded to their
  // icons, even at the top of the page and when pointed at. Measured as it would be with
  // every label open, whether or not they are, so folding them doesn't change the answer.
  // (The page as sent is marked already, by a script just after the bar: components/Navbar.tsx.)
  const ref = useRef<HTMLElement>(null);
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    const measure = () => setNarrow(navTooNarrow(nav, NAV_MIN_GAP));
    measure();
    // Again whenever it or its contents change size (the window, a new name after logging
    // in), and once the page's fonts have loaded.
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    for (const child of nav.children) observer.observe(child);
    document.fonts.ready.then(measure);
    return () => observer.disconnect();
  }, []);

  return (
    <nav
      ref={ref}
      className={className}
      style={style}
      data-scrolled={scrolled ? "" : undefined}
      data-narrow={narrow ? "" : undefined}
      // The script after the bar may have set data-narrow before React took over; this keeps
      // React from flagging that (it covers only the bar's own attributes).
      suppressHydrationWarning
    >
      {children}
    </nav>
  );
}
