---
title: Highrable Instawards Sprint 2 — Deliverable 3 Sprint Plan
status: proposed
duration_days: 3
planned_code_or_test_commits: 20
baseline: baaaee7
---

# Deliverable 3 — Custom Offers and Client Acceptance

**Three days · Six half-day sprints · 20 sub-sprints · Four engineers.** Each sub-sprint produces one code or test commit. The team starts from a saved inquiry and finishes with a client decision that both participants can verify against the exact terms they discussed.

The SOW assigns **Inquiries and Private Discussion** to Deliverable 2. This plan builds on that private thread for Deliverable 3. The freelancer proposes or revises an offer there. The client accepts or declines the current version. Only an explicitly accepted version can pass the backend check for future funding. [Sprint 2 SOW, §§3.10–3.11, 4.1, 5.1 and 6.1](Highrable%20Instawards%202%20SOW.md) · [Deliverable 2 implementation review](Highrable-Instawards-Sprint2-Deliverable-2-Implementation-Review.md)

## Starting point at `baaaee7`

| Area     | Existing behavior                                                                                                                                                                                 | Work for Deliverable 3                                                                                                                                                                                                                                                                                                                                                                                 |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Inquiry  | The request reuses one inquiry per listing and client. The stored client and freelancer share one private thread. Either can close an open inquiry, which locks the thread and preserves history. | Keep the same participants and thread. The schema already allows `offer_sent` and `accepted`. Add the writes that reach them. [Inquiry schema](../../../packages/backend/convex/service_inquiries/schema.ts) · [Close mutation](../../../packages/backend/convex/service_inquiries/mutations.ts)                                                                                                       |
| Access   | A signed wallet or passkey session identifies the viewer. The private detail action returns role, status and listing title after checking membership.                                             | Add an authorized offer read and role-specific writes. Preserve the existing detail response. [Detail action](../../../packages/backend/convex/service_inquiries/actions.ts) · [Participant lookup](../../../packages/backend/convex/service_inquiries/helpers.ts)                                                                                                                                     |
| Web      | The request confirmation and **Messages → Clients** lead to `/marketplace/services/inquiries/[inquiryId]`. The page reads detail once and already renders four status badges.                     | Show offers next to the text conversation. Refresh the terms and status together before a decision and after a conflict. [Inquiry page](../../../apps/web/features/services/components/service-inquiry-page.tsx) · [Inquiry view](../../../apps/web/features/services/components/service-inquiry-view.tsx)                                                                                             |
| Payments | The current escrow record requires a job ID. Soroban's `create_escrow` takes a job hash. The inquiry tests already compare payment records before and after discussion.                           | Check eligibility in Convex and prove the offer flow leaves payments untouched. Deliverable 4 owns the offer-bound escrow, deadline enforcement and Testnet transactions. [Escrow schema](../../../packages/backend/convex/escrows/schema.ts) · [Contract](../../../contracts/escrow/src/lib.rs) · [Payment regression](../../../packages/backend/tests/service-listings/c20.payment-boundary.test.ts) |

## Day 1 kickoff · Agree on the offer rules

Confirm the following proposed decisions together before starting Sprint 1. The SOW requires version history and explicit acceptance. It leaves the exact term fields and the next step after decline open.

- **One offer per inquiry.** Give the offer a stable ID and append numbered versions starting at 1. Store the current version and, on acceptance, the accepted version. Keep each version's terms immutable. Record the proposing actor and time, then the client's decision, actor and time against that version. Derive participant and listing IDs from the inquiry.
- **Terms.** Agree on plain-text scope and deliverables, a positive amount, a supported asset contract ID, a delivery deadline and a review window. Fix the time units and display timezone at kickoff. Use the same terms in the form, confirmation and accepted history. Check asset support on the backend and verify exact amount conversion against the configured precision. [Asset validation](../../../packages/backend/convex/_shared/escrowAssets.ts) · [Payment assets](../../../apps/web/core/stellar/payment-assets.ts) · [Amount conversion](../../../apps/web/core/stellar/amounts.ts)
- **Access.** Reuse `requireVerifiedWallet`, the stored user lookup and `findServiceInquiryParticipant` for every read and write. Verify the offer belongs to that inquiry before checking version and role. Invalid sessions fail closed. Missing and unrelated records share the unavailable response. Keep terms out of public listings, inbox previews and analytics.
- **Retries.** Each write carries an operation ID and the expected version, with no prior version for the first proposal. Check identity and ownership before replay. An identical retry returns the original receipt without another write. Reject reuse with different terms or a different decision. Refresh the current record after a replay so an old receipt cannot replace newer state.
- **Funding boundary.** A server-side check must resolve the stored inquiry, client, freelancer, offer and exact accepted version together. Return the immutable terms only when the requested version is both current and explicitly accepted. Reject mismatched participants, asset, amount or terms. Deliverable 4 must call this check before creating or funding a service escrow. A successful check alone moves no funds.

