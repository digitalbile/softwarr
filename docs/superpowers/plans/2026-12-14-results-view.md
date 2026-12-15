# Results view implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Search results and library items show as cards on phones and as a list (with a card toggle) on wider screens, and clicking one opens a detail view that gives admins a link to the tracker page.

**Architecture:** Prowlarr's `infoUrl` is kept server side on `prowlarr.Release` (out of its JSON) and added to responses only for admins. Library items expose the release from their request. A generic `ResultsView<T>` owns list/card switching and sorting; `ReleaseTable` and `LibraryPage` supply columns and cards. Search opens a `ReleaseDrawer`; the library navigates to its existing item page.

**Tech Stack:** Go, sqlc, SQLite; React 19, Mantine 9, TanStack Query, Vitest, msw.

**Spec:** `docs/superpowers/specs/2026-11-28-results-view-design.md`

## Global constraints

- Branch `results-view` (off `search-table-cleanup`). Each commit builds and passes `make test`, `make lint` and `cd web && npm test` on its own.
- Commit messages follow CONTRIBUTING.md (conventional commits). No `Co-authored-by` or "Generated with" lines.
- No download or magnet URL reaches the browser. The tracker link (`infoUrl`) reaches admins only, unchanged.
- `web/src/api/types.ts` changes in the same commit as the Go JSON it mirrors.
- `internal/db/dbq` is generated: edit `internal/db/queries/library.sql`, run `make generate`.
- No new `//nolint` or `biome-ignore`.
- New prose (ADR, AGENTS.md line, follow-ups entry, UI copy, commit messages) goes through the `humanizer:humanizer` skill: no em dashes, sentence-case headings, no bold list labels.
- Narrow means below Mantine's `sm` breakpoint (`theme.breakpoints.sm`, 48em).
- UI copy, exactly: `Open on tracker`, `List view`, `Card view`, `Sort by`, `Sort ascending`, `Sort descending`, detail labels `Indexer`, `Protocol`, `Size`, `Published`, `Seeders`, `Leechers`, `Grabs`, `Files`, `Categories`, `Flags`, `Info hash`.

## Review focus

1. Releases stored before this change (and library items from them), and every response a non-admin gets, have no `infoUrl`; old releases also have a null `fileCount` and null `indexerFlags`. The drawer and item page must hide those rows, not crash. Tests in Tasks 4 and 5.
2. Prowlarr sending `indexerFlags` in a shape we don't expect (numbers, an object) must not fail the whole search. Test in Task 1.
3. A library item whose request is gone, or whose stored release JSON doesn't decode, must still list and open with `release: null`. Test in Task 2.
4. `localStorage` throwing (private window, blocked storage) must leave the page working in list view. Test in Task 3.
5. Clicking Request, Use, Download or the Available link inside a row or card does only what it did before. It doesn't also open the drawer or navigate. Tests in Tasks 3 and 4.

---

### Task 1: Tracker link for admins and extra release fields

**Files:**
- Modify: `internal/prowlarr/release.go` (`Release`, `stored`, `MarshalStored`, `UnmarshalStored`, `wireRelease`, `release()`), `internal/prowlarr/release_test.go`, `internal/prowlarr/testdata/search.json`, `internal/prowlarr/client_test.go`, `internal/httpapi/search_handlers.go` (`SearchResult`, `handleSearch`), `internal/httpapi/search_handlers_test.go`, `web/src/api/types.ts` (`Release`, `SearchResult`), every TS fixture that builds a `Release`/`SearchResult` (`grep -rn "infoHash:" web/src`), `AGENTS.md` (the "Download links stay on the server" rule), `docs/follow-ups.md`
- Create: `docs/adr/0005-tracker-links-for-admins.md`

**Interfaces:**
- Produces: `prowlarr.Release` gains `InfoURL string \`json:"-"\``, `FileCount *int \`json:"fileCount"\``, `IndexerFlags []string \`json:"indexerFlags"\``. `stored` carries `InfoURL` as `json:"infoUrl"`. `httpapi.SearchResult` gains `InfoURL string \`json:"infoUrl,omitempty"\``. TS: `Release` gains `fileCount: number | null`, `indexerFlags: string[] | null`; `SearchResult` gains `infoUrl?: string`.
- Produces: `func webURL(raw string) string` (unexported, `release.go`): `raw` unchanged when it parses as an absolute URL with scheme `http` or `https` and a host, else `""`.

