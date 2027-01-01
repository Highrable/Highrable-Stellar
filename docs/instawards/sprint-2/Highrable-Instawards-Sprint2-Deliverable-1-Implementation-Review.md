---
title: "Highrable Instawards Sprint 2 — Deliverable 1 Implementation Review"
type: implementation-review
status: reviewed
reviewed_at: 2026-12-19
base_commit: 28828c1ecb08e1d0b321df8fce879e3099b37e17
reviewed_commit: 014714e166405e9c9a1040d3a1c6cb2b414ff50e
---

# Highrable Instawards Sprint 2 — Deliverable 1 Implementation Review

## Executive summary

This review covers the repository history from `28828c1ecb08e1d0b321df8fce879e3099b37e17` through `014714e166405e9c9a1040d3a1c6cb2b414ff50e` (19 December 2026). The range contains 75 commits: 26 single-parent commits and 49 merge commits. Its net diff changes 70 files, with 8,210 insertions and 285 deletions.

The implementation adds the first service-first marketplace path to Highrable: freelancers can create, edit, publish, and unpublish service listings; visitors can discover and inspect published listings; and an onboarded, verified client can request a service and receive a persistent inquiry ID. The request is an off-chain handoff. It does not fund an escrow or start a Stellar transaction.

The code and regression-test files for the C01–C20 plan are present in the reviewed tree. This document records implementation scope and source review; no test suite or live Testnet demonstration was run for this documentation pass. Test results and the SOW's demonstration targets therefore remain evidence to collect separately.

## Review scope and source baseline

The baseline is the 16 December 2026 commit `28828c1`. At that point, the Sprint 2 SOW and early planning existed, but the service-listing and service-inquiry schemas, services feature slice, and `/marketplace/services` route were absent. The marketplace implementation remained centered on client-posted jobs and existing work flows.

The reviewed head is `014714e` on 19 December 2026. The implementation is split across Convex schema, queries, actions and mutations; a typed Convex client surface; Next.js service routes and feature components; backend and frontend regression tests; and updates to the relevant Obsidian vault notes.

The review used the full-range diff and commit history, then traced the listing and inquiry paths through their schema, authorization helpers, backend functions, client hooks, routes, UI states, and test files. Merge commits were reviewed as integration history alongside the content-bearing changes listed in the commit ledger below.

## Implemented behavior

### Listing data and lifecycle

`serviceListings` is an additive Convex table with an owner user ID, title, plain-text description, category, `draft` or `published` status, timestamps, and an optional publication timestamp. Categories are `development`, `design`, `writing`, `marketing`, and `other`. Indexes support owner listing pagination, newest-first public browsing with an optional category, and title search constrained by publication status and category.

The backend validates listing titles at 5–80 characters and descriptions at 20–2,000 characters. Draft creation requires a valid signed wallet/passkey session, a resolvable Highrable user, and completed onboarding. Edit, publish, and unpublish mutations derive the actor from the signed session and check the stored listing owner. Publishing validates the stored content and records the publication time. Unpublishing returns the listing to draft and clears that time. Repeating a publish or unpublish operation in the current state avoids a redundant write.

Owner list and edit-detail reads are actions that verify the signed session before invoking internal queries. An unrelated owner cannot read or edit another owner's listing. The owner interface uses account-scoped request state and pagination, clearing prior-account results and ignoring late responses after an account change.

### Public discovery and listing details

The guest-readable `listPublishedListings` query returns a limited public projection: listing ID, title, category, and optional publication time. It supports title search, category filtering, and pagination. Browse results use publication ordering; the React UI requests 12 records per page. The backend rejects page sizes above 50.

The guest-readable `getPublishedListing` query normalizes the route ID and returns a listing only if it is published. Invalid, missing, draft, and unpublished IDs share the unavailable result. The detail projection includes the title, description, category, and the freelancer's public display name and optional avatar; it does not expose the owner ID.

The new routes are `/dashboard/services`, `/marketplace/services`, and `/marketplace/services/[serviceId]`. The dashboard route provides listing management and is noindex. Public discovery adds marketplace navigation and filter/reset/load-more states. The detail page handles unavailable and retry states, and uses the existing route-template analytics convention.

### Request-to-inquiry handoff

