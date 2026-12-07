# Hobby Skills Organizer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A responsive, offline, installable web app (PWA) for logging hobby moves (salsa, bachata, MMA, BJJ, …) by category, level and status, with videos stored on the phone, learning paths, and zip backups.

**Architecture:** Static Vite + React + TypeScript single-page app, hash-routed, hosted on GitHub Pages. All data lives in IndexedDB via Dexie, accessed only through repository modules in `src/data/` (so a sync layer can be added later). Pure logic (stats, filters, backup part planning) lives in plain modules with unit tests; UI reads data with `useLiveQuery`.

**Tech Stack:** Node 24, Vite, React 18, TypeScript (strict), react-router-dom (HashRouter), Dexie + dexie-react-hooks, fflate (zip), @dnd-kit/sortable (reorder), vite-plugin-pwa, Vitest, @testing-library/react, fake-indexeddb, jsdom.

**Spec:** `docs/superpowers/specs/2026-12-08-hobby-skills-organizer-design.md`

## Global Constraints

- UI language: English. Levels fixed: `Basic`, `Intermediate`, `Advanced`. Statuses: `To learn`, `Learning`, `Learned` (stored as `to_learn | learning | learned`).
- New move default status `learning`; a move created as a path step defaults to `to_learn`.
- Only **name** and **hobby** are required to create a move; hobby defaults to the last one used.
- Deleting a category moves its moves to "Uncategorized" (`categoryId: null`); never deletes moves.
- Deleting a move removes it from all paths and deletes its videos. Removing a path step never deletes the move.
- Videos are Blobs in their own Dexie table (`videos`), never embedded in `moves`; written one at a time.
- Large-video warning threshold: **300 MB** (`300 * 1024 * 1024`). Backup part max: **500 MB** (`500 * 1024 * 1024`). Backup reminder: last export older than **30 days** or never.
- Import **replaces** hobbies, categories, moves, paths; keeps device videos the backup references but doesn't contain; deletes only unreferenced videos; always behind an explicit confirmation.
- Hosting: `https://<username>.github.io/HobbySkillsOrganizer/` — Vite `base: '/HobbySkillsOrganizer/'`; this origin is permanent.
- Must work in iOS Safari standalone mode: `playsinline` videos, `env(safe-area-inset-*)` padding, no features requiring a native app.
- Data-layer tests run in the `node` Vitest environment (`// @vitest-environment node` at file top) because jsdom's `Blob` can't be cloned into fake-indexeddb; UI tests run in `jsdom`.

## Review Focus

1. **Blank or whitespace-only move/hobby/category/path names** → rejected with "Name is required"; duplicate names are allowed. (Task 2, Task 3)
2. **Deleting a move that sits in one or more paths** → removed from every path's `steps`; path progress and "next" recompute without gaps. (Task 3, Task 5)
3. **Importing a bad file** (not a zip, zip without `data.json`, wrong `schemaVersion`, or parts from different exports) → clear error message and **no data changed**. (Task 7)
4. **Storage full while saving a video** (`QuotaExceededError`) → the move stays saved, `move.videoIds` is unchanged, and the user sees "Not enough storage to save this video". (Task 4, Task 9)
5. **Video that can't be played (HEVC on desktop) or whose record is missing after a partial import** → "This video can't play on this device" / "Video missing" instead of a broken player; object URLs are revoked on unmount. (Task 9)

---

