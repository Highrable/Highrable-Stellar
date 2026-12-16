/**
 * Turns an error from a wallet, Stellar or Convex call into words people can
 * act on: what happened, how to fix it, and whether any money moved.
 *
 * - Builds on the messages the app already produces (`normalizeStellarError`,
 *   `UsdcTrustlineError`, `PathPaymentError`, `StellarTransactionPendingError`).
 *   Errors are recognised by `name` and `code`, so this file imports no
 *   Stellar code and is safe anywhere.
 * - Anything it doesn't recognise keeps today's text (`getReadableErrorMessage`).
 * - `moneyMoved: "unknown"` means the outcome is uncertain: show Check Status,
 *   never send it again automatically.
 * - Presentational only: it changes no behaviour and is not wired into pages
 *   until Step 5.
 */

import { getReadableErrorMessage } from "@/features/marketplace/lib/errors";

export type TFriendlyErrorKind =
  | "declined"
  | "not-enough-usdc"
  | "not-enough-xlm"
  | "no-usdc-trustline"
  | "account-not-funded"
  | "wrong-wallet"
  | "wrong-network"
  | "uncertain"
  | "already-done"
  | "network"
  | "failed-on-chain"
  | "unknown";

export type TFriendlyErrorAction =
  | "retry"
  | "check-status"
  | "connect-wallet"
  | "top-up"
  | "add-usdc"
  | "refresh";

export interface IFriendlyError {
  readonly kind: TFriendlyErrorKind;
  /** Short, Title Case. */
  readonly title: string;
  /** What happened, in a sentence. */
  readonly description: string;
  /** How to fix it, in a sentence. */
  readonly fix?: string;
  /** "no" = nothing was sent; "unknown" = check before trying again. */
  readonly moneyMoved?: "no" | "unknown";
  /** The one button that helps most. */
  readonly action?: TFriendlyErrorAction;
}

const NO_MONEY = "No money was moved.";

type TErrorish = { name?: unknown; code?: unknown; message?: unknown };

function readName(error: unknown): string {
  return typeof error === "object" &&
    error !== null &&
    typeof (error as TErrorish).name === "string"
    ? ((error as TErrorish).name as string)
    : "";
}

function readCode(error: unknown): string {
  return typeof error === "object" &&
    error !== null &&
    typeof (error as TErrorish).code === "string"
    ? ((error as TErrorish).code as string)
    : "";
}

const has = (text: string, ...needles: readonly string[]) =>
  needles.some((needle) => text.includes(needle));

const DECLINED: IFriendlyError = {
  kind: "declined",
  title: "Declined in Your Wallet",
  description: `You declined the request in your wallet. ${NO_MONEY}`,
  fix: "Try again and approve it in your wallet when you're ready.",
  moneyMoved: "no",
  action: "retry",
};

const UNCERTAIN: IFriendlyError = {
  kind: "uncertain",
  title: "Still Confirming",
  description:
    "Stellar hasn't confirmed this yet, so it may still go through. Sending it again could do it twice.",
  fix: "Check the status before you try again.",
  moneyMoved: "unknown",
  action: "check-status",
};

const NOT_ENOUGH_XLM: IFriendlyError = {
  kind: "not-enough-xlm",
  title: "Not Enough XLM for Fees",
  description: `Your wallet needs a little XLM to pay the Stellar network fee. ${NO_MONEY}`,
  fix: "Add a small amount of XLM to your wallet, then try again.",
  moneyMoved: "no",
  action: "retry",
};

const ACCOUNT_NOT_FUNDED: IFriendlyError = {
  kind: "account-not-funded",
  title: "Wallet Not Set Up Yet",
  description: `This wallet isn't active on Stellar yet. ${NO_MONEY}`,
  fix: "Add some XLM to activate it (on testnet, use Fund Testnet Account in the wallet menu), then try again.",
  moneyMoved: "no",
  action: "retry",
};

const NO_TRUSTLINE: IFriendlyError = {
  kind: "no-usdc-trustline",
  title: "Wallet Not Set Up for USDC",
  description: `Your wallet has to accept USDC before it can hold or receive it. ${NO_MONEY}`,
  fix: "Turn on USDC in your wallet (one approval), then try again.",
  moneyMoved: "no",
  action: "add-usdc",
};

const WRONG_NETWORK: IFriendlyError = {
  kind: "wrong-network",
  title: "Wallet on the Wrong Network",
  description: `Your wallet is set to a different Stellar network than Highrable. ${NO_MONEY}`,
  fix: "Switch your wallet to the same network, then try again.",
  moneyMoved: "no",
  action: "retry",
};

const NETWORK: IFriendlyError = {
  kind: "network",
  title: "Couldn't Reach Stellar",
  description: "The connection to the Stellar network dropped.",
  fix: "Check your connection, refresh the page to see where things stand, then try again.",
  action: "refresh",
};

function fromTrustlineError(code: string): IFriendlyError | null {
  switch (code) {
    case "USER_REJECTED":
      return DECLINED;
    case "ACCOUNT_NOT_FUNDED":
      return ACCOUNT_NOT_FUNDED;
    case "INSUFFICIENT_XLM":
      return NOT_ENOUGH_XLM;
    case "WRONG_NETWORK":
      return WRONG_NETWORK;
    case "NETWORK_FAILURE":
      return NETWORK;
    case "CONFIRMATION_DELAYED":
      return UNCERTAIN;
    default:
      return null;
  }
}

