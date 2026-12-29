---
type: reference
area: data
status: current
last_updated: 2026-12-29
source_of_truth: repository
---

# State Machines

## Soroban escrow

The contract enum is `Created`, `Funded`, `Submitted`, `Released`, `Cancelled`, `Disputed`.

| Transition | Required current status | Authorized actor |
| --- | --- | --- |
| create direct/open | new ID | client |
| create and fund open | new ID | client; transfers funds immediately |
| fund | `Created` | escrow client; transfers client → contract |
| assign freelancer | `Created` or `Funded`, no freelancer yet | escrow client |
| submit work | `Funded` | assigned freelancer; stores proof hash |
| approve/release | `Submitted` | escrow client; transfers contract → freelancer and records reputation |
| cancel | `Created` or `Funded` | escrow client; funded cancellation refunds client |
| mark disputed | `Funded` or `Submitted` | client, assigned freelancer, or platform admin |
| resolve dispute | `Disputed` | authenticated platform owner or registered dispute admin, unless that actor is the escrow client or freelancer; split basis points and transfers contract funds |

`resolve_dispute` requires actor authorization and owner/registered-admin membership, then rejects either escrow participant as the settlement actor. A zero freelancer share maps to `Cancelled`; any positive share maps to `Released`. It does not store the provided resolution hash or record reputation.

## Convex job/escrow mirror

Convex uses lowercase equivalents: `created`, `funded`, `submitted`, `released`, `cancelled`, `disputed`. Escrow helpers rank `created < funded < submitted < released`; cancelled/disputed are terminal for safe sync purposes. Job mapping generally maps funded/submitted/released/cancelled/disputed to the corresponding job status (`released` becomes `completed`).

## Signup and registry registration

The onboarding UI coordinates profile drafts, transaction recovery, a verified registry mirror, and the existing user completion timestamp. The intermediate UI phases are not stored as a separate state machine.

```text
profile draft saved → registry read/reconciliation → transaction pending
  → (success | failed | pending recovery) → RPC mirror verified → onboarding complete
```

| Durable value | Meaning |
| --- | --- |
| `users.onboardingCompletedAt` absent | New user has not completed onboarding; an incomplete profile draft may already exist. |
| `transactions.status = pending` | A registry transaction is unresolved; the UI checks its known transaction identity and expiry before any retry. |
| `transactions.status = success` | A transaction was confirmed; the UI still syncs the registry state before treating membership as verified. |
| `transactions.status = failed` | A definite failure or established expiry; another registration attempt may be started. |
| `registryRegistrations` row | RPC-verified on-chain address/timestamp for one network and registry contract. |
| `users.onboardingCompletedAt` present | New signup completion is durable. Existing completed values are preserved and are not gated on registry configuration. |

The internal mirror mutation is idempotent for the same on-chain timestamp and rejects a conflicting timestamp or scope. Client transaction callbacks never create registry mirror rows.

## Service listings

The stored statuses are `draft` and `published`. C06 implements draft creation and owner edits. C07 implements the owner-only transitions between them.

| Operation | Required actor/state | Stored result |
| --- | --- | --- |
| Create draft | Verified session resolves to an existing user with completed onboarding | New owner-bound `draft` with matching `createdAt` and `updatedAt`. |
| Edit draft or published | Verified session resolves to the stored owner | Patch title, description, category, and `updatedAt`. Preserve status and publication time. |
| Publish draft | Verified session resolves to the stored owner and stored text passes validation | Set `status` to `published` and set `publishedAt` and `updatedAt` to the same server timestamp. |
| Unpublish published | Verified session resolves to the stored owner | Set `status` to `draft`, remove `publishedAt`, and set `updatedAt` to the server timestamp. |
| Repeat publish or unpublish in the requested state | Verified session resolves to the stored owner | Return the current status and listing ID without a write. |