### Task 1: Project scaffold, test setup, git

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/app/App.tsx`, `src/index.css`, `src/test/setup.ts`, `src/app/App.test.tsx`, `.gitignore`

**Interfaces:**
- Produces: `npm test` (Vitest, default env `jsdom`, setup file `src/test/setup.ts` importing `@testing-library/jest-dom/vitest` and `fake-indexeddb/auto`), `npm run build`, `npm run dev`. `App` component exported from `src/app/App.tsx`.

- [ ] **Step 1:** `git init` in the project root; scaffold with `npm create vite@latest . -- --template react-ts` (keep existing `docs/`), then install: `dexie dexie-react-hooks react-router-dom fflate @dnd-kit/core @dnd-kit/sortable` and dev: `vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event fake-indexeddb vite-plugin-pwa @vite-pwa/assets-generator`.
- [ ] **Step 2:** Set `base: '/HobbySkillsOrganizer/'` and a `test` block (`environment: 'jsdom'`, `setupFiles: ['src/test/setup.ts']`) in `vite.config.ts`. Add `"test": "vitest run"` to scripts. Add `viewport-fit=cover` to the viewport meta in `index.html`.
- [ ] **Step 3: Write the failing test** `src/app/App.test.tsx`:

```tsx
it('renders the app name', () => {
  render(<App />);
  expect(screen.getByText('Hobby Skills')).toBeInTheDocument();
});
```

- [ ] **Step 4:** Run `npm test` → FAIL (text not found).
- [ ] **Step 5:** Make `App` render a heading "Hobby Skills" (placeholder; replaced in Task 8).
- [ ] **Step 6:** Run `npm test` → PASS; `npm run build` → exits 0.
- [ ] **Step 7: Commit** `git add -A && git commit -m "chore: scaffold Vite React TS app with Vitest"` (spec and plan included).

---

### Task 2: Types, Dexie schema, seed data, hobby & category repos

**Files:**
- Create: `src/data/types.ts`, `src/data/db.ts`, `src/data/seed.ts`, `src/data/hobbies.ts`, `src/data/meta.ts`, `src/data/validate.ts`
- Test: `src/data/hobbies.test.ts`, `src/test/resetDb.ts`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  export type Level = 'basic' | 'intermediate' | 'advanced';
  export type Status = 'to_learn' | 'learning' | 'learned';
  export const LEVELS: Level[]; export const STATUSES: Status[];
  export const LEVEL_LABEL: Record<Level, string>;   // 'Basic' | 'Intermediate' | 'Advanced'
  export const STATUS_LABEL: Record<Status, string>; // 'To learn' | 'Learning' | 'Learned'
  export interface Hobby { id: string; name: string; order: number; createdAt: number }
  export interface Category { id: string; hobbyId: string; name: string; order: number }
  export interface Move { id: string; hobbyId: string; categoryId: string | null; name: string; level: Level | null; status: Status; notes: string; videoIds: string[]; createdAt: number; updatedAt: number }
  export interface VideoRecord { id: string; moveId: string; blob: Blob; mimeType: string; fileName: string; sizeBytes: number; createdAt: number }
  export type VideoMeta = Omit<VideoRecord, 'blob'>;
  export interface LearningPath { id: string; hobbyId: string; name: string; description: string; steps: string[]; createdAt: number; updatedAt: number }
  ```
- Produces (`db.ts`): `class AppDB extends Dexie` with tables `hobbies: 'id, order'`, `categories: 'id, hobbyId'`, `moves: 'id, hobbyId, categoryId, status, updatedAt'`, `videos: 'id, moveId'`, `paths: 'id, hobbyId, updatedAt'`, `meta: 'key'` (`{ key: string; value: unknown }`); `export const db = new AppDB('hobby-skills')`.
- Produces (`meta.ts`): `getMeta<T>(key: string): Promise<T | undefined>`, `setMeta(key: string, value: unknown): Promise<void>`. Keys used across tasks: `'lastHobbyId'`, `'lastExportAt'`.
- Produces (`validate.ts`): `requireName(name: string): string` — trims; throws `Error('Name is required')` if empty.
- Produces (`seed.ts`): `SEED: { name: string; categories: string[] }[]` and `ensureSeeded(): Promise<void>` (inserts only when `hobbies` is empty). Seed values verbatim from spec:
  - Salsa: Close position, Open position, Shines / footwork, Turns & spins, Styling
  - Bachata: Close position, Open position, Footwork, Turns, Sensual / body movement
  - MMA: Striking, Clinch, Takedowns, Ground & pound, Defense
  - BJJ: Guard, Half guard, Mount, Side control, Back, Takedowns, Submissions, Escapes
- Produces (`hobbies.ts`): `addHobby(name): Promise<Hobby>`, `renameHobby(id, name): Promise<void>`, `reorderHobbies(ids: string[]): Promise<void>`, `deleteHobby(id): Promise<void>` (cascades categories, moves, their videos, paths), `addCategory(hobbyId, name): Promise<Category>`, `renameCategory(id, name)`, `reorderCategories(hobbyId, ids: string[])`, `deleteCategory(id)` (moves → `categoryId: null`). New items get `order = max + 1`. IDs via `crypto.randomUUID()`.
- Produces (`src/test/resetDb.ts`): `resetDb(): Promise<void>` — `db.delete()` then `db.open()`.

- [ ] **Step 1: Write failing tests** in `src/data/hobbies.test.ts` (`// @vitest-environment node`, `beforeEach(resetDb)`):

```ts
it('seeds four hobbies once', async () => {
  await ensureSeeded(); await ensureSeeded();
  expect((await db.hobbies.orderBy('order').toArray()).map(h => h.name)).toEqual(['Salsa','Bachata','MMA','BJJ']);
  const bjj = (await db.hobbies.toArray()).find(h => h.name === 'BJJ')!;
  expect(await db.categories.where({ hobbyId: bjj.id }).count()).toBe(8);
});
it('rejects blank names', async () => {
  await expect(addHobby('   ')).rejects.toThrow('Name is required');
});
it('deleting a category uncategorizes its moves', async () => {
  const h = await addHobby('Kizomba'); const c = await addCategory(h.id, 'Close');
  await db.moves.add({ id: 'm1', hobbyId: h.id, categoryId: c.id, name: 'Saida', level: null, status: 'learning', notes: '', videoIds: [], createdAt: 1, updatedAt: 1 });
  await deleteCategory(c.id);
  expect((await db.moves.get('m1'))!.categoryId).toBeNull();
});
it('deleting a hobby removes its categories, moves, videos and paths', async () => { /* add one of each, delete, assert all four tables have 0 rows for that hobby */ });
it('reorderHobbies sets order to array index', async () => { /* reorder 3 hobbies, assert orderBy('order') matches */ });
```