function fromPathPaymentError(code: string): IFriendlyError | null {
  switch (code) {
    case "USER_REJECTED":
      return DECLINED;
    case "INSUFFICIENT_XLM":
      return NOT_ENOUGH_XLM;
    case "TRUSTLINE_MISSING":
      return NO_TRUSTLINE;
    case "NETWORK_MISMATCH":
      return WRONG_NETWORK;
    case "HORIZON_FAILURE":
      return NETWORK;
    case "TIMEOUT":
      return UNCERTAIN;
    case "NO_ROUTE":
      return {
        kind: "unknown",
        title: "Can't Convert Right Now",
        description: `There's no XLM to USDC route on Stellar at the moment. ${NO_MONEY}`,
        fix: "Try a smaller amount, or try again later.",
        moneyMoved: "no",
        action: "retry",
      };
    case "PATH_CHANGED":
      return {
        kind: "unknown",
        title: "Price Changed",
        description: `The conversion price moved before it went through. ${NO_MONEY}`,
        fix: "Review the new price and try again.",
        moneyMoved: "no",
        action: "retry",
      };
    default:
      return null;
  }
}

/**
 * @param fallback What to say when the error has no message at all, e.g.
 *   "Couldn't fund the payment."
 */
export function toFriendlyError(error: unknown, fallback: string): IFriendlyError {
  const name = readName(error);
  const code = readCode(error);

  if (name === "StellarTransactionPendingError") return UNCERTAIN;
  if (name === "UsdcTrustlineError") {
    const mapped = fromTrustlineError(code);
    if (mapped) return mapped;
  }
  if (name === "PathPaymentError") {
    const mapped = fromPathPaymentError(code);
    if (mapped) return mapped;
  }

  const original = getReadableErrorMessage(error, fallback);
  const text = original.toLowerCase();

  // Checked first: these messages end with another error's text.
  if (has(text, "remains pending", "has not confirmed transaction")) return UNCERTAIN;
  if (
    has(text, "but local escrow bookkeeping", "but the local escrow record could not be updated")
  ) {
    return {
      kind: "uncertain",
      title: "Done on Stellar, Not Yet Recorded",
      description:
        "Stellar confirmed this, but Highrable didn't finish recording it. Don't send it again.",
      fix: "Check the status, then refresh the page. If it still looks wrong, contact support.",
      moneyMoved: "unknown",
      action: "check-status",
    };
  }

  if (
    has(
      text,
      "signing was rejected",
      "user rejected",
      "user declined",
      "request rejected",
      "cancelled by user",
      "canceled by user",
      "notallowederror",
    )
  ) {
    return DECLINED;
  }

  if (
    has(
      text,
      "timed out",
      "timeout",
      "check the explorer",
      "not confirmed yet",
      "remains pending",
      "check its status",
    )
  ) {
    return UNCERTAIN;
  }

  if (has(text, "op_no_trust", "trustline", "no trust")) return NO_TRUSTLINE;

  if (
    has(text, "insufficient balance", "underfunded", "op_underfunded", "not enough usdc") ||
    (has(text, "balance") && has(text, "not within the allowed range"))
  ) {
    return {
      kind: "not-enough-usdc",
      title: "Not Enough USDC",
      description: `Your wallet doesn't have enough USDC for this. ${NO_MONEY}`,
      fix: "Add USDC to your wallet, or convert some XLM to USDC, then try again.",
      moneyMoved: "no",
      action: "top-up",
    };
  }

  if (has(text, "insufficient xlm", "op_low_reserve", "tx_insufficient_fee", "insufficient fee")) {
    return NOT_ENOUGH_XLM;
  }

  if (has(text, "account is not funded", "account not found")) return ACCOUNT_NOT_FUNDED;

  if (has(text, "wrong wallet", "not authorized", "unauthorized")) {
    return {
      kind: "wrong-wallet",
      title: "Wrong Wallet Connected",
      description: `This step has to be approved by a different wallet. ${NO_MONEY}`,
      fix: "Connect the wallet you used for this job, then try again.",
      moneyMoved: "no",
      action: "connect-wallet",
    };
  }

  if (has(text, "network mismatch", "wrong network", "different network")) return WRONG_NETWORK;

  if (has(text, "not in the required status", "invalid status", "invalidstatus", "already")) {
    return {
      kind: "already-done",
      title: "Already Done",
      description: `This step was already completed, or the job has moved on. ${NO_MONEY}`,
      fix: "Refresh the page to see where things stand.",
      moneyMoved: "no",
      action: "refresh",
    };
  }

  if (has(text, "failed to fetch", "network error", "networkerror", "econnreset", "load failed")) {
    return NETWORK;
  }

  if (has(text, "simulation failed")) {
    return {
      kind: "failed-on-chain",
      title: "Stellar Didn't Accept This",
      description: `Stellar checked this before sending it and it wouldn't go through. Nothing was sent. (${original})`,
      fix: "Refresh the page and try again. If it keeps happening, contact support with this message.",
      moneyMoved: "no",
      action: "retry",
    };
  }

  if (has(text, "on-chain transaction failed", "tx_failed")) {
    return {
      kind: "failed-on-chain",
      title: "Stellar Didn't Accept This",
      description: `The Stellar network turned this down, so the payment didn't move. Only the small network fee may have been used. (${original})`,
      fix: "Refresh the page and try again. If it keeps happening, contact support with this message.",
      moneyMoved: "no",
      action: "retry",
    };
  }

  return {
    kind: "unknown",
    title: "Something Went Wrong",
    description: original,
  };
}