| Starting inquiry       | Authorized action                      | Result to verify                                                                                                                       |
| ---------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `open`                 | Freelancer proposes terms              | `offer_sent` with a new current version. After a decline, reuse the offer ID and increment the version.                                |
| `offer_sent`           | Freelancer revises the current version | Stay `offer_sent`. The prior version remains readable and cannot be decided.                                                           |
| `offer_sent`           | Client declines the current version    | Proposed return to `open`. Keep the declined version and discussion. The freelancer can propose again or either participant can close. |
| `offer_sent`           | Client accepts the current version     | `accepted`. Save the decision and accepted version atomically. Both participants see the same fixed terms.                             |
| `accepted` or `closed` | Either participant reads history       | Read-only offer history. Reject new proposals, revisions and decisions. Only a closed inquiry locks chat.                              |

Chat messages never change the offer state. Keep the existing close rule. If a close and a proposal compete on an open inquiry, only the first valid transition commits.

## Parallel work and ownership

| Engineer                     | Suggested branch                  | Commits | Responsibility                                                                        |
| ---------------------------- | --------------------------------- | ------: | ------------------------------------------------------------------------------------- |
| Frontend Engineer 1 (FE1)    | `instawards/s2-d3-proposal-ui`    |       5 | Freelancer form, proposal and revision, listing and inbox entry tests                 |
| Frontend Engineer 2 (FE2)    | `instawards/s2-d3-review-ui`      |       5 | Private offer history, client decisions and account switching                         |
| Convex Backend Engineer (BE) | `instawards/s2-d3-convex`         |       6 | Version storage, signed reads and writes, acceptance check and its tests              |
| Smart Contract Engineer (SC) | `instawards/s2-d3-boundary-tests` |       4 | Asset and amount compatibility, authorization, competing writes and payment isolation |
| **Total**                    | **4 branches**                    |  **20** | **One commit per sub-sprint**                                                         |

All four engineers start together. FE1 and FE2 agree on component inputs and use the existing [private inquiry test harness](../../../apps/web/features/services/testing/private-inquiry-backend.ts). BE publishes generated types through [the Convex client](../../../packages/convex-client/src/index.ts) as functions land. SC prepares signed fixtures and runs tests against BE's branch. The dependencies below govern final verification. Engineers can build against fixtures before those commits land.

## Sprint 1 — Day 1 morning · Define terms and version identity

| Sub-sprint | Owner | Depends on             | One commit                                                                                            | Done when                                                                                                                                 |
| ---------- | ----- | ---------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| C01        | BE    | Kickoff                | Add offer and version storage to the composed Convex schema, indexed by inquiry and by offer/version. | Existing inquiries need no backfill. A fixture can retrieve one offer and its ordered versions without changing chat or escrow records.   |
| C02        | FE1   | Kickoff                | Build the freelancer's labeled terms form using configured payment assets and amount helpers.         | A valid draft previews all terms. Blank scope, invalid amounts and invalid timing show accessible errors and preserve input.              |
| C03        | FE2   | Kickoff                | Build a private offer panel with fixture-backed current terms and version history.                    | Both roles can distinguish current, superseded, declined and accepted versions. Empty, loading and retry states work without hiding chat. |
| C04        | SC    | Existing asset helpers | Add local compatibility tests for supported asset IDs and human amounts converted to token units.     | Configured amounts round-trip exactly. Unsupported IDs, zero, negative and excess decimal precision fail before any transaction is built. |

