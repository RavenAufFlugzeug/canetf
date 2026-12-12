"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isPaletteName, paletteColor, PalettePicker } from "@/components/EtfBreakdown";
import { DECK_BACKS, DEFAULT_BACK, type DeckBackName } from "@/lib/deckBack";
import { DeckDesign, Suit } from "@/components/DeckBack";
import DeckPile, { cardColor, DECK_H, DECK_W, deckBack } from "@/components/DeckPile";
import DeckBackPicker from "@/components/DeckBackPicker";
import { FilterMenu } from "@/components/PickBoard";
import Popup from "@/components/Popup";
import FadeText from "@/components/FadeText";
import SearchBox from "@/components/SearchBox";
import DiamondLoader from "@/components/DiamondLoader";
import { getChooserPreview } from "@/app/actions/sandbox";
import SlideTabs from "@/components/SlideTabs";
import { LeaveCard } from "@/components/LeaveGuard";
import { POPUP_OUT_MS } from "@/lib/popup";
import { FADE_MS } from "@/lib/motion";
import { NAICS_GROUPS } from "@/lib/naics";
import { MIN_MONTHS, RISK_LEVELS as CSA_LEVELS, RISK_YEARS } from "@/lib/risk";
import { badgeLook, KINDS as BADGE_KINDS } from "@/lib/kinds";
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
  sampleCopy,
  sampleCurrent,
  ETF_HOLDINGS,
  cardName,
  freshName,
  named,
  nameProblem,
  normalTarget,
  DEFAULT_TARGET,
  type EtfHolding,
  deckCards,
  RISK_CARD_ID,
  MARKET_LINE,
  RISK_STANDARD,
  riskOf,
  trendOf,
  TREND_CARD_ID,
  type Measure,
  type Figures,
  figuresOf,
  lengthOf,
  overAYear,
  standardAt,
  TERM_DAYS,
  TERM_PRESETS,
  type Term,
  isIndicator,
  type RiskMonitor,
  canAdd,
  cardCount,
  type CardKind,
  type DeckCard,
  type Target,
  type BuyNeeds,
  type KeyLine,
  type LineGroup,
  type Source,
  TERMS,
  canAvoid,
  CSA_GROUPS,
  TREND_SOURCE,
  isTrendGroup,
  trendTermOf,
  trendDirOf,
  withTrendPreset,
  trendPresetOf,
  withStableDividend,
  withRiskAverse,
  isRiskAverse,
  isStableDividend,
  type TrendPreset,
  BUY_SECTIONS,
  sectionOf,
  freeSections,
  PORTFOLIO_PLANS,
  HOLD_RANGE,
  planOf,
  holdOf,
  SLICE_RANGE,
  slicesOf,
  portionsOf,
  type PortfolioPlan,
  type BuySection,
  type SellSection,
  type FrequencyNeeds,
  type Period,
  everyOf,
  thenOf,
  reallocates,
  withFrequency,
  type StartingNeeds,
  startThenOf,
  type SellNeeds,
  type KeptListing,
  SELL_SECTIONS,
  sellSectionOf,
  sellCheckOf,
  freeSellSections,
  gainOf,
  lossOf,
  yieldMinOf,
  dividendRiskOf,
  keepOf,
  GAIN_RANGE,
  LOSS_RANGE,
  YIELD_RANGE,
  keyLinesOf,
  RISK_GROUPS,
  type Action,
  type Rule,
  type Saved,
  type Strategy,
} from "@/lib/strategy";
import {
  button,
  CARD_COMPACT,
  CARD_SLOT,
  CHIP,
  CHIP_ALL,
  EMPTY_STATE,
  field,
  FOCUS_RING,
  LABEL,
  LINK_TEXT,
  NOTE,
  optionMark,
  optionTile,
  PANEL_TITLE,
  QUIET_BUTTON,
  REMOVE_ARMED,
  REMOVE_BUTTON,
  SECTION_TITLE,
  STEP_BUTTON,
  STEPPER,
  TAG,
  TAG_SHAPE,
} from "@/lib/ui";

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

