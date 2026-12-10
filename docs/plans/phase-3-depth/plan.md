# Phase 3b: depth pass — plan

Branch `phase-3-depth` from `phase-3-design`. Phone only (390 px). Builder prompt: `prompt.md`. Baseline screenshots: `baseline/` (light and dark, 70 shots: every tab, own/backed/doubted/watched call, other live and settled calls, every asset class, settings, agent, people, markets, add money, not-found states). After screenshots: `after/`.

## Decisions (user, 2026-12-09, not re-asked)

- **Called it** = ended above what was put in **and** beat the S&P 500 over the same time. Nothing in `packages/shared` or `apps/api` decides settlement today (no settle job; `status` is just stored), so there's no conflict to flag; the rule lives in `lib/perf.ts` (`verdictOf`) and the UI uses it.
- **News reads are public** on every live call; News can be filtered to your calls; major stories are featured.
- **Double down**: put more into a live call; called "Double down" everywhere.

## What the baseline read found (beyond the prompt)

1. **Bug: a backed call says "backed @alex"** (your own handle). `invest()` stamps your handle on the copy, and Home, Profile and the call page read `authorHandle`. Fix: resolve the source call by `copiedFromId` (`sourceOf`) and show its maker.
2. **Bug: a doubt shows as "You backed this call"** in Activity (`eventText` only checks `copiedFromId`). Fix: "You doubted this call".
3. **A doubted call reads like your own basket**: "You're wrong if" with their falsifier, the agent panel with Ask the agent (the agent is off for doubts), Updates. The prompt's doubt fixes cover it.
4. New calls stay at +0.0% on the dev server because no live prices reach it (no entry prices stamped). That's correct behaviour; the demo's sample calls carry the depth.
5. `LineChart` already has `onScrub`; Home and the asset page just don't use it. The scrub work is the readout above the line.

## Shared pieces (slice 1)

| Piece | What |
| --- | --- |
| `lib/perf.ts` | `holdingPerf`, `drivers`, `vsMarket`, `verdictOf`, `settledRecap`, `featuredNews`, `todayChange`, `sourceOf`. Pure, no React. |
| `lib/newsReads.ts` | `NewsRead` type (= shared `AgentState['news']`), `useNewsRead(take)`: real reads from `/my/agent` (`AgentStatus.news`, app side typed now) for your calls; sample reads (deterministic, labelled) for everything in demo; null otherwise. `useAllReads()` for News. |
| Demo entry prices | `lib/mockData.ts`: each sample call gets `entry.prices` backed out so the holdings' moves add up to the call's own %; ids recorded so perf prices them on the static table, keeping the numbers coherent. |
| `components/NewsRead.tsx` | Full (status line, summary, 2–4 signals with ↑/↓, checked time, sample label) and compact (dot + label). |
| `components/RecordMarks.tsx` | Hit/miss squares, used by maker page and Profile. |
| `components/Sheet.tsx` | One bottom sheet (scrim, grab bar, safe area, `accessibilityViewIsModal`). Used by sell, ⋯ menu, double down, backers, event detail, featured story. |
| `components/DayGroups.tsx` | Today / Yesterday / This week / Earlier labels inside one `Group`. Activity and News. |
| `LineChart` readout | `ScrubReadout`: value and date above the chart while dragging. Home balance and asset chart. |

## Page by page

### Call page (`app/take/[id].tsx`) — slices 2 and 3
Split into small section components (`components/call/*`) so the screen stays readable.

**Your live call**, top to bottom: header → money + chart → vs S&P line → day progress → exit/target alert → How it's playing out (+ "You're wrong if" under it when at risk) → What's driving it → The thinking → Updates → What it holds (reasons, 2 lines) → Agent (status, guardrails row, ask) → History (last 4 + See all) → What if → earnings + backers (tappable → sheet).
Footer: Share (primary) + Double down (secondary, same row). ⋯ sheet: Share, Double down, Edit guardrails, Sell.
- Believe/doubt split stays on others' calls only; on your own call it moves into the backers row (it's not a decision for you).

