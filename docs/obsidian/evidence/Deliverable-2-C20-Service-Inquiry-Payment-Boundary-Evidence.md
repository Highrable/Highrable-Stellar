---
type: evidence
area: services
status: current
last_updated: 2026-12-23
source_of_truth: repository
---

# Deliverable 2 C20 — Service Inquiry and Payment Boundary Evidence

## Scope

The C20 connected Convex regression now covers listing publication, public browse/search/detail, inquiry request and replay, private discussion from both participant roles, unrelated-account denial, closure, and unpublication. Two cases reverse the external-wallet and passkey wallet assignments between client and freelancer.

## Regression evidence

`packages/backend/tests/service-listings/c20.payment-boundary.test.ts` uses the composed Convex schema, generated public API references, deterministic signed-session fixtures, and the existing funded-job fixture. Each scenario begins with one funded escrow and its successful funding transaction, then snapshots the complete escrow and transaction tables before creating a service listing.

The test verifies that the client request creates one open inquiry and a canonical conversation immediately visible to both participants. The client message and freelancer reply preserve their stored wallet types and role attribution, and the reply points to the client message. The inquiry remains open after both messages. Both participants read the same history.

A repeated request preserves the inquiry ID, conversation ID, memberships, messages, and read records. A third signed account receives no inquiry detail, parent lookup, inbox entry, unread count, or message history. Its send, read, delete, and close attempts fail without changing inquiry or chat records.

The freelancer closes the inquiry. The same inquiry becomes closed and the canonical conversation locks. Both participants retain the two-message history. New sends and sender-owned deletes fail. Repeated close and request operations preserve the closed inquiry, thread, memberships, messages, and reads. Unpublishing removes public listing visibility and blocks new requests while participants retain access to the closed conversation.

Complete escrow and transaction snapshots are compared with `toStrictEqual` after every workflow phase, including request replay, messages, denied access, closure, closed-state replay, and unpublication. The funded fixture record and successful funding transaction remain byte-for-byte unchanged in the Convex documents.

## Validation

| Command                                                                      | Result                                         |
| ---------------------------------------------------------------------------- | ---------------------------------------------- |
| Focused C10, C12, C17, and C20 backend regressions                           | Pass — 20 tests across 4 files                 |
| `pnpm --filter @repo/backend test`                                           | Pass — 679 tests across 39 files               |
| `pnpm --filter web test`                                                     | Pass — 900 tests across 94 files               |
| `pnpm --filter @repo/backend lint:check`                                     | Pass                                           |
| `pnpm --filter @repo/backend typecheck`                                      | Pass                                           |
| `pnpm --filter @repo/convex-client typecheck`                                | Pass                                           |
| `pnpm --filter web lint:check`                                               | Pass with existing warnings in unrelated files |
| `pnpm --filter web typecheck`                                                | Pass                                           |
| `pnpm --filter web exec next build --webpack` with isolated CI configuration | Pass                                           |
| `oxfmt --check` on the C20 test and `git diff --check`                       | Pass                                           |

The package's default `next build` selects Turbopack in this environment. Its first attempt stopped because the sandbox denied Turbopack's local port bind. The same isolated production build completed with Next.js's webpack builder.

## Evidence limits and reviewer walkthrough

This is local in-memory Convex evidence for application behavior, signed-session fixture paths, and unchanged stored payment records. It does not prove wallet possession, deployed Convex behavior, Stellar RPC behavior, transaction signing or submission, deployed contract behavior, or Testnet payment results. The fixture's funded escrow and transaction are synthetic records.

The automated C20 report is separate from the reviewer browser walkthrough. The C16 close control is absent in this checkout, so a browser capture of participant closure remains pending. The reviewer walkthrough also needs synthetic client/freelancer sessions and a third verified account, with no session data in screenshots or logs.
