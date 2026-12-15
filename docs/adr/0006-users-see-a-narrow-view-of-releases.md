# 0006. Users who aren't admins see only what they need to request a release

- Status: Accepted
- Date: 2026-12-14

## Context

Search results and requests used to send every user the whole release as Prowlarr described it: GUID, indexer name and ID, protocol, info hash, file count and flags. Users need almost none of it. For many trackers the GUID is the release's details page, the same link ADR 0005 keeps for admins, and a GUID can also be the download link itself. The indexer name tells every user which trackers the admin belongs to, and many private trackers forbid members from saying so.

## Decision

Admins get the full release. Everyone else gets what it takes to pick and request one:

- A search result for a user is `UserSearchResult`: title, size, publish date, seeders, leechers, grabs, categories, status, library item, the sealed token, and a key. The key is an HMAC of the real key under the release secret, so it is stable across searches but says nothing about the release.
- A request's release, for a user, has only its title and size, and `originalRelease` is always null.
- A library item's indexer, original release and tracker link are cleared for users.

The handlers apply this (`UserSearchResult`, `hideReleases`, `hideForViewer`), next to the existing rules for comments and error detail.

## Consequences

- Users can't see which indexers or trackers the admin uses, or any link or identifier from them.
- A user can no longer tell two copies of the same release from different indexers apart, except by seeders and size.
- A new release field reaches users only if someone adds it to `UserSearchResult` or `hideReleases`.