`serviceInquiries` stores a listing ID, client user ID, freelancer user ID, and the literal initial state `open`. A verified, onboarded client can request a published listing they do not own. The backend resolves the client from the signed session, derives the freelancer from the listing, rejects self-requests, and checks publication before writing.

The `(listingId, clientId)` index gives repeated requests for the same listing/client pair the existing inquiry ID instead of creating another row. The request UI shows a pending state, safe retry feedback, and confirmation with the saved inquiry ID. It is keyed to wallet identity and listing so results from a prior account or route cannot be shown as the current request's confirmation.

Unpublishing hides a listing from public browse/search/detail and prevents new requests. It does not delete an existing inquiry. If the listing is republished, a repeated request by that client can resolve to the original inquiry ID.

### Boundary at the end of Deliverable 1

The implemented request stops at a persisted `open` inquiry. It does not create or link a private conversation, add offer states, capture an accepted offer version, create an escrow record, invoke a Soroban contract, or write a payment transaction. Listing records do not set a price; custom terms and pricing belong to the later offer work. The inquiry's participant IDs and stable ID are the handoff for the later private-discussion and offer work. The existing job marketplace and escrow paths remain separate.

This is narrower than the full Sprint 2 service-to-release outcome in the SOW. The SOW's later work still needs to connect the inquiry to private discussion, add custom offer proposal and acceptance, enforce acceptance-before-funding, link accepted terms to an offer-bound escrow, and integrate the existing work and payment lifecycle with verified Testnet outcomes.

## Flow at the reviewed head

```mermaid
sequenceDiagram
    actor Freelancer
    actor Client
    participant UI as Highrable web app
    participant Convex as Convex backend

    Freelancer->>UI: Create or edit a draft
    UI->>Convex: Verified owner mutation
    Convex-->>UI: Listing ID and saved state
    Freelancer->>UI: Publish listing
    UI->>Convex: Owner-checked publication mutation
    Convex-->>UI: Published status

    Client->>UI: Browse, search, filter, open detail
    UI->>Convex: Guest-readable published queries
    Convex-->>UI: Public listing projection
    Client->>UI: Request this service
    UI->>Convex: Request with signed session token
    Convex->>Convex: Verify client, onboarding, publication, and non-ownership
    Convex->>Convex: Reuse or insert one open inquiry
    Convex-->>UI: Persisted inquiry ID
    UI-->>Client: Confirm inquiry ID; no payment is taken
```

## Impact on the full Sprint 2

Deliverable 1 creates the service-side entry point for the sprint's remaining workflow. Freelancers can define and publish a service; clients can find and evaluate it; and a request produces a stable inquiry record linking the listing, client, and freelancer. Deliverable 2 can attach participant-scoped private discussion to that inquiry. Deliverable 3 can use the inquiry context for custom offers and versioned acceptance, and Deliverable 4 can associate an accepted offer with the escrow-backed work lifecycle.

This adds a service-first acquisition path alongside the existing job marketplace. It establishes listing ownership and visibility, the public discovery routes, and an idempotent request API, giving later deliverables defined records and interfaces to build on.

Deliverable 1 ends at inquiry persistence and does not complete the SOW's service-to-release objective. Private conversation, custom offers and accepted versions, offer-bound escrow with delivery/review deadlines, funding, submission, revisions, release, and confirmed outcome reconciliation remain later sprint work. The SOW's Testnet demonstrations, transaction references, and reviewer evidence still need to be collected; this documentation review does not establish them.

## Regression coverage present in the repository

The range adds backend coverage for the service schema, verified owner reads and writes, publication lifecycle, public browse and detail visibility, inquiry authorization/idempotency, and the inquiry/payment boundary. Relevant files are:

- `packages/backend/tests/service-listings/schema.contract.test.ts`
- `packages/backend/tests/service-listings/c02.owned-reads.test.ts`
- `packages/backend/tests/service-listings/c06.verified-writes.test.ts`
- `packages/backend/tests/service-listings/c07.publication.test.ts`
- `packages/backend/tests/service-listings/c10.lifecycle.test.ts`
- `packages/backend/tests/service-listings/c11.public-discovery.test.ts`
- `packages/backend/tests/service-listings/c12.published-detail.test.ts`
- `packages/backend/tests/service-listings/c15.inquiries.test.ts`
- `packages/backend/tests/service-listings/c20.payment-boundary.test.ts`