- [ ] **Step 2:** `npm test -- src/data` → FAIL (modules missing).
- [ ] **Step 3:** Implement the files above. `deleteHobby` runs in one `db.transaction('rw', [hobbies, categories, moves, videos, paths], …)`.
- [ ] **Step 4:** `npm test -- src/data` → PASS.
- [ ] **Step 5: Commit** `feat(data): schema, seed data, hobby and category repos`.

---

### Task 3: Move and learning-path repos

**Files:**
- Create: `src/data/moves.ts`, `src/data/paths.ts`
- Test: `src/data/moves.test.ts`, `src/data/paths.test.ts`

**Interfaces:**
- Consumes: `db`, types, `requireName`, `setMeta` (Task 2).
- Produces (`moves.ts`):
  - `interface NewMoveInput { hobbyId: string; name: string; categoryId?: string | null; level?: Level | null; status?: Status; notes?: string }`
  - `createMove(input: NewMoveInput): Promise<Move>` — default `status: 'learning'`, sets `setMeta('lastHobbyId', hobbyId)`.
  - `type MovePatch = Partial<Pick<Move, 'hobbyId' | 'categoryId' | 'name' | 'level' | 'status' | 'notes'>>`; `updateMove(id: string, patch: MovePatch): Promise<void>` — bumps `updatedAt`; validates name if present; when `hobbyId` changes and the patch has no `categoryId`, sets `categoryId: null` (old category belongs to the other hobby).
  - `deleteMove(id: string): Promise<void>` — deletes its videos, removes id from every path's `steps` (bump those paths' `updatedAt`).
  - `nextStatus(s: Status): Status` — `to_learn → learning → learned → to_learn`.
