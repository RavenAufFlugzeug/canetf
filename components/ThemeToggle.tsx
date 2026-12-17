"use client";

import { useEffect, useSyncExternalStore } from "react";
import { MOON_SHAPE, MOON_STARS, SUN_RAYS } from "@/lib/skyShapes";
import { THEME_KEY } from "@/lib/theme";

// Whether the page is dark: <html> has the class "dark" (set before the page paints, in
// app/layout.tsx). Watched, so the switch follows any change to it.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}
const isDark = () => document.documentElement.classList.contains("dark");

const systemDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;

function kept() {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
}

// The navbar's switch between light and dark: a moon while light (to turn dark), a sun while
// dark, both the Magic deck back's. The choice is kept in this browser; choosing what the device itself is set to forgets it,
// so the site follows the device again. With nothing kept, it follows the device as it changes.
export default function ThemeToggle({ className }: { className: string }) {
  // The server renders light.
  const dark = useSyncExternalStore(subscribe, isDark, () => false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const follow = () => {
      if (!kept()) document.documentElement.classList.toggle("dark", media.matches);
    };
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, []);

  function toggle() {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    try {
      if (next === systemDark()) localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, next ? "dark" : "light");
    } catch {
      // (Storage refused: the choice lasts until the page is reloaded.)
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
      className={className}
    >
      {/* The Magic deck back's sun and moon (lib/skyShapes.ts), in the navbar's ink, each framed so
          its main shape is as big as the other links' marks (the moon's crescent and stars, the
          sun's rays). */}
      {dark ? (
        // A sun: its disc and rays.
        <svg
          aria-hidden
          viewBox="0 0 20 20"
          className="size-[22px] overflow-visible transition-transform duration-500 ease-out motion-safe:group-hover:rotate-45"
        >
          <path d={SUN_RAYS} fill="currentColor" stroke="currentColor" strokeWidth="0.7" strokeLinejoin="round" />
          <circle cx="10" cy="10" r="5" fill="currentColor" />
        </svg>
      ) : (
        // A crescent moon, and one little star by it.
        <svg
          aria-hidden
          viewBox="1.75 1.2 16.5 16.5"
          className="size-[22px] overflow-visible transition-transform duration-500 ease-out motion-safe:group-hover:-rotate-12"
          strokeLinecap="round"
        >
          <path d={MOON_SHAPE} fill="currentColor" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d={MOON_STARS[0]} fill="none" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      )}
    </button>
  );
}
