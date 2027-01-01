---
type: reference
area: data
status: current
last_updated: 2026-12-29
source_of_truth: repository
---

# Convex Schema

The authoritative schema entry point is `packages/backend/convex/schema.ts`, which imports domain table definitions. Generated data-model/API files are derived outputs.

## Tables

| Table | Source | Role |
| --- | --- | --- |
| `users` | `users/schema.ts` | Wallet-linked identity, role, profile, onboarding, wallet type. |
| `privateEmails` | `users/private_email_schema.ts` | Per-wallet email, accessible only through verified-session owner query/mutation; excluded from returned user documents. |
| `jobs` | `jobs/schema.ts` | Job/micro-gig or milestone-project parent, budget, asset, lifecycle, deadlines, revisions. |
| `serviceListings` | `service_listings/schema.ts` | Freelancer service listing content, category, owner, draft/published state, and publication timestamps. |
| `serviceInquiries` | `service_inquiries/schema.ts` | One inquiry per listing and client, with user-ID participant links and an inquiry status. |
| `serviceOffers` | `service_inquiries/schema.ts` | Inquiry link, current version number, and optional accepted version number. |
| `serviceOfferVersions` | `service_inquiries/schema.ts` | Numbered terms snapshots with proposal metadata and an optional decision. |
| `milestones` | `milestones/schema.ts` | Ordered project phases, assignment, escrow, deadline, continuation, and revision state. |
| `applications` | `applications/schema.ts` | Freelancer proposals for jobs/milestones. |
| `escrows` | `escrows/schema.ts` | Convex mirror of Soroban escrow plus transaction and sync metadata. |
| `workAgreements` | `work_agreements/schema.ts` | Current agreement aggregate and participant/term state. |
| `workAgreementVersions` | `work_agreements/schema.ts` | Versioned content, snapshot, hash, terms, acceptance, and lock fields. |
| `workAgreementEvents` | `work_agreements/schema.ts` | Agreement audit timeline. |
| `workSubmissions` | `work_submissions/schema.ts` | Proof metadata, attachments, revision relationship, anchor status. |
| `attachments` | `attachments/schema.ts` | Convex storage/external files, visibility, protection, parent links. |
| `attachmentAccessLogs` | `attachments/schema.ts` | Preview/download/access audit records. |
| `conversations` | `conversations/schema.ts` | Parent-linked threads and participants. |
| `messages` | `conversations/schema.ts` | User/system/event messages and attachment links. |
| `conversationReads` | `conversations/schema.ts` | Per-wallet read cursor/unread snapshot. |
| `deadlineReminders` | `deadlines/schema.ts` | Scheduled reminder queue and delivery status. |
| `notifications` | `deadlines/schema.ts` | Wallet-scoped workflow notification feed. |
| `deadlineAuditEvents` | `deadlines/schema.ts` | Deadline change history. |
| `revisionRequests` | `revisions/schema.ts` | Revision requests, counts, status, deadlines, and submission links. |
| `cancellationRequests` | `cancellations/schema.ts` | Participant cancellation request and on-chain status. |
| `cancellationEvents` | `cancellations/schema.ts` | Cancellation timeline. |
| `disputes` | `disputes/schema.ts` | Evidence, participant responses, review, settlement, and on-chain dispute state. |
| `disputeEvents` | `disputes/schema.ts` | Dispute timeline/moderation events. |
| `disputeAdmins` | `admin/schema.ts` | Network/contract-scoped dispute wallet membership and active/revoking/revoked access state. |
| `disputeAdminOperations` | `admin/schema.ts` | Owner-authenticated grant/revoke operation identity, status, transaction hash/expiry, and recovery timestamps. |
| `disputeAssignmentEvents` | `admin/schema.ts` | Audit log for case claims, releases, and owner reassignment. |
| `settlementAttempts` | `admin/schema.ts` | Settlement identity, actor, immutable resolution terms, transaction, and phase; one active attempt per escrow. |
| `reputationRecords` | `reputation_records/schema.ts` | Convex mirror/display record for released escrow reputation. |
| `registryRegistrations` | `registry/schema.ts` | Verified wallet registration timestamp scoped by Stellar network and registry contract, plus verification time. |
| `transactions` | `transactions/schema.ts` | Application transaction audit records, fee-path metadata, and optional Velo/registry recovery identity, scope, and expiry. Signed XDR is not stored. |
| `jobReports` | `reports/schema.ts` | Scam/off-platform/spam/fake-job reports. |
| `waitlistEntries` | `waitlist/schema.ts` | Normalized waitlist email and timestamps. |

