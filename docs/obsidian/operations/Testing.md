---
type: runbook
area: operations
status: current
last_updated: 2026-12-29
source_of_truth: repository
---

# Testing

## Sprint 2 service requests

Run `pnpm --filter web test features/services` for public detail, discovery, management and request interactions.
The C19 request suite mounts `ServiceDetailPage` inside `SocialSessionProvider` with simulated wallet, passkey, session transport and Convex responses.
It checks verification, duplicate submission prevention, safe retry, the returned inquiry ID, access errors and late results after account changes, disconnects, navigation or unpublishing.
Run `pnpm --filter @repo/backend test c15.inquiries` separately to check persistence and authorization in the local Convex harness.
Live wallet and deployment checks remain separate.

## Sprint 2 Deliverable 3 C04 asset compatibility

`apps/web/core/stellar/payment-assets.test.ts` verifies configured stablecoin contract IDs, classic issuer to network-specific SAC conversion, optional native XLM, exact integer-unit round trips at 0, 6, 7, and 18 decimals, and invalid or excess-precision amounts. `apps/web/core/stellar/escrow-contract.test.ts` confirms that zero, negative, and over-precision amounts do not reach the contract executor. `packages/backend/tests/service-listings/c04.asset-compatibility.test.ts` checks the same configured asset IDs and records the existing backend fallback when no assets are configured.

Run the focused suites from their package directories with `node_modules/.bin/vitest run core/stellar/payment-assets.test.ts core/stellar/escrow-contract.test.ts` in `apps/web`, then `node_modules/.bin/vitest run tests/service-listings/c04.asset-compatibility.test.ts tests/service-listings/c20.payment-boundary.test.ts` in `packages/backend`. The local C04 run passes 24 web tests and 6 backend tests. Web TypeScript and both backend source/test TypeScript projects pass. Scoped oxlint and oxfmt checks pass. These are local helper and executor-boundary tests, not live Stellar or deployed Convex evidence.

## GitHub Actions CI

`.github/workflows/ci.yml` runs on pushes to every branch, including merge commits on the target branch, and when pull requests are opened, reopened, or updated. Updating an open pull request by pushing to its branch can create both a push run and a pull request run. Each event can finish independently when commits arrive close together.

CI checks changed-file formatting, runs package lint and type checks, executes the web, backend, and deployment identity tests, builds the web app with isolated configuration, and tests and builds all three Soroban contracts. The `required` job reports the combined result. Branches receive this workflow when the change lands on them.

The changed-file formatting check skips the imported `.agents/skills/` library, Obsidian vault notes, and generated Convex files. The skill library includes a newline-delimited dataset stored with a `.json` extension.

## Test layers

The Deliverable 2 C19–C24 final local run passes 346 web tests, 361 backend tests, and 49 deployment-verifier tests. Administrator and participant acceptance use real components with controlled external seams, paired with separate actual backend/domain tests. See [the C24 final evidence map](../../instawards/Deliverable-2-C24-Participant-Acceptance-Evidence.md). Production contract build provenance and live deployment identity are still unavailable.

Deliverable 2 C22 extends participant integration coverage for revoked access during writes, stale wallet/case results, independent accessible form recovery, and saved-hash refresh without resubmission. The participant and attachment suites pass 60 tests across 10 files at this checkpoint; see [C22 evidence](../../instawards/Deliverable-2-C22-Participant-Integration-Evidence.md). This is local mocked transport/component evidence.

| Layer | Command/location | Scope |
| --- | --- | --- |
| Web unit/component tests | `pnpm --filter web test` | Vitest suite under `apps/web`. |
| Backend Convex tests | `pnpm --filter @repo/backend test` | In-memory `convex-test` regression suite under `packages/backend/tests/`, using the real schema and explicit Convex module map. |
| Type/lint/build checks | `pnpm build`, `pnpm lint:fix` | Next build, TypeScript, oxlint/oxfmt through package scripts. |
| Soroban contract tests | `cd contracts && cargo test` | Escrow/reputation behavior using Soroban test utilities. |
| Deployment verification | `pnpm contracts:verify:testnet` | Live testnet wiring/admin/allowlist checks; requires Stellar CLI identity and network access. |

## Backend dispute regression harness