- [ ] **Step 1: Write the failing tests.**
  - `search.json`: release 1 gets `"infoUrl": "https://tracker.example/details/1001?passkey=secret"`, `"files": 3`, `"indexerFlags": ["freeleech"]`; release 2 gets `"commentUrl": "https://tracker.example/details/1002"` and no `infoUrl`; release 3 gets `"infoUrl": "javascript:alert(1)"` and `"indexerFlags": [1, 2]`. In `TestSearchParsesReleases` assert `a.InfoURL == "https://tracker.example/details/1001?passkey=secret"` (unchanged), `*a.FileCount == 3`, `a.IndexerFlags == []string{"freeleech"}`, `b.InfoURL == "https://tracker.example/details/1002"`, `c.InfoURL == ""`, `c.IndexerFlags` empty, and no error.
  - `release_test.go`: `TestReleaseJSONOmitsDownloadLinks` also asserts the JSON has no `infoUrl` and no `details`; `TestStoredReleaseKeepsDownloadLinks` also round-trips `InfoURL`.
  - `TestWebURL`: kept: `https://t.example/d?id=1&passkey=x`, `http://t.example/d`; emptied: `javascript:alert(1)`, `ftp://x/y`, `/relative`, `not a url`, `""`.
  - `search_handlers_test.go`: `TestSearchSendsInfoURLToAdminsOnly`, using the file's existing fake Prowlarr with one release carrying `infoUrl`: the admin's response has `"infoUrl"` with the exact URL; a non-admin's body doesn't contain `infoUrl` or the URL's host.

- [ ] **Step 2: Run** `go test ./internal/prowlarr ./internal/httpapi`. Expected: FAIL.

- [ ] **Step 3: Implement.** `wireRelease` gains `InfoURL string \`json:"infoUrl"\``, `CommentURL string \`json:"commentUrl"\``, `Files *int \`json:"files"\``, `IndexerFlags json.RawMessage \`json:"indexerFlags"\``. In `release()`: `InfoURL: webURL(cmp.Or(w.InfoURL, w.CommentURL))`, `FileCount: w.Files`, `IndexerFlags` from unmarshalling the raw message into `[]string`, falling back to `[]string{}` on error or absence. Extend the `Release` doc comment: the tracker page link is also kept out of its JSON, and handlers add it for admins. In `handleSearch`, set `InfoURL: rel.InfoURL` on the `SearchResult` only when `p.IsAdmin`.

- [ ] **Step 4: Update TS.** `Release` gets `fileCount: number | null` and `indexerFlags: string[] | null`; `SearchResult` gets `infoUrl?: string` (admins only, like `errorDetail`). Add `fileCount: null, indexerFlags: []` to every TS fixture that builds a `Release`.

- [ ] **Step 5: Docs.** ADR 0005 in the README's template:
  - context: the safety rule, and admins wanting the tracker page
  - decision: admins get Prowlarr's `infoUrl` unchanged and everyone else never receives it
  - why not sanitize: Prowlarr's proxy download URL hides the real link, so there's nothing to compare against, and shape guessing both drops good links and misses secrets
  - prior art: the Arr apps send these links to admin-only UIs
  - consequences: a secret in a tracker's details URL is visible to admins, who own those credentials anyway; links from before the change are empty

  Add to the AGENTS.md rule: "The exception is a release's tracker page link (`InfoURL`), which is also left out of `Release`'s JSON and which handlers add only for admins ([ADR 0005](docs/adr/0005-tracker-links-for-admins.md))." Add to follow-ups under "Smaller issues": `Release.GUID` is sent to every user, and some indexers set it to the download link. Humanize all three.

- [ ] **Step 6: Verify.** `go test ./internal/prowlarr ./internal/httpapi`, `make lint`, `cd web && npx tsc --noEmit && npm test`. Expected: PASS.

- [ ] **Step 7: Commit** the spec, this plan and the task: `feat(search): give admins a link to the release's tracker page`

### Task 2: Library items carry their release

**Files:**
- Modify: `internal/db/queries/library.sql` (`ListAvailableLibraryItems`, `GetAvailableLibraryItem`), regenerated `internal/db/dbq/library.sql.go`, `internal/library/service.go` (`Item`, `toItem`), `internal/library/service_test.go`, `internal/httpapi/library_handlers.go` (`hideComment`), `internal/httpapi/library_handlers_test.go`, `web/src/api/types.ts` (`LibraryItem`), `web/src/pages/LibraryPage.test.tsx` (`item()` factory)

**Interfaces:**
- Consumes: `prowlarr.UnmarshalStored(b []byte) (Release, error)`, `prowlarr.MarshalStored`.
- Produces: `library.Item.Release *prowlarr.Release \`json:"release"\`` and `library.Item.InfoURL string \`json:"infoUrl,omitempty"\``; TS `LibraryItem.release: Release | null` and `infoUrl?: string`.

