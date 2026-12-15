# 0005. Admins get a release's tracker page link as Prowlarr sends it

- Status: Accepted
- Date: 2026-12-14

## Context

Download links stay on the server because they often carry an indexer API key or a tracker passkey. Admins also want to open a release's page on the tracker to read its description and comments. Prowlarr sends that page as `infoUrl`, or as `commentUrl` for some indexers.

A details page link rarely carries a secret, but we can't rule it out. We looked at cleaning the link before sending it. Removing parameters by name only catches the names we know. Comparing against the download link doesn't work, because Prowlarr hands softwarr its own proxy URL with the tracker's link encrypted inside. Guessing from the shape of each value drops good links and still misses short secrets.

Sonarr and Radarr send these links to their UI unchanged and only scrub their logs. Everyone who can sign in to them is an admin.

## Decision

`prowlarr.Release` keeps the link in `InfoURL`, which is left out of its JSON like the download links, and the stored form keeps it for requests and sealed tokens. The search and library handlers add it as `infoUrl` only when the caller is an admin. The value is passed on unchanged, except that anything other than an absolute `http` or `https` URL is dropped, so a bad indexer definition can't put a `javascript:` link in the page.

## Consequences

- A secret in a tracker's details link is visible to admins. They already hold every credential Prowlarr has.
- Users who aren't admins never receive the link, so they can't leak it. Most of them have no account on the admin's trackers anyway. ADR 0006 also stops sending them the release GUID, which is often the same link.
- Releases saved before this change have no link.
