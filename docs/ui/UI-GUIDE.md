# Highrable UI Guide

How to build and change screens in Highrable so they match the rest of the app. Read this before you add a page, a panel or a message.

Two companion files:

- [WORKFLOWS.md](WORKFLOWS.md) has the step-by-step plan for every multi-step task (posting a job, funding, sending work, disputes, admin settlement).
- This guide covers the parts every screen shares: modes, tokens, components, patterns and wording.

Source code wins over this guide. If they disagree, check the code, then fix this file.

## 1. The three modes

Every screen runs in one of three modes, set by `data-mode` on the page.

| Mode         | Who                                 | Accent                                   |
| ------------ | ----------------------------------- | ---------------------------------------- |
| `freelancer` | Finds work and gets paid            | Orange                                   |
| `client`     | Posts jobs and pays                 | Yellow, with dark text on filled buttons |
| `admin`      | Reviews disputes and manages admins | Same as freelancer                       |

Rules:

- Never write a mode's colour by hand. Use the `accent-*` tokens below; they switch with the mode.
- Pages that belong to one mode use `ModeGate`, which shows a clear message ("This Page Is for Client Mode") and a link back.
- `ModeBanner` under the top bar says which mode you're in. Don't add a second mode label on the page.
- Every change must be checked in all three modes, in light and dark themes.

## 2. Where things live

| What                                                             | Where                                                                                             |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Shared component library                                         | `packages/ui/src/components/highrable/` (`core`, `forms`, `modals`, `profile`, `social`, `admin`) |
| shadcn base controls (`Button`, `Select`, `Dialog`, `Checkbox`…) | `packages/ui/src/components/ui/`                                                                  |
| Tokens                                                           | `packages/ui/src/styles/tokens.css` (values) and `globals.css` (Tailwind names)                   |
| App-level shared pieces                                          | `apps/web/features/common` (page header, toasts, `TermHint`, `toFriendlyError`, `MONEY_WORDS`)    |
| Feature screens                                                  | `apps/web/features/<feature>/`                                                                    |

Import library components by path, for example:

```tsx
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { StatusBadge } from "@repo/ui/components/highrable/core/status-badge";
```

Before you build something new, look in `highrable/core` and `highrable/modals`. If a component almost fits, extend it there instead of copying it into a feature folder.

## 3. Tokens

Use tokens for every colour, radius and text size. No hex values, no `gray-500`, no `text-[13px]` in feature code. Light and dark themes come for free when you use tokens.

### Colour

| Use         | Classes                                                                                              |
| ----------- | ---------------------------------------------------------------------------------------------------- |
| Text        | `text-ink` (main), `text-ink-2` (secondary), `text-ink-3` (hints, meta)                              |
| Backgrounds | `bg-canvas` (page), `bg-surface` (cards), `bg-surface-sunken` (wells, table heads, inner panels)     |
| Borders     | `border-line`, `border-line-strong`                                                                  |
| Mode accent | `bg-accent-fill text-accent-on` (filled), `text-accent-text`, `bg-accent-soft`, `border-accent-line` |
| Status      | `{success,warning,danger,info}-{text,soft,line}`, plus `bg-danger-fill` for danger buttons           |
| Focus       | `outline-focus`                                                                                      |

Some older `--mode-*` and `--primary` tokens still exist for pages that weren't restyled. Don't use them in new code.

### Text sizes

| Class                           | Size          | Use                                |
| ------------------------------- | ------------- | ---------------------------------- |
| `text-page-title`               | 28px bold     | The one `h1` on a page             |
| `text-section-title`            | 18px semibold | Section and dialog titles          |
| `text-card-title`               | 16px semibold | Card and panel titles              |
| `text-body`                     | 15px          | Main reading text                  |
| `text-body-sm`                  | 14px          | Most UI text, notices, table cells |
| `text-label`                    | 14px medium   | Form labels                        |
| `text-caption`                  | 13px          | Hints, meta lines, timestamps      |
| `text-amount-lg`, `text-amount` | 32px, 16px    | Money figures                      |

Monospace (`font-mono`) is only for wallet addresses, transaction IDs and hashes.

### Shape and spacing

