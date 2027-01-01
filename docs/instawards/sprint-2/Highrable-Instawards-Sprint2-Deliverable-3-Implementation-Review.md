---
title: "Highrable Instawards Sprint 2 — Deliverable 3 Implementation Review"
type: implementation-review
status: source-reviewed
reviewed_at: 2027-01-01
baseline_commit: baaaee7bf82186f63a11a17316da506f4b8ff01e
first_reviewed_commit: d0dd48bf9db8bcdabf0ed35af254f1608a7a7f04
reviewed_commit: 912bc6d69015b3254d44252d155abd746eeb6ce0
---

# Highrable Instawards Sprint 2 — Deliverable 3 Implementation Review

## Review summary

Deliverable 3 adds a private, versioned custom offer workflow to each service inquiry. The assigned freelancer can propose and revise terms. The assigned client can explicitly accept or decline the current version. Both participants can read the offer history in the inquiry discussion, and the backend exposes an internal check that returns terms only for the exact currently accepted version.

The review covers commit `d0dd48bf9db8bcdabf0ed35af254f1608a7a7f04` through the checked-out head `912bc6d69015b3254d44252d155abd746eeb6ce0`, inclusive of all commit parents. That range contains **73 commits: 24 non-merge commits and 49 merges**. The first reviewed commit is Deliverable 3 C04, which adds asset compatibility coverage and improves amount parsing. The final three non-merge commits update lockfile tarball URLs, migrate the formatter configuration, and apply workspace-wide formatting/import cleanup. The merge history includes PRs #308, #319, #317, #316, #320, #323, #325, #324, #321, #326, #329, #330, #328, #327, #331, #333, #332, #334, #338, #337, #336, #335, #339, #340, #342, #344, #343, #341, #345, #346, #349, #350, #348, #347, #352, #353, #351, #354, #355, #358, #357, #360, #359, #361 and #362, plus four branch-sync merges (`d12f7674`, `337742d1`, `6c53b87d`, `344e81b0`). Their resulting source is covered by this review.

The net diff from the parent of the first reviewed commit touches 223 paths. That total includes Deliverable 3 source and tests, generated types, the C04 asset work, formatter configuration and broad formatting changes. It should not be read as 223 Deliverable 3 feature files.

This is a source and commit review. Test files are inspected below, but their commands were not run for this review. The SOW remains unchanged. This companion document records Deliverable 3 and its impact on the sprint.

## Deliverable 3 scope

The [Sprint 2 SOW, §4.1](Highrable%20Instawards%202%20SOW.md) defines Deliverable 3 as custom offer proposal, revision, accept/decline, and accepted-version history. It requires explicit client acceptance before funding and preservation of offer/version identity for downstream records. The SOW’s [§6.1 evidence row](Highrable%20Instawards%202%20SOW.md) calls for an offer workflow recording or screenshots, a demo offer ID and accepted version, repository/PR links, and test output.

The [Deliverable 3 sprint plan](Highrable-Instawards-Sprint2-Deliverable-3-Sprint-Plan.md) breaks that work into C01–C20. The implementation below covers the private offer lifecycle and its authorization, retry, concurrency, UI, and payment-boundary checks. It does not create or fund an escrow. The accepted-version guard is ready for a downstream caller, but no caller is connected in this commit range.

## Before and after Deliverable 3

The comparison baseline is `baaaee7`, the Deliverable 2 review commit named by the Sprint 2 Deliverable 3 plan. At that point the service inquiry and its private discussion existed. The inquiry status enum already contained `open`, `offer_sent`, `accepted`, and `closed`, and close logic protected the offer-related statuses. The schema did not yet have offer or offer-version tables, and the backend had no offer read, proposal, revision, or decision flow.

