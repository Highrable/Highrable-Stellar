---
title: Highrable Instawards Sprint 2 — Deliverable 2 Sprint Plan
status: proposed
duration_days: 3
planned_code_or_test_commits: 20
baseline: 26798e3
---

# Deliverable 2 — Inquiries and Private Discussion

When an onboarded client selects **Request this service** on a published listing, Highrable saves or reuses one inquiry and opens its private discussion. The client and freelancer can find that discussion in Messages and exchange text. The backend verifies the session and checks the stored inquiry participants on reads and writes. The delivery window is **three days**, with **six sprints and 20 sub-sprints**. Each sub-sprint is one substantive code or test commit. [Sprint 2 SOW, §§3.10–3.11, 4.1, 5.1 and 6.1](Highrable%20Instawards%202%20SOW.md)

## Repository baseline

| Area | Verified at `26798e3` | Deliverable 2 change |
| --- | --- | --- |
| Service request | `requestServiceListing` already derives the client from a verified session and the freelancer from the published listing. It rejects self-requests and reuses the indexed `(listingId, clientId)` row. The web request confirms the saved inquiry ID. | Preserve the mutation's inquiry ID result and existing checks. Link the confirmed request to the private discussion. [Request mutation](../../../packages/backend/convex/service_listings/mutations.ts) · [Request UI](../../../apps/web/features/services/components/service-request.tsx) |
| Inquiry lifecycle | `serviceInquiries` stores listing, client and freelancer user IDs and currently accepts only `open`. Unpublish keeps the inquiry and blocks requests until republish. | Expand the status validator and add verified participant access. Existing `open` rows stay valid. [Inquiry schema](../../../packages/backend/convex/service_inquiries/schema.ts) · [Deliverable 1 review](Highrable-Instawards-Sprint2-Deliverable-1-Implementation-Review.md) |
| Private chat | The existing chat stores parent-linked conversations, messages and read state. It already uses verified social sessions. Messages places work conversations in **Clients**, and the shared thread supports text composition, replies and paginated history. | Add an inquiry parent and reuse the shared thread. Check inquiry authorization on all routes into that thread, including inbox previews and lookups by conversation ID. [Conversation schema](../../../packages/backend/convex/conversations/schema.ts) · [Chat helpers](../../../packages/backend/convex/conversations/helpers.ts) · [Messages](../../../apps/web/features/chat/messages-page.tsx) · [Shared thread](../../../apps/web/features/chat/components/conversation-thread.tsx) |
| Payments | The service request has a Convex regression for an independent funded escrow and its recorded transaction. Soroban owns escrow funds and confirmed state. | Extend boundary coverage through opening, messaging and closing. Custom offers belong to Deliverable 3. Offer-bound escrow, deadline rules and Testnet payment demonstrations belong to Deliverable 4 and the full award sprint. [Payment boundary test](../../../packages/backend/tests/service-listings/c20.payment-boundary.test.ts) · [Sprint 2 SOW, §§4.1 and 6.3](Highrable%20Instawards%202%20SOW.md) |

## Day 1 interface decisions

Agree on the inquiry and conversation IDs, route, response fields, status rules and unavailable response in a short kickoff. Frontend engineers can develop with fixtures matching the agreed contract. Refresh the generated Convex API through the existing workflow, and consume IDs and results through `@repo/convex-client`.

- **One conversation per inquiry.** Use a distinct `service_inquiry` parent in the existing conversation model and a canonical lookup using `conversations.by_parent`. For new requests, provision the inquiry, thread and chat membership in the same Convex transaction. Repeated or concurrent requests return the same inquiry and thread. For older inquiries with no thread, either verified participant can provision it on demand from the private route. Both paths use the same transactional lookup and creation helper. Keep the public listing's publication check before request reuse. Existing participants can open discussions through the private route after the listing is unpublished.
- **Verified participant access.** Reuse the shared wallet/passkey session. Resolve the session subject to a stored user and authorize against `serviceInquiries.clientId` and `freelancerId`. Derive chat wallets and roles from those records. Validate the exact inquiry-to-conversation relationship for creation, existing-thread lookup, inbox and unread projections, message paging and sends, read tracking, and message deletion. Missing and unauthorized resource lookups use the same unavailable response. The public listing and guest responses carry no inquiry metadata.
- **One private destination.** Use a thin, non-indexed route at `/marketplace/services/inquiries/[inquiryId]` with an inquiry feature view. The listing request links there after success. Both participants can return through **Messages → Clients** after the thread is provisioned. Route inquiry inbox rows directly to that view. Reuse the existing verified-thread composer for text, replies and history. Gate the content until session and inquiry access are verified. Clear inquiry data and pending UI state when the route or wallet changes or the session expires. Normalize the analytics route and referrer to remove inquiry IDs. [Analytics route handling](../../../apps/web/core/analytics/google-analytics.tsx)
- **Text discussion.** Hide attachments in inquiry threads, reject attachment inputs for this parent in the backend and verify that attachment entry points cannot associate files or links with inquiry messages. Existing chat types keep their attachment behavior.
- **Payment boundary.** The discussion uses Convex for inquiry and chat records. The request, chat and closure paths invoke no Stellar transaction builders, signers, RPC calls or synchronization, and create or change no escrow or transaction records. Wallet and passkey flows supply the existing verified product identity.