The C02 backend harness uses `convex-test` with the real composed schema from `packages/backend/convex/schema.ts`, an explicit module map, Vitest 5, and the Edge Runtime environment. Tests and fixtures live outside deployable Convex functions in `packages/backend/tests/`; `tests/tsconfig.json` type-checks them separately from `convex/tsconfig.json`.

### Sprint 2 service listing API coverage

`packages/backend/tests/service-listings/` exercises the composed schema, public owner-read actions, and public write mutations through the explicit Convex module map. C02 covers pagination, privacy, malformed arguments, and invalid or unresolvable sessions. C06 covers external-wallet and passkey draft creation, onboarding, edits in both listing states, owner readback, and rejected-write preservation.

C07 adds 15 cases for publish, unpublish, and republish on the same ID, including an external-wallet owner and a passkey owner without completed onboarding. It covers repeated and concurrent duplicate calls, C02 list and detail readback, controlled timestamps, and complete stored listing records. Rejection cases cover invalid stored text, malformed arguments, invalid sessions, missing IDs, and other owners' rows in both statuses. C10 adds 10 connected lifecycle and write-authorization cases. Both external-wallet and passkey owners create, edit in draft and published states, publish, unpublish, and republish the same listing. Invalid owner edits and unrelated-owner edit/publication attempts verify complete listing-table snapshots remain unchanged. C11 covers public browse and title search through the generated API, cursor pagination, category filtering in both modes, description-only exclusion, exact public projection including an absent optional timestamp, draft hiding, validation, and visibility changes through real C07 mutations. C12 exercises `getPublishedListing` through the generated API: exact guest projection, literal description, optional avatar, display-name fallback, hidden drafts, deleted/malformed/wrong-table IDs, argument validation, and publish/unpublish/republish visibility on the same ID. The harness uses local in-memory Convex state, signed token fixtures, and a controlled clock. Run `pnpm --filter @repo/backend exec vitest run tests/service-listings` for the focused suite, which passes 68 tests across seven files. The full backend suite passes 614 tests across 30 files. Backend lint, backend and Convex-client type checks, formatting, and `git diff --check` pass. These are local in-memory tests; they do not prove deployed Convex behavior.

C15 implements the `requestServiceListing` mutation. C17 extends its regression coverage with concurrent initial requests for external-wallet and passkey clients, retries after advancing the clock, exact inquiry associations for different listing/client pairs, and complete inquiry-table snapshots around invalid-session, onboarding, self-request, unavailable-listing, and malformed-ID rejections. The unpublish/republish flow confirms the existing inquiry survives and its ID is reused. The focused service-listing suite passes 78 tests across eight files, and the full backend suite passes 624 tests across 31 files. Backend typecheck, lint, formatting, and `git diff --check` pass. The current local harness serializes top-level mutations, so concurrent calls verify overlap behavior within `convex-test`, not production contention. These signed-token tests exercise session verification paths but do not prove wallet possession or deployed Convex behavior.

Sprint 2 Deliverable 2 C05 adds `tests/service-listings/c05.private-inquiry-detail.test.ts`. The generated public action returns exactly `{ role, status, listingTitle }` to the external-wallet client or passkey freelancer across all four statuses and after unpublication. It returns `null` for an unrelated user, malformed/wrong-table/deleted inquiry IDs, and a missing linked listing; absent, invalid, expired, and unresolvable sessions share the generic `FORBIDDEN` response. A read snapshot confirms no inquiry or conversation records are created. The focused service-listing and conversation suites pass 102 tests across 12 files; the full backend suite passes 643 tests across 34 files. Backend and Convex-client type checks, backend lint, scoped formatting, and `git diff --check` pass. These signed-token checks are local in-memory Convex evidence and do not prove wallet possession or deployed behavior.

Sprint 2 Deliverable 2 C08 extends `tests/service-listings/c15.inquiries.test.ts` to verify that external-wallet and passkey requests each create one canonical empty thread visible in both stored participants' inboxes, with exactly those two active memberships. Replaying a request preserves the inquiry, conversation, and membership records, while an unrelated signed user cannot see the thread. A missing freelancer record causes thread resolution to fail and leaves inquiry, conversation, and membership snapshots unchanged. The focused service-listing and conversation suites pass 112 tests across 13 files; the full backend suite passes 653 tests across 35 files. Backend and Convex-client type checks, backend lint, scoped formatting, and `git diff --check` pass. These are local `convex-test` results and do not prove deployed Convex behavior or wallet possession.