// Signed out (`preview`): the ETF sample alone, to look through and try, but nothing is kept and
// no other deck can be made.
export default function StrategyBuilder({ preview = false }: { preview?: boolean }) {
  const [saved, setSaved] = useState<Saved>(starting);
  const [loaded, setLoaded] = useState(false);
  // Asking before a deck is thrown away.
  const [deleting, setDeleting] = useState(false);
  // The deck just added, rising in on the shelf (the others, there already, stay still).
  const [addedDeck, setAddedDeck] = useState<number | null>(null);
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
  // (A risk monitor being made: its settings so far, from the defaults.)
  // (A named card being made: its name so far, from a fresh one.)
  const [draftName, setDraftName] = useState("");
  // (A buy card being made: what it buys so far, from nothing asked.)
  const [draftBuy, setDraftBuy] = useState<BuyNeeds>({});
  // (A sell card being made: its section so far.)
  const [draftSell, setDraftSell] = useState<SellNeeds>({});
  // (A starting or frequency card being made: its settings so far, from the defaults.)
  const [draftStarting, setDraftStarting] = useState<StartingNeeds>({});
  const [draftFrequency, setDraftFrequency] = useState<FrequencyNeeds>({});
  // (A buy or sell card being made with no free section chosen.)
  const draftSectionProblem = (cards: DeckCard[]) =>
    (draft === "buy" && !(draftBuy.section && freeSections(cards).includes(draftBuy.section))) ||
    (draft === "sell" && !(draftSell.section && freeSellSections(cards).includes(draftSell.section)))
      ? "No section chosen"
      : null;
  const startDraft = (kind: CardKind | "target") =>
    guard(() => {
      if (deck?.sample) return;
      setDraftTarget(DEFAULT_TARGET);
      setDraftBuy(kind === "buy" ? { section: freeSections(deck?.cards ?? [])[0] } : {});
      setDraftSell(kind === "sell" ? { section: freeSellSections(deck?.cards ?? [])[0] } : {});
      setDraftStarting({});
      setDraftFrequency({});
      if (kind !== "target") setDraftName(freshName(deck?.cards ?? [], kind));
      setDraft(kind);
    });
  // (`message`: its own words, where nothing is lost: leaving a kept card, which keeps its changes.)
  const [asking, setAsking] = useState<{ go: () => void; message?: string } | null>(null);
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
  // Switching between the layout and a kind, as pages switch: the view shown fades and softens away
  // (.view-out), then the next fades in out of the same softness, rising a little (.view-in).
  const [viewLeaving, setViewLeaving] = useState(false);
  const switchView = (next: CardKind | "target" | null, pick: number | null = null) => {
    if (viewLeaving) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setViewLeaving(true);
    window.setTimeout(
      () => {
        setView(next);
        setChosen(pick);
        setViewLeaving(false);
      },
      calm ? 0 : FADE_MS,
    );
  };
  const openView = (kind: CardKind | "target") => guard(() => switchView(kind));
  const closeView = () => guard(() => switchView(null));
  // (The target card, from a buy card: opened chosen, to edit at once; with none yet, its kind's view to add one.)
  // It always asks first, as the site's links do: a card being made won't be saved; a kept one is.
  const openTarget = () => {
    const go = () => switchView("target", deck?.target ? TARGET_ID : null);
    setAsking(draft ? { go } : { go, message: "You're leaving this card for the target card." });
  };

  // The decks kept from before (or a draft from before there were decks, as the first deck),
  // then kept as they change. (Read once the page is up, as SandboxAliases reads its names.)
  useEffect(() => {
    if (preview) return;
    const frame = requestAnimationFrame(() => {
      try {
        const stored = JSON.parse(localStorage.getItem(STORE) ?? "null") as Saved | null;
        const kept = stored && { ...stored, decks: stored.decks.map(withBack).map(withFrequency) };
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
  }, [preview]);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORE, JSON.stringify(saved));
    } catch {}
  }, [saved, loaded]);

  const deck = saved.decks.find((d) => d.id === saved.open) ?? saved.decks[0];
  // (The ETF sample is never changed: it is the same for everyone.)
  const setDeck = (change: (d: Strategy) => Strategy) =>
    setSaved((s) => ({ ...s, decks: s.decks.map((d) => (d.id === s.open && !d.sample ? change(d) : d)) }));
  const locked = !!deck?.sample;
  const set = (change: Partial<Strategy>) => setDeck((d) => ({ ...d, ...change }));
  const openDeck = (id: number) =>
    guard(() => {
      setDeleting(false);
      setView(null);
      setSaved((s) => ({ ...s, open: id }));
    });
  const addDeck = (d: Strategy) => {
    setDeleting(false);
    setAddedDeck(d.id);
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
    if (draftSectionProblem(deck?.cards ?? [])) return;
    const card: DeckCard = {
      id: next++,
      kind: draft,
      ...(named(draft) ? { name: draftName.trim() } : {}),
      ...(draft === "buy" ? { buy: draftBuy } : {}),
      ...(draft === "sell" ? { sell: draftSell } : {}),
      ...(draft === "starting" ? { starting: draftStarting } : {}),
      ...(draft === "frequency" ? { frequency: draftFrequency } : {}),
    };
    setDeck((d) => (canAdd(d.cards ?? [], draft) ? { ...d, cards: [...(d.cards ?? []), card] } : d));
    setDraft(null);
    setChosen(card.id);
    // (A buy or sell card goes straight on to its section, to be set up: it is already kept.)
    if (draft !== "buy" && draft !== "sell") setSavedNote(cardName(card));
  };

  const renameCard = (id: number, name: string) =>
    setDeck((d) => ({ ...d, cards: (d.cards ?? []).map((c) => (c.id === id ? { ...c, name } : c)) }));
  const updateCard = (id: number, change: Partial<DeckCard>) =>
    setDeck((d) => ({ ...d, cards: (d.cards ?? []).map((c) => (c.id === id ? { ...c, ...change } : c)) }));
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
  const cards = [...deckCards(deck)].sort((x, y) => KIND_ORDER.indexOf(x.kind) - KIND_ORDER.indexOf(y.kind));
  // The open kind's cards, and the one being edited (the one chosen, or else its first).
  const viewCards = view && view !== "target" ? cards.filter((c) => c.kind === view) : [];
  const editing = viewCards.find((c) => c.id === chosen);
  const targetChosen = view === "target" && !!target && chosen === TARGET_ID;
  // (A deck's indicator open: its one card, always there, being edited at once.)
  const indicatorId = view === "risk" ? RISK_CARD_ID : view === "trend" ? TREND_CARD_ID : null;
  const risk = riskOf(deck);

  return (
    <div className="space-y-6">
      {/* The shelf: every deck kept, and room for a new one. */}
      <section className={`rise-in relative z-20 ${CARD_COMPACT}`}>
        <h2 className={SECTION_TITLE}>
          Your decks · {saved.decks.length}
        </h2>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-5">
          {saved.decks.map((d) => (
            <div key={d.id} className={d.id === addedDeck ? "rise-in" : undefined}>
              <DeckPile deck={d} open={d.id === deck.id} onOpen={() => openDeck(d.id)} />
            </div>
          ))}
          {/* Room for another. */}
          {!preview && <NewDeckTile label="New deck" onClick={() => addDeck(newDeck({ palette: "red" }))} />}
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
                {locked ? (
                  <div className="flex min-w-48 flex-1 flex-col gap-1.5">
                    <p className={LABEL}>Strategy name</p>
                    <p className="flex h-9 items-center gap-2 text-sm font-semibold text-slate-900">
                      {deck.name}
                      <span className={`${TAG_SHAPE} border border-slate-300 text-slate-600`}>Read-only</span>
                    </p>
                  </div>
                ) : (
                  <label className={`flex min-w-48 flex-1 flex-col gap-1.5 ${LABEL}`}>
                    Strategy name
                    <input
                      value={deck.name}
                      onChange={(e) => set({ name: e.target.value })}
                      placeholder="e.g. Tech dip buyer"
                      className={`${FIELD} normal-case tracking-normal`}
                    />
                  </label>
                )}
                {/* Its colour: one of the families the Search page's charts are coloured in,
                    chosen the same way (with its diamonds), level with the name's field. Only
                    for Classic (the other designs are red only): it folds away, fading, for them. */}
                <div
                  className="fade-slot"
                  data-off={deckBack(deck) === "classic" && !locked ? undefined : ""}
                  inert={deckBack(deck) !== "classic" || locked}
                  aria-hidden={deckBack(deck) !== "classic" || locked}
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
              {/* (The ETF sample stays; it can be copied, to a deck of one's own, signed in.) */}
              {deck.sample && !preview && (
                <button
                  type="button"
                  onClick={() => addDeck(sampleCopy(next++, () => next++))}
                  className={`shrink-0 ${button("secondary", "xs")}`}
                >
                  Copy to my decks
                </button>
              )}
              {!deck.sample && (
                <button
                  type="button"
                  onClick={() => (deleting ? removeDeck() : setDeleting(true))}
                  onBlur={() => setDeleting(false)}
                  className={`-mt-1 shrink-0 ${REMOVE_BUTTON} ${deleting ? REMOVE_ARMED : ""}`}
                >
                  <FadeText inline text={deleting ? "Click again to delete" : "Delete deck"} />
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
              {!locked && (
                <button type="button" onClick={() => setDesigning(true)} className={button("secondary", "xs")}>
                  Change
                </button>
              )}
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

          {/* Its cards. (Between the layout and a kind, the view fades as pages do: switchView.) At first, the layout: each kind in its own place (its starting card, one at
              most; its buy, sell and monthly cards, as many as it needs; its one target card), with
              over each whether the deck has it and how many (KindStatus), and its cards stacked
              together. Clicking a kind opens it: only its cards, side by side, room to add another
              (where the kind allows), and under them the one chosen, being edited; only the target
              can be set so far. */}
          <div className={CARD_COMPACT}>
            <DeckDesign value={{ back: deckBack(deck) }}>
              {view === null ? (
                <div key="layout" className={viewLeaving ? "view-out" : "view-in"}>
                  <h2 className={SECTION_TITLE}>Cards · {cardCount(deck)}</h2>
                  {(
                    [
                      ["Action cards", "What the strategy does, and what it invests in.", ACTION_ROW],
                      ["Indicator cards", "Every deck has these. They act on nothing themselves: they watch, and report for the action cards to use.", INDICATOR_ROW],
                    ] as const
                  ).map(([heading, about, row], r) => (
                    <div key={heading} className={r ? "mt-8 border-t border-slate-100 pt-6" : "mt-5"}>
                      <p className={LABEL}>{heading}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{about}</p>
                      <div className="mt-4 flex flex-wrap items-start gap-x-4 gap-y-6">
                        {row.map((kind) => {
                          const ofKind = kind === "target" ? [] : cards.filter((c) => c.kind === kind);
                          const count = kind === "target" ? (target ? 1 : 0) : isIndicator(kind) ? 1 : ofKind.length;
                          const { label } = kindInfo(kind);
                          return (
                            <section key={kind} data-kind={kind} aria-label={`${label} cards`} className="flex flex-col gap-3">
                              <KindStatus label={label} count={count} />
                              <button
                                type="button"
                                onClick={() => openView(kind)}
                                    aria-label={`${label}: ${count ? `${count} ${count === 1 ? "card" : "cards"}` : "none"}, open`}
                                className={`group rounded-xl ${FOCUS_RING}`}
                              >
                                {count ? (
                                  <CardStack count={count} color={color}>
                                    <CardFace
                                      label={ofKind[0] ? cardName(ofKind[0]) : label}
                                      kind={kind}
                                      color={color}
                                      rank={kind === "buy" ? "0" : undefined}
                                      section={ofKind[0] ? sectionOfCard(ofKind[0]) : undefined}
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
                  ))}
                </div>
              ) : (
                <div key={view} className={viewLeaving ? "view-out" : "view-in"}>
                  <div className="flex items-center gap-3">
                    <button type="button" onClick={closeView} className={BACK_BUTTON}>
                      <svg aria-hidden viewBox="0 0 12 12" className="size-3 stroke-current" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M7.5 2.5 4 6l3.5 3.5" />
                      </svg>
                      All cards
                    </button>
                    <h2 className={SECTION_TITLE}>
                      {kindInfo(view).label} · {view === "target" ? (target ? 1 : 0) : indicatorId !== null ? 1 : viewCards.length}
                    </h2>
                  </div>
                  <div className="mt-6 flex flex-wrap items-start gap-3">
                    {indicatorId !== null ? (
                      <div>
                        {/* (A span to point at, so its mark comes alive as the others' do.) */}
                        <span className="group block">
                          <CardFace label={kindInfo(view).label} kind={view} color={color} on />
                        </span>
                      </div>
                    ) : view === "target" ? (
                      target ? (
                        <div>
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
                        <div>
                          <AddCardSlot onAdd={() => startDraft("target")} />
                        </div>
                      )
                    ) : (
                      <>
                        {viewCards.map((c, i) => {
                          const label = cardName(c);
                          return (
                            <div key={c.id} className="relative">
                              <button
                                type="button"
                                onClick={() => guard(() => setChosen(c.id))}
                                aria-pressed={!draft && c.id === editing?.id}
                                className={`group block rounded-xl ${FOCUS_RING}`}
                              >
                                <CardFace
                                  label={label}
                                  kind={view}
                                  color={color}
                                  on={!draft && c.id === editing?.id}
                                  rank={view === "buy" ? String(i) : undefined}
                                  section={sectionOfCard(c)}
                                />
                              </button>
                            </div>
                          );
                        })}
                        {/* The card being made, lifted and tagged "New" until it is saved; or room to
                            start one (where the kind allows another). */}
                        {draft === view ? (
                          <div className="rise-in">
                            <CardFace label={named(view) ? draftName.trim() || "Unnamed" : cardName({ id: 0, kind: view })} kind={view} color={color} on tag="Initializing" faded
                              rank={view === "buy" ? String(viewCards.length) : undefined}
                              section={view === "buy" ? draftBuy.section : view === "sell" ? draftSell.section : undefined}
                            />
                          </div>
                        ) : locked ? null : canAdd(cards, view) ? (
                          <div>
                            <AddCardSlot onAdd={() => startDraft(view)} />
                          </div>
                        ) : (
                          (view === "buy" || view === "sell") && (
                            <p className="text-fade-in basis-full text-sm text-slate-500">
                              All cards used. Discard a card to create a new one.
                            </p>
                          )
                        )}
                      </>
                    )}
                  </div>
                  {/* (On the ETF sample, what would change it can't be used, marked so: what only changes
                      what is shown, data-view, can, as can what explains. Nothing it changes is kept
                      anyway: setDeck.) */}
                  <div
                    key={draft ? "draft" : editing ? editing.id : view}
                    data-locked={locked || undefined}
                    className="view-in mt-6 border-t border-slate-100 pt-6 empty:hidden"
                  >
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
                        saveLabel={draft === "buy" || draft === "sell" ? "Continue" : undefined}
                        onDiscard={() => setDraft(null)}
                        problem={
                          (named(draft) ? nameProblem(draftName, cards) : null) ?? draftSectionProblem(cards)
                        }
                        name={
                          named(draft) ? <NameField value={draftName} onChange={setDraftName} problem={nameProblem(draftName, cards)} /> : null
                        }
                      >
                        {draft === "buy" ? (
                          <SectionPicker
                            sections={BUY_SECTIONS}
                            value={draftBuy.section ?? null}
                            made={Object.fromEntries(
                              cards.filter((c) => c.kind === "buy").map((c) => [sectionOf(c.buy), cardName(c)]),
                            )}
                            onChange={(section) => setDraftBuy({ section })}
                          />
                        ) : draft === "sell" ? (
                          <SectionPicker
                            sections={SELL_SECTIONS}
                            value={draftSell.section ?? null}
                            made={Object.fromEntries(
                              cards.filter((c) => c.kind === "sell").map((c) => [sellSectionOf(c.sell), cardName(c)]),
                            )}
                            onChange={(section) => setDraftSell({ section })}
                          />
                        ) : draft === "starting" ? (
                          <StartingCardEditor needs={draftStarting} onChange={setDraftStarting} />
                        ) : draft === "frequency" ? (
                          <FrequencyCardEditor needs={draftFrequency} onChange={setDraftFrequency} />
                        ) : null}
                      </DraftEditor>
                    ) : indicatorId !== null ? (
                      view === "risk" ? (
                        <RiskMonitorEditor
                          kind="risk"
                          companies={target?.kind === "companies"}
                          value={risk}
                          onChange={(riskMonitor) => set({ riskMonitor })}
                        />
                      ) : (
                        <RiskMonitorEditor kind="trend" value={trendOf(deck)} onChange={(trendMonitor) => set({ trendMonitor })} />
                      )
                    ) : view === "target" ? (
                      target && targetChosen ? (
                        <>
                          <TargetEditor target={target} onTarget={(change) => set({ target: { ...target, ...change } })} />
                          {!locked && <DiscardCardButton onDiscard={() => setDiscarding({ id: TARGET_ID, name: "Range of Application" })} />}
                        </>
                      ) : null
                    ) : editing ? (
                      <section aria-label={`${cardName(editing)}`}>
                        {view !== "buy" && view !== "sell" && view !== "frequency" && view !== "starting" && <p className={LABEL}>{KINDS[view].label}</p>}
                        {named(view) && (
                          <KeptName
                            key={editing.id}
                            name={cardName(editing)}
                            problem={(name) => nameProblem(name, cards, editing.id)}
                            onRename={(name) => renameCard(editing.id, name)}
                          />
                        )}
                        {view === "buy" ? (
                          <BuyCardEditor
                            needs={editing.buy ?? {}}
                            target={target}
                            risk={risk}
                            onOpenRisk={() => openView("risk")}
                            onOpenTrend={() => openView("trend")}
                            onOpenTarget={openTarget}
                            onChange={(buy) => updateCard(editing.id, { buy })}
                          />
                        ) : view === "sell" ? (
                          <SellCardEditor needs={editing.sell ?? {}} onChange={(sell) => updateCard(editing.id, { sell })} />
                        ) : view === "starting" ? (
                          <StartingCardEditor needs={editing.starting ?? {}} onChange={(starting) => updateCard(editing.id, { starting })} />
                        ) : view === "frequency" ? (
                          <FrequencyCardEditor needs={editing.frequency ?? {}} onChange={(frequency) => updateCard(editing.id, { frequency })} />
                        ) : (
                          <p className="mt-3 text-sm text-slate-500">What this card does is coming soon.</p>
                        )}
                        {!locked && (
                          <DiscardCardButton
                            onDiscard={() => setDiscarding({ id: editing.id, name: cardName(editing) })}
                            onSave={() => {
                              setSavedNote(cardName(editing));
                              setChosen(null);
                            }}
                          />
                        )}
                      </section>
                    ) : null}
                  </div>
                </div>
              )}
            </DeckDesign>
            {asking && <LeaveCard leaving={askLeaving} onDone={answer} message={asking.message ?? "This card won't be saved"} />}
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
// sell and frequency cards. (Its target card, always there, comes last.) Each with its name and mark.
type MarkComponent = (props: { className?: string }) => React.ReactNode;
const KINDS: Record<CardKind, { label: string; Mark: MarkComponent }> = {
  starting: { label: "Starting", Mark: StartFlagMark },
  buy: { label: "Buy", Mark: BuyMark },
  sell: { label: "Sell", Mark: SellMark },
  frequency: { label: "Frequency", Mark: MonthMark },
  risk: { label: "Risk monitor", Mark: RiskMark },
  trend: { label: "Trend monitor", Mark: TrendMark },
};
const KIND_ORDER = Object.keys(KINDS) as CardKind[];
// The layout's two rows: the action cards (the target's place last), then the indicator cards.
const ACTION_ROW = [...KIND_ORDER.filter((k) => !isIndicator(k)), "target" as const];
const INDICATOR_ROW = KIND_ORDER.filter(isIndicator);
// (The target card, as the card chosen: no deck card's id is ever below zero.)
const TARGET_ID = -1;
// A kind's name and mark, the target's included.
const kindInfo = (kind: CardKind | "target") => (kind === "target" ? { label: "Target", Mark: TargetMark } : KINDS[kind]);
// The way back from a kind to the layout.
const BACK_BUTTON = QUIET_BUTTON;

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
  rank,
  section,
}: {
  label: string;
  kind: CardKind | "target";
  // (Its corners' figure, where not its kind's: a buy card's number, from 0 in the order made.)
  rank?: string;
  // (A buy or sell card's section: its mark and short name, under its name.)
  section?: CardSection;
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
      <span className="text-base font-bold tabular-nums text-slate-900">{rank ?? (kind === "target" ? "0" : CORNER[kind])}</span>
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
            className="mark-tile grid size-7 place-items-center rounded-lg text-white ring-1 ring-black/5 transition-[background-color] duration-500 ease-[ease]"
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
            <span className="w-full truncate text-[10px] font-medium leading-tight text-slate-500">
              {kind === "target" ? "Range of Application" : label}
            </span>
          )}
          {section &&
            (() => {
              const Mark = SECTION_MARK[section];
              return (
                <span className={`${TAG_SHAPE} gap-1 bg-slate-100 text-slate-700`}>
                  <Mark className="size-2.5" />
                  {SECTION_SHORT[section]}
                </span>
              );
            })()}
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
// (`onSave`: Confirm and save, before it, done with the card: it is kept, and back to its kind's cards.)
function DiscardCardButton({ onDiscard, onSave }: { onDiscard: () => void; onSave?: () => void }) {
  return (
    <div className={`mt-6 flex items-center border-t border-slate-100 pt-4 ${onSave ? "justify-between" : "justify-end"}`}>
      {onSave && (
        <button type="button" onClick={onSave} className={button("primary")}>
          Save
        </button>
      )}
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
  saveLabel = "Save",
  children,
}: {
  label: string;
  saveLabel?: string;
  onSave: () => void;
  onDiscard: () => void;
  name?: React.ReactNode;
  problem?: string | null;
  children?: React.ReactNode;
}) {
  return (
    <section aria-label={`New ${label.toLowerCase()} card`}>
      {name && <div>{name}</div>}
      {children && <div className={name ? "mt-4" : undefined}>{children}</div>}
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" onClick={onSave} disabled={!!problem} className={button("primary")}>
          {saveLabel}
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

// A kind the deck doesn't have yet, in the layout: a dashed slot, its mark and name; in amber for
// an action card's kind (it is missing), in grey for an indicator's (it is optional), and saying
// so for one still to come.
function MissingSlot({
  kind,
  optional = false,
  soon = false,
}: {
  kind: CardKind | "target";
  optional?: boolean;
  soon?: boolean;
}) {
  const { label, Mark } = kindInfo(kind);
  return (
    <span
      className={`grid content-center justify-items-center gap-1.5 rounded-xl border-2 border-dashed px-2 text-center transition-colors ${
        optional
          ? "border-slate-300 text-slate-400 group-hover:border-slate-500 group-hover:text-slate-600"
          : "border-amber-300 bg-amber-50/40 text-amber-600 group-hover:border-amber-500"
      }`}
      style={{ width: CARD_W, height: CARD_H }}
    >
      <Mark className="size-7" />
      <span className="text-xs font-semibold">{label}</span>
      <span className="text-[10px]">{soon ? "Coming soon" : "Click to add"}</span>
    </span>
  );
}

// Over each kind's place: whether the deck has it. Has it: a small green check, its name and how
// many. Missing: an amber "!" (and "missing" for screen readers), so it stands out (an indicator, being optional: a
// grey dot and "None yet").
function KindStatus({
  label,
  count,
  optional = false,
  soon = false,
}: {
  label: string;
  count: number;
  optional?: boolean;
  soon?: boolean;
}) {
  const has = count > 0;
  // (An indicator the deck has none of isn't missing: it is optional, and said so in grey.)
  if (!has && optional)
    return (
      <p className="flex h-5 items-center gap-1.5 text-[11px] font-semibold text-slate-500">
        <span aria-hidden className="size-3.5 shrink-0 rounded-full bg-slate-300" />
        {label}
        <span className="font-normal text-slate-400">· {soon ? "Coming soon" : "None yet"}</span>
      </p>
    );
  return (
    <p
      className={`flex h-5 items-center gap-1.5 text-[11px] font-semibold transition-colors duration-300 ${
        has ? "text-slate-600" : "text-amber-600"
      }`}
    >
      {has ? (
        <svg aria-hidden viewBox="0 0 12 12" className="size-3.5 shrink-0 rounded-full bg-emerald-500 p-0.5 text-white">
          <path d="M3 6.2 5 8.2 9 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg aria-hidden viewBox="0 0 12 12" className="size-3.5 shrink-0 rounded-full bg-amber-500 p-0.5 text-white">
          <path d="M6 3.2v3.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="6" cy="8.9" r="0.95" fill="currentColor" />
        </svg>
      )}
      {label}
      {has ? (
        count > 1 && <span className="font-normal text-slate-400">· {count}</span>
      ) : (
        <span className="sr-only">, missing</span>
      )}
    </p>
  );
}

// Each kind's letter in its card's corners (the target's: 0, for now; a buy card's, its number instead), and its word on its tag.
const CORNER: Record<CardKind, string> = { starting: "S", buy: "B", sell: "S", frequency: "F", risk: "R", trend: "T" };
const KIND_WORD: Record<CardKind | "target", string> = {
  starting: "Start",
  buy: "Buy",
  sell: "Sell",
  frequency: "Frequency",
  target: "Target",
  risk: "Risk",
  trend: "Trend",
};

// Room for another card of the kind open: a dashed slot, to add one.
function AddCardSlot({ onAdd }: { onAdd: () => void }) {
  return (
    <button
      type="button"
      onClick={onAdd}
      className={`${CARD_SLOT} content-center gap-1.5 transition-colors hover:border-slate-500 hover:text-slate-700 ${FOCUS_RING}`}
      style={{ width: CARD_W, height: CARD_H }}
    >
      <PlusMark className="mx-auto size-4" />
      <span className="text-xs font-semibold">New Card</span>
    </button>
  );
}

// The target card's editor: companies or ETFs. For companies, which NAICS groups and which
// sectors (LegendPicker, laid out as the Search page's badge legend). For ETFs, one kind by what
// they hold, Mixed (any) to start with.
function TargetEditor({ target, onTarget }: { target: Target; onTarget: (change: Partial<Target>) => void }) {
  const companies = target.kind === "companies";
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
      <div key={target.kind} className="view-in mt-4">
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
            <div className="mt-2 flex">
              <SlideTabs
                label="ETFs that hold"
                value={target.holding}
                onChange={(holding) => onTarget({ holding })}
                options={(Object.keys(ETF_HOLDINGS) as EtfHolding[]).map((h) => ({ value: h, label: ETF_HOLDINGS[h] }))}
              />
            </div>
          </>
        )}
      </div>
    </section>
  );
}

const TARGET_KINDS = [
  { value: "companies", label: "Stocks" },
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
              <span className="block truncate text-[11px] text-slate-500">Every stock</span>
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

// A monitor's editor (the risk monitor's: its stable range; the trend monitor's: its rise and fall). What it reports, in a line; then a menu of Price or Dividend, and
// under it one of the short, medium or long term. For the term chosen: how long it is, then its two
// answers, each a pair that can't both hold: its direction, Rise (a positive change) or Fall (a
// negative one); and its movement, Stable (for a price, its volatility over the term, the standard
// deviation of its returns, within a range; for a dividend, its change within it) or else Fluctuate
// (past it: the same range). The standard measures to start with, and a way back to them. See RiskMonitor
// (lib/strategy.ts).
function RiskMonitorEditor({
  kind,
  companies = false,
  value,
  onChange,
}: {
  kind: "risk" | "trend";
  // (Whether the deck targets stocks: the risk monitor starts on stocks, whose price is
  // stable or not against the market; else on ETFs, held to the CSA's line. Either can be shown.)
  companies?: boolean;
  value: RiskMonitor;
  onChange: (monitor: RiskMonitor) => void;
}) {
  // The price or dividend and the term shown; and those chosen, while the switch to them fades (as
  // pages switch: the shown fades and softens away, then the chosen fades in, rising a little). The
  // tabs follow the choice at once; what is under them, once it has faded.
  // (And, for the risk monitor, ETFs or stocks: each its own standard for stable.)
  const [measure, setMeasure] = useState<"price" | "dividend">("price");
  const [term, setTerm] = useState<Term>("short");
  const [asset, setAsset] = useState<Asset>(companies ? "company" : "etf");
  const [picked, setPicked] = useState({
    measure: "price" as "price" | "dividend",
    term: "short" as Term,
    asset: (companies ? "company" : "etf") as Asset,
  });
  const [switching, setSwitching] = useState(false);
  // (The latest choice, for when the fade is done: chosen again meanwhile, it shows that one.)
  const latest = useRef(picked);
  const pick = (next: typeof picked) => {
    setPicked(next);
    latest.current = next;
    if (switching) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setSwitching(true);
    window.setTimeout(
      () => {
        setMeasure(latest.current.measure);
        setTerm(latest.current.term);
        setAsset(latest.current.asset);
        setSwitching(false);
      },
      calm ? 0 : FADE_MS,
    );
  };
  // (Stocks' stable line, against the market: their price, in the risk monitor.)
  const vsMarket = kind === "risk" && asset === "company" && measure === "price";
  // The section whose standard is being explained, in a pop-up (none: no pop-up).
  const [why, setWhy] = useState<Section | null>(null);
  const m = value[measure][term];
  // Each section's standard, for the term in view, and whether it has been changed from it.
  const st = RISK_STANDARD[measure][term];
  // Its figures at the length it has now (carried from the length they were set for), and the
  // standard's, likewise; a new length carries them along (they roll to what they mean over it).
  const f = figuresOf(m);
  const sf = standardAt(st, m);
  const lengthChanged = m.months !== st.months || m.days !== st.days;
  const directionChanged = f.rise !== sf.rise || f.fall !== sf.fall;
  const movementChanged = f.steady.down !== sf.steady.down || f.steady.up !== sf.steady.up;
  const setDays = (days: number) => update({ days });
  // A figure changed: all of them set again, as they are now, for the length the term has now.
  const setFigures = (change: Partial<Figures>) => update({ ...f, ...change, setAt: lengthOf(m) });
  const update = (change: Partial<Measure>) =>
    onChange({ ...value, [measure]: { ...value[measure], [term]: { ...m, ...change } } });
  const yearly = (measure === "price" ? overAYear(m) : m.months > 12) ? " a year" : "";
  return (
    <section aria-label="Risk monitor">
      {why && <StandardNotes section={why} measure={measure} term={term} companies={vsMarket} onClose={() => setWhy(null)} />}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-sm text-slate-600">
          {kind === "risk"
            ? "Reports whether the price and the dividend stayed stable or fluctuated, over each term."
            : "Reports whether the price and the dividend rose or fell, over each term."}
        </p>
      </div>
      {kind === "risk" && (
        <div data-view className="mt-5 flex">
          <SlideTabs label="ETF or company share" value={picked.asset} onChange={(a) => pick({ ...picked, asset: a })} options={ASSETS} />
        </div>
      )}
      <div data-view className={`${kind === "risk" ? "mt-3" : "mt-5"} flex`}>
        <SlideTabs
          label="Price or dividend"
          value={picked.measure}
          onChange={(m) => pick({ ...picked, measure: m })}
          options={RISK_MEASURES}
        />
      </div>
      <div data-view className="mt-3 flex">
        <SlideTabs label="Which term" size="xs" value={picked.term} onChange={(t) => pick({ ...picked, term: t })} options={RISK_TERMS} />
      </div>
      <div key={`${asset}-${measure}-${term}`} className={`${switching ? "view-out" : "view-in"} mt-5 max-w-2xl`}>
        {/* How long the term is: a heading (its reset at its end), then its length. */}
        <div className="flex min-h-6 flex-wrap items-center gap-x-2 text-xs">
          <span className={PANEL_TITLE}>Length</span>
          <InfoButton onClick={() => setWhy("length")} />
          <span className="ml-auto">
            <ResetButton
              shown={measure === "price" && lengthChanged}
              onReset={() => update({ months: st.months, days: st.days })}
            />
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-slate-600">
          {measure === "price" ? (
            <>
              <DaysStepper term={term} value={m.days ?? TERM_DAYS[term].standard} onChange={setDays} />
              {TERM_PRESETS[term] && (
                <PresetMenu presets={TERM_PRESETS[term]!} current={m.days} onLoad={setDays} />
              )}
            </>
          ) : (
            // (A dividend's: fixed to the standard, its payment schedule's; locked, and said so.)
            <span className="inline-flex h-8 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 pl-2 pr-1 text-xs font-semibold text-slate-900 shadow-sm">
              <svg aria-hidden viewBox="0 0 12 12" className="size-3 text-slate-500" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
                <rect x="2.5" y="5.5" width="7" height="5" rx="1.2" />
                <path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" />
              </svg>
              {DIVIDEND_TERM[term]}
              <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 ring-1 ring-inset ring-slate-200">
                Standard
              </span>
            </span>
          )}
        </div>
        {/* Its two answers, each a pair that can't both hold: its direction (rise or fall), and its
            movement (stable or fluctuating, one range deciding both). */}
        {kind === "trend" && (
        <AnswerGroup
          info={() => setWhy("direction")}
          title="Direction"
          reset={<ResetButton shown={directionChanged} onReset={() => setFigures({ rise: sf.rise, fall: sf.fall })} />}
        >
          <li className={ANSWER_ROW}>
            <Answer word="Rise" />
            Its change was at least
            <SignedFigure value={f.rise} sign={1} label="Rise" onChange={(rise) => setFigures({ rise })} />{yearly}
          </li>
          {/* Between the two: stable (its range is theirs, so nothing here to set). */}
          <li className={ANSWER_ROW}>
            <Answer word="Stable" />
            Its change was between
            <ShownFigure value={f.fall} sign={-1} />
            and
            <ShownFigure value={f.rise} sign={1} />
            {yearly}
          </li>
          <li className={ANSWER_ROW}>
            <Answer word="Fall" />
            Its change was
            <SignedFigure value={f.fall} sign={-1} label="Fall" onChange={(fall) => setFigures({ fall })} />or less{yearly}
          </li>
        </AnswerGroup>
        )}
        {/* Its movement, laid out as its direction is: a row each, Stable and Fluctuate, both on one
            range, so each has the same two figures; changing one in either row changes it in both
            (they roll together), and a bracket down the side joins the two rows. */}
        {kind === "risk" && (
        <AnswerGroup
          info={() => setWhy("movement")}
          title="Movement"
          linked
          reset={
            vsMarket ? (
              <ResetButton
                shown={(m.market ?? MARKET_LINE.standard) !== MARKET_LINE.standard}
                onReset={() => update({ market: MARKET_LINE.standard })}
              />
            ) : (
              <ResetButton shown={movementChanged} onReset={() => setFigures({ steady: sf.steady })} />
            )
          }
        >
          {vsMarket ? (
            <>
              <li className={ANSWER_ROW}>
                <Answer word="Stable" level />
                Its volatility over the term was within
                <MarketFigure value={m.market ?? MARKET_LINE.standard} label="Stable within" onChange={(market) => update({ market })} />
                the market&apos;s
              </li>
              <li className={ANSWER_ROW}>
                <Answer word="Fluctuate" />
                Its volatility over the term went past
                <MarketFigure value={m.market ?? MARKET_LINE.standard} label="Fluctuate past" onChange={(market) => update({ market })} />
                the market&apos;s
              </li>
            </>
          ) : (
            <>
          <li className={ANSWER_ROW}>
            <Answer word="Stable" level />
            {measure === "price" ? "Its volatility over the term was within" : "Its change stayed within"}
            <SignedFigure value={f.steady.down} sign={-1} label="Stable from" onChange={(down) => setFigures({ steady: { ...f.steady, down } })} />
            and
            <SignedFigure value={f.steady.up} sign={1} label="Stable to" onChange={(up) => setFigures({ steady: { ...f.steady, up } })} />
          </li>
          <li className={ANSWER_ROW}>
            <Answer word="Fluctuate" />
            {measure === "price" ? "Its volatility over the term went past" : "Its change went past"}
            <SignedFigure value={f.steady.down} sign={-1} label="Fluctuate below" onChange={(down) => setFigures({ steady: { ...f.steady, down } })} />
            or
            <SignedFigure value={f.steady.up} sign={1} label="Fluctuate above" onChange={(up) => setFigures({ steady: { ...f.steady, up } })} />
          </li>
            </>
          )}
        </AnswerGroup>
        )}
      </div>
    </section>
  );
}

// A starting card's editor: what happens as the strategy starts; what it means in a pop-up.
const START_THEN = [
  { value: "silent", label: "Silently" },
  { value: "report", label: "With a report" },
] as const;
function StartingCardEditor({ needs, onChange }: { needs: StartingNeeds; onChange: (needs: StartingNeeds) => void }) {
  const [notes, setNotes] = useState(false);
  return (
    <section aria-label="Starting card" className="max-w-3xl">
      {notes && <StartingNotes onClose={() => setNotes(false)} />}
      <div className="flex items-center gap-2">
        <p className={LABEL}>When it starts</p>
        <InfoButton text="What's this?" onClick={() => setNotes(true)} />
      </div>
      <div className="mt-2 flex">
        <SlideTabs label="When it starts" value={startThenOf(needs)} onChange={(then) => onChange({ ...needs, then })} options={START_THEN} />
      </div>
    </section>
  );
}
function StartingNotes({ onClose }: { onClose: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const ok = useRef<HTMLButtonElement>(null);
  const close = () => {
    if (leaving) return;
    setLeaving(true);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(onClose, calm ? 0 : POPUP_OUT_MS);
  };
  const b = (text: string) => <span className="font-semibold text-slate-900">{text}</span>;
  return (
    <Popup label="The starting card" leaving={leaving} onClose={close} initialFocus={ok} className="w-full max-w-lg p-6">
      <p className={LABEL}>Starting</p>
      <p className={`mt-1 ${SECTION_TITLE}`}>Starting the strategy</p>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-600">
        <p>
          {b("As the strategy starts,")}{" "}the buy cards rank what could be bought for the first time, and the strategy
          plans how to put the money it has to work.
        </p>
        <p>
          {b("Silently:")}{" "}it simply starts.
        </p>
        <p>
          {b("With a report:")}{" "}when the strategy runs in the Sandbox, it first shows a report: its starting ranking,
          and how it plans to allocate the money available. No trades have been made yet, so there is no trade record.
        </p>
      </div>
      <div className="mt-5 flex justify-end">
        <button ref={ok} type="button" onClick={close} className={button("primary")}>
          Got it
        </button>
      </div>
    </Popup>
  );
}

// A frequency card's editor: how long before the ranking is updated, and what happens as it is; what
// the card does in a pop-up.
const EVERY: { value: Period; label: string }[] = [
  { value: "week", label: "Weekly" },
  { value: "month", label: "Monthly" },
  { value: "quarter", label: "Quarterly" },
  { value: "year", label: "Yearly" },
];
const THEN = [
  { value: "silent", label: "Silently" },
  { value: "report", label: "With a report" },
] as const;
const REALLOCATE = [
  { value: "no", label: "Only new money" },
  { value: "yes", label: "Reallocate all" },
] as const;
function FrequencyCardEditor({ needs, onChange }: { needs: FrequencyNeeds; onChange: (needs: FrequencyNeeds) => void }) {
  const [notes, setNotes] = useState(false);
  return (
    <section aria-label="Frequency card" className="mt-5 max-w-3xl">
      {notes && <FrequencyNotes onClose={() => setNotes(false)} />}
      <div className="flex items-center gap-2">
        <p className={LABEL}>Update the ranking</p>
        <InfoButton text="What's this?" onClick={() => setNotes(true)} />
      </div>
      <div className="mt-2 flex">
        <SlideTabs label="Update the ranking" value={everyOf(needs)} onChange={(every) => onChange({ ...needs, every })} options={EVERY} />
      </div>
      <p className={`mt-6 ${LABEL}`}>When it updates</p>
      <div className="mt-2 flex">
        <SlideTabs label="When it updates" value={thenOf(needs)} onChange={(then) => onChange({ ...needs, then })} options={THEN} />
      </div>
      <p className={`mt-6 ${LABEL}`}>Allocation</p>
      <div className="mt-2 flex">
        <SlideTabs
          label="Allocation"
          value={reallocates(needs) ? "yes" : "no"}
          onChange={(v) => onChange({ ...needs, reallocate: v === "yes" })}
          options={REALLOCATE}
        />
      </div>
    </section>
  );
}
function FrequencyNotes({ onClose }: { onClose: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const ok = useRef<HTMLButtonElement>(null);
  const close = () => {
    if (leaving) return;
    setLeaving(true);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(onClose, calm ? 0 : POPUP_OUT_MS);
  };
  const b = (text: string) => <span className="font-semibold text-slate-900">{text}</span>;
  return (
    <Popup label="The frequency card" leaving={leaving} onClose={close} initialFocus={ok} className="w-full max-w-lg p-6">
      <p className={LABEL}>Frequency</p>
      <p className={`mt-1 ${SECTION_TITLE}`}>Updating the ranking</p>
      <p className="mt-3 text-sm leading-relaxed text-slate-600">
        {b("The buy cards rank what could be bought,")}{" "}best first, by your preferences. This card sets when that
        ranking is worked out again, and what happens then.
      </p>
      <div className="mt-4 space-y-4 text-sm leading-relaxed text-slate-600">
        {(
          [
            [
              "Update the ranking",
              <>
                How often the ranking is worked out again from the latest figures. Between updates, the strategy buys by
                the ranking it has.
              </>,
            ],
            [
              "When it updates",
              <>
                <p>{b("Silently:")}{" "}the new ranking simply takes effect.</p>
                <p>
                  {b("With a report:")}{" "}when the strategy runs in the Sandbox, each update also shows a report of the
                  period just ended: its ranking, the trades made, and each holding&apos;s share of the fund.
                </p>
              </>,
            ],
            [
              "Allocation",
              <>
                <p>
                  {b("Only new money:")}{" "}what is already held stays as it is. Only money added after the new ranking
                  takes effect is allocated by it.
                </p>
                <p>
                  {b("Reallocate all:")}{" "}the whole fund is allocated again by the new ranking. Holdings no longer at
                  the top are sold, and the rest are bought or sold to the share the new ranking gives each, whatever
                  their gain or loss.
                </p>
              </>,
            ],
          ] as const
        ).map(([title, body], i) => (
          <div key={title} className={i ? "border-t border-slate-100 pt-4" : undefined}>
            <p className={PANEL_TITLE}>{title}</p>
            <div className="mt-1.5 space-y-2">{body}</div>
          </div>
        ))}
      </div>
      <div className="mt-5 flex justify-end">
        <button ref={ok} type="button" onClick={close} className={button("primary")}>
          Got it
        </button>
      </div>
    </Popup>
  );
}

// A sell card's editor, by its section. Cut profit: the gain since purchase it sells at. Cut loss: the
// loss it sells at. Long term holding: how stable the dividend must be and how high its yield, and the
// stocks and ETFs always kept, by name (found as the Sandbox finds them; none to start).
const DIVIDEND_RISK = [
  { value: "low", label: "Low risk" },
  { value: "medium", label: "Low or medium risk" },
] as const;
// How often a cut profit or cut loss card checks what is held.
const SELL_CHECK_OPTIONS = [
  { value: "day", label: "Every day" },
  { value: "week", label: "Every week" },
  { value: "month", label: "Every month" },
] as const;
function SellCheckPicker({ needs, onChange }: { needs: SellNeeds; onChange: (needs: SellNeeds) => void }) {
  return (
    <>
      <p className={`mt-6 ${LABEL}`}>Check</p>
      <div className="mt-2 flex">
        <SlideTabs label="How often it checks" value={sellCheckOf(needs)} onChange={(every) => onChange({ ...needs, every })} options={SELL_CHECK_OPTIONS} />
      </div>
    </>
  );
}
function SellCardEditor({ needs, onChange }: { needs: SellNeeds; onChange: (needs: SellNeeds) => void }) {
  const section = sellSectionOf(needs);
  // (Whether the dividend yield's pop-up is up.)
  const [notes, setNotes] = useState(false);
  return (
    <section aria-label="Sell card" className="mt-5 max-w-3xl">
      {notes && <YieldNotes yieldMin={yieldMinOf(needs)} onClose={() => setNotes(false)} />}
      {section === "profit" ? (
        <>
          <p className={LABEL}>Sell at a gain of</p>
          <div className="mt-2 flex">
            <SignedFigure value={gainOf(needs)} sign={1} range={GAIN_RANGE} label="Gain to sell at" onChange={(gain) => onChange({ ...needs, gain })} />
          </div>
          <SellCheckPicker needs={needs} onChange={onChange} />
        </>
      ) : section === "loss" ? (
        <>
          <p className={LABEL}>Sell at a loss of</p>
          <div className="mt-2 flex">
            <SignedFigure value={lossOf(needs)} sign={-1} range={LOSS_RANGE} label="Loss to sell at" onChange={(loss) => onChange({ ...needs, loss })} />
          </div>
          <SellCheckPicker needs={needs} onChange={onChange} />
        </>
      ) : (
        <>
          <p className={LABEL}>Dividend stability</p>
          <div className="mt-2 flex">
            <SlideTabs
              label="Dividend stability"
              value={dividendRiskOf(needs)}
              onChange={(dividendRisk) => onChange({ ...needs, dividendRisk })}
              options={DIVIDEND_RISK}
            />
          </div>
          <div className="mt-6 flex items-center gap-2">
            <p className={LABEL}>Dividend yield at least</p>
            <InfoButton text="What's this?" onClick={() => setNotes(true)} />
          </div>
          <div className="mt-2 flex">
            <SignedFigure
              value={yieldMinOf(needs)}
              sign={1}
              range={YIELD_RANGE}
              label="Least dividend yield"
              onChange={(yieldMin) => onChange({ ...needs, yieldMin })}
            />
          </div>
          <p className={`mt-6 ${LABEL}`}>Always keep</p>
          <KeepList keep={keepOf(needs)} onChange={(keep) => onChange({ ...needs, keep })} />
        </>
      )}
    </section>
  );
}

// What the dividend yield a long term holding card asks for means, in a pop-up, with the card's own
// figure in its example.
function YieldNotes({ yieldMin, onClose }: { yieldMin: number; onClose: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const ok = useRef<HTMLButtonElement>(null);
  const close = () => {
    if (leaving) return;
    setLeaving(true);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(onClose, calm ? 0 : POPUP_OUT_MS);
  };
  const b = (text: string) => <span className="font-semibold text-slate-900">{text}</span>;
  const money = (n: number) => `$${n.toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return (
    <Popup label="Dividend yield" leaving={leaving} onClose={close} initialFocus={ok} className="w-full max-w-lg p-6">
      <p className={LABEL}>Long term holding</p>
      <p className={`mt-1 ${SECTION_TITLE}`}>Dividend yield</p>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-600">
        <p>
          {b("The dividends paid over the last year, as a share of today's price.")}{" "}It is how much the holding pays you
          each year for what it costs now.
        </p>
        <p>
          {b(`At ${yieldMin}%,`)}{" "}a share priced at $100 must have paid at least {money(yieldMin)} in dividends over the
          past year.
        </p>
        <p>
          {b("Kept only if both hold:")}{" "}the yield is at least this, and the dividend is as stable as chosen above. A
          holding that pays no dividend is never kept this way.
        </p>
      </div>
      <div className="mt-5 flex justify-end">
        <button ref={ok} type="button" onClick={close} className={button("primary")}>
          Got it
        </button>
      </div>
    </Popup>
  );
}

// The stocks and ETFs a long term holding card always keeps: a search box (as the Sandbox's), a
// listing chosen there looked up and added (or said to be one that can't be); under it, those kept,
// each with its badge, name and ticker and a button to take it out. A row added unfolds; one taken
// out folds away (.chosen-row).
function KeepList({ keep, onChange }: { keep: KeptListing[]; onChange: (keep: KeptListing[]) => void }) {
  // The listing being looked up, or the one that couldn't be added.
  const [looking, setLooking] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // Rows on their way out.
  const [going, setGoing] = useState<string[]>([]);
  const latest = useRef(keep);
  useEffect(() => {
    latest.current = keep;
  }, [keep]);
  const add = async (symbol: string) => {
    setFailed(null);
    setLooking(symbol);
    const found = await getChooserPreview(symbol).catch(() => null);
    setLooking((s) => (s === symbol ? null : s));
    if (!found) return setFailed(symbol);
    if (latest.current.some((k) => k.symbol === found.symbol)) return;
    const { name, kind, color, mark } = found;
    onChange([...latest.current, { symbol: found.symbol, name, kind, color, mark }]);
  };
  const remove = (symbol: string) => {
    setGoing((g) => [...g, symbol]);
    window.setTimeout(() => {
      setGoing((g) => g.filter((s) => s !== symbol));
      onChange(latest.current.filter((k) => k.symbol !== symbol));
    }, FADE_MS);
  };
  return (
    <div className="max-w-xl">
      <div className="-mt-2">
        <SearchBox
          placeholders={{ symbol: "e.g. XEQT.TO", name: "e.g. Royal Bank" }}
          added={keep.map((k) => k.symbol)}
          onChoose={add}
        />
      </div>
      {(looking || failed) && (
        <p key={looking ?? failed} className="text-fade-in mt-2 flex items-center gap-2 text-sm text-slate-500">
          {looking ? (
            <>
              <DiamondLoader className="size-3.5" />
              Loading {looking}…
            </>
          ) : (
            <>{failed} can&apos;t be added.</>
          )}
        </p>
      )}
      <div className="mt-3">
        {keep.length ? (
          <ul className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            {keep.map((k, i) => (
              <li key={k.symbol} data-out={going.includes(k.symbol) ? "" : undefined} className="chosen-row grid">
                <div className="min-h-0 overflow-hidden">
                  <div className={`flex items-center gap-3 px-3 py-2.5 ${i ? "border-t border-slate-100" : ""}`}>
                    <span
                      className="grid size-8 shrink-0 place-items-center rounded-full shadow-sm"
                      style={{ background: k.color, color: k.mark }}
                    >
                      <KindMark kind={k.kind} className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">
                      {k.name}
                      <span className="ml-1.5 text-xs font-normal text-slate-500">{k.symbol}</span>
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${k.name}`}
                      onClick={() => remove(k.symbol)}
                      className={`${REMOVE_BUTTON} shrink-0`}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className={EMPTY_STATE}>None</p>
        )}
      </div>
    </div>
  );
}

// A buy card's editor: what it buys from (the target card's range), then its key lines in a
// table, first valued most; then, under a switch (off at first, and only for a target of ETFs), the
// CSA's ratings in a table of their own. See BuyNeeds (lib/strategy.ts).
const LEVEL_NAME = ["Low", "Medium", "High"];
const LEVEL_MEANS = ["Stable every term", "Fluctuated one term", "Fluctuated 2+ terms"];
// (A trend line's.)
const TREND_NAME = { rising: "Rising", steady: "Steady", falling: "Falling" } as const;
const TREND_PAST = { rising: "Rose", steady: "Neither rose nor fell", falling: "Fell" } as const;
function lineName(l: KeyLine) {
  if (l.group === "csa") return `${CSA_LEVELS[l.level].name} risk (CSA rating)`;
  if (isTrendGroup(l.group)) return `${TREND_NAME[trendDirOf(l)]}, ${trendTermOf(l)} term (${TREND_SOURCE[l.group]})`;
  return `${LEVEL_NAME[l.level]} risk (${l.group})`;
}
function lineMeans(l: KeyLine) {
  if (isTrendGroup(l.group)) return `${TREND_PAST[trendDirOf(l)]} over the ${trendTermOf(l)} term`;
  if (l.group !== "csa") return LEVEL_MEANS[l.level];
  const from = l.level ? CSA_LEVELS[l.level - 1].upTo : null;
  const to = CSA_LEVELS[l.level].upTo;
  return from === null ? `Volatility under ${to}%` : to === null ? `Volatility ${from}% or more` : `Volatility ${from}\u2013${to}%`;
}
// A key line's mark: what it reads (the price, a price tag; the dividend, a present; the CSA's rating, a
// shield), in a round badge in a soft colour for its risk, green for low through amber to rose for
// high (the CSA's five on the same scale); grey once avoided.
const RISK_TONES = [
  "bg-emerald-50 text-emerald-600 ring-emerald-200",
  "bg-lime-50 text-lime-700 ring-lime-200",
  "bg-amber-50 text-amber-600 ring-amber-200",
  "bg-orange-50 text-orange-600 ring-orange-200",
  "bg-rose-50 text-rose-500 ring-rose-200",
];
const toneOf = (l: KeyLine) => (l.group === "csa" ? l.level : isTrendGroup(l.group) ? (l.level % 3) * 2 : l.level * 2);
function KeyLineMark({ line, avoided = false, className = "size-7" }: { line: KeyLine; avoided?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-md ring-1 ring-inset transition-colors duration-300 ${className} ${
        avoided ? "bg-slate-50 text-slate-300 ring-slate-200" : RISK_TONES[toneOf(line)]
      }`}
    >
      <svg viewBox="0 0 16 16" className="size-[55%]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {line.group === "price" || line.group === "priceTrend" ? (
          <>
            <path d="M2.25 8.4V3.25a1 1 0 0 1 1-1H8.4l5.35 5.35a1 1 0 0 1 0 1.4l-4.75 4.75a1 1 0 0 1-1.4 0Z" />
            <circle cx="5.4" cy="5.4" r="1.1" fill="currentColor" stroke="none" />
          </>
        ) : line.group === "dividend" || line.group === "dividendTrend" ? (
          // (A present: a box with its lid and ribbon, a bow on top.)
          <>
            <rect x="2.5" y="5.5" width="11" height="3" rx="0.6" />
            <path d="M3.5 8.5v4.25a.75.75 0 0 0 .75.75h7.5a.75.75 0 0 0 .75-.75V8.5M8 5.5v8" />
            <path d="M8 5.5C7.2 3.6 5.9 2.6 4.9 3.1c-.9.45-.5 2.1 3.1 2.4ZM8 5.5c.8-1.9 2.1-2.9 3.1-2.4.9.45.5 2.1-3.1 2.4Z" strokeWidth="1.3" />
          </>
        ) : (
          <>
            <path d="M8 1.75 13.25 3.6v4c0 3.2-2.2 5.55-5.25 6.65C4.95 13.15 2.75 10.8 2.75 7.6v-4Z" />
            <path d="m5.6 8 1.7 1.7 3.1-3.3" />
          </>
        )}
      </svg>
    </span>
  );
}
function BuyCardEditor({
  needs,
  target,
  risk,
  onOpenRisk,
  onOpenTrend,
  onOpenTarget,
  onChange,
}: {
  needs: BuyNeeds;
  target: Target | undefined;
  risk: RiskMonitor; // the deck's risk monitor, its terms explained in the pop-ups
  onOpenRisk: () => void; // (opening the risk monitor card, where they are set)
  onOpenTrend: () => void; // (and the trend monitor's)
  onOpenTarget: () => void; // (opening the target card, to edit what it buys from)
  onChange: (needs: BuyNeeds) => void;
}) {
  // The line explained in a pop-up (none: no pop-up).
  const [about, setAbout] = useState<KeyLine | null>(null);
  const etfTarget = target?.kind === "etfs";
  const csa = !!needs.csa && etfTarget;
  const section = sectionOf(needs);
  return (
    <section aria-label="Buy card" className="mt-5 max-w-3xl">
      {about && (
        <KeyLineNotes line={about} risk={risk} target={target} onOpenRisk={onOpenRisk} onOpenTrend={onOpenTrend} onClose={() => setAbout(null)} />
      )}
      <p className={LABEL}>Buys from</p>
      <TargetSummary target={target} onOpen={onOpenTarget} />

      <Fold open={section === "risk"}>
        <div className="pt-2">
          <Presets needs={needs} tiles={["averse"]} onChange={onChange} />
          <p className={`mt-6 ${LABEL}`}>Key lines</p>
          <KeyLineTable needs={needs} groups={RISK_GROUPS} onChange={onChange} onAbout={setAbout} />

          {/* The CSA's ratings: their own table, under a switch. */}
          <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1">
            <Switch on={csa} disabled={!etfTarget} onChange={(on) => onChange({ ...needs, csa: on })} label="CSA risk rating" />
            {!etfTarget && <span className="text-xs text-slate-400">ETF targets only</span>}
          </div>
          <Fold open={csa}>
            <Presets needs={needs} tiles={["averseCsa"]} onChange={onChange} />
            <KeyLineTable needs={needs} groups={CSA_GROUPS} onChange={onChange} onAbout={setAbout} />
          </Fold>
        </div>
      </Fold>

      <Fold open={section === "trend"}>
        <div className="pt-2">
          <Presets needs={needs} tiles={["dip", "steady"]} onChange={onChange} />
          <p className={`mt-6 ${LABEL}`}>Price</p>
          <KeyLineTable needs={needs} groups={["priceTrend"]} onChange={onChange} onAbout={setAbout} />
          {/* The dividend's table: hidden, and counting for nothing, until switched on. */}
          <div className="mt-6 flex">
            <Switch on={!!needs.dividendTrend} onChange={(on) => onChange({ ...needs, dividendTrend: on })} label="Dividend" />
          </div>
          <Fold open={!!needs.dividendTrend}>
            <Presets needs={needs} tiles={["dividend"]} onChange={onChange} />
            <KeyLineTable needs={needs} groups={["dividendTrend"]} onChange={onChange} onAbout={setAbout} />
          </Fold>
        </div>
      </Fold>

      <Fold open={section === "portfolio"}>
        <div className="pt-2">
          <PortfolioEditor needs={needs} onChange={onChange} />
        </div>
      </Fold>
    </section>
  );
}

// Content that folds open and shut (its height and fade together, over the page's fade time), clipped
// only while it moves, so nothing in it is cut off once open.
function Fold({ open, children }: { open: boolean; children: React.ReactNode }) {
  const [clipped, setClipped] = useState(!open);
  const [last, setLast] = useState(open);
  if (open !== last) {
    setLast(open);
    setClipped(true);
  }
  return (
    <div
      className={`grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] ${
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      }`}
      aria-hidden={!open}
      inert={!open}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && e.propertyName === "grid-template-rows" && open) setClipped(false);
      }}
    >
      <div className={`min-h-0 ${clipped ? "overflow-hidden" : ""}`}>{children}</div>
    </div>
  );
}

// A buy or sell card's sections, by name.
type CardSection = BuySection | SellSection;
const SECTION_NAME: Record<CardSection, string> = {
  risk: "Risk preference",
  trend: "Trend preference",
  portfolio: "Portfolio",
  profit: "Cut profit",
  loss: "Cut loss",
  hold: "Long term holding",
};
// (On a card's face, where there is less room.)
const SECTION_SHORT: Record<CardSection, string> = {
  risk: "Risk",
  trend: "Trend",
  portfolio: "Portfolio",
  profit: "Profit",
  loss: "Loss",
  hold: "Hold",
};
// A card's section, if it has one (a buy or sell card's).
const sectionOfCard = (c: DeckCard): CardSection | undefined =>
  c.kind === "buy" ? sectionOf(c.buy) : c.kind === "sell" ? sellSectionOf(c.sell) : undefined;
// And by mark: the risk preference a shield (what it guards against); the portfolio a pie (how it is
// shared out); cut profit a rise reaching its line, cut loss a fall reaching its; long term holding
// a safe (its dial, its hinge, its feet).
const SECTION_MARK: Record<CardSection, MarkComponent> = {
  profit: ({ className = "" }) => (
    <svg aria-hidden viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 3.25h11" strokeDasharray="1.5 2" />
      <path d="M2 13 6 9l2.5 2.5L13 5.5" />
    </svg>
  ),
  loss: ({ className = "" }) => (
    <svg aria-hidden viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 12.75h11" strokeDasharray="1.5 2" />
      <path d="M2 3 6 7l2.5-2.5L13 10.5" />
    </svg>
  ),
  hold: ({ className = "" }) => (
    <svg aria-hidden viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="2.5" width="12" height="10" rx="1.5" />
      <circle cx="9" cy="7.5" r="2.5" />
      <circle cx="9" cy="7.5" r="0.6" fill="currentColor" stroke="none" />
      <path d="M4.5 5.5v4M4 12.5v1.25M12 12.5v1.25" />
    </svg>
  ),
  risk: ({ className = "" }) => (
    <svg aria-hidden viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 1.75 13 3.5v4c0 3.2-2.1 5.6-5 6.75C5.1 13.1 3 10.7 3 7.5v-4Z" />
      <path d="m5.75 8 1.6 1.6 2.9-3.1" />
    </svg>
  ),
  trend: ({ className = "" }) => (
    <svg aria-hidden viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 11.5 6 7.5l2.5 2.5L14 4.5" />
      <path d="M10 4.5h4v4" />
    </svg>
  ),
  portfolio: ({ className = "" }) => (
    <svg aria-hidden viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 2.5a5.5 5.5 0 1 0 6.5 6.5H7Z" />
      <path d="M9.5 1.5a5 5 0 0 1 5 5h-5Z" />
    </svg>
  ),
};

// A portfolio card's editor: its plan (two tiles, each its mark, name and what it evens out), then
// how many it tries to hold, from 1 to 12 (a minus and a plus; the number rolls as it changes).
const PLAN_INFO: Record<PortfolioPlan, { letter: string; name: string; about: string }> = {
  value: { letter: "A", name: "Even value", about: "Buys whichever of the top holds the least value." },
  shares: { letter: "B", name: "Even shares", about: "Buys whichever of the top holds the fewest shares." },
  custom: { letter: "C", name: "Custom", about: "Cut the fund like a cake, and give each its share." },
};
function PlanMark({ plan, className = "" }: { plan: PortfolioPlan; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {plan === "custom" ? (
        <>
          {/* A slice of cake: its top, its side, a cherry. */}
          <path d="M2 7.5 12.5 4.5 14 7.5Z" />
          <path d="M2 7.5v5.5h12V7.5" />
          <path d="M2 10.2h12" />
          <circle cx="11.5" cy="2.6" r="1.1" />
        </>
      ) : plan === "value" ? (
        <>
          {/* Three coin stacks of one height. */}
          <path d="M2 13.5h12" />
          {[3.5, 8, 12.5].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy="5" rx="1.9" ry="0.9" />
              <path d={`M${x - 1.9} 5v6.5M${x + 1.9} 5v6.5M${x - 1.9} 8.2c0 .5.85.9 1.9.9s1.9-.4 1.9-.9`} />
            </g>
          ))}
        </>
      ) : (
        <>
          {/* Three columns of three shares each. */}
          {[3.5, 8, 12.5].flatMap((x) =>
            [4, 8, 12].map((y) => <rect key={`${x}-${y}`} x={x - 1.6} y={y - 1.4} width="3.2" height="2.8" rx="0.7" />),
          )}
        </>
      )}
    </svg>
  );
}
function PortfolioEditor({
  needs,
  onChange,
}: {
  needs: BuyNeeds;
  onChange: (needs: BuyNeeds) => void;
}) {
  const plan = planOf(needs);
  const hold = holdOf(needs);
  // (Stocks or ETFs alike: holdings.)
  const noun = "holdings";
  return (
    <div className="mt-4">
      <p className={LABEL}>Plan</p>
      <div role="radiogroup" aria-label="Plan" className="mt-2 grid max-w-3xl grid-cols-1 gap-2 sm:grid-cols-3">
        {PORTFOLIO_PLANS.map((p) => {
          const on = p === plan;
          const info = PLAN_INFO[p];
          return (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange({ ...needs, plan: p })}
              className={optionTile(on)}
            >
              <span className={optionMark(on)}>
                <PlanMark plan={p} className="size-4" />
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block text-sm font-semibold text-slate-900">
                  Plan {info.letter} · {info.name}
                </span>
                <span className="mt-0.5 block text-xs text-slate-500">{info.about}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* What any plan can and can't promise. */}
      <p className={`mt-3 flex max-w-3xl items-start gap-2 ${NOTE}`}>
        <svg aria-hidden viewBox="0 0 16 16" className="mt-0.5 size-3.5 shrink-0 text-slate-500" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <circle cx="8" cy="8" r="6.25" />
          <path d="M8 7.25v4" />
          <circle cx="8" cy="4.9" r="0.5" fill="currentColor" stroke="none" />
        </svg>
        <span>
          Under every plan, the strategy does its best to match the split, but shares are bought whole, so their prices
          may keep it from being exact. Where it can&apos;t be, the holding that best matches your preference is filled
          first.
        </span>
      </p>

      <p className={`mt-6 ${LABEL}`}>Hold the top</p>
      <div className="mt-2 flex items-center gap-2.5">
        <CountStepper value={hold} range={HOLD_RANGE} label={`How many ${noun} to hold`} onChange={(n) => onChange({ ...needs, hold: n })} after={noun} />
      </div>

      <Fold open={plan === "custom"}>
        <CakeEditor needs={needs} noun={noun} onChange={onChange} />
      </Fold>
    </div>
  );
}

// A count between two ends: a minus and a plus (its number rolls as it changes), the words after it,
// then Min and Max, straight to either end.
function CountStepper({
  value,
  range,
  label,
  after,
  onChange,
}: {
  value: number;
  range: { min: number; max: number };
  label: string;
  after?: string;
  onChange: (n: number) => void;
}) {
  const go = (d: 1 | -1) => {
    const next = value + d;
    if (next >= range.min && next <= range.max) onChange(next);
  };
  return (
    <>
      <span role="group" aria-label={label} className={STEPPER}>
        <button type="button" aria-label={`Fewer: ${label}`} onClick={() => go(-1)} disabled={value <= range.min} className={`${STEP_BUTTON} w-8`}>
          <StepMark plus={false} />
        </button>
        <RollingValue value={value} text={(n) => String(n)} className="h-8 w-10 border-x border-slate-100 text-xs font-semibold text-slate-900" />
        <button type="button" aria-label={`More: ${label}`} onClick={() => go(1)} disabled={value >= range.max} className={`${STEP_BUTTON} w-8`}>
          <StepMark plus />
        </button>
      </span>
      {after && <span className="text-sm text-slate-600">{after}</span>}
      <span className="ml-2 inline-flex gap-1.5">
        {(["min", "max"] as const).map((end) => (
          <button
            key={end}
            type="button"
            onClick={() => onChange(range[end])}
            disabled={value === range[end]}
            aria-label={`${label}: ${end === "min" ? "fewest" : "most"} (${range[end]})`}
            className={button("secondary", "xs")}
          >
            {end === "min" ? "Min" : "Max"}
          </button>
        ))}
      </span>
    </>
  );
}

// The custom plan: the fund as a cake, seen from straight above (so no shadow), cut into its pieces (1 to 24); each of the
// top holdings a plate, from the best placed, its pieces on it (a minus puts one back on the cake,
// a plus takes one off it), its share of the fund under it. The pieces still on the cake are kept
// as the reserve fund; those taken show as their outline.
// The pie's colours: its baked top, the crust along each piece's edge, the cuts, and the filling
// showing through each piece's vent.
const CAKE = { top: "#c4843b", crust: "#8f511e", cut: "#fbe9d0", vent: "#5a2a0e" };
// A piece of the pie (the `i`th of `n`, from the top, clockwise): its golden top, a thick wavy crust
// along its outer edge, and its vent, a leaf turned a little, so together they make a pinwheel.
function PiePiece({ cx, cy, r, i, n, className = "" }: { cx: number; cy: number; r: number; i: number; n: number; className?: string }) {
  const mid = -90 + ((i + 0.5) * 360) / n;
  const rad = (mid * Math.PI) / 180;
  const chord = n === 1 ? r : 2 * 0.58 * r * Math.sin(Math.PI / n);
  const len = Math.min(0.36 * r, chord * 1.15);
  const w = len * 0.42;
  const vx = cx + 0.56 * r * Math.cos(rad);
  const vy = cy + 0.56 * r * Math.sin(rad);
  // Its crust: a thick band along its outer edge, the edge itself wavy (rounded bumps, about 28 round
  // the whole pie, at least one a piece).
  const thick = r * 0.15;
  const depth = r * 0.035;
  const pt = (a: number, rr: number) => `${(cx + rr * Math.cos(a)).toFixed(2)} ${(cy + rr * Math.sin(a)).toFixed(2)}`;
  const a0 = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const a1 = -Math.PI / 2 + ((i + 1) * 2 * Math.PI) / n;
  const bumps = Math.max(1, Math.round(28 / n));
  let wavy = "";
  for (let k = 0; k < bumps; k++) {
    const s0 = a0 + ((a1 - a0) * k) / bumps;
    const s1 = a0 + ((a1 - a0) * (k + 1)) / bumps;
    wavy += `Q${pt((s0 + s1) / 2, r + depth * 2)} ${pt(s1, r)}`;
  }
  const inner = r - thick;
  const crust =
    n === 1
      ? `M${pt(a0, r)}${wavy}ZM${pt(a0, inner)}A${inner} ${inner} 0 1 0 ${pt(a0 + Math.PI, inner)}A${inner} ${inner} 0 1 0 ${pt(a0, inner)}Z`
      : `M${pt(a0, inner)}L${pt(a0, r)}${wavy}L${pt(a1, inner)}A${inner} ${inner} 0 0 0 ${pt(a0, inner)}Z`;
  return (
    <g className={className}>
      <path d={wedge(cx, cy, r, i, n)} fill={CAKE.top} stroke={CAKE.cut} strokeWidth={Math.max(1, r * 0.025)} strokeLinejoin="round" />
      <path d={crust} fill={CAKE.crust} fillRule="evenodd" stroke={CAKE.cut} strokeWidth={Math.max(0.8, r * 0.02)} strokeLinejoin="round" />
      <path
        d={`M${-len / 2} 0Q0 ${-w} ${len / 2} 0Q0 ${w * 0.35} ${-len / 2} 0Z`}
        transform={`translate(${vx.toFixed(2)} ${vy.toFixed(2)}) rotate(${(mid + 90 + 28).toFixed(1)})`}
        fill={CAKE.vent}
        opacity="0.85"
      />
    </g>
  );
}
function wedge(cx: number, cy: number, r: number, i: number, n: number) {
  if (n === 1) return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  const at = (k: number) => {
    const a = -Math.PI / 2 + (k * 2 * Math.PI) / n;
    return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  };
  return `M${cx} ${cy}L${at(i)}A${r} ${r} 0 0 1 ${at(i + 1)}Z`;
}
// What cutting the cake means, in a pop-up.
function CakeNotes({ onClose }: { onClose: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const ok = useRef<HTMLButtonElement>(null);
  const close = () => {
    if (leaving) return;
    setLeaving(true);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(onClose, calm ? 0 : POPUP_OUT_MS);
  };
  const b = (text: string) => <span className="font-semibold text-slate-900">{text}</span>;
  return (
    <Popup label="Cutting the cake" leaving={leaving} onClose={close} initialFocus={ok} className="w-full max-w-lg p-6">
      <p className={LABEL}>Plan C · Custom</p>
      <p className={`mt-1 ${SECTION_TITLE}`}>Cutting the cake</p>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-600">
        <p>
          {b("The cake is the account's whole value.")}{" "}Cutting it into pieces (1 to 24) sets how finely it can be
          shared: 12 pieces, each a twelfth.
        </p>
        <p>
          {b("Each plate is one holding,")}{" "}the first pick the one that best meets the risk preference, then the
          next. The pieces on a plate are the share of the account it should hold: 4 of 12 pieces, a third.
        </p>
        <p>
          {b("Pieces left on the cake are the reserve fund:")}{" "}kept in cash, never invested.
        </p>
        <p>
          {b("Each round,")}{" "}the card buys the holding furthest below its share, worked out afresh, since selling may
          have changed what is held. A plate with no pieces is never bought.
        </p>
        <p>Drag a piece between the cake and the plates, or use a plate&apos;s minus and plus.</p>
      </div>
      <div className="mt-5 flex justify-end">
        <button ref={ok} type="button" onClick={close} className={button("primary")}>
          Got it
        </button>
      </div>
    </Popup>
  );
}

// The cake's plate's rim: a ring of black four-pointed stars, small then big in turn, their sides curving in
// and their lower point (towards the middle) the longest, after the Teegesellschaft back's ring of
// black diamonds round its cup (the same near-black). Each size: [up, down, across].
type StarSize = [number, number, number];
function rimStars(c: number, r: number, count: number, big: StarSize, small: StarSize) {
  return Array.from({ length: count }, (_, k) => {
    const a = (k * 2 * Math.PI) / count - Math.PI / 2;
    const [up, down, across] = k % 2 === 1 ? big : small;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    // (A point `u` out from the ring and `t` along it.)
    const at = (u: number, t: number) => `${(c + (r + u) * cos - t * sin).toFixed(2)} ${(c + (r + u) * sin + t * cos).toFixed(2)}`;
    const pinch = 0.16;
    return (
      `M${at(up, 0)}` +
      `Q${at(up * pinch, across * pinch)} ${at(0, across)}` +
      `Q${at(-down * pinch, across * pinch)} ${at(-down, 0)}` +
      `Q${at(-down * pinch, -across * pinch)} ${at(0, -across)}` +
      `Q${at(up * pinch, -across * pinch)} ${at(up, 0)}Z`
    );
  }).join("");
}
// (The cake's plate's, in its 200 units. The holdings' plates are plain.)
const CAKE_PLATE_DIAMONDS = rimStars(100, 84.5, 12, [7, 12, 6.2], [4.2, 7.2, 3.7]);

// Each pick's bookmark: a small tab sticking up from a plate's top edge, each
// pick its own colour.
const PICK_COLORS = [
  "#f43f5e", "#f97316", "#facc15", "#84cc16", "#10b981", "#14b8a6",
  "#0ea5e9", "#6366f1", "#8b5cf6", "#d946ef", "#b45309", "#64748b",
];
function PickRibbon({ i, className = "", style }: { i: number; className?: string; style?: React.CSSProperties }) {
  return (
    <span
      aria-hidden
      className={`absolute rounded-t-[3px] ${className}`}
      style={{ ...style, backgroundColor: PICK_COLORS[i % PICK_COLORS.length] }}
    />
  );
}

// Where an open plate sits against its tile, by the way it pops out.
type PopDir = { v: "up" | "down" | "mid"; h: "left" | "right" | "mid" };
// (A tile's size, and an open plate's width: for folding one into the other.)
const TILE = { w: 144, h: 80 };
const POP_W = 176;
// The open plate, folded into its tile: clipped to the tile's own box, where the tile sits in it.
function foldedClip({ v, h }: PopDir) {
  const dx = POP_W - TILE.w;
  const [top, bottom] =
    v === "down" ? ["0px", `calc(100% - ${TILE.h}px)`] : v === "up" ? [`calc(100% - ${TILE.h}px)`, "0px"] : [`calc(50% - ${TILE.h / 2}px)`, `calc(50% - ${TILE.h / 2}px)`];
  const [left, right] = h === "left" ? [`${dx}px`, "0px"] : h === "right" ? ["0px", `${dx}px`] : [`${dx / 2}px`, `${dx / 2}px`];
  return `inset(${top} ${right} ${bottom} ${left} round 12px)`;
}
// (Its bookmark, where the tile's is: 16px in from the tile's right.)
const ribbonRight = ({ h }: PopDir) => (h === "left" ? 16 : h === "right" ? 16 + (POP_W - TILE.w) : 16 + (POP_W - TILE.w) / 2);
const POP_PLACE = {
  v: { up: "bottom-0 origin-bottom", down: "top-0 origin-top", mid: "top-1/2 -translate-y-1/2" },
  h: { left: "right-0", right: "left-0", mid: "left-1/2 -translate-x-1/2" },
} as const;

// What each plate is called: its place among the top holdings.
const PICK_NAMES = ["First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth", "Eleventh", "Twelfth"];
const pickName = (i: number) => `${PICK_NAMES[i] ?? `No. ${i + 1}`} pick`;
// (Where a piece is dragged from or to: the cake, or a plate.)
type CakeSpot = "cake" | number;
function CakeEditor({ needs, noun, onChange }: { needs: BuyNeeds; noun: string; onChange: (needs: BuyNeeds) => void }) {
  const slices = slicesOf(needs);
  const portions = portionsOf(needs);
  const taken = portions.reduce((a, b) => a + b, 0);
  const left = slices - taken;
  const pct = (p: number) => `${Math.round((p / slices) * 1000) / 10}%`;
  // (What cutting the cake means, in a pop-up.)
  const [notes, setNotes] = useState(false);
  // Just cut again (into another number of pieces): its pieces ease in, in turn, for a moment.
  const [cutSeen, setCutSeen] = useState(slices);
  const [freshCut, setFreshCut] = useState(false);
  if (slices !== cutSeen) {
    setCutSeen(slices);
    setFreshCut(true);
  }
  useEffect(() => {
    if (!freshCut) return;
    const t = window.setTimeout(() => setFreshCut(false), 800);
    return () => window.clearTimeout(t);
  }, [freshCut, slices]);
  // The last piece put down (where, and a count, so each lands afresh), to settle into place.
  const [landed, setLanded] = useState<{ spot: CakeSpot; n: number } | null>(null);
  // One piece moved: off the cake or a plate, onto another (nothing, onto where it came from, or
  // from where there is none).
  const move = (from: CakeSpot, to: CakeSpot) => {
    if (from === to) return;
    if (from === "cake" ? left === 0 : portions[from] === 0) return;
    onChange({
      ...needs,
      portions: portions.map((p, j) => p + (to === j ? 1 : 0) - (from === j ? 1 : 0)),
    });
    setLanded((l) => ({ spot: to, n: (l?.n ?? 0) + 1 }));
  };

  // A piece being dragged (where from), the pointer (the piece follows it, leaning the way it moves),
  // and the spot under it. Let go, it flies on (`settle`): into the spot under it, shrinking to fit,
  // then is put there; or, over none, back where it came from, fading.
  const [dragFrom, setDragFrom] = useState<CakeSpot | null>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [tilt, setTilt] = useState(0);
  const [over, setOver] = useState<CakeSpot | null>(null);
  const [settle, setSettle] = useState<{ to: CakeSpot | null; scale: number } | null>(null);
  const moveRef = useRef(move);
  useEffect(() => {
    moveRef.current = move;
  });
  // Where a spot's picture is on the page: its middle, and how big a piece of it is (in px across).
  const spotBox = (spot: CakeSpot) => {
    const el = document.querySelector(`[data-drop="${spot}"]`);
    const pic = el?.tagName.toLowerCase() === "svg" ? el : el?.querySelector("svg");
    const r = pic?.getBoundingClientRect();
    if (!r) return null;
    // (A piece's radius in each picture's own units: 69 of 200, the cake's and the plates' alike.)
    const radius = (69 / 200) * r.width;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, radius };
  };
  const GHOST_RADIUS = (56 / 120) * 80; // the dragged piece's, in px
  useEffect(() => {
    if (dragFrom === null || settle) return;
    let still = 0;
    let lastX = pos.x;
    const spotAt = (x: number, y: number): CakeSpot | null => {
      const at = document.elementFromPoint(x, y)?.closest("[data-drop]")?.getAttribute("data-drop");
      return at == null ? null : at === "cake" ? "cake" : Number(at);
    };
    const onMove = (e: PointerEvent) => {
      setPos({ x: e.clientX, y: e.clientY });
      setOver(spotAt(e.clientX, e.clientY));
      setTilt(Math.max(-14, Math.min(14, (e.clientX - lastX) * 0.9)));
      lastX = e.clientX;
      window.clearTimeout(still);
      still = window.setTimeout(() => setTilt(0), 140);
    };
    const finish = (to: CakeSpot | null) => {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const goes = to !== null && to !== dragFrom;
      const box = spotBox(goes ? to : dragFrom);
      if (box) setPos({ x: box.x, y: box.y });
      setTilt(0);
      setOver(null);
      setSettle({ to: goes ? to : null, scale: goes && box ? box.radius / GHOST_RADIUS : 0.6 });
      window.setTimeout(
        () => {
          if (goes) moveRef.current(dragFrom, to);
          setSettle(null);
          setDragFrom(null);
        },
        calm ? 0 : 420,
      );
    };
    const onUp = (e: PointerEvent) => finish(spotAt(e.clientX, e.clientY));
    const onCancel = () => finish(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    return () => {
      window.clearTimeout(still);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
    // (Set up once a drag starts; the pointer's place is read as it moves.)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragFrom, settle]);
  const startDrag = (from: CakeSpot) => (e: React.PointerEvent) => {
    if (e.button !== 0 || dragFrom !== null) return;
    if (from === "cake" ? left === 0 : portions[from] === 0) return;
    e.preventDefault();
    setPos({ x: e.clientX, y: e.clientY });
    setTilt(0);
    setOver(from);
    setDragFrom(from);
  };
  // The one plate shown whole: the one a piece is dragged over, while dragging; else the one pointed
  // at (or tapped), else the one the keyboard is on. Never two.
  const [pointed, setPointed] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const openPlate = dragFrom !== null ? (typeof over === "number" ? over : null) : (pointed ?? focused);
  // Which way the open plate pops out: away from the others, by where it sits among them (the top
  // row up, the bottom row down, the left column left, the right column right; one row, down; in the
  // middle, about itself).
  const plates = useRef<HTMLUListElement>(null);
  // (Each plate's, kept, so one folding away stays where it opened.)
  const [popDirs, setPopDirs] = useState<Record<number, PopDir>>({});
  const dirOf = (i: number): PopDir => popDirs[i] ?? { v: "down", h: "mid" };
  // (The last one opened stays over the others while it folds away.)
  const [lastOpen, setLastOpen] = useState<number | null>(null);
  if (openPlate !== null && openPlate !== lastOpen) setLastOpen(openPlate);
  useLayoutEffect(() => {
    if (openPlate === null || !plates.current) return;
    const tiles = [...plates.current.querySelectorAll<HTMLElement>(":scope > li")];
    const box = (el: HTMLElement) => ({ top: el.offsetTop, left: el.offsetLeft });
    const tops = [...new Set(tiles.map((t) => box(t).top))].sort((a, b) => a - b);
    const lefts = [...new Set(tiles.map((t) => box(t).left))].sort((a, b) => a - b);
    const me = tiles[openPlate];
    if (!me) return;
    const { top, left } = box(me);
    const v = tops.length < 2 ? "down" : top === tops[0] ? "up" : top === tops[tops.length - 1] ? "down" : "mid";
    const h = lefts.length < 2 ? "mid" : left === lefts[0] ? "left" : left === lefts[lefts.length - 1] ? "right" : "mid";
    setPopDirs((d) => (d[openPlate]?.v === v && d[openPlate]?.h === h ? d : { ...d, [openPlate]: { v, h } }));
  }, [openPlate, portions.length]);
  // (One tapped open stays so until a tap elsewhere.)
  useEffect(() => {
    if (pointed === null) return;
    const away = (e: PointerEvent) => {
      if (e.pointerType === "touch" && !(e.target as Element | null)?.closest(`[data-drop="${pointed}"]`)) setPointed(null);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [pointed]);
  const dropRing = (spot: CakeSpot) =>
    dragFrom !== null && over === spot && over !== dragFrom ? "ring-2 ring-slate-900 ring-offset-2" : "";

  return (
    <div className="pt-6">
      {notes && <CakeNotes onClose={() => setNotes(false)} />}
      <div className="flex items-center gap-2">
        <p className={LABEL}>Cut the cake</p>
        <InfoButton text="What's this?" onClick={() => setNotes(true)} />
      </div>
      <div className="mt-2 flex items-center gap-2.5">
        <CountStepper
          value={slices}
          range={SLICE_RANGE}
          label="Pieces"
          after="pieces"
          onChange={(n) => onChange({ ...needs, slices: n, portions })}
        />
      </div>

      <div className={`mt-5 flex flex-wrap items-start gap-8 ${dragFrom !== null ? "cursor-grabbing select-none" : ""}`}>
        {/* The cake: the whole fund. Its pieces left can be dragged onto a plate. */}
        <figure className="flex flex-col items-center gap-2">
          <svg
            viewBox="0 0 200 200"
            data-drop="cake"
            className={`size-40 touch-none rounded-full transition-shadow duration-200 ${dropRing("cake")}`}
            role="img"
            aria-label={`The fund, cut into ${slices} pieces, ${left} kept as the reserve fund`}
          >
            {/* Its plate, as the holdings' plates are (its rim a ring of black diamonds), then the pieces
                still on it (the one being dragged lifted out). */}
            <circle cx="100" cy="100" r="96" className="fill-white stroke-slate-200" strokeWidth="2" />
            <path d={CAKE_PLATE_DIAMONDS} fill="#111214" className="pointer-events-none" />
            <circle cx="100" cy="100" r="73" className="pointer-events-none fill-slate-50 stroke-slate-100" strokeWidth="2" />
            {Array.from({ length: slices }, (_, i) => {
              const lifted = dragFrom === "cake" && i === taken;
              if (i < taken || lifted) {
                return (
                  <path
                    key={`${slices}-${i}`}
                    d={wedge(100, 100, 69, i, slices)}
                    fill="transparent"
                    stroke="#e7d3b4"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                    className="pointer-events-none"
                  />
                );
              }
              return (
                <g
                  key={`${slices}-${i}`}
                  onPointerDown={startDrag("cake")}
                  className={`${freshCut ? "piece-cut" : ""} ${dragFrom === null ? "cursor-grab" : ""}`}
                  style={{ animationDelay: `${(i * 240) / slices}ms` }}
                >
                  <PiePiece
                    key={landed?.spot === "cake" && i === taken ? `land-${landed.n}` : "still"}
                    cx={100}
                    cy={100}
                    r={69}
                    i={i}
                    n={slices}
                    className={landed?.spot === "cake" && i === taken ? "piece-land" : ""}
                  />
                </g>
              );
            })}
          </svg>
          <figcaption className="text-xs text-slate-500">
            Reserve fund · <span className="font-semibold tabular-nums text-slate-900">{left}</span>
          </figcaption>
        </figure>

        {/* The plates: one for each holding, the best placed first. Their pieces can be dragged back
            to the cake, or onto another plate. */}
        <ul ref={plates} className="flex flex-1 flex-wrap content-start gap-3">
          {portions.map((p, i) => {
            const target = dragFrom !== null && over === i && dragFrom !== i;
            const open = openPlate === i;
            return (
              <li
                key={i}
                data-drop={i}
                tabIndex={0}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse" || e.pointerType === "pen") setPointed(i);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType !== "touch") setPointed((x) => (x === i ? null : x));
                }}
                onPointerDown={(e) => {
                  if (e.pointerType === "touch") setPointed(i);
                }}
                onFocus={(e) => {
                  if (e.currentTarget.matches(":has(:focus-visible), :focus-visible")) setFocused(i);
                }}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused((x) => (x === i ? null : x));
                }}
                aria-label={`${pickName(i)}: ${p} of ${slices} pieces, ${pct(p)}`}
                className={`plate-in relative h-20 w-36 rounded-xl ${FOCUS_RING} ${open ? "z-30" : lastOpen === i ? "z-20" : ""}`}
                style={{ animationDelay: `${Math.min(i, 6) * 30}ms` }}
              >
                {/* At rest: its bookmark, its name and its share. */}
                <div
                  className={`relative flex size-full flex-col items-center justify-center rounded-xl border bg-white transition-[border-color,box-shadow] duration-300 ${
                    target ? "border-slate-900 shadow-md" : "border-slate-200"
                  }`}
                >
                  <PickRibbon i={i} className={`-top-2 right-4 h-2 w-5 transition-opacity duration-200 ${open ? "opacity-0" : "opacity-100"}`} />
                  <span className="text-xs font-semibold text-slate-600">{pickName(i)}</span>
                  <span className={`text-lg font-semibold tabular-nums ${p ? "text-slate-900" : "text-slate-300"}`}>{pct(p)}</span>
                  <span className="text-[11px] tabular-nums text-slate-400">
                    {p}/{slices}
                  </span>
                </div>
                {/* Pointed at (or a piece dragged over it, or reached by the keyboard): the whole plate,
                    over the others, its pieces to drag, and its minus and plus. It unfolds out of its tile
                    (from the tile's own box, away from the others) and folds back into it; its shadow
                    follows its shape. */}
                <div
                  aria-hidden={!open}
                  className={`absolute z-20 w-44 ${POP_PLACE.v[dirOf(i).v]} ${POP_PLACE.h[dirOf(i).h]} ${
                    open ? "visible" : "pointer-events-none invisible"
                  }`}
                  style={{
                    filter: "drop-shadow(0 12px 18px rgb(15 23 42 / 0.14)) drop-shadow(0 2px 4px rgb(15 23 42 / 0.08))",
                    transition: open ? "visibility 0s" : "visibility 0s linear 300ms",
                  }}
                >
                  <PickRibbon i={i} className={`-top-2 h-2 w-5 transition-opacity duration-200 ${open ? "opacity-100" : "opacity-0"}`} style={{ right: ribbonRight(dirOf(i)) }} />
                  <div
                    className={`flex flex-col items-center gap-1 rounded-xl border bg-white px-2 pt-2 pb-2.5 ${target ? "border-slate-900" : "border-slate-200"}`}
                    style={{
                      clipPath: open ? "inset(0px 0px 0px 0px round 12px)" : foldedClip(dirOf(i)),
                      opacity: open ? 1 : 0,
                      transition: open
                        ? "clip-path 380ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease-out, border-color 300ms"
                        : "clip-path 280ms cubic-bezier(0.4, 0, 0.2, 1), opacity 160ms ease-in 120ms, border-color 300ms",
                    }}
                  >
                  <span className="text-xs font-semibold text-slate-700">{pickName(i)}</span>
                  <svg
                    viewBox="0 0 200 200"
                    onPointerDown={startDrag(i)}
                    className={`size-28 touch-none ${p && dragFrom === null ? "cursor-grab" : ""}`}
                    role="img"
                    aria-label={`${pickName(i)} of the ${noun}: ${p} of ${slices} pieces`}
                  >
                    {/* A plate as the cake's is: white, its rim a ring of black stars, its well a little greyer. */}
                    <circle cx="100" cy="100" r="96" className="fill-white stroke-slate-200" strokeWidth="2" />
                    <path d={CAKE_PLATE_DIAMONDS} fill="#111214" />
                    <circle cx="100" cy="100" r="73" className="fill-slate-50 stroke-slate-100" strokeWidth="2" />
                    {Array.from({ length: dragFrom === i ? p - 1 : p }, (_, k) => {
                      const lands = landed?.spot === i && k === p - 1;
                      return (
                        <PiePiece
                          key={`${slices}-${k}${lands ? `-land-${landed.n}` : ""}`}
                          cx={100}
                          cy={100}
                          r={69}
                          i={k}
                          n={slices}
                          className={lands ? "piece-land" : freshCut ? "piece-cut" : ""}
                        />
                      );
                    })}
                  </svg>
                  <span className="text-xs tabular-nums text-slate-600">
                    <span className="font-semibold text-slate-900">
                      {p}/{slices}
                    </span>{" "}
                    · {pct(p)}
                  </span>
                  <span className={STEPPER}>
                    <button
                      type="button"
                      aria-label={`Put a piece of the ${pickName(i).toLowerCase()} back`}
                      onClick={() => move(i, "cake")}
                      disabled={p === 0}
                      className={`${STEP_BUTTON} w-8`}
                    >
                      <StepMark plus={false} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Give the ${pickName(i).toLowerCase()} a piece`}
                      onClick={() => move("cake", i)}
                      disabled={left === 0}
                      className={`${STEP_BUTTON} w-8 border-l border-slate-100`}
                    >
                      <StepMark plus />
                    </button>
                  </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* The piece being dragged, under the pointer (on the page itself, so nothing round it moves
          or clips it). */}
      {dragFrom !== null &&
        createPortal(
          <div
            aria-hidden
            className="pointer-events-none fixed z-[100]"
            style={{
              left: pos.x,
              top: pos.y,
              transform: `translate(-50%, -50%) scale(${settle ? settle.scale : 1})`,
              opacity: settle && settle.to === null ? 0 : 1,
              transition: settle
                ? "left 420ms cubic-bezier(0.22, 1, 0.36, 1), top 420ms cubic-bezier(0.22, 1, 0.36, 1), transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms ease-in-out"
                : "none",
            }}
          >
            <div style={{ rotate: `${tilt}deg`, transition: "rotate 260ms cubic-bezier(0.22, 1, 0.36, 1)" }}>
              <svg
                viewBox="0 0 120 120"
                className={`piece-pick size-20 transition-[filter] duration-500 ${settle ? "drop-shadow-sm" : "drop-shadow-xl"}`}
              >
                <g transform={`translate(0 ${slices === 1 ? 0 : 30}) rotate(${-180 / slices} 60 60)`}>
                  <PiePiece cx={60} cy={60} r={slices === 1 ? 52 : 56} i={0} n={slices} />
                </g>
              </svg>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

// A switch, its words after it: on, dark with its knob to the right; off, light; unusable, faded.
function Switch({ on, onChange, label, disabled = false }: { on: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`group inline-flex items-center gap-2.5 rounded-md disabled:cursor-not-allowed ${FOCUS_RING}`}
    >
      <span
        aria-hidden
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors duration-300 ${on ? "bg-slate-900" : "bg-slate-200"} ${
          disabled ? "opacity-50" : ""
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform duration-300 ${on ? "translate-x-4" : ""}`}
        />
      </span>
      <span className={`${PANEL_TITLE} ${disabled ? "text-slate-400" : ""}`}>{label}</span>
    </button>
  );
}

// A buy card's presets, for one of its tables: each a tile (its mark, its name, and what it puts
// first and avoids); picking one sets the table so, still to change by hand. Lit while the table is
// as it set it. The trend preference's (its price table's two, its dividend table's one) and the
// risk preference's (risk averse, for its key lines and for the CSA's).
type PresetTile = TrendPreset | "dividend" | "averse" | "averseCsa";
const PRESET_INFO: Record<PresetTile, { name: string; first?: string; last?: string; avoid: string }> = {
  dip: { name: "Buy the dip", first: "Long term rising; medium or short term falling", avoid: "Long term steady or falling" },
  steady: {
    name: "Buy steady",
    first: "Rising over every term",
    last: "Falling over the medium or short term",
    avoid: "Falling over the long term",
  },
  dividend: {
    name: "Stable dividend",
    first: "Rising, then steady: long term, medium, then short",
    last: "Falling over the short term, then the medium",
    avoid: "Falling over the long term",
  },
  averse: { name: "Risk averse", first: "Low risk", last: "High-risk dividend", avoid: "High-risk price" },
  averseCsa: { name: "Risk averse", first: "Low risk", avoid: "Medium to high and high risk" },
};
const presetOn = (needs: BuyNeeds, p: PresetTile) =>
  p === "dividend"
    ? isStableDividend(needs)
    : p === "averse"
      ? isRiskAverse(needs, "risk")
      : p === "averseCsa"
        ? isRiskAverse(needs, "csa")
        : trendPresetOf(needs) === p;
const withPreset = (needs: BuyNeeds, p: PresetTile) =>
  p === "dividend"
    ? withStableDividend(needs)
    : p === "averse"
      ? withRiskAverse(needs, "risk")
      : p === "averseCsa"
        ? withRiskAverse(needs, "csa")
        : withTrendPreset(needs, p);
function TrendPresetMark({ preset, className = "" }: { preset: PresetTile; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {preset === "averse" || preset === "averseCsa" ? (
        // (A shield.)
        <path d="M8 1.75 13.25 3.5v4c0 3.1-2.2 5.6-5.25 6.75C4.95 13.1 2.75 10.6 2.75 7.5v-4Z" />
      ) : preset === "dividend" ? (
        // (A coin, level, a line under it.)
        <>
          <circle cx="8" cy="6.5" r="4" />
          <path d="M8 4.75v3.5M2 13.5h12" />
        </>
      ) : preset === "dip" ? (
        // (Climbing, a dip, and on up: an arrow at its end.)
        <>
          <path d="M1.75 11 5 6.5l2.75 4L14 3.5" />
          <path d="M10.5 3.5H14V7" />
        </>
      ) : (
        // (Three steps up, evenly.)
        <path d="M2 13.5h3v-3h3v-3h3v-3h3" />
      )}
    </svg>
  );
}
// (`tiles`: which: the price's two over its table, or the dividend's one in its own, while it is open;
// the risk preference's over its key lines, or the CSA's in its own.)
function Presets({
  needs,
  tiles,
  onChange,
}: {
  needs: BuyNeeds;
  tiles: PresetTile[];
  onChange: (needs: BuyNeeds) => void;
}) {
  return (
    <div className="mt-4">
      <p className={LABEL}>Presets</p>
      <div className="mt-2 grid max-w-3xl grid-cols-1 gap-2 sm:grid-cols-2">
        {tiles.map((p) => {
          const on = presetOn(needs, p);
          const info = PRESET_INFO[p];
          return (
            <button
              key={p}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(withPreset(needs, p))}
              className={optionTile(on)}
            >
              <span className={optionMark(on)}>
                <TrendPresetMark preset={p} className="size-4" />
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block text-sm font-semibold text-slate-900">{info.name}</span>
                {info.first && (
                  <span className="mt-1 block text-xs text-slate-600">
                    <span className="font-semibold text-emerald-700">Prefer:</span> {info.first}
                  </span>
                )}
                {info.last && (
                  <span className="mt-0.5 block text-xs text-slate-600">
                    <span className="font-semibold text-amber-600">Last:</span> {info.last}
                  </span>
                )}
                <span className={`${info.first ? "mt-0.5" : "mt-1"} block text-xs text-slate-600`}>
                  <span className="font-semibold text-rose-600">Avoid:</span> {info.avoid}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// A buy or sell card being made: which section it is for. Every section is shown: those free to
// choose (one chosen), and those the deck's other cards of its kind already have, greyed out with
// that card's name.
function SectionPicker<S extends CardSection>({
  sections,
  value,
  made,
  onChange,
}: {
  sections: readonly S[];
  value: S | null;
  made: Partial<Record<S, string>>; // (each section taken: its card's name)
  onChange: (s: S) => void;
}) {
  return (
    <div>
      <p className={LABEL}>Section</p>
      <div role="radiogroup" aria-label="Section" className="mt-2 grid max-w-3xl grid-cols-1 gap-2 sm:grid-cols-3">
        {sections.map((k) => {
          const Mark: MarkComponent = SECTION_MARK[k];
          const taken = made[k];
          const on = value === k && taken === undefined;
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={taken !== undefined}
              onClick={() => onChange(k)}
              className={`${optionTile(on)} items-center! disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60 disabled:grayscale`}
            >
              <span className={optionMark(on)}>
                <Mark className="size-4" />
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block text-sm font-semibold text-slate-900">{SECTION_NAME[k]}</span>
                <span className="mt-0.5 block truncate text-xs text-slate-500">
                  {taken ?? "Available"}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// What a buy card buys from: its deck's target card in brief (Stocks, with their sectors and NAICS
// groups; or ETFs, by what they hold), and a way to that card to edit it (or add it, with none yet).
const ETF_BADGE = badgeLook("ETF", null);
function TargetSummary({ target, onOpen }: { target: Target | undefined; onOpen: () => void }) {
  const sectors = target ? SECTOR_KINDS.filter((k) => target.kinds.includes(k.kind)) : [];
  const groups = target ? NAICS_GROUPS.filter((g) => target.sectors.includes(g.code)) : [];
  const row = (title: string, items: React.ReactNode) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className={`w-16 shrink-0 ${LABEL}`}>{title}</span>
      {items}
    </div>
  );
  return (
    <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <div className="flex items-center gap-3">
        {target?.kind === "etfs" ? (
          // (An ETF's badge, as the Search page shows one.)
          <span
            className="kind-badge grid size-8 shrink-0 place-items-center rounded-full shadow-sm"
            style={{ background: ETF_BADGE.background, color: ETF_BADGE.color, ["--badge" as string]: ETF_BADGE.glow }}
          >
            <KindMark kind="ETF" className="size-4" />
          </span>
        ) : (
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-slate-900 text-white">
            <TargetMark className="size-4" />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900">
            {target ? (target.kind === "etfs" ? "ETFs" : "Stocks") : "Any stock or ETF"}
          </span>
          <span className="block truncate text-xs text-slate-500">{target ? targetText(target) : "No target card"}</span>
        </span>
        <button
          type="button"
          data-view
          onClick={onOpen}
          className={`shrink-0 ${button("secondary", "xs")}`}
        >
          {target ? "Edit target" : "Add target"}
          <svg aria-hidden viewBox="0 0 12 12" className="size-3 stroke-current" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4.5 2.5 8 6l-3.5 3.5" />
          </svg>
        </button>
      </div>
      {target && (
        <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
          {target.kind === "etfs" ? (
            row("Holding", <span className={target.holding === "mixed" ? CHIP_ALL : CHIP}>{target.holding === "mixed" ? "Any (mixed)" : ETF_HOLDINGS[target.holding]}</span>)
          ) : (
            <>
              {row(
                "Sectors",
                sectors.length ? (
                  sectors.map((k) => (
                    <span key={k.kind} className={CHIP}>
                      <KindMark kind={k.kind} className="size-3.5" />
                      {k.label}
                    </span>
                  ))
                ) : (
                  <span className={CHIP_ALL}>All sectors</span>
                ),
              )}
              {row(
                "NAICS",
                groups.length ? (
                  groups.map((g) => (
                    <span key={g.code} className={CHIP} title={g.name}>
                      <span aria-hidden className="size-2.5 shrink-0 rounded-xs" style={{ background: g.color }} />
                      <span className="tabular-nums font-medium">{g.code.replace("-", "–")}</span>
                      <span className="max-w-40 truncate">{g.name}</span>
                    </span>
                  ))
                ) : (
                  <span className={CHIP_ALL}>All NAICS groups</span>
                ),
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// A table of key lines (those of `groups`), first valued most: each moved a place up or down by its
// arrows, or dragged by its grip (the rows stay put while it is dragged, a line marking where it will
// go; dropped, it moves there); each with a way to avoid it (never bought: greyed out, and sent to
// the bottom) or take it back (to the bottom of those not avoided). The last of a group can't be
// avoided. Rows glide to their new places (FLIP).
function KeyLineTable({
  needs,
  groups,
  onChange,
  onAbout,
}: {
  needs: BuyNeeds;
  groups: LineGroup[];
  onChange: (needs: BuyNeeds) => void;
  onAbout: (line: KeyLine) => void;
}) {
  const lines = keyLinesOf(needs, groups);
  const active = lines.filter((l) => !l.avoided).map((l) => l.line.id);
  const avoid = needs.avoid ?? [];
  // (The card's order holds both tables' lines: this one's set, the other's kept.)
  const others = (needs.order ?? []).filter((id) => !lines.some((l) => l.line.id === id));
  const reorder = (mine: string[], change: Partial<BuyNeeds> = {}) =>
    onChange({ ...needs, ...change, order: [...mine, ...others] });
  const move = (id: string, to: number) => {
    const rest = active.filter((x) => x !== id);
    reorder([...rest.slice(0, to), id, ...rest.slice(to)]);
  };
  const toggleAvoid = (id: string) =>
    avoid.includes(id)
      ? reorder([...active, id], { avoid: avoid.filter((x) => x !== id) })
      : reorder(
          active.filter((x) => x !== id),
          { avoid: [...avoid, id] },
        );

  const [dragging, setDragging] = useState<string | null>(null);
  // Where a dragged row would go: before the row at this place among those not avoided (their
  // count: after the last).
  const [dropAt, setDropAt] = useState<number | null>(null);
  const endDrag = () => {
    setDragging(null);
    setDropAt(null);
  };
  // Each row's place before the last change, to glide it from there to its new one.
  const rows = useRef(new Map<string, HTMLLIElement>());
  const tops = useRef(new Map<string, number>());
  const key = lines.map((l) => `${l.line.id}${l.avoided ? "x" : ""}`).join(",");
  useLayoutEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    rows.current.forEach((el, id) => {
      // (Where it is laid out, not where a glide still under way has it.)
      el.getAnimations().forEach((a) => a.cancel());
      const top = el.getBoundingClientRect().top;
      const was = tops.current.get(id);
      tops.current.set(id, top);
      if (calm || was === undefined || was === top) return;
      el.animate([{ transform: `translateY(${was - top}px)` }, { transform: "none" }], {
        duration: 360,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      });
    });
  }, [key]);

  const arrow = `grid size-6 place-items-center rounded text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-30 ${FOCUS_RING}`;
  return (
    <div className="mt-2 rounded-xl border border-slate-200">
      <div className="flex items-center gap-3 border-b border-slate-100 px-3 py-2 text-xs font-medium text-slate-500">
        <span className="w-10" />
        <span className="flex-1">Key line</span>
        <span className="w-[8.5rem]" />
      </div>
      <ol className="divide-y divide-slate-100">
        {lines.map(({ line, avoided }, i) => {
          const name = lineName(line);
          const locked = !avoided && !canAvoid(needs, line);
          return (
            <li
              key={line.id}
              ref={(el) => {
                if (el) rows.current.set(line.id, el);
                else rows.current.delete(line.id);
              }}
              draggable={!avoided}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", line.id);
                setDragging(line.id);
              }}
              onDragOver={(e) => {
                if (!dragging || !active.includes(dragging)) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                // Over an avoided row: after the last of the others. Else before or after this
                // one, by which half the pointer is over.
                const box = e.currentTarget.getBoundingClientRect();
                const at = avoided ? active.length : e.clientY < box.top + box.height / 2 ? i : i + 1;
                if (at !== dropAt) setDropAt(at);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragging && dropAt !== null) {
                  const from = active.indexOf(dragging);
                  const to = from < dropAt ? dropAt - 1 : dropAt;
                  if (to !== from) move(dragging, to);
                }
                endDrag();
              }}
              onDragEnd={endDrag}
              className={`relative flex items-center gap-3 px-3 py-2 transition-[background-color,opacity] duration-300 first:rounded-t-xl last:rounded-b-xl ${
                avoided ? "bg-slate-50" : "bg-white"
              } ${dragging === line.id ? "opacity-40" : ""}`}
            >
              {/* Where the row dragged would go: a line on this row's top edge, or on the last's bottom. */}
              {dragging && !avoided && dropAt !== null && dropAt !== active.indexOf(dragging) && dropAt !== active.indexOf(dragging) + 1 && (dropAt === i || (dropAt === active.length && i === active.length - 1)) && (
                <span
                  aria-hidden
                  className={`pointer-events-none absolute inset-x-2 z-10 h-0.5 rounded-xs bg-slate-900 ${
                    dropAt === i ? "-top-px" : "-bottom-px"
                  }`}
                />
              )}
              {/* Its grip (dragged), and its place. */}
              <span className="flex w-10 items-center gap-1">
                {avoided ? (
                  <span className="w-5" />
                ) : (
                  <span aria-hidden className="grid h-6 w-5 cursor-grab place-items-center text-slate-300 hover:text-slate-600 active:cursor-grabbing">
                    <svg viewBox="0 0 10 16" className="h-3.5 w-2.5" fill="currentColor">
                      {[3, 8, 13].flatMap((y) => [<circle key={`a${y}`} cx="2.5" cy={y} r="1.3" />, <circle key={`b${y}`} cx="7.5" cy={y} r="1.3" />])}
                    </svg>
                  </span>
                )}
                <span className="w-4 text-right text-xs tabular-nums text-slate-500">{avoided ? "" : i + 1}</span>
              </span>
              <span className="flex min-w-0 flex-1 items-center gap-2.5">
                <KeyLineMark line={line} avoided={avoided} />
                <button
                  type="button"
                  data-view
                  onClick={() => onAbout(line)}
                  className={`rounded-sm text-left text-sm font-semibold transition-colors duration-300 ${FOCUS_RING} ${
                    avoided
                      ? "text-slate-400 line-through decoration-slate-300"
                      : "text-slate-900 underline decoration-transparent decoration-dotted underline-offset-4 hover:decoration-slate-400"
                  }`}
                >
                  {name}
                </button>
              </span>
              {/* A place up, a place down; then avoiding it. */}
              <span className="flex w-[8.5rem] items-center justify-end gap-0.5">
                {!avoided && (
                  <>
                    <button type="button" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => move(line.id, i - 1)} className={arrow}>
                      <svg aria-hidden viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M2.5 7.5 6 4l3.5 3.5" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${name} down`}
                      disabled={i === active.length - 1}
                      onClick={() => move(line.id, i + 1)}
                      className={arrow}
                    >
                      <svg aria-hidden viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M2.5 4.5 6 8l3.5-3.5" />
                      </svg>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  aria-pressed={avoided}
                  disabled={locked}
                  title={locked ? "At least one of this group must stay" : undefined}
                  onClick={() => toggleAvoid(line.id)}
                  className={`ml-1 ${REMOVE_BUTTON} text-xs ${avoided ? REMOVE_ARMED : ""} ${locked ? "opacity-40" : ""}`}
                >
                  <FadeText inline text={avoided ? "Avoided" : "Avoid"} />
                </button>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// A key line explained, in a pop-up: what it is, how it is worked out, and what its place and
// avoiding it do.
function KeyLineNotes({
  line,
  risk,
  target,
  onOpenRisk,
  onOpenTrend,
  onClose,
}: {
  line: KeyLine;
  risk: RiskMonitor;
  target: Target | undefined;
  onOpenRisk: () => void;
  onOpenTrend: () => void;
  onClose: () => void;
}) {
  const [leaving, setLeaving] = useState(false);
  const ok = useRef<HTMLButtonElement>(null);
  // (Closed, then, if asked, on to the risk monitor card.)
  const close = (then?: () => void) => {
    if (leaving) return;
    setLeaving(true);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(
      () => {
        onClose();
        then?.();
      },
      calm ? 0 : POPUP_OUT_MS,
    );
  };
  const b = (text: string) => <span className="font-semibold text-slate-900">{text}</span>;
  const name = lineName(line);
  const level = LEVEL_NAME[line.level]?.toLowerCase();
  return (
    <Popup label={name} leaving={leaving} onClose={() => close()} initialFocus={ok} className="w-full max-w-lg p-6">
      <p className={LABEL}>
        {line.group === "csa"
          ? "CSA rating · ETFs only"
          : isTrendGroup(line.group)
            ? `From the trend monitor · ${TREND_SOURCE[line.group]}`
            : `From the risk monitor · ${line.group}`}
      </p>
      <div className="mt-2 flex items-center gap-3">
        <KeyLineMark line={line} className="size-9" />
        <p className={SECTION_TITLE}>{name}</p>
      </div>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-600">
        {isTrendGroup(line.group) ? (
          <>
            <p>
              {b(`The ${TREND_SOURCE[line.group]}: ${lineMeans(line).toLowerCase()}.`)}{" "}
              Read from this deck&apos;s trend monitor, which looks at the {TREND_SOURCE[line.group]} over three terms,
              short, medium and long, and reports for each whether it rose, fell, or neither.
            </p>
            <p>
              {b("One line a term.")}{" "}Each stock or ETF is on three lines of this table: its short, medium and long
              term&apos;s. {b("Steady")}{" "}is neither a rise nor a fall. Of a term&apos;s three lines, at least one is
              never avoided, so something is left to buy.
            </p>
            <p>
              The terms and what counts as a rise or a fall are this deck&apos;s standards, set on its{" "}
              <button type="button" onClick={() => close(onOpenTrend)} className={`${LINK_TEXT} inline-flex items-center gap-1`}>
                <TrendMark className="size-3.5" />
                Trend monitor
              </button>
              .
            </p>
            {line.group === "dividendTrend" && <p>A stock or ETF that pays no dividend isn&apos;t on any dividend line.</p>}
          </>
        ) : line.group === "csa" ? (
          <>
            <p>
              {b(`ETFs rated ${CSA_LEVELS[line.level].name.toLowerCase()} risk: ${lineMeans(line).toLowerCase()} a year.`)}{" "}
              This is the risk rating fund companies print in every ETF&apos;s ETF Facts, set by the Canadian
              Securities Administrators&apos; method (National Instrument 81-102, Appendix F).
            </p>
            <p>
              {b("How it is worked out.")}{" "}The standard deviation of up to {RISK_YEARS} years of monthly returns,
              annualized, then placed in one of five bands: under 6%, 6–11%, 11–16%, 16–20%, and 20% or more. The same
              rating the Search page shows.
            </p>
            <p>
              {b("Where ours differs.")}{" "}A fund with under {RISK_YEARS} years of history is rated on what it has (at
              least {MIN_MONTHS / 12} years); the official method fills the gap with a reference index. Returns are price
              returns, without distributions. A fund too new to rate, or a stock, isn&apos;t on any CSA line.
            </p>
            <p>
              {b("Only while switched on.")}{" "}The CSA table counts only while it is on, and only for an ETF target. It
              ranks after the key lines above it.
            </p>
          </>
        ) : (
          <>
            <p>
              {b(`A ${level}-risk ${line.group}: ${LEVEL_MEANS[line.level].toLowerCase()}.`)}{" "}
              Read from this deck&apos;s risk monitor, which looks at the {line.group} over three terms, short,
              medium and long, and reports for each whether it stayed stable or fluctuated.
            </p>
            <p>
              {b("How it is worked out.")}{" "}Count the terms it fluctuated over: none is {b("low")}, one is {b("medium")},
              two or three is {b("high")}.
            </p>
            <TermsNow source={line.group as Source} risk={risk} target={target} onOpenRisk={() => close(onOpenRisk)} />
            {line.group === "dividend" && <p>A stock or ETF that pays no dividend isn&apos;t on any dividend line.</p>}
          </>
        )}
        <p>
          {b("Its place in the list.")}{" "}Lines higher up count for more: among what this card could buy, one on a higher
          line is bought first.
        </p>
        <p>
          {b("Avoided.")}{" "}Nothing on an avoided line is ever bought.
        </p>
      </div>
      <div className="mt-5 flex justify-end">
        <button ref={ok} type="button" onClick={() => close()} className={button("primary")}>
          Got it
        </button>
      </div>
    </Popup>
  );
}

// The three terms as the deck's risk monitor has them now, in a small table: what each looks at, and
// when it counts as stable. The price's: how long each is, and the range its swings (its volatility
// over the term) must stay in (for ETFs), or how much of the market's own swing it may swing (for
// stocks); shown for whichever the target is (no target: both). The dividend's: which payments each
// compares, and the change it must stay within.
function TermsNow({
  source,
  risk,
  target,
  onOpenRisk,
}: {
  source: Source;
  risk: RiskMonitor;
  target: Target | undefined;
  onOpenRisk: () => void;
}) {
  const pct = (n: number) => `${n > 0 ? "+" : "\u2212"}${Math.abs(n)}%`;
  const etfs = target?.kind !== "companies";
  const stocks = target?.kind !== "etfs";
  const head = `px-2.5 py-1.5 text-left ${LABEL}`;
  const cell = "px-2.5 py-2 align-top text-xs";
  return (
    <div>
      <p className="font-semibold text-slate-900">The terms, as set now</p>
      <div className="mt-1.5 overflow-hidden rounded-lg border border-slate-200">
        <table className="w-full">
          <thead className="bg-slate-50">
            <tr>
              <th className={head}>Term</th>
              <th className={head}>{source === "price" ? "Looks back" : "Compares"}</th>
              {source === "price" ? (
                <>
                  {etfs && <th className={head}>Stable{stocks ? " (ETFs)" : ""}</th>}
                  {stocks && <th className={head}>Stable{etfs ? " (stocks)" : ""}</th>}
                </>
              ) : (
                <th className={head}>Stable</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {TERMS.map((term) => {
              const m = risk[source][term];
              const f = figuresOf(m);
              const range = `${pct(f.steady.down)} to ${pct(f.steady.up)}`;
              return (
                <tr key={term}>
                  <th scope="row" className={`${cell} text-left font-semibold whitespace-nowrap text-slate-900`}>
                    {TERM_LABEL[term].replace(" term", "")}
                  </th>
                  <td className={`${cell} text-slate-600`}>
                    {source === "price" ? lengthText(term, m.days ?? TERM_DAYS[term].standard) : DIVIDEND_COMPARES[term]}
                  </td>
                  {source === "price" ? (
                    <>
                      {etfs && <td className={`${cell} whitespace-nowrap text-slate-600`}>{range}</td>}
                      {stocks && (
                        <td className={`${cell} text-slate-600`}>
                          Within {(m.market ?? MARKET_LINE.standard).toFixed(1)}× the market&apos;s swing
                        </td>
                      )}
                    </>
                  ) : (
                    <td className={`${cell} whitespace-nowrap text-slate-600`}>{range}</td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-1.5 text-xs text-slate-500">
        {source === "price"
          ? "Stable: its volatility over the term (the standard deviation of its returns, as the CSA measures a fund's) was within that; the narrower side counts. A steady climb or fall isn't volatility."
          : "Stable: the change stayed within that."}
      </p>
      {/* Where these standards are set, and a way there. */}
      <p className="mt-3">
        {`${source === "price" ? "The lengths and ranges" : "The ranges"} are this deck\u2019s standards, and can be adjusted on its `}
        <button type="button" onClick={onOpenRisk} className={`${LINK_TEXT} inline-flex items-center gap-1`}>
          <RiskMark className="size-3.5" />
          Risk monitor
        </button>
        .
      </p>
    </div>
  );
}
// A price term's length in words: its trading days, and about how long that is (a preset's name, if
// it is one).
function lengthText(term: Term, days: number) {
  const preset = TERM_PRESETS[term]?.find((p) => p.days === days)?.name;
  const about =
    preset ??
    (days % 252 === 0
      ? `${days / 252} ${days === 252 ? "year" : "years"}`
      : days >= 30
        ? `about ${Math.round(days / 21)} months`
        : days >= 15
          ? "about a month"
          : `about ${Math.round(days / 5)} ${Math.round(days / 5) === 1 ? "week" : "weeks"}`);
  return `${days.toLocaleString("en-CA")} trading days (${about})`;
}
// What a dividend's terms compare.
const DIVIDEND_COMPARES: Record<Term, string> = {
  short: "The latest payment against the one before",
  medium: "The last 12 months' payments against the 12 before",
  long: "The yearly growth over 5 years",
};

// What a target takes in, in words.
function targetText(t: Target) {
  if (t.kind === "etfs") return t.holding === "mixed" ? "Any ETF" : `ETFs that hold ${ETF_HOLDINGS[t.holding].toLowerCase()}`;
  const sectors = SECTOR_KINDS.filter((k) => t.kinds.includes(k.kind)).map((k) => k.label);
  const naics = t.sectors.length ? ` in ${t.sectors.length} NAICS ${t.sectors.length === 1 ? "group" : "groups"}` : "";
  return `${sectors.length ? `${sectors.join(", ")} stocks` : "Any stock"}${naics}`;
}

// An answer's line, and a pair of answers that can't both hold, boxed together with a word on how.
const ANSWER_ROW = "flex flex-wrap items-center gap-2 px-3 py-2.5 text-sm text-slate-600";
// (`linked`: its rows share their figures: a link on the line between them. `reset`: its way back
// to the standard, at the end of its heading.)
function AnswerGroup({
  title,
  linked = false,
  reset,
  info,
  children,
}: {
  title: string;
  linked?: boolean;
  reset?: React.ReactNode;
  info?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-4">
      <div className="flex min-h-6 flex-wrap items-center gap-x-2 text-xs">
        <span className={PANEL_TITLE}>{title}</span>
        {info && <InfoButton onClick={info} />}
        <span className="ml-auto">{reset}</span>
      </div>
      <div className="relative mt-1.5">
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">{children}</ul>
        {/* Linked: the link on the line between its two rows, under their tags. */}
        {linked && (
          <span
            aria-hidden
            className="pointer-events-none absolute left-[3.6rem] top-1/2 grid size-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-sm bg-white text-slate-500 ring-1 ring-slate-300"
          >
            <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M6.5 9.5 9.5 6.5M7 4.5l1.2-1.2a2.5 2.5 0 0 1 3.5 3.5L10.5 8M9 11.5l-1.2 1.2a2.5 2.5 0 0 1-3.5-3.5L5.5 8" />
            </svg>
          </span>
        )}
      </div>
    </div>
  );
}

type Asset = "etf" | "company";
const ASSETS = [
  { value: "etf", label: "ETF" },
  { value: "company", label: "Stock" },
] as const;
const RISK_MEASURES = [
  { value: "price", label: "Price" },
  { value: "dividend", label: "Dividend" },
] as const;
const RISK_TERMS = [
  { value: "short", label: "Short term" },
  { value: "medium", label: "Medium term" },
  { value: "long", label: "Long term" },
] as const;

// A section's way back to its standard: a small button, there only once it has been changed (it
// fades in and out, keeping its room so nothing shifts).
function ResetButton({ shown, onReset }: { shown: boolean; onReset: () => void }) {
  return (
    <button
      type="button"
      onClick={onReset}
      tabIndex={shown ? 0 : -1}
      aria-hidden={!shown}
      className={`${QUIET_BUTTON} ${
        shown ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
    >
      <svg aria-hidden viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 8a5 5 0 1 0 1.5-3.5M3 2.5v2.5h2.5" />
      </svg>
      Reset to standard
    </button>
  );
}

// A number that rolls as it changes: the old one slides out and the new one in, upward as it rises
// and downward as it falls, settling with the slightest overshoot, however it changes (its own
// buttons, another's sharing it, back to standard). With motion reduced, it simply changes.
function RollingValue({ value, text, className = "" }: { value: number; text: (n: number) => string; className?: string }) {
  const [prev, setPrev] = useState<{ value: number; dir: 1 | -1; id: number } | null>(null);
  const [dir, setDir] = useState<1 | -1>(1);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    const d = value > seen ? 1 : -1;
    setSeen(value);
    setDir(d);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      setPrev({ value: seen, dir: d, id: (prev?.id ?? 0) + 1 });
  }
  return (
    <span aria-live="polite" className={`relative overflow-hidden tabular-nums ${className}`}>
      {prev && (
        <span
          key={`out-${prev.id}`}
          aria-hidden
          className="figure-roll-out absolute inset-0 grid place-items-center"
          style={{ "--roll": `${-prev.dir * 100}%` } as React.CSSProperties}
          onAnimationEnd={() => setPrev((p) => (p?.id === prev.id ? null : p))}
        >
          {text(prev.value)}
        </span>
      )}
      <span
        key={`in-${value}`}
        className={`${prev ? "figure-roll-in" : ""} absolute inset-0 grid place-items-center`}
        style={{ "--roll": `${dir * 100}%` } as React.CSSProperties}
      >
        {text(value)}
      </span>
    </span>
  );
}

// A stepper's minus or plus mark.
function StepMark({ plus }: { plus: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 12 12" className="size-3 stroke-current" strokeWidth="1.8" strokeLinecap="round">
      <path d={plus ? "M2.5 6h7M6 2.5v7" : "M2.5 6h7"} />
    </svg>
  );
}

// A percentage that must stay positive (sign 1) or negative (sign -1), changed with a minus button
// on its left and a plus on its right, half a point a click, never past zero (nor beyond 99); its
// number rolls as it changes (RollingValue). Green when positive, red when negative.
const STEP = 0.5;
function SignedFigure({
  value,
  sign,
  label,
  onChange,
  range,
}: {
  value: number;
  sign: 1 | -1;
  label: string;
  onChange: (value: number) => void;
  // (Its own ends and step, in place of half a point up to 99; and with `big`, a bigger step on
  // either side, as the days stepper's week: to the end, where less is left.)
  range?: { min: number; max: number; step: number; big?: number };
}) {
  const step = range?.step ?? STEP;
  const min = range?.min ?? (sign > 0 ? STEP : -99);
  const max = range?.max ?? (sign > 0 ? 99 : -STEP);
  const go = (d: 1 | -1) => {
    const next = Math.round((value + d * step) * 10) / 10;
    if (next >= min && next <= max) onChange(next);
  };
  const shown = (n: number) => `${n > 0 ? `+${n}` : `\u2212${Math.abs(n)}`}%`;
  const big = (d: 1 | -1) =>
    range?.big ? (
      <button
        type="button"
        aria-label={`${d > 0 ? "Raise" : "Lower"} ${label} by ${range.big}`}
        onClick={() => onChange(Math.min(max, Math.max(min, Math.round((value + d * range.big!) * 10) / 10)))}
        disabled={d < 0 ? value <= min : value >= max}
        className={`${STEP_BUTTON} whitespace-nowrap bg-slate-50 px-2 text-[11px] font-semibold ${d < 0 ? "border-r" : "border-l"} border-slate-100`}
      >
        {d > 0 ? "+" : "\u2212"}
        {range.big}%
      </button>
    ) : null;
  return (
    <span role="group" aria-label={label} className={STEPPER}>
      {big(-1)}
      <button type="button" aria-label={`Lower ${label}`} onClick={() => go(-1)} disabled={value - step < min} className={`${STEP_BUTTON} w-8`}>
        <StepMark plus={false} />
      </button>
      <RollingValue
        value={value}
        text={shown}
        className={`h-8 w-14 border-x border-slate-100 text-xs font-semibold ${sign > 0 ? "text-emerald-700" : "text-red-700"}`}
      />
      <button type="button" aria-label={`Raise ${label}`} onClick={() => go(1)} disabled={value + step > max} className={`${STEP_BUTTON} w-8`}>
        <StepMark plus />
      </button>
      {big(1)}
    </span>
  );
}

// A company's stable line, as a multiple of the market's swing: a minus and a plus, a tenth a click,
// from half to three times; its number rolls as it changes.
function MarketFigure({ value, label, onChange }: { value: number; label: string; onChange: (value: number) => void }) {
  const go = (d: 1 | -1) => {
    const next = Math.round((value + d * MARKET_LINE.step) * 10) / 10;
    if (next >= MARKET_LINE.min && next <= MARKET_LINE.max) onChange(next);
  };
  return (
    <span role="group" aria-label={label} className={STEPPER}>
      <button type="button" aria-label={`Lower ${label}`} onClick={() => go(-1)} disabled={value <= MARKET_LINE.min} className={`${STEP_BUTTON} w-8`}>
        <StepMark plus={false} />
      </button>
      <RollingValue value={value} text={(n) => `${n.toFixed(1)}\u00d7`} className="h-8 w-14 border-x border-slate-100 text-xs font-semibold text-slate-900" />
      <button type="button" aria-label={`Raise ${label}`} onClick={() => go(1)} disabled={value >= MARKET_LINE.max} className={`${STEP_BUTTON} w-8`}>
        <StepMark plus />
      </button>
    </span>
  );
}

// A figure shown, not set (one that follows others, as the trend's stable range follows its rise and
// fall): in a plain box, signed and coloured as the steppers' are, rolling as it changes.
function ShownFigure({ value, sign }: { value: number; sign: 1 | -1 }) {
  return (
    <span className="inline-flex rounded-lg border border-dashed border-slate-200 bg-slate-50">
      <RollingValue
        value={value}
        text={(n) => `${n > 0 ? `+${n}` : `−${Math.abs(n)}`}%`}
        className={`h-8 w-14 text-xs font-semibold ${sign > 0 ? "text-emerald-700" : "text-red-700"}`}
      />
    </span>
  );
}

// A price term's length, in trading days: its buttons say what they do (a week less, a day less, a
// day more, a week more: a week is five trading days), kept within the term's bounds (TERM_DAYS).
// Its number rolls as it changes.
function DaysStepper({ term, value, onChange }: { term: Term; value: number; onChange: (days: number) => void }) {
  const { min, max } = TERM_DAYS[term];
  const go = (d: number) => onChange(Math.min(max, Math.max(min, value + d)));
  const step = (d: number) => {
    const week = Math.abs(d) === 5;
    const label = `${d > 0 ? "+" : "\u2212"}1 ${week ? "week" : "day"}`;
    const off = d < 0 ? value <= min : value >= max;
    return (
      <button
        key={d}
        type="button"
        aria-label={`${d > 0 ? "Add" : "Take off"} a ${week ? "week (5 trading days)" : "trading day"}`}
        onClick={() => go(d)}
        disabled={off}
        className={`${STEP_BUTTON} whitespace-nowrap px-2 text-[11px] font-semibold ${d < 0 ? "border-r" : "border-l"} border-slate-100 ${
          week ? "bg-slate-50" : ""
        }`}
      >
        {label}
      </button>
    );
  };
  return (
    <span role="group" aria-label={`${TERM_LABEL[term]}, in trading days`} className={STEPPER}>
      {step(-5)}
      {step(-1)}
      <RollingValue value={value} text={(n) => `${n.toLocaleString("en-CA")} trading days`} className="h-8 w-32 text-xs font-semibold text-slate-900" />
      {step(1)}
      {step(5)}
    </span>
  );
}

// A term's length from its presets (the standard first), in the site's own menu (FilterMenu, as
// the Search page's and the Sandbox's): the preset in use shown, or "Custom" once it is changed.
function PresetMenu({
  presets,
  current,
  onLoad,
}: {
  presets: { days: number; name: string }[];
  current: number | undefined;
  onLoad: (days: number) => void;
}) {
  const options = [
    ...presets.map((p, i) => ({
      value: String(p.days),
      label: `${p.name}${i === 0 ? " (standard)" : ""}`,
      hint: `${p.days.toLocaleString("en-CA")} trading days`,
      swatch: <PresetMark />,
    })),
    ...(presets.some((p) => p.days === current)
      ? []
      : [{ value: "custom", label: "Custom", hint: `${current?.toLocaleString("en-CA")} trading days`, swatch: <PresetMark /> }]),
  ];
  return (
    <FilterMenu
      label="Preset"
      value={presets.some((p) => p.days === current) ? String(current) : "custom"}
      options={options}
      onChange={(v) => v !== "custom" && onLoad(Number(v))}
    />
  );
}

// A preset's mark in the menu: a small calendar, in a round tile.
function PresetMark() {
  return (
    <span className="grid size-5 shrink-0 place-items-center rounded-sm bg-slate-100 text-slate-600">
      <svg aria-hidden viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
        <rect x="1.75" y="2.5" width="8.5" height="7.5" rx="1.5" />
        <path d="M1.75 5h8.5M4 1.5v2M8 1.5v2" />
      </svg>
    </span>
  );
}

// A section's "Default?": a question mark in a circle and the word, bringing up where its default
// (standard) comes from.
function InfoButton({ onClick, text = "Default" }: { onClick: () => void; text?: string }) {
  return (
    <button
      type="button"
      data-view
      onClick={onClick}
      className={`group ${QUIET_BUTTON}`}
    >
      <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        <circle cx="8" cy="8" r="6.25" />
        <path d="M6.3 6.3a1.8 1.8 0 1 1 2.5 1.65c-.5.22-.8.6-.8 1.15v.4" />
        <circle cx="8" cy="11.4" r="0.45" fill="currentColor" />
      </svg>
      <span className="underline decoration-slate-300 underline-offset-4 group-hover:decoration-slate-900">{text}</span>
    </button>
  );
}

type Section = "length" | "direction" | "movement";
const SECTION_TITLE_TEXT: Record<Section, string> = {
  length: "How long the term is",
  direction: "When it counts as a rise or a fall",
  movement: "When it counts as stable or fluctuating",
};

// Where a section's standard comes from, for the price or the dividend (each term's), in a
// pop-up. Industry conventions where there are some (moving averages, fact-sheet periods, the
// CSA's risk levels, the trailing-twelve-months yield); where there aren't, our own starting points,
// said so, with the reasoning.
function StandardNotes({
  section,
  measure,
  term,
  companies = false,
  onClose,
}: {
  section: Section;
  measure: "price" | "dividend";
  term: Term;
  companies?: boolean;
  onClose: () => void;
}) {
  const [leaving, setLeaving] = useState(false);
  const ok = useRef<HTMLButtonElement>(null);
  const close = () => {
    if (leaving) return;
    setLeaving(true);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(onClose, calm ? 0 : POPUP_OUT_MS);
  };
  const b = (text: string) => <span className="font-semibold text-slate-900">{text}</span>;
  const notes: Record<Section, React.ReactNode> = {
    // (The length: only the term it was opened from.)
    length: {
      price: {
        short: (
          <>
            <p>
              {b("20 trading days, about one calendar month.")}{" "}Markets are open about 21 days a month (some 252 a
              year), after weekends and holidays.
            </p>
            <p>
              Trends are usually read from moving averages of the closing price, and the {b("20-day")}{" "}is the standard
              short-term one: the line charting tools show by default, and the window behind Bollinger Bands. It is
              taught as the short-term measure in the CMT Association&apos;s technical analysis curriculum and in
              references such as StockCharts&apos; ChartSchool and Investopedia.
            </p>
          </>
        ),
        medium: (
          <>
            <p>
              {b("252 trading days, one year.")}{" "}The one-year return is the headline figure on every fund fact sheet and
              in Canada&apos;s ETF Facts, and the span of a stock&apos;s 52-week high and low, so the medium term here
              lines up with what investors already read.
            </p>
            <p>The presets, shorter views of the same trend:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                {b("6 months (126 days):")}{" "}the half-year, the usual window for momentum (how a fund has done
                lately).
              </li>
              <li>
                {b("50-day moving average:")}{" "}the standard medium-term trend line on charts, about 2½ months.
              </li>
            </ul>
          </>
        ),
        long: (
          <>
            <p>
              {b("1,260 trading days, five years.")}{" "}Fund fact sheets and ETF Facts report returns over 1, 3, 5 and 10
              years; five is the usual long view, long enough to cover a full market cycle.
            </p>
            <p>The presets:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                {b("10 years:")}{" "}the period the CSA&apos;s risk classification measures a fund over (the risk level in its
                ETF Facts).
              </li>
              <li>
                {b("3 years:")}{" "}the shortest history a fund is rated on, by the CSA and by fund-rating services such as
                Morningstar.
              </li>
              <li>
                {b("200-day moving average:")}{" "}the classic long-term trend line on charts, about 10 months; a price above
                it is commonly read as a long-term uptrend.
              </li>
            </ul>
          </>
        ),
      },
      dividend: {
        short: (
          <>
            <p>
              {b("Period-over-period: the latest distribution against the one before.")}{" "}A dividend is raised or cut
              one payment at a time, and that is how a change is announced.
            </p>
            <p>
              Dividends are paid on a fixed schedule (monthly, quarterly or yearly), so this term follows the payments
              themselves and can&apos;t be changed.
            </p>
          </>
        ),
        medium: (
          <>
            <p>
              {b("Trailing twelve months (TTM), against the twelve before.")}{" "}The standard base for a dividend yield, and
              what the Search page shows; it evens out funds that pay monthly, quarterly or yearly.
            </p>
            <p>It follows the payment schedule, so it can&apos;t be changed.</p>
          </>
        ),
        long: (
          <>
            <p>
              {b("5-year dividend growth (CAGR).")}{" "}The compound annual growth rate of the yearly payout over five
              years: the span fund screeners and dividend-growth indexes quote, long enough to see past a single raise or
              cut.
            </p>
            <p>It follows the standard, so it can&apos;t be changed.</p>
          </>
        ),
      },
    }[measure][term],
    // (Direction and movement: only the term it was opened from, too.)
    direction: {
      price: {
        short: (
          <>
            <p>
              {b("±2% over the short term.")}{" "}There is no industry rule for when a change counts as a rise or a fall;
              this is our starting point, set against how much prices normally move, so ordinary noise isn&apos;t
              called a trend.
            </p>
            <p>
              A medium-risk fund (11% to 16% yearly volatility, the CSA&apos;s medium level) moves about 3% to 5% in a
              typical month; a change under half of that is within the noise.
            </p>
          </>
        ),
        medium: (
          <>
            <p>
              {b("±5% over the medium term.")}{" "}Our starting point: about half of a typical year&apos;s swing for a fund
              at the CSA&apos;s low-to-medium level (11% yearly volatility), so a move smaller than that isn&apos;t called
              a trend.
            </p>
          </>
        ),
        long: (
          <>
            <p>
              {b("±3% a year over the long term.")}{" "}Our starting point: around inflation (the Bank of Canada aims for
              2%) and a little more. A fund gaining less than that a year, over five years, has barely grown in real
              terms.
            </p>
          </>
        ),
      },
      dividend: {
        short: (
          <p>
            {b("±2% between two payments.")}{" "}The Bank of Canada&apos;s 2% inflation target: a payment that changed less
            than that has held about level in real terms. (Small moves in a fund&apos;s payments are often rounding or
            currency, not a decision.)
          </p>
        ),
        medium: (
          <p>
            {b("±2% over twelve months.")}{" "}The same 2% inflation target: a year&apos;s payments that changed less than
            that kept pace, no more.
          </p>
        ),
        long: (
          <p>
            {b("±1% a year over five years.")}{" "}Small each year, but over five it adds up to a clear change (about 5%).
          </p>
        ),
      },
    }[measure][term],
    movement: {
      price: {
        short: (
          <>
            <p>
              {b("±3% over the short term.")}{" "}From the CSA&apos;s risk classification, which every ETF&apos;s risk
              level in its ETF Facts follows: it rates a fund by its yearly volatility, and up to 11% is its low or
              low-to-medium level. We take that as the line between stable and fluctuating.
            </p>
            <p>
              Volatility grows with the square root of time, so 11% a year is about 3% over 20 trading days
              (11% × √(20 ÷ 252)).
            </p>
          </>
        ),
        medium: (
          <p>
            {b("±11% over the medium term.")}{" "}The CSA&apos;s low-to-medium ceiling itself: 11% yearly volatility, over
            one year. A fund whose volatility over a year was within it swung no more than a low-to-medium fund normally does.
          </p>
        ),
        long: (
          <>
            <p>
              {b("±25% over the long term.")}{" "}The CSA&apos;s low-to-medium ceiling, 11% a year, carried to five years:
              volatility grows with the square root of time, so 11% × √5, about 25%.
            </p>
          </>
        ),
      },
      dividend: {
        short: (
          <p>
            {b("±2% between two payments.")}{" "}Our starting point, the same as its rise and fall: with only two payments,
            a move past it is a real change either way.
          </p>
        ),
        medium: (
          <p>
            {b("±5% over twelve months.")}{" "}Our starting point: a little wider than its rise and fall, as a fund paying
            monthly varies a little from payment to payment; it counts as fluctuating only when that wobble is larger
            than a real change would be.
          </p>
        ),
        long: (
          <p>
            {b("±10% over five years.")}{" "}Our starting point, wider again for the longer span, on the same reasoning.
          </p>
        ),
      },
    }[measure][term],
  };
  return (
    <Popup label={SECTION_TITLE_TEXT[section]} leaving={leaving} onClose={close} initialFocus={ok} className="w-full max-w-lg p-6">
      <p className={LABEL}>
        {measure === "price" ? "Price" : "Dividend"} · how we set the standard
      </p>
      <p className={`mt-1 ${SECTION_TITLE}`}>
        {section === "length" ? `How long the ${TERM_LABEL[term].toLowerCase()} is` : SECTION_TITLE_TEXT[section]}
      </p>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-600">
        {section === "movement" && companies && measure === "price" ? (
          <>
            <p>
              {b("Against the market, for stocks.")}{" "}There is no regulator&apos;s standard for single stocks,
              and they swing far more than funds: a large, established company typically 20% to 35% a year, against 10%
              to 16% for a broad index ETF. Held to the CSA&apos;s fund line, almost every stock would fluctuate.
            </p>
            <p>
              So a company is measured against the market itself: the S&amp;P/TSX Composite&apos;s own swing over the
              same term. At {b("1.0×")}, it is stable while it swings no more than the market does, and fluctuating
              once it swings more. The same idea as {b("beta")}, the usual way to compare a stock&apos;s risk with the
              market&apos;s; it adjusts by itself as markets calm or turn rough.
            </p>
          </>
        ) : (
          notes[section]
        )}
        {section !== "length" && measure === "price" && !(section === "movement" && companies) && (
          <p>
            {b("Changing the length carries it.")}{" "}
            {section === "direction"
              ? "Up to a year, a change is a total, so it grows with the length; over a year, it is counted a year on average, so it stays."
              : "Volatility grows with the square root of time, so the range is scaled by that."}
          </p>
        )}
      </div>
      <div className="mt-5 flex justify-end">
        <button ref={ok} type="button" onClick={close} className={button("primary")}>
          Got it
        </button>
      </div>
    </Popup>
  );
}

const TERM_LABEL: Record<Term, string> = { short: "Short term", medium: "Medium term", long: "Long term" };
// A dividend's terms, by their usual names (each fixed: dividends follow their payment schedule).
const DIVIDEND_TERM: Record<Term, string> = {
  short: "Period-over-period (latest distribution)",
  medium: "Trailing twelve months (TTM)",
  long: "5-year dividend growth (CAGR)",
};
// An answer: a tag, its icon in a round badge, then its name. Rise in green and fall in red; stable
// and fluctuate the same, in black and white. Each icon on a 16-point grid: a rising line with its
// arrowhead, a falling one, a smooth wave, a balance scale.
type AnswerWord = "Rise" | "Fall" | "Fluctuate" | "Stable";
const LEVEL_ICON = (
  <>
    <path d="M4 8h8" />
    <circle cx="3" cy="8" r="1.25" fill="currentColor" stroke="none" />
    <circle cx="13" cy="8" r="1.25" fill="currentColor" stroke="none" />
  </>
);
const ANSWER_LOOK: Record<AnswerWord, { tag: string; badge: string; icon: React.ReactNode }> = {
  Rise: {
    tag: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    badge: "bg-emerald-600 text-white",
    icon: (
      <>
        {/* Four bars stepping up under a zigzag arrow climbing across them, its head at the top
            right (a gap between the bars and the arrow). */}
        <g fill="currentColor" stroke="none">
          <rect x="1.75" y="10.4" width="2.25" height="4.35" rx="0.4" />
          <rect x="5" y="9.7" width="2.25" height="5.05" rx="0.4" />
          <rect x="8.25" y="9.1" width="2.25" height="5.65" rx="0.4" />
          <rect x="11.5" y="7.6" width="2.25" height="7.15" rx="0.4" />
          <path d="M15.4 2.3 13.85 6.1 11.4 3.1Z" />
        </g>
        <path d="M1.4 8.9 5.6 6.2l2.5 1.7 4.7-3.75" strokeWidth="1.7" />
      </>
    ),
  },
  Fall: {
    tag: "bg-red-50 text-red-800 ring-red-200",
    badge: "bg-red-600 text-white",
    icon: (
      <>
        {/* Four bars stepping down under a zigzag arrow falling across them, its head at the bottom
            right (a gap between the bars and the arrow). */}
        <g fill="currentColor" stroke="none">
          <rect x="1.75" y="6.6" width="2.25" height="8.15" rx="0.4" />
          <rect x="5" y="8" width="2.25" height="6.75" rx="0.4" />
          <rect x="8.25" y="8.7" width="2.25" height="6.05" rx="0.4" />
          <rect x="11.5" y="12.2" width="2.25" height="2.55" rx="0.4" />
          <path d="M15.4 10.1 11.5 9.45 14.15 6.45Z" />
        </g>
        <path d="M1.4 2.6 5.6 5.95l2.5-1.55 4.6 3.75" strokeWidth="1.7" />
      </>
    ),
  },
  Fluctuate: {
    tag: "bg-slate-50 text-slate-900 ring-slate-300",
    badge: "bg-slate-900 text-white",
    icon: <path d="M1.75 8c1.1-3.4 2.4-3.4 3.5 0s2.4 3.4 3.5 0 2.4-3.4 3.5 0 1.3 1.7 2 1.7" />,
  },
  Stable: {
    tag: "bg-slate-50 text-slate-900 ring-slate-300",
    badge: "bg-slate-900 text-white",
    icon: (
      <>
        {/* A balance scale: post and base, a level beam, a pan hung from each end. */}
        <path d="M8 2.75v10M5.25 13.25h5.5M2.75 4.5h10.5" />
        <path d="M2.75 4.5 1.25 8.75M2.75 4.5l1.5 4.25M13.25 4.5l-1.5 4.25M13.25 4.5l1.5 4.25" strokeWidth="1.3" />
        <path d="M1 8.75h3.5a1.75 1.6 0 0 1-3.5 0ZM11.5 8.75H15a1.75 1.6 0 0 1-3.5 0Z" fill="currentColor" strokeWidth="1" />
      </>
    ),
  },
};
// (`level`: stable as a level line held at both ends, not the balance scale: in the risk monitor's
// movement, beside fluctuating.)
function Answer({ word, level = false }: { word: AnswerWord; level?: boolean }) {
  const look = level ? { ...ANSWER_LOOK[word], icon: LEVEL_ICON } : ANSWER_LOOK[word];
  const badge = (
    <span className={`grid size-[18px] shrink-0 place-items-center rounded-sm ${look.badge}`}>
      <svg aria-hidden viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        {look.icon}
      </svg>
    </span>
  );
  return (
    <span className={`inline-flex w-[5.75rem] shrink-0 items-center gap-1.5 rounded-md py-0.5 pl-0.5 pr-2.5 text-[11px] font-semibold ring-1 ring-inset ${look.tag}`}>
      {badge}
      {word}
    </span>
  );
}
// A risk monitor's mark: a jagged line, swinging up and down, drawn in as its card appears and again
// as it is pointed at (.mark-draw).
function RiskMark({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path className="mark-draw" pathLength={1} d="M2 13h3l2.5-7 4 13 3-9 2 5H22" />
    </svg>
  );
}

// A trend monitor's mark: a line rising across, drawn in, then its arrowhead pops on (.mark-draw,
// .mark-pop), as its card appears and again as it is pointed at.
function TrendMark({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path className="mark-draw" pathLength={1} d="M3 17l6-6 4 4 8-8" />
      <path className="mark-pop" d="M15 7h6v6" />
    </svg>
  );
}

// A target's mark: a bullseye, two rings round a dot. The rings open out one after the other and the
// dot lands in the middle, as its card appears and again as it is pointed at (.mark-ring,
// .mark-pop).
function TargetMark({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2">
      <circle className="mark-ring" style={{ "--i": 1 } as React.CSSProperties} cx="12" cy="12" r="9" />
      <circle className="mark-ring" style={{ "--i": 0 } as React.CSSProperties} cx="12" cy="12" r="5" />
      <circle className="mark-pop" cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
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
