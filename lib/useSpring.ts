"use client";

import { useEffect, useRef, useState } from "react";

// A number that springs towards `target` whenever it changes: a little lively, so it
// overshoots slightly and settles (stiffness and damping per second, for a unit mass). With
// reduced motion it goes straight there. Used for the logo box's lid (NavLogo, HomeHeroArt).
export function useSpring(target: number, { stiffness = 180, damping = 17 } = {}) {
  const [value, setValue] = useState(target);
  const current = useRef(target);
  const speed = useRef(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      current.current = target;
      speed.current = 0;
      const frame = requestAnimationFrame(() => setValue(target));
      return () => cancelAnimationFrame(frame);
    }
    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      const force = stiffness * (target - current.current) - damping * speed.current;
      speed.current += force * dt;
      current.current += speed.current * dt;
      const settled = Math.abs(target - current.current) < 0.2 && Math.abs(speed.current) < 0.5;
      if (settled) {
        current.current = target;
        speed.current = 0;
      }
      setValue(current.current);
      if (!settled) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, stiffness, damping]);

  return value;
}