| Area                        | Before Deliverable 3                                                                                           | At reviewed head                                                                                                                                                                          |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inquiry foundation          | A saved inquiry linked a listing, client, and freelancer, with the private discussion attached to the inquiry. | The same inquiry and discussion now carry custom offer proposal and acceptance state.                                                                                                     |
| Offer storage               | Offer statuses were reserved in the inquiry enum, but no offer/version records existed.                        | One offer record per inquiry tracks the current and accepted version; separate version records preserve terms, proposer, timestamp, and client decision.                                  |
| Participant actions         | Participants could discuss scope in the private thread; discussion text did not record contract acceptance.    | The freelancer proposes or revises terms. The client accepts or declines a specific current version through an explicit action.                                                           |
| Version behavior            | No offer history or stale-version handling.                                                                    | Revisions append versions; decline retains the declined version and returns the inquiry to `open`; acceptance stores the accepted version. Old or mismatched versions fail server checks. |
| Downstream payment boundary | No offer-specific prerequisite check.                                                                          | An internal query verifies the exact accepted inquiry, participants, listing, offer, version, decision, and terms for a future caller. No service escrow caller is present in this range. |

## Implementation flow

```mermaid
sequenceDiagram
    actor Freelancer
    actor Client
    participant Web as Private inquiry page
    participant Convex as Convex offer actions
    participant DB as Inquiry and offer records
    participant Next as Future escrow caller

    Freelancer->>Web: Enter terms and review preview
    Web->>Convex: Propose terms + operation ID + expected version
    Convex->>Convex: Verify signed session, role, version and terms
    Convex->>DB: Append version and update inquiry status
    Client->>Web: Read private offer history
    Web->>Convex: Read with verified session
    Convex->>DB: Resolve participant and return versions
    Client->>Web: Accept or decline current version
    Web->>Convex: Refresh, then decide version + operation ID
    Convex->>DB: Save decision and status atomically
    Next->>Convex: Check expected accepted version and exact terms
    Convex->>DB: Return verified terms or reject
```

The read and write path is scoped to the existing inquiry. The browser does not make a payment when the client accepts. Acceptance establishes a durable application record for the next deliverable to bind to an escrow.

## Data model and terms

The offer schema is composed into the Convex root schema through `service_inquiries/schema.ts`.

| Record                 | Stored identity and state                                                                                | Purpose                                                                                                              |
| ---------------------- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `serviceOffers`        | `inquiryId`, `currentVersion`, optional `acceptedVersion`; indexed by inquiry                            | Keeps one stable offer identity for the inquiry and points at its current and accepted versions.                     |
| `serviceOfferVersions` | `offerId`, `versionNumber`, exact `terms`, proposing user/time, proposal operation ID, optional decision | Preserves each proposal. A decision records accepted/declined status, deciding user/time, and decision operation ID. |
| Inquiry                | Existing `status` field                                                                                  | Moves among `open`, `offer_sent`, `accepted`, and `closed` as the offer lifecycle progresses.                        |

Each version contains:

- `scope` and `deliverables` as plain text.
- `amount` as a decimal string, plus the selected asset contract ID.
- A Unix-millisecond delivery deadline and review-window length in seconds.
- Proposer identity and proposal timestamp.
- If decided, the client’s decision, identity, timestamp, and operation ID.

The web form represents the review window as whole days and converts it to seconds for Convex. It keeps the amount as text and uses the shared asset helpers so decimal precision is not lost by converting a price to a JavaScript number.

The backend repeats the form’s checks:

- Trim scope and deliverables; require 1–2,000 characters for each.
- Accept only configured payment asset contract IDs. Validate a positive decimal amount at that asset’s configured precision and against the Soroban token-unit limit.
- Require a valid future deadline at least 30 minutes from the server’s current time.
- Require a whole-number review window from 1 to 30 days.
- Store normalized terms, and compare the exact stored terms when checking an accepted version.

See the [offer schema](../../../packages/backend/convex/service_inquiries/schema.ts), [term validation](../../../packages/backend/convex/service_inquiries/offerTerms.ts), and [web form validation](../../../apps/web/features/services/lib/offer-terms.ts).

## Backend rules

### Private read access

