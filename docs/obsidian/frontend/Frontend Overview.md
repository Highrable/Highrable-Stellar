---
type: reference
area: frontend
status: current
last_updated: 2026-12-11
source_of_truth: repository
---

# Frontend Overview

`apps/web` is a Next.js 16.1.6 App Router application using React 19, TypeScript, Convex React, Stellar SDK 14.2.0, Stellar Wallets Kit, `smart-account-kit`, React Query, and shared `@repo/ui`.

## Runtime composition

- `app/layout.tsx` provides fonts, metadata, global CSS, providers, and `AppShell`.
- `app/layout.tsx` loads Plus Jakarta Sans (400–700) and JetBrains Mono (400) app-wide with `next/font/google` (fetched at build time and self-hosted), exposed as `--font-jakarta` / `--font-jetbrains` on `<html>`. `--hr-font-sans` / `--hr-font-mono` in `tokens.css` read them; `app/globals.css` points `--font-geist-*` at those, and Tailwind `font-sans` / `font-mono` follow.
- `core/providers/app-providers.tsx` constructs the Convex client and composes wallet/UI/onboarding/debugger providers.
- `core/wallet` owns external wallet connection, authentication, funding checks, persistence, and identity state.
- `core/passkeys` and `core/stellar` own passkey readiness, smart-account configuration, contract calls, asset/payment helpers, and transaction execution.
- `features` contains domain-specific pages/hooks/components.
- `core/analytics/google-analytics.tsx` initializes the Google Analytics 4 tag and records page views for initial loads and App Router path changes. Dynamic routes are sent as route templates; query strings and page titles are omitted. The GA4 data stream must have browser-history page changes disabled because the app sends those page views manually.

## Data access

Browser features import `api` and typed Convex document/ID helpers from `@repo/convex-client`. They call Convex queries/mutations/actions directly through Convex React. Chain operations use `apps/web/core/stellar` and then write/update Convex records as a separate step.

## Server-rendered read surfaces

SEO helpers use a server Convex client for job detail, public profiles, and proof metadata. Do not assume a page’s server SEO query is the same as its client workflow query.

Light and dark mode apply to every route. `ThemeProvider` (`packages/ui/src/theme-provider.tsx`, next-themes, `class` attribute) follows the browser until the user picks a theme with `ThemeToggle` (`packages/ui/src/components/highrable/theme-toggle.tsx`), which sits at the right of both the landing navbar and the app `Header`; the choice is stored under the `task-mgt-theme` localStorage key. `useThemeMode` returns the resolved theme. Dark design tokens live under `.dark` in `packages/ui/src/styles/globals.css`. The dark section of `apps/web/app/globals.css` re-points the `--mode-*` tokens and remaps the hardcoded light utilities used across product pages (`bg-white`, fixed neutral hex text/border classes, pale `bg-*-50/100/200` tints, dark `text-*-600..950` shades). New code should use tokens (`bg-card`, `text-foreground`, `border-border`, `text-muted-foreground`) instead of adding to that list.

The routed landing page is `features/landing-v3`. The earlier landing-v2 slice was deleted in the UI consistency pass; its `LandingConnectButton` (wallet/passkey login, optional `label`) now lives in `features/landing-v3/components/landing-connect-button.tsx`. The v3 page keeps the `.landing-v2-page` wrapper class so the overflow clip and large-display root scaling still apply.

Landing-v3 behavior:

