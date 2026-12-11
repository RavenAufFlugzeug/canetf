// The Sandbox test's button marks, each taking the colour of the text around it and coming
// alive when its button (a surrounding `group`) is pointed at (.test-mark-* in globals.css):
//  - buying: an open box with an arrow that drops into it;
//  - selling: the same box with an arrow that rises out of it;
//  - the next day: a sun on the horizon that comes up as its rays shine out;
//  - a day gone by (its recap): a crescent moon that swings up as its stars twinkle;
//  - the next week: a calendar whose week row fills in from left to right;
//  - the next month: a calendar whose days pop in one after another;
//  - finishing: a flag that waves;
//  - trying again: a circling arrow that spins round once;
//  - exiting: a door with an arrow that steps out of it.
// And, in the same style, the account page's buttons:
//  - changing the password: a password's dots typed in one after another before a blinking
//    cursor;
//  - changing the email: an envelope whose flap lifts open and closes again.

type Props = { className?: string };

function Mark({ className = "", children }: Props & { children: React.ReactNode }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      className={`test-mark shrink-0 overflow-visible ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

// The open box that buying and selling share, like the logo's.
const BOX = "M3 11v4.5A1.5 1.5 0 0 0 4.5 17h11a1.5 1.5 0 0 0 1.5-1.5V11";

export function BuyMark(props: Props) {
  return (
    <Mark {...props}>
      <path d={BOX} />
      <path className="test-mark-drop" d="M10 2.5v8.5M6.5 7.5 10 11l3.5-3.5" />
    </Mark>
  );
}

export function SellMark(props: Props) {
  return (
    <Mark {...props}>
      <path d={BOX} />
      <path className="test-mark-rise" d="M10 12V3.5M6.5 7 10 3.5 13.5 7" />
    </Mark>
  );
}

// A dividend: a coin, its rim and a dollar sign, which gives a little spin when pointed at.
export function DividendMark(props: Props) {
  return (
    <Mark {...props}>
      <g className="test-mark-coin">
        <circle cx="10" cy="10" r="6.5" />
        <path d="M11.8 7.6c-.4-.6-1-.9-1.8-.9-1 0-1.8.5-1.8 1.3 0 1.8 3.7 1 3.7 2.9 0 .8-.8 1.4-1.9 1.4-.9 0-1.6-.4-2-1M10 5.6v1.1M10 13.3v1.1" strokeWidth="1.4" />
      </g>
    </Mark>
  );
}

// A report: a sheet with a ranked list on it, its top line darker.
export function ReportMark(props: Props) {
  return (
    <Mark {...props}>
      <rect x="4" y="2.5" width="12" height="15" rx="2" />
      <path d="M7 7h6" />
      <path d="M7 10.5h6M7 14h4" strokeWidth="1.4" opacity="0.6" />
    </Mark>
  );
}

export function MoonMark(props: Props) {
  return (
    <Mark {...props}>
      <path className="test-mark-moon" d="M10 3.5a5 5 0 0 0 6.5 6.5 6.5 6.5 0 1 1-6.5-6.5Z" />
      <path className="test-mark-star" d="M15.5 2v2.4M14.3 3.2h2.4" strokeWidth="1.4" />
      <path
        className="test-mark-star"
        d="M18.2 6.4v1.6M17.4 7.2H19"
        strokeWidth="1.3"
        style={{ animationDelay: "400ms" }}
      />
    </Mark>
  );
}

export function DayMark(props: Props) {
  return (
    <Mark {...props}>
      <path
        className="test-mark-rays"
        d="M10 3.5v1.6M4.4 6.4l1.1 1.1M15.6 6.4l-1.1 1.1M2.5 11.5h1.6M15.9 11.5h1.6"
      />
      <path className="test-mark-sun" d="M5.8 14.5a4.2 4.2 0 0 1 8.4 0" />
      <path d="M2 14.5h16M6.5 17.5h7" />
    </Mark>
  );
}

// A calendar's frame: its page, the line under its heading and its two rings.
const CALENDAR =
  "M4.5 4.5h11A1.5 1.5 0 0 1 17 6v9.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 15.5V6a1.5 1.5 0 0 1 1.5-1.5ZM3 8.5h14M7 2.5v3.5M13 2.5v3.5";

export function WeekMark(props: Props) {
  return (
    <Mark {...props}>
      <path d={CALENDAR} />
      <rect
        className="test-mark-week"
        x="5.5"
        y="11"
        width="9"
        height="2.6"
        rx="1.3"
        fill="currentColor"
        stroke="none"
      />
    </Mark>
  );
}

export function MonthMark(props: Props) {
  return (
    <Mark {...props}>
      <path d={CALENDAR} />
      {[
        [6.5, 11.5],
        [10, 11.5],
        [13.5, 11.5],
        [6.5, 14.5],
        [10, 14.5],
        [13.5, 14.5],
      ].map(([cx, cy], i) => (
        <circle
          key={i}
          className="test-mark-date"
          cx={cx}
          cy={cy}
          r="1"
          fill="currentColor"
          stroke="none"
          style={{ animationDelay: `${i * 50}ms` }}
        />
      ))}
    </Mark>
  );
}

// A warning: a rounded triangle with an exclamation mark in it (for a trade that can't be
// made as it stands). It stays still.
export function WarnMark({ className = "" }: Props) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 20 20"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M8.6 3.4a1.6 1.6 0 0 1 2.8 0l6.3 11.2a1.6 1.6 0 0 1-1.4 2.4H3.7a1.6 1.6 0 0 1-1.4-2.4Z" />
      <path d="M10 8v3.6" />
      <circle cx="10" cy="14.1" r="0.4" fill="currentColor" />
    </svg>
  );
}

export function RetryMark(props: Props) {
  return (
    <Mark {...props}>
      <g className="test-mark-spin">
        <path d="M16 10a6 6 0 1 1-1.8-4.3" />
        <path d="M14.8 2.8v3.4h-3.4" />
      </g>
    </Mark>
  );
}

export function PasswordMark(props: Props) {
  return (
    <Mark {...props}>
      <g fill="currentColor" stroke="none">
        <circle className="password-mark-dot" cx="3.5" cy="10" r="1.6" />
        <circle className="password-mark-dot" cx="8" cy="10" r="1.6" />
        <circle className="password-mark-dot" cx="12.5" cy="10" r="1.6" />
      </g>
      <path className="password-mark-caret" d="M17 5v10M15.5 5h3M15.5 15h3" strokeWidth="1.5" />
    </Mark>
  );
}

export function EmailMark(props: Props) {
  return (
    <Mark {...props}>
      <rect x="2.5" y="4.5" width="15" height="11" rx="1.5" />
      <path className="email-mark-flap" d="M3 5.5 10 11l7-5.5" />
    </Mark>
  );
}

export function ExitMark(props: Props) {
  return (
    <Mark {...props}>
      <path d="M11 3.5H5A1.5 1.5 0 0 0 3.5 5v10A1.5 1.5 0 0 0 5 16.5h6" />
      <path className="test-mark-out" d="M8.5 10h8.5M14 7l3 3-3 3" />
    </Mark>
  );
}

export function FinishMark(props: Props) {
  return (
    <Mark {...props}>
      <path d="M5 17.5V2.5" />
      <path
        className="test-mark-flag"
        d="M5 3.5h9.5l-2.2 3.2 2.2 3.3H5"
        fill="currentColor"
        fillOpacity="0.25"
      />
    </Mark>
  );
}

// Starting (a strategy's initial plan): a pennant on a pole, planted at the start line. (Unlike the
// finish's swallowtail flag, a solid triangle.) It runs up the pole as it first shows, and waves
// while its card is pointed at, as the finish's does.
export function StartFlagMark(props: Props) {
  return (
    <Mark {...props}>
      <path d="M3.5 17.5h6M6.5 17.5V2.5" />
      <g className="start-flag-raise">
        <path className="test-mark-flag" d="M6.5 3.2 15.5 6.6 6.5 10Z" fill="currentColor" />
      </g>
    </Mark>
  );
}

// Running a full backtest (the computer trading every day left): a chip, its pins along each
// side, with a core in the middle. Pointed at, its pins light one side after another round it
// and its core glows; at work (.test-mark-busy, the backtest's pop-up), they keep on.
export function ChipMark(props: Props) {
  const sides = [
    ["M8 2.5v2", "M12 2.5v2"],
    ["M15.5 8h2", "M15.5 12h2"],
    ["M12 15.5v2", "M8 15.5v2"],
    ["M2.5 12h2", "M2.5 8h2"],
  ];
  return (
    <Mark {...props}>
      <rect x="4.5" y="4.5" width="11" height="11" rx="2" />
      <rect className="test-mark-core" x="7.75" y="7.75" width="4.5" height="4.5" rx="0.75" fill="currentColor" fillOpacity="0.25" />
      {sides.map((pins, i) => (
        <g key={i} className="test-mark-pin" style={{ animationDelay: `${i * 150}ms` }}>
          {pins.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
      ))}
    </Mark>
  );
}

// The Strategies page's card marks, in the same style, one for each thing a card can do (buying
// and selling shares have the box marks above; buying with the month's money, the calendar):
//  - buying an amount: a coin with a dollar sign;
//  - buying with the pot: a jar with a coin dropping into it;
//  - moving part to another fund: an arrow from one box across to another;
//  - sending part of new money elsewhere: an arrow that forks in two;
//  - pausing buying: two bars;
//  - stopping buying: a stop sign.
export function AmountMark(props: Props) {
  return (
    <Mark {...props}>
      <circle cx="10" cy="10" r="7" />
      <path d="M12.3 7.4c-.5-.7-1.3-1-2.3-1-1.3 0-2.3.7-2.3 1.7 0 2.4 4.8 1.3 4.8 3.8 0 1-1 1.8-2.5 1.8-1.1 0-2-.4-2.5-1.2M10 5v1.4M10 13.7V15" />
    </Mark>
  );
}

export function PotMark(props: Props) {
  return (
    <Mark {...props}>
      <path d="M6 7.5h8M5.5 7.5c-1 1.2-1.5 2.6-1.5 4.2C4 15 6.3 17 10 17s6-2 6-5.3c0-1.6-.5-3-1.5-4.2" />
      <circle className="test-mark-drop" cx="10" cy="3.5" r="1.6" />
    </Mark>
  );
}

export function MoveMark(props: Props) {
  return (
    <Mark {...props}>
      <path d="M2.5 6.5h4v7h-4zM13.5 6.5h4v7h-4z" />
      <path className="test-mark-rise" d="M7.5 10h5M10.5 8l2 2-2 2" />
    </Mark>
  );
}

export function SplitMark(props: Props) {
  return (
    <Mark {...props}>
      <path d="M3 10h5.5M8.5 10c2 0 3-4.5 6.5-4.5M8.5 10c2 0 3 4.5 6.5 4.5" />
      <path d="m13.5 3.8 1.7 1.7-1.7 1.7M13.5 12.8l1.7 1.7-1.7 1.7" />
    </Mark>
  );
}

export function PauseMark(props: Props) {
  return (
    <Mark {...props}>
      <path d="M7 4.5v11M13 4.5v11" strokeWidth="2.4" />
    </Mark>
  );
}

export function StopMark(props: Props) {
  return (
    <Mark {...props}>
      <path d="M7.1 2.5h5.8l4.6 4.6v5.8l-4.6 4.6H7.1l-4.6-4.6V7.1Z" />
      <path d="M7.5 10h5" />
    </Mark>
  );
}
