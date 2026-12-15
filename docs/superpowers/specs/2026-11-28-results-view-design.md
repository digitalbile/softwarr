# Results view for search and the library

## Why

The search and library tables are hard to use on a phone. Each one is a wide table inside a horizontal scroll container, so on a narrow screen you scroll sideways to reach the Request or Download button and can't see a whole row at once. The goal is a layout that works on a phone without making the desktop view worse.

## Goals

- On a narrow screen, search results and library items show as a single column of cards.
- On a wider screen they start as a list (today's table), with a toggle to switch to a card grid. The choice is remembered.
- Clicking an item opens a detail view that shows everything softwarr knows about it, including a link to the release's page on the tracker.
- The Request button (and the Download button in the library) keeps working as it does today. Clicking it doesn't open the detail view.

## Non-goals

- No change to how search, requesting, approval or downloads work.
- No new filtering. The library filter and search form stay as they are.
- No tracker posters or images. Loading them would send the user's browser to the tracker on every search.

## Anti-goals

- A download link, or any tracker link, reaching a non-admin's browser.
- The desktop list getting harder to scan than today's table.

## Approaches

1. One generic `ResultsView` that owns the list/card toggle, sorting, the empty state and the remembered choice. Search and the library each give it their columns, a card renderer and a click handler. Chosen: the toggle and sorting behave the same everywhere, and the approve dialog can use it too.
2. Two separate components sharing a small toggle and card shell. Simpler to read alone, but sorting and view switching would be written twice and drift. Not chosen.

## Design

### Tracker link (Go)

Prowlarr's search response has `infoUrl` (the release's page on the tracker) and `commentUrl`. softwarr drops both today.

The link goes to admins only, as Prowlarr sends it. Most users have no account on the admin's private tracker, so the link is little use to them, and a user can't leak what they never receive. Sonarr and Radarr send these links to their UI unchanged, because everyone who can sign in is an admin. This follows the same model. Sanitizing the URL was considered and rejected: Prowlarr hides the real download link behind its own proxy, so there's nothing reliable to compare against, and guessing from the URL's shape would drop some good links and still miss some secrets.

- `wireRelease` in `internal/prowlarr/release.go` reads `infoUrl`, falling back to `commentUrl` when `infoUrl` is empty.
- `Release` gains `InfoURL string` with `json:"-"`, like the download links, so it never reaches a browser through `Release`. `stored` gains `InfoURL string \`json:"infoUrl"\``, and `MarshalStored`/`UnmarshalStored` carry it, so requests and sealed tokens keep it on the server.
- The only check on the value is that it parses as an absolute `http` or `https` URL; anything else becomes `""`. This guards the `href` against `javascript:` links from a bad indexer definition, and changes nothing about the URL.
- `httpapi.SearchResult` gains `InfoURL string \`json:"infoUrl,omitempty"\``, set from the release only when the caller is an admin.
- `Release` also gains `FileCount *int` (`json:"fileCount"`, from Prowlarr's `files`) and `IndexerFlags []string` (`json:"indexerFlags"`, from `indexerFlags`, such as freeleech). Both are things the detail view can show, and neither is sensitive.
- `web/src/api/types.ts` gains `fileCount: number | null` and `indexerFlags: string[] | null` on `Release`, and `infoUrl?: string` on `SearchResult`.

Releases saved before this change have no `infoUrl`. They decode with it empty, and the UI shows no link.

This changes the "Download links stay on the server" rule, so it gets an ADR (`docs/adr/0005-tracker-links-for-admins.md`) and a sentence in that AGENTS.md rule.

### Library items get their release (Go)

`library_items.request_id` links an item to the request it came from, and `requests.release` holds the full release.

- `ListAvailableLibraryItems` and `GetAvailableLibraryItem` also select `r.release` (empty when there is no request).
- `library.Item` gains `Release *prowlarr.Release` (`json:"release"`), decoded with `prowlarr.UnmarshalStored`. Its download and magnet links are cleared before the item leaves the service. They're already `json:"-"`, but clearing them keeps them out of anything else that reads `Item`. It is `nil` when the item has no request or the JSON doesn't decode. A decode failure is logged and doesn't fail the request.
- `library.Item` gains `InfoURL string \`json:"infoUrl,omitempty"\``, copied from the release. The library handlers clear it and `Release` for non-admins, next to the comment. Only admins see the original release's details.
- `LibraryItem` in `types.ts` gains `release: Release | null` and `infoUrl?: string`.

### What users who aren't admins see (Go)

Added after review. Users get only what they need to request a release: search sends them `UserSearchResult` (no GUID, indexer, protocol, info hash, file count or flags, and an HMAC key); a request's release is cut to its title and size with no `originalRelease`; a library item's indexer is cleared along with its release and tracker link. The UI hides the indexer column and the request dialog's "from <indexer>" when results have no indexer, and keys rows by token. See ADR 0006.

### ResultsView (UI)

A new `web/src/components/ResultsView.tsx`, generic over the item type:

```ts
interface Column<T> {
  key: string
  label: ReactNode
  tooltip?: string          // for icon labels, as today
  sort?: (item: T) => string | number
  textSort?: boolean        // A to Z first; numbers sort largest first
  render: (item: T) => ReactNode
  nowrap?: boolean
}

interface Props<T> {
  items: T[]
  itemKey: (item: T) => string
  columns: Column<T>[]
  card: (item: T) => ReactNode   // the card body
  defaultSort: { key: string; dir: 1 | -1 }
  onOpen?: (item: T) => void     // click on a row or card
  storageKey?: string            // where the list/card choice is remembered
  forceList?: boolean            // the approve dialog
  empty: ReactNode
}
```

- Narrow is below Mantine's `sm` breakpoint (`useMediaQuery` on `(min-width: 48em)`, matching the theme). Narrow screens always show cards and no toggle.
- On wider screens a `SegmentedControl` (list and grid icons, each with an `aria-label`) sits above the results. The choice is saved in `localStorage` under `softwarr.view.<storageKey>`, inside try/catch, and defaults to list.
- List view is today's table: sortable headers with `aria-sort`, `highlightOnHover`, and the title cell's `overflowWrap: 'anywhere'`. A row with `onOpen` gets `cursor: pointer` and opens on click.
- Card view is a `SimpleGrid` with `cols={{ base: 1, sm: 2, md: 3 }}`, each item a bordered Mantine `Card`. Above the grid sits a sort `Select` built from the sortable columns, plus a direction toggle. The sort state is shared with the list, so switching views keeps the order.
- Opening is keyboard-reachable. Each card's title (and each row's title cell) is a button that calls `onOpen`, and the whole card or row also responds to clicks.
- Action buttons inside a row or card (Request, Use, Download, the Available badge link) call `stopPropagation` so they keep their current behavior and don't open the detail view.