The disputes table has optional assignee wallet/time/actor fields and the `by_assignedAdmin_updatedAt` index. Existing rows remain valid without assignment fields. `disputeEvents` has an optional `requestId` for keyed participant response events; the dedicated `by_dispute_actor_requestId` index covers `(disputeId, actorWallet, requestId)`. Existing events need no backfill, and the regular `by_dispute` timeline index remains `(disputeId, createdAt)`.

`serviceListings` requires a user owner, title, plain-text description, category (`development`, `design`, `writing`, `marketing`, or `other`), `draft`/`published` status, and creation/update timestamps. `by_ownerId` supports owner isolation and descending creation-order pagination. `by_status_publishedAt` and `by_status_category_publishedAt` support newest-first published browse with and without a category filter. `search_title` searches `title` with `status` and `category` equality filters.

The existing schema makes `publishedAt` optional. C07 sets it to the server timestamp of the most recent draft-to-published transition and removes it on unpublish. Republishing gives the same row a fresh timestamp in the published indexes. C02 owner reads and C06–C07 owner writes use the C01 schema as defined.

`serviceInquiries` stores `listingId: Id<"serviceListings">`, `clientId: Id<"users">`, `freelancerId: Id<"users">`, and a status. Convex supplies `_creationTime`. Deliverable 2 C01 accepts `open`, `offer_sent`, `accepted`, and `closed`, so existing `open` rows require no migration. The `by_listingId_clientId` index supports idempotent creation. After the session, onboarding, publication, and self-request checks pass, `requestServiceListing` either returns the existing inquiry ID or inserts an `open` inquiry. C08 provisions or reuses its `service_inquiry` conversation and both membership rows in the same mutation. Unpublishing keeps the stored inquiry and thread, and republishing lets the client reuse the original IDs. C05's `getServiceInquiryDetail` action returns a participant's role, current status, and current linked listing title after signed-session and stored-user resolution; it does not require the listing to remain published.
`closeServiceInquiry` takes the inquiry ID as a string, normalizes it against `serviceInquiries`, verifies the signed session and resolves the stored user, then authorizes the stored client or freelancer. It atomically stores `closed` and sets an existing canonical conversation to `locked`; it does not create a missing thread. Invalid, missing and unrelated IDs share `NOT_FOUND`; unusable sessions return `FORBIDDEN`; offer states return `BAD_REQUEST`. The shared provisioning helper creates closed-inquiry conversations as locked and preserves that lock on reuse. C12 changes no schema fields or indexes.

The shared stored parent validator for `conversations` and `messages` accepts `service_inquiry`. Both tables use the inquiry ID in the existing string `parentId` field. The `conversations.by_parent` index still looks up threads by `(parentType, parentId)`. C06 owns inquiry participant authorization for the chat functions.

Sprint 2 Deliverable 3 C01 adds two tables to the composed schema. `serviceOffers` stores `inquiryId: Id<"serviceInquiries">`, `currentVersion`, and optional `acceptedVersion`. `by_inquiryId` looks up the offer for an inquiry. The inquiry supplies the listing and participant IDs. The new tables are additive, and existing inquiries require no backfill.

`serviceOfferVersions` stores `offerId: Id<"serviceOffers">`, a numeric `versionNumber` that starts at 1, and a `terms` snapshot. `by_offerId_versionNumber` supports ordered history and exact-version lookup; `by_offerId_proposalOperationId` supports retries by any historical proposal operation without scanning version history. Convex backfills the new index from existing version rows; no data migration is needed. Terms contain plain-text `scope` and `deliverables`, `amount` as a decimal string in human units, `assetContractId` as a string, `deliveryDeadlineAt` in Unix milliseconds, and `reviewWindowSeconds` in whole seconds. The amount and time conventions use the proposed kickoff defaults. UTC is proposed for future confirmation displays.

The additive `by_offerId_decisionOperationId` index uses `(offerId, decision.operationId)` for historical client-decision retries. Convex backfills it from existing version decisions; no duplicated top-level operation field or data migration is required.

Each version stores `proposedByUserId`, `proposedAt`, and `proposalOperationId`. A version's optional `decision` stores `status` (`accepted` or `declined`), `decidedByUserId`, `decidedAt`, and `operationId`. Actor IDs reference `users`, and actor timestamps use Unix milliseconds. The shared `serviceOfferTermsValidator` validates terms in both storage and the proposal API.

