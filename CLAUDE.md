# The Goldenest Lantern — CLAUDE.md

> New Orleans travel planner PWA for small groups (up to 10). Each group is a "workspace" in code and a "Lantern" in the app. Trips and ratings belong to a workspace; the facts about places are shared by all of them.

---

## How we work on this app

The owner isn't a programmer. Use plain English, and follow this for every new feature or change:

1. **Talk it through first.** Say what will change and what it affects, and get a yes to a short design before building (superpowers: brainstorming, then writing-plans).
2. **Build and test on a branch.** Run `npm test` and `npm run build`. **Merging to `main` publishes the live app** (`.github/workflows/publish.yml`), so ask first. If `firestore.rules` or `storage.rules` changed, the owner publishes the rules in Firebase before the merge.
3. **Walk through what changed,** and update the notes in the same change.

**The notes** live outside this repo, in the owner's main Obsidian vault on their computer: `OneDrive\Documents\Obsidian Vault\Goldenest Lantern` in their user folder, starting at `Goldenest Lantern.md`. Read them before starting work. With every change, add an entry to `Changes.md` and update the screen or How it works note it affects. Record choices in `Decisions.md` and loose ends in `Open questions.md`. Save designs and plans in `Designs/`, not in `docs/`. Several apps share the vault and some note names repeat, so link with the full path: `[[Goldenest Lantern/Decisions|Decisions]]`.

**Can't reach the vault** (a cloud session, for example)? Don't recreate `docs/`. Give the owner the note text at the end, so a chat on their computer can add it. Changes people will notice also go in `src/components/Updates.jsx`.

**This repo is public.** Keep names, trip details, invite codes and unfixed security problems out of it.

---

## Tech Stack

| Layer | Library / Version |
|---|---|
| Build tool | Vite 8 |
| UI | React 19 + React Router DOM v7 |
| Styling | CSS Modules (no Tailwind, no component library) |
| Database & Auth | Firebase 12 — Firestore + Auth (Google, or email and password) |
| Hosting | Firebase Hosting → goldenest-lantern.web.app |
| Maps | `@googlemaps/js-api-loader` v1.16.10 |

---

## Commands

```bash
npm run dev        # local dev server
npm run build      # production build → dist/
npm test           # database rules + joining, on a local test database (needs Java 21+)
firebase deploy --only firestore:rules   # publish firestore.rules
firebase deploy --only storage   # publish storage.rules (photo uploads)
firebase deploy --only hosting   # deploy by hand; normally merging to main does this
git add -A && git commit -m "..." && git push   # push to GitHub
```

---

## Environment Variables

Stored in `.env.local` (gitignored — never commit this file).

```
VITE_GOOGLE_MAPS_KEY=...    # Google Maps API key — enables Places search, map view, geocoding
```

If this key is missing, all Google Maps features gracefully hide themselves (guarded by `MAPS_KEY_SET` export from `src/lib/googlePlaces.js`).

---

## Firestore Data Model

```
places/{placeId}         — GLOBAL place facts: name, address, neighborhood, website,
                           hours, location, categories, vibe, photoUrl,
                           googlePlaceId. Shared across all workspaces. Older ones may
                           still hold googlePhotoUrl: never show it (see below).

workspaces/{workspaceId}/
  placeViews/{placeId}   — Per-workspace opinions on a place: status, notes, bestFor,
                           recommendedBy, recommendationContext, visitHistory.
                           placeId matches a global places/{placeId} document.
  people/{personId}      — people who recommend places
  trips/{tripId}         — trips with itinerary, logistics, and post-trip log

userProfiles/{uid}/
  workspaceIds[]         — the workspaces this user belongs to
  joinedAt

workspaces/{workspaceId}/
  members[]              — array of UIDs
  memberNames{}          — map of uid → display name
  inviteCode             — 6-char uppercase code for joining
  codeVersion            — 2 once the code is one the rules check; older workspaces
                           get a new code the next time a member opens the app
  joins/{uid}            — { code } a member joined with; the rules compare it
                           with inviteCode

invites/{CODE}           — { workspaceId } the workspace a code opens. Can be looked
                           up by exact code, never listed.
```

### Place fields (key ones)
- `status` — `want_to_try | never_again | meh | liked | loved | must_go` (`tried_liked` is the old name for `liked`)
- `categories[]` — ids from `CATEGORIES` in `constants.js`
- `neighborhood` — from `NEIGHBORHOODS` list in `constants.js`
- `location` — `{ lat, lng }` — set from Google Places or geocoder, used for map view
- `visitHistory[]` — `{ tripId, tripLabel, date, rating, notes }` — populated after trips

