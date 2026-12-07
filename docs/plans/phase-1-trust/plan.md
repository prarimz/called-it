# Phase 1: Trust and first run

Authoritative copy: this file. The product-level plan (all phases, findings, screenshots review) is the shared doc "Foresia — UI/UX polish plan" (https://claude.ai/artifact/14PFScjaiV6Rg6zS91s6Hg). This file is the executable handoff for Phase 1 only.

## Outcome

**Problem.** A new user sees things that never happened: invented trending calls, backers, activity events and chart history. They start at $0, and depending on how they sign in they either land on Add money or on an empty Home. Opening a private screen signed out (e.g. `/take/new`) shows a form with no way out.

**Intended behaviour.** In the real app (non-demo build):

1. Nothing shows a number, person or event that didn't happen. Empty sections show honest empty states.
2. Every new user starts with $1,000 practice money and goes straight to their first call, whichever sign-in method they used.
3. A new call's chart starts flat at what was put in.
4. A signed-out visitor to a private screen is sent to sign-in and returned to that screen afterwards.

Demo builds keep today's sample content for investor demos.

**Acceptance (Phase 1 done when):** a fresh account reaches its first invested call in under 60 seconds, and nothing on Home, Explore, Activity or Call detail shows something that didn't happen. "Done" means merged and verified on the dev deploy (https://called-it.starboydotsolutions.workers.dev).

## Decisions

- **Starting money.** Chose: auto-grant $1,000 practice money at sign-in; no Add money step before the first call. Decided by: user (planning session), 2026-12-07.
  Interim: the server does not store a practice balance, so the app derives cash as `$1,000 − Σ investedUsd` of the user's loaded calls, plus local top-ups for the session.
  Known limit until backend adds a ledger: Add money top-ups, and the gain or loss on sold calls, are lost on reload (a sold call is deleted from the server, so its stake returns to the derived cash).
  Flips if: backend ships a practice balance endpoint first. Then read it instead of deriving.
- **Mock content.** Chose: show only in demo builds; real builds show empty states. Decided by: user, 2026-12-07.
  Flips if: never for the real app.
- **Add money payment list.** Chose: leave as is (Apple Pay, card, bank, USDC stay listed). Decided by: user, 2026-12-07. Out of Phase 1 scope.
- **"People are calling" starters.** Chose: keep the four ideas as tappable prompts, renamed "Try one", with no counts, in all builds. Decided by: user, 2026-12-07.
- **Demo flag** (mechanical, planner's choice). `EXPO_PUBLIC_DEMO_CONTENT=1` turns sample content on. It defaults to the value of `EXPO_PUBLIC_DEMO_AUTH`, so existing demo builds keep working. It is separate so we can test mock sign-in with real-app content (`DEMO_AUTH=1 DEMO_CONTENT=0`).

- **What counts as "didn't happen"** (planner's reading of the mock-content decision, from the code review on 2026-12-07). Invented in real builds today and gated by slice 01: trending and settled calls; the seeded followed maker; maker track records (`RECORDS` in `lib/rewards.ts`); believe/doubt percentages (`believePct` in `lib/topics.ts`, derived from the call id); backer avatars; Activity events of type `rebalance.approval_requested`, `take.challenged` and `rebalance.executed`. Real and kept: the user's own calls, `take.created` and `take.invested` events, backer counts (`copies`, counted by `POST /takes/:id/copy`). Maker earnings (`takeEarnings`) multiply real backer counts by an assumed average stake, so they stay but are labelled "Estimated".
  Flips if: a cofounder wants believe/doubt shown as a sample in real builds.
- **Demo flag on native** (planner's choice). Native sign-in (`lib/auth.tsx`) is still mock-only, so native defaults to demo content on. Web defaults to `EXPO_PUBLIC_DEMO_AUTH`.

Still open (not blocking Phase 1): Foresia vs Called It naming, Doubt behaviour, Autopilot default, desktop priority. See the shared doc.

## Approach

Five slices, in `slices/`. All frontend, in `apps/mobile/src`. No API changes.

| Slice | Title | Blocked by |
| --- | --- | --- |
| [01](slices/01-sample-content-demo-only.md) | Sample content appears only in demo builds | none |
| [02](slices/02-honest-empty-states.md) | Empty sections say so honestly | 01 |
| [03](slices/03-new-calls-start-flat.md) | New calls start with a flat chart | none |
| [04](slices/04-practice-money-at-sign-in.md) | Every new user starts with $1,000 and goes straight to a call | none |
| [05](slices/05-private-screens-need-sign-in.md) | Signed-out visitors to private screens go to sign-in and come back | none |

Four of five can start at once. Do 01 before 02.

### Where things are today (verified 2026-12-07 at commit 606a63e)

- Store and seed data: `state/store.tsx`. `cash` starts at 0 (`useState(0)`, line 86). `trending` seeds from `TRENDING`; `resolved` is `RESOLVED`; `following` seeds `{ mayar_: … }`. All from `lib/mockData.ts`.
- Invented history: `invest()` builds `walk(...)` history (`store.tsx:185`); `quickCopy()` seeds random history too but sets value to the amount (`store.tsx:224,233`). `stampEntry` (`store.tsx:159`, reset at 165) later resets a call to `[investedUsd, investedUsd]` once live prices load.
- Activity feed: `app/(tabs)/activity.tsx:17` uses `mockActivity(takes)` from `lib/mockActivity.ts`.
- Fake backer avatars: `BACKERS` in `app/take/[id].tsx:24`. (`components/HomeFeed.tsx` also has one, but nothing imports that file: delete it in slice 01.)
- Maker records: `RECORDS` in `lib/rewards.ts:24`, read by `makerRecord`, `recordLabel`, `rankMakers`, `makerEarnings`. Shown on cards (`components/Markets.tsx`), Call detail, Profile "Earned from backers", Top callers and maker pages.
- Believe/doubt split: `believePct` in `lib/topics.ts:47`, shown on Call detail (`take/[id].tsx:86,214-219`) and cards (`Markets.tsx:154,189`).
- Activity's events come from `mockActivity` (`lib/mockActivity.ts`). Lines 13-14 emit the real `take.created` and `take.invested`; lines 21-35 invent the rest, because `DEFAULT_AUTOPILOT` (`lib/mockData.ts:4`) has `enabled` and `alertOnChallenge` on.
- After Invest, `take/autopilot.tsx:17-20` replaces to `/home` then pushes the Share card (`/take/share?id=…&fresh=1`).
- Calls load asynchronously after real sign-in (`lib/auth.web.tsx:51`, `loadMyTakes`). There is no "loaded" signal yet.
- Starter ideas with counts: `IDEAS` in `app/take/new.tsx:22`, heading "People are calling".
- Welcome receipt (`app/index.tsx`, `RECEIPT` with `walk` history) is marketing illustration of the product, **not** user data. Leave it.
- Sign-in landings: demo → `router.push('/add-money?next=take')` (`app/index.tsx:38`); email → `router.replace('/add-money?next=take')` (`app/sign-in.tsx:20`); Google → returns via Privy redirect, then `index.tsx:28` redirects to `/home`.
- Only `app/(tabs)/_layout.tsx` guards sign-in (`if (!user) return <Redirect href="/" />`). `take/new`, `take/portfolio`, `take/autopilot`, `take/share`, `add-money`, `makers`, `markets`, `maker/[handle]` have no guard. `take/[id]` must stay public (shared links).
- Demo auth switch: `lib/auth.web.tsx:9,128-129`.

### Conventions

- Styles come from `lib/theme.ts` tokens and components in `components/ui.tsx`. Don't add raw hex colours or inline font sizes in new code.
- Copy uses *call* (not take/idea), *back* (not copy).
- Comments explain why, in one line, like the existing code.

## Boundaries

- Guards in slice 05 go in each private screen through one shared hook. Do not move files into a new route group: the other dev has unpushed changes to these screens.

- No API or backend changes. Needs from the backend are listed in the shared doc.
- Add money screen content stays as is (decision above).
- No restyling beyond what empty states need. Design-system work is Phase 3.
- The welcome-screen receipt stays.

## Verification

Baseline: `pnpm -r typecheck` passes at 606a63e (checked 2026-12-07). Before changing anything, build the demo web bundle from the branch's starting commit and screenshot Welcome → New call → Portfolio → Home → Call detail → Explore → Activity → Profile at 390 px. Keep them in `docs/plans/phase-1-trust/baseline/` for the "demo unchanged" checks.

What local checks can and can't prove: with `DEMO_AUTH=1` the store lives in memory, so a reload signs you out, and there is no Privy. Reload, returning-user, Google/email and shared-link checks run on the dev deploy only (step 5).

Per slice, see each file. End-to-end for the phase:

1. `pnpm -r typecheck` passes.
2. Build real-content web with mock sign-in, serve, and walk it:
   ```bash
   cd apps/mobile
   EXPO_PUBLIC_DEMO_AUTH=1 EXPO_PUBLIC_DEMO_CONTENT=0 EXPO_PUBLIC_USE_MOCK_AI=1 npx expo export --platform web --output-dir /tmp/fz-real
   npx serve -s /tmp/fz-real -l 8098
   ```
   Fresh load → Continue with Google → lands on New call (not Add money) → close → Home shows "$1,000.00 ready to invest" → New call → write a call → Build portfolio → Invest $100 → Invest $100 practice money → Share card → Done → Home shows $1,000.00 total, $900 cash, one call at $100.00 with a flat line. Explore and Top callers show empty states. Call detail shows no believe/doubt split, no backer avatars, "No one backing it yet". Activity shows only "You made this call" and "Invested $100".
3. Same with `EXPO_PUBLIC_DEMO_CONTENT=1`: sample trending, backers and activity are back.
4. Open `http://localhost:8098/take/new` in a fresh tab → lands on Welcome → sign in → returns to New call.
5. On the dev deploy after merge, with a real Google account and with email: repeat step 2 with a stopwatch (target under 60 s from Welcome to the Share card); reload after investing (expect $900 cash + the call); sign out and in (expect no second grant, lands on Home); open `/take/new` signed out (expect Welcome, then New call after sign-in); open a shared `/take/<id>` signed out (expect the call).

## Docs

`README.md` "Run it locally" mentions `EXPO_PUBLIC_USE_MOCK_AI`. Add one line for `EXPO_PUBLIC_DEMO_CONTENT` in the same PR as slice 01.

## STOP conditions

Stop and report instead of continuing if any of these is false when you check it:

- `pnpm -r typecheck` passes on the branch before your first change.
- Your branch starts from the code that is live on the dev deploy. The New call screen on the dev deploy has a teal-tinted background and starter rows labelled "1,284 backing" (as of 2026-12-07); if `app/take/new.tsx` on your branch doesn't produce that, the other dev hasn't pushed yet. Stop and ask for the push.
- `state/store.tsx` still owns `cash`, `trending`, `resolved` and `following` as local state seeded from `lib/mockData.ts`. (A backend dev may be moving these; if they now come from the API, slices 01, 02 and 04 need replanning.)
- `stampEntry` in `state/store.tsx` still resets a call's history once prices load.
- Privy's OAuth redirect returns to the URL it started from. Check by signing in with Google from `/?next=/take/new` on the dev deploy and seeing whether `next` survives. If it doesn't, slice 05 stores the return path in `sessionStorage` instead. That's a deviation; log it, don't stop.

## Finish line

The phase is finished when steps 1–4 of Verification pass locally and step 5 passes on the dev deploy. If a slice stalls on something only the backend can provide, finish the others and name the blocker in the notes file.

## Notes file

Keep `docs/plans/phase-1-trust/plan.notes.md` with two headings: **Deviations** (plan said / code required / taken) and **How the run ended**. Reversing a logged decision is not a deviation: stop and ask.