Sprint 2 Deliverable 3 C06 adds the first version through `api.service_inquiries.proposeServiceInquiryOffer({ inquiryId, sessionToken, operationId, terms })`. C09 adds optional `expectedVersion` and widens the receipt `versionNumber` to `number` through the inferred Convex API types. A first proposal omits `expectedVersion`; later proposals must supply the current positive safe-integer version. The verified stored freelancer and linked listing are checked before offer lookup or replay. A new version is appended under the same offer when an `offer_sent` inquiry has a pending current version, or an `open` inquiry has a declined current version. The mutation atomically advances `currentVersion` and restores `offer_sent`, preserving prior terms and decisions. Historical retries use `by_offerId_proposalOperationId`; matching proposer, normalized terms, and the expectation derived from the saved version return the original receipt before status or terms validation. Changed retry payloads and stale or missing expectations conflict. Fresh writes to accepted or closed inquiries fail. All new versions reuse C06's terms validation and write only offer, version, and inquiry records. See [[data/State Machines]].

C10 adds `api.service_inquiries.decideServiceInquiryOffer({ inquiryId, offerId, sessionToken, operationId, expectedVersion, decision })`; `@repo/convex-client` exports its inferred `TDecideServiceInquiryOfferArgs` and `TDecideServiceInquiryOfferResult`. A positive safe-integer expected version and nonblank trimmed operation ID are required. The mutation resolves the signed subject to the stored inquiry participant, verifies the linked listing and that the supplied offer belongs to the inquiry, then checks the stored client role and retry index. The stored freelancer receives `FORBIDDEN`; malformed, missing, unrelated, missing-listing, and cross-inquiry offer targets receive `NOT_FOUND`. Listing unpublication does not block decisions. Fresh writes require the pending current version of an `offer_sent` inquiry. Acceptance stores the decision actor, time, and operation ID, sets `acceptedVersion`, and moves the inquiry to `accepted`; decline stores the same audit fields and moves the inquiry to `open`. Exact historical retries return the original `{ inquiryId, offerId, versionNumber, decision, decidedAt, status }` receipt without writes, even after a newer version or closure. Changed retry payloads and stale expectations conflict. Successful decisions update only the inquiry, offer, and selected version.

Sprint 2 Deliverable 3 C05 adds `api.service_inquiries.getServiceInquiryOffer({ inquiryId, sessionToken })`, backed by one internal read using the existing `users.by_walletAddress`, `serviceOffers.by_inquiryId`, and `serviceOfferVersions.by_offerId_versionNumber` indexes. It checks the stored inquiry participant and linked listing before returning `{ status, offer }`. A missing offer is `offer: null`; otherwise the response includes `offerId`, `currentVersion`, optional `acceptedVersion`, and version projections sorted by numeric version number. Projections expose exact terms, proposer ID/time, and decision status/actor/time, but exclude `proposalOperationId`, decision operation ID, and Convex storage metadata. A missing current-version row is a read error. This adds no schema, index, or migration.

C15 reads the canonical offer through `serviceOffers.by_inquiryId` and its exact accepted snapshot through `serviceOfferVersions.by_offerId_versionNumber`. The guard uses the existing `serviceOfferTermsValidator` and checks `currentVersion`, `acceptedVersion`, the stored proposer, and the stored client decision against the inquiry graph. The returned amount is the canonical decimal string from the stored terms. The existing tables and indexes support the guard without a migration.

## Common schema conventions

- Wallets are generally stored as normalized strings; wallet type is often optional for legacy-compatible records.
- Cross-domain links use Convex `v.id(...)` fields when the parent is a local table, and strings for on-chain IDs/parent IDs.
- Status fields use literal-union validators from `_shared/enum.ts` and domain schema files.
- `metadata` fields are intentionally flexible in several tables; validate security-sensitive values in helpers.
- Transaction hashes, explorer URLs, and sync metadata are optional because local workflow and chain confirmation can be separated.

## Change procedure

1. Read the domain schema and its helpers/mutations.
2. Check all indexes and existing callers.
3. Update `convex/schema.ts` only for new/renamed table exports.
4. Update generated Convex outputs through the repository’s normal tooling when required; do not hand-edit `_generated` files.
5. Update [[data/Domain Data Model]] and [[data/State Machines]] if relationships or lifecycle semantics change.
