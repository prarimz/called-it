# 04 Every new user starts with $1,000 and goes straight to a call

**What to build:** Signing in by any method (Google, email, demo) gives $1,000 practice money. A user with no calls lands on New call; a user with calls lands on Home. Add money is no longer part of sign-in, but stays reachable from Home and Profile.

**Blocked by:** none, can start immediately.

**Cash** (decided 2026-12-07). The server stores no practice balance. Derive it:

```
cash = PRACTICE_GRANT_USD (1000)
     − Σ investedUsd over the user's calls (all calls; every call is practice today)
     + sessionDelta
```

`sessionDelta` is a new piece of store state. Add money top-ups add to it. Selling a call adds only its gain or loss (`valueUsd − investedUsd`): removing the call from the sum already returns the stake. It resets on sign-out and reload. That's an accepted limit until the backend ships a ledger.

**Landing.** Add `takesLoaded: boolean` to the store. It becomes true when `loadTakes` runs after a real sign-in. It is true immediately for mock sign-in and when the user isn't signed in with a server account. `app/index.tsx` and `app/sign-in.tsx` wait for it, then go to:
1. `next`, if slice 05 set one;
2. otherwise `/take/new` if the user has no calls;
3. otherwise `/home`.

Remove the `next=take` branch from `add-money.tsx`: nothing sends it any more.

## Acceptance criteria

- [ ] Demo build: Continue with Google lands on New call; closing it shows Home with "$1,000.00 ready to invest". Profile shows "Cash to invest $1,000.00".
- [ ] Demo build: invest $100 → Home shows $1,000.00 total, $900.00 cash. Sell it → cash becomes $1,000.00 plus or minus its gain (exactly $1,000.00 if the value hadn't moved).
- [ ] Demo build: Add money $50 from Home → cash +$50.
- [ ] Dev deploy, Google and email, fresh account: lands on New call with $1,000.
- [ ] Dev deploy: invest $100, reload → still signed in, $900 cash + the call. Not $0, not $1,000.
- [ ] Dev deploy: sign out, sign in → lands on Home, still $900 cash (no second grant).
- [ ] The grant amount appears once, as a named constant.