Sprint 2 Deliverable 2 C10 adds `tests/service-listings/c10.inquiry-provisioning.test.ts`. It covers overlapping repeat requests for external-wallet and passkey clients, a request competing with both participants opening a legacy inquiry, transaction rollback when the second membership write exceeds a configured document-write limit, and participant detail/thread access plus stable IDs through listing unpublish and republish for request-created and legacy inquiries. Complete inquiry, conversation, and membership snapshots verify replay preservation and rollback. The focused service-listing and conversation suites pass 118 tests across 14 files; the full backend suite passes 659 tests across 36 files. Backend typecheck, Convex-client typecheck, backend lint, scoped formatting, and `git diff --check` pass. Convex-test serializes top-level mutations, so overlapping calls prove convergence within the local harness, not production database contention or retry behavior. This is local in-memory evidence and does not prove deployed Convex behavior or wallet possession.

Sprint 2 Deliverable 2 C12 adds `tests/service-listings/c12.close-service-inquiry.test.ts` with nine cases. It covers closure by either participant; exact `NOT_FOUND`, `FORBIDDEN`, and `BAD_REQUEST` results; write-free repeat close; retained history, inbox access and read tracking; rejection of sends and sender-owned deletes; and rejection when a stale active thread conflicts with stored `closed` status. It also verifies threadless legacy close during unpublication, locked provisioning on later participant open or published request replay, and closure preservation through request replay. The focused C12 file passes 9 tests; C06, C10, C12, C20 and the conversation regression pass 28 tests across five files. The full backend suite passes 668 tests across 37 files. Backend lint, backend source/test type checks, Convex-client type check, scoped formatting, and `git diff --check` pass. C20's funded-escrow fixture confirms closure and request replay leave escrow and transaction snapshots unchanged. These are local in-memory Convex tests, not deployed or wallet-possession evidence.

Sprint 2 Deliverable 2 C15 adds `tests/service-listings/c15.inquiry-authorization-lifecycle.test.ts`. The connected request/detail/close flow covers external-wallet and passkey accounts in both participant role assignments, exact `{ role, status, listingTitle }` projections before and after closure, locking of the canonical conversation, and write-free repeat close. A four-status matrix verifies each stored participant can read the target while a client with a separate inquiry on the same listing receives `null` for target detail and `NOT_FOUND` on close. Invalid and expired sessions receive `FORBIDDEN` from both detail and close; either authorized participant receives `BAD_REQUEST` when trying to close `offer_sent` or `accepted`. Invalid/expired request sessions and a valid replay after unpublication preserve complete inquiry, conversation, and membership table snapshots, including the separate inquiry.

Run the focused regression set with:

```sh
pnpm --filter @repo/backend exec vitest run tests/service-listings/c15.inquiry-authorization-lifecycle.test.ts tests/service-listings/c05.private-inquiry-detail.test.ts tests/service-listings/c15.inquiries.test.ts tests/service-listings/c10.inquiry-provisioning.test.ts tests/service-listings/c12.close-service-inquiry.test.ts
```

It passes 45 tests across five files. `pnpm --filter @repo/backend test` passes 675 tests across 38 files. `pnpm --filter @repo/backend typecheck`, `pnpm --filter @repo/backend lint:check`, scoped `oxfmt --check` on the new test, and `git diff --check` pass. These are local composed-schema `convex-test` results with signed session fixtures and the fixed test clock; they do not prove wallet possession or deployed Convex behavior.
Sprint 5 C17 adds `tests/conversations/c17.private-inquiry-isolation.test.ts`. It creates two inquiries through the public request mutation for the same client and freelancer and verifies distinct conversations, isolated histories, same-thread reply/read behavior, and rejected cross-thread replies and read cursors without record changes. For open and closed inquiries, a fixture adds an unrelated signed account to stale conversation membership data; inbox and unread results omit both inquiry threads, while ID-based loads and writes remain denied. Existing-file, uploaded-file, external-link, and message-send attachment associations against an inquiry message all fail without changing inquiry, conversation, membership, message, read, attachment, or access-log records. The focused C04/C06/C12/C17 group passes 20 tests across four files; the full backend suite passes 671 tests across 38 files. Backend lint, backend source/test type checks, formatting, and `git diff --check` pass. These local in-memory signed-session tests do not prove wallet possession or deployed Convex behavior.

