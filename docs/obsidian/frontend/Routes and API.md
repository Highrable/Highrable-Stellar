---
type: reference
area: frontend
status: current
last_updated: 2026-12-22
source_of_truth: repository
---

# Routes and API

## App routes

| Route | Entry point / purpose | Status |
| --- | --- | --- |
| `/` | `app/page.tsx`, landing-v3 | Implemented |
| `/home` | Alternate landing-v3 route | Implemented |
| `/marketplace` | Marketplace browsing, safety sorting, and applications | Implemented |
| `/marketplace/services` | `app/marketplace/services/page.tsx` → `ServiceDiscoveryPage`: public service browse and title search with a category filter, Clear Filters, 12-row load-more pages, and loading/empty/error-with-Retry states (Sprint 2 C13). Guest-accessible (public marketplace shell); reads the C11 `listPublishedListings` query, which enforces visibility. Cards link to `/marketplace/services/{id}` (`getServiceDetailHref`). Cross-linked with `/marketplace` ("Browse Services" / "Browse jobs"). | Implemented, indexed (sitemap) |
| `/jobs` | Legacy alias for marketplace browsing | Redirects to `/marketplace` |
| `/marketplace/jobs/[jobId]` | Job detail, proposals, agreements, escrow actions | Implemented |
| `/post-job` | Job creation | Implemented |
| `/dashboard` | Client/freelancer/admin dashboard modes | Implemented |
| `/marketplace/services/[serviceId]` | `ServiceDetailPage` subscribes to `getPublishedListing` for guests and connected users. Invalid, missing and hidden listings share one unavailable state. Query failures offer a retry. Verified users can request a service and receive the saved inquiry ID without funding escrow. Since C11 the confirmation links to `/marketplace/services/inquiries/{inquiryId}` for that saved ID. Analytics records the route template for views and referrers. | Implemented |
| `/marketplace/services/inquiries/[inquiryId]` | C09 uses `ServiceInquiryPage` and C05’s verified detail action. Invalid, missing and unrelated inquiries share the unavailable state. Metadata is generic and analytics uses `SERVICE_INQUIRY_ROUTE_TEMPLATE` for views and referrers. C11 links the request confirmation here. Since C14, Messages → Clients inquiry rows link here from the signed inbox. | Implemented, noindex |
| `/dashboard/services` | `app/dashboard/services/page.tsx` → `ServiceManagementPage`: owner service listing list, draft creation and edit (Sprint 2 C08). Needs a connected wallet, completed onboarding (route guard) and a verified social session; Convex derives the owner from the session token. C09 adds per-row Publish/Unpublish and the freelancer "My Services" nav entry. The published-listing link targets `/marketplace/services/{id}` on published rows and in the publish confirmation. | Implemented, noindex |
| `/onboarding` | Wallet-linked profile onboarding | Implemented |
| `/freelancers/[walletAddress]` | Public freelancer profile | Implemented |
| `/clients/[walletAddress]` | Public client trust profile | Implemented |
| `/proof/[escrowId]` | Public escrow proof surface | Implemented |
| `/disputes` | Wallet-scoped disputes | Implemented |
| `/disputes/[disputeId]` | Participant dispute detail/timeline | Implemented |
| `/work-agreements/[agreementId]/review` | Freelancer agreement review | Implemented |
| `/admin` | Admin dashboard | Implemented, protected at runtime |
| `/admin/disputes` | Admin dispute queue | Implemented, protected at runtime |
| `/admin/disputes/[disputeId]` | Admin dispute detail/settlement | Implemented, protected at runtime |
| `/talent` | Planned discovery surface with preview cards | Placeholder; no live directory |

Dynamic job/profile/proof pages validate route parameters for SEO/404 behavior and may use server Convex reads for metadata. The participant dispute detail route also validates its ID before mounting the client panel. Participant detail reads wait for wallet-scoped `canViewDispute` eligibility; the dispute route has an error fallback with Retry for failed reads. These UI states do not replace backend authorization or prove wallet possession.

The waitlist route gate is opt-in: `NEXT_PUBLIC_WAITLIST_MODE=true` redirects product pages to `/`; omitted or invalid values leave routes available.

## API routes

| Route | Behavior | Authorization |
| --- | --- | --- |
| `POST /api/auth/stellar/challenge` | Creates signed Stellar challenge and challenge cookie. | Payload validation; no prior session. |
| `POST /api/auth/stellar/verify` | Verifies signed challenge, consumes nonce, sets signed session cookie. | Challenge cookie + Stellar signature. |
| `GET /api/admin/metrics` | Fetches bounded admin metrics. | Signed session → configured admin wallet → Convex admin secret. |
| `GET /api/admin/disputes` | Filters admin dispute queue. | Same admin chain. |
| `GET /api/admin/disputes/[disputeId]` | Fetches admin dispute detail. | Same admin chain. |
| `POST /api/admin/disputes/[disputeId]/status` | Changes review status. | Same admin chain plus Zod body validation. |
| `POST /api/admin/disputes/[disputeId]/note` | Adds moderator note. | Same admin chain plus Zod body validation. |
| `POST /api/admin/disputes/[disputeId]/resolve` | Records started/succeeded/failed settlement phase. | Same admin chain plus bps/status/body validation. |
| `POST /api/stellar/gas/submit` | Validates one wallet-signed Soroban inner XDR, performs the idempotent Velo Testnet sponsorship handoff, and persists safe recovery state. | Signed wallet session, transaction-row ownership, bounded body, server-only Velo config. |
| `POST /api/stellar/gas/status` | Performs status-only Velo recovery from the stored request/inner-hash identity. | Same wallet session and transaction-row ownership; signed XDR is not accepted. |

The listed admin API route records the outcome of chain operations; the direct chain call is performed by feature/stellar code before or around the phase update. `proxy.ts` excludes API paths from waitlist redirects and is not API authorization.

## Common change locations

- New route: matching folder under `apps/web/app`.
- API contract: matching route file plus `core/admin`/auth helper.
- Route metadata: `core/seo` and page-level `generateMetadata`.
- Feature implementation: matching `apps/web/features` slice.

See [[architecture/Authentication Boundaries]], [[backend/Admin and Server Routes]], and [[modules/Admin Operations]].
