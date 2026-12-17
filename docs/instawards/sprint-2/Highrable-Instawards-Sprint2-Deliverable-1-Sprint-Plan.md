---
title: "Highrable Instawards Sprint 2 — Deliverable 1 Sprint Plan"
status: proposed
duration_days: 2
target_code_or_test_commits: 20
---

# Highrable Instawards Sprint 2 — Deliverable 1

Deliver **Service Listings and Discovery** in two implementation days. A freelancer can create, edit, publish, and unpublish a service. A client can search and filter published services, open a detail page, and use **Request this service** to start an off-chain inquiry. This plan uses four half-day sprints with five sub-sprints each. **Each sub-sprint is one attributable code or test commit**, for 20 commits within the requested 15–30. [Sprint 2 SOW, §§4.1, 5.1 and 6.1](Highrable%20Instawards%202%20SOW.md)

Start Day 1 in the approved sprint window, using the SOW’s start rule of seven calendar days after approval. Treat the two days as the delivery block for this feature within the 30-day award. The Day 2 exit includes an integrated build, reviewer walkthrough, and evidence.

## Repository baseline

| Status      | What is available                                                                                                                                                | Use in this plan                                                                                                                                                                                                                                                                                                                  |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Implemented | The job marketplace uses a thin Next.js route and a feature slice. The composed Convex schema and generated client exports follow existing domain patterns.      | Reuse the route, component, and data-access patterns for a separate services slice. [Marketplace route](../../../apps/web/app/marketplace/page.tsx) · [Convex schema](../../../packages/backend/convex/schema.ts) · [Typed client](../../../packages/convex-client/src/index.ts)                                                  |
| Implemented | Shared verified wallet and passkey sessions already support social and work chat flows. The Convex verifier and indexed user lookup resolve the session subject. | Use the same session for protected reads and writes. Use the Freelancer and Client modes for navigation and presentation. [Session UI](../../../apps/web/features/newsfeed/session.tsx) · [Convex auth](../../../packages/backend/convex/newsfeed/auth.ts) · [Mode configuration](../../../apps/web/features/mode/mode-config.ts) |
| Placeholder | `/talent` is a preview of freelancer discovery.                                                                                                                  | Put service discovery under marketplace services. [Talent preview](../../../apps/web/features/talent/talent-page.tsx)                                                                                                                                                                                                             |
| Planned     | The current schema has no service listing or inquiry table. The work chat parent types have no service inquiry type.                                             | Add listings and the initial inquiry record in this block. Deliverable 2 adds the private thread, participant screens, and subsequent inquiry states. [Convex schema](../../../packages/backend/convex/schema.ts) · [Conversation schema](../../../packages/backend/convex/conversations/schema.ts)                               |

## Day 1 interface decisions

Use these defaults to start parallel work. The Convex engineer and both frontend engineers confirm the typed arguments, result shapes, and visibility rules before wiring the UI.

