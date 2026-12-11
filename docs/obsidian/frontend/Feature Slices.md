---
type: reference
area: frontend
status: current
last_updated: 2026-12-11
source_of_truth: repository
---

# Feature Slices

| Slice | Main responsibility | Common entry points |
| --- | --- | --- |
| `admin` | Admin dashboard, dispute queue/detail, session gate, metrics/settlement UI. | `admin-dashboard-page.tsx`, `admin-disputes-page.tsx`, `admin-dispute-detail-page.tsx` |
| `attachments` | Uploads, attachment lists, protected viewer, access actions. | `components.tsx`, `protected-viewer.tsx` |
| `cancellations` | Cancellation request, eligibility, response, on-chain status/actions. | `components/`, `hooks/` |
| `chat` | Parent-linked collaboration UI. | `index.ts` plus consuming feature components |
| `client-profile` / `profile` | Public client trust/freelancer profile and editing. | `client-profile-page.tsx`, `freelancer-profile-page.tsx` |
| `dashboard` | Role-aware client/freelancer summaries and lists. | `dashboard-page.tsx`, dashboard hooks |
| `deadlines` | Deadline badges, reminder/notification panel. | `deadline-badge.tsx`, `notifications-panel.tsx` |
| `disputes` | Participant dispute list/detail and retryable chain marking. | `lib`, `types`, index exports |
| `jobs` | Job browsing/listing surface. | `jobs-page.tsx` |
| `landing-v3` | Current marketing/landing page: a single-column deck that snaps one full screen per scroll (one pinned stage that crossfades from the hero through five strengths on one still phone, then to how it works and the final invitation; only the footer scrolls). | `landing-v3-page.tsx`, `components/v3-deck.tsx`, `components/v3-stage.tsx`, `components/phone-screens.tsx` |
| `marketplace` | Marketplace, job detail, application, escrow and sync hooks. | `marketplace-page.tsx`, `job-detail-page.tsx`, hooks |
| `mode` | App-wide Freelancer/Client mode: provider, header switch, banner, `ModeGate`/`ModeOnly`, per-mode navigation. | `mode-provider.tsx`, `mode-config.ts`, `mode-gate.tsx` |
| `newsfeed` | Verified-session social feed, post/repost composer, expiring showcases, and media editing. | `newsfeed-page.tsx`, `composer.tsx`, `stories.tsx`, `image-editor.tsx` |
| `onboarding` | Wallet-linked profile setup and avatar upload. | `onboarding-page.tsx` |
| `post-job` | Job creation UI. | `post-job-page.tsx` |
| `proof` | Public escrow proof page and status/timeline/reputation display. | `escrow-proof-page.tsx` |
| `talent` | Planned directory presentation only. | `talent-page.tsx` |
| `work-agreements` | Agreement review and agreement UI. | `components.tsx`, index exports |
| `work-submissions` | Delivery/proof UI. | `index.ts` and consuming surfaces |

## UI mode and stepped forms

