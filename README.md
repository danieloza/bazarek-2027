# Bazarek 2.0 and the CFD Trading Simulator

Two web apps in one codebase, built around the same market data and accounts: a year-long stock-picking game for online communities and a CFD simulator that runs on virtual funds.

| | Open in guest mode | What you get |
| --- | --- | --- |
| **CFD Trading Simulator** | [Launch Simulator](https://bazarek-cfd.danieloza.workers.dev/en?demo=true#cfd) | $10,000 in virtual funds, live charts, one-click long and short |
| **Bazarek 2.0** | [Live Demo](https://bazarek-cfd.danieloza.workers.dev/en?demo=true) | quotes, a 3D market atlas, a heatmap, a lineup builder and a sample ranking |

No sign-up, no Discord, no real money. The whole interface works in English and Polish.

> This is an independent redesign concept. It is not affiliated with the author of the [original Bazarek Finansowy](https://bazarekfinansowy.pl/). Virtual funds only, and nothing here is investment advice.

Polish documentation: [README.pl.md](README.pl.md), [game rules and server](docs/cfd-liga.md).

## Bazarek 2.0

Players pick four companies for the year, add a wild card and join a crew. The average of the ten best players decides how each crew ranks.

- **Company search.** More than 31,000 listed companies from 43 countries and 590 cryptocurrencies, filtered by country and industry. The catalog is searched in the browser ([`src/search.ts`](src/search.ts)).
- **Atlas.** A globe and a flat map drawn with `d3-geo`, plus a heatmap of the most popular picks ([`src/components/ui/AtlasMap.tsx`](src/components/ui/AtlasMap.tsx)).
- **Player card.** A PNG drawn on a canvas, ready to download or share ([`src/cardImage.ts`](src/cardImage.ts)).
- **Opening scene.** Hand-written WebGL2, no 3D engine ([`src/components/ui/drift.js`](src/components/ui/drift.js)).

The 2027 season does not take place, so the regular site has no results or prizes. Guest mode shows a sample season in which every player, crew and result is made up, and it says so.

## CFD Trading Simulator

Everyone starts a monthly round with $10,000 in virtual funds. A position can be long or short, with leverage up to ×100, a stop loss, a take profit and a trailing stop. An account can never go below zero.

- **Instruments.** 260 cryptocurrencies, 463 stocks from New York, Warsaw, Frankfurt, Paris, Amsterdam, Milan, Madrid and Hong Kong, including four contracts traded around the clock, 68 indices and index funds, 14 commodities and 32 currency pairs.
- **Chart.** Drawn from scratch: indicators, drawing tools, price alerts and orders placed straight on the chart.
- **Other players.** A click on a nickname in the ranking or in the chat shows that player's account: free funds, exposure, distance to a margin call, open positions at live prices and the results of this round. Stop losses, take profits and pending orders stay private.
- **Practice.** Real price history replayed candle by candle on a separate account, useful when a market is closed.

### How a trade is settled

1. [`src/cfd/ledger.ts`](src/cfd/ledger.ts) holds every money rule: spread, overnight cost, margin call, partial close, stops. It has no network or UI code, so the browser and the server run the same file.
2. For signed-in players, the server decides. The browser sends an intent, never a price or a result.
3. The server fills most orders at the first price formed after the click. A 15-minute delay on Warsaw quotes gives nobody an edge ([`src/cfd/deal.ts`](src/cfd/deal.ts)).
4. When a price moves through a stop between two samples, the ledger replays the candles in order and settles at the first level that was hit.

### Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React interface] --> Engine[Game engine]
    Engine --> Ledger[ledger.ts]
  end
  subgraph Cloudflare
    Worker[Worker and static files] --> Game[(Durable Object: game<br/>SQLite)]
    Worker --> Chat[(Durable Object: chat<br/>SQLite, WebSocket)]
    Game --> Rules[ledger.ts]
  end
  Proxy[Vercel Function:<br/>quote proxy]
  Kraken[Kraken] -->|WebSocket| Engine
  Kraken --> Game
  Proxy --> Engine
  Proxy --> Game
  Yahoo[Yahoo Finance] --> Proxy
  Hyperliquid[Hyperliquid] --> Proxy
  Engine <-->|signed-in players only| Worker
```

The whole game lives in one Durable Object with SQLite. That gives it one clock and one queue of commands, so two orders sent at the same moment can't spend the same funds. The trade-off is a ceiling on throughput: this design fits one community, and a larger audience would need rounds split across objects.

### Market data

| Data | Source | Delay |
| --- | --- | --- |
| Crypto | Kraken | live |
| Commodities and 4 index contracts, including US100 | Hyperliquid perpetual contracts | live |
| US stocks and indices, foreign companies listed in New York, currency pairs | Yahoo Finance | live |
| European and Hong Kong stocks and indices | Yahoo Finance | 15 to 20 minutes |
| Company financials in the AI analysis panel (278 companies from 29 countries) | SEC EDGAR filings | checked every 6 hours |

The source is in the tooltip on the instrument's name, and a delayed price or a closed market is labelled under it. When a source stops responding, trading pauses. It never fills the gap with an invented price. Yahoo Finance is an unofficial source, so a commercial product would need a licensed feed.

### Accounts and security

- Sign-in through Discord, Twitch, Kick or YouTube (X is built but switched off, because its API is paid), with `state` and PKCE where the platform supports it. No passwords are stored.
- The session cookie is `__Host-`, `HttpOnly` and `SameSite=Lax`. Every write checks the `Origin` header.
- Each player is limited to 60 open positions and orders and 40 commands a minute.
- The game and chat databases are pinned to the EU jurisdiction.

## Guest Mode

`?demo=true` opens the real app with the real engine, not a mock-up. The parameter grants nothing. It only takes access away ([`src/demo.ts`](src/demo.ts)).

| Question | Answer |
| --- | --- |
| Where does a guest account live? | In `sessionStorage`, so each browser tab is a separate guest. |
| Can a guest reach other players? | No. In guest mode the page never calls the game server: no accounts, no ranking, no chat, no admin tools. |
| What happens to an existing session? | It stays untouched. Leaving guest mode brings the signed-in player back. |
| When does it expire? | When the tab closes, or after 24 hours. **Reset Demo** clears it at once. |
| Who are the rivals? | Generated players and crews, labeled as simulated. Market prices are real. |
| What if the market is closed? | Crypto trades around the clock, and Practice replays real history under its own label. |
| What does it cost to run? | No server state per guest. A visit only loads static files and shared quotes. |

Links that stay stable:

```text
/en?demo=true#cfd             simulator, English, with an English link preview
/en?demo=true                 Bazarek, English
/?demo=true&lang=en#cfd       simulator, English
/?demo=true&lang=pl#cfd       simulator, Polish
/?demo=true&lang=pl           Bazarek, Polish
```

## Languages

Polish texts in the code are the keys, and [`src/lang/en.ts`](src/lang/en.ts) is the English dictionary. The address decides first, then the saved choice, then the browser. Switching keeps the current screen and never changes a value: the language only formats numbers, dates and currencies. `node scripts/teksty.mjs` lists missing and unused translations, and a test fails when either appears. A new language is one more dictionary file and one entry in [`src/lang/index.ts`](src/lang/index.ts).

## Stack

React 19, TypeScript, Vite 7, Tailwind CSS 4, WebGL2, `d3-geo`, Cloudflare Workers, Durable Objects with SQLite, WebSocket, Vercel Functions, Playwright.

## Run it locally

Node.js 22.12+ or 24.

```bash
npm ci
npm run dev        # http://127.0.0.1:5277/?demo=true&lang=en#cfd
npx tsc --noEmit
npm test           # Chrome on desktop and phone sizes, plus WebKit
```

Tests replace the exchanges with a local stand-in and set the clock, so results don't depend on the market. [`tests/gosc.spec.ts`](tests/gosc.spec.ts) covers guest mode, including isolation between two guests, and [`tests/jezyk.spec.ts`](tests/jezyk.spec.ts) covers both languages.