- **Routes.** Use `/marketplace/services` for browse, `/marketplace/services/[serviceId]` for public detail, and `/dashboard/services` for owner management. Keep pages thin and feature logic in `apps/web/features/services`. Use the existing marketplace guest experience and connected-user onboarding guard. Reuse the shared form, card, button, and empty-state components. [Marketplace shell](../../../apps/web/features/common/components/layout/app-shell.tsx) · [Onboarding guard](../../../apps/web/features/onboarding/components/onboarding-route-guard.tsx)
- **Listing lifecycle.** Start with title, plain-text description, category, immutable owner, and lifecycle timestamps. Agree on one small category vocabulary and text limits before building forms. Creation saves a draft. The owner can edit a draft or a published listing, publish valid content, and return a published listing to draft by unpublishing. Repeating an already-applied publish or unpublish returns the current state. Prices and binding terms belong to the custom-offer deliverable.
- **Ownership.** Resolve the account in Convex from the verified session subject and require completed onboarding for listing creation and inquiry start. Match the stored owner for management reads and mutations. Browser wallet arguments, profile role, and dashboard mode grant no access. Skip private queries until the session is ready and clear private UI state when the active account changes. [Convex session verifier](../../../packages/backend/convex/newsfeed/auth.ts) · [User lookup and onboarding](../../../packages/backend/convex/users/helpers.ts)
- **Discovery.** Provide title search, one category filter, clear-filter behavior, and bounded pagination. Browse newest published first and let search return relevance order. Apply the published constraint in the database query for browsing and search, and at read time for direct details. Return only public display fields. A guessed draft, unpublished, invalid, or missing link yields an unavailable result. [Existing search index pattern](../../../packages/backend/convex/jobs/schema.ts) · [Convex full-text search](https://docs.convex.dev/search/text-search)
- **Request handoff.** Use one Convex mutation that takes the verified session and listing ID. Derive the client from the session and the freelancer from the published listing, reject self-requests, and atomically create or reuse one `open` inquiry for that client and listing. A retry while the listing is published returns the same inquiry ID. A click after unpublishing returns unavailable, while the stored inquiry remains available for the Deliverable 2 workflow. Return the typed inquiry ID for confirmation and handoff. The only business write is to the inquiry table. [Convex mutation guarantees](https://docs.convex.dev/functions/mutation-functions)

Convex owns listing and inquiry state. The services feature uses `@repo/convex-client` for typed functions and IDs, with generated outputs refreshed through the existing Convex workflow. The request stops at the persisted inquiry. Custom offers, wallet transaction approval, escrow funding, and settlement belong to later deliverables. [Repository architecture](../../obsidian/Repository%20Map.md)

## Team and commit ownership

| Role                    | Proposed branch                   | Planned commits | Responsibility                                                                       |
| ----------------------- | --------------------------------- | --------------: | ------------------------------------------------------------------------------------ |
| Convex Backend Engineer | `instawards/s2-d1-convex`         |               7 | Schema, verified ownership, lifecycle, discovery queries, and inquiry persistence    |
| Frontend Engineer 1     | `instawards/s2-d1-listings-ui`    |               5 | Owner listing management, public discovery, and their UI tests                       |
| Frontend Engineer 2     | `instawards/s2-d1-request-ui`     |               4 | Public detail, authenticated request interaction, and their UI tests                 |
| Smart Contract Engineer | `instawards/s2-d1-boundary-tests` |               4 | Authorization, lifecycle, inquiry idempotency, and payment-boundary regression tests |
| **Total**               | **4 role branches**               |          **20** | **20 sub-sprints**                                                                   |

Open one attributable PR per role and record the original commit SHA for every sub-sprint before any squash merge. The dependency column shows what must be available before a commit can be validated. Owners can draft dependent work in parallel using the agreed types and test fixtures. Count code and test commits toward 20. Track merges, evidence, and handoff notes alongside the commits. Reserve the final 90 minutes of Day 2 for integrated checks, PR review, and the evidence walkthrough.

## Sprint 1 — Day 1 morning · Foundation and verified ownership

| Sub-sprint | Owner          | Depends on                | One commit                                                                                     | Done when                                                                                                                                                     |
| ---------- | -------------- | ------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C01        | Convex         | Day 1 interface decisions | Add the service listing table, validators, status and owner indexes, and typed API foundation. | The composed schema validates. Fixture drafts have a typed listing ID and owner. Browse indexes cover published status and category.                          |
| C02        | Convex         | C01                       | Add verified owner list and edit-detail reads.                                                 | The authenticated owner can read their listings in either state. An unrelated account or unavailable session receives no private listing data.                |
| C03        | Frontend 1     | Day 1 interface decisions | Build the owner listing form and management page structure against the agreed fields.          | Labeled form fields, validation feedback, and loading and empty states render through the feature slice. The page is ready to connect to the typed functions. |
| C04        | Frontend 2     | Day 1 interface decisions | Build the detail component for the public listing view and request slot.                       | Typed fixtures render the title, category, description, and public freelancer display. The component handles loading and unavailable results.                 |
| C05        | Smart Contract | C02                       | Add Convex private-read authorization tests.                                                   | Valid wallet and passkey session fixtures can read their own draft. Unrelated and expired sessions are denied, with assertions at the Convex boundary.        |

**Exit gate.** A verified account can read its own fixture draft through the real Convex query. Both frontend engineers have the same listing and inquiry types for assembly. If the existing verified-session flow is unavailable, diagnose it before wiring protected actions. Keep those actions gated until verification works.

## Sprint 2 — Day 1 afternoon · Create, edit, and publish

| Sub-sprint | Owner          | Depends on    | One commit                                                   | Done when                                                                                                                                                        |
| ---------- | -------------- | ------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C06        | Convex         | C01, C02      | Add draft creation and owner edit mutations.                 | Valid inputs save. Invalid fields, mismatched owners, and invalid sessions are rejected at the backend. Edits preserve ownership and publication state.          |
| C07        | Convex         | C06           | Add publish and unpublish mutations.                         | Only the owner can transition the listing. Publish validates required content, unpublish returns the same listing to draft, and repeated actions are safe.       |
| C08        | Frontend 1     | C02, C03, C06 | Connect management reads and create/edit forms to Convex.    | Owners can save a draft, reload it, and edit it. Errors preserve form input and private data clears on account change.                                           |
| C09        | Frontend 1     | C07, C08      | Connect publication controls and the owner navigation entry. | The owner can publish and unpublish from management, receives actionable feedback, and can open the published link when the detail route is available.           |
| C10        | Smart Contract | C06, C07      | Add listing lifecycle and write-authorization tests.         | Tests cover creation, edits in both states, publication, unpublication, invalid fields, and unrelated-owner rejection. Rejected writes leave stored data intact. |

**Exit gate.** The owner can create, edit, publish, and unpublish from the app. The listing ID and owner survive those transitions, and backend tests verify ownership.

## Sprint 3 — Day 2 morning · Public discovery and inquiry persistence

| Sub-sprint | Owner      | Depends on    | One commit                                                                    | Done when                                                                                                                                                                            |
| ---------- | ---------- | ------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C11        | Convex     | C01, C07      | Add indexed published browse and title search with category filtering.        | Search and category work together over paginated published rows. Tests cover hidden rows and browse ordering.                                                                        |
| C12        | Convex     | C01, C07      | Add the published-only detail query and public field projection.              | A published ID returns the agreed public fields. Hidden and missing listings return the same unavailable outcome, with test coverage.                                                |
| C13        | Frontend 1 | C11           | Add public browse, search, filters, pagination, and marketplace navigation.   | A client can discover a published service by title and category, reset filters, and follow a detail link. Loading, empty, and recoverable error states are visible.                  |
| C14        | Frontend 2 | C04, C12      | Connect the detail route to Convex and normalize the listing ID in analytics. | A direct published link loads, unavailable IDs get a consistent fallback, and the page-view path uses the existing route-template convention.                                        |
| C15        | Convex     | C01, C02, C07 | Add the minimal inquiry table, indexed lookup, and request mutation.          | A verified non-owner can open a published listing’s inquiry. The row records both participants and the listing. A retry returns the same ID within the same listing and client pair. |

**Exit gate.** A client can discover and open a published listing. The request mutation can persist and return an `open` inquiry through the generated API, ready for the UI to consume. Start C15 early in this block so the CTA and request tests can integrate as soon as its API is available.

## Sprint 4 — Day 2 afternoon · Request integration and acceptance

| Sub-sprint | Owner          | Depends on         | One commit                                                                     | Done when                                                                                                                                                                                                                                                        |
| ---------- | -------------- | ------------------ | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C16        | Frontend 2     | C14, C15           | Hook **Request this service** up to the real mutation.                         | The user can verify their session, submit once, retry a recoverable failure, and get confirmation tied to the persisted ID. An obsolete response after an account change cannot appear as the new account’s success.                                             |
| C17        | Smart Contract | C15                | Add Convex inquiry authorization and idempotency tests.                        | Verified clients create one record per listing/client pair, including on repeat or concurrent submissions. Self, unavailable listing, and invalid-session requests fail without modifying the inquiry state.                                                     |
| C18        | Frontend 1     | C08, C09, C13      | Add owner management and discovery UI regression tests.                        | Tests cover edit and publication controls, combined search/category filtering, filter reset, and empty results.                                                                                                                                                  |
| C19        | Frontend 2     | C14, C16           | Add detail and request interaction regression tests.                           | Tests cover the hidden-detail fallback, verification, pending and failure states, retry, persisted confirmation, and stale-account results.                                                                                                                      |
| C20        | Smart Contract | C07, C11, C12, C15 | Add a connected Convex regression for the listing-to-inquiry payment boundary. | Publish → discover → request → unpublish exercises the real Convex functions in the test harness. The requested inquiry stays associated, the listing leaves browse/search/detail, and escrow and transaction records show zero additions or changes throughout. |

**Exit gate.** All four roles review the integrated flow and run the validation below. Collect evidence on the reviewed build before the end of Day 2. If the request action cannot persist an inquiry, record the Deliverable 1 evidence as partial with the exact gap.

## Validation and reviewer evidence

Use the existing `convex-test` harness with the composed schema and synthetic verified-session fixtures. Use Vitest and React Testing Library for web interactions. Run focused suites as each sub-sprint lands and these package checks on the integrated branch. [Backend test module setup](../../../packages/backend/tests/convexModules.ts) · [Verified messaging test pattern](../../../packages/backend/tests/conversations.test.ts) · [Web manifest](../../../apps/web/package.json) · [Backend manifest](../../../packages/backend/package.json)

```sh
pnpm --filter @repo/backend test
pnpm --filter web test
pnpm --filter @repo/backend lint:check
pnpm --filter web lint:check
pnpm --filter @repo/backend typecheck
pnpm --filter web typecheck
pnpm --filter web build
git diff --check
```

| Walkthrough                                                                   | What to capture                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Freelancer creates, edits, and publishes a draft                              | Owner management screenshot and focused test output. Use separate freelancer and client accounts with completed onboarding in the reviewer environment.                                                                                                                                                                                                          |
| Client searches by title, filters by category, and opens the published detail | Browse and detail screenshots. Include a second category so the filter visibly changes the results.                                                                                                                                                                                                                                                              |
| Client selects **Request this service** and retries once                      | Confirmation screenshot, one redacted persisted inquiry reference, and test output showing no escrow or transaction writes. Use the existing wallet or passkey session for sign-in.                                                                                                                                                                              |
| Owner unpublishes the listing                                                 | Verify it disappears from browse and search and the saved direct link is unavailable to the client. Include test output for unrelated-account read and edit denials.                                                                                                                                                                                             |
| Team submits the evidence package                                             | Link the reviewer-accessible preview and reviewed SHA, a service URL that remains published, walkthrough, screenshots, relevant test results, merged PRs, and C01–C20 commit map. Verify preview access under the existing waitlist and session settings. Smoke-test the forms, filters, and request feedback on a narrow viewport and with keyboard navigation. |

Record any failed or blocked checks with the corresponding acceptance step. The walkthrough validates the off-chain feature. The SOW’s five Testnet service-to-release demonstrations and at least 20 passing automated tests are 30-day targets. [Sprint 2 SOW, §§3.8 and 6.1–6.3](Highrable%20Instawards%202%20SOW.md)

## Deliverable 2 handoff

Hand off the typed inquiry ID, listing and participant associations, request mutation, replay rule, and checks for listing visibility. Deliverable 2 can attach the existing conversation system to that inquiry and add participant-scoped access and later states. During implementation, update the affected vault notes for routes, schema, auth, and lifecycle once the behavior is verified. [Feature Development workflow](../../obsidian/workflows/Feature%20Development.md)