**Settled (yours or theirs)**: Recap block replaces progress/agent/driving: verdict, final %, vs S&P, days it ran, best and worst holding, final read. Then "What you said" (thinking + You're wrong if). Footer on yours: Share result + Make your next call. Theirs: More from @maker.

**Backed**: "From @maker's call" row near the top (avatar, record, their % since called) → original; their updates read from the source call; earnings hidden.

**Doubted**: plain top line "You gain when @maker's call falls. Yours +x% · theirs −y%", link to the original, "They're wrong if", read shown, What's driving it with inverted wording ("Helping your doubt" / "Working against you"), no agent panel, no Updates composer, no Double down (⋯ says why).

**Someone else's live call**: Stake line under the %, read, What's driving it, holdings with reasons, "Backing this: @kofi, @noor and 126 others" (demo, when you follow backers), More from @maker (2), Similar calls (3, same topic).

### Home — slice 4
Payoff card (settled since last visit, dismissible, seen ids persisted) → greeting → balance + today's change → chart with scrub → cash/in-calls → agent line or ask card → featured-news row (if it touches your calls and no payoff card) → Settles soon (≤14 days) → Your calls (compact read dot) → … unchanged. Empty: ideas, then "Or back someone" (2 posts, demo), and a "How Foresia works" link.

### New call / Review / Share / Doubt / Double down — slice 5
- New call: similar-call row (≥20 chars, debounced, demo), risk line from `RULES` cash reserve, ideas grouped by topic with small labels.
- Review: shape line, adjust chips (`adjustBasket`, before → after, Apply), 1Y back-test line (compact `WhatIf`), backing: maker record, stake and maker-share line, "Holdings are @maya's"; not enough cash says how much is missing.
- Share: settled → "Share your result" + verdict text; fresh → what happens next.
- Doubt: record, time left, believe/doubt split, "They're wrong if", compact read, "How this works" link; after confirming a success sheet (not a silent jump).
- Double down sheet + `doubleDown(id, amount)` store action + `take.invested` event in History + chart dot.

### Activity + Watchlist — slice 6
Day groups, event detail sheet (what, why, before → after weights, guardrail, link; news flags show headline and source), `?call=<id>` chip, Your week only on All. Watchlist stores start dates (migrates old lists), "since you started watching", biggest move first, "Ends in N days".

### Explore + News + Profile + Maker — slice 7
- **News goes inside For you, not a fifth tab.** Five text tabs need ~400 px at 15 px with 22 px gaps; the row has 350. A scrolling tab row would be the only one in the app. So For you gets a News block (Featured story + 2 latest reads + "All news") under Hot now, and a new page `app/news.tsx` holds the full list with **All · Your calls · Watching**. Home's featured row opens it too.
- For you: Ending soon (≤14 days). Feed cards: read dot. Following: updates and settlements mixed in. Top callers: season line. Search: "Calls about AI" row.
- Profile: RecordMarks, season row, topic chips, Live/Settled split in Calls, "vs S&P" stat replaces Live calls.
- Maker: Best call, What they call on, You and @maker, auto-back cost line.

### Asset page — slice 8
Your calls list (weight, since-called move), On Foresia sentiment line ("In 7 live calls · average weight 18%"), prediction markets (what Yes means, closes, chance bar, chance over time labelled sample), chart scrub.

### Settings + How it works + Agent — slice 9
Notifications per kind (local; mapped to `NOTIFY_EVENTS`), new call defaults (used by `resetDraft`), How Foresia works page, About. Agent: How it decides, numbers from shared constants (exports `QUIET_AFTER_DECLINE_MS` from shared: a one-word, behaviour-free change).

### Lower priority
Welcome, sign-in, add money, people, markets, top callers: check they still look right; no new sections planned.

## Deliberately not added
- A fifth Explore tab (see above).
- Believe/doubt split on your own call's main column (moved into the backers row; it's other people's opinion of your call, not a decision).
- An agent "checked N calls" line when no call has the agent on.

## API changes needed (listed on the status page, not made)
- `/my/agent`: add `news: states[i].news ?? null` (`apps/api/src/agentRuns.ts` ~line 228). App type is ready.
- Public read on other people's calls: `news` on `GET /takes/:id`.
- Featured news: `GET /news/featured` and `GET /news?mine=1` (grouped and ranked server-side).
- Double down: `POST /my/takes/:id/invest` so it survives a reload.
- Notification preferences stored server-side.
- Settlement job that applies the "Called it" rule.
