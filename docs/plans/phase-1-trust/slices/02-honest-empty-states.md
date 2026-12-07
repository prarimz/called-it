# 02 Empty sections say so honestly

**What to build:** Once slice 01 empties the sample sections, each empty section in a real build shows one consistent empty state, never a blank gap or a header with nothing under it.

**Blocked by:** 01 (sections only go empty in a real build once samples are gated).

Several empty states already exist with their own one-off markup. Add one `EmptyState` component to `components/ui.tsx`: optional icon, title, one sentence, optional `Button`, using theme tokens only. Move the existing ones onto it, keeping their copy unless the table says otherwise.

| Where | Today | After |
| --- | --- | --- |
| Activity, no calls (`activity.tsx:28-34`) | "Nothing yet" card + Make a call | Same copy, on `EmptyState` |
| Explore, no trending calls (`discover.tsx:92-97`) | Existing empty copy, topic-specific button | Keep its copy and button logic, on `EmptyState`. With all topics and no search it reads "No calls yet. Be the first." + New call |
| Home, From people you follow (`home.tsx:164`) | Plain "Follow top callers…" text | On `EmptyState`, with a "See top callers" button |
| Top callers (`app/makers.tsx`), no makers | Empty list | "No callers to show yet." + "Make a call" |
| Maker page (`maker/[handle].tsx`), no calls | Empty sections | "@handle has no calls yet." |
| Call detail backers, Explore settled calls, Activity "Needs you" | Already honest or hidden | No change; verify only |

## Acceptance criteria

- [ ] Real build, fresh account: each "After" in the table renders as stated.
- [ ] No section header renders with nothing under it, on any tab.
- [ ] `EmptyState` lives in `components/ui.tsx` and uses no raw hex colours or inline font sizes.
- [ ] Demo build matches its baseline screenshots.
