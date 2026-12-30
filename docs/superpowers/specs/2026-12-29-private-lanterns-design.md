# Private Lanterns: design

**App:** The Goldenest Lantern
**Date:** December 29, 2026
**Status:** Approved December 29, 2026. Released December 30, 2026

> The hole described here was closed when the new database rules went live on December 29, 2026.

## Why

A Lantern should be visible only to the people in it. Under the rules saved in the project, anyone with an account can list every Lantern and its code, add themselves without a code, and read or change its trips. This was confirmed in a local test database. The live rules have not been compared yet.

## What we want

- Only members can see a Lantern, its people, its code and its trips.
- Friends still join by typing a 6-character code. The steps they see stay the same.
- Codes that could have been seen by strangers stop working.
- Nobody loses trips, places, ratings or membership.

**Not part of this change:** approving people one by one, removing a member inside the app, and who can edit shared places (see "Next" below).

**It would be a failure if** current members were locked out, or a friend with a good code could not get in.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **A. Keep invite codes, checked by the database (picked)** | Same experience for friends. Needs new rules and a small app update. |
| B. Approve each person | Strictest, but every new friend has to be added by hand. |
| C. Check codes on a server | Also works, but needs Firebase's paid plan. |

Picked by the app's owner on December 29, 2026: keep invite codes.

## What people will see

- **Joining:** the same code box. A wrong or old code says "Invalid invite code."
- **Members:** the first time a member opens the updated app, their Lantern gets a new code automatically. The old one stops working.
- **New button:** "New code" beside the invite code, for replacing a code that got shared too widely. It asks for confirmation first.
- Everything else looks the same.

## How it works

1. Each code gets its own small record that points to its Lantern. A signed-in person can look up one exact code, but nobody can list codes or Lanterns.
2. To join, the app sends the code with the request, and the database compares it with the Lantern's current code.
3. Someone joining can add only themselves. They cannot change anything else in the same step.
4. The limit of 10 members is enforced by the database, not just the app.
5. Replacing a code removes the old record and creates the new one in a single step, so two members opening the app together cannot leave it half done.
6. Codes are made with a stronger random generator and are always 6 characters. The current one can occasionally produce a shorter code, which the join box would refuse.

## Rollout

1. Compare the live rules with the project's copy.
2. Publish the stopgap rules. Joining by code pauses.
3. Build the app update on a separate branch and test it.
4. Publish the final rules, then the app update. Members should then see a new code.
5. Test with a second account: join with the new code, and confirm the old code fails.
6. Add the notes and this design to the repo.

**If something goes wrong:** publish the stopgap rules again. Members keep working and joining pauses.

Publishing rules and the app happens from the owner's computer or Firebase page, because this cloud session has no access to the live project.

## How it will be tested

A repeatable test for the rules will be added to the project. A trial version of the final rules passed all 16 checks in the local test database, including:

- Blocked: listing Lanterns or codes; joining with no code, a wrong code or an old code; an 11th member; changing other details while joining.
- Allowed: joining with the right code, reading trips after joining, replacing a code, creating a new Lantern.

The app's create, join and "New code" steps will also be tested against the local database before release.

## My calls, for you to correct

- Codes stay at 6 characters.
- Any member can press "New code", not just the person who created the Lantern.
- Existing Lanterns get a new code automatically, without asking first.

## Next, as a separate change

Every Lantern shares one list of places, and any account can edit or delete them. Proposal: record which Lantern added each place, let only that Lantern edit or delete it, and let everyone else keep their own ratings and notes. Existing places have no record of who added them, so we would need to decide who looks after those.
