---
type: module
area: marketplace
status: current
last_updated: 2026-12-29
source_of_truth: repository
---

# Marketplace and Jobs

## Purpose

Create, browse, inspect, and select freelance jobs. Jobs are the product-level parent for applications, agreements, deadlines, escrows, submissions, disputes, and proof pages.

## Current Status

Implemented for micro gigs and milestone projects. The marketplace and job-detail UI is the most complete product path; trust/safety notices and job reports are included. `/talent` is not a live directory.

Service listings are a separate freelancer catalog path. Published listing browse/detail is guest-accessible, owner management uses signed sessions, and C15 persists one inquiry per onboarded client/listing pair. C05 adds signed-session private inquiry detail and offer reads for either stored participant. The offer read returns the inquiry status and either a null offer or the current/accepted version numbers plus numerically ordered version history with exact terms, proposer IDs/timestamps, and optional decision status/actor/timestamp. It omits operation IDs and storage metadata. Malformed, missing, unrelated, or missing-listing inquiries return `null`; both participants retain access after unpublication and closure. C06 owns inquiry chat authorization. Sprint 2 Deliverable 3 C09 extends the signed freelancer offer mutation with version expectations, immutable pending revisions, and reproposals after a decline. C10 adds `decideServiceInquiryOffer`: only the stored client can decide a matching offer's current pending version, acceptance sets `acceptedVersion` and inquiry status `accepted`, and decline records the version decision and returns the inquiry to `open`. Decision retries use the decision-operation index and return their original receipt without writes; stale versions and changed retry payloads conflict. The mutation remains usable after listing unpublication and leaves chat, escrow, and transaction records untouched. C12 owns revision controls and C13 owns live UI integration. The form remains unmounted until its route integration is completed. Deliverable 2 C12 implements participant closure as `open → closed`, rejects closure from `offer_sent` or `accepted`, and locks the canonical conversation in the same mutation. The closed inquiry and its existing thread remain readable after unpublication.

## Primary Locations

- `packages/backend/convex/service_listings/`
- `packages/backend/convex/service_inquiries/schema.ts`
- `packages/backend/convex/service_inquiries/`
- `apps/web/features/services/`
- `packages/backend/convex/jobs/{schema,mutations,queries,helpers,scamSignals}.ts`
- `packages/backend/convex/reports.ts` and `reports/schema.ts`
- `apps/web/features/marketplace/`
- `apps/web/features/jobs/`
- `apps/web/features/post-job/`
- `apps/web/app/marketplace/`, `app/jobs/`, `app/post-job/`

## Responsibilities

- Store job title, description, budget, asset, client wallet, job type, deadline, revision policy, hash, and lifecycle status.
- Reject disallowed scam language such as requests for seed phrases/private keys.
- List marketplace rows with application/escrow context used by safety-aware UI.
- Let a client select a freelancer before escrow creation.
- Create deadline audit/reminder records as jobs are created or updated.

## Main Entry Points

- Convex: `createJob`, `selectFreelancer`, `getJob`, `listOpenJobs`, `listMarketplaceJobs`, `listJobsByClient`, `listJobsByFreelancer`.
- Frontend: `MarketplacePage`, `JobDetailPage`, `JobsPage`, `PostJobPage`; quick-job tabs are composed in `features/marketplace/components/job-detail.tsx`.

## Data Model

`jobs` uses statuses `open`, `selected`, `funded`, `submitted`, `revision_requested`, `revision_submitted`, `completed`, `cancelled`, and `disputed`. `jobType` distinguishes `micro_gig` and `milestone_project`. `applications`, `milestones`, `workAgreements`, `escrows`, `workSubmissions`, and deadline records point back to the job.

## External Dependencies

Convex real-time queries, supported escrow asset configuration, wallet identity from the web app, and optional storage-backed attachments.

## Internal Dependencies

Applications, milestones, agreements, deadlines, revisions, escrows, reports, and wallet identity helpers.

## Important Flows

```text
client onboarding → createJob(open)
freelancer application → client selectFreelancer(selected)
agreement/escrow flow → funded → submitted/revision → completed/cancelled/disputed
```

## Common Change Locations

Change schema/status fields in `jobs/schema.ts`; validation and transitions in `jobs/helpers.ts`/`mutations.ts`; marketplace composition in `features/marketplace`; route metadata in `app/marketplace/jobs/[jobId]/page.tsx`. Quick-job details organize participant actions into Hiring & Payment, Agreement, and Work tabs. Availability and completion derive from the live job, escrow, and `getAgreementStatusForParent` query. New work requires accepted terms and verified funding; already-progressed legacy jobs and terminal states retain Work access. Tabs guide navigation; existing role visibility, component guards, Convex authorization, and contract checks remain authoritative. Milestone project details organize the project into workflow tabs (Agreement for participants, then one tab per milestone) derived from `getMilestoneProjectSummary` and the agreement status; the tabs read existing statuses and do not own milestone gates or action permissions.

## Risks / Gotchas

- Public mutations still trust caller-supplied wallet addresses in places; signed-session enforcement is a documented TODO.
- Job asset values must be supported configured Soroban token IDs, not arbitrary strings.
- `jobHash` is stored as a Convex string and source comments note conversion to on-chain `BytesN<32>` remains a TODO in job creation.

## Related Notes

[[modules/Applications and Milestones]], [[modules/Escrow and Payments]], [[modules/Work Agreements]], [[frontend/Routes and API]]