- It still loads its own Plus Jakarta Sans instance (weights to 800) and points `--font-geist-sans` at it inside the page; the rest of the app uses the root-layout font.
- Everything above the footer is one pinned stage, `components/v3-stage.tsx`, with eight steps in `DECK_SECTIONS` order: the hero (step 0: copy from `components/v3-hero.tsx`, the React Bits `GradientWaves` background from `@repo/ui`, the orange-gradient Join button), the five strengths (`FEATURE_SLIDES`), how it works (`HowItWorksContent`, four steps per side) and the invitation (`FinalInvitationContent`, gradient Join button). Only the footer scrolls in normally.
- The stage track is eight screens tall with an invisible snap point per step (these carry the section ids and `data-deck-section`), plus a `sticky top-0 h-svh` layer. While the page snaps between those points the stage does not move: the phone keeps one position from the hero through the last strength, and only the copy, the phone screen, the notification chip and the background change. For the last two steps the phone fades down and away and a full-screen panel (`StagePanel`, `inert` while hidden) fades in. Outgoing copy fades out in 0.2s before incoming copy fades in, so they never overlap. The waves fade out after the hero and are then set to `display: none`, so `GradientWaves` pauses its WebGL loop. All copy blocks stay in the DOM, stacked in one grid cell, so screen readers read every strength. The hero copy holds the Join button, so it is `inert` while hidden.
- Native CSS scroll-snap moves one section per scroll gesture, forwards and backwards: `landing-v3.module.css` sets `scroll-snap-type: y mandatory` on `html` through `html:has(.deck)` (only while the page is mounted) and each section uses `snap-start snap-always`. Below 36rem of viewport height it drops to `proximity` so tall content stays reachable. No wheel or touch handlers; keyboard (arrows, Page Up/Down, Space) works natively.
- `V3Deck` tracks the active section or stage step with an `IntersectionObserver` (threshold 0.55) and shares it through `useActiveDeckSection()`. It drives the feature stage and `V3SectionRail` (labelled dots from `sm` up; a segmented progress bar under the navbar on phones).
- The hero and stage phones rise in with framer `whileInView` (`once: false`, `amount: 0.1`, because the section crops most of the phone), so they replay when scrolling back.
- `MotionConfig reducedMotion="user"` drops transforms under reduced motion; hero text is static and visible in the first render.
- Phone screens use explicit hex colors because `apps/web/app/globals.css` remaps classes such as `bg-white`, `bg-zinc-*` and `text-emerald-*` in dark mode; the phone always shows the light app UI.
- Copy claims are limited to implemented flows: verified funding before work, approve-and-release, USDC default with optional XLM (volatility warning), newsfeed/messages, and public profiles with release-backed completion records. It names no AI features, social sign-in, fee comparisons, or outside statistics.

Landing-v3 snaps one section per scroll (see above). Other pages use natural scrolling. `.landing-v2-page` clips horizontal overflow and `prefers-reduced-motion` disables smooth scrolling.

Responsive behavior of the landing page:

- Layout is fluid Tailwind (`px-4 sm:px-6`, fluid section padding, reflowing grids); horizontal overflow is clipped on `.landing-v2-page`.
- On large displays `html:has(.landing-v2-page)` sets `font-size: clamp(1rem, min(0.8334vw, 1.48vh), 1.75rem)`, so every rem-based size and `max-w-*` scales up (limited by the tighter of width/height) instead of leaving content small in an empty screen.
The hero headline, copy, and primary links are visible in the first HTML render.

## Product UI conventions

Product routes inside `AppShell` use a soft neutral canvas, rounded surfaces, neutral form fields, and shared controls. The refresh is enabled by `data-product-ui="refresh"` on the shell and `<html>` so portal dialogs inherit it; `/newsfeed` and `/messages` opt out, and the portaled work-chat sheet uses `data-product-ui="preserve"`. This keeps those distinct visual treatments while product pages adopt shared controls. The landing page keeps its own layout and marketing compositions while sharing the brand palette and common UI tokens.

