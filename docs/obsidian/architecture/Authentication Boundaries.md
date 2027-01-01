---
type: architecture
area: security
status: current
last_updated: 2026-12-29
source_of_truth: repository
---

# Authentication Boundaries

## Stellar challenge/verify

The web app exposes:

- `POST /api/auth/stellar/challenge`: validates a `G...` address, creates a nonce/message with domain/network/expiry, and sets a signed challenge cookie.
- `POST /api/auth/stellar/verify`: validates the challenge cookie and message, verifies the Ed25519 Stellar signed message, consumes the nonce, and sets a signed HTTP-only session cookie.

`apps/web/core/wallet/server/auth-store.ts` uses HMAC-signed payloads. Challenges live for five minutes; sessions live for 24 hours. Production requires `WALLET_SESSION_SECRET`; development has a fallback warning.

`apps/web/core/wallet/server/signature.ts` decodes Stellar public keys and accepts the Freighter-style prefixed hash or raw message verification path.

## Velo Gas Station handoff

The Testnet-only Velo routes require the signed HTTP-only session cookie and use its verified `sub` wallet as the transaction source. They additionally require an existing wallet-owned Convex transaction row keyed by the client operation ID. The browser may send the wallet-signed inner XDR only to the submit route; the server validates it and keeps the Velo key, deployment URL, and recovery calls server-side. The status route accepts only the stored request/inner-hash identity.

## Admin boundary

Admin Next routes call `requireAdminRequestContext`:

1. Read the signed session cookie.
2. Verify its signature and expiry.
3. Normalize and use the verified session subject as the acting wallet.
4. Pass `HIGHRABLE_ADMIN_CONVEX_SECRET` to server-only Convex admin functions.

Convex admin functions independently check the shared secret and then enforce owner-only or active dispute-admin capability, network/contract scope, case assignment, and participant conflicts. `HIGHRABLE_ADMIN_WALLET_ADDRESS` identifies the platform owner. Additional wallets are authorized through the scoped `disputeAdmins` table after a verified contract grant; `users.role` does not grant access.

`GET /api/admin/session` returns the verified normalized wallet and `isOwner`/`isDisputeAdmin` capabilities with caching disabled. The browser parses the response as unknown and requires the existing Stellar public-key schema plus strict booleans; additive response fields remain compatible, while malformed successful responses become a generic, non-payload-bearing client error. The dispute queue/detail and owner-only pages use the shared runtime gate. Protected content is not mounted before verification, and TanStack queries are scoped by the verified wallet with cancellation and cache cleanup on disconnect, wallet change, or API 401/403, including owner queue membership reads. Session and protected reads retry only network/5xx failures, at most twice; invalid session responses require a manual access-check retry. Admin sign-in remains external-wallet-only; passkey admin authentication is not supported.

Membership grants become active only after the saved contract transaction succeeds and current membership is verified. Revocation blocks app access immediately and remains incomplete until the owner-signed contract change is reconciled. Settlement recovery verifies a persisted transaction hash and its exact contract invocation server-side; recovery does not submit another transaction.

The admin sidebar shares the wallet- and session-expiry-scoped query in `features/admin/lib/admin-session-query.ts` with the protected page gate. It shows Overview and Admins only when the session verifies the connected external wallet as owner. The server route and Convex functions enforce access independently.

## Shared account session

The app providers hold one in-memory verified social token for onboarding, Messages, Newsfeed and its public profiles, and the existing professional activity and work chat scopes. Navigation between scopes reuses the active wallet's 15-minute token. Only mounted scopes request or consume it.

After successful WebAuthn verification, a signed HTTP-only browser cookie permits token renewal after expiry or a full page load. The cookie has a fixed 24-hour lifetime, matching the external-wallet session duration. It is scoped to the session endpoint and bound to the origin, Stellar network, RP ID, smart account and exact on-chain signer. Renewal rechecks the configured account artifact, active rule, verifier and credential before issuing another short-lived token. Disconnect or local passkey reset requests cookie deletion. A wallet or credential change immediately clears the in-memory token and cannot use the cookie to open a different account.

External wallet connection requests the existing Stellar sign-in signature before publishing the connected account. Subsequent Newsfeed and Messages visits silently exchange the signed HTTP-only wallet cookie for the shared social token. Passkey reconnect uses a server-issued WebAuthn challenge for credential discovery. When the credential maps to multiple accounts, the app exchanges the same assertion after the user selects an account. New passkey creation requests a credential-bound assertion during setup after deployment. Both flows establish the browser session before publishing the connected account. A connection restored without a verified cookie, an expired login, or a declined proof may still require explicit **Verify wallet** or **Verify passkey** recovery.

