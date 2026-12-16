/**
 * One name for each money word, used on every page (agreed in Step 4).
 * Step 5 switches pages over to these; the plain-language hints for the same
 * words live in `PLAIN_TERMS` (term-hint.tsx).
 *
 * Old names this replaces: escrow, set aside payment, secure payment,
 * payment steps, funding payment hold.
 */
export const MONEY_WORDS = {
  /** The thing itself: the job's money locked in a Stellar smart contract. */
  paymentHold: "payment hold",
  /** Client action that puts the money in. */
  fund: "Fund Payment",
  /** Client action that pays the freelancer. */
  release: "Release Payment",
  /** First wallet approval: sets up the payment hold for this job. */
  createHoldStep: "Create Payment Hold",
  /** Second wallet approval: moves the money into it. */
  lockMoneyStep: "Lock the Money",
  /** Shown once both approvals succeed. */
  funded: "Payment Secured",
  released: "Payment Released",
  /** One line for why there are two approvals. */
  twoApprovalsWhy:
    "You'll approve twice in your wallet: once to set up the payment hold, once to move the money into it.",
} as const;