- **Design tokens (single source).** `packages/ui/src/styles/tokens.css` holds every design token from the agreed design system (artifact `159b61c4-0a07-4080-922c-1d5cd09c5ca2`, `project/tokens.json`): neutrals (`--canvas`, `--surface`, `--surface-sunken`, `--line`, `--line-strong`, `--ink`, `--ink-2`, `--ink-3`, `--focus`), freelancer/client accents, status sets, social colours, gradients, spacing, sizes, and `--hr-`-prefixed radius, shadow and font tokens (Tailwind reserves those names). Dark values sit under `.dark`. `--accent-*` (gradient, fill, on, text, soft, line) is chosen by `data-mode`: freelancer and admin orange with white text, client yellow with `#3b2f00`. The same file holds the legacy shadcn/`--highrable-*` tokens and the legacy `--mode-*` tokens (moved from `apps/web/app/globals.css`); legacy tokens alias design tokens only where the colour is unchanged.
  - Tailwind (`@theme inline` in `packages/ui/src/styles/globals.css`): colours `bg-canvas`, `bg-surface`, `bg-surface-sunken`, `border-line`, `border-line-strong`, `text-ink`/`-2`/`-3`, `*-accent-fill|on|text|soft|line`, `*-freelancer-*`, `*-client-*`, `*-success|warning|danger|info-text|soft|line`, `bg-danger-fill`, `bg-bubble-other`, `bg-comment-fill`; type `text-page-title`, `text-section-title`, `text-card-title`, `text-body`, `text-body-sm`, `text-label`, `text-caption`, `text-amount-lg`, `text-amount`; radius `rounded-hr-sm|md|lg|xl` (6/10/16/24); `shadow-float`, `shadow-tactile`, `shadow-button-social`; `max-w-content`, `max-w-form`, `max-w-dialog-confirm`; utilities `hr-accent-fill` (gradient + text colour), `hr-gradient-ring`, `hr-address` (mono 13/18).
  - Not yet migrated (kept at old values until pages are restyled): plain `rounded-sm|md|lg|xl` (still 8/10/12/16 from `--radius`), `--muted-foreground` (#5f5f5f vs `ink-2` #525252), `--input` (#e8e8e8 vs `line-strong`), `--destructive` (#dc2626 vs `danger-fill` #c62828), `--ring` (mode-coloured vs neutral `--focus`), `--mode-gradient` (coral; admin adds yellow) vs `gradient-brand`, client `--mode-text`/`--mode-soft`/`--mode-border`, and dark `--mode-soft`.
- **Component library (built, not yet used by pages).** `packages/ui/src/components/highrable/{core,forms,modals,social,admin,profile}` holds the agreed design-system components; each file opens with a comment saying what it is and when to use it. Import them by subpath, e.g. `@repo/ui/components/highrable/core/card`. Pages switch to them in UI pass Step 5; until then the old components keep working and carry `@deprecated` notes pointing at their replacement.
  - `core/`: `Card` (product or social), `Field` + `AmountInput`, `Notice`, `StatusBadge`, `IconTile`, `AddressTile`, `MoneySummary`, `Steps` / `StepNav` / `StepFlow` (keeps entered values across steps, optional on-device draft), `Outcome`, `EmptyState`, `ComingSoon`, `ErrorPage` / `SectionError` / `ConnectionBanner`, `Skeleton` set, `StatRow`, `DataTable`, `DetailList`, `SectionHeading`.
  - `forms/`: `ChoiceCard`, `SegmentedControl`, `TextInput` / `TextArea`, `RichText` (display only: plain text shows as typed; HTML is parsed into React elements keeping only bold, italic, underline, paragraphs, line breaks and http(s) links, never injected as HTML). There is no `RichTextEditor` yet, because it would change how text is saved; that decision is open for Step 5.
  - `modals/`: `Modal` (sm 420 / md 560 / lg 760; a dialog from 768px up and a bottom sheet below it; `dismissible={false}` while a wallet signs), `ConfirmDialog`, `TransactionProgress`, `FundPaymentModal` (display only: review, top-up, signing, funded and failed phases come from the parent; it never re-sends by itself), `SidePanel`, `MediaViewer`, `ReportDialog`.
  - `social/`: `Avatar` / `AvatarStack`, `TagChip`, `PersonRow`, `CommunityCard`, `EventCard`, `CommunityHeader`, `MemberList`, `SocialSurface` (the `.hr-social` wrapper: buttons lift and press, and nothing moves under reduced motion). The existing Newsfeed and Messages components are restyled in place in Step 5 and are not duplicated here.
  - `admin/`: `CaseHeader`, `PartiesPanel`, `CaseTimeline`, `EvidenceList`, `SettlementPanel` (admins only ever see percentages; it passes `freelancerBps` to the parent and previews the amounts with exact decimal maths), `InternalNote`, `FilterBar`, `AccountReview`.
  - `profile/`: `ProfileHeader`, `ProfileChecklist`, `PortfolioGrid`, `AddWorkModal`, `LinkList`, `LinksEditor`, `SkillsInput` (up to 15 skills).
  - Where the artifact says "secondary" button, the library uses `variant="outline"`, because today's `secondary` is orange-tinted. Renaming it is part of Step 5.
  - `cn()` (`packages/ui/src/lib/utils.ts`) is configured so `tailwind-merge` knows the custom `text-*` sizes, `rounded-hr-*` and `shadow-float|tactile|button-social`. Without that, `text-body-sm text-ink` loses the size. Add new type, radius or shadow tokens there too.
  - Covered by `apps/web/features/common/highrable-library.test.tsx` (RichText safety, settlement split and basis points, SkillsInput keys).
- **Role and theme tokens.** Legacy palette and light/dark tokens live in `tokens.css` sections 3–4. `AppShell` sets `data-mode` on the shell and `<html>` only for non-marketing routes. Freelancer and admin modes use orange-to-coral accents; client mode uses yellow with dark foreground text. Product-specific button overrides, the admin active state, and `ModeBanner` are scoped to `[data-mode]`. The landing page uses the shared orange/coral brand tokens without inheriting a role mode. Its `Footer`, `WalletConnectTrigger`, and `PasskeySmartAccountCard` remain landing-owned.
- **Buttons.** `Button` (`packages/ui/src/components/ui/button.tsx`) defaults to `primary`; `variant="default"` is a deprecated alias that renders as `primary` (`data-variant="primary"`). `danger` (white on `danger-fill`) is for actions that remove access or money and always sits behind a ConfirmDialog. The old `AppButton` alias is gone.
- **Shared primitives.** `packages/ui/src/components/ui` owns buttons, inputs, textareas, selects, cards, badges, dialogs, progress, and `FileUploadZone`. Product refresh tokens set neutral field surfaces and rounded cards, dialogs, toast feedback, and controls. Prefer these primitives and semantic tokens (`bg-card`, `text-foreground`, `border-border`, `text-muted-foreground`) over new fixed colors. Filled orange primary buttons use the original orange-to-coral treatment with white labels; client mode keeps yellow buttons with dark labels. Text on any orange fill or gradient is white: freelancer/admin `--mode-on` is white (client keeps a dark `--mode-on` on yellow), and dark-mode `--primary-foreground` is white. Mode-specific focus rings remain visible against light and dark surfaces.
- **Dialogs.** There is one `Dialog` (`packages/ui/src/components/ui/dialog.tsx`, Radix via `radix-ui`); `ResponsiveDialog` builds on it. `ui-customs/dialog.tsx` is no longer imported. New popups should use the library `Modal` / `ConfirmDialog`. Existing ones use `ResponsiveDialog` (`@repo/ui/responsive-dialog`): a centred dialog from 768px up, a bottom drawer below. The content container has no padding of its own. `ResponsiveDialogHeader`, `ResponsiveDialogBody` and `ResponsiveDialogFooter` are full-width sections divided by token borders. The header leaves room for the round close button, the body scrolls and spaces its children, and the footer holds the actions on a muted strip. Don't mix plain `Dialog*` parts into a `ResponsiveDialog`. The overlay is a light blurred scrim, and surfaces use `bg-card`.
- **Page headers.** `ProductPageHero` (`features/common/components/layout/product-page-hero.tsx`) renders a large title row with optional `description`, optional `meta` line, and right-aligned `actions`. No eyebrow pills, two-tone titles, or entrance animation.
- **Status.** `StatusText` (`features/common/components/status-text.tsx`) renders a compact semantic badge with explicit `neutral | info | warning | success | danger` tones. Marketplace, job-safety, deadline, dispute, cancellation, agreement, and client-reliability mappings remain the source of status meaning; `escrow-status.ts` and `job-safety.ts` expose tones instead of badge class strings.
- **Uploads and milestone progress.** `AttachmentDropzone` uses the shared accessible `FileUploadZone` presentation while the attachment feature retains file validation, protected access, upload state, and retries. Milestone project details present the ordered milestones as workflow tabs (see [[frontend/Feature Slices]]); step state is read from the existing milestone records.
- **Stepped forms.** `FormStepTabs` shows connected steps and completion progress, supports arrow/Home/End keyboard navigation, and keeps panel labels linked. `CreateJobForm` remains four steps and `OnboardingPage` remains three; state and validation continue to live in their existing feature components.
- **Lists and figures.** Work items use `WorkList`/`WorkListRow`/`WorkMeta` (`features/common/components/work-list.tsx`): one bordered list with dividers, amount right-aligned. Figures use `StatCard` (label, value, optional description; no icon or tone) grouped in a single divided strip.
- **Callouts and empty states.** `RouteCallout` and inline notices use a left rule with a light tint; `RouteEmptyState` is a compact dashed row. Hide panels that would only say "nothing here" when that adds no information (for example, deadline reminders).
- **Mode identity.** Client = yellow, Freelancer = orange, applied through the theme `--primary` (primary buttons), the active nav bar, and active tab underlines. Admin keeps an orange-to-coral-to-yellow `--mode-gradient` on the active nav bar and the `AdminMark` (`features/admin/components/admin-mark.tsx`) above admin page titles.
- **Screen references.** The Find Work layout is implemented at `/marketplace`; it retains search across title/description/asset/wallet, safety-aware sort and funding filter, applications, and client job creation. The landing Find Work actions target `/marketplace` directly. Messages retain their separate visual treatment and preserve replies, attachments, read tracking, participant access, and locked/archived composer rules.

Page-level loading uses the shared `PageLoadingState` (`features/common/components/layout/page-loading-state.tsx`), with the embedded handshake artwork, a 2.8-second fill/bounce animation, and a static half-filled reduced-motion state on white. `app/loading.tsx` provides the root route fallback; admin dispute queue/detail routes have local fallbacks. Initial query states that replace an entire page use the same labeled `role="status"`; section, inline, and incremental-loading indicators keep their local treatment.

## Common change locations

- Route composition: `apps/web/app`.
- Domain UI: `apps/web/features`.
- Wallet/chain behavior: `apps/web/core/wallet`, `core/passkeys`, `core/stellar`.
- Shared primitives: `packages/ui/src/components/ui`; product-UI primitives: `apps/web/features/common`.
- Cross-cutting environment: `apps/web/core/config/env.ts`.

See [[frontend/Routes and API]], [[frontend/Feature Slices]], and [[frontend/Wallet and Stellar Client Layer]].
