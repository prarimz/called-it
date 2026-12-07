# 05 Signed-out visitors to private screens go to sign-in and come back

**What to build:** Opening a private screen while signed out sends you to Welcome. After signing in you land on the screen you asked for. Shared call links stay public.

**Blocked by:** none, can start immediately. Slice 04 also edits the post-sign-in landing; whichever merges second applies the order stated in slice 04 ("next" first).

**Private screens:**
- New call, Portfolio, Autopilot
- Share (`take/share`): reads only your own and sample calls today
- Add money
- Top callers (`makers`), Markets, maker pages

**Public screens:** Welcome, Sign in, Call detail (`/take/[id]`).

**How.**
- One hook, `useRequireSignIn()` in `lib/`. It returns a `<Redirect href={'/?next=' + encodeURIComponent(path)} />` element when there's no user. Each private screen calls it first.
- Don't move files into a route group: the other dev has unpushed edits to these screens.
- `next` travels: Welcome reads it, passes it on to `/sign-in?next=…` for email, and uses it after demo and Google sign-in (via slice 04's landing rule).
- `next` is only honoured if it starts with `/` and not `//`.
- If Privy's Google redirect drops `?next` (check on the dev deploy first), save it to `sessionStorage` before calling `oauth()` and read it back after. Log that in the notes file as a deviation.

## Acceptance criteria

- [ ] Demo build, fresh tab: `/take/new` → Welcome → Continue with Google → New call.
- [ ] Same for `/add-money` and `/makers`.
- [ ] `/?next=https://evil.example` and `/?next=//evil.example` → sign in → the default landing from slice 04, not the external site.
- [ ] Signed-in users opening any private screen see it, with no redirect.
- [ ] Dev deploy: `/take/new` signed out → sign in with Google, then with email → New call each time.
- [ ] Dev deploy: a shared `/take/<id>` opens signed out and shows the call.