**Checkpoint** — Everyone can use the same example offer and identify its version, amount, asset and timing.

## Sprint 2 — Day 1 afternoon · Send the first private offer

| Sub-sprint | Owner | Depends on | One commit                                                                                                  | Done when                                                                                                                                                               |
| ---------- | ----- | ---------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C05        | BE    | C01        | Add a signed offer read using the verified action and internal query pattern. Export typed results.         | Both participants see the same inquiry status, current terms and history. A valid inquiry with no offer has an empty result. An outsider gets no terms.                 |
| C06        | BE    | C01        | Add the freelancer proposal mutation with server validation, operation replay and an atomic inquiry update. | One valid proposal writes one version and sets `offer_sent`. A retry returns the same receipt. Invalid terms, wrong roles and closed inquiries leave storage unchanged. |
| C07        | FE1   | C02, C06   | Connect the proposal form to the typed mutation and expose a success callback to the inquiry page.          | Pending submission blocks duplicate clicks. Failure preserves the draft. A lost response can be retried with the same operation ID.                                     |
| C08        | FE2   | C03        | Build client accept and decline confirmations against the agreed fixture interface.                         | Each dialog identifies the exact version and displays its terms. Cancel is write-free. Keyboard users can confirm or return to the panel.                               |

**Checkpoint** — The freelancer can save a first version. Both participants can read it through Convex. The client can review the confirmation against a fixture.

## Sprint 3 — Day 2 morning · Revise and decide

| Sub-sprint | Owner | Depends on         | One commit                                                                                           | Done when                                                                                                                                                                                                |
| ---------- | ----- | ------------------ | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C09        | BE    | C06                | Extend the proposal mutation to revise the expected current version and propose again after decline. | Revision appends one version under the same offer ID. An old version or changed retry payload cannot overwrite the current terms.                                                                        |
| C10        | BE    | C06                | Add the client decision mutation and typed result for accept or decline.                             | Only the stored client can decide the current pending version. Decision, actor, timestamp and inquiry status commit together. An identical retry adds no decision. A stale version fails without writes. |
| C11        | SC    | C05, C06, C09, C10 | Test signed access and role checks through the generated API using the existing session fixtures.    | Both wallet/passkey role assignments pass. Expired sessions, outsiders, swapped roles and an offer ID from a sibling inquiry expose no private data or unauthorized writes.                              |

**Checkpoint** — The backend can preserve version 1, propose version 2 and reject an attempt to accept version 1.

## Sprint 4 — Day 2 afternoon · Connect both participant views

| Sub-sprint | Owner | Depends on    | One commit                                                                                                                                              | Done when                                                                                                                                                                            |
| ---------- | ----- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C12        | FE1   | C07, C09      | Add revision and post-decline proposal controls to the freelancer form.                                                                                 | Revision starts from the displayed terms and sends the expected version. A conflict preserves edits for review. Accepted and closed inquiries hide the form.                         |
| C13        | FE2   | C05, C08, C10 | Connect the panel and client decisions to the signed inquiry page. Refresh status and history together on entry, explicit refresh and confirmed writes. | Only the client sees decision controls for the current pending version. A fresh read before confirmation detects changed terms. The backend still checks the version at commit time. |
| C14        | SC    | C06, C09, C10 | Test competing proposals, revision versus acceptance, acceptance versus decline and proposal versus close.                                              | Each pair produces one valid outcome. A losing write leaves no extra version, decision or inconsistent thread lock. Identical retries preserve the original receipt.                 |

**Checkpoint** — A client can review a revision and decide it in the same discussion. The freelancer can refresh to see the result.

## Sprint 5 — Day 3 morning · Protect the accepted version

