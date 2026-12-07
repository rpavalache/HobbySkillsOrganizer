# Hobby Skills Organizer — Design

Date: 2026-12-08
Status: Draft, awaiting approval

## Intent and why

A personal app for tracking what the owner learns in movement hobbies: salsa and
bachata moves, MMA and BJJ techniques, and others added later. When a new move is
shown in class, the owner logs it right away, files it by position/category and
level, and attaches video where they have one (they already have salsa and bachata
videos of moves). They build **learning paths**: ordered lists of moves to learn.
Progress is shown through a status on each move.

The owner uses an iPhone but has no Mac, so a native iOS app can't be published.
The app is therefore a **responsive website installable to the Home Screen (PWA)**
that works on both phone and desktop browsers.

## Goals

- Log a new move in a few seconds from a phone (at class or right after).
- Organize moves per hobby by **category** (e.g. close position, guard) and
  **level** (basic / intermediate / advanced).
- Attach videos stored on the phone and play them inside the app.
- Build and follow **learning paths** (ordered moves, with the next one to learn
  highlighted).
- Show progress through move statuses: **To learn → Learning → Learned**.
- Work offline; installable on iOS from Safari (Share → Add to Home Screen).
- Responsive: equally usable on phone and desktop.

## Non-goals (for now)

- Sync between devices, accounts, or cloud storage. Each device keeps its own data.
  The design must not block adding sync later (option C, see Approaches).
- Practice logging / history of when moves were practiced (owner decided statuses
  are enough).
- Sharing with other people, social features.
- Native app store distribution.
- Video editing/trimming, transcoding.
- Using desktop as a second editing device. **The phone is the main and, for now,
  only device** (owner's decision). The app must still be responsive and work in
  desktop browsers, but no cross-device workflow is designed; online sync may come later.

## Anti-goals (would count as failure even if it "works")

- **Losing the owner's data silently** (e.g. iOS evicting storage without warning,
  an import wiping data without confirmation).
- Adding a move being slow or form-heavy, so the owner stops logging at class.
- Requiring sign-up or an internet connection to use it.

## Constraints

- iOS Safari / Home Screen web app is the primary target. A web app **cannot keep a
  reference to a file in Photos or Files**: picked videos must be **copied into the
  app's own storage** (IndexedDB). This duplicates storage on the phone, and removing
  the Home Screen app deletes its data, hence export/backup is a day-one feature.
- Must request persistent storage (`navigator.storage.persist()`) and show storage
  usage (`navigator.storage.estimate()`), so the owner can see how much space videos use.
