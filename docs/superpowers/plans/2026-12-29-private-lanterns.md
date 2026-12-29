# Private Lanterns Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Only members can see a Lantern, and friends join only with its current invite code.

**Architecture:** Each code is a record at `invites/{CODE}` holding only `{ workspaceId }`; it can be fetched by exact code but never listed. Joining is one batch that writes the code to `workspaces/{id}/joins/{uid}` and adds the user to the Lantern, and the Firestore rules compare that code with the Lantern's `inviteCode`. Lanterns without `codeVersion: 2` get a new code when a member opens the app.

**Tech Stack:** Existing React 19 / Vite 8 / Firebase 12. New dev-only: `firebase-tools@14` (15 needs Java 25; this machine has 21), `@firebase/rules-unit-testing`, Node's built-in test runner.

**Spec:** `docs/superpowers/specs/2026-12-29-private-lanterns-design.md`

## Global Constraints

- Codes are exactly 6 characters, `A–Z` and `0–9`.
- A Lantern holds at most 10 members, enforced by the rules.
- A wrong or old code shows a message starting "Invalid invite code."
- Any member can press "New code"; it asks for confirmation first.
- No existing trips, places, ratings or memberships are changed or removed.
- Shared `places` rules stay as they are (separate change).
- **Do not push the branch or publish it anywhere until the stopgap rules are live:** the repo is public.
- Never deploy or connect to the live Firebase project. Tests use project id `demo-lantern` on `127.0.0.1:8085`.
- Lint already reports 33 problems; add none.

## Review Focus

1. A Lantern with no `memberNames` field: a friend with the right code can still join. (Task 1)
2. Someone already in the Lantern enters its code again: they stay in, listed once. (Task 2)
3. Two members open the updated app at the same moment: they end up with one working code. (Task 2)
4. The new app runs before the final rules are published: members still get in and see their existing code. (Task 3)
5. A wrong code on the full-screen join pages: the button becomes usable again. (Task 3)

## Files

| File | Responsibility |
|---|---|
| `firestore.rules` | Who can read, join and change a Lantern |
| `src/lib/lanterns.js` (new) | Create, join and re-code a Lantern; takes `db` so tests can use it |
| `src/lib/db.js` | Keeps its current exports, passing the live `db` to `lanterns.js` |
| `src/context/WorkspaceContext.jsx` | Renews old codes on load; exposes `onNewCode` |
| `src/components/AppShell.jsx` + `.module.css` | "New code" button |
| `src/pages/WorkspaceSetup.jsx`, `WorkspacePicker.jsx` | Stuck-button fix |
| `src/components/Updates.jsx`, `CLAUDE.md`, `README.md` | Tell members and future sessions |
| `tests/rules.test.mjs`, `tests/lanterns.test.mjs`, `firebase.json`, `package.json` | Repeatable tests |

---

### Task 1: Database rules and their test

**Files:** Modify `firestore.rules`, `firebase.json`, `package.json`. Test: `tests/rules.test.mjs`.

**Interfaces:**
- Produces, for Task 2: `invites/{CODE}` = `{ workspaceId }`; `workspaces/{id}/joins/{uid}` = `{ code }`; a join batch may change only `members` (append self) and `memberNames.{uid}`.
- Produces: `npm test`, which runs `node --test --test-concurrency=1 tests/` inside `firebase emulators:exec --only firestore --project demo-lantern`.