| Sub-sprint | Owner | Depends on | One commit                                                                                             | Done when                                                                                                                                                                                     |
| ---------- | ----- | ---------- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C15        | BE    | C09, C10   | Add the internal accepted-version check and focused tests for the future service escrow caller.        | Only the matching accepted version returns stored terms. Missing, pending, declined, stale, changed or cross-inquiry inputs fail before any payment write.                                    |
| C16        | FE1   | C12, C13   | Mount the freelancer controls in the private panel and coordinate proposal, refresh and close actions. | Both entry paths show the same version. An in-flight proposal blocks close. A failed refresh prompts a retry without resending a confirmed proposal.                                          |
| C17        | FE2   | C13        | Handle stale decisions, failed writes and account changes in the client review flow.                   | A stale response closes the confirmation and loads the latest terms. The client must review them explicitly. Wallet, session or inquiry changes clear private state and discard late results. |

**Checkpoint** — Both views agree on the accepted version. A stale confirmation cannot authorize a different price or scope.

## Sprint 6 — Day 3 afternoon · Verify the complete workflow

| Sub-sprint | Owner | Depends on    | One commit                                                                                                                            | Done when                                                                                                                                                                         |
| ---------- | ----- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C18        | SC    | C11, C14, C15 | Extend the connected Convex payment regression from request through decline, reproposal, revision, acceptance and eligibility checks. | History preserves each version and actor. Post-acceptance edits fail. Both wallet/passkey role assignments preserve the complete escrow and transaction snapshots.                |
| C19        | FE1   | C16, C17      | Extend the request and inbox entry tests through freelancer proposal and client review.                                               | Both paths reach the same offer after reload. A repeat request preserves it. An unrelated account sees no offer and a delayed response cannot restore a previous account's draft. |
| C20        | FE2   | C16, C17      | Add participant UI regressions for stale confirmation, decline, acceptance and retry.                                                 | A revised offer requires fresh confirmation. Both roles see identical accepted terms. A failed decision can be retried once without duplicate writes or a payment prompt.         |

**Checkpoint** — Both participants can recover the same accepted terms from the original inquiry. The payment records match their starting snapshots.

## Validation and reviewer evidence

For C18, reuse the [funded job fixture](../../../packages/backend/tests/fixtures/funded-job.ts) and compare payment snapshots after each write, retry and rejection. Verify that a message agreeing to the price leaves the offer pending. Include a separate declined inquiry that closes with its history intact.

Run focused checks on the integrated branches, then the full suites. Capture the tested commit, command, result and any failure. The Convex harness uses signed fixtures and serializes top-level mutations. The web harness simulates sessions and Convex responses. Label both as local evidence.

```sh
pnpm --filter @repo/backend test tests/service-listings
pnpm --filter web test features/services
pnpm --filter @repo/backend typecheck
pnpm --filter @repo/convex-client typecheck
pnpm --filter web typecheck
pnpm --filter @repo/backend lint:check
pnpm --filter web lint:check
pnpm --filter @repo/backend test
pnpm --filter web test
pnpm --filter web build
git diff --check
```

### Day 3 reviewer walkthrough

1. **FE1** records the client's request and the freelancer's entry through **Messages → Clients**. Show the same inquiry and a first proposal. Record the demo offer ID.
2. **FE2** records the client opening the confirmation for version 1. Have the freelancer revise the price in a second session. Show the app rejecting the stale confirmation, then the client reviewing and explicitly accepting version 2. Reload both views and capture the accepted version and agreed terms.
3. **BE** shows a separate declined offer, an unrelated account denied access and the failed post-acceptance edit. Attach test output showing that only the exact accepted version passes the backend check.
4. **SC** attaches the before/after payment comparison and the amount conversion results. Give Deliverable 4 the accepted offer ID, version, participant and listing references, immutable terms and eligibility check. The next deliverable owns the on-chain hash and deadline paths.

**Finish by the end of Day 3** when the 20 commits are traceable to four attributable merged PRs, required checks pass and the reviewer can match the recorded offer to its accepted version. Include branch names, original commit SHAs, test output, PR and merge links, and screenshots or a short recording. Preserve original commit links if the team squash-merges. Use test accounts and omit session tokens and credentials.

The five complete Testnet demonstrations and their funding and release references remain targets for the full 30-day sprint. [SOW, §§6.1 and 6.3](Highrable%20Instawards%202%20SOW.md)