- `AppShell` wraps non-marketing routes in `AppModeProvider`. The mode (`freelancer` or `client`) reuses the per-wallet `highrable:dashboard:mode:<ADDRESS>` localStorage key and defaults from the user role. It is UI-only: it never changes backend authorization.
- The shell sets `data-mode` on its wrapper and on `<html>` (so portal dialogs inherit it). Product pages also set `data-product-ui="refresh"`; `/newsfeed` and `/messages` opt out, and the portaled work-chat sheet opts out locally. `apps/web/app/globals.css` re-points the `--highrable-orange-*` tokens to yellow under `[data-mode="client"]`; Freelancer keeps orange. `/admin` routes always use the default orange theme, a dedicated admin nav, and no mode switch.
- Client-only UI (`/post-job`, `/talent`, applicant lists, post-job button) is hidden in Freelancer mode, and apply forms/buttons are hidden in Client mode, using `ModeGate` (whole page) or `ModeOnly` (blocks).
- `features/common/components/form/form-stepper.tsx` provides `FormStepTabs`, `FormStepPanel`, `FormStepNav`. The connected step strip reports progress and supports arrow/Home/End keyboard navigation, optional disabled steps that keyboard navigation skips, and optional live completion state. Hidden panels keep job form state mounted. Quick-job details use it for Hiring & Payment, Agreement, and Work; Convex job, escrow, and agreement state gate later steps while previously progressed and terminal jobs keep Work access. The agreement and Work panels remain mounted while hidden so drafts and uploads survive navigation. Milestone projects retain their timeline and per-milestone workflow. The job form remains four steps; onboarding remains three; failed validation still selects the step that contains the error.
- Visual system: product routes use a neutral canvas, rounded white surfaces, restrained neutral fields, and a soft card shadow. Radius scale: top-level containers use `hr-card-surface`/`SectionCard` (1.5rem under the product refresh), nested bordered blocks and controls use `rounded-2xl` (1rem), and buttons are pills. Neutral text, borders, and fills use tokens (`hr-text-*`, `border-border`, `bg-card`, `bg-muted`) instead of raw grays. Job details place the description, workflow, and sidebar facts in separate card surfaces. Filled freelancer/admin actions use the orange-to-coral gradient; client actions remain yellow with dark labels (`--mode-on`). These shared styles do not apply to Newsfeed or Messages.
- Summary cards use `StatCard` with pastel `hr-tone-*` backgrounds. Wallet addresses always use `WalletAddressTile` (sky blue, copyable).
- `/jobs` redirects to `/marketplace` (the single "Jobs and Applications" page). The My Work dashboard shows freelancer lists as tabs (Applied Jobs, Jobs in Progress, Payments Received). The mode switch and the connected-wallet card live only on the user's own profile pages. UI copy uses Title Case headings and plain words (payment hold, currency) instead of escrow/asset jargon, except on admin and dispute transaction-state screens.
- `StatusText` renders semantic status badges while domain status helpers continue to own label/tone mappings. `FileUploadZone` supplies an accessible drop and browse surface; attachment authorization, validation, upload progress, and retry remain feature-owned. Milestone project details reuse `FormStepTabs` as a project workflow: an Agreement step for the client and assigned freelancers, then one step per milestone in order. Released milestones show as complete and disputed ones as needing attention; steps are never disabled, the strip scrolls sideways past four steps, and progress shows the share of milestones paid. The initial step is a disputed milestone, else the first unfinished one, else the last milestone; selection is remembered by step id. Per-milestone gates, actions, and backend authorization are unchanged (`features/marketplace/lib/milestone-project-workflow.ts`).
- Disputes (list, detail, composers, timeline, dialog) and admin pages share the same cards, controls, and status tones. Protected admin access and role-specific controls remain unchanged.
- `TermHint` (`features/common/components/term-hint.tsx`) holds plain-language definitions (`PLAIN_TERMS`) for jargon such as escrow and wallet, plus the money words `paymentHold`, `usdc`, `networkFee`, `walletApproval` and `twoApprovals`.
- Post a Job saves a draft on the device (`features/marketplace/lib/create-job-draft.ts`): localStorage key `highrable:post-job-draft:<wallet>`, restored only into an empty form, never restores the "fund now" choice, can't store attached files, and is deleted once the job is created. A "Saved on this device." line with **Start Over** sits above the step buttons.
- `toFriendlyError` (`features/common/lib/friendly-error.ts`) turns wallet, Stellar and Convex errors into title, what happened, how to fix it, and whether money moved (`no` / `unknown`). Uncertain outcomes map to Check Status, never a resend. Built in Step 4; pages use it from Step 5.
- Client funding on the job page uses `FundPaymentFlow` (`features/marketplace/components/fund-payment-flow.tsx`), built on the library `FundPaymentModal`. `EscrowActionPanel` shows a main **Fund Payment** button (or **Lock the Money** once the hold exists, next to Cancel) instead of the old "Payment steps" popup for the client while funding. It runs the same `createEscrow` then `fundEscrow` calls from two separate clicks (Step 1 of 2, Step 2 of 2); nothing chains automatically. Unconfirmed results offer Check Status (explorer link, or a page refresh), never a resend. Other roles and later statuses still use the existing popup. The freelancer's name comes from `api.users.queries.getUserByWallet`, falling back to the short wallet address.
- Release Payment (`features/marketplace/components/release-payment-dialog.tsx`, quick jobs and milestones) is built on the library `Modal`: "Release Payment to {name}?" summary, "This Can't Be Undone" warning, star rating (1 to 5) and optional feedback (max 1,000 characters, same validation as before), then a "Payment Released" screen. `onConfirm` now resolves `true` on success and the window stays open to show it. Errors use `toFriendlyError` and appear only after a release attempt from the window; unconfirmed results offer Check Status, never a resend. On quick jobs the client's **Release Payment** and Open Dispute buttons sit in the status row instead of the "Work actions" popup.
- Hiring (`features/marketplace/components/applications-list.tsx`): each applicant row shows name, avatar and skills from `api.users.queries.getUserByWallet` (short wallet address when no name), a two-line proposal preview, Read Proposal (library `Modal`) and **Hire**. Hire opens a `ConfirmDialog` "Hire {name}?" with job, budget and deadline; the same `selectFreelancer` mutation (or `assignPreFundedEscrow` for a pre-funded open hold) runs only after confirming. Errors show in the dialog via `toFriendlyError`. No applicants shows an `EmptyState` with Copy Job Link.
- Apply to a Job (`features/marketplace/components/apply-to-job-form.tsx`): a library `Modal` with `Steps` (Step 1 of 2 Write Your Proposal, Step 2 of 2 Review & Send), a job recap with the `paymentHold` hint, the proposal (10 to 1,000 characters, same validation) and `ShowcaseWorkSelector`, a preview of what the client will see, then a "Proposal Sent" screen. Typed text is kept when closing or going back until it's sent (the page button then reads "Continue Your Proposal"). Same `applyToJob` mutation.
- `MONEY_WORDS` (`features/common/lib/money-words.ts`) is the one name per money word: payment hold, Fund Payment, Release Payment, Create Payment Hold, Lock the Money.
- Newsfeed supports inline text-only posts and opens the full composer to review selected media before publishing. Tags and milestones are optional and behind a disclosure. Attaching a milestone requires explicit public confirmation.
- Showcases require at least one photo or video, accept file selection or drag-and-drop, and display their public 24-hour lifespan at the top of the composer. Posts and showcases share media previews and show upload errors beside the publish controls.
- The mobile post and showcase composers fit inside the visual viewport while the software keyboard is open and scroll focused fields within the drawer body. Other responsive dialogs continue to use the shared drawer defaults.
- Newsfeed uses skeletons for route transitions, feed pagination, post and showcase details, and pending media. Post and showcase attachments use generic preview labels and omit original filenames from the interface. The showcase photo timer starts after the image is ready.
- Newsfeed creates opaque request IDs from Web Crypto's `getRandomValues()` during user actions so rendering and submission work when the browser lacks `randomUUID()`. Post and showcase drafts, comments, and replies reuse the same request ID on retry until success.
- Newsfeed post galleries use the existing media download when a video is at least half visible. Playback starts inline with sound when the browser permits it, retries muted when autoplay with sound is blocked, and pauses below the visibility threshold or when another post video starts. Native controls support manual playback and unmuting. Failed downloads can be retried from the media card.
- Newsfeed posts, comments, and showcases share an illustrated reaction picker ordered Kudos, Adore, Boost, Spark, Solid, Amazing. Hover and keyboard focus reveal the choices. Clicking the main button applies Kudos when no reaction is selected and clears the active reaction otherwise; selecting the active option in the picker also clears it. The selected post reaction appears beside the total count, and that icon hides when no reaction is selected. Display names map to the existing Convex reaction kinds, preserving stored reaction data and mutations.

## Cross-slice rules

- Use `@repo/convex-client` types rather than duplicating Convex document shapes.
- Use `core/stellar` for every direct chain operation; feature hooks coordinate UX and Convex bookkeeping.
- Use `core/wallet` identity instead of reading external/passkey contexts independently when a feature needs the active actor.
- Keep privacy/participant checks in backend helpers even if the UI hides a control.

See [[modules/README]], [[architecture/Frontend Architecture]], and [[frontend/Wallet and Stellar Client Layer]].
