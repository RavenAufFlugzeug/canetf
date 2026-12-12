"use client";

import { createContext, useContext, useState } from "react";
import { useSandboxSwap } from "@/components/SandboxSwap";
import { sandboxHref, type Choices } from "@/lib/sandbox";
import { button, field } from "@/lib/ui";

// The date being typed in the start field, shared with what is said of the start (StartNotes), so
// what is said of the start set fades away as soon as another is typed (it is about the old one).
const Draft = createContext<{ date: string; setDate: (d: string) => void } | null>(null);
export function StartDraft({ start, children }: { start: string | null; children: React.ReactNode }) {
  const [date, setDate] = useState(start ?? "");
  return <Draft.Provider value={{ date, setDate }}>{children}</Draft.Provider>;
}
// What is said of the start set (who joins late, who is left out): shown while the field holds
// that start; folded away while another date is in it, not set yet.
export function StartNotes({ start, children }: { start: string | null; children: React.ReactNode }) {
  const draft = useContext(Draft);
  const current = !draft || draft.date === (start ?? "");
  return (
    <div
      aria-hidden={!current}
      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        current ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      }`}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

// The day a custom test starts on (the Sandbox's Custom mode): a date, set with its button,
// which goes to the Sandbox's address with it (keeping the other choices) as the area below
// fades (Swap: `swaps`). Not before there is something to test (`ready`), nor after today. A
// day before any of it can be traded is still set, for the page to say from when each can be.
export default function SandboxStart({
  choices,
  start,
  ready,
  swaps,
}: {
  choices: Choices;
  start: string | null;
  ready: boolean;
  swaps: string;
}) {
  const { change, pending, leaving } = useSandboxSwap();
  const draft = useContext(Draft);
  const [own, setOwn] = useState(start ?? "");
  const date = draft ? draft.date : own;
  const setDate = draft ? draft.setDate : setOwn;
  const today = new Date().toISOString().slice(0, 10);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today;
  const setting = pending && leaving === swaps;

  return (
    <form
      className="mt-3 flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && ready) change(swaps, () => sandboxHref({ ...choices, start: date }));
      }}
    >
      <input
        type="date"
        aria-label="Start date"
        value={date}
        max={today}
        onChange={(e) => setDate(e.target.value)}
        className={`${field("sm")} tabular-nums`}
      />
      <button
        type="submit"
        disabled={!valid || !ready || date === start || pending}
        aria-busy={setting}
        className={button("primary")}
      >
        Set start
      </button>
    </form>
  );
}