- [ ] **Step 1: Set up testing.** Install the two dev packages, add the `test` script, and add to `firebase.json`: `"emulators": { "firestore": { "host": "127.0.0.1", "port": 8085 }, "ui": { "enabled": false } }`.
- [ ] **Step 2: Write the tests**, one `test()` per line, using `assertFails` / `assertSucceeds`. Seed Lantern `w1` (member `ann`, code `NEW222`, matching invite) and `full` (10 members, code `FULL11`, matching invite).

  Must fail:
  - signed-out user reads `w1`
  - stranger reads `w1`; lists `workspaces`; queries `workspaces` by `inviteCode`; lists `invites`
  - stranger joins with no code; with `NOPE99`; with a replaced code `OLD111`
  - stranger joins without a code after a friend has joined with one
  - joining with the right code while also changing `createdBy`; while adding a second person; while renaming `ann`
  - an 11th member joins `full` with `FULL11`
  - stranger creates `invites/HACK00` pointing at `w1`; deletes `invites/NEW222`; overwrites `invites/NEW222`

  Must succeed:
  - member reads `w1`, reads and edits a trip, rates a place
  - member reads a Lantern id that doesn't exist (returns nothing)
  - friend fetches `invites/NEW222`, joins with it, then reads a trip
  - friend joins a Lantern that has no `memberNames`
  - member replaces the code in one batch (delete old invite, create new, update Lantern)
  - new user creates a Lantern and its invite in one batch

- [ ] **Step 3: Run `npm test`.** Expected: FAIL, including "stranger joins with no code".
- [ ] **Step 4: Update `firestore.rules`.** The join check is the part the tests don't fully determine:

```
function joiningWithCode() {
  let uid = request.auth.uid;
  let before = resource.data;
  let after = request.resource.data;
  return after.diff(before).affectedKeys().hasOnly(['members', 'memberNames'])
    && after.members == before.members.concat([uid])
    && after.members.size() <= 10
    && after.memberNames.diff(before.get('memberNames', {})).affectedKeys().hasOnly([uid])
    && getAfter(/databases/$(database)/documents/workspaces/$(workspaceId)/joins/$(uid)).data.code == before.inviteCode;
}
```

  - `workspaces`: read if `resource == null` or a member; update if a member or `joiningWithCode()`; create unchanged.
  - `joins/{uid}`: create or update only your own, only the field `code`, and only when it equals the Lantern's current `inviteCode`.
  - `invites/{code}`: `get` if signed in; never `list` or `update`; create only by a member, with only `workspaceId`, when the Lantern's `inviteCode` after the batch equals `code`; delete only by a member.
- [ ] **Step 5: Run `npm test`.** Expected: PASS.
- [ ] **Step 6: Commit** `feat: database checks invite codes; only members see a Lantern`.

### Task 2: Create, join and re-code

**Files:** Create `src/lib/lanterns.js`. Modify `src/lib/db.js`. Test: `tests/lanterns.test.mjs`.

**Interfaces:**
- Consumes: the records from Task 1.
- Produces in `lanterns.js`:
  - `genCode(): string`
  - `createLantern(db, uid, displayName): Promise<string>` returns the Lantern id
  - `joinLantern(db, uid, displayName, code): Promise<string>` returns the Lantern id
  - `replaceCode(db, wsId, { onlyIfOld = false } = {}): Promise<string>` returns the current code
- Produces in `db.js`: `createWorkspace(uid, displayName)` and `joinWorkspace(uid, displayName, code)` with unchanged signatures, plus `replaceInviteCode(wsId, options)`.

- [ ] **Step 1: Write the failing tests**, running each function as a signed-in test user under the real rules:
  - `genCode` returns `/^[A-Z0-9]{6}$/` for 1,000 calls
  - `createLantern` stores `codeVersion: 2`, a matching invite, and the id in `userProfiles/{uid}.workspaceIds`
  - `joinLantern` with ` new222 ` (spaces, lower case) joins `w1` and adds it to the profile
  - `joinLantern` twice leaves `members` with one entry for that person
  - `joinLantern` with a wrong code rejects with `Invalid invite code. Check with your lantern partner.`
  - `joinLantern` on a full Lantern rejects with `Could not join. This lantern may be full (10 members maximum).`
  - `replaceCode` changes the code, sets `codeVersion: 2`, and the old code is then rejected
  - two simultaneous `replaceCode(…, { onlyIfOld: true })` calls return the same code, and it works for joining
  - `replaceCode(…, { onlyIfOld: true })` leaves a `codeVersion: 2` Lantern's code alone