The public Convex action verifies the wallet or passkey session through the existing signed-session helper before calling an internal query. The internal query resolves the account to a stored Highrable user, checks whether that user is the inquiry’s client or freelancer, and returns the offer history only to a participant. A participant with no offer receives an empty offer result. An unrelated account receives no terms.

The returned history is sorted by version number and includes each version’s terms, proposer, timestamp, and any decision. The query verifies that the current version exists before presenting the history.

### Proposal and revision

`proposeServiceInquiryOffer` verifies the signed session and requires the stored freelancer assigned to the inquiry. For a first proposal, the inquiry must be `open`, no offer may exist, and `expectedVersion` must be absent. The mutation creates the stable offer record, version 1, and moves the inquiry to `offer_sent`.

For a later proposal, the caller must send the current expected version. A pending offer can be revised; after a decline, the freelancer can send a new version from the `open` inquiry. Both paths append one version under the same offer ID and update the inquiry to `offer_sent`. The prior terms remain in the history. A proposal cannot be added to an accepted or closed inquiry.

Each proposal supplies an operation ID. A retry with the same operation ID, expected version, and equivalent normalized terms returns the original receipt. Reusing the ID with different proposal data conflicts. A stale expected version also conflicts, so a stale form cannot silently replace newer terms.

### Client decision

`decideServiceInquiryOffer` verifies the signed session, inquiry membership, offer-to-inquiry relationship, and client role. The client must decide the current pending version and provide a positive expected version and operation ID.

- **Accept:** the version receives an `accepted` decision; the offer’s `acceptedVersion` and inquiry status are set to that version and `accepted` respectively.
- **Decline:** the version receives a `declined` decision and the inquiry returns to `open`, allowing the freelancer to propose another version while preserving the declined one.
- **Retry:** a matching decision operation ID returns the original receipt without a second decision. Reuse with a different actor, version, or decision conflicts.
- **Stale or duplicate decision:** a version mismatch, non-pending version, or already decided current version is rejected.

The version decision and inquiry/offer status updates occur in one Convex mutation. Inquiry close is rejected while an offer is pending or accepted. Existing discussion messages do not change offer status.

### Accepted-version check for Deliverable 4

`requireAcceptedServiceOfferVersion` is an internal query. It checks all of the following before returning stored terms: inquiry ID, listing ID, client ID and freelancer ID match; the listing owner is still the assigned freelancer; the offer belongs to that inquiry; inquiry status is accepted; requested version is both current and accepted; that version was proposed by the freelancer and accepted by the client; and caller-supplied terms exactly match the stored terms.

This provides a server-side eligibility boundary for the future escrow path. The query is not called elsewhere in the reviewed source, so this range does not establish that any funding flow enforces it yet. Deliverable 4 must connect the check before creating or funding an offer-bound escrow.

See [offer actions](../../../packages/backend/convex/service_inquiries/actions.ts), [queries and accepted-version check](../../../packages/backend/convex/service_inquiries/queries.ts), [participant helper](../../../packages/backend/convex/service_inquiries/helpers.ts), and [mutations](../../../packages/backend/convex/service_inquiries/mutations.ts).

## Participant experience

The private inquiry page keeps the existing text discussion and adds the offer panel beside it. The client sees the current terms and version history. Accept and decline controls are available only while a current proposal is pending. Confirmation dialogs show the exact version and terms; the accept dialog states that acceptance records agreement and does not make a payment.

The freelancer can open a proposal form, preview all terms, edit the preview, and send. After a decline, the action offers a new proposal. While an offer is sending, the page prevents duplicate submission and blocks close/refresh actions that could race with the write. A confirmed write is read back before the page presents it as current.

Before the client’s decision mutation, the hook refreshes the offer and checks that the selected version is still current and pending. The backend repeats the version check at commit time. A conflict loads the latest offer and sets a fresh-review state so the client must review changed terms. Account, session, or inquiry changes clear private page state, and late results from an old scope are ignored.

