import type { Metadata } from "next";
import Prompt from "@/components/Prompt";
import StrategyBuilder from "@/components/StrategyBuilder";
import { getCurrentUser } from "@/lib/session";
import Page from "@/components/Page";
import { CARD, PAGE_TITLE } from "@/lib/ui";

export const metadata: Metadata = { title: "Strategies" };

// Strategies: each strategy a deck, made and designed here (its name, colour and card design). What
// its cards do is being rebuilt. Signed out: a login prompt, and the ETF sample to look through.
export default async function StrategyPage() {
  const user = await getCurrentUser();
  return (
    <Page width="2xl">
      <div className={`rise-in ${CARD}`}>
        <h1 className={PAGE_TITLE}>Strategies</h1>
        <p className="mt-2 max-w-2xl text-slate-600">
          Each strategy is a deck, and each of its rules is a card that decides when to buy or sell.
        </p>
        {!user && (
          <div className="mt-4 max-w-xl">
            <Prompt text="Log in to make your own strategies." href="/login?next=/strategy" action="Log in" />
          </div>
        )}
      </div>
      <StrategyBuilder preview={!user} />
    </Page>
  );
}
