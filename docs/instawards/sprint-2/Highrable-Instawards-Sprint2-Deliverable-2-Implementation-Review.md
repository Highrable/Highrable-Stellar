---
title: "Highrable Instawards Sprint 2 — Deliverable 2 Implementation Review"
type: implementation-review
status: reviewed
reviewed_at: 2026-12-26
base_commit: 26798e3b21885bf0cd1bf23a78683c6e77a315b7
first_reviewed_commit: 4240b2d9e76d8651797b19f8fe23539e9320a0d2
reviewed_commit: 9eca0518dc4d0e69be31f135c8186a0b69c4df59
---

# Highrable Instawards Sprint 2 — Deliverable 2 Implementation Review

## Inquiries and private discussion

A client can now request a published service and discuss the work privately with its freelancer. Both participants see the same conversation in **Messages → Clients** as soon as the request succeeds, even before anyone sends a message. Either participant can close the discussion and both retain the history.

The request, conversation and closure all run in Convex. A message such as “I agree to the price” leaves the inquiry open. Deliverable 3 requires a separate, explicit acceptance of a specific offer version before Deliverable 4 can fund the work.

[Statement of Work, sections 3.10, 4.1 and 6.1](Highrable%20Instawards%202%20SOW.md) · [Deliverable 2 plan](Highrable-Instawards-Sprint2-Deliverable-2-Sprint-Plan.md) · [Deliverable 1 baseline](Highrable-Instawards-Sprint2-Deliverable-1-Implementation-Review.md)

## Review scope

The review includes `4240b2d` (21 December 2026) through `9eca051` (25 December 2026), the checked-out `instawards-sprint2/week2` head. The first commit adds the plan. Its parent, `26798e3` (19 December), supplies the pre-deliverable comparison. The application code at that baseline matches the Deliverable 1 review at `014714e`. The intervening changes are the SOW update and its review.