- Radius: `rounded-hr-sm` (6px, small chips), `rounded-hr-md` (10px, inputs, inner boxes), `rounded-hr-lg` (16px, cards and panels), `rounded-hr-xl` (24px, social cards). Pill buttons use `rounded-full`.
- Spacing goes in 4px steps (`gap-2`, `p-4`, `space-y-6`). Cards use `p-4` on phones and `p-5` from `sm` up.
- Keep content inside a bounded container (`max-w-3xl` for forms and reading pages, wider for dashboards and lists). Reading text stays under about 80 characters a line.

## 4. Components to reach for

| Need                             | Use                                                                              | Notes                                                                                                   |
| -------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Page title, description, actions | `ProductPageHero` (`features/common`)                                            | One per page                                                                                            |
| Card or panel                    | `Card` (`highrable/core/card`)                                                   | `variant="product"` for work pages, `"social"` for community pages                                      |
| Section title inside a page      | `SectionHeading`                                                                 | Has `action` for a button on the right                                                                  |
| Message on the page              | `Notice`                                                                         | `tone`: `info`, `success`, `warning`, `danger`, `neutral`. Optional `title` and `action`                |
| Status chip                      | `StatusBadge`                                                                    | `tone`: `neutral`, `info`, `success`, `warning`, `danger`. Text in Title Case                           |
| Empty list or page               | `EmptyState`                                                                     | Needs `icon`, `title`, one-line `description`, and usually one `action`. `size="page"` for a whole page |
| Loading                          | `PageLoadingState` (whole page), `SkeletonGroup` + `Skeleton` (sections)         | Skeletons match the shape of what's coming                                                              |
| Label and value pairs            | `DetailList`                                                                     | Job facts, payment details                                                                              |
| Row of numbers                   | `StatRow`                                                                        | Each item can have a `note`                                                                             |
| Form field                       | `Field` with `TextInput` / `TextArea` (`highrable/forms/text-input`) or `Select` | `Field` handles label, hint, error and "(Optional)"                                                     |
| Pick one of a few                | `ChoiceCard`, `SegmentedControl`                                                 |                                                                                                         |
| Confirm an action                | `ConfirmDialog`                                                                  | `tone="danger"` when money or access is removed. Use `pending` and `pendingLabel` while it runs         |
| General dialog / side sheet      | `Modal`, `SidePanel`                                                             |                                                                                                         |
| Wallet approval progress         | `TransactionProgress`                                                            | One line per approval                                                                                   |
| Money totals                     | `MoneySummary`                                                                   |                                                                                                         |
| Result of an important action    | `Outcome`                                                                        | Past tense title, what changed, what's next                                                             |
| Small icon box                   | `IconTile`                                                                       | `tone="accent"` follows the mode                                                                        |
| Explain a crypto or money word   | `TermHint` (`features/common`)                                                   | Terms live in `PLAIN_TERMS`                                                                             |
| Fold-away explanation            | `SafetyInfoDisclosure`                                                           |                                                                                                         |
| Toasts                           | `showSuccessToast`, `showWarningToast`, `showErrorToast` (`features/common`)     | Short, one sentence                                                                                     |

Buttons come from `packages/ui/src/components/ui/button.tsx`:

- `primary` (default) for the one main action. It already uses the mode accent.
- `outline` or `ghost` for everything else on the same screen.
- `danger` for removing money or access, always behind a `ConfirmDialog`.
- `highrableGradient` only for branded calls to action on marketing pages.

## 5. Page patterns

**Page layout.** `ProductPageHero` at the top, then sections. Each section is a `Card` or a `SectionHeading` with content below. Don't nest cards inside cards; use `bg-surface-sunken` for inner areas.

**One main button per screen.** It says exactly what happens: "Fund Payment", "Send Work", "Save Profile". Never "Continue" or "Submit".

**Loading, empty, error.** Every data area handles all three:

- Loading: skeletons in the shape of the content.
- Empty: `EmptyState` that says why it's empty and points to the next step.
- Error: `Notice tone="danger"` that says what went wrong and offers a fix, usually a Retry button.

**Errors.** Run thrown errors through `toFriendlyError(error, fallback)` before showing them. If you can't tell whether money moved, offer **Check Status**, never **Try Again**. Sending a payment twice is the worst failure.

**Confirm before anything final.** Funding, releasing, cancelling with money held, settling a dispute, and admin changes to people all use `ConfirmDialog`. The dialog says who gets what and whether it can be undone.