Frontend coverage addresses form validation, owner management, publication controls, discovery/search/filter/reset/pagination, detail availability, request verification/retry/confirmation, and stale-account results. The range also updates navigation and analytics regressions. These test files are evidence of intended coverage, not a test-pass report; the suites were not executed during this review.

## Commit review ledger

The 26 single-parent commits with content changes are grouped below. The 49 merge commits in the range integrate weekly and role branches; they were reviewed as part of the history and full-range diff.

| Commit    | Reviewed contribution                                                                                                                                                                                   |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `c152af3` | Added the Deliverable 1 sprint plan and C01–C20 acceptance map.                                                                                                                                         |
| `cbdb715` | Refined the plan's repository baseline and team/role ownership.                                                                                                                                         |
| `40b02ad` | Updated the Sprint 2 SOW and customer development plan.                                                                                                                                                 |
| `0387681` | Added the service-listing schema foundation and initial schema/owner-read tests.                                                                                                                        |
| `c55b01d` | Added verified owner listing reads.                                                                                                                                                                     |
| `a20cffc` | Added the owner listing form and management view.                                                                                                                                                       |
| `41f3ee9` | Added the public listing-detail view and request-action slot.                                                                                                                                           |
| `93a0f9b` | Added the Sprint 1 SOW archive, updated current-system/testing notes, and expanded verified owner-read coverage.                                                                                        |
| `22922d1` | Added backend publication and unpublication mutations.                                                                                                                                                  |
| `331b6d6` | Integrated the backend create/edit mutations, signed-session checks, generated client exports, and verified-write tests. This is a single-parent PR integration commit despite its merge-style subject. |
| `ac874f8` | Connected owner management UI to Convex reads and mutations.                                                                                                                                            |
| `a86ab56` | Added publication controls and owner navigation.                                                                                                                                                        |
| `042d7b7` | Added service-listing lifecycle regression coverage.                                                                                                                                                    |
| `a354b9e` | Added guest-accessible published listing browse/search.                                                                                                                                                 |
| `16e02d7` | Added guest-accessible published listing detail query and public projection.                                                                                                                            |
| `1ebe87a` | Added inquiry persistence and idempotent request mutation.                                                                                                                                              |
| `c2a39ba` | Added public discovery page, filters, pagination, and marketplace navigation.                                                                                                                           |
| `d829cf3` | Connected the detail route to Convex and normalized analytics route data.                                                                                                                               |
| `d4b5d6a` | Added inquiry authorization and idempotency regression tests.                                                                                                                                           |
| `d750e71` | Added the connected listing-to-inquiry payment-boundary regression.                                                                                                                                     |
| `ab36375` | Connected the request UI to the verified mutation and saved-ID confirmation.                                                                                                                            |
| `042e1f0` | Added request verification, retry, and stale-result frontend regressions.                                                                                                                               |
| `1f14bce` | Added owner management and public discovery UI regression tests.                                                                                                                                        |
| `bf0726e` | Reordered service schema imports; no behavior change.                                                                                                                                                   |
| `6627037` | Formatted the SOW and sprint plan documents.                                                                                                                                                            |
| `78848a7` | Formatted generated Convex type definitions.                                                                                                                                                            |

The commit trail also contains 49 merge commits for weekly/role-branch integration. The merge subjects and parent relationships are available from `git log --merges 28828c1ecb08e1d0b321df8fce879e3099b37e17..014714e166405e9c9a1040d3a1c6cb2b414ff50e`.

## Related documents and source

- [Sprint 2 SOW](Highrable%20Instawards%202%20SOW.md)
- [Deliverable 1 sprint plan](Highrable-Instawards-Sprint2-Deliverable-1-Sprint-Plan.md)
- [Customer Development Plan](Highrable%20Instawards%20Customer%20Development%20Plan.md)
- [Repository Map](../../obsidian/Repository%20Map.md)
- [Marketplace and Jobs vault note](../../obsidian/modules/Marketplace%20and%20Jobs.md)
- [Convex Schema vault note](../../obsidian/data/Convex%20Schema.md)
- [Authentication Boundaries vault note](../../obsidian/architecture/Authentication%20Boundaries.md)
- [Stellar Integration vault note](../../obsidian/stellar/Stellar%20Integration.md)