Public Newsfeed profile routes share the feed's onboarding exemption. A connected wallet can browse both while marketplace onboarding is loading or incomplete. Social writes still require the verified social session.

The passkey branch of `POST /api/newsfeed/session` requires the request origin to match the configured RP ID or one of its subdomains and verifies the assertion against that RP ID and exact origin. It checks the on-chain executable against `NEXT_PUBLIC_SMART_ACCOUNT_WASM_HASH` before reading the default context rule. Verification requires a policy-free rule with one external signer, the configured WebAuthn verifier, and an unexpired signer. The signed challenge is scoped to the origin, network and RP ID. A challenge for an already known account is also bound to that address. Discovery challenges defer account selection until the assertion is submitted, and the server verifies possession against the selected account’s active signer before atomically consuming the one-time challenge nonce.

## Service listing owner reads and mutations

`api.service_listings.listOwnedListings` and `getOwnedListingForEdit` are read-only public actions. Each action verifies the signed wallet or passkey social session token and returns one generic `FORBIDDEN` error for absent, invalid, expired, or unresolvable sessions. It passes only the verified subject to an internal query, which resolves the existing user through `users.by_walletAddress` before reading listings. The list uses `serviceListings.by_ownerId` in descending creation order with a positive integer page size capped at 50; edit detail returns `null` for both missing and other-owned IDs. Token expiry is checked in the action on every call.

The public mutations use the same signed server token and resolve its subject to an existing user with `users.by_walletAddress` inside the write transaction. Draft creation requires `users.onboardingCompletedAt` and returns `BAD_REQUEST` for incomplete onboarding. Edit verifies the token, validates submitted text, then resolves the user and checks the stored `ownerId`. Edit patches only title, description, category, and `updatedAt`.

`publishOwnedServiceListing` and `unpublishOwnedServiceListing` check the token, user, and stored owner on every call before looking at listing status. Missing, invalid, expired, and unresolvable sessions share the `FORBIDDEN` result. Edit and both publication mutations return the same `NOT_FOUND` response for missing and other-owned IDs. The stored owner can edit, publish, and unpublish regardless of onboarding status, profile role, or dashboard mode.

`api.service_inquiries.getServiceInquiryDetail({ inquiryId, sessionToken })` verifies the signed wallet or passkey session in a public action, then passes only the verified wallet to an internal query. The query resolves an existing user through `users.by_walletAddress`, normalizes the string ID against `serviceInquiries`, and checks stored `clientId`/`freelancerId` membership before reading the linked listing. Both participants retain access when the listing is unpublished. Malformed, wrong-table, missing, deleted, unrelated, or missing-listing cases return `null`; missing, invalid, expired, or unresolvable sessions share the generic `FORBIDDEN` result. The result is exactly `{ role, status, listingTitle }`, with `listingTitle` read from the current linked listing. This read does not create inquiry or conversation records.

`api.service_inquiries.getServiceInquiryOffer({ inquiryId, sessionToken })` follows the same verified-session, indexed stored-user lookup, and inquiry-participant check in a single internal query. It returns `null` for malformed, wrong-table, missing, deleted, unrelated, or missing-listing inquiries; missing, invalid, expired, and unresolvable sessions use the generic `FORBIDDEN` result. An authorized inquiry without an offer returns `{ status, offer: null }`. Otherwise the response includes the offer ID, current version, optional accepted version, and version rows in ascending numeric order. Each row exposes exact stored terms, proposer ID/time, and optional decision status/actor/time; proposal and decision operation IDs and Convex storage metadata stay internal. Both participants retain access after listing unpublication and inquiry closure. A missing current-version row surfaces as a read error. The action is read-only and performs no migration or Stellar operation.

