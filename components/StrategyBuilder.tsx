"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isPaletteName, paletteColor, PalettePicker } from "@/components/EtfBreakdown";
import { DECK_BACKS, DEFAULT_BACK, type DeckBackName } from "@/lib/deckBack";
import { DeckDesign, Suit } from "@/components/DeckBack";
import DeckPile, { cardColor, DECK_H, DECK_W, deckBack } from "@/components/DeckPile";
import DeckBackPicker from "@/components/DeckBackPicker";
import Popup from "@/components/Popup";
import SlideTabs from "@/components/SlideTabs";
import { LeaveCard } from "@/components/LeaveGuard";
import { POPUP_OUT_MS } from "@/lib/popup";
import { NAICS_GROUPS } from "@/lib/naics";
import { KINDS as BADGE_KINDS } from "@/lib/kinds";
import KindMark from "@/components/KindMark";
import {
  AmountMark,
  BuyMark,
  MonthMark,
  StartFlagMark,
  MoveMark,
  PauseMark,
  PotMark,
  SellMark,
  SplitMark,
  StopMark,
} from "@/components/TestMarks";
import {
  actionDone,
  actionOf,
  complete,
  STORE,
  wholeShares,
  etfSample,
  markSample,
  SAMPLE_ID,
  withBack,
  withSample,
  sampleCurrent,
  ETF_HOLDINGS,
  cardName,
  freshName,
  named,
  nameProblem,
  normalTarget,
  DEFAULT_TARGET,
  type EtfHolding,
  canAdd,
  cardCount,
  type CardKind,
  type DeckCard,
  type Target,
  type Action,
  type Rule,
  type Saved,
  type Strategy,
} from "@/lib/strategy";
import { button, field, FOCUS_RING, SECTION_TITLE, LABEL as UI_LABEL, PANEL_TITLE, REMOVE_ARMED, REMOVE_BUTTON, CARD_COMPACT, TAG, TAG_SHAPE, CARD_SLOT } from "@/lib/ui";

// The Strategies page's builder (app/strategy/page.tsx). For now, only making decks and designing
// them: each strategy is a deck, on the shelf at the top, the decks kept face down (DeckBack, in
// its own design) in their colour, each with its name; clicking one opens it, to name it, choose its
// colour and its cards' design, or delete it. Under it, its cards: one starting card at most, as
// many buy, sell and monthly cards as it needs (KINDS), and its one target card. So far only the
// target (what it invests in: TargetEditor) can be set; the others are only added and removed. The first deck is the ETF sample, empty for now. The
// decks are kept in this browser. (What a deck applies to, its cards and its plan for money are
// being rebuilt; the Sandbox still runs whatever a kept deck holds, and shows its cards with
// RuleCardFace, below.)

const OLD_STORE = "canetf-strategy-draft-v2";

// A card's size, as the Sandbox's; and the room between cards laid side by side.
export const CARD_W = 116;
export const CARD_H = 150;
let next = 1;
const newDeck = (d: Partial<Strategy> = {}): Strategy => ({
  id: next++,
  name: "New strategy",
  scope: "sector",
  sector: "Technology",
  symbol: "",
  rules: [],
  back: DEFAULT_BACK,
  ...d,
});

// The card to edit first in a deck just added: its first (none, without cards).
const editingFirst = (editing: Saved["editing"], d: Strategy) =>
  d.rules.length ? { ...editing, [d.id]: d.rules[0].id } : editing;

// The shelf before anything is kept: the ETF sample alone, open.
function starting(): Saved {
  const deck = etfSample();
  return { decks: [deck], open: deck.id, editing: {} };
}

// A card's name, or its place in the deck if it has none.
const ruleName = (r: Rule, i: number) => r.name.trim() || `Card ${i + 1}`;

// The site's fields and labels (lib/ui.ts).
const FIELD = field("sm");
const LABEL = UI_LABEL;