Deliverable 2 C20 extends `tests/service-listings/c20.payment-boundary.test.ts` through the generated Convex API. Two scenarios swap external-wallet and passkey participants between client and freelancer. Each starts from a complete snapshot containing an existing funded escrow and its successful funding transaction, then covers owner publication, public browse/search/detail, request and replay, text messages and a reply from both participants, unrelated signed-account denial, closure, and unpublication. The test checks full escrow and transaction table equality after each phase. It also snapshots inquiry, conversation, membership, message, and read records around replay, denied writes, closure, and closed-state replay. The focused C10/C12/C17/C20 run passes 20 tests across four files; the full backend suite passes 679 tests across 39 files, and the full web suite passes 900 tests across 94 files. Backend lint and backend/Convex-client type checks pass. Web lint completes with warnings in unrelated existing files, web typecheck passes, and the production build is recorded in the [C20 evidence note](../evidence/Deliverable-2-C20-Service-Inquiry-Payment-Boundary-Evidence.md). These are local in-memory Convex tests with signed-session fixtures. They do not prove wallet possession, deployed Convex behavior, Stellar execution, or Testnet payment behavior. The automated fixture evidence remains separate from the reviewer browser walkthrough.

Sprint 2 C04 reuses the funded-job fixture in `tests/fixtures/funded-job.ts` to seed an external-wallet client, a passkey freelancer, and an existing funded escrow with its successful funding transaction. `tests/conversations/c04.mixed-wallet-work-thread.test.ts` provisions one existing job conversation through the public API, confirms both signed participants can send and read history with stored client/freelancer attribution, and verifies unrelated and expired sessions cannot read or send. Denied writes preserve the full conversation/message records, and the escrow and transaction snapshots remain unchanged. Run `pnpm --filter @repo/backend exec vitest run tests/conversations/c04.mixed-wallet-work-thread.test.ts` for the focused case. This is local in-memory evidence and does not prove wallet possession or deployed behavior.

Dispute fixtures seed users, a client, an assigned freelancer, an unrelated wallet, a configured administrator, a job, and a funded or submitted escrow directly. They support both micro-gig and milestone parents. Tests then create disputes through `api.disputes.createDispute` and exercise administrator paths through `api.admin` with synthetic test-only environment values. Each test receives a fresh in-memory database and deterministic clock; environment and timer stubs are restored after each test. No network calls, live credentials, or mocked authorization/dispute helpers are used.

The Deliverable 2 C02 extension adds parameterized parent/reason/wallet/status/event vocabulary checks, optional event-status fields, unknown/type/wrong-table rejection checks, `by_assignedAdmin_updatedAt` isolation and ordering, generated `api.disputes` export references, malformed public arguments with rejected-write preservation, participant present/missing/denied result shapes, and the legacy rejecting moderator-note/resolution placeholders. Working administrator APIs remain under `api.admin`.

At the Deliverable 2 C02 checkpoint, the focused schema/index/API contract run passed 59 tests and the backend suite passed 154 tests across 10 files. The backend source and test TypeScript projects both type-check; local tests use deterministic in-memory Convex state and do not prove Stellar RPC execution, transaction signing/submission, deployed contract identity, or chain event ingestion.

## Sprint 2 services web UI coverage

C18: `pnpm --filter web test features/services` passes 70 tests across 7 files (12 new owner management and discovery regressions in `service-management-page.test.tsx` and `service-discovery-page.test.tsx`); web typecheck and lint (0 errors) pass. Mocked local UI evidence only.

Sprint 2 Deliverable 2 C18 adds `features/services/components/service-inquiry-discussion.test.tsx`. It mounts the private inquiry route with the real `SocialSessionProvider`, inquiry page and `ConversationThread`, and covers text and replies between both participants, failed sends and lookups, confirmed and retried closure, read-only history for both participants, and clearing private content and drafts on disconnect or wallet change.

Sprint 2 Deliverable 2 C19 adds `features/services/components/service-inquiry-entry.test.tsx`. It follows the actual link from the client's request confirmation and from the freelancer's Messages → Clients row into the same discussion. It also covers pending requests, retry after a lost response, retry of a failed discussion load, and an unrelated account that gets no inbox link or shared-link content.

Both suites share the in-memory Convex stand-in `features/services/testing/private-inquiry-backend.ts`. Wallet identity, session transport and Convex are simulated, so this is local UI evidence. Real authorization is covered by the backend C15 and C17 suites.