The UI also includes labeled controls, field-specific errors, deadline timezone context, focus movement to errors and previews, keyboard-readable terms, dialog focus restoration, loading/retry states, and version history labels. The private offer panel remains visible through offer-read loading and retry states without replacing the conversation.

Relevant web entry points are [inquiry page](../../../apps/web/features/services/components/service-inquiry-page.tsx), [offer hook](../../../apps/web/features/services/components/use-inquiry-offer.ts), [freelancer controls](../../../apps/web/features/services/components/service-offer-controls.tsx), [decision actions](../../../apps/web/features/services/components/service-offer-decision-actions.tsx), and [offer panel](../../../apps/web/features/services/components/service-offer-panel.tsx).

## State transitions

| Current inquiry state                 | Action                                           | Result       | History behavior                                                                   |
| ------------------------------------- | ------------------------------------------------ | ------------ | ---------------------------------------------------------------------------------- |
| `open`, no offer                      | Freelancer proposes                              | `offer_sent` | Creates offer version 1.                                                           |
| `offer_sent`, current version pending | Freelancer revises with current expected version | `offer_sent` | Appends a version; older terms remain stored.                                      |
| `offer_sent`, current version pending | Client accepts current version                   | `accepted`   | Stores the client decision and accepted version.                                   |
| `offer_sent`, current version pending | Client declines current version                  | `open`       | Stores the declined version; a later proposal increments the same offer’s version. |
| `open`, current version declined      | Freelancer proposes again                        | `offer_sent` | Appends the next version under the same offer ID.                                  |
| `open` or `closed`                    | Participant reads                                | Unchanged    | Existing history remains available to participants.                                |
| `offer_sent` or `accepted`            | Participant tries to close                       | Rejected     | Active offer state is preserved.                                                   |
| `accepted` or `closed`                | Freelancer tries to revise/propose               | Rejected     | No new version is written.                                                         |

The UI derives `superseded` for older undecided versions by comparing each version to `currentVersion`; that status is not separately written into the version record.

## Test coverage present in source

The reviewed tree contains backend suites for offer storage, payment-asset compatibility, private offer reads, proposal writes, revisions, decisions, participant authorization, competing offer writes, accepted-version eligibility, and the payment boundary. The connected payment-boundary suite adds offer proposal, decline/reproposal, revision, acceptance, retries, and eligibility checks while comparing existing payment records.

The web suites cover the offer form and terms preview; private offer rendering; first proposal and retry behavior; revision and post-decline proposal controls; accept/decline confirmation; request and inbox entry through review; stale decisions; account changes; and retry/idempotency behavior.

Test source reviewed:

- Backend: `packages/backend/tests/service-listings/c01.offer-storage.test.ts`, `c04.asset-compatibility.test.ts`, `c05.private-inquiry-offer-read.test.ts`, `c06.propose-service-inquiry-offer.test.ts`, `c09.revise-service-inquiry-offer.test.ts`, `c10.decide-service-inquiry-offer.test.ts`, `c11.service-inquiry-offer-authorization.test.ts`, `c14.competing-service-inquiry-offers.test.ts`, `c15.accepted-service-offer-version.test.ts`, and the Deliverable 3 section of `c20.payment-boundary.test.ts`.
- Web: `service-offer-form.test.tsx`, `service-offer-proposal.test.tsx`, `service-offer-controls.test.tsx`, `service-offer-decision-actions.test.tsx`, `service-inquiry-view.test.tsx`, `service-inquiry-page.test.tsx`, and `service-inquiry-entry.test.tsx` under `apps/web/features/services/components/`.

These files demonstrate intended coverage, not passing results. No backend, web, typecheck, lint, or build command was run for this documentation review.

## Commit ledger