### Trip fields (key ones)
- `itinerary[]` — array of day objects `{ day, date, slots[] }`
- `slots[]` — `{ placeId, placeName, section, time, notes, reserved, suggested }` — `section` is `morning | afternoon | evening`; `placeId: '__custom__'` = typed-in stop; `suggested: true` = engine-generated, `false` = manually placed
- `accommodations[]` — `{ name, neighborhood, checkIn, checkOut }`; older trips have `accommodation` and `accommodationHood`
- `planningMode`, `planMonth` — `month` mode is for trips without exact dates
- `wishlist[]` — `{ placeName, notes }` places and ideas not yet on a day
- `arrivalTime`, `departureTime` — HH:MM (24h, from `<input type="time">`)
- `travelTimeFromAirport`, `travelTimeToAirport` — minutes (number)
- `status` — `upcoming | completed`
- `log[]` — post-trip entries `{ placeId, placeName, date, rating, notes }`

---

## Key Files

### `src/lib/constants.js`
All dropdown lists. **Keep these alphabetically sorted** (except `Other` always last in NEIGHBORHOODS).
- `CATEGORIES` — 15 place categories with id, label, icon
- `NEIGHBORHOODS` — 15 neighborhood options
- `BEST_FOR` — 9 occasion tags
- `TRIP_VIBES` — 6 trip mood options
- `VIBE_OPTIONS` — 3 overall vibes
- `STATUS_META` — display config (label, icon, color) for each place status

### `src/lib/placeSchema.js`
Canonical shape of a place document. `EMPTY_PLACE` is the default state for `PlaceForm`. Update this when adding new place fields.

### `src/lib/db.js`
All Firestore reads and writes. Every page goes through these functions — nothing talks to Firestore directly.
- `getPlaces / getPlacesWithViews / addPlace / updatePlace / deletePlace`
- `getTrips / addTrip / updateTrip / deleteTrip / copyTripToWorkspace`
- `getPeople / addPerson / updatePerson / deletePerson`
- `createWorkspace / joinWorkspace / replaceInviteCode / getUserWorkspaces / getWorkspaceInfo / watchWorkspace`

### `src/lib/placeStore.js`
Saves places. Every workspace sees every place, but only the one in a place's `addedBy` can change or remove it. Places with no `addedBy` are looked after by the workspace in `settings/places` `{ caretaker }`, set by hand in the Firebase console. `firestore.rules` enforces it. Takes `db`, like `lanterns.js`.
- `createPlace / savePlace / removePlace / canChangePlace / getCaretaker`

### `src/lib/lanterns.js`
Creates, joins and re-codes a workspace ("Lantern"). Each takes `db` so `tests/` can run it against a local database; pages use the wrappers in `db.js`.
- `createLantern / joinLantern / replaceCode / genCode`

### `src/lib/googlePlaces.js`
Google Maps API loader wrapper. Loads each library lazily and caches it.
- `loadPlacesLib()` — for autocomplete (PlaceForm, AccommodationSearch)
- `loadMapsLib()` / `loadMarkerLib()` — for the map view (PlacesMap)
- `geocodeAddress(address)` — geocodes a string, appends "New Orleans, LA"
- `findGooglePhoto(place)` — one photo for a place someone has opened
- `MAPS_KEY_SET` — boolean, used to gate all Google features

Uses **Google Places New API**: `AutocompleteSuggestion.fetchAutocompleteSuggestions()` and `place.fetchFields()`. Not the legacy Places API.

### `src/lib/itinerary.js`
Time helpers (used by the trip pages) and an itinerary suggestion engine. **Nothing calls the engine at the moment:** its buttons were removed in December 2026.
- `slotSection(slot)` — morning, afternoon or evening; works it out from the time for older slots.
- `generateItinerary(allPlaces, trip)` — fills empty slots for all days. Respects arrival/departure time windows (subtracts travel time to/from airport). Manual slots (`suggested !== true`) are always preserved and never overwritten.
- `swapSuggestion(allPlaces, trip, dayIdx, slotIdx)` — replaces one suggested slot with the next best alternative.
- `parseTime(timeStr)` — converts both 12h (`"3:00 PM"`) and 24h (`"15:00"`) to minutes since midnight. Returns `Infinity` for empty/invalid strings.

