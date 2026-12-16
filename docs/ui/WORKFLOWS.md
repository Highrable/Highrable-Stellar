# Highrable Workflows

The plan for every multi-step task in Highrable: what each step shows, its one main button, the hints for people new to crypto, what to confirm, what success says, and how errors read. Step 5 builds pages to match this file. It changes only look, layout, wording and order on screen; no contract call, mutation or rule changes.

Applies to all three modes: **Freelancer** (orange accent), **Client** (yellow accent), **Admin** (freelancer accent).

## Rules for every workflow

1. **Show where you are.** A step indicator with names and "Step 2 of 4" (`StepFlow` from `@repo/ui/components/highrable/core/steps`, or the existing `FormStepper` / `FormStepNav` on forms).
2. **One step at a time.** Show only the fields that step needs. Earlier answers appear as a short summary, not as open fields.
3. **One main button per screen.** Everything else is `outline` or `ghost`. The main button says exactly what happens ("Fund Payment", not "Continue").
4. **Back never loses work.** Going back keeps everything typed. Long forms save a draft on the device (see Post a Job).
5. **Plain words for money.** Use `TermHint` the first time a money or crypto word appears on a screen. Use the words in the vocabulary table below and no others.
6. **Confirm before anything final.** Funding, releasing payment, cancelling with money held, settling a dispute and admin actions on people all get a `ConfirmDialog` with a summary of exactly what will happen, who gets what, and whether it can be undone.
7. **Say what happened and what's next.** After an important action, show `Outcome` with a title in past tense ("Payment Secured"), one line on what changed, and "What happens next".
8. **Errors say what, how to fix, and whether money moved.** Use `toFriendlyError` (`apps/web/features/common/lib/friendly-error.ts`). If the outcome is uncertain, offer **Check Status**, never **Try Again**: sending a payment twice is the worst failure.
9. **Empty pages point somewhere.** `EmptyState` with one sentence on why it's empty and one button to the next useful thing.
10. **Wallet approvals are explained before they happen.** Before the wallet pops up, say how many approvals there will be and what each does. While waiting, the button reads "Waiting for Your Wallet…" and Close is disabled.

## Money vocabulary

One name per thing. Constants in `apps/web/features/common/lib/money-words.ts`; hints in `PLAIN_TERMS` (`apps/web/features/common/components/term-hint.tsx`).