Sprint 2 Deliverable 3 C02 adds `features/services/lib/offer-terms.test.ts` and `features/services/components/service-offer-form.test.tsx`. They cover term validation, exact amounts up to the `i128` limit, deadline display, preview, accessible errors, kept input, a deadline that expires during preview, and duplicate-send blocking. Contract IDs are synthetic and `onSubmit` is a mock, so this is local UI evidence only.

Sprint 2 Deliverable 3 C07 adds `features/services/components/service-offer-proposal.test.tsx` and a mapping case in `offer-terms.test.ts`. They cover the exact mutation arguments, duplicate-click blocking, operation ID reuse after a lost response, new IDs for edited terms, each failure message with the draft kept, and unmounting while pending. The Convex mutation is a mock, so this is local mocked evidence; the backend C06 suite covers the real replay and conflict rules.

Sprint 2 Deliverable 3 C08 adds `features/services/components/service-offer-decision-actions.test.tsx`. It renders fixtures through `ServiceInquiryView` and covers the exact version and terms in both dialogs, write-free Cancel and Esc, focus on open, close and completion, one call per double confirm, the locked pending state, failure and retry, a revision arriving while a dialog is open, and every state that must hide the actions. `onDecideOffer` is a mock and jsdom has no layout, so this is local UI evidence only; it does not prove scrolling or a real decision write.

Sprint 2 Deliverable 3 C09 adds `tests/service-listings/c09.revise-service-inquiry-offer.test.ts` through the signed public mutation. Fourteen cases cover pending revisions, a seeded declined version and reproposal, both-participant readback, historical retries after a newer version, changed retry terms/expectations, competing revisions, invalid/missing/stale versions and terms, unauthorized callers, missing listings before replay, and accepted/closed inquiry rejection. Complete snapshots verify prior version terms and decisions survive, retries and rejected writes are write-free, and successful proposals leave conversation, membership, message, read, escrow, and transaction records unchanged. The C09 file passes 14 tests; all service-listing tests pass 170 tests across 19 files; the full backend suite passes 720 tests across 44 files. Backend lint and backend, Convex-client, and web type checks pass. These are local in-memory signed-session tests; competing `convex-test` mutations serialize and do not establish production contention behavior.

Sprint 2 Deliverable 3 C10 adds `tests/service-listings/c10.decide-service-inquiry-offer.test.ts` through the signed public mutation. Nine cases cover accept/decline receipts, both-participant history, decisions after unpublication, decline then reproposal, stale decisions after revision, historical retries after a newer version and closure, changed retry payloads, invalid/expired sessions, wrong roles, missing listings, and cross-inquiry offers. Complete snapshots verify rejected calls and retries are write-free and successful decisions preserve terms, chat, escrows, and transactions. The C10 file passes 9 tests; all service-listing tests pass 179 tests across 20 files; the full backend suite passes 729 tests across 45 files. Backend lint, backend and Convex-client type checks, scoped formatting, and `git diff --check` pass. This is local in-memory signed-session evidence only, not deployed Convex or live-chain behavior.

Sprint 2 Deliverable 3 C11 adds `tests/service-listings/c11.service-inquiry-offer-authorization.test.ts` through the generated Convex API. Seven cases cover external-wallet and passkey role assignments, participant offer reads, accept and decline of the current revision, stale decision rejection, invalid and expired sessions, swapped-role proposal and decision attempts including saved operation IDs, sibling inquiry isolation, and cross-inquiry offer IDs including a decision replay. Complete inquiry, offer, version, conversation, membership, message, read, escrow, and transaction snapshots verify denied calls and exact retries are write-free. The focused C05/C06/C09/C10/C11 regression passes 50 tests across five files, all service-listing tests pass 186 tests across 21 files, and the full backend suite passes 736 tests across 46 files. Backend and Convex-client type checks, backend lint, scoped formatting, and `git diff --check` pass. This is local in-memory signed-session evidence and does not prove wallet possession, deployed Convex behavior, or live-chain behavior.

## Deliverable 3 C02 participant API contract coverage

