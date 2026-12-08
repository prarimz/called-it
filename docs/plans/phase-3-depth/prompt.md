# Builder prompt: Foresia depth pass

Paste everything below the line into a fresh Claude Code session at the repo root.

---

You're picking up Foresia (repo `called-it`) for a **depth pass**. The look is mostly settled. What's missing is substance: many pages show a number and a list where a person who just put money on a belief wants to know **why it's moving, what the agent is doing about it, how it compares, and what to do next**. Your job is to go through every page and every state inside it, and add the content each one is missing, quietly and in the existing style.

Take your time. This is a long, careful job. Quality beats coverage, but nothing in the inventory below gets skipped without a written reason.

## 1. What Foresia is (read this before you judge any page)

You write a belief in plain words ("AI data centers need a nuclear renaissance"). An AI turns it into a basket of real assets from a fixed allowlist, checked by a rules engine (max 35% per holding, cash reserve by risk). You invest, share it, and track it on live prices against the S&P 500 until its end date. Then it settles: **"Called it"** or **"Missed"**. That moment is the brand.

Around that core loop:
- **Back** (Believe): copy someone's call with your own money. Makers earn a share of what backers put in (`MAKER_SHARE_PCT` in `lib/rewards.ts`).
- **Doubt**: a short position against someone's call. It gains when their basket falls, floored at zero.
- **Agent (Autopilot)**: checks each call every ~30 min, rebalances drift inside your guardrails, asks before big moves, and runs a **daily AI news check** that judges each call `on_track` / `watching` / `at_risk` with 2–4 concrete signals (`apps/api/src/ai/newsCheck.ts`, stored as `AgentState.news`).
- **Social**: follow makers, maker pages with a record, updates posted by makers, a monthly season leaderboard, a watchlist for calls and markets, asset pages.

The question to ask on every screen: **"I'm a person with money in a belief. What do I want to know right now, and what would I do next?"**

## 2. Rules you must follow

Read first: `~/.claude/projects/-Users-issayush-Projects-called-it/memory/*.md`, `docs/status.html`, `docs/plans/phase-2-core-flow/plan.md`, `README.md`.