- [ ] **Step 1: Write the failing tests** in `service_test.go`:
  - `TestItemCarriesRequestRelease`: insert a user (`INSERT INTO users (username, created_at) VALUES ('sam', 0)`), then a request via `e.q.InsertRequest` whose `release` is `prowlarr.MarshalStored` of a release with `InfoURL: "https://t.example/details/1"`, `DownloadURL: "https://t.example/dl?passkey=x"`, `MagnetURL: "magnet:?xt=urn:btih:AB"`, `Categories: []int{4000}`. Create the item with that request id (files written as `addItem` does; factor a variant `addItemFor(t, name, requestID)` if it helps). Assert `Get` and `List` both return `Release` non-nil with `Categories == []int{4000}`, `DownloadURL == ""`, `MagnetURL == ""`, and `item.InfoURL == "https://t.example/details/1"`; `json.Marshal(item)` doesn't contain `passkey`.
  - `library_handlers_test.go`, `TestLibraryInfoURLForAdminsOnly`: for both list and get, an admin's response has the item's `infoUrl` and a non-admin's has no `infoUrl` key. Follow the file's existing comment-hiding test for setup.
  - `TestItemWithoutRequestHasNoRelease`: `addItem` (request id 0); `Release` is nil and the JSON has `"release":null`.
  - `TestItemWithUndecodableReleaseStillLoads`: request whose `release` column is `"{not json"`; `Get` succeeds with `Release == nil`.

- [ ] **Step 2: Run** `go test ./internal/library`. Expected: FAIL (no `Release` field).

- [ ] **Step 3: Implement.** Both queries add `CAST(COALESCE(r.release, '') AS TEXT) AS release` as the last column, identical in both so the row-type conversion in `Get` still compiles. `make generate`. In `toItem`, when `r.Release != ""`, decode with `UnmarshalStored`; on error, `slog.Warn("library: decode release", "id", r.ID, "err", err)` and leave nil; on success set `it.InfoURL = rel.InfoURL`, clear `DownloadURL` and `MagnetURL`, and set `it.Release = &rel`. Rename `hideComment` to `hideForViewer` and have it also clear `InfoURL` when `!p.IsAdmin`; update its doc comment and callers.

- [ ] **Step 4: Update TS.** `release: Release | null` and `infoUrl?: string` on `LibraryItem`; `release: null` in `LibraryPage.test.tsx`'s `item()`.

- [ ] **Step 5: Verify.** `go test ./internal/library ./internal/httpapi`, `make lint`, `cd web && npm test`. Expected: PASS.

- [ ] **Step 6: Commit** `feat(library): include the original release in library items`

### Task 3: ResultsView component

**Files:**
- Create: `web/src/components/ResultsView.tsx`, `web/src/components/ResultsView.test.tsx`, `web/src/test/screen.ts`
- Modify: `web/src/test/setup.ts`

**Interfaces:**
- Produces, from `ResultsView.tsx`:

```ts
export interface Column<T> {
  key: string
  label: ReactNode
  tooltip?: string // names icon labels; also the Sort by option text when label isn't a string
  sort?: (item: T) => string | number
  textSort?: boolean // A to Z first; otherwise largest first
  render: (item: T) => ReactNode
  nowrap?: boolean
  wrapAnywhere?: boolean
}
export interface ResultsViewProps<T> {
  items: T[]
  itemKey: (item: T) => string
  columns: Column<T>[]
  card: (item: T) => ReactNode
  defaultSort: { key: string; dir: 1 | -1 }
  onOpen?: (item: T) => void
  storageKey?: string
  forceList?: boolean
  empty: ReactNode
}
export function ResultsView<T>(props: ResultsViewProps<T>): JSX.Element
```

- Produces, from `web/src/test/screen.ts`: `export function setWideScreen(wide: boolean): void` and `export function isWideScreen(): boolean`. `setup.ts`'s `matchMedia` mock returns `matches: isWideScreen() && query.includes('min-width')`, and `setup.ts` resets to narrow in a global `afterEach`.

