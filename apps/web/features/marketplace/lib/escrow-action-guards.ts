import { getWalletNetworkMismatchMessage } from "@/core/wallet/config";

import type { TActorRole } from "@/features/marketplace/types";
import type { TConvexDoc } from "@repo/convex-client";

export type TEscrowActionGuardAction =
  | "create_escrow"
  | "fund_escrow"
  | "submit_work"
  | "release_payment"
  | "cancel_escrow"
  | "mark_disputed";

export type TEscrowActionGuardResult = {
  canAct: boolean;
  reason: string | null;
  warning: string | null;
};

type TWalletActionContext = {
  isConnected: boolean;
  isOnConfiguredNetwork: boolean;
  isFunded: boolean | null;
  canWriteContracts?: boolean;
  writeRestrictionReason?: string | null;
  walletType?: "external_wallet" | "passkey_smart_account" | null;
};

type TEscrowActionGuardInput = {
  action: TEscrowActionGuardAction;
  role: TActorRole;
  job: TConvexDoc<"jobs">;
  escrow: TConvexDoc<"escrows"> | null | undefined;
  wallet: TWalletActionContext;
};

function blocked(reason: string, warning: string | null = null): TEscrowActionGuardResult {
  return {
    canAct: false,
    reason,
    warning,
  };
}

function allowed(warning: string | null = null): TEscrowActionGuardResult {
  return {
    canAct: true,
    reason: null,
    warning,
  };
}

function wrongIdentityMessage(input: TEscrowActionGuardInput, fallback: string): string {
  return input.wallet.walletType === "passkey_smart_account"
    ? "This job was created with a different wallet identity."
    : fallback;
}

function getWalletGuardResult(input: TEscrowActionGuardInput): TEscrowActionGuardResult | null {
  if (!input.wallet.isConnected) {
    return blocked("Connect a Stellar wallet to continue.");
  }

  if (input.wallet.canWriteContracts === false) {
    return blocked(
      input.wallet.writeRestrictionReason ??
        "This wallet can't approve payment hold actions right now.",
    );
  }

  if (!input.wallet.isOnConfiguredNetwork) {
    return blocked(getWalletNetworkMismatchMessage("continuing"));
  }

  if (input.wallet.isFunded === false) {
    return blocked(
      "Add free test XLM to your account first. Use Fund Testnet Account in the wallet menu.",
    );
  }

  return null;
}

export function getEscrowActionGuard(input: TEscrowActionGuardInput): TEscrowActionGuardResult {
  const walletGuardResult = getWalletGuardResult(input);
  if (walletGuardResult) {
    return walletGuardResult;
  }

  switch (input.action) {
    case "create_escrow": {
      if (input.role !== "client") {
        return blocked(wrongIdentityMessage(input, "Only the client wallet can create escrow."));
      }

      if (input.escrow) {
        return blocked("This job already has a payment hold.");
      }

      if (input.job.status !== "selected") {
        return blocked("Choose a freelancer before you create the payment hold.");
      }

      return allowed();
    }

    case "fund_escrow": {
      if (input.role !== "client") {
        return blocked(wrongIdentityMessage(input, "Only the client wallet can fund escrow."));
      }

      if (!input.escrow || input.escrow.status !== "created") {
        return blocked("Create the payment hold before you fund it.");
      }

      return allowed(
        "Funding moves the money into the payment hold on Stellar, so the freelancer can start work.",
      );
    }

    case "submit_work": {
      if (!input.job.selectedFreelancerWallet) {
        return blocked("A freelancer must be selected before work can be submitted.");
      }

      if (input.role !== "selectedFreelancer") {
        return blocked(
          wrongIdentityMessage(input, "Only the selected freelancer can submit work."),
        );
      }

      if (!input.escrow || input.escrow.status !== "funded") {
        return blocked("The payment hold must show Payment Secured before work can be sent.");
      }

      return allowed();
    }

    case "release_payment": {
      if (!input.job.selectedFreelancerWallet) {
        return blocked("A freelancer must be selected before payment can be released.");
      }

      if (input.role !== "client") {
        return blocked(wrongIdentityMessage(input, "Only the client wallet can release payment."));
      }

      if (!input.escrow || input.escrow.status !== "submitted") {
        return blocked("Payment can be released only after submitted work is reviewed.");
      }

      return allowed();
    }

    case "cancel_escrow": {
      if (input.role !== "client") {
        return blocked(wrongIdentityMessage(input, "Only the client wallet can cancel escrow."));
      }

      if (
        !input.escrow ||
        (input.escrow.status !== "created" && input.escrow.status !== "funded")
      ) {
        return blocked("The payment hold can be cancelled only before work is sent.");
      }

      return allowed();
    }

    case "mark_disputed": {
      if (!input.job.selectedFreelancerWallet) {
        return blocked("Choose a freelancer before you open a dispute.");
      }

      if (input.role !== "client" && input.role !== "selectedFreelancer") {
        return blocked(
          wrongIdentityMessage(
            input,
            "Only the client or the chosen freelancer can open a dispute.",
          ),
        );
      }

      if (
        !input.escrow ||
        (input.escrow.status !== "funded" && input.escrow.status !== "submitted")
      ) {
        return blocked(
          "A dispute can be opened only after funding and before the payment is released.",
        );
      }

      return allowed();
    }

    default: {
      return blocked("This payment hold action isn't available.");
    }
  }
}
