---
type: reference
area: frontend
status: current
last_updated: 2026-12-10
source_of_truth: repository
---

# Frontend Overview

`apps/web` is a Next.js 16.1.6 App Router application using React 19, TypeScript, Convex React, Stellar SDK 14.2.0, Stellar Wallets Kit, `smart-account-kit`, React Query, and shared `@repo/ui`.

## Runtime composition

- `app/layout.tsx` provides fonts, metadata, global CSS, providers, and `AppShell`.
- Font variables are defined in `app/globals.css`; the sans stack prefers Plus Jakarta Sans and falls back to Inter/DM Sans/system fonts, while the mono stack prefers JetBrains Mono. The app does not fetch fonts during builds.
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

The landing page uses natural scrolling (no scroll-snap) so every section stays reachable on small screens, zoomed layouts, and assistive technology; `.landing-v2-page` clips horizontal overflow and `prefers-reduced-motion` disables smooth scrolling.

Responsive behavior of the landing page:

- Layout is fluid Tailwind (`px-4 sm:px-6`, fluid section padding, reflowing grids); horizontal overflow is clipped on `.landing-v2-page`.
- On large displays `html:has(.landing-v2-page)` sets `font-size: clamp(1rem, min(0.8334vw, 1.48vh), 1.75rem)`, so every rem-based size and `max-w-*` scales up (limited by the tighter of width/height) instead of leaving content small in an empty screen.
- `V2Reveal` scales its x/y travel by 0.6 below 640px; the demo video width is capped by viewport height so it fits short laptops; inline nav links show from `lg` up.

The hero headline, copy, and primary links are visible in the first HTML render. Subsequent section reveals use `V2Reveal` in `apps/web/features/landing-v2/components/v2-animated-elements.tsx`: a Framer Motion wrapper (opacity/transform only) that replays each time an element enters the viewport, enters against the scroll direction (tracked by one shared passive scroll listener), and supports a `delay` for staggering. `EditorialSectionLabel` uses it; under `prefers-reduced-motion` it renders in its final state with no motion.

## Product UI conventions

Product routes inside `AppShell` use a soft neutral canvas, rounded surfaces, neutral form fields, and shared controls. The refresh is enabled by `data-product-ui="refresh"` on the shell and `<html>` so portal dialogs inherit it; `/newsfeed` and `/messages` opt out, and the portaled work-chat sheet uses `data-product-ui="preserve"`. This keeps those distinct visual treatments while product pages adopt shared controls. The landing page keeps its own layout and marketing compositions while sharing the brand palette and common UI tokens.

- **Role and theme tokens.** Core palette and light/dark tokens live in `packages/ui/src/styles/globals.css`. `AppShell` sets `data-mode` on the shell and `<html>` only for non-marketing routes. Freelancer and admin modes use orange-to-coral accents; client mode uses yellow with dark foreground text. Product-specific button overrides, the admin active state, and `ModeBanner` are scoped to `[data-mode]`. The landing page uses the shared orange/coral brand tokens without inheriting a role mode. Its `Footer`, `WalletConnectTrigger`, and `PasskeySmartAccountCard` remain landing-owned.
- **Shared primitives.** `packages/ui/src/components/ui` owns buttons, inputs, textareas, selects, cards, badges, dialogs, progress, and `FileUploadZone`. Product refresh tokens set neutral field surfaces and rounded cards, dialogs, toast feedback, and controls. Prefer these primitives and semantic tokens (`bg-card`, `text-foreground`, `border-border`, `text-muted-foreground`) over new fixed colors. Filled orange primary buttons use the original orange-to-coral treatment with white labels; client mode keeps yellow buttons with dark labels. Text on any orange fill or gradient is white: freelancer/admin `--mode-on` is white (client keeps a dark `--mode-on` on yellow), and dark-mode `--primary-foreground` is white. Mode-specific focus rings remain visible against light and dark surfaces.
- **Dialogs.** Use `ResponsiveDialog` (`@repo/ui/responsive-dialog`): a centred dialog from 768px up, a bottom drawer below. The content container has no padding of its own. `ResponsiveDialogHeader`, `ResponsiveDialogBody` and `ResponsiveDialogFooter` are full-width sections divided by token borders. The header leaves room for the round close button, the body scrolls and spaces its children, and the footer holds the actions on a muted strip. Don't mix plain `Dialog*` parts into a `ResponsiveDialog`. The overlay is a light blurred scrim, and surfaces use `bg-card`.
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