- [ ] **Step 1: Write the failing tests** in `ResultsView.test.tsx`, rendering inside `MantineProvider theme={theme}` with three `{ id, name, size }` items, a name column (`textSort`), a size column, a card rendering `<div>{name}<button>Act</button></div>`, and `onOpen = vi.fn()`:
  - `narrow screens show cards and no view toggle`: no `table`; three cards; no radio named `List view`.
  - `wide screens default to a list and remember the card choice`: `setWideScreen(true)`; a `table` renders; click radio `Card view`; `localStorage.getItem('softwarr.view.test') === 'cards'`; unmount and render again: cards.
  - `forceList shows a list without a toggle on any width`.
  - `sorting is shared between list and cards`: wide; click header button `Name` twice (descending); switch to cards; card order is descending; choose `Size` in the `Sort by` select and click `Sort ascending`/`Sort descending` to flip.
  - `clicking a row or card opens it, but its buttons don't`: in list and in cards, click the item text: `onOpen` called with the item; click `Act`: `onOpen` not called.
  - `storage errors fall back to the list`: wide; `vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error() })` and same for `setItem`; renders a table; toggling to cards still works.
  - `empty items render the empty node`.

- [ ] **Step 2: Run** `cd web && npx vitest run src/components/ResultsView.test.tsx`. Expected: FAIL (module missing).

- [ ] **Step 3: Implement.** Move `Header` and the sort logic out of `ReleaseTable.tsx` into `ResultsView.tsx`, generalised to `Column<T>`. Wide is `useMediaQuery(\`(min-width: ${theme.breakpoints.sm})\`)`. View is `forceList ? 'list' : !wide ? 'cards' : stored ?? 'list'`, with `localStorage` reads and writes wrapped in try/catch. The toggle is a `SegmentedControl` of `IconList` / `IconLayoutGrid`, its options accessible by name `List view` / `Card view`, right-aligned above the results. The list is today's table markup (`Table.ScrollContainer minWidth={720}`, `highlightOnHover`, `verticalSpacing={4}`, `fz="sm"`), with rows getting `style={{ cursor: 'pointer' }}` when `onOpen` is set. Cards are a `SimpleGrid cols={{ base: 1, sm: 2, md: 3 }}` of `Card withBorder padding="sm"`, preceded by a `Select` labelled `Sort by` (sortable columns, text from `label` if string else `tooltip`) and an `ActionIcon` (`Sort ascending`/`Sort descending`). Row and card `onClick` call `onOpen(item)` unless `(e.target as Element).closest('a, button, input, [role="button"], [role="radio"]')` is set, which is how action buttons keep their behavior without `stopPropagation`.

- [ ] **Step 4: Run** the test file. Expected: PASS. Then `npm test`: existing tests still pass (nothing uses `ResultsView` yet).

- [ ] **Step 5: Commit** `feat(web): add a results view that switches between list and cards`

### Task 4: Search uses ResultsView and opens a detail drawer

**Files:**
- Create: `web/src/components/ReleaseDrawer.tsx`
- Modify: `web/src/components/ReleaseTable.tsx`, `web/src/components/ApproveDialog.tsx`, `web/src/pages/SearchPage.tsx`, `web/src/pages/SearchPage.test.tsx`

**Interfaces:**
- Consumes: `ResultsView`, `Column` (Task 3); TS `SearchResult.infoUrl`, `Release.fileCount`, `indexerFlags` (Task 1).
- Produces: `ReleaseTable` props become `{ results; onSelect(r); selectable?; actionLabel?; onOpen?(r: SearchResult): void; forceList?: boolean }`. `export function ReleaseStatus({ result, onSelect, selectable, actionLabel })` is the status cell (Request/Use button, Available link, or badge). `export function ReleaseDrawer({ result, onClose, onRequest }: { result: SearchResult | null; onClose(): void; onRequest(r: SearchResult): void })`.

- [ ] **Step 1: Update existing tests and write new ones** in `SearchPage.test.tsx`. Add `beforeEach(() => setWideScreen(true))` so the existing row-based tests keep running against the list. New tests:
  - `narrow screens show results as cards`: `setWideScreen(false)`; no `table`; `Delta app`'s card has the `Request Delta app` button and `1.0 GiB`.
  - `clicking a result opens its details`: result `d` with `infoUrl: 'https://tracker.example/details/9'`, `fileCount: 4`, `indexerFlags: ['freeleech']`, `categories: [4000, 4010]`. Click the `Delta app` title. A dialog named `Delta app` shows `Files` 4, `Flags` freeleech, the full category names, `Info hash` abc, and link `Open on tracker` with that href, `target="_blank"` and `rel` containing `noreferrer`.
  - `details hide what the release doesn't have`: result with no `infoUrl`, `fileCount: null`, `indexerFlags: null`, `grabs: null`. No `Open on tracker`, no `Files`, `Flags` or `Grabs` rows.
  - `Request in the details opens the request dialog`: click `Request Delta app` in the drawer; drawer closes; `Request this release` dialog opens.
  - `the Request button in a row doesn't open the details`: click `Request Delta app` in the row; only the request dialog opens.