- [ ] **Step 2: Run `npm test`.** Expected: FAIL, `lanterns.js` not found.
- [ ] **Step 3: Implement.** `genCode` uses `crypto.getRandomValues`. `createLantern` and `joinLantern` each write everything, including the profile, in one batch; joining uses `arrayUnion` and a `memberNames.{uid}` field update because a joiner can't read the Lantern first. `replaceCode` uses `runTransaction` and re-reads `codeVersion` inside it. Default names stay `'You'` (create) and `'Partner'` (join).
- [ ] **Step 4: Point `db.js` at the new functions** and delete its old `genCode`, create and join bodies.
- [ ] **Step 5: Run `npm test` and `npm run build`.** Expected: PASS, and the build succeeds.
- [ ] **Step 6: Commit** `feat: join, create and re-code Lanterns through checked invites`.

### Task 3: What members see

**Files:** Modify `WorkspaceContext.jsx`, `AppShell.jsx`, `AppShell.module.css`, `WorkspaceSetup.jsx`, `WorkspacePicker.jsx`, `Updates.jsx`, `CLAUDE.md`, `README.md`.

**Interfaces:**
- Consumes: `replaceInviteCode(wsId, options)` from Task 2.
- Produces: `onNewCode(): Promise<void>` on the workspace context.

- [ ] **Step 1: Renew old codes on load.** In `WorkspaceContext`, for each valid Lantern without `codeVersion: 2`, call `replaceInviteCode(id, { onlyIfOld: true })` and use the returned code. If it fails, log it and carry on with the existing code.
- [ ] **Step 2: Add `onNewCode`**, which replaces the current Lantern's code and updates both `workspaceInfo` and `workspaces`.
- [ ] **Step 3: Add the "↻ New code" button** under the code in the `AppShell` popover, styled like `.copyUrlBtn`. Confirm text: `Make a new invite code? The old one will stop working. Everyone already here stays.` While working it is disabled; on failure it shows `Could not make a new code. Please try again.`
- [ ] **Step 4: Fix the stuck button** in both `handleJoin` functions: catch the re-thrown error (the context already shows it) and reset `working` in `finally`.
- [ ] **Step 5: Add an Updates entry** dated `December 29, 2026`:
  - `Lanterns are more private: only members can see a Lantern, and joining needs its current invite code.`
  - `Every Lantern has a new invite code. Old codes no longer work; everyone already in a Lantern stays in.`
  - `New code button: tap the lantern at the top to replace your invite code any time.`
- [ ] **Step 6: Update `CLAUDE.md` and `README.md`:** the `invites` and `joins` records, `codeVersion`, `lanterns.js`, and `npm test`.
- [ ] **Step 7: Check it in a browser** against the local database and a local sign-in emulator, on a phone-sized screen: create a Lantern; join from a second account; press "New code"; confirm the old code is refused and the button recovers; open a Lantern that has an old code; open one with the stopgap rules loaded and confirm the member still gets in.
- [ ] **Step 8: Run `npm test`, `npm run build` and `npm run lint`.** Expected: PASS, build succeeds, and no more than 33 lint problems.
- [ ] **Step 9: Commit** `feat: new invite codes, New code button, join button recovers`.

---

## Release (done by the app's owner, with step-by-step help)

1. Paste the live rules for comparison, then publish the stopgap rules.
2. Push the branch and review it.
3. On the computer that has the app's `.env.local` file: run `npm run build` and check it succeeds, publish the final rules with `firebase deploy --only firestore:rules`, then the app with `firebase deploy --only hosting`.
4. Open the app and check the code changed. Join with a second account using the new code, and confirm the old code is refused.
5. If anything is wrong, publish the stopgap rules again.