- Produces (`paths.ts`): `createPath(hobbyId, name, description = ''): Promise<LearningPath>`, `updatePath(id, patch: { name?: string; description?: string })`, `deletePath(id)`, `addStep(pathId, moveId)` (no-op if already a step), `addNewMoveStep(pathId, input: { name: string; level: Level | null; categoryId?: string | null }): Promise<Move>` (creates move with `status: 'to_learn'` in the path's hobby, appends), `removeStep(pathId, moveId)`, `moveStep(pathId, fromIndex: number, toIndex: number)`. Every mutation bumps `updatedAt`.

- [ ] **Step 1: Write failing tests** (`node` env, `resetDb`):

```ts
it('createMove defaults to learning and remembers the hobby', async () => {
  const m = await createMove({ hobbyId: 'h1', name: ' Hip roll ' });
  expect(m).toMatchObject({ name: 'Hip roll', status: 'learning', categoryId: null, level: null, notes: '', videoIds: [] });
  expect(await getMeta('lastHobbyId')).toBe('h1');
});
it('nextStatus cycles', () => {
  expect([nextStatus('to_learn'), nextStatus('learning'), nextStatus('learned')]).toEqual(['learning','learned','to_learn']);
});
it('deleteMove removes it from all paths', async () => {
  const a = await createMove({ hobbyId: 'h', name: 'A' }); const b = await createMove({ hobbyId: 'h', name: 'B' });
  const p1 = await createPath('h', 'P1'); const p2 = await createPath('h', 'P2');
  for (const p of [p1, p2]) { await addStep(p.id, a.id); await addStep(p.id, b.id); }
  await deleteMove(a.id);
  expect((await db.paths.get(p1.id))!.steps).toEqual([b.id]);
  expect((await db.paths.get(p2.id))!.steps).toEqual([b.id]);
});
it('addNewMoveStep creates a to_learn move', async () => {
  const p = await createPath('h', 'P');
  const m = await addNewMoveStep(p.id, { name: 'Body wave', level: 'intermediate' });
  expect(m.status).toBe('to_learn'); expect((await db.paths.get(p.id))!.steps).toEqual([m.id]);
});
it('moveStep reorders, removeStep keeps the move, addStep ignores duplicates', async () => { /* steps [a,b,c] → moveStep(0,2) → [b,c,a]; removeStep(b) → move b still in db; addStep(a) twice → one entry */ });
```

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(data): move and learning path repos`.

---

### Task 4: Video storage and device storage info

**Files:**
- Create: `src/data/videos.ts`, `src/data/storage.ts`, `src/domain/format.ts`
- Test: `src/data/videos.test.ts`, `src/domain/format.test.ts`

**Interfaces:**
- Consumes: `db`, `Move`, `VideoRecord` (Task 2).
- Produces (`videos.ts`):
  - `LARGE_VIDEO_BYTES = 300 * 1024 * 1024`; `isLargeVideo(sizeBytes: number): boolean` (`>` threshold).
  - `class StorageFullError extends Error` (message `'Not enough storage to save this video'`).
  - `addVideo(moveId: string, file: Blob, fileName: string): Promise<VideoRecord>` — in one rw transaction over `videos` + `moves`: put record, append id to `move.videoIds`. Maps `QuotaExceededError` (by `name`) to `StorageFullError`; on any failure neither table changes. Calls `requestPersistentStorage()` after success (fire-and-forget).
  - `deleteVideo(id: string): Promise<void>` (also removes from `move.videoIds`), `getVideo(id: string): Promise<VideoRecord | undefined>`.
- Produces (`storage.ts`): `requestPersistentStorage(): Promise<boolean>` (false when API missing); `getStorageInfo(): Promise<{ usage: number | null; quota: number | null; persisted: boolean; videoBytes: number }>` (`videoBytes` = sum of `sizeBytes`).
- Produces (`format.ts`): `formatBytes(n: number): string` — e.g. `0 → '0 B'`, `1536 → '1.5 KB'`, `314572800 → '300 MB'`, `5368709120 → '5 GB'` (1024-based, at most one decimal, trailing `.0` dropped).

- [ ] **Step 1: Write failing tests** (`videos.test.ts` in `node` env):

```ts
it('addVideo stores the blob and links it to the move', async () => {
  const m = await createMove({ hobbyId: 'h', name: 'A' });
  const v = await addVideo(m.id, new Blob(['abc'], { type: 'video/mp4' }), 'a.mp4');
  expect(v).toMatchObject({ moveId: m.id, mimeType: 'video/mp4', fileName: 'a.mp4', sizeBytes: 3 });
  expect((await db.moves.get(m.id))!.videoIds).toEqual([v.id]);
});
it('quota errors leave the move unchanged', async () => {
  const m = await createMove({ hobbyId: 'h', name: 'A' });
  vi.spyOn(db.videos, 'add').mockRejectedValueOnce(Object.assign(new Error('full'), { name: 'QuotaExceededError' }));
  await expect(addVideo(m.id, new Blob(['x']), 'x.mov')).rejects.toBeInstanceOf(StorageFullError);
  expect((await db.moves.get(m.id))!.videoIds).toEqual([]);
  expect(await db.videos.count()).toBe(0);
});
it('isLargeVideo uses 300 MB', () => {
  expect(isLargeVideo(300 * 1024 * 1024)).toBe(false); expect(isLargeVideo(300 * 1024 * 1024 + 1)).toBe(true);
});
```

  and `format.test.ts` asserting the four `formatBytes` examples above.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement (use `db.videos.add`, so the spy works). **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(data): video storage with quota handling, storage info`.

---

### Task 5: Progress stats, filtering and grouping

**Files:**
- Create: `src/domain/stats.ts`, `src/domain/filters.ts`
- Test: `src/domain/stats.test.ts`, `src/domain/filters.test.ts`

**Interfaces:**
- Consumes: types (Task 2).
- Produces (`stats.ts`):
  - `type StatusCounts = Record<Status, number>`; `countByStatus(moves: Move[]): StatusCounts`.
  - `countsBy(moves: Move[], key: 'categoryId' | 'level'): Map<string | null, StatusCounts>`.
  - `pathProgress(path: LearningPath, movesById: Map<string, Move>): { learned: number; total: number; nextIndex: number | null }` — `total` counts only steps whose move exists; `nextIndex` = index in `path.steps` of first existing step not `learned`, `null` if none.
  - `continueList(paths: LearningPath[], movesById: Map<string, Move>, limit = 3): { path: LearningPath; next: Move }[]` — paths with a next step, `updatedAt` desc, max `limit`.
- Produces (`filters.ts`):
  - `interface MoveFilter { level?: Level | null; status?: Status | null; query?: string }`; `filterMoves(moves: Move[], f: MoveFilter): Move[]` — `query` matches `name` or `notes`, case-insensitive, trimmed; empty values mean no filter.
  - `groupByCategory(moves: Move[], categories: Category[]): { category: Category | null; moves: Move[] }[]` — category `order`, then a `null` ("Uncategorized") group last; empty groups omitted; moves inside sorted by name (`localeCompare`).

- [ ] **Step 1: Write failing tests**, including:

```ts
it('pathProgress finds the first unlearned step', () => {
  const ms = [mv('a','learned'), mv('b','learning'), mv('c','to_learn')];
  expect(pathProgress(path(['a','b','c']), byId(ms))).toEqual({ learned: 1, total: 3, nextIndex: 1 });
  expect(pathProgress(path(['a']), byId(ms))).toEqual({ learned: 1, total: 1, nextIndex: null });
});
it('continueList keeps 3 most recent paths with a next step', () => { /* 5 paths, one fully learned; expect 3 ids by updatedAt desc */ });
it('filterMoves matches notes case-insensitively', () => { /* query 'HIP' matches notes 'hip action' */ });
it('groupByCategory puts Uncategorized last and skips empty categories', () => { /* … */ });
```

  (`mv`, `path`, `byId` are small local fixture helpers in the test file.)
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(domain): progress stats, filters, grouping`.

---

### Task 6: Backup export (data-only and split full export)

**Files:**
- Create: `src/backup/format.ts`, `src/backup/parts.ts`, `src/backup/export.ts`, `src/backup/share.ts`
- Test: `src/backup/parts.test.ts`, `src/backup/export.test.ts`

**Interfaces:**
- Consumes: `db`, types, `setMeta` (Task 2).
- Produces (`format.ts`): `BACKUP_SCHEMA_VERSION = 1`; `PART_MAX_BYTES = 500 * 1024 * 1024`; `interface BackupData { schemaVersion: 1; exportId: string; exportedAt: number; hobbies: Hobby[]; categories: Category[]; moves: Move[]; paths: LearningPath[]; videos: VideoMeta[] }`; `videoEntryName(v: VideoMeta): string` → `` `videos/${v.id}${ext}` `` where `ext` is the original file extension (fallback `.mp4`).
- Produces (`parts.ts`): `planParts(videos: { id: string; sizeBytes: number }[], maxBytes: number): string[][]` — greedy in given order; start a new part when adding the next video would exceed `maxBytes`; a single video bigger than `maxBytes` gets its own part; empty input → `[[]]`.
- Produces (`export.ts`):
  - `buildBackupData(): Promise<BackupData>` (fresh `exportId`).
  - `exportDataOnly(): Promise<File>` — zip with only `data.json`, name `hobby-skills-YYYY-MM-DD-data.zip`.
  - `prepareFullExport(): Promise<{ total: number; buildPart(index: number): Promise<File> }>` — `buildPart(i)` zips `data.json` + that part's videos with fflate `Zip` + `ZipPassThrough` (stored, no compression), reading each video via `blob.stream()`; chunks collected into a `File` named `hobby-skills-YYYY-MM-DD-part{i+1}of{total}.zip`.
  - `markExported(): Promise<void>` → `setMeta('lastExportAt', Date.now())`; `getLastExportAt(): Promise<number | undefined>`; `needsBackupReminder(lastExportAt: number | undefined, now: number): boolean` (true if undefined or older than 30 days).
- Produces (`share.ts`): `saveFile(file: File): Promise<void>` — `navigator.share({ files: [file] })` when `navigator.canShare?.({ files: [file] })`, else anchor download via object URL. Must be called from a user gesture (one tap per part in the UI).

- [ ] **Step 1: Write failing tests**:

```ts
// parts.test.ts
it('splits greedily under the limit', () => {
  expect(planParts([{id:'a',sizeBytes:300},{id:'b',sizeBytes:150},{id:'c',sizeBytes:100},{id:'d',sizeBytes:600}], 500))
    .toEqual([['a','b'],['c'],['d']]);
});
it('no videos still gives one part', () => { expect(planParts([], 500)).toEqual([[]]); });
// export.test.ts (node env): seed a move with a 3-byte video, prepareFullExport → total 1;
// unzipSync(new Uint8Array(await (await buildPart(0)).arrayBuffer())) has 'data.json' (schemaVersion 1, 1 move, 1 video meta without blob)
// and `videos/<id>.mp4` with bytes 'abc'; exportDataOnly() zip has only 'data.json'.
it('needsBackupReminder after 30 days', () => {
  const day = 86_400_000;
  expect(needsBackupReminder(undefined, 0)).toBe(true);
  expect(needsBackupReminder(0, 30 * day)).toBe(false);
  expect(needsBackupReminder(0, 30 * day + 1)).toBe(true);
});
```

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(backup): data-only and split full export`.

---

### Task 7: Backup import (replace, keep referenced videos)

**Files:**
- Create: `src/backup/import.ts`
- Test: `src/backup/import.test.ts`

**Interfaces:**
- Consumes: `BackupData`, `BACKUP_SCHEMA_VERSION`, `videoEntryName` (Task 6); `db` (Task 2).
- Produces:
  - `class BackupError extends Error`. Messages (exact): `'This file is not a Hobby Skills backup'` (not a zip / no `data.json` / bad JSON), `'This backup was made by a newer version of the app'` (schemaVersion ≠ 1), `'These files come from different backups'` (differing `exportId`).
  - `readBackupFiles(files: File[]): Promise<{ data: BackupData; videoFiles: Map<string, Blob> }>` — streams each file through fflate `Unzip` (+ `UnzipInflate`), collecting `data.json` and `videos/*` entries; video map keyed by video id (filename without extension).
  - `interface ImportSummary { hobbies: number; moves: number; paths: number; videosAdded: number; videosKept: number; videosMissing: number; videosDeleted: number }`
  - `summarizeImport(data: BackupData, incomingVideoIds: Set<string>, deviceVideoIds: Set<string>): ImportSummary` — pure. For each video in `data.videos`: in incoming → added; else on device → kept; else missing. `videosDeleted` = device ids not in `data.videos`.
  - `applyImport(data: BackupData, videoFiles: Map<string, Blob>): Promise<void>` — (1) put incoming videos one at a time (record built from `data.videos` meta + blob); (2) one rw transaction: clear and bulk-add hobbies, categories, moves, paths; (3) delete videos whose id isn't in `data.videos`. Validation happens entirely in `readBackupFiles`, so a bad file never reaches `applyImport`.

- [ ] **Step 1: Write failing tests** (`node` env; build fixture zips with fflate `zipSync`):

```ts
it('data-only import keeps referenced device videos and deletes unreferenced ones', async () => {
  // device: move m1 with video v1, move m2 with video v2; backup data references only v1, contains no video files
  const { data, videoFiles } = await readBackupFiles([fileOf(zipSync({ 'data.json': json(backupWith({ videos: [meta('v1')] })) }))]);
  expect(summarizeImport(data, new Set(videoFiles.keys()), new Set(['v1','v2'])))
    .toMatchObject({ videosAdded: 0, videosKept: 1, videosMissing: 0, videosDeleted: 1 });
  await applyImport(data, videoFiles);
  expect((await db.videos.toArray()).map(v => v.id)).toEqual(['v1']);
});
it('rejects a non-zip file without touching data', async () => {
  await expect(readBackupFiles([new File(['hello'], 'x.zip')])).rejects.toThrow('This file is not a Hobby Skills backup');
});
it('rejects schemaVersion 2', async () => { /* … 'This backup was made by a newer version of the app' */ });
it('rejects parts from different exports', async () => { /* two zips with different exportId */ });
it('full import adds videos from parts and replaces moves', async () => { /* 2 parts, videos split; after apply both blobs present, old moves gone */ });
```

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(backup): import with replace and video keeping rules`.

---

### Task 8: App shell — routing, responsive layout, install banner

**Files:**
- Create: `src/app/AppLayout.tsx`, `src/app/platform.ts`, `src/components/InstallBanner.tsx`, `src/app/routes.tsx`, `src/app/layout.css`
- Modify: `src/app/App.tsx`, `src/main.tsx`, `src/index.css`
- Test: `src/app/platform.test.ts`, `src/app/App.test.tsx`

**Interfaces:**
- Consumes: `ensureSeeded`, `getMeta('lastHobbyId')`, `db.hobbies` (Task 2).
- Produces:
  - Routes (HashRouter): `/` Home, `/hobby/:hobbyId` moves list, `/moves/new` (query `?hobby=<id>`), `/moves/:moveId`, `/paths` (query `?hobby=<id>`), `/paths/:pathId`, `/settings`. Page components are placeholders here, filled by Tasks 9–12.
  - `isIOS(ua: string, maxTouchPoints: number): boolean` (iPhone/iPad/iPod, or "Macintosh" with `maxTouchPoints > 1`); `isStandalone(): boolean` (`matchMedia('(display-mode: standalone)')` or `navigator.standalone`); `shouldShowInstallBanner(ios: boolean, standalone: boolean): boolean` → `ios && !standalone`.
  - Layout: below 768px a fixed bottom tab bar (Home, Moves, Paths, Settings) and a floating **+ New move** button; at ≥768px a left sidebar with the same items plus the hobby list. "Moves" goes to `/hobby/<lastHobbyId or first hobby>`. Safe-area padding on top/bottom. Colors as CSS variables with a `prefers-color-scheme: dark` override.
  - `InstallBanner` text: "Install to Home Screen first — data added here won't appear in the installed app." plus "Tap Share, then Add to Home Screen." Not permanently dismissible (can be collapsed for the current page load only).
  - `App` calls `ensureSeeded()` on mount and shows nothing but a loading state until done.

- [ ] **Step 1: Write failing tests**: `isIOS` true for an iPhone UA and for `'Macintosh'` with 5 touch points, false for desktop Mac with 0; `shouldShowInstallBanner` truth table; `App.test.tsx` renders and finds the "Settings" nav link after seeding (`await screen.findByRole('link', { name: 'Settings' })`).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS; check in `npm run dev` at 375px and 1280px widths that the tab bar/sidebar swap.
- [ ] **Step 5: Commit** `feat(ui): app shell, responsive navigation, install banner`.

---

### Task 9: Quick-add move, move detail, video player

**Files:**
- Create: `src/features/moves/MoveForm.tsx`, `src/features/moves/NewMovePage.tsx`, `src/features/moves/MoveDetailPage.tsx`, `src/components/VideoPlayer.tsx`, `src/components/StatusPill.tsx`, `src/components/LevelBadge.tsx`
- Test: `src/features/moves/NewMovePage.test.tsx`, `src/components/VideoPlayer.test.tsx`

**Interfaces:**
- Consumes: `createMove`, `updateMove`, `deleteMove`, `nextStatus` (Task 3); `addVideo`, `deleteVideo`, `getVideo`, `isLargeVideo`, `StorageFullError` (Task 4); `formatBytes` (Task 4); `getMeta('lastHobbyId')`.
- Produces:
  - `StatusPill({ status, onChange? })` — button showing `STATUS_LABEL`; tap calls `onChange(nextStatus(status))`. `LevelBadge({ level })`. Both reused by Tasks 10–12.
  - `VideoPlayer({ videoId })` — loads record via `getVideo`; creates object URL, revokes on unmount/change; `<video controls playsInline preload="metadata">`; on `error` event shows "This video can't play on this device"; record not found shows "Video missing".
  - New move page: fields name (autofocus), hobby (select, default `?hobby` param → `lastHobbyId` → first hobby), category (select incl. "Uncategorized", filtered by hobby), level (none/Basic/Intermediate/Advanced), status (default Learning), notes, videos (`<input type="file" accept="video/*" multiple>`). Before saving, any file where `isLargeVideo` is true shows a confirm with its `formatBytes` size. Save creates the move, then adds videos one by one; a `StorageFullError` shows "Not enough storage to save this video" and navigates to the saved move. After save → `/moves/:id`.
  - Move detail: same form in edit mode (saves on change or a Save button — builder's call), video list with players and per-video delete, "Add video", list of paths containing this move (links), delete move with confirm "Delete this move and its videos?".

- [ ] **Step 1: Write failing tests**:

```tsx
it('saves a move with only a name, using the last hobby', async () => {
  // seed; setMeta('lastHobbyId', bachataId); render NewMovePage in a MemoryRouter
  await user.type(screen.getByLabelText('Name'), 'Hip roll');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  const [m] = await db.moves.toArray();
  expect(m).toMatchObject({ name: 'Hip roll', hobbyId: bachataId, status: 'learning' });
});
it('VideoPlayer shows a message when the video fails', async () => {
  // put a video record; render; fireEvent.error(container.querySelector('video')!)
  expect(await screen.findByText("This video can't play on this device")).toBeInTheDocument();
});
it('VideoPlayer shows Video missing for an unknown id', async () => { /* … */ });
```

  (Stub `URL.createObjectURL`/`revokeObjectURL` in `src/test/setup.ts`; assert `revokeObjectURL` is called on unmount.)
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(ui): quick add, move detail, video player`.

---

### Task 10: Hobby moves list

**Files:**
- Create: `src/features/moves/HobbyMovesPage.tsx`
- Test: `src/features/moves/HobbyMovesPage.test.tsx`

**Interfaces:**
- Consumes: `filterMoves`, `groupByCategory`, `countByStatus`, `countsBy` (Task 5); `StatusPill`, `LevelBadge` (Task 9); `updateMove` (Task 3).
- Produces: page at `/hobby/:hobbyId`: hobby name, status counts ("12 learned · 3 learning · 8 to learn"), search box, level and status filters, moves grouped by category (headings), each row: name (link to detail), `LevelBadge`, `StatusPill` (tap updates status in place), video icon when `videoIds.length > 0`. A collapsible breakdown table by category and by level. Empty state with "+ New move" linking to `/moves/new?hobby=<id>`.

- [ ] **Step 1: Write failing tests**: renders category headings in order with "Uncategorized" last; typing in search filters rows; tapping a row's status pill changes the stored status from `learning` to `learned`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(ui): hobby moves list with filters and quick status`.

---

### Task 11: Home overview

**Files:**
- Create: `src/features/home/HomePage.tsx`
- Test: `src/features/home/HomePage.test.tsx`

**Interfaces:**
- Consumes: `countByStatus`, `continueList`, `pathProgress` (Task 5); `getLastExportAt`, `needsBackupReminder` (Task 6).
- Produces: one card per hobby (by `order`): name, "N learned · N learning · N to learn", progress bar (learned / total), link to `/hobby/:id`. "Continue" section from `continueList(…, 3)`: path name + next move name, links to `/paths/:id`. If `needsBackupReminder`, a small banner linking to Settings: "Back up your moves — last backup: never / N days ago".

- [ ] **Step 1: Write failing tests**: hobby card shows "1 learned · 1 learning · 0 to learn" for fixture data; Continue lists the path's next move name; reminder visible when `lastExportAt` is unset and hidden when it was today.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(ui): home overview with progress and continue`.

---

### Task 12: Learning paths list and detail

**Files:**
- Create: `src/features/paths/PathsPage.tsx`, `src/features/paths/PathDetailPage.tsx`, `src/features/paths/StepList.tsx`
- Test: `src/features/paths/PathDetailPage.test.tsx`

**Interfaces:**
- Consumes: path repo (Task 3); `pathProgress` (Task 5); `StatusPill`, `LevelBadge` (Task 9).
- Produces:
  - `/paths`: hobby filter (`?hobby`), list with name and "5 / 9 learned", "New path" (name required, description optional, hobby select).
  - `/paths/:pathId`: header with name, description, progress; ordered steps with markers `✓` (learned), `▶` + "Next" label (the `nextIndex` step), `○` (others), category name and `LevelBadge`; each step links to its move and has a `StatusPill`. Edit mode: up/down buttons per step (`moveStep`), drag handle via `@dnd-kit/sortable`, remove step, "Add existing move" (picker of the hobby's moves not already in the path, searchable), "Add new move" (name + level → `addNewMoveStep`), rename/describe, delete path with confirm.

- [ ] **Step 1: Write failing tests**: fixture path [learned, learning, to_learn] shows `✓` on step 1 and "Next" on step 2; clicking "Move down" on step 1 stores order [b, a, c]; "Add new move" with name "Body wave" appends a `to_learn` move.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(ui): learning paths list and detail`.

---

### Task 13: Settings — hobbies/categories, storage, backup UI

**Files:**
- Create: `src/features/settings/SettingsPage.tsx`, `src/features/settings/HobbyManager.tsx`, `src/features/settings/StorageSection.tsx`, `src/features/settings/BackupSection.tsx`
- Test: `src/features/settings/BackupSection.test.tsx`, `src/features/settings/HobbyManager.test.tsx`

**Interfaces:**
- Consumes: hobby/category repo (Task 2); `getStorageInfo`, `requestPersistentStorage`, `formatBytes` (Task 4); `exportDataOnly`, `prepareFullExport`, `markExported`, `saveFile`, `getLastExportAt` (Task 6); `readBackupFiles`, `summarizeImport`, `applyImport`, `BackupError` (Task 7).
- Produces:
  - Hobby manager: add/rename/reorder (up/down)/delete hobbies; per hobby add/rename/reorder/delete categories. Delete hobby confirm: "Delete <name> with N moves, N paths and N videos? This can't be undone." Delete category confirm: "Its moves will become Uncategorized."
  - Storage: used / quota, video total, "Storage is protected" vs "Storage may be cleared by iOS" + "Protect storage" button (`requestPersistentStorage`).
  - Backup: last backup date; **Back up data (no videos)** → `exportDataOnly` → `saveFile` → `markExported`. **Full backup with videos** → `prepareFullExport`; shows "Part i of N" with a "Save part i" button per part (each tap builds and saves that part); `markExported` after the last part. **Restore backup**: file input (`accept=".zip"`, `multiple`) → `readBackupFiles` → confirm dialog listing the `ImportSummary` ("Replace all moves and paths with: N hobbies, N moves, N paths. Videos: N added, N kept, N missing, N deleted.") → `applyImport`. `BackupError` messages shown inline; nothing changes on error or cancel.

- [ ] **Step 1: Write failing tests**: selecting a non-zip file shows "This file is not a Hobby Skills backup" and leaves `db.moves.count()` unchanged; choosing a valid backup shows the summary text and only replaces data after clicking "Replace"; deleting a category in the manager leaves its moves with `categoryId: null`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat(ui): settings with hobby manager, storage and backup`.

---

### Task 14: PWA (manifest, offline, icons) and GitHub Pages deploy

**Files:**
- Create: `public/icon.svg`, `pwa-assets.config.ts`, `.github/workflows/deploy.yml`, `README.md`
- Modify: `vite.config.ts`, `index.html`

**Interfaces:**
- Consumes: built app (all tasks).
- Produces:
  - `vite-plugin-pwa` with `registerType: 'autoUpdate'`, manifest: `name: 'Hobby Skills'`, `short_name: 'Skills'`, `display: 'standalone'`, `start_url: './'`, `scope: './'`, theme/background colors matching the app; Workbox `globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}']`, `navigateFallback: 'index.html'`.
  - Icons generated from `public/icon.svg` with `@vite-pwa/assets-generator` (`minimal-2023` preset): 64/192/512 PNG, maskable, `apple-touch-icon-180x180.png`; `index.html` links the apple touch icon and sets `apple-mobile-web-app-capable`/`apple-mobile-web-app-status-bar-style`.
  - `deploy.yml`: on push to `main` and manual dispatch; Node 24; `npm ci`, `npm test`, `npm run build`; `actions/configure-pages`, `actions/upload-pages-artifact` (`dist`), `actions/deploy-pages`.
  - `README.md`: how to run locally, how to deploy (create GitHub repo named exactly `HobbySkillsOrganizer`, Settings → Pages → Source: GitHub Actions, push `main`), how to install on iPhone (Safari → Share → Add to Home Screen), and the warning that the address must never change.

- [ ] **Step 1:** Configure PWA and icons; `npm run build` → exits 0 and `dist/` contains `manifest.webmanifest`, `sw.js`, `apple-touch-icon-180x180.png`.
- [ ] **Step 2:** `npx vite preview --base /HobbySkillsOrganizer/`, open it in the browser pane, confirm the service worker registers, then reload offline (DevTools offline or stop server after first load) and confirm the app still opens.
- [ ] **Step 3:** Full manual pass at 375px and 1280px: seed visible, add move with name only, add a small video and play it, create a path, add steps, reorder, mark learned (next marker moves), data-only export + restore round trip.
- [ ] **Step 4:** `npm test` → all PASS.
- [ ] **Step 5: Commit** `feat: PWA manifest, offline support, GitHub Pages deploy`. (Pushing to GitHub is done by the owner, or by the agent only after the owner explicitly says so.)