| Stored state | Deliverable 2 behavior |
| --- | --- |
| `open` | Initial state for a new request and the state of existing Deliverable 1 records. Either participant can read and send text. |
| `offer_sent` | Reserved for a trusted Deliverable 3 offer proposal. |
| `accepted` | Reserved for Deliverable 3's explicit client acceptance of the current offer version. Chat messages never advance either offer state. |
| `closed` | Proposed kickoff decision. Either stored participant can explicitly close an `open` inquiry. Close and thread lock happen atomically. A repeat close is safe, and participants retain read access and read tracking. New sends and message deletion are disabled. A repeat request on a published listing returns the same closed inquiry. Reopening or starting another inquiry with the same listing/client pair is outside this plan. |

The SOW names the four states and leaves the closer and post-close behavior unspecified. Confirm the proposed close rule at kickoff. Implement only the dedicated close transition in Deliverable 2 and record the resulting rule for Deliverable 3. [Sprint 2 SOW, §4.1](Highrable%20Instawards%202%20SOW.md) · [Authentication boundaries](../../obsidian/architecture/Authentication%20Boundaries.md)

## Parallel work and commit ownership

| Role | Suggested branch | Commits | Main responsibility |
| --- | --- | ---: | --- |
| Frontend Engineer 1 (FE1) | `instawards/s2-d2-entry-ui` | 5 | Listing request handoff, Messages discovery and entry tests |
| Frontend Engineer 2 (FE2) | `instawards/s2-d2-discussion-ui` | 5 | Private route, shared-thread integration, closure UI and discussion tests |
| Convex Backend Engineer (BE) | `instawards/s2-d2-convex` | 6 | Schema, signed reads and writes, thread provisioning and inquiry authorization tests |
| Smart Contract Engineer (SC) | `instawards/s2-d2-boundary-tests` | 4 | Chat compatibility fixtures and tests, concurrency and payment-boundary evidence |
| **Total** | **4 role branches** | **20** | **One commit per sub-sprint** |

Everyone starts on Day 1. FE1 and FE2 build separate entry and discussion surfaces against fixtures. BE shares generated types and mutation behavior as each change lands. SC starts with existing chat and payment fixtures, then runs integration tests against BE's branch. The dependencies show when a commit can be verified or merged. Fixture-backed work can start earlier. Open one attributable PR per role and attach the sub-sprint IDs, original commit SHAs, test output and merge links. Retain links to the original commits if the PR is squash-merged.

## Sprint 1 — Day 1 morning · Establish the contract

| Sub-sprint | Owner | Depends on | One commit | Done when |
| --- | --- | --- | --- | --- |
| C01 | BE | Kickoff interface | Add inquiry status validators and the typed conversation/message parent. | Existing `open` rows remain valid. Other chat parents still type-check. The public request API still returns an inquiry ID. |
| C02 | FE1 | Kickoff interface | Build the request-success discussion link and shared route formatter using the saved inquiry ID. | The fixture confirmation offers **Open private discussion** with the saved ID. Pending or failed requests expose no discussion link. |
| C03 | FE2 | Kickoff interface | Build the private inquiry view with fixture-backed states. | The view renders participant role, listing context and inquiry status. Loading, empty, unavailable and retry states have accessible feedback. |
| C04 | SC | Existing test harness | Add mixed external-wallet/passkey chat fixtures and assert signed participation and role attribution on an existing work thread. | Both verified actors can send or read under their stored roles and the fixture shows how to reuse the existing funded-job payment snapshot in inquiry tests. |