Each publication mutation checks ownership, reads status, and applies its transition in one Convex transaction. Publishing applies the C06 validation rules to stored text after trimming both fields and collapsing title whitespace. A valid title has 5–80 characters and a valid description has 20–2,000 characters. Both transitions preserve stored content, the listing ID, the owner, and the creation time. Republishing records a fresh publication timestamp. [Convex patch behavior](https://docs.convex.dev/database/writing-data#updating-existing-documents) · [Convex transaction atomicity](https://docs.convex.dev/database/advanced/occ)

## Service inquiries

Deliverable 2 C01 accepts `open`, `offer_sent`, `accepted`, and `closed` in storage. The request path creates inquiries as `open`, and Deliverable 2 C12 owns closure. Sprint 2 Deliverable 3 C01 adds offer and version storage; C06 adds the first signed proposal, C09 adds versioned revisions and declined-offer reproposals, and C10 adds signed client decisions:

| Operation | Required actor/state | Stored result |
| --- | --- | --- |
| First proposal | Verified stored freelancer; `open` inquiry; no indexed offer; linked listing exists; valid terms and configured payment asset | Insert one offer with `currentVersion = 1`, insert version 1 with the verified freelancer and server timestamp, and set inquiry status to `offer_sent` in the same mutation. |
| Exact proposal retry | Same stored freelancer, trimmed operation ID, normalized terms, and original expected version (omitted for version 1; prior version number for later versions) | Return that version's original `{ inquiryId, offerId, versionNumber, proposedAt, status: "offer_sent" }` receipt without a write, even if a newer version exists or current inquiry state/deadline/configuration has changed. |
| Pending revision | Verified stored freelancer; `offer_sent` inquiry; current version is pending; `expectedVersion` equals `currentVersion`; valid terms | Append `currentVersion + 1` on the same offer, advance the offer pointer, and keep/set inquiry status to `offer_sent` atomically. Prior version terms and decision remain unchanged. |
| Reproposal after decline | Verified stored freelancer; `open` inquiry; current version is declined; `expectedVersion` equals `currentVersion`; valid terms | Append `currentVersion + 1` on the same offer, advance the offer pointer, and set inquiry status to `offer_sent` atomically. The decline remains on its historical version. |
| Client accepts current offer | Verified stored client; linked listing and offer belong to the inquiry; `offer_sent` inquiry; current version is pending; positive safe-integer `expectedVersion` equals `currentVersion`; nonblank trimmed operation ID | Store `accepted` with the stored client ID, timestamp, and operation ID on the current version; set `acceptedVersion` and inquiry status to `accepted` in the same mutation. Return the exact version and decision receipt. |
| Client declines current offer | Same participant, linked-record, and current-pending checks as acceptance | Store `declined` with the stored client ID, timestamp, and operation ID on the current version; set inquiry status to `open` so C09 can append a reproposal. Return a receipt with `status: "open"`. |
| Exact decision retry | Same stored client, offer, version, decision, and trimmed operation ID as a historical decision | Use `by_offerId_decisionOperationId` to return the original receipt without writes, including after a newer version or inquiry closure. |
| Changed decision retry or stale version | Reused decision operation ID with changed version/decision, or a fresh decision whose expectation no longer matches the current offer | Reject with `CONFLICT`; preserve inquiry, offer, and versions. |
| Unavailable or unrelated decision target | Missing inquiry/listing/offer, unrelated participant, or an offer ID belonging to another inquiry | Reject with `NOT_FOUND`; validate the linked listing and offer association before checking the client role or retry. |
| Changed retry or stale/missing expectation | Existing offer with a reused operation ID and changed proposer, terms, or original expectation; or fresh proposal without the current positive safe-integer expectation | Reject with `CONFLICT`; preserve the existing offer, versions, and inquiry. |
| Fresh write to accepted or closed inquiry | Verified stored freelancer; existing offer; expected version is current | Reject with `BAD_REQUEST`; preserve all records. |
| First proposal with an expectation or on a non-open inquiry | Verified stored freelancer; no existing offer; `expectedVersion` is supplied or status is not `open` | Reject with `CONFLICT` for a supplied expectation or `BAD_REQUEST` for a non-open status; preserve all records. |

C15 is a read-only check on the accepted state. When the inquiry is `accepted`, both offer pointers must equal the expected version. The indexed version must be proposed by the stored freelancer and accepted by the stored client, with all six terms matching exactly. The check returns the verified IDs, version number, and stored terms. An existing unpublished listing is eligible.

C15 returns `BAD_REQUEST` for an expected version outside the positive safe integers, `NOT_FOUND` for missing or mismatched references (including the listing owner, version proposer, or accepting client), and `CONFLICT` for ineligible state, version pointer mismatches, or changed terms. Deliverable 4 owns deadline enforcement and current asset configuration checks.

Client and unrelated users cannot propose; signed-session, stored freelancer, and linked-listing checks precede offer/history lookup and replay. Invalid sessions and the stored client receive `FORBIDDEN`, while unrelated or unavailable inquiry IDs return `NOT_FOUND`. Listing unpublication does not block an existing inquiry. Successful proposals do not modify conversation, escrow, or transaction records. Decisions use the same signed stored-user boundary for the client role; invalid sessions and the stored freelancer receive `FORBIDDEN`. The decision mutation checks the linked listing and exact offer/inquiry association before client authorization or retry lookup. Successful decisions do not modify conversation, escrow, or transaction records. C12 owns revision controls. See [[data/Convex Schema]].

The signed-session `requestServiceListing` mutation requires an existing onboarded client and a published listing. It rejects self-requests and atomically returns the existing inquiry ID or inserts one row for the `(listingId, clientId)` pair. C08 also provisions or reuses the canonical inquiry conversation and its two participant rows in that mutation. A successful request is immediately visible in both participants' inboxes, and replay preserves the inquiry and conversation IDs. Publication is checked before the pair lookup. An existing inquiry and thread survive unpublish and are reused after republish. C05 adds private, read-only detail access for the stored client and freelancer in all four statuses; listing unpublication does not end participant access.

C12 confirms the participant transition `open → closed`. Either stored participant may close an open inquiry, even after listing unpublication. `offer_sent` and `accepted` are rejected with `BAD_REQUEST`; a repeat close is idempotent. The inquiry status and canonical thread lock change in one Convex mutation after both stored participant associations are validated. Closed inquiries retain history, inbox visibility, membership and read tracking, while sends and message deletion are rejected. A threadless legacy inquiry can close without provisioning a conversation; any later open or published-listing request replay provisions/reuses that inquiry's thread as `locked`. The request never reopens the inquiry or creates another inquiry for the same listing/client pair.

## Work agreements

`draft → pending_preview/ready_to_send → pending_acceptance → accepted → locked` with rejection/cancellation/superseded branches. Amendments use new versions rather than mutating immutable locked content.

## Work submissions

`draft → submitted_for_review → accepted_for_final/submitted → anchoring → anchored`, with `revision_requested → revision_submitted` and `anchor_failed → retry` branches. Submitted/anchored records become read-only under helper guards.

## Disputes

Convex review statuses are `open`, `under_review`, `awaiting_client_response`, `awaiting_freelancer_response`, `resolved_client`, `resolved_freelancer`, `split_resolution`, and `cancelled`. On-chain tracking is separate and callback-guarded:

| Callback | Current on-chain phase | Result |
| --- | --- | --- |
| started | `not_marked` | Enter `marking`; record one start event. |
| started | `mark_failed` without a hash | Enter `marking`; clear the current error and record one retry-start event. |
| started | `marking` | Return success without a write or duplicate event. |
| started | `not_marked` with a hash or `mark_failed` with a hash | Reject with reconciliation guidance; preserve confirmed data and known hashes. |
| started | `marked` | Reject; confirmed data and known hashes stay unchanged. |
| succeeded | `marking` or `mark_failed` | Enter `marked` when the supplied hash does not conflict; clear the current error and run success side effects once. |
| succeeded | `marked` with the same hash | Return success without writes or side effects. |
| succeeded | `not_marked` or conflicting hash | Reject without writes. |
| failed | `marking` | Enter `mark_failed`, preserve any known hash, and run failure side effects once. |
| failed | `mark_failed` | Preserve the first failure; a supplied hash may fill an absent hash without repeating side effects. |
| failed | `marked` with no conflicting hash | Ignore the stale failure without changing confirmed data. |
| failed | `not_marked` or conflicting hash | Reject without writes. |

New starts and state-changing callbacks are rejected for terminal review statuses. Participant and configured-admin authorization, caller-supplied wallet limitations, original audit actors/wallet types, and historical failure events remain unchanged.

Deliverable 3 C18 regression coverage verifies the saved-hash `not_marked` guard alongside existing `mark_failed` reconciliation, write-free `marking` replays, late hash enrichment, matching success recovery, conflicting/stale callbacks, terminal and authorization ordering, sibling isolation, and the separate RPC sync boundary. See the [C18 evidence report](../../instawards/Deliverable-3-C18-Participant-Marking-Reconciliation-Evidence.md).

## Administrator settlement attempts

Settlement attempts are single-active per escrow and use `started → signed → submission_unknown → succeeded` or `failed` (with `submitted` retained for compatibility). A start requires an assigned, non-conflicted admin, a nonterminal dispute, and a disputed escrow. Resolution terms are exact integer basis points: client `0`, freelancer `10_000`, or split `1–9999`.

| Callback | Required current state | Result |
| --- | --- | --- |
| started | assigned admin; nonterminal dispute; disputed escrow; no other active attempt | Persist one attempt and pending transaction; matching active replay is a no-op; failed operation IDs cannot restart. |
| signed | initiating assigned admin; active attempt | Persist one 64-hex hash and positive safe expiry; matching replay preserves phase/timestamps/errors, including `submission_unknown`; conflicting identity or failed attempt rejects. |
| submission unknown | saved hash and expiry; active attempt | Keep attempt and transaction pending/locked; first uncertainty details win; duplicate callbacks and terminal attempts do not write. |
| succeeded | saved hash and expiry; server-verified exact settlement | Atomically map dispute/escrow/parent/transaction to terminal state and emit existing audit/notification effects once; authorized matching replay is harmless. |
| failed | active unsigned attempt, or saved hash with matching reconciliation hash | Preserve the first error and known hash; duplicate failures and nonconflicting stale failures after success do not write. |

The mapping is `0 → resolved_client/cancelled`, `10_000 → resolved_freelancer/released`, and intermediate shares → `split_resolution/released`. Optional legacy dispute contract/escrow references remain optional, but any populated conflicting reference is rejected. The UI/RPC verification layer and payment arithmetic are outside C17; payout bookkeeping still truncates whole units pending a token-precision follow-up.

Deliverable 2 C17 regression coverage now verifies these transitions against complete deterministic Convex snapshots. The 32 focused cases cover active-start identity and locking, signed/uncertain/failed phase boundaries, terminal and non-disputed replay guards, scoped authorization, both parent types, and single-write side effects. This extends the earlier C17 implementation evidence without changing the state vocabulary, public callback arguments, indexes, or schema.

## Cancellations

Requests track `draft`, `pending_freelancer_response`, `approved_for_cancel`, `rejected_by_freelancer`, `cancel_pending_on_chain`, `cancelled_on_chain`, `cancel_failed`, `blocked`, `expired`, and `withdrawn`. On-chain state is `not_required`, `not_submitted`, `pending`, `confirmed`, or `failed`.

## Deadlines and revisions

Deadline status is derived (`upcoming`, `due_soon`, `due_very_soon`, `overdue`, submitted/completed on-time/late, released, cancelled, disputed). Revision requests move through `requested`, `acknowledged`, `revision_submitted`, `accepted`, `cancelled`, or `expired`.

See [[contracts/Escrow Contract]], [[contracts/User Registry Contract]], [[modules/Disputes and Cancellations]], and [[backend/Sync and Scheduled Jobs]].
