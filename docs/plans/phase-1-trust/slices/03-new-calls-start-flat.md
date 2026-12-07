# 03 New calls start with a flat chart

**What to build:** A call you just made, or just backed with Quick copy, shows its value equal to what you put in and a flat line, until real prices move it. No invented history, in any build.

**Blocked by:** none, can start immediately.

Today `invest()` seeds 14 random history points and a +0.6% value (`store.tsx:185-186,194`). `quickCopy()` seeds random history but sets the value to the amount (`store.tsx:224,233`). `stampEntry` resets both to flat once prices load, so the fake curve flashes, or sticks when prices fail. Start both at `[amount, amount]`, valued at `amount`.

## Acceptance criteria

- [ ] Local real or demo build (the price API isn't reachable under `npx serve`, so prices never load): right after Invest, Home shows the call at exactly the amount put in, +0.0%, with a flat sparkline.
- [ ] Same build: Call detail shows "Worth now" equal to "Put in" and a flat chart in every range tab.
- [ ] Same for a call backed with Quick copy (Profile → Quick copy $25 → Believe on a demo-build call).
- [ ] Home's balance chart is flat for a user whose only call is new.
- [ ] Dev deploy (prices load): a new call stays flat until the next price refresh, then moves by real amounts only.
