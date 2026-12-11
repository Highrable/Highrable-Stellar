"use client";

import { getRequiredAdminContractConfig } from "@/core/config/stellar-contracts";
import { addDisputeAdminOnChain, removeDisputeAdminOnChain } from "@/core/stellar/escrow-contract";
import { normalizeStellarError } from "@/core/stellar/transaction";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { useWallet } from "@/core/wallet/hooks/use-wallet";
import {
  AdminSessionGate,
  ADMIN_QUERY_KEY,
  useAdminSessionAccess,
} from "@/features/admin/admin-session-gate";
import { AdminMark } from "@/features/admin/components/admin-mark";
import {
  failAdminMembershipOperationBeforeSubmission,
  fetchAdminMembershipManagement,
  isAdminAccessError,
  recoverAdminMembershipOperation,
  recordAdminMembershipSignedTransaction,
  startAdminMembershipOperation,
} from "@/features/admin/lib/admin-api";
import { ProductPageHero, showWarningToast } from "@/features/common";
import { Card } from "@repo/ui/components/highrable/core/card";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { Field } from "@repo/ui/components/highrable/core/field";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { SectionHeading } from "@repo/ui/components/highrable/core/section-heading";
import { Skeleton, SkeletonGroup } from "@repo/ui/components/highrable/core/skeleton";
import { StatusBadge, type TStatusTone } from "@repo/ui/components/highrable/core/status-badge";
import { TextInput } from "@repo/ui/components/highrable/forms/text-input";
import { ConfirmDialog } from "@repo/ui/components/highrable/modals/confirm-dialog";
import { Button } from "@repo/ui/components/ui/button";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, History, RotateCcw } from "lucide-react";
import React, { useCallback, useEffect, useMemo, useState } from "react";

import type { IAdminMembershipOperation } from "@/features/admin/types";

const ACCESS_STATE: Record<
  "active" | "revoking" | "revoked",
  { readonly label: string; readonly tone: TStatusTone }
> = {
  active: { label: "Active", tone: "success" },
  revoking: { label: "Revoking", tone: "warning" },
  revoked: { label: "Revoked", tone: "neutral" },
};

const OPERATION_STATUS: Record<
  IAdminMembershipOperation["status"],
  { readonly label: string; readonly tone: TStatusTone }
