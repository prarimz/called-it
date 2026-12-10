# Called It

Write what you think happens next. Called It turns that belief into a basket of real assets (stocks, crypto, gold), tracks it on live prices, and lets others back your call.

**Live:** https://called-it.starboydotsolutions.workers.dev

## What it does

- **Write a call:** a plain-language belief like "AI spending keeps climbing for the next year". If it could go several ways, the app asks one short question first.
- **Get a basket:** an AI model picks holdings from a fixed allowlist. A rules engine written as plain code checks every basket: no holding over 35%, and a cash reserve set by your risk level.
- **Track it:** values update on live prices (Pyth, falling back to Jupiter), compared with the S&P 500 since the day you called it.
- **What if:** back-test any basket on real daily prices over 1M to 1Y.
- **Share:** each call gets a link with a preview card for X and messaging apps.
- **Back other people's calls:** follow makers, copy a call with one tap, and makers earn a share of what backers put in.
- **Accounts:** sign in with Google or email. Each user gets a Solana account. Deposits of USDC show up live. Calls run on practice money for now.

## Stack

| Part | Tech |
| --- | --- |
| App | Expo + React Native + Expo Router (web, iOS, Android) |
| API | Hono on Cloudflare Workers, KV for saved calls and caches |
| AI | Anthropic API, structured outputs, web search for check-ins |
| Auth | Privy (email + Google), embedded Solana accounts |
| Prices | Pyth, Jupiter (live quotes and daily history) |
| Chain | Solana JSON-RPC for USDC balances |

## Layout

```
apps/
  mobile/     Expo app (screens in src/app, components, state)
  api/        Hono API; serves the web build as static assets on Workers
packages/
  shared/     Types, asset allowlist and the rules engine, used by both
```

## Run it locally

Needs Node 20+ and pnpm 9.

```bash
pnpm install
cp apps/api/.env.example apps/api/.env   # fill in the keys
pnpm api                                  # API on http://localhost:3001
pnpm web                                  # app on http://localhost:8081
```

No AI key? Start the app with `EXPO_PUBLIC_USE_MOCK_AI=1 pnpm web` to use a local mock and still click through every screen.

Sample content (trending calls, top callers, believe %, backers, agent events) shows only when `EXPO_PUBLIC_DEMO_CONTENT=1`. Unset, it follows `EXPO_PUBLIC_DEMO_AUTH` on web and is on for native.

## Deploy

```bash
npx wrangler login
npx wrangler secret put ANTHROPIC_API_KEY   # from apps/api
npx wrangler secret put PRIVY_APP_SECRET
pnpm run deploy                             # builds the web app and deploys the Worker
```

Set your own KV namespace ids, `PRIVY_APP_ID` and `ALLOWED_ORIGINS` in `apps/api/wrangler.jsonc` first.

## Design preview

A static build for the team, phone layout on every screen size, sample data and mock sign-in (no API):

```bash
cd apps/mobile
EXPO_PUBLIC_DEMO_AUTH=1 EXPO_PUBLIC_DEMO_CONTENT=1 EXPO_PUBLIC_USE_MOCK_AI=1 EXPO_PUBLIC_PHONE_ONLY=1 npx expo export --platform web
```

Then deploy `apps/mobile/dist` as Workers static assets (SPA fallback), separate from the `called-it` Worker.

## Safety rails

- The model can only choose from the allowlist in `packages/shared/src/assets.ts`. The rules engine rejects anything else.
- `POST /api/takes` is rate-limited per IP and per day, so the public API can't run up costs.
- Secrets live only in Worker secrets or a local `.env`, never in the app bundle.
- Practice money only: no real trades are placed.
