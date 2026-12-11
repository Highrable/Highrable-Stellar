"use client";

import { ESCROW_CONTRACT_ID, STELLAR_NETWORK_PASSPHRASE } from "@/core/config/stellar-contracts";
import { api } from "@repo/convex-client";
import { useAction } from "convex/react";
import { useCallback, useState } from "react";

import type { TConvexDoc } from "@repo/convex-client";

export type TSyncResult = {
  ok: boolean;
  changed?: boolean;
  escrowId?: string;
  previousStatus?: string;
  newStatus?: string;
  reason?: string;
  errorMessage?: string;
};

type TSyncState = {
  isSyncing: boolean;
  syncResult: TSyncResult | null;
};

const INITIAL_SYNC_STATE: TSyncState = {
  isSyncing: false,
  syncResult: null,
};

function formatSyncMessage(result: TSyncResult): string {
  if (!result.ok) {
    switch (result.reason) {
      case "convex_escrow_not_found":
        return "Couldn't find this payment hold in Highrable.";
      case "sync_failed":
        return result.errorMessage
          ? `Couldn't refresh from Stellar: ${result.errorMessage}`
          : "Couldn't save the refresh. Try again.";
      case "onchain_escrow_not_found":
        return "Couldn't find this payment hold on Stellar.";
      case "onchain_read_failed":
        return result.errorMessage
          ? `Couldn't read this payment hold on Stellar. ${result.errorMessage}`
          : "Couldn't read this payment hold on Stellar.";
      case "onchain_completion_not_found":
        return "The review record isn't on Stellar yet.";
      case "unsafe_status_downgrade":
        return `Not updated: the Stellar status (${result.newStatus ?? "unknown"}) is older than the current status (${result.previousStatus ?? "unknown"}).`;
      case "missing_env_config":
        return `Refreshing isn't set up on this server. ${result.errorMessage ?? ""}`.trim();
      case "unknown_onchain_status":
        return "Stellar returned a payment hold status Highrable doesn't know.";
      case "already_exists":
        return "The review record is already up to date.";
      default:
        return result.errorMessage
          ? `Couldn't refresh from Stellar: ${result.errorMessage}`
          : "Couldn't refresh from Stellar. Try again.";
    }
  }

  if (result.reason === "already_up_to_date") {
    return "Already up to date with Stellar.";
  }

  if (!result.changed) {
    return "Already up to date with Stellar.";
  }

  if (result.previousStatus && result.newStatus) {
    return `Updated from "${result.previousStatus}" to "${result.newStatus}".`;
  }

  return "Up to date with Stellar.";
}

export function useSyncActions({ escrow }: { escrow: TConvexDoc<"escrows"> | null | undefined }) {
  const [state, setState] = useState<TSyncState>(INITIAL_SYNC_STATE);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const syncEscrowStatusAction = useAction((api as any).sync.syncEscrowStatus);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const syncReputationRecordAction = useAction((api as any).sync.syncReputationRecord);

  const syncEscrowStatus = useCallback(async (): Promise<TSyncResult | null> => {
    if (!escrow?.escrowId) {
      return null;
    }

    setState({ isSyncing: true, syncResult: null });

    try {
      const result = (await syncEscrowStatusAction({
        escrowId: escrow.escrowId,
        expectedEscrowContractId: ESCROW_CONTRACT_ID ?? "",
        expectedNetworkPassphrase: STELLAR_NETWORK_PASSPHRASE,
      })) as TSyncResult;

      setState({ isSyncing: false, syncResult: result });
      return result;
    } catch (error) {
      const errorResult: TSyncResult = {
        ok: false,
        reason: "action_error",
        errorMessage: error instanceof Error ? error.message : "Unexpected error during sync.",
      };
      setState({ isSyncing: false, syncResult: errorResult });
      return errorResult;
    }
  }, [escrow?.escrowId, syncEscrowStatusAction]);

  const syncReputationRecord = useCallback(async (): Promise<TSyncResult | null> => {
    if (!escrow?.escrowId) {
      return null;
    }

    setState((prev) => ({ ...prev, isSyncing: true }));

    try {
      const result = (await syncReputationRecordAction({
        escrowId: escrow.escrowId,
      })) as TSyncResult;

      setState({ isSyncing: false, syncResult: result });
      return result;
    } catch (error) {
      const errorResult: TSyncResult = {
        ok: false,
        reason: "action_error",
        errorMessage: error instanceof Error ? error.message : "Unexpected error during sync.",
      };
      setState({ isSyncing: false, syncResult: errorResult });
      return errorResult;
    }
  }, [escrow?.escrowId, syncReputationRecordAction]);

  const syncEscrowAndReputation = useCallback(async (): Promise<void> => {
    const escrowResult = await syncEscrowStatus();
    if (escrowResult?.ok && escrowResult.newStatus === "released") {
      await syncReputationRecord();
    }
  }, [syncEscrowStatus, syncReputationRecord]);

  const clearSyncResult = useCallback(() => {
    setState(INITIAL_SYNC_STATE);
  }, []);

  return {
    isSyncing: state.isSyncing,
    syncResult: state.syncResult,
    syncMessage: state.syncResult ? formatSyncMessage(state.syncResult) : null,
    syncEscrowStatus,
    syncReputationRecord,
    syncEscrowAndReputation,
    clearSyncResult,
  };
}
