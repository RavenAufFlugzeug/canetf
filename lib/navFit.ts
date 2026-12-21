// Whether the navbar is too narrow for every link's label at once (a phone, an iPad held
// upright once logged in): then its labels stay folded to their icons (data-narrow,
// components/NavShell.tsx). Measured as it would be with every label open, whether or not
// they are, so folding them doesn't change the answer.
//
// Run twice: once by a small script straight after the navbar in the page as sent
// (components/Navbar.tsx), so the bar is first painted already folded rather than folding a
// moment later, once the page's code has loaded; then by NavShell as the bar changes size.
// The script is this function's own source, so it uses nothing from outside it.
export const NAV_MIN_GAP = 24; // the least room kept between the logo and the links (gap-6)

export function navTooNarrow(nav: HTMLElement, minGap: number): boolean {
  // Each label's whole width, and how much of it shows now.
  let full = 0;
  let shown = 0;
  for (const label of nav.querySelectorAll(".nav-label-text")) {
    full += label.scrollWidth;
    shown += label.parentElement?.clientWidth ?? 0;
  }
  let used = 0;
  for (const child of nav.children) used += child.getBoundingClientRect().width;
  const css = getComputedStyle(nav);
  const room = nav.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
  return used - shown + full + minGap > room;
}

// The script for the page as sent: it marks the navbar (the element just before it).
export const NAV_FIT_SCRIPT = `(function(){try{var n=document.currentScript.previousElementSibling;if((${navTooNarrow.toString()})(n,${NAV_MIN_GAP}))n.setAttribute("data-narrow","")}catch(e){}})()`;