- Hosted as static files over HTTPS (needed for PWA + service worker).
- No Mac available: no Xcode, no native wrappers.
- **Expected volume: 50–100 video clips** (owner's estimate). Length unknown; iPhone
  clips are roughly 10–170 MB per minute depending on resolution, so plan for a total
  of **1–5 GB**. Videos must be written to IndexedDB one at a time (no loading all
  into memory), and export must not build one giant zip in memory (see Backup).
- **Origin is permanent.** IndexedDB data is tied to the exact origin, so the hosting
  address is chosen once and never changed (moving host = data left behind).

## Approaches considered

- **A. Plain HTML/CSS/JS, no framework.** Simplest to host, but the screens (lists,
  filters, reorderable paths, video playback) become hard to maintain. Rejected.
- **B. React + TypeScript + Vite PWA, all data local in IndexedDB.** Covers every
  goal, fast to build, free static hosting, can grow into sync later. **Chosen by
  the owner, with React.**
- **C. B plus online account and cloud sync (e.g. Supabase).** Gives phone↔desktop
  sync and cloud video backup, but adds sign-in, outside dependency, and small free
  video storage. Deferred; data layer in B should be isolated so C can be added later.

## Decided by the owner

- Fully web, responsive, installable PWA (no native app).
- React (approach B).
- Videos come from the phone's local storage at first.
- Moves organized by position/category and by level (basic, intermediate, …).
- Roadmap = **learning path** (ordered moves to learn).
- Progress = **statuses only**, no practice log.
- The phone is the only device for now; online sync possibly later.
- 50–100 video clips expected.

## Product design

### Concepts / data model

- **Hobby**: `id, name, order, createdAt`. Seeded with Salsa, Bachata, MMA, BJJ.
  The owner can add, rename, reorder, delete hobbies. Deleting a hobby that has
  moves asks for confirmation and deletes its moves, paths, and videos.
- **Category** (belongs to a hobby): `id, hobbyId, name, order`. Seeded per hobby
  (*my call; editable*):
  - Salsa: Close position, Open position, Shines / footwork, Turns & spins, Styling
  - Bachata: Close position, Open position, Footwork, Turns, Sensual / body movement
  - MMA: Striking, Clinch, Takedowns, Ground & pound, Defense
  - BJJ: Guard, Half guard, Mount, Side control, Back, Takedowns, Submissions, Escapes
  The owner can add, rename, reorder, delete categories. Deleting a category that
  has moves moves them to "Uncategorized" (no data loss).
- **Level**: fixed set: Basic, Intermediate, Advanced (*my call: fixed, not editable*).
- **Move**: `id, hobbyId, categoryId | null, name, level | null, status, notes,
  videoIds[], createdAt, updatedAt`.
  - `status` ∈ `to_learn | learning | learned`. A newly logged move defaults to
    **Learning** (*my call: you log a move when it's shown to you*); a move added
    from a path as a future step defaults to **To learn**.
  - A move may have **zero or more videos** (*my call*).
- **Video**: `id, moveId, blob, mimeType, fileName, sizeBytes, durationSec?,
  thumbnailBlob?, createdAt`. Stored in a separate IndexedDB table from moves so
  move lists load fast without pulling video data.
- **Learning path**: `id, hobbyId, name, description, steps: moveId[] (ordered),
  createdAt, updatedAt`. A move can appear in several paths. A future step that
  hasn't been learned yet is just a Move with status To learn (and minimal info),
  not a separate placeholder type. Removing a step from a path does not delete the move.
  Deleting a move removes it from all paths.

### Screens

Mobile: bottom tab bar (Home, Moves, Paths, Settings) and a prominent **+ New move**
button. Desktop: sidebar navigation, content wider (e.g. list + detail side by side).

1. **Home / Overview**: a card per hobby with counts by status (e.g. "12 learned,
   3 learning, 8 to learn") and a progress bar; "Continue" shortcuts to the next
   step of up to 3 paths that still have unlearned steps, most recently updated first
   (*my call; no "active" flag needed*).
2. **Hobby moves list**: moves grouped by category; each row shows name, level badge,
   status, video indicator. Filters: level, status; text search by name/notes.
   Quick status change from the row (tap the status to cycle or pick).
   Breakdown of counts by category and level.
3. **New move (quick add)**: only **name** and **hobby** required (hobby defaults to
   the last one used). Optional: category, level, status, notes, videos. Video picker
   via `<input type="file" accept="video/*" multiple>`, which on iOS offers the photo
   library, Files, or recording with the camera. Save should be possible in under
   ~10 seconds.
4. **Move detail / edit**: video player(s) (inline, native controls, `playsinline`),
   all fields editable, list of paths this move is in, delete move (with confirmation).
5. **Paths list** (per hobby, or all): name, "5 / 9 learned" progress.
6. **Path detail**: ordered steps with ✓ / ▶ next / ○ markers, category and level per
   step. The "next" step is the first step whose move is not Learned. Edit mode:
   reorder (drag handle **and** up/down buttons, since drag on touch is unreliable),
   add an existing move, or add a new move inline (name + level → created as To learn),
   remove a step.
7. **Settings**: manage hobbies and categories; storage used (total, by videos);
   persistent-storage status; **Export backup** / **Import backup**; theme follows
   system (light/dark).

### Backup (export/import)

- **Export**: `.zip` files containing `data.json` (all hobbies, categories, moves,
  paths, video metadata, schema version, export id) and a `videos/` folder.
  - **Data-only export** (no videos): small, quick, recommended for frequent backups.
  - **Full export with videos**: split into **parts of at most ~500 MB** each
    (`backup-<date>-part1of3.zip`, …), built one part at a time, each part carrying
    a copy of `data.json` and a subset of videos (*my call, because 1–5 GB in one zip
    can crash Safari on iPhone*). Videos are stored uncompressed in the zip.
  - Saved through the browser download / iOS share sheet (to Files, iCloud Drive, etc.).
- **Import**: reads one or more parts and **replaces all moves, paths, hobbies and
  categories** after an explicit confirmation showing what will be replaced
  (*my call: replace, not merge; fine because the phone is the only device*).
  - **Existing videos are kept** if the backup references them (matched by video id)
    but doesn't contain their file, e.g. a data-only backup. Only videos no longer
    referenced by any move are deleted, and the confirmation states how many.
  - Parts can be imported in any order; a video in the data but missing from all
    imported parts and from the device is shown on the move as "video missing".
- Settings shows a gentle reminder if the last export is older than 30 days or never
  done (*my call*).

### PWA / iOS

- Web app manifest (name, icons incl. Apple touch icon, `display: standalone`,
  theme color), service worker caching the app shell so it opens offline.
- Request persistent storage on first video save; show result in Settings.
- Respect iPhone safe areas (`env(safe-area-inset-*)`).
- Safari and the installed Home Screen app have **separate storage** on iOS, and
  Safari-tab data can be cleared after ~7 days without use. So when running on iOS
  **not** in standalone mode, show a **persistent banner** (not dismissible forever):
  "Install to Home Screen first — data added here won't appear in the installed app",
  with Share → Add to Home Screen instructions (*my call*).
- Video playback: iPhone videos are often HEVC `.mov`, which some desktop browsers
  can't play. If a video fails to load, show "This video can't play on this device"
  instead of a broken player.
- Adding a single video larger than 300 MB shows a warning with its size before
  saving (*my call*).

### Technical decisions (my calls)

- React + TypeScript + Vite; `vite-plugin-pwa` for manifest/service worker.
- IndexedDB via **Dexie**; all DB access behind a small repository module so a sync
  layer (approach C) can be added later without touching UI code.
- Routing: hash-based router (works on GitHub Pages without server rewrites).
- Hosting: **GitHub Pages** at `https://<username>.github.io/<repo>/`, deployed by a
  GitHub Actions workflow. Needs the owner's GitHub account; on the free plan the
  code repo is public (code only, the owner's data never leaves the phone).
  Vite `base`, manifest `scope`/`start_url` and service-worker scope set to `/<repo>/`.
  This address is permanent once real data exists (see Constraints).
- Tests: Vitest + React Testing Library, `fake-indexeddb` for data-layer tests.
- UI language: English.

## Left to the builder

- Styling approach (CSS modules, Tailwind, etc.), visual design, icons, app icon.
- Component structure, state management (React state + Dexie live queries is enough).
- Zip library choice (e.g. fflate / client-zip) and how each export part is streamed.
- Thumbnail generation for videos (e.g. first frame via canvas), or none.
- Exact drag-and-drop library for reordering.
- Empty states, onboarding copy, micro-interactions.