`ReleaseTable` becomes a thin wrapper: it builds the release columns and release card and renders `ResultsView`. The sort functions, `Categories`, `Seeders` and the status cell stay as they are and move into the column definitions.

### Search

- Release card: title (wraps anywhere), then a line of size, age and indexer, then seeders/leechers (or grabs), the short category with its tooltip, and the status cell (Request button, Available link or badge) at the bottom.
- `onOpen` opens a new `ReleaseDrawer` (`web/src/components/ReleaseDrawer.tsx`): a Mantine `Drawer` on the right, full screen below `sm`. It shows the title, then a detail table: indexer, protocol, size, published date (full date and age), seeders, leechers, grabs, file count, every category by name (`formatCategories`), indexer flags, and info hash. Rows with no value are left out. At the bottom are an "Open on tracker" link (`target="_blank"`, `rel="noopener noreferrer"`, shown only when `infoUrl` is set) and the same status cell as the list. Request in the drawer opens the existing `RequestDialog` and closes the drawer. After a request the drawer's status updates through the same `markRequested`.
- The approve dialog keeps using `ReleaseTable` with `forceList` and no `onOpen`, since it already sits inside a modal.

### Library

- `LibraryPage` uses `ResultsView` with its current columns (title with release name under it, size, added, requested by, download) and `storageKey="library"`.
- Library card: title, release name if different, size and added date, requester, and the Download button.
- `onOpen` navigates to `/library/:id`. That page stays the detail view because notifications link to it and it holds the admin editor.
- `LibraryItemPage` adds, from `release` when present: indexer, protocol, published date, categories, info hash, and the "Open on tracker" link next to Download. Its detail table goes from a fixed 160px label column to a stacked layout below `sm`.

## Constraints

- Safety rules in AGENTS.md: no download or magnet link reaches the browser, and the tracker link reaches admins only.
- `types.ts` changes in the same pull request as the Go change, and `apitypes_test.go` must pass.
- The test setup's `matchMedia` mock always reports no match, so tests see the narrow layout by default. Tests for list view need a way to report a wide screen (for example, a helper that swaps `window.matchMedia` for one test).
- Biome and golangci-lint must pass without new suppressions.

## Tests

- Prowlarr parsing: `infoUrl` kept exactly, `commentUrl` used as a fallback, non-http schemes dropped; `Release` JSON has no `infoUrl`, the stored form does.
- Search and library handlers: admins get `infoUrl`, users don't.
- Prowlarr parsing: `infoUrl`, `commentUrl` fallback, `files` and `indexerFlags` decoded.
- Library service: an item with a request carries its release with links cleared; an item without one has `nil`.
- `ResultsView`: narrow shows cards and no toggle; wide shows a list and the toggle; the choice persists; sorting works in both views; clicking a row or card calls `onOpen`; clicking the action button doesn't.
- Search page: clicking a result opens the drawer with its details and tracker link; Request from the drawer opens the request dialog.
- Library page: clicking an item goes to its page; the item page shows the tracker link to admins when the release has one.

## Left to the builder

- Exact card spacing, typography and icons, within the existing Mantine theme.
- Whether the list/grid toggle sits next to the page title or above the results.
- How to split the work into commits, as long as each builds and passes on its own (the Go change first, then `ResultsView` and search, then the library).

## Calls made without asking

- Narrow screens get cards only, with no toggle. The request said cards are the default on mobile and the toggle is for wider screens.
- File count and indexer flags are added because the detail view should show all available info, and both are cheap and harmless.
- `commentUrl` is used when `infoUrl` is missing.
- The approve dialog stays a list with no detail view.
- The library detail stays a page, not a drawer.
- The tracker link opens in a new tab with no referrer.
- The tracker link must be an absolute http or https URL, so a bad indexer definition can't put a `javascript:` link in the page.

## Found while designing

`Release.GUID` is already sent to the browser. For some indexers Prowlarr sets the GUID to the download link, which can carry a passkey. This is out of scope here and goes in `docs/follow-ups.md`.