**Exit gate:** Both frontend surfaces have typed fixtures, the schema accepts old rows, and the mixed-wallet compatibility fixture runs independently.

## Sprint 2 — Day 1 afternoon · Establish private access and discovery

| Sub-sprint | Owner | Depends on | One commit | Done when |
| --- | --- | --- | --- | --- |
| C05 | BE | C01 | Add an inquiry participant helper and a typed private detail read using the verified-action/internal-query pattern for service owner reads. | Each participant gets the minimal role, status and listing context. Malformed, missing and unrelated IDs expose no private resource data. |
| C06 | BE | C01, C05 | Extend the chat resolver and shared get-or-create path for inquiry parents, with signed membership checks on reads and writes and text-only enforcement. | Either verified participant can provision or recover a single legacy thread. Inquiry authorization applies by parent and conversation ID and to inbox summaries. Cross-parent associations and attachments are rejected. Existing work chat behavior passes regression checks. |
| C07 | FE1 | C02, kickoff interface | Add the service inquiry label and entry treatment to the existing Clients inbox, using fixtures until the API lands. | A service inquiry is distinguishable from job chat and opens the agreed route. General and other Clients conversations retain their existing behavior. |

**Exit gate:** Both test participants can independently load an existing inquiry through the backend. Their fixture inbox and private view have the same destination.

## Sprint 3 — Day 2 morning · Connect request and discussion

| Sub-sprint | Owner | Depends on | One commit | Done when |
| --- | --- | --- | --- | --- |
| C08 | BE | C06 | Provision or reuse the inquiry thread inside the existing service-request transaction. | A successful request appears in both participants' inboxes, including when the client leaves the listing immediately. Replay uses the same IDs, with publication, onboarding and self-request guards preserved. |
| C09 | FE2 | C03, C05 | Wire the thin private route to the verified detail action and handle account/session changes. | Direct links load for the current participant. Invalid and unrelated routes show the generic unavailable state and late results from an earlier account or route are discarded. Page metadata is generic and analytics receives no inquiry ID. |
| C10 | SC | C04, C06, C08 | Add persistence and concurrency regressions for request and thread provisioning. | Repeats and competing request/open attempts produce one inquiry, one conversation and the correct members. Failed provisioning rolls back. Legacy rows and unpublish/republish preserve their IDs and access rules. |
| C11 | FE1 | C02, C08, C09 | Connect the listing confirmation to the real discussion route. | The button follows the saved inquiry ID for new and repeat requests. Listing and wallet switches clear stale confirmations. Guest discovery still works. |

**Exit gate:** A client can request a published service and reach the private route. The freelancer sees the same conversation in the backend inbox results without waiting for the client to open it.

## Sprint 4 — Day 2 afternoon · Enable participant discussion and closure

| Sub-sprint | Owner | Depends on | One commit | Done when |
| --- | --- | --- | --- | --- |
| C12 | BE | C06, C08 | Add the dedicated participant close mutation and atomically lock the inquiry thread. | A valid `open → closed` transition preserves history. Repeat close is idempotent. Sending or deleting on a closed inquiry is rejected server-side and the reserved offer statuses cannot be set through participant writes. |
| C13 | FE2 | C06, C09 | Mount the existing shared thread in the authorized inquiry view. | Client and freelancer can exchange text, reply and paginate history. The shared composer hides inquiry attachments and has accessible keyboard, pending, empty and failure states. |
| C14 | FE1 | C07, C08, C09 | Finish the signed inbox-to-discussion path for both participants. | The link comes from the current wallet's authorized inbox. Both participants can re-enter after refresh and after the listing is unpublished. Inbox previews and selection clear on a wallet or session change. |

**Exit gate:** Two signed accounts exchange persisted messages and can reopen the same discussion from Messages. Closure works from the backend and leaves the thread readable.

## Sprint 5 — Day 3 morning · Verify authorization and lifecycle

| Sub-sprint | Owner | Depends on | One commit | Done when |
| --- | --- | --- | --- | --- |
| C15 | BE | C05, C08, C12 | Add inquiry-level authorization and transition tests with the existing `convex-test` harness. | Both signed wallet types can read their own inquiries. Unrelated, invalid and expired sessions cannot read or close. Invalid transitions and rejected requests leave inquiry state unchanged. |
| C16 | FE2 | C12, C13 | Add confirmed close, pending/error handling and the read-only discussion state. | Status updates after backend confirmation. Closing keeps the same history, disables composition and deletion, and shows a recoverable error for a failed close. |
| C17 | SC | C04, C06, C12 | Add chat entry-point privacy and isolation tests. | An unrelated verified account cannot see the inquiry in inbox/unread results or load, send, mark read or delete by ID. Two listings with the same participants have separate threads. Cross-thread replies and attachment associations fail, with no message or metadata changes on denied writes. |

