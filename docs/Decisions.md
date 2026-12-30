---
tags:
  - decisions
updated: 2026-12-30
---

# Decisions

What we chose and why, newest first.

## Photo limits, checked by the storage rules

*December 30, 2026*

Photos must be JPG, PNG or WebP, up to 15 MB. Any signed-in person can add or replace a place's photo, because places are shared by every Lantern. See [[Places and ratings]].

## GitHub publishes the app

*December 30, 2026*

- **Chose:** merging into `main` tests and publishes the app.
- **Why:** publishing by hand needed one particular computer and chat, and an update that seemed published wasn't.
- **Not included:** database rules, which are still published by hand.
- More in [[Publishing]].

## Invite codes, checked by the database

*December 29, 2026*

- **Chose:** friends keep joining with a code, and the database checks it. Every Lantern gets a new code.
- **Instead of:** approving each person by hand, which is tighter but a chore for every new friend.
- **Also:** any member can make a new code, not only whoever created the Lantern.
- More in the [[2026-12-29-private-lanterns-design|Private Lanterns design]].

## Deleting a trip asks first, with no undo

*December 29, 2026*

- **Chose:** a button at the bottom of the trip page that asks before deleting. Any member can use it.
- **Instead of:** a button on the trip list, which is easy to tap by accident, or a trash can with undo, which is a lot more to build.
- More in the [[2026-12-29-delete-trip-design|Delete a trip design]].

## Notes live with the code

*December 29, 2026*

- **Chose:** plain-English notes in the project's `docs` folder, opened in Obsidian.
- **Why:** they're backed up with the app, and each change updates its notes at the same time.

## Earlier choices

Taken from the project's history, which records what changed but not always why.

- **December 6:** trips open to one page that you edit directly. The separate Details screen was removed.
- **December 6:** the trip planner's button for filling empty spots was removed.
- **September 21:** places became one list shared by all Lanterns, while ratings and notes stay with each Lantern.
