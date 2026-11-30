import type { Metadata } from "next";
import StrategyBuilder from "@/components/StrategyBuilder";
import Page from "@/components/Page";
import { CARD, PAGE_TITLE } from "@/lib/ui";

export const metadata: Metadata = { title: "Strategies" };

// Strategies: each strategy a deck, made and designed here (its name, colour and card design). What
// its cards do is being rebuilt.
export default function StrategyPage() {
  return (
    <Page width="2xl">
      <div className={`rise-in ${CARD}`}>
        <h1 className={PAGE_TITLE}>Strategies</h1>
        <p className="mt-2 max-w-2xl text-slate-600">
          Each strategy is a deck, and each of its rules is a card that decides when to buy or sell.
        </p>
      </div>
      <StrategyBuilder />
    </Page>
  );
}