The entries below map the 20 planned sub-sprints to their implementation or test commits. Full history, including the 49 merge commits, is available in the [commit range](https://github.com/Highrable/Highrable-Stellar/compare/d0dd48bf9db8bcdabf0ed35af254f1608a7a7f04...912bc6d69015b3254d44252d155abd746eeb6ce0).

| Step | Commit                                                                                                                                     | Reviewed change                                                                     |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| C01  | [e7e582865958b06eda04830fe745bcd9f7a86f32](https://github.com/Highrable/Highrable-Stellar/commit/e7e582865958b06eda04830fe745bcd9f7a86f32) | Adds per-inquiry offer records and versioned term/decision storage.                 |
| C02  | [a2fce47372ca5abcc05691a72116ff9e1800eeca](https://github.com/Highrable/Highrable-Stellar/commit/a2fce47372ca5abcc05691a72116ff9e1800eeca) | Adds the freelancer terms form and preview.                                         |
| C03  | [ac43ec13da23ac2d3e4f923439794f55d8cdafae](https://github.com/Highrable/Highrable-Stellar/commit/ac43ec13da23ac2d3e4f923439794f55d8cdafae) | Adds private offer terms and version-history display.                               |
| C04  | [d0dd48bf9db8bcdabf0ed35af254f1608a7a7f04](https://github.com/Highrable/Highrable-Stellar/commit/d0dd48bf9db8bcdabf0ed35af254f1608a7a7f04) | Adds payment-asset compatibility tests and improves amount parsing for offer terms. |
| C05  | [e16770256b5ed7b81a365fded7eb9df9d69a63cd](https://github.com/Highrable/Highrable-Stellar/commit/e16770256b5ed7b81a365fded7eb9df9d69a63cd) | Adds a signed, participant-scoped offer read.                                       |
| C06  | [111cc42bb21ef08d109d55ead3f374b65d00bb8c](https://github.com/Highrable/Highrable-Stellar/commit/111cc42bb21ef08d109d55ead3f374b65d00bb8c) | Adds the backend proposal mutation and server-side term validation.                 |
| C07  | [9f1beeb2cf8da5dfbb8c5f9ca014600d832b2549](https://github.com/Highrable/Highrable-Stellar/commit/9f1beeb2cf8da5dfbb8c5f9ca014600d832b2549) | Connects the freelancer form to the proposal mutation.                              |
| C08  | [21b52b94e6da7288189f5fc18df0f93d746b4c25](https://github.com/Highrable/Highrable-Stellar/commit/21b52b94e6da7288189f5fc18df0f93d746b4c25) | Adds client accept and decline confirmations.                                       |
| C09  | [46fe3052b0d51d8bef909fede7428ce4f6ee2595](https://github.com/Highrable/Highrable-Stellar/commit/46fe3052b0d51d8bef909fede7428ce4f6ee2595) | Adds versioned revisions and post-decline proposals.                                |
| C10  | [dd47e6e512abbbffc3d998a51417bcf850907336](https://github.com/Highrable/Highrable-Stellar/commit/dd47e6e512abbbffc3d998a51417bcf850907336) | Adds client decision writes and inquiry status updates.                             |
| C11  | [8f66cedc8ee94e1c66756fcb0888a92fc548ae33](https://github.com/Highrable/Highrable-Stellar/commit/8f66cedc8ee94e1c66756fcb0888a92fc548ae33) | Adds signed-session and role authorization tests.                                   |
| C12  | [35590ece534c535ad8a926e3ae8873dea896f3a9](https://github.com/Highrable/Highrable-Stellar/commit/35590ece534c535ad8a926e3ae8873dea896f3a9) | Adds freelancer revision controls using the displayed current version.              |
| C13  | [199289b992c840657c896d9d229009d49960e927](https://github.com/Highrable/Highrable-Stellar/commit/199289b992c840657c896d9d229009d49960e927) | Adds client decision refresh and stale-version checks in the private view.          |
| C14  | [559d2b92d1991b61896f39fbe6c4480ab02f25c7](https://github.com/Highrable/Highrable-Stellar/commit/559d2b92d1991b61896f39fbe6c4480ab02f25c7) | Adds competing proposal and decision race tests.                                    |
| C15  | [429e5018bc59d400f88be620c394613f792e5b4c](https://github.com/Highrable/Highrable-Stellar/commit/429e5018bc59d400f88be620c394613f792e5b4c) | Adds the exact accepted-version eligibility check for a future escrow caller.       |
| C16  | [001fd333e8c68ddd6448c6fbb7bd330d44bf8414](https://github.com/Highrable/Highrable-Stellar/commit/001fd333e8c68ddd6448c6fbb7bd330d44bf8414) | Mounts freelancer offer controls in the private inquiry panel.                      |
| C17  | [cbacdfe2417098825b32ad5ce005d45715868bcc](https://github.com/Highrable/Highrable-Stellar/commit/cbacdfe2417098825b32ad5ce005d45715868bcc) | Requires fresh client review after stale offer decisions.                           |
| C18  | [f63fc1415a4098643332bd1a43eb56a1dad18a55](https://github.com/Highrable/Highrable-Stellar/commit/f63fc1415a4098643332bd1a43eb56a1dad18a55) | Extends payment-boundary regressions across the offer lifecycle.                    |
| C19  | [37ae89b2a89167f32db607793b605ad5c81c3c73](https://github.com/Highrable/Highrable-Stellar/commit/37ae89b2a89167f32db607793b605ad5c81c3c73) | Covers request and inbox entry through offer review.                                |
| C20  | [a6bd81894ea4558749640ecd41f063163babfd86](https://github.com/Highrable/Highrable-Stellar/commit/a6bd81894ea4558749640ecd41f063163babfd86) | Covers participant decisions and idempotent retries in the web flow.                |

One additional Deliverable 3 commit, [a13e70871d34bacdd20dccfbb88106dc04609b9d](https://github.com/Highrable/Highrable-Stellar/commit/a13e70871d34bacdd20dccfbb88106dc04609b9d), refactors the offer hook to expose its `reviewRequired` state to the page.

The remaining non-merge commits after the Deliverable 3 sequence are [a8514be95b3e9b0dfe63740620443ad7918b2eac](https://github.com/Highrable/Highrable-Stellar/commit/a8514be95b3e9b0dfe63740620443ad7918b2eac) (lockfile tarball URL corrections), [f043867fdc3008be2d89567e7f4cb0072131d0cd](https://github.com/Highrable/Highrable-Stellar/commit/f043867fdc3008be2d89567e7f4cb0072131d0cd) (formatter upgrade/configuration migration), and [912bc6d69015b3254d44252d155abd746eeb6ce0](https://github.com/Highrable/Highrable-Stellar/commit/912bc6d69015b3254d44252d155abd746eeb6ce0) (workspace import and whitespace formatting). They are included in the history review but do not add offer lifecycle behavior.

## Impact on the rest of Sprint 2

Deliverable 1 establishes the service listing and saved inquiry that identify the listing, client, and freelancer. Deliverable 2 connects that inquiry to the private discussion. Deliverable 3 makes the discussion’s terms explicit: the freelancer can version an offer, the client can decide the current version, and both participants can later inspect the accepted history. That completes the offer proposal and acceptance part of the service workflow in Milestone 2.

Deliverable 4 can use the preserved `offerId`, accepted version, participant IDs, listing ID, and exact stored terms to create an offer-bound escrow. It still needs to call the accepted-version guard, store the accepted-offer hash and deadlines on-chain, implement deadline refund and review-timeout paths, connect existing funding/work/release flows, and reconcile confirmed outcomes into application state. Deliverable 3 by itself does not establish funding or settlement, nor does this commit range show the SOW’s five end-to-end Testnet demonstrations.

## Reviewer evidence still needed

The source provides commit traceability and test cases, but this document does not provide the SOW’s demo evidence. Before marking the Deliverable 3 evidence row complete, attach the tested command and output, participant screenshots or recording, and a demo offer ID with its accepted version and exact terms. Preserve relevant PR/merge links and demonstrate that a declined or stale version and a changed-after-acceptance version do not pass the backend eligibility check.