The inclusive history contains **80 commits** across all parents. It includes 22 single-parent commits and 58 merges, including two older merges brought in from side branches. The net change from the parent covers 64 files, with 6,657 insertions and 476 deletions. That count includes generated types, documentation, tests and three macOS metadata files. The [commit ledger](#commit-ledger) maps all 20 planned steps to the implementation and records the merge history.

[Baseline](https://github.com/Highrable/Highrable-Stellar/commit/26798e3b21885bf0cd1bf23a78683c6e77a315b7) · [First commit](https://github.com/Highrable/Highrable-Stellar/commit/4240b2d9e76d8651797b19f8fe23539e9320a0d2) · [Reviewed head](https://github.com/Highrable/Highrable-Stellar/commit/9eca0518dc4d0e69be31f135c8186a0b69c4df59)

## Before and after

| Capability | Before at `26798e3`                                                                                    | After at `9eca051`                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Request    | The client received a saved `open` inquiry ID for a listing. Repeating the request reused that ID.     | The same mutation also creates or reuses the associated conversation and, on creation, adds both participants.             |
| Discovery  | Public listing detail offered the request action. Existing chat covered work and social conversations. | The confirmation and both signed inboxes link to the same private inquiry page.                                            |
| Access     | The request verified the client and recorded the listing owner as freelancer.                          | The backend verifies the stored participants on detail, chat, inbox and write paths.                                       |
| Discussion | An inquiry had no chat parent or private page.                                                         | Participants exchange text, reply, page through history and track reads.                                                   |
| Lifecycle  | The schema accepted only `open`.                                                                       | Four states are valid in storage. A participant can close an open inquiry and lock its thread.                             |
| Payments   | A request saved an inquiry without funding an escrow.                                                  | The entire discussion stays off-chain. Local tests compare the complete escrow and transaction tables throughout the flow. |

## How a request becomes a discussion

```mermaid
sequenceDiagram
    actor Client
    participant App as Highrable web app
    participant DB as Convex
    actor Freelancer
    Client->>App: Request this service
    App->>DB: requestServiceListing with signed session
    DB->>DB: Verify client, publication and ownership
    DB->>DB: Save or reuse inquiry and private thread atomically
    DB-->>App: Saved inquiry ID
    App-->>Client: Open private discussion
    Freelancer->>App: Messages → Clients → Service inquiry
    App->>DB: Check each session against the same inquiry
    DB-->>App: Role, listing title, status and authorized thread
    Client->>App: Send text
    Freelancer->>App: Reply in the same thread
    App->>DB: Validate participant, parent and message
    Client->>App: Confirm Close discussion
    App->>DB: Close inquiry and lock thread
    DB-->>App: Keep history available to both participants
```

### Request and persistence

`requestServiceListing` resolves the client from the signed session, requires completed onboarding, checks that the listing is published and rejects self-requests. The listing owner supplies the freelancer ID. The `serviceInquiries.by_listingId_clientId` index identifies one inquiry per listing and client. Two clients requesting the same listing get separate inquiries. The same pair discussing two listings also gets separate threads.

The mutation looks up `conversations.by_parent` using `parentType = service_inquiry` and the saved inquiry ID as `parentId`. It derives the two wallets, wallet types and roles from stored users. A new conversation uses the listing title and creates two `conversationParticipants` rows. The request returns the inquiry ID only after the conversation passes the participant check. A failed resolution or membership write rolls back the entire mutation.

A repeated request preserves the inquiry, conversation, memberships and history. The public request checks publication before reuse. Unpublishing blocks requests while existing participants can still open their discussion. Republishing lets the same client return to the original inquiry, including a closed one.

Older inquiries can lack a thread. The private page waits for the signed parent lookup before calling `getOrCreateConversationForParent` for a missing thread. Either participant can perform this first open. A previously closed inquiry gets a locked thread. The detail read itself creates no records.

[Request mutation](../../../packages/backend/convex/service_listings/mutations.ts) · [Inquiry schema](../../../packages/backend/convex/service_inquiries/schema.ts) · [Conversation helpers](../../../packages/backend/convex/conversations/helpers.ts) · [Provisioning tests](../../../packages/backend/tests/service-listings/c10.inquiry-provisioning.test.ts)

### Participant access

The private route is `/marketplace/services/inquiries/[inquiryId]`. The client follows **Open private discussion** after confirmation. Either participant can use the **Service inquiry** row in **Messages → Clients**. That row links to the private page, which checks access again. A direct link also goes through the same check.

`getServiceInquiryDetail` verifies the wallet or passkey session before invoking an internal query. The query resolves the user and checks the normalized inquiry ID against the stored `clientId` and `freelancerId`. The response contains only `role`, `status` and the current `listingTitle`. A missing listing makes the detail unavailable. Participants can still see the title after unpublication.

| Operation                                | Backend behavior                                                                                                                                                    |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Invalid, expired or unresolvable session | Reject access. The inquiry detail action returns `FORBIDDEN` for an unusable session.                                                                               |
| Malformed, missing or unrelated inquiry  | Detail and unavailable parent lookups return `null`. The page shows **Discussion Unavailable**. An unrelated close returns `NOT_FOUND`.                             |
| Inbox and unread count                   | Filter inquiry rows before loading profiles or previews. A stale membership alone cannot expose a thread.                                                           |
| Conversation ID, history and writes      | Recheck the inquiry participant, canonical parent row and exact two-wallet association. Unavailable ID-based access returns a generic conversation-not-found error. |
| Replies, read cursors and deletion       | Require the same conversation and inquiry parent for replies and read cursors. Only the sender can delete their own message. Closure blocks deletion.               |
| Attachments                              | Reject attachment IDs on send and block uploaded files, external links and existing files from being associated with inquiry messages.                              |

The page prompts disconnected users to connect and shows loading, empty, unavailable and retry states. A wallet, session or inquiry change clears private content and prevents late responses from restoring it. The inbox also resets previews, selection, search and drafts when the account or token changes. The route uses generic metadata, discourages indexing and sets `no-referrer`. Analytics uses the route template for page views and internal referrers so the inquiry ID stays out of those fields.

[Detail action](../../../packages/backend/convex/service_inquiries/actions.ts) · [Participant lookup](../../../packages/backend/convex/service_inquiries/helpers.ts) · [Chat queries](../../../packages/backend/convex/conversations/queries.ts) · [Chat writes](../../../packages/backend/convex/conversations/mutations.ts) · [Attachment checks](../../../packages/backend/convex/attachments/helpers.ts) · [Private page](../../../apps/web/features/services/components/service-inquiry-page.tsx) · [Inbox](../../../apps/web/features/chat/messages-page.tsx)

### Messaging and closure

The authorized page embeds the shared `ConversationThread`. Participants can send text with Enter, add a line break with Shift+Enter, reply and load older messages in pages of 50. A failed send preserves the draft for retry. Inquiry threads hide attachment controls and use an empty attachment ID list. The internal system-message API excludes inquiry parents.

| Stored inquiry state | Behavior at the reviewed head                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `open`               | Initial state. Both participants can discuss scope. Either can confirm **Close discussion**.                     |
| `offer_sent`         | Reserved for Deliverable 3 proposal logic. The close mutation rejects this state with `BAD_REQUEST`.             |
| `accepted`           | Reserved for Deliverable 3 acceptance logic. The close mutation rejects this state with `BAD_REQUEST`.           |
| `closed`             | Both participants retain inbox access, history and read tracking. The backend rejects new messages and deletion. |

`closeServiceInquiry` validates the existing conversation and writes `closed` and `locked` in one Convex mutation. A repeated close on a locked thread returns the same result without further writes. A legacy inquiry can close before a thread exists. There is no reopen action or fresh inquiry for the same listing and client.

The confirmation dialog prevents duplicate submissions. If the close fails, the dialog stays open for a retry. The initiating participant sees **Closed** after confirmation. The other participant’s thread reacts to the lock and disables composing, replies and deletion. The header uses a one-time detail read, so the other participant may need to reload to refresh the badge.

[Close mutation](../../../packages/backend/convex/service_inquiries/mutations.ts) · [Close dialog](../../../apps/web/features/services/components/service-inquiry-close-action.tsx) · [Shared thread](../../../apps/web/features/chat/components/conversation-thread.tsx) · [State transitions](../../obsidian/data/State%20Machines.md)

## Velo Gas Station before and after Deliverable 2

Highrable already supported optional Velo fee sponsorship for eligible external-wallet Soroban calls on Stellar Testnet. The comparison covers the integration in this repository. Live provider settings, relayer funding and deployment status require separate verification.

| Area                | Before at `26798e3`                                                                                                                                                                                                     | After at `9eca051`                                                                                                               |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| SDK and eligibility | `@carts1024/velo-sdk` pinned to `0.1.0-alpha.4`. The browser requires `NEXT_PUBLIC_ENABLE_VELO_GAS_STATION=true`, Testnet and an operation ID.                                                                          | Same SDK and eligibility checks. The inquiry uses a signed product session without starting a Stellar operation.                 |
| Submission          | The wallet signs the inner transaction. `POST /api/stellar/gas/submit` checks the session wallet, its Convex transaction record and a single Soroban invocation before sponsorship. Gas credentials stay on the server. | Same route and checks. Request, messaging and closure produce no transaction to sponsor.                                         |
| Recovery            | `POST /api/stellar/gas/status` uses the saved execution identity. Convex tracks the request, inner hash, outer hash when available and reconciliation status. An uncertain submission uses status recovery.             | Same recovery path. The inquiry flow creates no recovery record and leaves existing payment history intact.                      |
| Passkeys            | Smart accounts use their separate execution path.                                                                                                                                                                       | Passkey users can participate in the same private discussion as external-wallet users. Their session verifies identity for chat. |

The full diff contains no changes to the SDK dependency or lockfile, gas routes, Stellar execution code, transaction storage, contracts or deployment artifacts. C20 checks the application’s payment records using a synthetic funded job. It does not execute a Velo request or prove a sponsored payment.

[SDK pin](../../../apps/web/package.json) · [Transaction selection](../../../apps/web/core/stellar/transaction.ts) · [Gas server](../../../apps/web/core/stellar/server/velo-gas.ts) · [Submit](../../../apps/web/app/api/stellar/gas/submit/route.ts) · [Status](../../../apps/web/app/api/stellar/gas/status/route.ts) · [C20 evidence](../../obsidian/evidence/Deliverable-2-C20-Service-Inquiry-Payment-Boundary-Evidence.md)

## Impact on the 30-day sprint

| Sprint dependency             | What Deliverable 2 contributes                                                                                                                                                                                                                                                           |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deliverable 1 and Milestone 2 | Connects public discovery to a private discussion. A freelancer can respond even if the client leaves the listing immediately. Both participants can return after unpublication.                                                                                                         |
| Deliverable 3 and Milestone 3 | Supplies a stable inquiry ID, listing and verified participant IDs for custom proposals and revisions. The next implementation must record the accepted version explicitly and handle the reserved offer states. A closed inquiry cannot start a new negotiation through request replay. |
| Deliverable 4 and Milestone 4 | Keeps negotiation separate from payment. Funding must reference the accepted offer version. The escrow must bind its hash and deadlines, support work and payment outcomes, and reconcile confirmed Soroban results.                                                                     |
| Reviewer evidence             | Provides local authorization, isolation and payment-boundary checks for the Week 2 handoff. The five complete Testnet demonstrations, funding and release references, deadline refund and review-timeout claim remain full-sprint targets.                                               |

## Verification at the reviewed head

The following checks passed locally on 26 December 2026. Focused runs are subsets of the full suites. The full counts cover the entire application.

| Run                                | Result                     | Coverage                                                                                             |
| ---------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------- |
| `pnpm --filter @repo/backend test` | 679 passed across 39 files | Convex backend, including inquiry and existing work paths                                            |
| `pnpm --filter web test`           | 931 passed across 96 files | Web application, including the integrated C18 and C19 suites                                         |
| Focused backend run below          | 57 passed across 8 files   | Private detail, chat, provisioning, closure, request authorization, isolation and payment boundaries |
| Focused web run below              | 17 passed across 2 files   | Both entry paths, text, retries, closure, account changes and unrelated access                       |

```sh
pnpm --filter @repo/backend exec vitest run \
  tests/service-listings/c05.private-inquiry-detail.test.ts \
  tests/service-listings/c06.private-inquiry-chat.test.ts \
  tests/service-listings/c10.inquiry-provisioning.test.ts \
  tests/service-listings/c12.close-service-inquiry.test.ts \
  tests/service-listings/c15.inquiries.test.ts \
  tests/service-listings/c15.inquiry-authorization-lifecycle.test.ts \
  tests/conversations/c17.private-inquiry-isolation.test.ts \
  tests/service-listings/c20.payment-boundary.test.ts

pnpm --filter web exec vitest run \
  features/services/components/service-inquiry-discussion.test.tsx \
  features/services/components/service-inquiry-entry.test.tsx
```

The backend uses `convex-test` with signed-session fixtures. Competing requests converge in the local harness, which serializes top-level mutations. The web tests mount the real components with simulated wallet identity, session transport and Convex responses. These runs establish local application behavior. They leave live wallet possession, deployed concurrency and Testnet execution unverified.

C20 swaps the external-wallet and passkey assignments between client and freelancer. It compares the full escrow and transaction tables with their initial snapshots after each phase, including denied writes, closure, replay and unpublication. The fixture contains a funded escrow and a successful funding record. Both records retain their original values throughout. The earlier C20 report recorded 900 web tests before the final two suites landed. The integrated head includes the C16 close control and the C18 and C19 web tests.

[Authorization tests](../../../packages/backend/tests/service-listings/c15.inquiry-authorization-lifecycle.test.ts) · [Isolation tests](../../../packages/backend/tests/conversations/c17.private-inquiry-isolation.test.ts) · [Payment regression](../../../packages/backend/tests/service-listings/c20.payment-boundary.test.ts) · [Discussion tests](../../../apps/web/features/services/components/service-inquiry-discussion.test.tsx) · [Entry tests](../../../apps/web/features/services/components/service-inquiry-entry.test.tsx)

### Reviewer walkthrough for SOW section 6.1

Use three synthetic accounts and a published test listing. Capture the following steps in screenshots or a short recording, keeping session data out of the evidence.

1. As the onboarded client, select **Request this service** and follow **Open private discussion**. Send a scope question. Repeat the request and confirm the same history.
2. As the freelancer, open **Messages → Clients** and follow **Service inquiry**. Verify the listing title and freelancer role, then reply. Confirm the client sees the reply.
3. As a third verified account, open the same link. Expect **Discussion Unavailable** and no corresponding inbox row. Pair this view with the backend authorization results for denied reads and writes.
4. Unpublish the listing and confirm both participants can still reach the thread. Close it as one participant. Show the retained messages and disabled composer for both accounts.

The participant captures and third-account walkthrough remain outstanding for this review. The local results and linked merges supply the repository and automated evidence.

## Commit ledger

The step numbers follow the Deliverable 2 plan. The commit links identify the work and the pull request links identify its integration. Some changes passed through a role branch before reaching the Week 2 branch.

| Step | Commit                                                                                                      | Role                    | Contribution                                                                             | PRs                                                                                                                               |
| ---- | ----------------------------------------------------------------------------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| C01  | [`f202bb1`](https://github.com/Highrable/Highrable-Stellar/commit/f202bb1be56b33c6b47e7b0f1acb769869c81bef) | Backend                 | Extend inquiry status and chat parent validation. Preserve existing open records.        | [#270](https://github.com/Highrable/Highrable-Stellar/pull/270)                                                                   |
| C02  | [`ee54016`](https://github.com/Highrable/Highrable-Stellar/commit/ee54016ea10aac5d4527523a0bf7d05ac3d02400) | Frontend 1              | Add the route formatter and gate the discussion link on a saved inquiry.                 | [#272](https://github.com/Highrable/Highrable-Stellar/pull/272)                                                                   |
| C03  | [`0a4fea0`](https://github.com/Highrable/Highrable-Stellar/commit/0a4fea03ad8bb42001c5bccd488c2e12c063e5e3) | Frontend 2              | Build the private view and its loading, unavailable, empty and retry states.             | [#269](https://github.com/Highrable/Highrable-Stellar/pull/269)                                                                   |
| C04  | [`b442f48`](https://github.com/Highrable/Highrable-Stellar/commit/b442f480dfd8ffc387184dc5d51268819145ddb6) | Smart Contract Engineer | Seed a funded job and verify mixed-wallet role attribution in existing work chat.        | [#271](https://github.com/Highrable/Highrable-Stellar/pull/271)                                                                   |
| C05  | [`76d5377`](https://github.com/Highrable/Highrable-Stellar/commit/76d5377938dbe4f8ca7828e289131d82d492f087) | Backend                 | Add signed inquiry detail, participant lookup and typed client exports.                  | [#279](https://github.com/Highrable/Highrable-Stellar/pull/279)                                                                   |
| C06  | [`d4da2c6`](https://github.com/Highrable/Highrable-Stellar/commit/d4da2c611663937c5d296b19020c1a84912ba71e) | Backend                 | Resolve inquiry parents, verify chat access and enforce text-only discussion.            | [#279](https://github.com/Highrable/Highrable-Stellar/pull/279)                                                                   |
| C07  | [`291335f`](https://github.com/Highrable/Highrable-Stellar/commit/291335f381458d3db5cd99e56489f482567b0e4c) | Frontend 1              | Label and classify inquiries in the Clients inbox.                                       | [#278](https://github.com/Highrable/Highrable-Stellar/pull/278)                                                                   |
| C08  | [`fd3aec5`](https://github.com/Highrable/Highrable-Stellar/commit/fd3aec5e7b9f3e4790fdd9a380a59137e2b86ada) | Backend                 | Provision the thread and memberships within the service request.                         | [#287](https://github.com/Highrable/Highrable-Stellar/pull/287) · [#285](https://github.com/Highrable/Highrable-Stellar/pull/285) |
| C09  | [`08e34cf`](https://github.com/Highrable/Highrable-Stellar/commit/08e34cf702e1ba80dded7cf81cb31659cfb30bbc) | Frontend 2              | Verify direct links, scope the page to the current account and normalize analytics.      | [#286](https://github.com/Highrable/Highrable-Stellar/pull/286)                                                                   |
| C10  | [`3952854`](https://github.com/Highrable/Highrable-Stellar/commit/395285422aac5fd07a5970388d74fd8415fd5bf5) | Smart Contract Engineer | Test replay, competing opens, rollback and unpublish/republish behavior.                 | [#289](https://github.com/Highrable/Highrable-Stellar/pull/289)                                                                   |
| C11  | [`9435f05`](https://github.com/Highrable/Highrable-Stellar/commit/9435f05a06838433dafbb33743905e55fe6c7672) | Frontend 1              | Connect the request confirmation to the saved inquiry route.                             | [#288](https://github.com/Highrable/Highrable-Stellar/pull/288)                                                                   |
| C12  | [`692d158`](https://github.com/Highrable/Highrable-Stellar/commit/692d158e017ad4da300991745cfcb8c1edd40c15) | Backend                 | Close the inquiry and lock its conversation in one mutation.                             | [#297](https://github.com/Highrable/Highrable-Stellar/pull/297)                                                                   |
| C13  | [`c666c3d`](https://github.com/Highrable/Highrable-Stellar/commit/c666c3d499c56a69ac58fcc231aec09f113a60a9) | Frontend 2              | Mount the shared text-only thread with replies, history and retry.                       | [#286](https://github.com/Highrable/Highrable-Stellar/pull/286)                                                                   |
| C14  | [`ca6f190`](https://github.com/Highrable/Highrable-Stellar/commit/ca6f19061b14730dead9dc22f74a0b4c895cedc2) | Frontend 1              | Link both signed inboxes to the private route and reset state on account changes.        | [#295](https://github.com/Highrable/Highrable-Stellar/pull/295)                                                                   |
| C15  | [`39c3af6`](https://github.com/Highrable/Highrable-Stellar/commit/39c3af641127d776aadf43531bd0bab0c20c0534) | Backend                 | Exercise signed access, invalid transitions and lifecycle isolation.                     | [#303](https://github.com/Highrable/Highrable-Stellar/pull/303)                                                                   |
| C16  | [`0b2a990`](https://github.com/Highrable/Highrable-Stellar/commit/0b2a990fab433b8568ab0116124e2b7ba3b0669f) | Frontend 2              | Confirm closure, handle retries and show read-only history.                              | [#311](https://github.com/Highrable/Highrable-Stellar/pull/311) · [#313](https://github.com/Highrable/Highrable-Stellar/pull/313) |
| C17  | [`33648af`](https://github.com/Highrable/Highrable-Stellar/commit/33648af7a9a02616ab5bad07ae1401b0681d2e33) | Smart Contract Engineer | Test unrelated access, cross-thread isolation and attachment denial.                     | [#304](https://github.com/Highrable/Highrable-Stellar/pull/304)                                                                   |
| C18  | [`7a93e45`](https://github.com/Highrable/Highrable-Stellar/commit/7a93e45aecd72034646a7caee6caa19ba64aab57) | Frontend 2              | Exercise discussion, closure and account switching through the web components.           | [#311](https://github.com/Highrable/Highrable-Stellar/pull/311) · [#313](https://github.com/Highrable/Highrable-Stellar/pull/313) |
| C19  | [`0b8420c`](https://github.com/Highrable/Highrable-Stellar/commit/0b8420ca03856365f8647136a4cd465b09ea75cc) | Frontend 1              | Follow both entry paths to the same discussion and test recovery.                        | [#311](https://github.com/Highrable/Highrable-Stellar/pull/311) · [#313](https://github.com/Highrable/Highrable-Stellar/pull/313) |
| C20  | [`50ce02b`](https://github.com/Highrable/Highrable-Stellar/commit/50ce02b666050fba105ff9cccba2389a817fcc5c) | Smart Contract Engineer | Compare payment snapshots throughout the two mixed-wallet scenarios and record evidence. | [#312](https://github.com/Highrable/Highrable-Stellar/pull/312)                                                                   |

The Smart Contract Engineer contributed fixtures and boundary tests in C04, C10, C17 and C20. The remaining two single-parent commits are the plan and macOS metadata in [`4240b2d`](https://github.com/Highrable/Highrable-Stellar/commit/4240b2d9e76d8651797b19f8fe23539e9320a0d2) and the generated Convex type refresh in [`a55d766`](https://github.com/Highrable/Highrable-Stellar/commit/a55d766fa4d07b725a9ec60fa8652abf4c74382e).

### Merge history

The 50 pull request merges below are grouped by integration path. Each number is followed by its merge commit. The eight other merges are listed separately. Merge counts include branch synchronization.

| Integration path             | Pull requests and merge commits                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Role and cross-branch PRs    | #269 `7a15157`, #270 `7f36c58`, #271 `5e4c4e0`, #272 `ecbc9b1`, #278 `8933b57`, #279 `6f0f038`, #285 `d78193e`, #286 `6fc970d`, #287 `c7e045c`, #288 `367e6c8`, #289 `0e4adfa`, #295 `e35cafe`, #296 `757a69b`, #297 `33a9f54`, #303 `018d2e5`, #304 `d189af5`, #305 `93b37cb`, #311 `a851a0c`, #312 `322ff8a`                                                                 |
| Frontend into Week 2         | #273 `b38d5f7`, #280 `0574e1c`, #290 `8eaac0c`, #298 `3004c12`, #306 `8d78a72`, #313 `9eca051`                                                                                                                                                                                                                                                                                 |
| Week 2 into working branches | #265 `dea7ae7`, #266 `cd87b31`, #267 `1b68d38`, #268 `c47c3b2`, #274 `9323198`, #275 `e6a35bf`, #276 `eb83ebe`, #277 `ebe0bcc`, #281 `a16020b`, #282 `51cd67c`, #283 `bdb5f35`, #284 `b7d4d3c`, #291 `79b5b1f`, #292 `66867ce`, #293 `5ecd577`, #294 `d0de426`, #299 `5ea56e5`, #300 `c92e994`, #301 `db52b15`, #302 `828c48d`, #307 `d7eec7f`, #309 `3c4eda9`, #310 `e42f356` |
| Earlier branch history       | #154 `dbcac7f`, #256 `5f89529`                                                                                                                                                                                                                                                                                                                                                 |

The eight branch merges are `703cc87`, `446a0b1`, `bbc0e0a`, `4e1c5b3`, `729c143`, `a738043`, `29a53b4`, `63f895f`. Combined merge diffs show overlapping edits to the vault’s current state, testing, changelog, collaboration and feature notes.

Two older merges enter the inclusive history through side branches. #256 brings in Week 1 discovery work. #154 enters through #305 and includes earlier registry, onboarding and transaction work. Those changes were already present in the baseline tree. #305 adds no net change against its first parent. The final frontend merge, #313, brings the close UI and both integrated web suites into Week 2.

```sh
git log --reverse --topo-order --oneline 4240b2d9e76d8651797b19f8fe23539e9320a0d2^..9eca051
git diff --stat 26798e3..9eca051
```