- [ ] **Step 2: Run** `npx vitest run src/pages/SearchPage.test.tsx`. Expected: new tests FAIL.

- [ ] **Step 3: Implement.** `ReleaseTable` keeps its `sortValue` functions, `Categories` and `Seeders`, and builds `Column<SearchResult>[]` from them in today's column order (title is `wrapAnywhere` and, when `onOpen` is set, an `UnstyledButton` calling `onOpen` so it is keyboard-reachable; status has no `sort`). Its card shows the title, a dimmed `size · age · indexer` line, then seeders/leechers with the arrow icons, `<Categories>`, and `<ReleaseStatus>`. It passes `storageKey="search"`, `defaultSort={{ key: 'age', dir: -1 }}`, `empty={<Text c="dimmed">No results.</Text>}`. `ApproveDialog` passes `forceList` and no `onOpen`.

`ReleaseDrawer` is a Mantine `Drawer` (`position="right"`, `size` `'100%'` when narrow, else `'md'`, `title={result.title}`) holding a two-column detail table with the labels from Global constraints, skipping null or empty values. Published shows `toLocaleString()` plus `(<age> ago)`, Categories uses `formatCategories`, Flags joins with `, `. Underneath, `Open on tracker` (when `infoUrl` is set) and `<ReleaseStatus>` with `onSelect={onRequest}`. `SearchPage` holds `opened: SearchResult | null`; `onRequest` closes the drawer and sets `selected`.

- [ ] **Step 4: Run** `npm test` and `npm run lint`. Expected: PASS.

- [ ] **Step 5: Commit** `feat(web): show search results as cards on phones, with a details drawer`

### Task 5: Library uses ResultsView; item page shows the release

**Files:**
- Modify: `web/src/pages/LibraryPage.tsx`, `web/src/pages/LibraryItemPage.tsx`, `web/src/pages/LibraryPage.test.tsx`

**Interfaces:**
- Consumes: `ResultsView`, `Column` (Task 3); `LibraryItem.release` (Task 2).

- [ ] **Step 1: Update existing tests and write new ones.** `beforeEach(() => setWideScreen(true))` for the existing list tests. New tests:
  - `narrow screens show library items as cards`: `setWideScreen(false)`; no `table`; the card has link `Download` with href `/api/v1/library/7/download`.
  - `clicking a library item opens its page`: click the row's size cell; the item page heading `Alpha app` appears (mock `GET /library/1`).
  - `the Download button doesn't navigate`: clicking `Download` leaves the list on screen.
  - `the item page shows release details and the tracker link`: admin; item with `infoUrl: 'https://t.example/details/1'` and `release` from a `Release` fixture with `categories: [4000]`, `publishDate`; the page shows `Published`, `Categories` PC, `Info hash`, and link `Open on tracker` with that href.
  - `the item page without a release has no tracker link`.

- [ ] **Step 2: Run** `npx vitest run src/pages/LibraryPage.test.tsx`. Expected: new tests FAIL.

- [ ] **Step 3: Implement.** `LibraryPage` drops its own table, `compare` and `header` and renders `ResultsView` with columns title (`textSort`, sort by `title.toLowerCase()`, renders today's Anchor link plus release name), size (`totalSize`), added (`Date.parse(importedAt)`), requested by (`textSort`), and an unsorted download column. It passes `storageKey="library"`, `defaultSort={{ key: 'importedAt', dir: -1 }}`, `onOpen={(it) => navigate(\`/library/${it.id}\`)}`, and the existing empty texts. The card shows the title link, the release name when it differs, a dimmed `size · added <age> ago` line, `Requested by <name>`, and the Download button. `LibraryItemPage` adds `Indexer`, `Protocol`, `Published`, `Categories` and `Info hash` rows (from `it.indexer`/`it.protocol` and `it.release`, skipped when empty) and, when `it.infoUrl` is set, an `Open on tracker` button (`variant="default"`, `target="_blank"`, `rel="noopener noreferrer"`) beside Download. Its header group wraps, and its detail table has no horizontal scroll at 360px wide (narrow label column, values `overflowWrap: 'anywhere'`).

- [ ] **Step 4: Verify everything.** `make lint`, `make test`, `cd web && npm test`, `make web`. Expected: all pass, build succeeds. Check it in a browser at 375px and 1280px with `make build` and the dev server, or say it wasn't checked.

- [ ] **Step 5: Commit** `feat(web): show the library as cards on phones and link items to their tracker page`