`api.service_inquiries.proposeServiceInquiryOffer({ inquiryId, sessionToken, operationId, expectedVersion?, terms })` verifies the signed wallet or passkey session, resolves its subject to a stored user, checks the stored freelancer, and verifies the linked listing before reading offer or retry state. Only the inquiry's stored freelancer may propose; the stored client receives `FORBIDDEN`, unrelated or unavailable inquiry IDs receive `NOT_FOUND`, and a missing linked listing receives `NOT_FOUND`. Existing private inquiries remain eligible after unpublication. A first proposal omits `expectedVersion`, requires `open` and no offer, then atomically inserts offer/version 1 and changes the inquiry to `offer_sent`. Existing offers require a positive safe-integer `expectedVersion` equal to `currentVersion`; a pending version can be revised in `offer_sent`, and an open inquiry can be reproposed after its current version is declined. Each accepted write appends a version under the same offer and advances the pointer atomically. Historical retries are looked up by `(offerId, proposalOperationId)` and return the saved receipt when stored proposer, normalized terms, and original expected version match; retry lookup precedes current-state and terms validation. Reusing an operation ID with a changed payload, or sending stale/missing expected versions for a fresh proposal, returns `CONFLICT`. Fresh writes to accepted or closed inquiries return `BAD_REQUEST`. New versions use C06's exact amount and term validation. Proposals write no chat, escrow, or transaction records.

`api.service_inquiries.decideServiceInquiryOffer({ inquiryId, offerId, sessionToken, operationId, expectedVersion, decision })` verifies the signed wallet or passkey session and resolves it to the stored inquiry participant. It checks the linked listing and supplied offer's inquiry association before checking the client role or looking for a retry. Only the stored client can decide; invalid or expired sessions and the stored freelancer receive `FORBIDDEN`, while malformed, unavailable, unrelated, missing-listing, and cross-inquiry targets receive `NOT_FOUND`. An unpublished but existing listing remains eligible. The operation ID is trimmed and must be nonblank; the version must be a positive safe integer. Retries use `(offerId, decision.operationId)` and return the original receipt without writes when the client, version, and decision match, even after a newer version or inquiry closure. Changed payloads and stale fresh decisions return `CONFLICT`. A fresh decision requires the pending current version on an `offer_sent` inquiry. Acceptance stores the verified client ID and server time, sets `acceptedVersion`, and moves the inquiry to `accepted`; decline stores the same decision audit fields and moves it to `open`. The mutation changes only the inquiry, offer, and selected version, leaving conversation and payment records untouched.

`api.service_inquiries.closeServiceInquiry({ inquiryId, sessionToken })` verifies the signed wallet or passkey token and resolves its subject to a stored user in the Convex mutation. It normalizes the string ID and authorizes only the stored client or freelancer. Malformed, missing and unrelated inquiry IDs share `NOT_FOUND`; invalid, expired or unresolvable sessions return `FORBIDDEN`; `offer_sent` and `accepted` return `BAD_REQUEST`. For `open → closed`, it validates the canonical thread against both stored participant associations before locking it in the same transaction. It allows closure after unpublication and returns `{ inquiryId, status: "closed" }`. An already closed and locked replay returns without writes. A threadless legacy inquiry closes without creating chat records.

### Accepted terms check for service escrow

C15's internal query checks the stored relationships among the inquiry, listing owner, participants, offer, proposal, and acceptance. Deliverable 4 must authenticate the caller independently and derive participant IDs from the authorized payment context. The Convex payment mutation must call `ctx.runQuery(internal.service_inquiries.queries.requireAcceptedServiceOfferVersion, args)` before writing payment records, so the guard and payment writes use the same Convex transaction. [Convex internal functions](https://docs.convex.dev/functions/internal-functions) · [Convex mutation context](https://docs.convex.dev/api/interfaces/server.GenericMutationCtx#runquery)

## Private service inquiry chat

`api.conversations.getConversationByParent` and `getOrCreateConversationForParent` accept `service_inquiry` with the saved inquiry ID and the existing signed conversation session. The mutation resolves the inquiry's client and freelancer from stored user IDs, derives their wallets and wallet types from those records, and creates the conversation plus both participant rows in one Convex mutation transaction. The listing title supplies the new conversation title; caller title and metadata are ignored for this parent. Repeated opens by either participant return the same thread, including after unpublishing.

Conversation-ID reads and writes verify inquiry membership and the canonical `conversations.by_parent` association, then check the stored participant wallets. Unavailable parent lookups return `null`; unavailable ID-based operations return the generic conversation-not-found error. Inbox and unread results filter invalid inquiry rows before loading profile or preview projections. Message history and pagination omit messages with mismatched inquiry parent metadata; replies and read cursors must reference the same inquiry thread. Message deletion remains sender-only. Inquiry messages reject attachments, and the shared attachment parent guard blocks uploaded files, external links, and existing files from association with inquiry messages. Internal `sendSystemMessage` keeps its parent validator without `service_inquiry`.

After C12, inquiry send and delete mutations also read the stored inquiry status after participant authorization. `closed` blocks both operations even if a stale conversation document is active. Conversation history, inbox projections and read tracking remain authorized for both participants on a closed thread. The inquiry's shared provisioning path creates or repairs its thread as locked when the stored status is `closed`.

