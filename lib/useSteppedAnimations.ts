"use client";

import { useEffect, type RefObject } from "react";

// Runs the CSS animations inside an element at a lower frame rate, and not at all while it is off
// screen or the tab is hidden. For a busy SVG drawing (the Teegesellschaft card back): any of its
// parts moving repaints the whole drawing, so at the screen's own rate (60 a second or more) it
// costs the page a great deal; its slow, gentle motion looks the same at 30.
//
// Each animation found running is paused and then moved on by hand, on a timer, to where it would
// be by now (so it keeps its own timing and delay). Looked for again on every step, so ones that
// start later (pointing at the card, say) are taken over too. With reduced motion, the page turns
// them off already, so there is nothing to do.
export function useSteppedAnimations(ref: RefObject<HTMLElement | null>, fps = 30) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof el.getAnimations !== "function") return;
    // Where each animation's own clock started, on the page's clock.
    const origins = new WeakMap<Animation, number>();
    let visible = true;
    const step = () => {
      if (!visible || document.hidden) return;
      const now = performance.now();
      for (const a of el.getAnimations({ subtree: true })) {
        // (Transitions are left as they are: short, and only on a change.)
        if (!(a instanceof CSSAnimation)) continue;
        let origin = origins.get(a);
        if (origin === undefined) {
          origin = now - Number(a.currentTime ?? 0);
          origins.set(a, origin);
          a.pause();
        }
        a.currentTime = now - origin;
      }
    };
    const timer = window.setInterval(step, 1000 / fps);
    step();
    // Off screen, everything stays where it is (paused) until it is back.
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    seen.observe(el);
    return () => {
      window.clearInterval(timer);
      seen.disconnect();
    };
  }, [ref, fps]);
}
