---
type: module
area: collaboration
status: current
last_updated: 2026-12-23
source_of_truth: repository
---

# Collaboration

## Purpose

Provide parent-linked conversations, messages, read tracking, attachments, protected previews/download policy, and access audit logs around work, delivery workflows, and private service inquiries.

## Current Status

Implemented in Convex and used by marketplace, submission, dispute, cancellation, agreement, and service inquiry surfaces. Service inquiries resolve one thread from the saved inquiry ID for either stored participant, including after a listing is unpublished. Those threads accept text and same-thread replies and reject attachment association. Attachment protection is a policy/deterrence layer; it is not a guarantee against screenshots or client-side capture.

C12 adds `closeServiceInquiry`, which changes an `open` inquiry to `closed` and locks its verified canonical thread atomically. Either stored participant can close after unpublication. Closed history, inbox access, membership and read tracking remain available; inquiry-status and conversation-lock checks reject sends and sender-owned message deletion. A repeated close on a closed, locked inquiry is write-free. Closing a legacy inquiry with no thread does not provision one; later participant open or published-listing request replay creates/reuses a locked thread.

The `/messages` inbox presents the conversation list and active conversation in separate rounded panels. Its list panel contains the Messages heading, new-conversation action, General/Clients category controls, and a local search that matches the displayed conversation name and last-message preview. The new-conversation action retains registered-person search and group creation. On narrow screens, the list and active conversation use a single-panel flow with a back action. List avatars and timestamps come from available participant profile and conversation data; no presence, call, video, or read-receipt controls are shown.

Deliverable 2 C07 labels `service_inquiry` conversations in the Clients tab with a visible "Service inquiry" chip (part of the row's accessible name), a `title || "Service inquiry"` fallback name, and search matching on the label. Inquiry rows never open the inline `ConversationPane`, and a stale selection cannot mount one. Since C14, every inquiry row links to `getServiceInquiryHref(parentId)`; the flag and the static "opens soon" row are gone. The `parentId` comes only from `getConversationsForCurrentWallet` fetched with the current session token, and the inquiry route re-verifies access through the signed C05 action. C14 also scopes the inbox to one wallet + session token: `MessagesContent` is a gate that bumps a generation on any wallet change, session expiry or token replacement and remounts `MessagesInbox`, discarding previews, selection, search, the new-conversation panel, the open pane and its draft. Re-entry after refresh uses C09 direct-link verification; re-entry after unpublish relies on the backend inbox filter, which requires the listing row to exist but not to be published (C10). The label is not authorization: C06 enforces inquiry membership on inbox and thread reads. Job and other work rows, the General tab and the pane are unchanged.

C13 mounts the shared thread inline at `/marketplace/services/inquiries/[inquiryId]` after the C05 participant check.
It waits for the signed parent lookup before provisioning a missing thread for an older inquiry.
Participants can load older messages in pages of 50, reply and send text with Enter. Shift+Enter inserts a line break.
Inquiry messages omit attachment controls and send an empty attachment ID array. A failed send preserves the draft for retry.

C16 adds the close UI. An `open` inquiry shows a "Close discussion" button beside its status badge (`service-inquiry-close-action.tsx`), and the button opens a danger `ConfirmDialog` that says history is kept, sending and deleting stop, and the close can't be undone. The page calls `closeServiceInquiry({ inquiryId, sessionToken })` and changes the badge to Closed only from the confirmed result. There is no optimistic update. While the call is pending, the confirm button shows "Closing…" and a second confirm is ignored. A failure keeps the dialog open with a generic alert, so the confirm button becomes the retry, and status and history are unchanged. The action is hidden for `offer_sent`, `accepted` and `closed`. After close, focus moves to the page heading. The page passes `readOnly` to `ConversationThread` from the confirmed status. The thread also becomes read-only reactively when its lookup reports `locked` or `archived`, which covers the other participant's view and legacy threadless inquiries. A read-only inquiry thread keeps its history, pagination and read tracking. It shows "This discussion is closed…", disables the composer, drops any pending reply target and hides Reply/Delete on every bubble. Hiding actions is inquiry-only, because the backend blocks deletion only for closed inquiries. Locked or archived work chats keep their existing behavior.

Embedded work threads use the same bubble, date-divider, avatar, and compact-composer visual language within their narrower sheet. Inbox and work threads retain participant-scoped access, read tracking, pagination, replies, deletion, and attachments; locked or archived conversations show a read-only notice and disable composing.

## Primary Locations

- `packages/backend/convex/conversations/`
- `packages/backend/convex/attachments/`
- `apps/web/features/chat/`, `attachments/`
- `packages/ui/src/components/ui-customs/rich-text-*`

## Responsibilities

- Create/find conversations by parent (`job`, `milestone`, `escrow`, `work_submission`, `dispute`, `service_inquiry`, or direct).
- Send user/system/event messages and maintain read/unread snapshots.
- Upload Convex storage files or create external links.
- Evaluate visibility, viewer roles, preview/download permissions, protection settings, and access logs.

## Main Entry Points

Convex conversation queries/mutations include `getOrCreateConversationForParent`, `sendMessage`, `markConversationRead`, and message/participant queries. Attachment functions include upload URL generation, save/create external attachment, attach/soft-delete, protection updates, protected preview logging, download attempts, and access logging.

## Data Model

`conversations` points to parent IDs and participant wallets. `messages` stores body, sender role/type, event type/payload, and attachment IDs. `conversationReads` stores per-wallet read state. `attachments` stores storage/external URL, parent, visibility, status, protection mode, allowed viewer roles, and timestamps. `attachmentAccessLogs` stores action/result/reason metadata.

## External Dependencies

Convex file storage, external URLs, browser viewer, and optional notification/email side effects.

## Internal Dependencies

Jobs, escrow, proof, disputes, cancellations, agreements, deadlines, and users.

## Important Flows

```text
parent context → conversation → message + attachment IDs
viewer request → policy check → preview/download decision → access log
workflow mutation → system message + notification + timeline event
```

## Common Change Locations

Use attachment helpers for policy/role rules and conversation helpers for participant membership. Keep storage IDs and external URLs distinct. Update schema validators when adding an event type.

Inquiry chat reuses the signed conversation session and the stored `serviceInquiries.clientId` / `freelancerId` user IDs. ID-based reads and writes also verify that the conversation is the canonical `by_parent` row and that its wallets match those users. Inbox and unread results filter unavailable inquiry rows before projecting profiles or previews. The shared parent attachment guard rejects uploads, external links, and existing files when their target message belongs to an inquiry. Inquiry parents remain outside the internal system-message API.

Sprint 2 Deliverable 2 C08 provisions or reuses the canonical inquiry conversation and both membership rows inside the same `requestServiceListing` mutation that creates or reuses the inquiry. Both participants see the empty thread in their inbox immediately after a successful request. Replays preserve the inquiry, conversation, and participant IDs. A failed thread resolution rolls back inquiry creation.

The close mutation does not modify message, membership or read rows and does not touch escrow or transaction records. No schema field or index changed for C12.

## Risks / Gotchas

- `metadata` fields use `v.any()` in several tables; validate untrusted structured values in helpers.
- Protected previews/logs improve auditability but do not establish cryptographic privacy.
- Parent IDs are polymorphic strings; preserve `parentType` when querying or mutating.

## Related Notes

[[modules/Work Submissions and Proof]], [[modules/Disputes and Cancellations]], [[modules/Deadlines and Notifications]]