> = {
  awaiting_signature: { label: "Waiting for Signature", tone: "warning" },
  submitted: { label: "Sent to Stellar", tone: "info" },
  submission_unknown: { label: "Needs a Check", tone: "warning" },
  succeeded: { label: "Done", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
};

function createOperationId(wallet: string, action: string): string {
  const unique =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `dispute-admin:${action}:${wallet.toUpperCase()}:${unique}`;
}

function AdminAdminsContent() {
  const { verifiedWallet, handleProtectedApiError } = useAdminSessionAccess();
  const walletIdentity = useHighrableWalletIdentity();
  const { address, signTransaction, walletState } = useWallet();
  const queryClient = useQueryClient();
  const [targetWallet, setTargetWallet] = useState("");
  const [isWorking, setIsWorking] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [busyOperationId, setBusyOperationId] = useState<string | null>(null);
  const [isConfirmingRevoke, setIsConfirmingRevoke] = useState(false);

  const managementQuery = useQuery({
    queryKey: [...ADMIN_QUERY_KEY, "admins", verifiedWallet],
    queryFn: ({ signal }) => fetchAdminMembershipManagement({ signal }),
    retry: (failureCount, error) => !isAdminAccessError(error) && failureCount < 2,
  });

  useEffect(() => {
    if (managementQuery.error) {
      handleProtectedApiError(managementQuery.error);
    }
  }, [handleProtectedApiError, managementQuery.error]);

  const activeWalletAddress = walletIdentity.walletAddress;
  const membershipByWallet = useMemo(
    () => new Map(managementQuery.data?.admins.map((admin) => [admin.wallet, admin]) ?? []),
    [managementQuery.data?.admins],
  );

  const refresh = useCallback(async () => {
    await managementQuery.refetch();
    await queryClient.invalidateQueries({ queryKey: [...ADMIN_QUERY_KEY, "session"] });
  }, [managementQuery.refetch, queryClient]);

  const executeOperation = useCallback(
    async (operation: IAdminMembershipOperation) => {
      if (!activeWalletAddress || activeWalletAddress.toUpperCase() !== verifiedWallet) {
        const message = "Reconnect the verified external owner wallet before signing.";
        setActionError(message);
        showWarningToast(message);
        return;
      }
      if (!walletState.isConnected || !address) {
        const message = "Connect the external owner wallet before signing.";
        setActionError(message);
        showWarningToast(message);
        return;
      }

      setIsWorking(true);
      setBusyOperationId(operation.operationId);
      setActionError(null);
      setActionSuccess(null);
      let persistedSignedIdentity = Boolean(operation.transactionHash);
      try {
        const config = getRequiredAdminContractConfig();
        if ((config.network === "testnet") !== walletState.isTestnet) {
          throw new Error(
            `Switch the connected wallet to the configured ${config.network} network.`,
          );
        }

        if (operation.transactionHash) {
          const recovered = await recoverAdminMembershipOperation(operation.operationId);
          if (recovered.status === "pending") {
            setActionSuccess(
              "The signed transaction is still pending. You can reconcile it again later.",
            );
          } else {
            setActionSuccess(`Membership operation ${recovered.operation.status}.`);
          }
          await refresh();
          return;
        }

        const submit =
          operation.action === "grant" ? addDisputeAdminOnChain : removeDisputeAdminOnChain;
        await submit({
          rpcUrl: config.rpcUrl,
          networkPassphrase: config.networkPassphrase,
          escrowContractId: config.escrowContractId,
          sourceAddress: activeWalletAddress,
          signTransaction,
          walletType: "external_wallet",
          operationId: operation.operationId,
          platformAdmin: verifiedWallet,
          disputeAdmin: operation.wallet,
          onSigned: async ({ transactionHash, transactionValidUntil }) => {
            await recordAdminMembershipSignedTransaction(
              operation.operationId,
              transactionHash,
              transactionValidUntil,
            );
            persistedSignedIdentity = true;
          },
        });

        const recovered = await recoverAdminMembershipOperation(operation.operationId);
        if (recovered.status === "pending") {
          setActionSuccess(
            "The chain operation is pending confirmation. Use Reconcile to check its saved transaction.",
          );
        } else {
          setActionSuccess(
            `Dispute admin ${operation.action === "grant" ? "granted" : "revoked"}.`,
          );
        }
        await refresh();
      } catch (error) {
        handleProtectedApiError(error);
        const message = normalizeStellarError(error);
        setActionError(message);
        if (!persistedSignedIdentity) {
          await failAdminMembershipOperationBeforeSubmission(operation.operationId, message).catch(
            () => undefined,
          );
        } else {
          await recoverAdminMembershipOperation(operation.operationId).catch(() => undefined);
        }
        await refresh();
      } finally {
        setIsWorking(false);
        setBusyOperationId(null);
      }
    },
    [
      activeWalletAddress,
      address,
      handleProtectedApiError,
      refresh,
      signTransaction,
      verifiedWallet,
      walletState.isConnected,
      walletState.isTestnet,
    ],
  );

  const handleStartOperation = useCallback(
    async (action: "grant" | "revoke") => {
      const wallet = targetWallet.trim().toUpperCase();
      if (!wallet) {
        const message = "Enter a Stellar wallet address.";
        setActionError(message);
        showWarningToast(message);
        return;
      }

      setIsWorking(true);
      setActionError(null);
      setActionSuccess(null);
      try {
        const { operation } = await startAdminMembershipOperation({
          wallet,
          action,
          operationId: createOperationId(wallet, action),
        });
        setTargetWallet("");
        await refresh();
        if (!operation) {
          throw new Error("Membership operation was not saved.");
        }
        await executeOperation(operation);
      } catch (error) {
        handleProtectedApiError(error);
        setActionError(
          error instanceof Error ? error.message : "Could not start membership change.",
        );
      } finally {
        setIsWorking(false);
      }
    },
    [executeOperation, handleProtectedApiError, refresh, targetWallet],
  );

  const handleRecover = useCallback(
    async (operation: IAdminMembershipOperation) => {
      setBusyOperationId(operation.operationId);
      setActionError(null);
      setActionSuccess(null);
      try {
        const result = await recoverAdminMembershipOperation(operation.operationId);
        setActionSuccess(
          result.status === "pending"
            ? "The saved transaction is still pending. Recovery will not submit it again."
            : `Membership operation ${result.operation.status}.`,
        );
        await refresh();
      } catch (error) {
        handleProtectedApiError(error);
        setActionError(
          error instanceof Error ? error.message : "Could not recover membership operation.",
        );
      } finally {
        setBusyOperationId(null);
      }
    },
    [handleProtectedApiError, refresh],
  );

  const admins = managementQuery.data?.admins ?? [];
  const operations = managementQuery.data?.operations ?? [];
  const confirmRevokeWallet = targetWallet.trim().toUpperCase();

  return (
    <div className="space-y-8">
      <ProductPageHero
        meta={<AdminMark />}
        title="Dispute Admins"
        description="Wallets that can review disputes. Grants take effect after the contract transaction is verified; revocations remove app access as soon as the request starts."
      />

      {actionError ? <Notice tone="danger">{actionError}</Notice> : null}
      {actionSuccess ? <Notice tone="info">{actionSuccess}</Notice> : null}

      <Card
        title="Grant or Revoke Dispute Access"
        description="Sign with the owner wallet. The owner always has access and can't be removed."
      >
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <Field
            label="Stellar Wallet"
            hint="Starts with G, 56 characters."
            id="dispute-admin-wallet"
          >
            <TextInput
              id="dispute-admin-wallet"
              value={targetWallet}
              onChange={(event) => setTargetWallet(event.target.value.toUpperCase())}
              placeholder="G..."
              maxLength={56}
              autoComplete="off"
              spellCheck={false}
              disabled={isWorking}
              className="font-mono max-sm:text-base"
            />
          </Field>
          <div className="flex flex-wrap gap-2 sm:pb-6">
            <Button
              type="button"
              onClick={() => void handleStartOperation("grant")}
              disabled={isWorking}
              className="flex-1 sm:flex-none"
            >
              Grant Access
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (!confirmRevokeWallet) {
                  void handleStartOperation("revoke");
                  return;
                }
                setIsConfirmingRevoke(true);
              }}
              disabled={isWorking}
              className="flex-1 text-danger-text sm:flex-none"
            >
              Revoke Access
            </Button>
          </div>
        </div>
      </Card>

      <ConfirmDialog
        open={isConfirmingRevoke}
        onOpenChange={setIsConfirmingRevoke}
        title="Revoke Dispute Access?"
        description="This wallet loses app access to disputes as soon as you continue. Then your wallet signs the contract change."
        confirmLabel="Revoke Access"
        tone="danger"
        onConfirm={() => {
          setIsConfirmingRevoke(false);
          void handleStartOperation("revoke");
        }}
      >
        <p className="m-0 rounded-hr-md bg-surface-sunken px-3 py-2 font-mono text-body-sm break-all text-ink">
          {confirmRevokeWallet}
        </p>
      </ConfirmDialog>

      <section aria-labelledby="admin-list" className="grid gap-3">
        <SectionHeading id="admin-list" title="Current Admins" />
        {managementQuery.isPending ? (
          <SkeletonGroup label="Loading dispute admin membership…" className="grid gap-2">
            <Skeleton height={64} />
            <Skeleton height={64} />
          </SkeletonGroup>
        ) : managementQuery.isError ? (
          <Notice tone="danger">{managementQuery.error.message}</Notice>
        ) : (
          <ul className="m-0 grid list-none divide-y divide-line overflow-hidden rounded-hr-lg border border-line bg-surface p-0">
            <AdminRow wallet={verifiedWallet} badge={<StatusBadge tone="info">Owner</StatusBadge>}>
              You. Always has access.
            </AdminRow>
            {admins.map((admin) => {
              const state = ACCESS_STATE[admin.accessState];
              return (
                <AdminRow
                  key={admin.wallet}
                  wallet={admin.wallet}
                  badge={<StatusBadge tone={state.tone}>{state.label}</StatusBadge>}
                >
                  {admin.accessState === "active"
                    ? "Can access disputes"
                    : "Cannot access disputes"}
                </AdminRow>
              );
            })}
            {admins.length === 0 ? (
              <li className="px-4 py-3 text-body-sm text-ink-3">
                No additional dispute admins yet.
              </li>
            ) : null}
          </ul>
        )}
      </section>

      <section aria-labelledby="admin-operations" className="grid gap-3">
        <SectionHeading
          id="admin-operations"
          title="Access Changes"
          description="Each grant or revoke and where its Stellar transaction stands."
        />
        {operations.length ? (
          <ul className="m-0 grid list-none gap-3 p-0">
            {operations.map((operation) => {
              const membership = membershipByWallet.get(operation.wallet);
              const isBusy = busyOperationId === operation.operationId;
              const status = OPERATION_STATUS[operation.status];
              return (
                <li
                  key={operation._id}
                  className="grid gap-3 rounded-hr-lg border border-line bg-surface p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
                >
                  <div className="grid min-w-0 gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-card-title text-ink">
                        {operation.action === "grant" ? "Grant Access" : "Revoke Access"}
                      </span>
                      <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                    </div>
                    <p className="m-0 font-mono text-body-sm break-all text-ink-2">
                      {operation.wallet}
                    </p>
                    <p className="m-0 text-caption text-ink-3">
                      App access: {ACCESS_STATE[membership?.accessState ?? "revoked"].label}
                    </p>
                    {operation.errorMessage ? (
                      <p className="m-0 text-body-sm text-danger-text">{operation.errorMessage}</p>
                    ) : null}
                    <p className="m-0 font-mono text-caption break-all text-ink-3">
                      {operation.operationId}
                    </p>
                    {operation.transactionHash ? (
                      <a
                        className="inline-flex w-fit items-center gap-1 text-body-sm font-medium text-accent-text underline underline-offset-3"
                        href={`https://stellar.expert/explorer/${operation.network}/tx/${operation.transactionHash}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        View on Stellar <ExternalLink className="size-3.5" aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>
                  <div className="flex gap-2">
                    {operation.status === "awaiting_signature" ? (
                      <Button
                        size="sm"
                        disabled={isWorking}
                        onClick={() => void executeOperation(operation)}
                        className="w-full sm:w-auto"
                      >
                        {isBusy ? "Signing…" : "Sign"}
                      </Button>
                    ) : operation.transactionHash &&
                      !["succeeded", "failed"].includes(operation.status) ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => void handleRecover(operation)}
                        className="w-full sm:w-auto"
                      >
                        {isBusy ? (
                          <RotateCcw
                            className="size-4 animate-spin motion-reduce:animate-none"
                            aria-hidden="true"
                          />
                        ) : null}
                        {isBusy ? "Checking…" : "Reconcile"}
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon={History}
            title="No Access Changes Yet"
            description="No membership operations recorded."
          />
        )}
      </section>
    </div>
  );
}

function AdminRow({
  wallet,
  badge,
  children,
}: {
  readonly wallet: string;
  readonly badge: React.ReactNode;
  readonly children: React.ReactNode;
}) {
  return (
    <li className="grid gap-1.5 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
      <div className="grid min-w-0 gap-0.5">
        <span className="font-mono text-body-sm break-all text-ink">{wallet}</span>
        <span className="text-caption text-ink-3">{children}</span>
      </div>
      <div>{badge}</div>
    </li>
  );
}

export function AdminAdminsPage() {
  return (
    <AdminSessionGate requiredCapability="owner">
      <AdminAdminsContent />
    </AdminSessionGate>
  );
}
