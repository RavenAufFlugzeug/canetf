import Link from "next/link";
import HomeHeroArt from "@/components/HomeHeroArt";
import { BreakdownArt, SandboxArt, SearchArt, StrategyCardsArt, WatchArt } from "@/components/HomeToolArt";
import MapMark from "@/components/MapMark";
import SandboxMark from "@/components/SandboxMark";
import SearchMark from "@/components/SearchMark";
import StrategyMark from "@/components/StrategyMark";
import WatchMark from "@/components/WatchMark";
import { button, CARD_COMPACT, field, FOCUS_RING, LABEL_SHAPE } from "@/lib/ui";

export default function Home() {
  // The site's tools, one tile each: its picture, then its mark, name and a line on what it
  // does. The Sandbox's is wide.
  const tools = [
    {
      title: "Sandbox",
      text: "Trade a mystery set day by day on real prices, then see how you did.",
      href: "/sandbox",
      icon: <SandboxMark className="size-6" />,
      art: <SandboxArt />,
      span: "lg:col-span-4",
    },
    {
      title: "Strategies",
      text: "Build your rules as a deck of cards.",
      href: "/strategy",
      icon: <StrategyMark className="h-6 w-[34px]" />,
      art: <StrategyCardsArt />,
      span: "lg:col-span-2",
    },
    {
      title: "Search",
      text: "Any Canadian ETF or company: prices, key figures, risk.",
      href: "/search",
      icon: <SearchMark className="size-6" />,
      art: <SearchArt />,
      span: "lg:col-span-2",
    },
    {
      title: "Holdings Map",
      text: "Follow a fund down to the companies it really owns.",
      href: "/map",
      icon: <MapMark className="size-6" />,
      art: <BreakdownArt />,
      span: "lg:col-span-2",
    },
    {
      title: "Watch List",
      text: "Your favourites, at a glance.",
      href: "/watchlist",
      icon: <WatchMark id="watch-mark-home" className="size-6" />,
      art: <WatchArt />,
      span: "sm:col-span-2 lg:col-span-2",
    },
  ];

  return (
    <main className="flex-1 bg-surface">
      {/* Hero: the pitch and a search box, beside the box with its cards. */}
      <section className="mx-auto grid max-w-6xl items-center gap-6 px-6 pt-10 pb-16 sm:pt-16 lg:grid-cols-[1.15fr_1fr] lg:pt-20 lg:pb-24">
        <div className="text-center lg:text-left">
          {/* In the logo's deep cardboard brown, and the word "box" in its cardboard (text-kraft-deep and
              text-kraft, globals.css). */}
          <p className={`rise-in ${LABEL_SHAPE} text-kraft-deep`} style={{ animationDelay: "50ms" }}>
            Canadian ETFs &amp; stocks
          </p>
          <h1
            className="rise-in mt-4 text-5xl font-bold tracking-tight text-ink sm:text-6xl lg:text-7xl"
            style={{ animationDelay: "100ms" }}
          >
            Think inside
            <br />
            the <span className="text-kraft">box</span>.
          </h1>
          <p
            className="rise-in mx-auto mt-6 max-w-lg text-lg text-ink-muted sm:text-xl lg:mx-0"
            style={{ animationDelay: "200ms" }}
          >
            See what every fund really holds, write your own rules, and test them on real markets before you
            put real money in.
          </p>

          {/* Straight to a ticker on the Search page. */}
          <form
            action="/search"
            className="rise-in mx-auto mt-8 flex max-w-md gap-2 lg:mx-0"
            style={{ animationDelay: "300ms" }}
          >
            <span className="relative min-w-0 flex-1">
              <SearchMark className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-ink-faint" />
              <input
                name="symbol"
                aria-label="Ticker"
                placeholder="Try XEQT.TO"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                required
                className={`${field("lg")} w-full pl-10`}
              />
            </span>
            <button type="submit" className={button("primary", "lg")}>
              Search
            </button>
          </form>
        </div>

        <div className="rise-in" style={{ animationDelay: "250ms" }}>
          <HomeHeroArt />
        </div>
      </section>

      {/* The tools, in tiles of two sizes. */}
      <section className="bg-surface-sunken px-6 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-center text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Everything in one box
          </h2>
          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-6">
            {tools.map((tool, i) => (
              <Link
                key={tool.title}
                href={tool.href}
                className={`rise-in group flex min-w-0 flex-col justify-between gap-6 ${CARD_COMPACT} text-ink transition duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-line-strong/50 ${FOCUS_RING} ${tool.span}`}
                style={{ animationDelay: `${150 + i * 80}ms` }}
              >
                {tool.art}
                <div className="flex items-start gap-4">
                  {/* The badge turns over when the tile is pointed at; --mark-paper follows
                      its background, so the parts of a mark drawn in the background colour
                      turn with it. */}
                  <span
                    className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-ink-strong transition [--mark-paper:var(--theme-surface-muted)] group-hover:bg-inverse group-hover:text-on-inverse group-hover:[--mark-paper:var(--theme-ink)]"
                  >
                    {tool.icon}
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold">{tool.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-ink-muted">
                      {tool.text}
                    </p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

    </main>
  );
}