The Deliverable 3 C02 extension keeps the existing public dispute API and adds compile-time drift checks in [`api.contract.test.ts`](../../packages/backend/tests/disputes/api.contract.test.ts). The generated `api.disputes` key set and all 20 public function names are checked, and `FunctionArgs`/`FunctionReturnType` plus Vitest `expectTypeOf` assertions cover ten participant queries and six creation/evidence/response/marking mutations. Expected types are local to the test: typed IDs, required versus optional arguments, mutation returns, nullability, serialized attachment enrichment, permission-result shapes, and the current status, marking-phase, reason, and event unions are frozen without adding competing application types.

The same suite sends otherwise-valid inputs with an unexpected top-level argument to all ten participant queries and six participant mutations. Rejected mutations are checked against complete before/after snapshots of every current Convex table. The focused three-file contract run passes 62 tests, three above the Deliverable 2 C02 baseline of 59; the full backend run passes 364 tests across 13 files. Existing C05 authorization, C08/C09 evidence and creation, C13/C14 marking, C19 participant evidence, and C21 reconciliation suites remain the behavioral evidence rather than being duplicated. See the [Deliverable 3 C02 evidence map](../../instawards/Deliverable-3-C02-Participant-API-Contract-Evidence.md).

Backend source and test-project TypeScript checks, scoped oxlint, and scoped oxfmt pass. This is local in-memory Convex contract evidence only. It does not prove frontend accessibility or responsive behavior, wallet signing or possession, Stellar execution, deployed contract identity, or live-chain acceptance; caller-supplied wallet addresses retain the existing identity limitation.

## Deliverable 2 C05 authorization and creation matrix

`packages/backend/tests/disputes/c05.authorization.test.ts` uses the real composed schema, deterministic fixtures, and public Convex functions. The focused run passes 111 tests. It covers all supported participant/status/entry-path combinations, legacy jobs without `jobType`, canonical parent and participant derivation, one opening audit event, configured nonparticipant administrators, profile-role isolation, unassigned/non-eligible escrows, malformed/missing/wrong-table/conflicting parent graphs, explicit escrow ambiguity resolution, active duplicate statuses and aliases, independent milestone conflicts, and terminal/long-history behavior.

C05 rejection cases seed valid evidence and an accepted agreement, then compare complete document snapshots before and after failure across disputes, attachments, dispute events, notifications, conversations/messages, agreement records/versions/events, and linked job/milestone/escrow records. The full backend suite passes 239 tests across 10 files; backend source/tests type-check, scoped oxlint passes, and the changed test file passes oxfmt. No production, schema, generated, frontend, contract, migration, or deployment changes were needed. This is local in-memory Convex evidence only, not live-chain or signed-session verification.

## Deliverable 2 C10 participant timeline regression coverage

`apps/web/features/disputes/components/dispute-timeline.test.tsx` derives typed fixtures from the generated Convex return type and covers every timeline event type and actor role, optional status fields, attachments, transaction links, loading/empty states, keyed wallet/dispute replacement, and repeated retryable failures. `dispute-participant-integration.test.tsx` uses the real participant detail, action, and timeline components to preserve drafts across timeline failure, prove retry is free of mutations and Stellar operations, and verify permission revocation/disconnect cleanup plus current-wallet/current-case restoration.

The exact focused command `pnpm --filter web test features/disputes` passes 54 tests across 9 files. `pnpm --filter web exec tsc --noEmit`, scoped oxlint, and scoped oxfmt checks pass. These are mocked local UI checks only; list, route, and status-label acceptance remains covered by the existing C04 tests, and no live Convex, wallet-possession, Stellar, deployment, or contract behavior is proven. See `docs/instawards/Deliverable-2-C10-Participant-Timeline-Evidence.md` for the acceptance map and commands.

## Deliverable 2 C11 administrator evidence review

The administrator detail suite covers independent case/event evidence, metadata, empty and missing references, null/unsafe/deleted/blocked attachments, safe descriptive links, refresh replacement, 404/403 removal, retryable failures, and no-write/no-Stellar refresh behavior. The real protected-page integration suite covers assigned-admin rendering through `AdminSessionGate`, wallet changes, disconnects, and late detail responses.

`pnpm --filter web test features/admin` passes 173 tests across 7 files, and `pnpm --filter web test` passes 286 tests across 23 files. Web TypeScript, scoped oxlint/oxfmt, and `pnpm --filter web build` pass. These are mocked local UI/session/API checks only; live Convex, storage URL availability, Stellar, deployment, and transaction execution are not proven. See `docs/instawards/Deliverable-2-C11-Admin-Evidence-Review-Evidence.md`.

