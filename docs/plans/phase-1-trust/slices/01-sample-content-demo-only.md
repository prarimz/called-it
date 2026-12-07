# 01 Sample content appears only in demo builds

**What to build:** In a real build, the app shows nothing that didn't happen. In a demo build, everything looks exactly as it does today. The New call starter list becomes "Try one" with no counts, in every build.

**Blocked by:** none, can start immediately.

**Flag.** One boolean `DEMO_CONTENT` exported from a new `lib/demo.ts`. It is `EXPO_PUBLIC_DEMO_CONTENT === '1'` when that variable is set. Otherwise, on web it follows `EXPO_PUBLIC_DEMO_AUTH === '1'`, and on native it is `true`, because native sign-in is still mock-only.

**What the flag gates in real builds** (decided 2026-12-07, see plan Decisions):

| Source | Real build |
| --- | --- |
| `trending`, `resolved` seeds (store, from `lib/mockData.ts`) | Start empty. The copy-count bump on `trending` still runs; it's a no-op on an empty list. |
| Seeded `following` (`mayar_`) | Starts empty |
| `RECORDS` (`lib/rewards.ts`) | Empty, so `makerRecord` returns zeros and `recordLabel` returns "No calls settled yet" |
| `believePct` (`lib/topics.ts`) | Returns `null`. Call detail hides the believe/doubt bar and percentages; cards hide the "% believe" figure. Believe/Doubt buttons stay, without percentages. |
| `BACKERS` avatars (`take/[id].tsx`) | No avatars; count text only |
| `mockActivity` events | Only `take.created` and `take.invested` |

**Also:**
- Delete `components/HomeFeed.tsx`: nothing imports it.
- `takeEarnings` stays, since it's based on real backer counts. Label every place it shows as "Estimated".
- The welcome screen receipt stays: it's an illustration, not user data.

## Acceptance criteria

- [ ] Real build (`DEMO_AUTH=1 DEMO_CONTENT=0`): Explore, Home "From people you follow", Top callers and Activity contain no sample calls, makers or invented events.
- [ ] Real build: Call detail of your own new call shows no believe/doubt bar or percentages, no avatars, "No one backing it yet".
- [ ] Real build: Activity after one investment lists exactly two events for that call ("You made this call", "Invested $100") and no "Needs you" section.
- [ ] Real build: maker earnings, where shown, are labelled "Estimated".
- [ ] Demo build: every screen in `docs/plans/phase-1-trust/baseline/` matches its baseline screenshot, apart from the "Try one" change.
- [ ] Both builds: New call starter list is headed "Try one", keeps the four ideas and logos, and shows no counts.
- [ ] `components/HomeFeed.tsx` is gone and `pnpm -r typecheck` passes.
- [ ] README "Run it locally" documents `EXPO_PUBLIC_DEMO_CONTENT`.