| Use                 | For                                                | Replaces                                                  |
| ------------------- | -------------------------------------------------- | --------------------------------------------------------- |
| payment hold        | The job's money locked in a Stellar smart contract | escrow, set aside payment, secured payment, payment steps |
| Fund Payment        | Client button that puts money into the hold        | Set Aside Payment, Secure Payment                         |
| Create Payment Hold | First wallet approval (sets up the hold)           | Setting Aside Payment…                                    |
| Lock the Money      | Second wallet approval (moves the money in)        | Funding Payment Hold…                                     |
| Payment Secured     | Success after both approvals                       | —                                                         |
| Release Payment     | Client button that pays the freelancer             | Confirm & Release                                         |
| Payment Released    | Success after release                              | —                                                         |
| USDC                | The digital dollar jobs are paid in                | stablecoin (keep as the hint's explanation only)          |
| network fee         | Stellar's small charge, paid in XLM                | gas, transaction fee                                      |
| wallet approval     | Confirming a request in your wallet                | signature, signing                                        |

Why two approvals (one line, shown before funding): "You'll approve twice in your wallet: once to set up the payment hold, once to move the money into it."

New hint terms: `paymentHold`, `usdc`, `networkFee`, `walletApproval`, `twoApprovals`. Existing hints are unchanged.

## Friendly errors

`toFriendlyError(error, fallback)` returns `{ kind, title, description, fix, moneyMoved, action }`.

| Kind               | Title                       | Money moved          | Main button                 |
| ------------------ | --------------------------- | -------------------- | --------------------------- |
| declined           | Declined in Your Wallet     | no                   | Try Again                   |
| not-enough-usdc    | Not Enough USDC             | no                   | Convert XLM to USDC         |
| not-enough-xlm     | Not Enough XLM for Fees     | no                   | Try Again                   |
| no-usdc-trustline  | Wallet Not Set Up for USDC  | no                   | Turn On USDC                |
| account-not-funded | Wallet Not Set Up Yet       | no                   | Try Again                   |
| wrong-wallet       | Wrong Wallet Connected      | no                   | Connect Wallet              |
| wrong-network      | Wallet on the Wrong Network | no                   | Try Again                   |
| uncertain          | Still Confirming            | unknown              | Check Status                |
| already-done       | Already Done                | no                   | Refresh                     |
| network            | Couldn't Reach Stellar      | not claimed          | Refresh                     |
| failed-on-chain    | Stellar Didn't Accept This  | no (fee may be used) | Try Again                   |
| unknown            | Something Went Wrong        | not claimed          | — (today's message is kept) |

Form errors stay next to the field they belong to, in sentence case, and say how to fix it ("Add a budget of at least 1 USDC.").

---

## Freelancer

### Sign up

Steps: **Choose Your Role → Set Up Your Profile → Connect Your Wallet → Register on Stellar**

| Step                  | Shows                                    | Main button            | Hints                      |
| --------------------- | ---------------------------------------- | ---------------------- | -------------------------- |
| 1 Choose Your Role    | Two `ChoiceCard`s: Freelancer, Client    | Continue as Freelancer | —                          |
| 2 Set Up Your Profile | Name, headline, skills (`SkillsInput`)   | Save Profile           | —                          |
| 3 Connect Your Wallet | Passkey (recommended) or external wallet | Create Passkey Wallet  | wallet, passkey, testnet   |
| 4 Register on Stellar | One line on why; the network fee note    | Register Wallet        | walletApproval, networkFee |

- Back keeps the role and profile fields.
- Success: `Outcome` "You're Set Up". Next: "Add work to your portfolio and browse open jobs." Buttons: Browse Jobs (main), Finish Profile.
- Errors: wallet errors via `toFriendlyError`; account-not-funded explains Friendbot on testnet.
- Today: registration lives on a dashboard card, separate from onboarding. Step 5 shows it as step 4 of the same flow and keeps the dashboard card for people who skipped it.

### Apply to a job

Steps: **Read the Job → Write Your Proposal → Review & Send**

- Step 1 main button: Apply. Shows budget, deadline, revisions, and "The client funds a payment hold before you start" with the `paymentHold` hint.
- Step 2: cover note and (optional) links. Main button: Review Proposal.
- Step 3: summary of what the client will see. Main button: Send Proposal.
- Success: "Proposal Sent". Next: "The client reviews proposals. You'll get a notification if you're picked." Button: Back to Jobs.
- Empty state (Applied Jobs): "No applications yet. Find a job that fits your skills." Button: Browse Jobs.

### Submit work

Steps: **Upload Preview → Client Reviews → Send Final Work**

- Rename on screen only: "Submit Preview" stays; "Submit Proof" → "Send Final Work"; "Ready for Network Recording" → "Recording on Stellar"; "Retry network recording" → "Check Status" (it never resubmits; see the recovery rules in code).
- Each step says what the client sees and how many revisions are left ("2 revisions left").
- Success after preview: "Preview Sent". Next: "The client can accept it or ask for changes."
- Success after final: "Work Delivered". Next: "When the client approves, the payment is released to your wallet."
- Errors: file too large / wrong type next to the upload field with the limit; chain errors via `toFriendlyError`.

### Get paid

No form; a status the freelancer watches.

- Job page shows a `StepFlow`: Payment Secured → Work Delivered → Payment Released.
- When released: `Outcome` "Payment Released" with the amount in USDC and a link to the receipt. Next: "The money is in your wallet. You can keep it as USDC or convert it."
- Empty state (Payouts): "No payments yet. Payments show here once a client releases them." Button: Browse Jobs.

### Empty dashboard (new freelancer)

Replace five stat boxes at 0 with a `ProfileChecklist`: Add a Photo, Write a Headline, Add Skills, Add Portfolio Work, Register Your Wallet. Main button: the first unfinished item. Stats appear once there's at least one application.

---

## Client

### Sign up

Same as freelancer, with **Continue as Client** and step 2 asking for a name and (optional) company. Success: "You're Set Up". Next: "Post your first job." Button: Post a Job.

### Post a job

Steps (already in the form): **Job Type → Describe the Work → Budget & Payment → Review & Post**

| Step                | Shows                                           | Main button                       | Hints                           |
| ------------------- | ----------------------------------------------- | --------------------------------- | ------------------------------- |
| 1 Job Type          | Quick job or milestone project (`ChoiceCard`)   | Next                              | milestone                       |
| 2 Describe the Work | Title, description, files, deadline             | Next                              | —                               |
| 3 Budget & Payment  | Budget in USDC, revisions; option to fund now   | Next                              | usdc, paymentHold, twoApprovals |
| 4 Review & Post     | Everything in a summary; edit links per section | Post Job (or Post & Fund Payment) | networkFee                      |

- **Drafts (built in Step 4):** saved on this device after every change, one per wallet, and restored when the form is opened again empty. A small line under the form says "Saved on this device." with a **Start Over** link after a restore. Attached files can't be saved, so it says so when files are attached. The "fund now" choice is never restored. The draft is deleted once the job is posted. Code: `apps/web/features/marketplace/lib/create-job-draft.ts`.
- If "fund now" is on, step 4 uses the Fund Payment confirm summary below before the wallet opens.
- Success: "Job Posted". Next: "Freelancers can apply now. You'll review proposals on the job page." Buttons: View Job (main), Post Another.

### Hire a freelancer

Today one click on "Select" hires immediately, and applicants are shown by wallet address.

- Applicant cards show name, avatar, headline and proposal (`PersonRow`); wallet address only in details.
- Main button per applicant: **Hire**. Opens `ConfirmDialog` "Hire {name}?":
  - Job, amount in USDC, deadline.
  - "Other applicants will be told the job is filled."
  - If the payment hold is already funded: "This needs one wallet approval to assign the payment hold to {name}."
- Success: "{name} Hired". Next: "Send the agreement so {name} can accept it and start."
- Empty state: "No proposals yet. Share the job link to reach more freelancers." Button: Copy Link.

### Fund the payment

Component: `FundPaymentModal`.

1. **Review** — `MoneySummary`: job, freelancer, paid in USDC, network fee note, total. Balance check. Line: "You'll approve twice in your wallet…". Notice: "The money waits in a Stellar smart contract, not with Highrable. It goes to {name} when you approve the work, or is returned or split under the cancellation and dispute rules." Main button: **Fund Payment**. If the balance is short: main button disabled, "You need {shortBy} more USDC", button Convert XLM to USDC.
2. **Approvals** — `TransactionProgress`: Create Payment Hold → Lock the Money, each with Waiting for Your Wallet / Sending / Confirming. Close disabled; "Keep this window open until it finishes."
3. **Success** — "Payment Secured". Next: "{name} can start work. You'll be asked to review it when it's delivered." Buttons: Back to Job (main), View Receipt.
4. **Failed** — the failed step marked, `toFriendlyError` message with money status. Try Again, or Check Status when uncertain.

If the first approval succeeded and the second didn't, the review screen says "The payment hold is set up. One more approval moves the money in." and the main button is **Lock the Money**.

### Review work and release payment

Steps: **Review Preview → Accept or Ask for Changes → Release Payment**

- Preview step: two buttons with one main: **Accept as Final** (main), Request Changes (outline; shows revisions left).
- Release opens `ConfirmDialog` "Release Payment to {name}?":
  - Amount in USDC going to {name}'s wallet.
  - "This can't be undone."
  - Rating and short feedback (optional; already in the dialog today).
  - Button: **Release Payment**.
- Success: "Payment Released". Next: "{name} has been paid. Your rating appears on their profile." Buttons: Back to Job, Post Another Job.

### Cancel a job

- Before hiring/funding: `ConfirmDialog` "Cancel This Job?" — "Applicants will be told. Nothing was paid." Button: Cancel Job (danger).
- With a payment hold: request flow (reason → details → review). The summary says who must agree and what happens to the money **using the rules the app already applies**; this file does not restate them until they're verified (see Open Items).
- Success: "Cancellation Requested". Next: "{name} has {n} days to respond. If you don't agree, either of you can open a dispute."

### Empty dashboard (new client)

"You haven't posted a job yet. Describe the work, set a budget in USDC, and freelancers can apply." Button: Post a Job. If a draft exists: "You have an unfinished job post." Button: Continue Draft.

---

## Both freelancer and client

### Accept the agreement

Steps: **Client Sends → Freelancer Reviews → Both Locked**

- Freelancer sees the terms as a `DetailList` (scope, amount, deadline, revisions). Main button: **Accept Agreement**; secondary: Ask for Changes.
- Client's main button after acceptance: **Lock Agreement**, with confirm: "Once locked, these terms are used if there's a dispute."
- "Abandon / Choose Another Freelancer" becomes **Choose Another Freelancer** (outline, with confirm).
- Success: "Agreement Locked". Next for client: "Fund the payment so work can start." Next for freelancer: "You'll be notified when the payment is secured."

### Open a dispute

Steps: **What Went Wrong → Evidence → Review & Open**

- Step 1: title and reason (`ChoiceCard` list). Step 2: description and related revisions/files. Step 3: summary.
- Confirm text: "A Highrable reviewer will look at both sides. The payment hold is frozen until it's settled." Main button: **Open Dispute**.
- Success: "Dispute Opened". Next: "The other side can add their evidence. A reviewer usually responds within {n} days." (Leave out the time if it isn't defined.)
- Errors via `toFriendlyError`; form errors next to fields.

---

## Admin

Admin copy can be more direct. Every action on a person or money gets a confirm summary.

### Settle a dispute

Component: `SettlementPanel` with `CaseHeader`, `PartiesPanel`, `CaseTimeline`, `EvidenceList`, `InternalNote`.

1. **Claim Case** (main until claimed).
2. Review evidence. Split with a slider and amounts in USDC (not basis points; basis points are converted in code).
3. Decision note (required): "Explain the decision to both sides."
4. Confirm "Settle This Dispute?": freelancer gets X USDC, client gets Y USDC, "This runs on Stellar and can't be undone." Button: **Settle Dispute**.

- Success: "Dispute Settled". Next: "Both sides are notified with your note."
- Uncertain outcome: "Check Status" only. Recovery checks the saved transaction and never resubmits.

### Give or take away dispute access

- List of admins with role badges. Main button: **Add Reviewer**.
- Removing access: `ConfirmDialog` tone danger, "Remove {name}'s dispute access? They won't see open cases." Button: **Remove Access**.
- Success toast: "Access Removed" / "Reviewer Added".
- Empty: "No reviewers yet. Add someone to help settle disputes."

### User review and reports (no pages yet)

Components are ready (`AccountReview`, `ReportDialog`, `FilterBar`). When pages are built: every action on an account (warn, suspend, restore) uses a confirm summary with the reason, shown to the person affected. Not part of Step 5 unless the pages are added.

---

## Open items to verify before Step 5 copy is final

- Cancellation money rules (refund, split, timing) as enforced by the contract and `features/cancellations`. Copy must match exactly.
- Dispute response times, if any are defined.
- Which wallets pay their own network fee and which are covered (passkey relayer setups). Fee copy says "may" until confirmed.
- The existing `escrow` hint still says the money is released "only when the work is approved". It was left unchanged as agreed; the new `paymentHold` hint gives the full picture. Step 6 can align them.
- Browser `confirm()` is used for three deletes; Step 5 replaces them with `ConfirmDialog`.