## Contract coverage to preserve

The Rust tests cover initialization/reinitialization, authorization, amount/rating validation, duplicate reputation completion, aggregate statistics, escrow lifecycle/status guards, dispute flows, asset allowlisting, and contract wiring assumptions. Read the tests before changing a contract error or status.

## C20 Soroban state regression checks

Run `cd contracts && cargo test --offline -p highrable-escrow c20_` for the six C20 tests, then `cargo test` for the full contract workspace. C20 verifies 84 rejected calls across both dispute entry states and settlement/ordinary terminal outcomes, including complete escrow and balance preservation, unchanged reputation records/statistics, and no new dispute or token-transfer events. Exact invocation-scoped mocks authorize the correct actors with valid arguments so failures exercise state guards. Current verified totals are 61 escrow and 9 reputation tests.

`pnpm contracts:build` may attempt workspace dependency downloads before executing its script. In the C20 environment those downloads encountered registry DNS failures; running the defined underlying command, `cd contracts && stellar contract build`, successfully built both WASM contracts without installing JavaScript dependencies. See [C20 evidence](../../instawards/C20-Dispute-State-Regression-Evidence.md) for exact results and local-only limits.

## Web/chain boundary cases

When changing wallet or contract code, test at least:

- external wallet signing and user rejection;
- passkey smart-account preflight and authorization-entry signing;
- simulation failure versus submission failure versus confirmation timeout;
- correct client/freelancer/admin actor for each escrow action;
- integer amount/decimal conversion and unsupported assets;
- network/passphrase/RPC/Horizon mismatch handling;
- Convex phase persistence when chain submission succeeds, fails, or times out.

## What is not automatically proven

Passing local tests does not prove deployed contract IDs are wired correctly, a relayer is funded/available, production auth TODOs are resolved, or attachment/proof privacy is complete. Use [[operations/Deployment]] and [[stellar/Mainnet Readiness and Relayers]] for those checks.

## Multiple dispute-admin checks

The backend now has a focused Vitest 5 + convex-test harness using the edge-runtime environment. Run it with pnpm --filter @repo/backend test. Current backend cases cover secret/capability separation, profile-role isolation, grant/revoke state, concurrent claims, stale assignment actors, owner participant conflicts, active settlement locking, and idempotent completion. Rust coverage includes owner-managed contract membership, actor auth failure, multi-admin settlement, unknown actors, and participant conflicts.

## C22 administrator regression coverage

C22 adds a protected-page integration suite at `apps/web/features/admin/admin-protected-pages.integration.test.tsx` using the real `AdminSessionGate`, TanStack Query, and admin HTTP client with mocked wallet infrastructure and HTTP responses. It covers pre-verification read blocking, wallet mismatch, passkey mode, page-level 401/403 cache eviction, wallet changes, disconnects, stale-response isolation, and retryable reads without writes.

`apps/web/features/admin/admin-dispute-detail-page.test.tsx` now drives the real settlement coordinator with deferred phase and signed-identity callbacks. It covers preparation through final recording, duplicate-click protection, explorer links, signing/simulation retry, verified failure retry, signed/submission/confirmation/final-recording uncertainty, pending/reconciliation failure, read-only refresh retry, and 0/1/9999/10000-bps submission boundaries. The focused administrator suite passes 135 tests; the full web suite passes 211 tests. These are mocked component/integration tests, not live Testnet end-to-end evidence.

## C21 reconciliation coverage

`packages/backend/tests/disputes/c21.reconciliation.test.ts` adds deterministic retry/reconciliation integration coverage on top of the existing C13 and C17 suites. It exercises dispute creation, marking callbacks, `escrows.updateEscrowStatus`/`milestones.updateMilestoneEscrowStatus`, administrator settlement callbacks, `syncMutations`, parent-job aggregation, transaction records, and dispute side effects. The suite covers micro-gigs, milestones, sibling isolation, all three settlement outcomes, callback conflicts/replays, settlement retry/uncertainty, and atomic rollback. Test-only helpers provide scoped admin membership and sibling milestones; no generated Convex files are edited.

The focused C21 run and full backend run both pass 99 tests. Backend source and test TypeScript projects, scoped oxlint, and oxfmt checks also pass. These tests prove local Convex bookkeeping only; they do not prove live Stellar RPC reads, transaction execution, or deployed-contract behavior.