- **Phone only, 390 px.** Desktop is parked. Don't touch `useDesktop` branches, `TwoColumn` or `SideNav` beyond keeping them compiling.
- **Taste (the user is strict about this):** elegant, soft and crafted, like Arc or Things. Modest type: titles about 22, section heads 16, body 15, meta 12–13. Medium and semibold weights. Use grouped lists (`Group` + `Row`), not stacks of cards. One soft wash of brand green, subtle shadows, generous space. No big display numbers beyond the ones that already exist. No emoji, no badges everywhere, no "AI slop" gradients. Check every addition in **light and dark**.
- **Depth is not density.** Each page gets one clear story from top to bottom. Add sections in the order a person needs them. Collapse secondary detail behind a row that opens a sheet or a sub-page. Don't make any page a wall. If an addition makes a page worse, cut it and say why on the status page.
- **Honesty.** Nothing invented shows in the real app. Any sample data (news, backers' faces, followers, maker records, news-check reads for sample calls) must be gated by `DEMO_CONTENT` (`lib/demo.ts`) and, where it looks like fact (news, quotes), labelled "Sample … in this preview" like the asset page already does. Real-app builds show the honest empty or "not yet" state instead.
- **Copy:** plain words, sentence case, no jargon (no "PnL", "alpha", "drawdown" in UI), no "practice" wording. Use *call*, *portfolio*, *back*, *doubt*. "Called it" only for a call that settled right.
- **No API changes without asking.** The API is shared with another dev. Where a feature needs the API (see §5), build the app side against a typed field, feed it from demo data under `DEMO_CONTENT`, and list the exact API change under "Waiting on you" on the status page.
- **No new dependencies.** Reuse `components/ui.tsx` (`Group`, `Row`, `SectionHead`, `TextTabs`, `Toggle`, `Ring`, `MiniButton`, `EmptyState`, `Gain`, `Avatar`…), `CallList.tsx`, `LineChart`, `CallChart`, `WhatIf`, `Themes`, `AssetLogo`. If you need a new shared piece, put it in `components/` and use it in at least two places.
- **Pure maths in `lib/`**, not inside screens: anything that computes performance, contributions, groupings or labels gets a small pure function with a clear name, so screens stay readable.
- **Branch:** create `phase-3-depth` from `phase-3-design`. One commit per slice (§6). Never commit secrets. Don't merge or push to `main`.

## 3. Before you write code

1. **Decisions already made by the user (2026-12-09).** Don't ask again.
   - **"Called it"** means the call ended above what was put in **and** beat the S&P 500 over the same time. Anything else is "Missed". If `packages/shared/src/rules.ts` or `apps/api/src/` defines it differently, flag the conflict on the status page and use the user's definition in the UI.
   - **The agent's news read shows on everyone's live calls**, publicly. People can filter news to their own calls, and major news gets featured (see the "News" items in §5).
   - **Double down:** you can put more money into a live call. It's called "Double down" everywhere, never "top up" or "add money to this call".
2. **Baseline screenshots.** Start the dev server (`EXPO_PUBLIC_DEMO_AUTH=1 EXPO_PUBLIC_DEMO_CONTENT=1 EXPO_PUBLIC_USE_MOCK_AI=1 pnpm web` from the repo root, port 8081, or reuse it if it's running). Use the browser at 390×844 and capture every route and state in the inventory (§5), light and dark, into `docs/plans/phase-3-depth/baseline/`. Make a first call, back one, doubt one and watch one so the own/backed/doubted/watched states exist.
3. **Write the plan** to `docs/plans/phase-3-depth/plan.md`: for each page, what's there, what's missing, what you'll add and in what order, and what you decided not to add. Use §5 as the starting point, but trust your own read of the screenshots over it. If something below is already there, or would hurt the page, say so and skip it.
4. **Mock up first** (from memory: the user wants HTML mockups before app code). Make one file, `docs/mockups-depth.html`, at 390 px wide, light and dark side by side, with the five biggest new pieces:
   - the call page's "How it's playing out" (news read) and "What's driving it" (per-holding since-called),
   - the settled-call recap,
   - Home's agent line and "Settles soon",
   - Activity grouped by day with an event detail sheet,
   - the Doubt screen's new top.
   - the News section (All / Your calls filter, Featured on top).
   Link it from the status page, then carry on building. The user will redirect if they disagree.

## 4. Shared pieces to build first (slice 1)

These are used across several pages. Build and typecheck them before touching screens.

- **`lib/perf.ts`**
  - `holdingPerf(take, prices)`: for each holding, the % move since the call was made (from `take.entry.prices` against live prices from `useMarkets()`, falling back to the asset's static price) and its **$ contribution** to the call's change (weight × invested × move). Returns `null` for a holding without an entry price. Never fake it in the real app.
  - `drivers(take, prices)`: the top contributor and top detractor, for one-line summaries ("Cameco +18% did most of the work").
  - `vsMarket(take)`: the call's % since called minus `take.marketPct`, as "Ahead of the S&P by 3.2 pts" / "Behind the S&P by 1.1 pts". `null` when `marketPct` is missing.
  - `featuredNews(takes, reads)`: groups signals from every call's read into stories (same headline or same asset and day), ranks them by affected calls × money in them, and returns the top three with the list of affected call ids.
- `settledRecap(take)`: final %, vs S&P, days it ran, best and worst holding, and the verdict reason in words (uses the decision from §3).
  - Demo: sample calls in `lib/mockData.ts` have no `entry`. Give them a deterministic `entry.prices` (e.g. back out from `priceHistory` in `lib/assetInfo.ts` over the call's age) so the demo shows real-looking contributions. Only in mock data.
- **`components/NewsRead.tsx`**: the agent's daily read. A quiet status line (dot + "On track" / "Worth watching" / "At risk", using gain / warn / loss tones softly), the one-sentence summary, then the 2–4 signals as rows with a small ↑/↓ mark (good / against), and "Checked 3h ago". Compact variant: a dot and a label, for lists. Data: `AgentState.news` (see §5 API note). Demo: deterministic sample reads for sample calls and your own calls, labelled as sample.
- **`components/RecordMarks.tsx`**: extract the hit/miss squares from `app/maker/[handle].tsx` so Profile and the maker page share it.
- **`components/Sheet.tsx`**: one bottom-sheet shell (scrim, grab bar, safe-area padding, `accessibilityViewIsModal`) matching the sell sheet in `app/take/[id].tsx` and the sign-in sheet in `app/index.tsx`. Move the sell sheet onto it. You'll use it for event details, backers, holding details and the ⋯ menu.
- **`components/DayGroups.tsx`**: given items with `at`, groups them into Today / Yesterday / This week / Earlier, each under a small label inside one `Group`.
- **`LineChart` scrub**: add optional drag-to-read (reuse `lib/scrub.ts` the way `CallChart` does) with a value and date readout above the line. Turn it on for Home's balance chart and the asset chart.

## 5. Page by page

For each route, cover **every state** listed. "Add" items are proposals: adjust after your own read, but justify any you drop.

### Home `app/(tabs)/home.tsx`
States: new user (no calls), one live call, several calls, a settled call, an agent ask waiting, following no one, following people, watchlist empty or full.
- **Balance:** add today's change next to "since you started" ("+$12.40 today", from each call's last two history points plus live moves). Chart scrub (from §4) shows the balance on any day.
- **Agent line** under the cash/in-calls row, one quiet row: "Agent checked your 3 calls 12 min ago · 2 on track, 1 worth watching". Tap → Activity filtered to Agent. Shows only with at least one live call with the agent on. When an ask is waiting, the existing ask card replaces it.
- **Your calls rows** (`MyCalls` in `CallList.tsx`): add the compact `NewsRead` dot before the meta, so a glance says which call needs attention. Keep one line of meta.
- **Settles soon:** when a live call ends within 14 days, one row above Your calls: "Nuclear renaissance settles in 5 days · +12.4%, ahead of the S&P". Tap → call.
- **The payoff moment:** when one of your calls settled since your last visit, a soft accent card at the top: "You called it" (or "This one missed", in a calm tone) with the final %, vs S&P, and two actions: Share result → share screen (the card already stamps settled calls) and See recap → call page. Dismissible. Store "seen" in the store's persisted state.
- **Empty state:** keep it. Under the ideas, add "Or back someone" with the top two calls (`CallPosts`, demo only), so a new user sees what a finished call looks like.

### Call page `app/take/[id].tsx`, the most important page
States: **your live call**, **your settled call (called and missed)**, **a call you back** (`copiedFromId`), **a call you doubt** (`side: 'short'`), **someone else's live call**, **someone else's settled call**, a shared link that's loading or not found, an exit or target hit, the agent off.

Order for your live call, top to bottom: header → money + chart → **vs S&P line** → day progress → **How it's playing out** → **What's driving it** → The thinking → Updates → **What it holds (with reasons)** → Agent (AskAgent) → **History** → What if → earnings.
- **vs S&P line** under the money: "Ahead of the S&P by 3.2 pts since you called it" (`vsMarket`). Neutral colour, a small gain/loss tint on the number only.
- **How it's playing out** (`NewsRead` full): the agent's daily read. This is the biggest missing piece in the app. The API already computes it every day and the app never shows it. Put it right after the chart. When the status is `at_risk`, put the "You're wrong if" line under it so the two read together.
- **What's driving it:** a short list of each holding's since-called move and $ contribution, sorted by contribution, plus a one-line summary from `drivers()`. Tap a row → asset page. Hide it when no holding has an entry price.
- **What it holds:** show each holding's `reason` (the AI wrote one and only the portfolio screen shows it) as a second line, capped at 2 lines. Tap a row → asset page.
- **History:** the last 4 events for this call (made, invested, agent moves, news flags, backers, updates) using the same rows as Activity, then "See all" → Activity filtered to this call (add `?call=<id>` support to Activity).
- **Guardrails you can edit:** today the agent panel links only to `/agent` (what it can do), and `take/autopilot.tsx` edits only the draft. A live call's guardrails can't be changed. Make `take/autopilot.tsx` accept `?id=` and edit that call (`setTakeAutopilot`). Add a "Guardrails · asks before moves over 10%" row in the agent panel that opens it.
- **Double down:** a secondary action on your own live call (next to Share in the footer, quieter, or first in the ⋯ menu if the footer gets crowded; decide from the mockup). It opens a `Sheet`: amount chips (capped at your cash), what the call becomes ("$250 in → $500 in, same holdings and weights"), and the new average entry. Confirm adds a store action `doubleDown(id, amount)` that moves cash in, keeps the weights, raises `investedUsd`/`valueUsd`, and records a `take.invested` event, which shows in History as "You doubled down: +$250". The call's chart marks the moment with a dot, like updates do. You can double down on calls you back. You can't on doubts (say so if someone looks for it) or on settled calls. Backers and followers see "@maya doubled down" in People activity (demo).
- **⋯ menu** (as a `Sheet`): Share, Double down, Edit guardrails, then Sell (keeps its confirm step).
- **Backers:** "128 backing this call" becomes tappable on your own call → a sheet listing backers (demo faces only, honest count otherwise) and "You've earned about $4.20 from them" with a one-line explainer of the maker share.

Your **settled** call: replace the progress and agent sections with a **recap** block from `settledRecap()`: verdict, final %, vs S&P, how long it ran, best and worst holding, and the final news read. Then "What you said", meaning the original thinking and "You're wrong if", so the person can judge it. Footer: **Share result** (primary) and Make your next call.

A call you **back**: a "From @maker's call" row near the top (avatar, their record, their % since they called) → the original call. Show the maker's updates (they live on the source call; read them from `trending` / `remote` by `copiedFromId`). Earnings section hidden.

A call you **doubt**: say plainly at the top: "You gain when @maker's call falls. Yours: +4.1% · theirs: −4.3%". Link to the original. Show **their** "You're wrong if", relabelled "They're wrong if". It's the doubter's thesis. Hide "What's driving it" or invert its wording. Don't show it as if it were your basket.

**Someone else's** live call: under the big %, add the maker's **stake** line (reuse `Stake` from `components/Markets.tsx`: "@maya put in $1,000 · now $1,210"). That's skin in the game, and it belongs on the page, not only the feed. Show How it's playing out, What's driving it, and holdings with reasons. Add "Backing this: @kofi, @noor and 126 others" when people you follow back it (demo). At the bottom add **More from @maker** (2 rows) and **Similar calls** (same topic via `topicOf`, 3 rows). Each page should lead somewhere.

Someone else's **settled** call: recap block (their verdict, final, vs S&P), then More from @maker.

### New call `app/take/new.tsx`
States: empty, typing, ready, clarifying question shown, thinking.
- While typing (debounced, ≥ 20 chars): if a live call in `trending` matches the topic or keywords, one quiet row: "@maya has a similar call · +12% · 1,284 backing → Back it instead". Demo only.
- Show what the risk choice means: one line under the risk row that changes with the selection ("Steady: about 20% stays in cash, bigger names"). Take the cash rule from `RULES` so it can't drift.
- Group the "Try one" ideas by topic (AI, Energy, Health, Crypto, Macro) using `lib/topics.ts`. Keep it one list with small labels, not tabs.

### Building / review `app/take/portfolio.tsx`
States: building, error, ready (own), ready (backing someone, `copiedFrom`), not enough cash.
- **Adjust before you invest:** put AskAgent's suggestion chips ("Less crypto", "Add gold", "Make it safer") under What you'd own. They use `adjustBasket` from shared, rule-based, so no API is needed. Show the before → after diff, and Apply updates the draft. It's the same flow as the call page, but before money goes in.
- **Back-test preview:** a compact `WhatIf` (1Y only, one line plus a small chart): "This mix over the last year: +14.2% · S&P +9.1%". Label it clearly as past performance.
- **Shape line** above the holdings: "6 holdings · biggest 25% · 10% cash · ends Mar 9, 2027".
- **Backing someone:** above the amount, the maker's record (`recordLabel`) and their stake, plus one line: "@maya earns 0.25% a year of what you put in." Holdings are theirs, and say so.
- **Not enough cash:** say how much is missing ("You have $40; this needs $60 more"), not just "Add money".

### Share `app/take/share.tsx`
States: fresh (just invested), your call, someone's call, a settled call.
- Settled: the title becomes "Share your result" and the share text uses the verdict and final %. The card already stamps it, so check that it looks right.
- Fresh: under the card, one line with what happens next: "The agent checks it every 30 minutes. You'll see its first read tomorrow."

### Doubt `app/take/doubt.tsx`
States: live call, ended call, not enough cash.
- Top block: add the maker's record, time left, and the believe/doubt split (demo).
- Add **"They're wrong if"** with the call's falsifier, the most useful line for a doubter, and the agent's read (compact `NewsRead`).
- After confirming: a short success state (sheet or the share screen in "doubt" mode), not a silent jump. Today it replaces straight to the new position.

### Explore `app/(tabs)/discover.tsx`
States: For you (with and without topic), Following (empty and full), Top callers, Markets, search (people, calls, markets, nothing found).
- **News** becomes part of Explore. Add a fifth tab **News** after For you, or put it inside For you if five tabs don't fit at 390 px. Check both in the mockup and pick the calmer one. Contents:
  - **Featured** at the top: the one to three major stories of the day. A story counts as major when it touches many live calls or a lot of money (rank by number of affected calls × money in them), or when the agent flipped several calls to `at_risk` in one day. Each featured story gets a headline, a one-line "why it matters", the source and time, and "Affects 12 calls · 3 of yours", which opens the list of affected calls. Keep it to one soft accent block, not a hero banner.
  - Under it, the agent's latest reads as a list. Each row has the call, the status dot, the summary and the time. Filter with `TextTabs`: **All · Your calls** (your calls includes calls you back or doubt). Add **Watching** if you have watched calls.
  - Tap a row → the call page's "How it's playing out".
  - Demo: build stories from `NEWS` in `lib/assetInfo.ts` and the sample reads, labelled "Sample news in this preview". Real app: built only from real `AgentState.news` signals. With nothing real, show an honest empty state ("The agent's first reads arrive within a day of a call being made").
- Home: when there's a featured story that touches your calls, put one quiet row above Your calls ("Chip export rules tightened · affects 2 of your calls"). Tap → News. Show at most one row, and the payoff card wins if both apply.
- For you: add **Ending soon**, live calls settling within 14 days with their current %. It's suspense and a reason to come back. Put it after Featured.
- Feed cards (`CallMarketCard`, `CallPost`): add the compact `NewsRead` dot and the newest update teaser where it isn't already shown. Don't add more than one line.
- Following: mix in followed makers' updates and settlements (from `socialEvents`) between calls, as small rows, so the tab isn't only calls.
- Top callers: one line under the caption explaining the season ("Ranked by return on calls made this month. Resets on the 1st."). Take it from `lib/seasons.ts`; don't invent prizes.
- Search: when a query matches a topic, add a "Calls about AI" row → For you filtered to that topic.

### Activity `app/(tabs)/activity.tsx`
States: empty, All, Agent, People, an ask waiting, notifications not yet allowed, `?call=<id>` (new).
- Group the timeline by day (`DayGroups`).
- Tap an agent event → **event detail sheet**: what happened, why (`why`), before → after weights for rebalances (`from`/`to` are on the events), the guardrail that applied, and a link to the call. For news flags, show the headline and source.
- `?call=<id>` filter with a dismissible chip "Nuclear renaissance ✕".
- Show "Your week" (WeeklyRecap) on All only, not on Agent.

### Profile `app/(tabs)/profile.tsx`
States: no calls, live calls, settled calls; tabs Calls / Backed / Doubted / Watching (each empty and full).
- It's your public page, so make it match the maker page: `RecordMarks` under the stats, and a **season row**: "#42 this season · top 30%" → Top callers (`myStanding` in `lib/seasons.ts`).
- **What you call on:** topic chips with counts from your calls ("AI 3 · Energy 1").
- Calls tab: split into Live and Settled sub-sections, with the settled ones showing their verdict.
- Stats: swap "Live calls" for "vs S&P" (average over settled calls, or "—").

### Maker page `app/maker/[handle].tsx`
States: following / not, live calls, settled calls, no calls.
- Add **Best call** (their highest settled or live %, one row).
- Add **What they call on** (topic chips).
- Add **You and @maya**: if you back any of their calls, "You back 2 of their calls · $150 in · +8.2%". Otherwise skip it.
- Auto-back toggle: say what it costs ("$20 into each new call · about 3 a month lately", from their call rate).

### Asset page `app/asset/[id].tsx`
States: stock, crypto, commodity, currency, **prediction market**, not found, held in your calls, on your watchlist.
- "You hold it in 2 calls" becomes a list: each of your calls with its weight and the asset's since-called move in it. Tap → call.
- **On Foresia:** a sentiment line above the calls that hold it: "In 7 live calls · average weight 18%". Add a "Doubted in 2" count when your doubts touch it.
- **Prediction markets:** there's no chart today, so show: what Yes means (from `aboutAsset`), the close date (`source.polymarket.endDate` / `source.jupPrediction.closeTime`), the chance as a progress bar, and the chance over time if `priceHistory` can serve it (labelled sample in demo).
- Chart scrub (from §4).

### Watchlist `app/watchlist.tsx`
- Store when you started watching (change `watching` / `watchingAssets` values from `true` to an ISO date; migrate old `true` values when loading). Show "+4.2% since you started watching" on each row. Sort: biggest move first.
- Calls ending soon get a small "Ends in 5 days" in meta.

### Settings `app/settings.tsx`
- **Notifications:** one toggle per kind that maps to `NOTIFY_EVENTS` in `packages/shared/src/events.ts`, grouped: Agent asks, Agent moves, Exits and targets, News flags, Calls settling, Backers and followers. Store locally, and add it to "Waiting on you" for the server to respect.
- **New call defaults:** default horizon, risk, and autopilot on/off (used by `resetDraft`).
- **How Foresia works** row → a new page (below).
- **About:** version, Terms, Privacy (plain rows; links can be placeholders marked TODO in code, not in UI copy).

### New page: How Foresia works `app/how.tsx`
One calm, scrollable page in plain words, with grouped sections, each a short paragraph and at most one small diagram from existing pieces (`ThemeBar`, `Ring`):
How a call becomes a portfolio (allowlist + rules) · How calls settle ("Called it", from §3) · Backing and what makers earn · Doubting and the floor at zero · What the agent does and when it asks (link to `/agent`) · Your money and USDC · What's sample in this preview (demo only).
Link it from Settings, from the empty Home, and from small "How this works" links on the Doubt screen and the backing review.

### Agent permissions `app/agent.tsx`
Add **How it decides** under Can / Can't: checks every 30 minutes; rebalances once a holding drifts 5 points (`DRIFT_PTS`); asks above your limit; cooldown after you say no (`QUIET_AFTER_DECLINE_MS`); reads the news once a day. Pull every number from shared constants.

### Lower priority (check, small fixes only)
Welcome and sign-in (`index.tsx`, `sign-in.tsx`), Add money, People, Markets, Top callers page (`makers.tsx`). Make sure they still look right next to the new pieces, and fix anything broken. No new sections unless your screenshot read finds a real gap.

### API note (don't change, list under "Waiting on you")
- `/my/agent` returns `lastRunAt`, `nextRunAt`, `log`, `waiting` but **not** `news`. One field is needed: `news: states[i].news ?? null` in `apps/api/src/agentRuns.ts` around line 228, plus `news` on `AgentStatus` in `lib/sync.ts`. Add the app-side type now and feed it from demo data.
- Reads on other people's calls need a public endpoint (e.g. `news` on `GET /takes/:id`), since the user decided reads are public.
- Featured news needs a small server job or endpoint that collects every call's latest signals, groups them by story and ranks them by how many calls and how much money they touch (e.g. `GET /news/featured`, plus `GET /news?mine=1`). The app does this grouping locally with demo data until then.
- Double down needs `POST /my/takes/:id/invest` (or an amount on the existing invest) so it survives a reload. It's local-only until then, like the rest of the balance ledger.
- Notification preferences need storing server-side.

## 6. Slices (one commit each, in this order)

1. Shared pieces (§4) + demo entry prices + demo news reads.
2. Call page: your live call (vs S&P, How it's playing out, What's driving it, reasons, History, editable guardrails, ⋯ menu).
3. Call page: settled recap, backed, doubted, someone else's (stake, More from, Similar).
4. Home (today's change, agent line, settles soon, payoff card, empty-state backing).
5. New call + Building/review + Share + Doubt + Double down sheet.
6. Activity (day groups, event sheet, `?call=`) + Watchlist.
7. Explore (including News: Featured, All / Your calls) + Home's featured-news row + Profile + Maker page.
8. Asset page (your calls, sentiment, prediction markets, scrub).
9. Settings + How Foresia works + Agent permissions.
10. Polish pass: every route in light and dark, long-text stress (a 280-character call title, a $1,234,567.89 balance, 0 and 1 and 40 items in each list), Reduce Motion, screen-reader labels on every new tappable row.

After each slice: `pnpm -r typecheck` passes, screenshots of every touched route and state at 390 px in light and dark go into `docs/plans/phase-3-depth/after/`, you look at them yourself and fix what's off before committing, and you add a row to the status page.

## 7. Done when

- Every route and state in §5 has been visited, with a before and after screenshot or a written reason it didn't change.
- The real app (no `DEMO_CONTENT`) shows no invented numbers, names or headlines. Check it with `EXPO_PUBLIC_DEMO_CONTENT=0` on Home, the call page, Explore and the asset page.
- No page got louder: same type scale, grouped lists, one accent.
- `docs/status.html` has a "Phase 3b: depth" section with each slice's commit, the decisions from §3 (already made, record them), and the API changes under "Waiting on you". The change log is updated.
- The team preview is rebuilt and redeployed (see the `team-preview` memory: separate static Worker `foresia-preview`, never the `called-it` Worker).
- Your final message lists what changed per page, what you chose not to add and why, and what's waiting on the user or the API.

## 8. Out of scope

Desktop layouts. Real trading. API, database or Worker changes (only listed). New fonts, colours or a restyle. Onboarding slides. Comments or chat between users.