C08 provisions the conversation and both membership rows within the listing request. The local Convex harness verifies signed session tokens and stored participant IDs. Live deployment and wallet-signature integration require separate evidence.

## Public service listing discovery

`api.service_listings.listPublishedListings` is a guest-accessible, read-only query and does not require a session. It reads only rows whose status is `published`, using the publication-time browse indexes or the title search index, with an optional category filter. Search text is trimmed; blank search uses browse order. Results expose only `_id`, `title`, `category`, and optional `publishedAt`, with Convex pagination metadata. Owner IDs and descriptions remain outside this discovery response.

`api.service_listings.getPublishedListing` is also a guest-accessible read-only query. Its string route ID is normalized against `serviceListings` before lookup; malformed, wrong-table, missing, draft, and unpublished IDs return `null`. It checks publication before resolving the owner and returns only `_id`, `title`, `description`, `category`, and `freelancer: { displayName, avatarUrl? }`. `displayName` uses the professional `users.name` or `Highrable participant`; `avatarUrl` is resolved through the existing storage-aware helper. The return validator constrains this public detail payload. C14 owns the frontend detail route.

`api.service_listings.requestServiceListing({ sessionToken, listingId })` is a public mutation using the same signed-session verifier and indexed user lookup. Missing, invalid, expired, or unresolvable sessions return `FORBIDDEN`; an incomplete client gets `BAD_REQUEST`; missing, draft, or unpublished listings share `NOT_FOUND`; and self-requests return `FORBIDDEN`. For an authorized request to a published listing, the `(listingId, clientId)` index lookup, inquiry reuse or insert, and canonical conversation plus membership provisioning share one Convex mutation transaction. Repeats return the same inquiry ID and preserve the existing thread and member rows. Both stored participants can see the empty thread in their inbox immediately after the request. If the inquiry cannot resolve to valid participants and a listing, the generic conversation `NOT_FOUND` error rolls back the transaction. Publication is checked before the index; a request after unpublish is unavailable, while republishing makes the original inquiry and conversation reusable.

## Public Convex limitation

The session cookie is not automatically attached as Convex identity for all public mutations. Several public mutations accept a `walletAddress`/`clientWallet`/`freelancerWallet` argument and compare it to stored participants. Source comments mark these as TODOs for signed-session replacement. This is a known authorization limitation.

`saveProfileDraft` and `completeOnboarding` retain the repository's caller-supplied-wallet boundary. Completion additionally requires a registry mirror row created by the internal mutation called from `syncUserRegistration`; that public action validates configured scope and reads the public chain record through Stellar RPC. The sync action is permissionless and records only public chain facts. It does not authenticate its caller or accept profile edits. The registry contract itself requires `user.require_auth()` for both first-time and duplicate registration calls; anyone may invoke it directly, and registration is not Highrable identity approval.

Onboarding email is isolated in `privateEmails`, outside public user documents. `savePrivateEmail` and `getPrivateEmail` require the existing signed session token validated by `newsfeed/auth.verifyToken`; the token subject supplies the wallet address, and an optional claimed wallet is checked only for mismatch. The session route verifies external-wallet sessions through the server cookie and passkey sessions through the existing WebAuthn/account checks. New onboarding completion requires a private email record, but the completion mutation preserves its early return for accounts completed before email collection.

## C10 current-work and protected-read boundary

Dispute participant reads and evidence/response writes still accept caller-supplied wallet values; C10 does not prove possession. Those values are now checked against the saved dispute participants and the current resolved parent graph, including populated legacy links and explicit escrow aliases. Terminal cases remain readable only while those relationships still match; reassignment does not grant the former or replacement participant access to the old case.

Protected context reads return `null` before loading protected context for omitted, blank, or unrelated viewers. Returned submissions, revisions and their linked submissions, and deadlines are filtered against the resolved work. Case/timeline attachment access requires an active attachment associated with the exact dispute and a valid participant uploader role before the uploader shortcut, including preview, download, and direct upload paths. Administrator review retains its existing secret, capability, and scope checks and applies the same case-association validation while preserving historical review access.

## Route gate distinction

`apps/web/proxy.ts` is a waitlist browser route gate. It excludes `/api` and does not replace authentication or authorization. Wallet-required UI guards also do not prove a server-side wallet signature.

See [[stellar/Wallet Identity Model]], [[backend/Admin and Server Routes]], and [[operations/Security and Secrets]].