**Wallet approvals.** Before the wallet opens, say how many approvals there are and what each does (`MONEY_WORDS.twoApprovalsWhy`). While waiting, the button reads "Waiting for Your Wallet…" and the dialog can't be closed.

**Stellar links.** Every link to a transaction reads **View on Stellar** and opens in a new tab.

**Mobile.** Every page works at 390px wide:

- Forms stack to one column.
- Button rows wrap (`flex flex-wrap gap-2`).
- Tables become stacked rows or scroll inside their own box. The page never scrolls sideways.
- Touch targets are at least 40px tall.

## 6. Accessibility

- Every input has a visible label (`Field` does this). Placeholders are examples, not labels.
- Icon-only buttons have an `aria-label` in Title Case ("Upload Profile Photo").
- Two buttons on one screen never share a name. Prefer "Retry Timeline" and "Retry Actions" over two "Retry" buttons.
- Status changes that appear without a click use `role="status"` or `aria-live="polite"`. Errors use `role="alert"`.
- Keep the visible focus ring (`outline-focus`). Don't remove outlines.
- Colour is never the only signal. Status chips have words, and errors have text.
- Dialogs return focus to the button that opened them (the library dialogs do this).

## 7. Wording

### Money words

Use one name for each thing. The constants are in `apps/web/features/common/lib/money-words.ts` (`MONEY_WORDS`).

| Say                                  | For                                             | Don't say                                                                                |
| ------------------------------------ | ----------------------------------------------- | ---------------------------------------------------------------------------------------- |
| payment hold                         | The job's money locked in the Stellar contract  | escrow, set aside, secured payment                                                       |
| Fund Payment                         | Client puts money in                            | Secure Payment, Set Aside Payment                                                        |
| Create Payment Hold / Lock the Money | The two wallet approvals when funding           | Funding Payment Hold…                                                                    |
| Payment Secured                      | Status after funding                            | Verified Funded, Funds Protected                                                         |
| Release Payment / Payment Released   | Client pays the freelancer                      | Complete Escrow                                                                          |
| USDC                                 | The stablecoin, in labels, amounts and messages | digital dollar (only allowed as the explainer next to the USDC choice and in `TermHint`) |
| Quick Job                            | A one-payment job                               | Micro Gig, Gig                                                                           |
| Milestone Project                    | A job paid in milestones                        |                                                                                          |
| View on Stellar                      | Link to a transaction                           | View on Stellar Expert, Explorer                                                         |
| Highrable Reviewer                   | The admin, as participants see them             | Dispute admin, Moderator                                                                 |

Admin screens can say "escrow" when they mean the Stellar contract itself or Highrable's saved copy of it. Everywhere else it's "payment hold".

Stored values don't change with the wording. `micro_gig`, `escrow` in field names, and backend-generated text stay as they are.

### Style

- **Title Case** for page titles, section titles, buttons, tabs, labels and badges: "Send Change Request", "Why You Can or Can't Cancel".
- **Sentence case** for sentences: messages, hints, descriptions, notices.
- Short sentences in active voice. Say who does what: "Highrable checks it again when you fund a payment."
- Plain words. Write "send", not "submit"; "couldn't", not "could not"; "Stellar", not "on-chain".
- No "Please". No dashes as punctuation, no "&", no "->". Use "to" or "and".
- Don't show internal names to users: no Convex, registry record, reconciliation, transaction hash, env variable names or function names.
- Loading text ends with "…" (one character): "Saving…", "Waiting for Your Wallet…".
- Errors say what happened and what to do next: "Couldn't load disputes. Try again."
- Success messages use the same words as the button: "Send Change Request" leads to "Change request sent."
- Don't change the meaning of anything about payments, fees or stablecoins when rewording. If unsure, ask.

## 8. Checking a UI change

Before you commit a screen change:

1. Look at the screen in **Freelancer**, **Client** and **Admin** mode, in light and dark, and at 390px wide.
2. Check its loading, empty and error states, not only the happy path.
3. From `apps/web`, run `npx tsc --noEmit -p .` and `npx oxlint`.
4. Run `npx vitest run`. Many tests look for exact text. When you change wording, update the test to the new text. Don't loosen the test.
5. From the repo root, run `pnpm build`.
6. Don't change hooks, mutations, contract calls or validation rules as part of a UI change. If a look or wording change needs one, raise it first.
7. Update the affected notes in `docs/obsidian/` (usually `frontend/Feature Slices.md` and the changelog).