export default function StrategyBuilder() {
  const [saved, setSaved] = useState<Saved>(starting);
  const [loaded, setLoaded] = useState(false);
  // Asking before a deck is thrown away.
  const [deleting, setDeleting] = useState(false);
  // Whether the deck designs' pop-up is up.
  const [designing, setDesigning] = useState(false);
  // The kind of card open (none: the layout of them all), and the card chosen to edit in it.
  const [view, setView] = useState<CardKind | "target" | null>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  // A card being made: not in the deck until it is confirmed and saved; left any other way, it is
  // gone (and the next starts from the defaults). Leaving it asks first (LeaveCard), as leaving a
  // Sandbox test does: `asking` holds where it was going.
  const [draft, setDraft] = useState<CardKind | "target" | null>(null);
  // (A target being made: what it is set to so far, from the default.)
  const [draftTarget, setDraftTarget] = useState<Target>(DEFAULT_TARGET);
  // A kept card to discard, while the pop-up asks first (its id, or the target's; and its name).
  const [discarding, setDiscarding] = useState<{ id: number; name: string } | null>(null);
  const [discardLeaving, setDiscardLeaving] = useState(false);
  const answerDiscard = (discard: boolean) => {
    if (discardLeaving || !discarding) return;
    const held = discarding;
    setDiscardLeaving(true);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(
      () => {
        setDiscarding(null);
        setDiscardLeaving(false);
        if (!discard) return;
        if (held.id === TARGET_ID) set({ target: undefined });
        else removeCard(held.id);
        setChosen(null);
      },
      calm ? 0 : POPUP_OUT_MS,
    );
  };
  // A card just saved: its name, for the pop-up saying so (none: no pop-up).
  const [savedNote, setSavedNote] = useState<string | null>(null);
  // (A named card being made: its name so far, from a fresh one.)
  const [draftName, setDraftName] = useState("");
  const startDraft = (kind: CardKind | "target") =>
    guard(() => {
      setDraftTarget(DEFAULT_TARGET);
      if (kind !== "target") setDraftName(freshName(deck?.cards ?? [], kind));
      setDraft(kind);
    });
  const [asking, setAsking] = useState<{ go: () => void } | null>(null);
  const [askLeaving, setAskLeaving] = useState(false);
  const guard = (go: () => void) => (draft ? setAsking({ go }) : go());
  const answer = (leave: boolean) => {
    if (askLeaving || !asking) return;
    const held = asking;
    setAskLeaving(true);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(
      () => {
        setAsking(null);
        setAskLeaving(false);
        if (leave) {
          setDraft(null);
          held.go();
        }
      },
      calm ? 0 : POPUP_OUT_MS,
    );
  };
  const openView = (kind: CardKind | "target", from?: Element) =>
    guard(() => {
      flight.current = from ? { from: from.getBoundingClientRect(), kind } : null;
      setView(kind);
      setChosen(null);
    });
  // Back to the layout: from where the kind's first card was, for its stack to fly back to.
  const closeView = () =>
    guard(() => {
      const first = row.current?.querySelector("[data-fly]");
      flight.current = first && view ? { from: first.getBoundingClientRect(), kind: view } : null;
      setView(null);
    });
  // Opening a kind, its cards fly out of its stack in the layout to their places in a row, one
  // after another, as if dealt; going back, they fly back into it as one stack. (FLIP: each is
  // drawn in its new place, then animated from where it was. Not with reduced motion.)
  const flight = useRef<{ from: DOMRect; kind: CardKind | "target" } | null>(null);
  const row = useRef<HTMLDivElement>(null);
  const layout = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const f = flight.current;
    flight.current = null;
    if (!f || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const fly = (el: Element, i: number, fade: boolean) => {
      const to = el.getBoundingClientRect();
      el.animate(
        [
          {
            transform: `translate(${f.from.left - to.left}px, ${f.from.top - to.top}px)`,
            opacity: fade ? 0 : 1,
          },
          { transform: "none", opacity: 1 },
        ],
        { duration: 520, delay: i * 60, easing: "cubic-bezier(0.3, 1.2, 0.5, 1)", fill: "backwards" },
      );
    };
    if (view === null) {
      const stack = layout.current?.querySelector(`[data-kind="${f.kind}"] [data-stack]`);
      if (stack) fly(stack, 0, false);
    } else {
      // (The first lands on the stack's top card; those after it come out from under it.)
      row.current?.querySelectorAll("[data-fly]").forEach((el, i) => fly(el, i, i > 0));
    }
  }, [view]);

  // The decks kept from before (or a draft from before there were decks, as the first deck),
  // then kept as they change. (Read once the page is up, as SandboxAliases reads its names.)
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const stored = JSON.parse(localStorage.getItem(STORE) ?? "null") as Saved | null;
        const kept = stored && { ...stored, decks: stored.decks.map(withBack) };
        const draft = JSON.parse(localStorage.getItem(OLD_STORE) ?? "null") as Omit<Strategy, "id"> | null;
        const ids = (d: Strategy[]) =>
          d.flatMap((s) => [
            s.id,
            ...s.rules.flatMap((r) => [r.id, ...r.conditions.map((c) => c.id)]),
            ...(s.cards ?? []).map((c) => c.id),
          ]);
        if (kept?.decks?.length) {
          next = Math.max(next, ...ids(kept.decks)) + 1;
          setSaved(kept);
        } else if (draft?.rules?.length && draft.scope) {
          next = Math.max(next, ...ids([{ ...draft, id: 0 }])) + 1;
          const deck = { ...draft, id: next++ };
          setSaved({ decks: [deck], open: deck.id, editing: { [deck.id]: deck.rules[0].id } });
        }
        // The ETF sample: always on the shelf, first, in its latest form (the old examples gone).
        // (Whether the kept one is the latest is read now: the update below runs later, after
        // the shelf is already marked as having it.)
        const current = sampleCurrent();
        setSaved((s) => {
          const decks = withSample(s.decks, current);
          return { ...s, decks, open: decks.some((d) => d.id === s.open) ? s.open : SAMPLE_ID };
        });
        markSample();
      } catch {}
      setLoaded(true);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORE, JSON.stringify(saved));
    } catch {}
  }, [saved, loaded]);

  const deck = saved.decks.find((d) => d.id === saved.open) ?? saved.decks[0];
  const setDeck = (change: (d: Strategy) => Strategy) =>
    setSaved((s) => ({ ...s, decks: s.decks.map((d) => (d.id === s.open ? change(d) : d)) }));
  const set = (change: Partial<Strategy>) => setDeck((d) => ({ ...d, ...change }));
  const openDeck = (id: number) =>
    guard(() => {
      setDeleting(false);
      setView(null);
      setSaved((s) => ({ ...s, open: id }));
    });
  const addDeck = (d: Strategy) => {
    setDeleting(false);
    setSaved((s) => ({
      decks: [...s.decks, d],
      open: d.id,
      editing: editingFirst(s.editing, d),
    }));
  };
  // The card being made, confirmed and saved: into the deck, and chosen.
  const saveDraft = () => {
    if (!draft) return;
    if (draft === "target") {
      set({ target: draftTarget });
      setDraft(null);
      setChosen(TARGET_ID);
      setSavedNote("Range of Application");
      return;
    }
    if (named(draft) && nameProblem(draftName, deck?.cards ?? [])) return;
    const card: DeckCard = { id: next++, kind: draft, ...(named(draft) ? { name: draftName.trim() } : {}) };
    setDeck((d) => (canAdd(d.cards ?? [], draft) ? { ...d, cards: [...(d.cards ?? []), card] } : d));
    setDraft(null);
    setChosen(card.id);
    setSavedNote(cardName(card));
  };

  const renameCard = (id: number, name: string) =>
    setDeck((d) => ({ ...d, cards: (d.cards ?? []).map((c) => (c.id === id ? { ...c, name } : c)) }));
  const removeCard = (id: number) => setDeck((d) => ({ ...d, cards: (d.cards ?? []).filter((c) => c.id !== id) }));

  const removeDeck = () => {
    setDeleting(false);
    setSaved((s) => {
      const decks = s.decks.filter((d) => d.id !== s.open || d.sample);
      if (decks.length === s.decks.length) return s;
      return { ...s, decks, open: decks[0].id };
    });
  };

  if (!deck) return null;
  const target = deck.target && normalTarget(deck.target, NAICS_CODES, SECTOR_KINDS.map((k) => k.kind));
  const color = cardColor(deck);
  // Its cards in their kinds' order (each kind in the order added), and the one chosen (none: the
  // target card).
  const cards = [...(deck.cards ?? [])].sort((x, y) => KIND_ORDER.indexOf(x.kind) - KIND_ORDER.indexOf(y.kind));
  // The open kind's cards, and the one being edited (the one chosen, or else its first).
  const viewCards = view && view !== "target" ? cards.filter((c) => c.kind === view) : [];
  const editing = viewCards.find((c) => c.id === chosen);
  const targetChosen = view === "target" && !!target && chosen === TARGET_ID;

  return (
    <div className="space-y-6">
      {/* The shelf: every deck kept, and room for a new one. */}
      <section className={`rise-in relative z-20 ${CARD_COMPACT}`}>
        <p className={`${PANEL_TITLE}`}>
          Your decks · {saved.decks.length}
        </p>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-5">
          {saved.decks.map((d) => (
            <DeckPile key={d.id} deck={d} open={d.id === deck.id} onOpen={() => openDeck(d.id)} />
          ))}
          {/* Room for another. */}
          <NewDeckTile label="New deck" onClick={() => addDeck(newDeck({ palette: "red" }))} />
        </div>
      </section>

      {/* The deck open: swapping in as another is opened. */}
      <div
        key={deck.id}
        className="sandbox-swap-in"
      >
        <div className="space-y-4">
          {/* Its name, and what it applies to. */}
          <div className={CARD_COMPACT}>
            {/* Its name and its colour side by side; deleting it in the corner, as removing a
                card is in the card's editor. */}
            <div className="flex items-start gap-4">
              <div className="flex min-w-0 flex-1 flex-wrap items-end gap-x-6 gap-y-4">
                <label className={`flex min-w-48 flex-1 flex-col gap-1.5 ${LABEL}`}>
                  Strategy name
                  <input
                    value={deck.name}
                    onChange={(e) => set({ name: e.target.value })}
                    placeholder="e.g. Tech dip buyer"
                    className={`${FIELD} normal-case tracking-normal`}
                  />
                </label>
                {/* Its colour: one of the families the Search page's charts are coloured in,
                    chosen the same way (with its diamonds), level with the name's field. Only
                    for Classic (the other designs are red only): it folds away, fading, for them. */}
                <div
                  className="fade-slot"
                  data-off={deckBack(deck) === "classic" ? undefined : ""}
                  inert={deckBack(deck) !== "classic"}
                  aria-hidden={deckBack(deck) !== "classic"}
                >
                  <div className="flex flex-col gap-1.5">
                    <p className={LABEL}>Deck colour</p>
                    <div className="flex h-[34px] items-center">
                      <PalettePicker
                        label="Deck colour"
                        current={isPaletteName(deck.palette) ? deck.palette : "blue"}
                        onPick={(palette) => set({ palette })}
                      />
                    </div>
                  </div>
                </div>
              </div>
              {/* (The ETF sample stays.) */}
              {!deck.sample && (
                <button
                  type="button"
                  onClick={() => (deleting ? removeDeck() : setDeleting(true))}
                  onBlur={() => setDeleting(false)}
                  className={`-mt-1 shrink-0 ${REMOVE_BUTTON} ${deleting ? REMOVE_ARMED : ""}`}
                >
                  {deleting ? "Click again to delete" : "Delete deck"}
                </button>
              )}
            </div>

            {/* Its design: its name, and a button bringing up the designs to choose from in a pop-up
                (so their animations aren't always playing on the page). */}
            <p className={`mt-5 ${LABEL}`}>Deck design</p>
            <div className="mt-2 flex items-center gap-3">
              <span key={deckBack(deck)} className="text-fade-in text-sm font-semibold text-slate-900">
                {DECK_BACKS.find((b) => b.value === deckBack(deck))?.label}
              </span>
              <button type="button" onClick={() => setDesigning(true)} className={button("secondary", "xs")}>
                Change
              </button>
            </div>
            {designing && (
              <DesignPopup
                chosen={deckBack(deck)}
                classicColor={paletteColor(isPaletteName(deck.palette) ? deck.palette : "blue")}
                onPick={(back) => set({ back })}
                onClose={() => setDesigning(false)}
              />
            )}
          </div>

          {/* Its cards. (Between the layout and a kind, its cards fly: see `flight`.) At first, the layout: each kind in its own place (its starting card, one at
              most; its buy, sell and monthly cards, as many as it needs; its one target card), with
              over each whether the deck has it and how many (KindStatus), and its cards stacked
              together. Clicking a kind opens it: only its cards, side by side, room to add another
              (where the kind allows), and under them the one chosen, being edited; only the target
              can be set so far. */}
          <div className={CARD_COMPACT}>
            <DeckDesign value={{ back: deckBack(deck) }}>
              {view === null ? (
                <div key="layout" ref={layout} className="text-fade-in">
                  <p className={PANEL_TITLE}>Cards · {cardCount(deck)}</p>
                  <div className="mt-5 flex flex-wrap items-start gap-x-4 gap-y-6">
                    {[...KIND_ORDER, "target" as const].map((kind) => {
                      const ofKind = kind === "target" ? [] : cards.filter((c) => c.kind === kind);
                      const count = kind === "target" ? (target ? 1 : 0) : ofKind.length;
                      const { label } = kindInfo(kind);
                      return (
                        <section key={kind} data-kind={kind} aria-label={`${label} cards`} className="flex flex-col gap-3">
                          <KindStatus label={label} count={count} />
                          <button
                            type="button"
                            onClick={(e) => openView(kind, e.currentTarget)}
                            data-stack
                            aria-label={`${label}: ${count ? `${count} ${count === 1 ? "card" : "cards"}` : "missing"}, open`}
                            className={`group rounded-xl ${FOCUS_RING}`}
                          >
                            {count ? (
                              <CardStack count={count} color={color}>
                                <CardFace
                                  label={label}
                                  kind={kind}
                                  color={color}
                                />
                              </CardStack>
                            ) : (
                              <MissingSlot kind={kind} />
                            )}
                          </button>
                        </section>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div key={view}>
                  <div className="text-fade-in flex items-center gap-3">
                    <button type="button" onClick={closeView} className={BACK_BUTTON}>
                      <svg aria-hidden viewBox="0 0 12 12" className="size-3 stroke-current" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M7.5 2.5 4 6l3.5 3.5" />
                      </svg>
                      All cards
                    </button>
                    <p className={PANEL_TITLE}>
                      {kindInfo(view).label} · {view === "target" ? (target ? 1 : 0) : viewCards.length}
                    </p>
                  </div>
                  <div ref={row} className="mt-6 flex flex-wrap items-start gap-3">
                    {view === "target" ? (
                      target ? (
                        <div data-fly>
                          <button
                            type="button"
                            onClick={() => guard(() => setChosen(TARGET_ID))}
                            aria-pressed={targetChosen}
                            className={`group block rounded-xl ${FOCUS_RING}`}
                          >
                            <CardFace label="Target" kind="target" color={color} on={targetChosen} />
                          </button>
                        </div>
                      ) : draft === "target" ? (
                        <div className="rise-in">
                          <CardFace label="Target" kind="target" color={color} on tag="Initializing" faded />
                        </div>
                      ) : (
                        <div data-fly>
                          <AddCardSlot label="Target" onAdd={() => startDraft("target")} />
                        </div>
                      )
                    ) : (
                      <>
                        {viewCards.map((c) => {
                          const label = cardName(c);
                          return (
                            <div key={c.id} data-fly className="relative">
                              <button
                                type="button"
                                onClick={() => guard(() => setChosen(c.id))}
                                aria-pressed={!draft && c.id === editing?.id}
                                className={`group block rounded-xl ${FOCUS_RING}`}
                              >
                                <CardFace label={label} kind={view} color={color} on={!draft && c.id === editing?.id} />
                              </button>
                            </div>
                          );
                        })}
                        {/* The card being made, lifted and tagged "New" until it is saved; or room to
                            start one (where the kind allows another). */}
                        {draft === view ? (
                          <div className="rise-in">
                            <CardFace label={named(view) ? draftName.trim() || "Unnamed" : cardName({ id: 0, kind: view })} kind={view} color={color} on tag="Initializing" faded />
                          </div>
                        ) : (
                          canAdd(cards, view) && (
                            <div data-fly>
                              <AddCardSlot label={KINDS[view].label} onAdd={() => startDraft(view)} />
                            </div>
                          )
                        )}
                      </>
                    )}
                  </div>
                  <div key={draft ? "draft" : editing ? editing.id : view} className="text-fade-in mt-6 border-t border-slate-100 pt-6">
                    {draft === "target" ? (
                      <DraftEditor label="Target" onSave={saveDraft} onDiscard={() => setDraft(null)}>
                        <TargetEditor
                          target={draftTarget}
                          onTarget={(change) => setDraftTarget((t) => ({ ...t, ...change }))}
                        />
                      </DraftEditor>
                    ) : draft ? (
                      <DraftEditor
                        label={KINDS[draft].label}
                        onSave={saveDraft}
                        onDiscard={() => setDraft(null)}
                        problem={named(draft) ? nameProblem(draftName, cards) : null}
                        name={
                          named(draft) ? <NameField value={draftName} onChange={setDraftName} problem={nameProblem(draftName, cards)} /> : null
                        }
                      />
                    ) : view === "target" ? (
                      target && targetChosen ? (
                        <>
                          <TargetEditor target={target} onTarget={(change) => set({ target: { ...target, ...change } })} />
                          <DiscardCardButton onDiscard={() => setDiscarding({ id: TARGET_ID, name: "Range of Application" })} />
                        </>
                      ) : target ? (
                        <p className="text-sm text-slate-500">Click the card above to edit it.</p>
                      ) : (
                        <p className="text-sm text-slate-500">No target card yet. Add one above.</p>
                      )
                    ) : editing ? (
                      <section aria-label={`${cardName(editing)}`}>
                        <p className={LABEL}>{KINDS[view].label}</p>
                        {named(view) && (
                          <KeptName
                            key={editing.id}
                            name={cardName(editing)}
                            problem={(name) => nameProblem(name, cards, editing.id)}
                            onRename={(name) => renameCard(editing.id, name)}
                          />
                        )}
                        <p className="mt-3 text-sm text-slate-500">What this card does is coming soon.</p>
                        <DiscardCardButton onDiscard={() => setDiscarding({ id: editing.id, name: cardName(editing) })} />
                      </section>
                    ) : viewCards.length ? (
                      <p className="text-sm text-slate-500">Click a card above to edit it.</p>
                    ) : (
                      <p className="text-sm text-slate-500">
                        No {KINDS[view].label.toLowerCase()} cards yet. Add one above.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </DeckDesign>
            {asking && <LeaveCard leaving={askLeaving} onDone={answer} message="This card won't be saved" />}
            {savedNote && <SavedCard name={savedNote} onClose={() => setSavedNote(null)} />}
            {discarding && (
              <LeaveCard
                leaving={discardLeaving}
                onDone={answerDiscard}
                title="Discard card?"
                message={
                  <>
                    <span className="font-semibold text-slate-900">{discarding.name}</span> will be taken out of this
                    deck.
                  </>
                }
                stayLabel="Keep"
                leaveLabel="Discard"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// The kinds of card a deck can add, in their order on the table: its starting card, then its buy,
// sell and monthly cards. (Its target card, always there, comes last.) Each with its name and mark.
type MarkComponent = (props: { className?: string }) => React.ReactNode;
const KINDS: Record<CardKind, { label: string; Mark: MarkComponent }> = {
  starting: { label: "Starting", Mark: StartFlagMark },
  buy: { label: "Buy", Mark: BuyMark },
  sell: { label: "Sell", Mark: SellMark },
  monthly: { label: "Monthly", Mark: MonthMark },
};
const KIND_ORDER = Object.keys(KINDS) as CardKind[];
// (The target card, as the card chosen: no deck card's id is ever below zero.)
const TARGET_ID = -1;
// A kind's name and mark, the target's included.
const kindInfo = (kind: CardKind | "target") => (kind === "target" ? { label: "Target", Mark: TargetMark } : KINDS[kind]);
// The way back from a kind to the layout.
const BACK_BUTTON = `flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 ${FOCUS_RING}`;

// A card, in the style of the old rule cards: white, edged in the deck's colour, its kind's letter
// over the deck's suit in two corners (top left, and bottom right turned over, as a playing card's
// rank), its mark on a tile of the deck's colour, its
// kind tagged in white on black, and its name (for the kinds a deck can have several of). Chosen, it is lifted and tagged "Editing".
function CardFace({
  label,
  kind,
  color,
  on = false,
  tag = "Editing",
  faded = false,
}: {
  label: string;
  kind: CardKind | "target";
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
      <span className="text-base font-bold tabular-nums text-slate-900">{kind === "target" ? "0" : CORNER[kind]}</span>
      <Suit color={color} />
    </span>
  );
  return (
    <span
      className={`relative block rounded-xl text-left transition-[box-shadow,translate] duration-500 ease-[cubic-bezier(0.3,1.25,0.5,1)] ${
        on ? "-translate-y-2 shadow-xl ring-2 ring-slate-900 ring-offset-2" : "group-hover:-translate-y-1"
      }`}
      style={{ width: CARD_W, height: CARD_H }}
    >
      <span
        className={`absolute inset-0 rounded-xl border-[2.5px] bg-white shadow-md transition-[border-color,opacity,filter] duration-500 ease-[ease] ${
          faded ? "opacity-60 grayscale-[60%]" : ""
        }`}
        style={{ borderColor: color }}
      >
        {corner()}
        {corner(true)}
        <span className="flex size-full flex-col items-center justify-center gap-1 px-6 text-center">
          <span
            className="grid size-7 place-items-center rounded-lg text-white ring-1 ring-black/5 transition-[background-color] duration-500 ease-[ease]"
            style={{ backgroundColor: color }}
          >
            <Mark className="size-4" />
          </span>
          <span className={`${TAG_SHAPE} bg-slate-900 text-white`}>
            {KIND_WORD[kind]}
          </span>
          {/* Its name: the kinds a deck can have several of have their own; the target card's is
              always "Range of Application"; the starting card has none (its tag says enough). */}
          {kind !== "starting" && (
            <span className="line-clamp-2 w-full text-[10px] font-medium leading-tight text-slate-500">
              {kind === "target" ? "Range of Application" : label}
            </span>
          )}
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

// The deck designs, in a pop-up: each as on the page before (DeckBackPicker); picking one uses it
// and closes the pop-up, as Done (or Escape, or a click beside it) does.
function DesignPopup({
  chosen,
  classicColor,
  onPick,
  onClose,
}: {
  chosen: DeckBackName;
  classicColor: string;
  onPick: (back: DeckBackName) => void;
  onClose: () => void;
}) {
  const [leaving, setLeaving] = useState(false);
  const close = () => {
    if (leaving) return;
    setLeaving(true);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(onClose, calm ? 0 : POPUP_OUT_MS);
  };
  return (
    <Popup label="Deck design" leaving={leaving} onClose={close} className="w-full max-w-lg p-6">
      <p className={SECTION_TITLE}>Deck design</p>
      <p className="mt-1 text-sm text-slate-600">How this deck&apos;s cards look.</p>
      <DeckBackPicker
        chosen={chosen}
        classicColor={classicColor}
        onPick={(back) => {
          onPick(back);
          close();
        }}
      />
      <div className="mt-5 flex justify-end">
        <button type="button" onClick={close} className={button("primary")}>
          Done
        </button>
      </div>
    </Popup>
  );
}

// Taking a kept card out of the deck, under its editor; the pop-up asks first.
function DiscardCardButton({ onDiscard }: { onDiscard: () => void }) {
  return (
    <div className="mt-6 flex justify-end border-t border-slate-100 pt-4">
      <button type="button" onClick={onDiscard} className={REMOVE_BUTTON}>
        Discard card
      </button>
    </div>
  );
}

// Saying a card was saved: a pop-up in the look of the "Leave?" warning, but glad, a green tick
// in place of its warning, the card's name, and OK (the keyboard's, and Escape's, or a click
// beside it).
function SavedCard({ name, onClose }: { name: string; onClose: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const ok = useRef<HTMLButtonElement>(null);
  const close = () => {
    if (leaving) return;
    setLeaving(true);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(onClose, calm ? 0 : POPUP_OUT_MS);
  };
  return (
    <Popup label="Saved" leaving={leaving} onClose={close} initialFocus={ok} className="max-w-sm overflow-hidden p-5">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-600">
          <svg aria-hidden viewBox="0 0 20 20" className="warn-pop size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4.5 10.5 8.2 14 15.5 6.5" />
          </svg>
        </span>
        <p className={SECTION_TITLE}>Saved</p>
      </div>
      <p className="rise-in mt-4 text-sm text-slate-600" style={{ animationDelay: "100ms" }}>
        <span className="font-semibold text-slate-900">{name}</span> is now in this deck.
      </p>
      <div className="rise-in mt-5 flex" style={{ animationDelay: "170ms" }}>
        <button ref={ok} type="button" onClick={close} className={`flex-1 ${button("primary")}`}>
          OK
        </button>
      </div>
    </Popup>
  );
}

// A card being made: its settings (the target's; the others' conditions are to come), starting
// from the defaults, then Confirm and save, which puts it in the deck, or Discard. Until then it
// isn't in the deck.
function DraftEditor({
  label,
  onSave,
  onDiscard,
  name,
  problem = null,
  children,
}: {
  label: string;
  onSave: () => void;
  onDiscard: () => void;
  name?: React.ReactNode;
  problem?: string | null;
  children?: React.ReactNode;
}) {
  return (
    <section aria-label={`New ${label.toLowerCase()} card`}>
      <p className={LABEL}>Initializing {label.toLowerCase()} card</p>
      <p className="mt-1 text-sm text-slate-600">
        Not in the deck yet. Set it up, then confirm to add it; leaving it first discards it.
      </p>
      {name && <div className="mt-4">{name}</div>}
      <div className="mt-4">
        {children ?? (
          <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
            Conditions are coming soon.
          </p>
        )}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" onClick={onSave} disabled={!!problem} className={button("primary")}>
          Confirm and save
        </button>
        <button type="button" onClick={onDiscard} className={button("secondary")}>
          Discard
        </button>
      </div>
    </section>
  );
}

// A card's name: a field, and under it what is wrong with it, if anything (empty, or another
// card's in the deck).
function NameField({
  value,
  onChange,
  onBlur,
  problem,
}: {
  value: string;
  onChange: (name: string) => void;
  onBlur?: () => void;
  problem: string | null;
}) {
  return (
    <label className={`flex max-w-sm flex-col gap-1.5 ${LABEL}`}>
      Card name
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        aria-invalid={!!problem}
        className={`${FIELD} normal-case tracking-normal ${problem ? "border-red-400 focus:border-red-500" : ""}`}
      />
      <span
        className={`text-xs font-normal normal-case tracking-normal text-red-600 transition-opacity duration-200 ${
          problem ? "opacity-100" : "opacity-0"
        }`}
        aria-live="polite"
      >
        {problem ?? "\u00a0"}
      </span>
    </label>
  );
}

// A kept card's name, renamed as it is typed while the name can be used; left with one that
// can't, it goes back to the one kept.
function KeptName({
  name,
  problem,
  onRename,
}: {
  name: string;
  problem: (name: string) => string | null;
  onRename: (name: string) => void;
}) {
  const [value, setValue] = useState(name);
  const wrong = problem(value);
  return (
    <div className="mt-3">
      <NameField
        value={value}
        problem={wrong}
        onChange={(next) => {
          setValue(next);
          if (!problem(next)) onRename(next.trim());
        }}
        onBlur={() => {
          if (wrong) setValue(name);
        }}
      />
    </div>
  );
}

// More than one card of a kind, stacked together: the top card, and behind it the edges of up to
// two more, each a little up and to the right.
function CardStack({ count, color, children }: { count: number; color: string; children: React.ReactNode }) {
  const behind = Math.min(count - 1, 2);
  return (
    <span className="relative block" style={{ width: CARD_W + behind * 5, height: CARD_H + behind * 5 }}>
      {Array.from({ length: behind }, (_, i) => behind - i).map((k) => (
        <span
          key={k}
          aria-hidden
          className="absolute rounded-xl border-[2.5px] bg-white shadow-sm"
          style={{ left: k * 5, top: 0, width: CARD_W, height: CARD_H, borderColor: color }}
        />
      ))}
      <span className="absolute left-0" style={{ top: behind * 5 }}>
        {children}
      </span>
    </span>
  );
}

// A kind the deck doesn't have yet, in the layout: a dashed slot in amber, its mark and name.
function MissingSlot({ kind }: { kind: CardKind | "target" }) {
  const { label, Mark } = kindInfo(kind);
  return (
    <span
      className="grid content-center justify-items-center gap-1.5 rounded-xl border-2 border-dashed border-amber-300 bg-amber-50/40 text-amber-600 transition-colors group-hover:border-amber-500"
      style={{ width: CARD_W, height: CARD_H }}
    >
      <Mark className="size-7" />
      <span className="text-xs font-semibold">{label}</span>
      <span className="text-[10px]">Click to add</span>
    </span>
  );
}

// Over each kind's place: whether the deck has it. Has it: a small green check, its name and how
// many. Missing: an amber dot and "Missing", so it stands out.
function KindStatus({ label, count }: { label: string; count: number }) {
  const has = count > 0;
  return (
    <p
      className={`flex h-5 items-center gap-1.5 text-[11px] font-semibold transition-colors duration-300 ${
        has ? "text-slate-600" : "text-amber-600"
      }`}
    >
      {has ? (
        <svg aria-hidden viewBox="0 0 12 12" className="size-3.5 rounded-full bg-emerald-500 p-0.5 text-white">
          <path d="M3 6.2 5 8.2 9 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <span aria-hidden className="size-2 rounded-full bg-amber-500 ring-2 ring-amber-100" />
      )}
      {label}
      <span className={has ? "font-normal text-slate-400" : "font-normal"}>
        {has ? (count > 1 ? `· ${count}` : "") : "· Missing"}
      </span>
    </p>
  );
}

// Each kind's letter in its card's corners (the target's: 0, for now), and its word on its tag.
const CORNER: Record<CardKind, string> = { starting: "S", buy: "B", sell: "S", monthly: "M" };
const KIND_WORD: Record<CardKind | "target", string> = {
  starting: "Start",
  buy: "Buy",
  sell: "Sell",
  monthly: "Monthly",
  target: "Target",
};

// Room for another card of the kind open: a dashed slot, to add one.
function AddCardSlot({ label, onAdd }: { label: string; onAdd: () => void }) {
  return (
    <button
      type="button"
      onClick={onAdd}
      className={`${CARD_SLOT} content-center gap-1.5 transition-colors hover:border-slate-500 hover:text-slate-700 ${FOCUS_RING}`}
      style={{ width: CARD_W, height: CARD_H }}
    >
      <PlusMark className="mx-auto size-4" />
      <span className="text-xs font-semibold">Add a {label.toLowerCase()} card</span>
    </button>
  );
}

// The target card's editor: companies or ETFs. For companies, which NAICS groups and which
// sectors (LegendPicker, laid out as the Search page's badge legend). For ETFs, one kind by what
// they hold, Mixed (any) to start with.
function TargetEditor({ target, onTarget }: { target: Target; onTarget: (change: Partial<Target>) => void }) {
  const companies = target.kind === "companies";
  const chip = (on: boolean) =>
    `rounded-full border px-3 py-1 text-sm transition-[background-color,border-color,color] duration-300 ${FOCUS_RING} ${
      on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-slate-50 text-slate-400 hover:border-slate-300 hover:text-slate-600"
    }`;
  return (
    <section aria-label="Target card">
      <p className="text-sm text-slate-600">What this strategy invests in.</p>
      <div className="mt-3 flex">
        <SlideTabs
          label="Companies or ETFs"
          value={target.kind}
          onChange={(kind) => onTarget({ kind })}
          options={TARGET_KINDS}
        />
      </div>
      <div key={target.kind} className="text-fade-in mt-4">
        {companies ? (
          <LegendPicker
            naics={target.sectors}
            kinds={target.kinds}
            onNaics={(sectors) => onTarget({ sectors })}
            onKinds={(kinds) => onTarget({ kinds })}
          />
        ) : (
          <>
            <p className={LABEL}>ETFs that hold</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(Object.keys(ETF_HOLDINGS) as EtfHolding[]).map((h) => (
                <button
                  key={h}
                  type="button"
                  aria-pressed={target.holding === h}
                  onClick={() => onTarget({ holding: h })}
                  className={chip(target.holding === h)}
                >
                  {ETF_HOLDINGS[h]}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

const TARGET_KINDS = [
  { value: "companies", label: "Companies" },
  { value: "etfs", label: "ETFs" },
] as const;

// The sectors a company target can pick from: the Search badges' marks for companies (not funds,
// ratings or currencies, nor the plain "company" of one with no sector).
const SECTOR_KINDS = BADGE_KINDS.filter((k) => k.kind.endsWith("Company") && k.kind !== "Company");

// A company target's NAICS groups and sectors, laid out as the Search page's badge legend
// (BadgeLegend): the NAICS groups in rows (a swatch of each one's colour, faint until picked; All's
// plain white), its code, its name), then
// the sectors in tiles (each one's mark in a round badge, its name, Yahoo's name for it). Each list
// starts with "All", lit while none is picked; the rest are greyed out. Clicking one lights it up
// (its swatch or badge in colour) and puts All out; several can be lit, and putting the last out
// lights All again.
function LegendPicker({
  naics,
  kinds,
  onNaics,
  onKinds,
}: {
  naics: string[];
  kinds: string[];
  onNaics: (codes: string[]) => void;
  onKinds: (kinds: string[]) => void;
}) {
  const flip = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const row = (on: boolean) =>
    `flex items-center gap-2 rounded-md px-2 py-1 text-left text-xs transition duration-300 ${FOCUS_RING} ${
      on
        ? "bg-white font-semibold text-slate-900 shadow-md shadow-slate-900/10 ring-1 ring-slate-900"
        : "text-slate-400 hover:bg-white hover:text-slate-600"
    }`;
  const tile = (on: boolean) =>
    `flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition duration-300 ${FOCUS_RING} ${
      on ? "border-slate-900 bg-white shadow-md shadow-slate-900/10" : "border-transparent opacity-50 hover:border-slate-200 hover:bg-white hover:opacity-80"
    }`;
  return (
    <>
      <p className={PANEL_TITLE}>NAICS</p>
      <ul className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
        <li>
          <button type="button" aria-pressed={!naics.length} onClick={() => onNaics([])} className={`w-full ${row(!naics.length)}`}>
            <span aria-hidden className="size-3.5 shrink-0 rounded-full bg-white ring-1 ring-inset ring-slate-300" />
            <span>All NAICS groups</span>
          </button>
        </li>
        {NAICS_GROUPS.map((g) => {
          const on = naics.includes(g.code);
          return (
            <li key={g.code}>
              <button type="button" aria-pressed={on} onClick={() => onNaics(flip(naics, g.code))} className={`w-full ${row(on)}`}>
                <span
                  aria-hidden
                  className={`size-3.5 shrink-0 rounded-full transition-opacity duration-300 ${on ? "opacity-100" : "opacity-25"}`}
                  style={{ background: g.color }}
                />
                <span className={`tabular-nums font-medium ${on ? "text-slate-900" : ""}`}>{g.code.replace("-", "\u2013")}</span>
                <span className="min-w-0 truncate">{g.name}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <p className={`mt-5 ${PANEL_TITLE}`}>Sectors</p>
      <ul className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <li>
          <button type="button" aria-pressed={!kinds.length} onClick={() => onKinds([])} className={`w-full ${tile(!kinds.length)}`}>
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-slate-900 text-white">
              <KindMark kind="Company" className="size-4" />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block text-xs font-semibold text-slate-900">All sectors</span>
              <span className="block truncate text-[11px] text-slate-500">Every company</span>
            </span>
          </button>
        </li>
        {SECTOR_KINDS.map((k) => {
          const on = kinds.includes(k.kind);
          return (
            <li key={k.kind}>
              <button type="button" aria-pressed={on} onClick={() => onKinds(flip(kinds, k.kind))} className={`w-full ${tile(on)}`}>
                <span
                  className={`grid size-7 shrink-0 place-items-center rounded-full transition-colors duration-300 ${
                    on ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"
                  }`}
                >
                  <KindMark kind={k.kind} className="size-4" />
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block text-xs font-semibold text-slate-900">{k.label}</span>
                  <span className="block truncate text-[11px] text-slate-500">{k.from}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

// Every NAICS group's code, for reading a kept target (normalTarget).
const NAICS_CODES = NAICS_GROUPS.map((g) => g.code);

// A target's mark: a bullseye, two rings round a dot, in its colour.
function TargetMark({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

// Each action's mark on its card: shares bought into or sold out of a box, a coin for an
// amount, a calendar for the month's money, a jar for the pot, an arrow across to another fund,
// a forking arrow for sending part elsewhere, a pause, a stop sign.
const ACTION_MARKS: Record<Action, (props: { className?: string }) => React.ReactNode> = {
  buy: BuyMark,
  sell: SellMark,
  buyAmount: AmountMark,
  buyMonthly: MonthMark,
  buyPot: PotMark,
  spread: StartFlagMark,
  move: MoveMark,
  split: SplitMark,
  pause: PauseMark,
  stop: StopMark,
};
function ActionMark({ action }: { action: Action }) {
  const Mark = ACTION_MARKS[action];
  return <Mark className="size-4" />;
}

// What a card's corners show (its "rank"), and the tag in its middle.
function rankText(r: Rule) {
  const a = actionOf(r);
  if (a === "buy" || a === "sell") return wholeShares(r.shares) ? Number(r.shares).toLocaleString("en-CA") : "?";
  if (!actionDone(r)) return "?";
  if (a === "buyAmount") return `$${Number(r.amount).toLocaleString("en-CA", { notation: "compact" })}`;
  if (a === "move" || a === "split") return `${Number(r.amount)}%`;
  if (a === "pause") return `${Number(r.amount)}m`;
  if (a === "buyMonthly") return "M";
  if (a === "buyPot") return "P";
  if (a === "spread") return "";
  return "×";
}
const TAG_WORD: Record<Action, string> = {
  buy: "buy",
  sell: "sell",
  buyAmount: "buy",
  buyMonthly: "buy",
  buyPot: "buy",
  spread: "start",
  move: "move",
  split: "split",
  pause: "pause",
  stop: "stop",
};
const buying = (a: Action) =>
  a === "buy" || a === "buyAmount" || a === "buyMonthly" || a === "buyPot" || a === "spread" || a === "split";

// A rule's card, face up, as the Sandbox's cards are: white, edged in its deck's colour, the
// shares it trades in two corners (its "rank") over its suit (a fish or clover, as the chosen back has); in its middle the
// mark of what it does, whether it buys or sells, its name, and how many conditions it has (or that it
// is unfinished). Being edited, it stands proud, ringed and tagged "Editing".
export function RuleCardFace({
  rule,
  n,
  color,
  on,
  tag = "Editing",
}: {
  rule: Rule;
  n: number;
  color: string;
  on: boolean;
  tag?: string;
}) {
  const rank = rankText(rule);
  const action = actionOf(rule);
  const corner = (flip?: boolean) => (
    <span
      className={`absolute flex flex-col items-center leading-none ${flip ? "bottom-1.5 right-1.5 rotate-180" : "left-1.5 top-1.5"}`}
    >
      <span className="text-base font-bold tabular-nums text-slate-900">{rank}</span>
      <Suit color={color} />
    </span>
  );
  const count = rule.conditions.length;
  return (
    <span
      className={`relative block size-full rounded-xl transition-[box-shadow,translate] duration-500 ease-[cubic-bezier(0.3,1.25,0.5,1)] ${
        on ? "-translate-y-2 shadow-xl ring-2 ring-slate-900 ring-offset-2" : ""
      }`}
    >
      <span
        className="absolute inset-0 rounded-xl border-[2.5px] bg-white shadow-md transition-[border-color] duration-500 ease-[ease]"
        style={{ borderColor: color }}
      >
        {corner()}
        {corner(true)}
        <span className="flex size-full flex-col items-center justify-center gap-1 px-5 text-center">
          {/* What it does: an arrow dropping into a box to buy, rising out of it to sell (as the
              Sandbox's buy and sell buttons have), moving as the card is pointed at. */}
          <span
            className="grid size-7 place-items-center rounded-lg text-white ring-1 ring-black/5 transition-[background-color] duration-500 ease-[ease]"
            style={{ backgroundColor: color }}
          >
            <ActionMark action={action} />
          </span>
          <span
            className={`${TAG_SHAPE} ${
              buying(action) ? "bg-slate-900 text-white" : "border border-slate-900 text-slate-900"
            }`}
          >
            {TAG_WORD[action]}
          </span>
          <span className="line-clamp-2 w-full text-[11px] font-semibold leading-tight text-slate-800">
            {ruleName(rule, n)}
          </span>
          <span
            className={`text-[10px] leading-snug ${complete(rule) ? "text-slate-500" : "italic text-slate-400"}`}
          >
            {!complete(rule)
              ? "Unfinished"
              : count === 0
                ? rule.check === "once"
                  ? "Once"
                  : `Every ${rule.check && rule.check !== "day" ? rule.check : "day"}`
                : `${rule.match === "any" && count > 1 ? "Any of " : ""}${count} ${count === 1 ? "condition" : "conditions"}`}
          </span>
        </span>
      </span>
      {/* Being edited: tagged on its top edge, as the Sandbox's card being traded is. */}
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

// A dashed space the size of a deck, for adding one, its words under it as a deck's name is.
function NewDeckTile({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="deck-pile group flex w-36 flex-col items-center gap-2 focus-visible:outline-none"
    >
      <span
        className={`${CARD_SLOT} transition group-hover:border-slate-500 group-hover:text-slate-700 group-focus-visible:border-slate-900`}
        style={{ width: DECK_W, height: DECK_H }}
      >
        <PlusMark className="size-5" />
      </span>
      <span className="text-xs font-semibold text-slate-500 group-hover:text-slate-900">{label}</span>
    </button>
  );
}

function PlusMark({ className = "size-3" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 12 12"
      className={`${className} stroke-current`}
      strokeWidth="1.8"
      strokeLinecap="round"
    >
      <path d="M6 2v8M2 6h8" />
    </svg>
  );
}