**Suggestion logic:** 4 TIME_SLOTS per day (11am, 2pm, 7pm, 10pm), each mapped to category types. Neighborhood groups rotate by day index. Priority scoring: `must_go: 10, loved: 8, want_to_try: 6, liked: 4, meh: 1`. `never_again` places are excluded.

---

## Pages

| Page | Route | What it does |
|---|---|---|
| `Login.jsx` | any, signed out | Google or email sign-in |
| `WorkspaceSetup.jsx` | any, in no workspace | Create or join a workspace |
| `WorkspacePicker.jsx` | any, none selected | Choose a workspace |
| `OracleBoard.jsx` | `/` | The Oracle: card reading, Spirit Board, Updates |
| `Places.jsx` | `/places`, `/places/:placeId` | The Haunts: places, filters, map, Ghost Tour |
| `Trips.jsx` | `/trips` | The Journeys: trip list, Light the Lanterns |
| `TripSummary.jsx` | `/trips/:tripId/summary` | One trip: edit, day planner, maps, print, copy |
| `People.jsx` | none | The Court. Not reachable in the app |

---

## Components

```
src/components/
  AppShell.jsx              — header, members and invite code menu, profile menu
  NavCards.jsx              — the three page cards
  Updates.jsx               — in-app list of what's new
  GhostLayer.jsx            — drifting ghosts on the Spirit Board
  games/                    — LightTheLanterns, GhostTour
  places/                   — PlaceCard, PlaceDetail, PlaceForm, PlacesMap
  people/                   — PersonCard, PersonForm (only used by People.jsx)
  trips/
    TripCard.jsx            — card in the trip list
    TripForm.jsx            — add/edit a trip
    TripPlanner.jsx         — day-by-day plan, edited in place
    DayMap.jsx, SummaryMap.jsx — maps of a day's stops
    CopyTripDialog.jsx      — copy a trip to another workspace
    AccommodationSearch.jsx — Google Places search filtered to lodging
```

---

## Non-Obvious Implementation Details

**Google photos cost money**
Google bills every photo that loads, and doesn't allow saving photo links. So lists and trip pages show only `photoUrl` (uploads), and `PlaceDetail` fetches one Google photo when it opens. Only Google's place ID is saved. The lookup in `src/lib/googlePhoto.js` asks for just the `id`, then just `photos`, because those two requests are free; asking for more fields isn't. `tests/googlePhotos.test.mjs` checks this.

**Slot index tracking (TripForm + TripPlanner)**
Slots are sorted chronologically for *display* but stored in insertion order in Firestore. Any operation that mutates a slot (update, remove, swap) must use the *original array index* before sorting. In TripForm, slots are mapped to `{ slot, si }` pairs before sorting so `si` (original index) is always available. Same pattern in TripPlanner with `origIdx`.

**`suggested` flag**
`suggested: true` = placed by the engine. `suggested: false` (or absent) = manually placed. `generateItinerary` clears all `suggested: true` slots and regenerates them, but never touches `suggested: false` slots. This is how "keep your manual picks" works.

**24h time from `<input type="time">`**
The browser returns `"HH:MM"` format. `parseTime` handles this because without AM/PM it treats the hour as-is (e.g. `"15:00"` → 900 min). No conversion needed.

**Google Maps `mapId`**
`PlacesMap` uses `mapId: 'DEMO_MAP_ID'` which is required for `AdvancedMarkerElement`. If switching to a production map ID, set it in the Google Cloud Console and update the `mapId` in `PlacesMap.jsx`.

**Neighborhood detection**
`detectNeighborhood()` in `constants.js` uses coordinates first (`neighborhoods.js`), then looks for key substrings in the address. If a new area needs to be recognized, add a `[substring, label]` pair to the `checks` array.

**Firestore workspace isolation**
Reads and writes of a workspace's data use `wsCol(workspaceId, collection)` and `wsDoc(workspaceId, collection, id)`. The `workspaceId` comes from `WorkspaceContext`. Places are the exception: `splitPlaceData` in `db.js` sends facts to the global `places/{id}` and opinions to `placeViews/{id}`. Editing or deleting a place's facts affects every workspace.

**Joining a workspace**
Only members can read a workspace, so someone joining can't look at it first. `joinLantern` finds the id through `invites/{CODE}`, then in one batch saves the code to `joins/{uid}` and adds the user. `firestore.rules` allows that only if the code is current and nothing else changes. Changing any of these three needs the other two checked: run `npm test`.

---

## What the app does

See the notes in the vault, described at the top of this file.
