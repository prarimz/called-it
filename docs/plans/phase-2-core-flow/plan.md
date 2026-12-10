# Phase 2: Core flow

Source: Phase 2 in the shared doc "Foresia — UI/UX polish plan". Built on `phase-2-core-flow`, from `phase-1-trust` (Phase 1 is not merged yet). Phone first (390 px).

**Done when:** write → review → invest → share works in one decision screen and one success screen.

## Decisions (2026-12-08, user)

- **Doubt** stays a counter-call: it opens New call with "I doubt it: …" filled in. No change in this phase.
- **Autopilot default:** on, and it asks before moves over 10%. You can edit it later from the call. (This is already `DEFAULT_AUTOPILOT`.)
- **Name:** Foresia is the brand. "Called it" is only for the moment a call settles right.
- **Market data** ("Moving today", per-holding %, welcome slides) stays as it is.
- **Desktop:** later (Phase 4). Phone first.

## Already true on this branch (no work)

- The 35% cap is a fixed rule ("Max 35% in any one holding"), not a toggle.
- After Invest, the share card shows with Done as the secondary action.

## Tickets

| # | Ticket | Change |
| --- | --- | --- |
| 01 | Building steps | Portfolio loading shows the steps (Reading your call → Picking holdings → Checking rules), each ticked off as it passes, instead of one rotating line. |
| 02 | One decision screen | Portfolio is the only screen before Invest. Amount and "You're wrong if" sit above the holdings. The theme bar is dropped when it has only one segment. Autopilot is one row ("Autopilot: on · asks before moves over 10%") with Edit, which opens the agent settings and comes back. Invest goes straight from Portfolio to the success screen. |
| 03 | Success screen | The share card, "Share your call" as the primary action (native share sheet, or copy the link where there isn't one), then Post on X and Copy link, with Done secondary. |
| 04 | Call detail actions | Share is the one primary action on your own call. Sell moves to a ⋯ menu and confirms in a sheet that shows the amount. |
| 05 | One job per tab | Home: balance and your calls. Explore: other people's calls ("Your calls" removed). Profile: account and settings (no second balance headline). One New entry point: the tab bar's New. |
| 06 | Copy pass | *call*, *portfolio* and *back* everywhere. Activity and Profile use call titles. "Called it" only for a call that settled right. |

Out of scope: the AI's per-holding reasons ("one rationale line per holding that says something specific") come from the API prompt. That's an API change, so it waits until API changes are allowed.

## Verification

Per ticket: `pnpm -r typecheck`, then walk the flow on the dev server at 390 px. End to end: Welcome → New call → write → Build portfolio → (one screen) Invest → success screen → Done → Home. No other screen sits between Portfolio and the success screen.