**Exit gate:** The required Convex tests pass and show unrelated-account denial across both inquiry and chat surfaces. The reviewer build exposes a working close action and a read-only history afterward.

## Sprint 6 — Day 3 afternoon · Integrate and collect evidence

| Sub-sprint | Owner | Depends on | One commit | Done when |
| --- | --- | --- | --- | --- |
| C18 | FE2 | C13, C16 | Add web tests for conversation, closure and account switching. | The suite covers text interaction, loading/errors, read-only history and clearing private content on disconnect or wallet change. |
| C19 | FE1 | C11, C14 | Add web regression tests covering both paths into the same discussion. | Client request success and the freelancer inbox lead to the same inquiry. Pending/error states retain safe retry behavior and an unrelated inbox exposes no inquiry link. |
| C20 | SC | C10, C12, C17 | Extend the connected no-payment regression through request, both participants' messages, repeat, denial and closure. | Exact before/after escrow and transaction snapshots match. The run covers both wallet modes and reports the fixture evidence separately from the reviewer walkthrough. |

**Exit gate:** Run the integrated checks and collect the evidence below from the reviewed revision. Reserve the last Day 3 block for fixes and evidence packaging. Fold fixes into their in-progress sub-sprint. If an affected commit has already merged, track the fix as another owned code or test sub-sprint within the 30-commit ceiling. Document any missed gate as incomplete.

## Validation and reviewer evidence

Run the focused service and conversation suites as changes land. Use the composed Convex schema with deterministic signed-session fixtures for backend tests. Use Vitest and React Testing Library for web interaction tests. Before sign-off, run the repository checks on the integrated revision. [Backend scripts](../../../packages/backend/package.json) · [Web scripts](../../../apps/web/package.json) · [Convex client scripts](../../../packages/convex-client/package.json)

```sh
pnpm --filter @repo/backend test
pnpm --filter web test
pnpm --filter @repo/backend lint:check
pnpm --filter web lint:check
pnpm --filter @repo/backend typecheck
pnpm --filter @repo/convex-client typecheck
pnpm --filter web typecheck
pnpm --filter web build
git diff --check
```

| Reviewer check | Evidence to capture |
| --- | --- |
| Request and replay | As an onboarded test client, request a published listing and open the private discussion. Repeat the request and verify the same inquiry/thread. Capture the client view and relevant replay test results. |
| Private discussion from both sides | Use a separate freelancer account to open **Messages → Clients** and reply. Capture both participants' screenshots or a short recording of the same conversation and its persisted text. Verify that unpublished listings still allow participants to reopen existing discussions. |
| Backend privacy | Use a third, verified, unrelated test account for the unavailable view. Attach Convex results showing denied inquiry and chat reads/writes, absent inbox data and no side effects. The UI recording and automated backend results are separate evidence. |
| Close and payment boundary | Capture retained history and disabled composing after close. Include the test results for rejected sends and deletes, unchanged inquiry status after chat messages, and unchanged escrow and transaction snapshots. The automated two-wallet-mode fixture evidence is recorded separately in the [C20 evidence note](../../obsidian/evidence/Deliverable-2-C20-Service-Inquiry-Payment-Boundary-Evidence.md). |
| Submission | Include the reviewed SHA, accessible preview if available, four role PR links and merge references, a C01–C20 ledger, and test commands/results with any limitations. Use synthetic accounts and messages, with no session data in screenshots or logs. |

Deliverable 2 evidence is the client/freelancer walkthrough, linked changes and backend authorization output. The five complete Stellar Testnet service-to-release runs, their funding and release references, and the aggregate test totals are targets for the full 30-day award. [Sprint 2 SOW, §§6.1–6.3](Highrable%20Instawards%202%20SOW.md)

After implementation, document the shipped routes, inquiry states, authorization, and chat integration in the affected vault notes. Hand Deliverable 3 the stable inquiry ID, stored participant associations and status transition rules so proposal and explicit acceptance can be attached to the same inquiry. [Feature Development workflow](../../obsidian/workflows/Feature%20Development.md)
