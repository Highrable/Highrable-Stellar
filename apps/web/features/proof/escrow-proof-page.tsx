"use client";

import { ESCROW_CONTRACT_ID, STELLAR_NETWORK_PASSPHRASE } from "@/core/config/stellar-contracts";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { PageLoadingState } from "@/features/common/components/layout/page-loading-state";
import { AgreementReferenceCard } from "@/features/work-agreements/components";
import { api } from "@repo/convex-client";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@repo/ui/components/ui/collapsible";
import { useAction, useQuery } from "convex/react";
import { ChevronDown, SearchX } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { TEscrowProof } from "./types";
import type { ReactNode } from "react";

import { EscrowProofExplanationCard } from "./components/escrow-proof-explanation-card";
import { EscrowProofHeader } from "./components/escrow-proof-header";
import { EscrowProofReputationSection } from "./components/escrow-proof-reputation-section";
import { EscrowProofShareActions } from "./components/escrow-proof-share-actions";
import { EscrowProofTimeline } from "./components/escrow-proof-timeline";
import { EscrowProofWorkDetails } from "./components/escrow-proof-work-details";
import { sanitizeEscrowIdParam } from "./lib/format";

type TSyncResult = {
  readonly ok: boolean;
  readonly changed?: boolean;
  readonly previousStatus?: string;
  readonly newStatus?: string;
  readonly reason?: string;
  readonly errorMessage?: string;
};

function formatSyncMessage(result: TSyncResult): string {
  if (!result.ok) {
    if (result.reason === "convex_escrow_not_found") {
      return "Could not refresh this receipt because the payment record was not found.";
    }

    if (result.reason === "onchain_completion_not_found") {
      return "The paid-work badge is not ready yet.";
    }

    if (result.reason === "unsafe_status_downgrade") {
      return "Highrable kept the current receipt because the latest check was older than this view.";
    }

    return result.errorMessage
      ? `Could not refresh this receipt: ${result.errorMessage}`
      : "Could not refresh this receipt.";
  }

  if (result.reason === "already_up_to_date" || result.reason === "already_exists") {
    return "Receipt is up to date.";
  }

  if (result.changed && result.previousStatus && result.newStatus) {
    return `Updated from ${result.previousStatus} to ${result.newStatus}.`;
  }

  return result.changed ? "Receipt updated." : "Receipt is up to date.";
}

export function EscrowProofPage({ escrowId }: { readonly escrowId: string }) {
  const walletIdentity = useHighrableWalletIdentity();
  const sanitizedEscrowId = useMemo(() => sanitizeEscrowIdParam(escrowId), [escrowId]);
  const proof = useQuery(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (api as any).proofs.getEscrowProof,
    sanitizedEscrowId ? { escrowId: sanitizedEscrowId } : "skip",
  ) as TEscrowProof | null | undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const syncEscrowStatusAction = useAction((api as any).sync.syncEscrowStatus);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const syncReputationRecordAction = useAction((api as any).sync.syncReputationRecord);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const autoSyncedEscrowIdsRef = useRef(new Set<string>());
  const autoSyncedReputationIdsRef = useRef(new Set<string>());
  const agreementContext = useQuery(
    api.work_agreements.getAgreementContextForProof,
    proof?.job?._id && walletIdentity.walletAddress
      ? { jobId: proof.job._id, viewerWallet: walletIdentity.walletAddress }
      : "skip",
  );

  const runSync = useCallback(
    async (syncType: "escrow" | "reputation") => {
      if (!sanitizedEscrowId) {
        return;
      }

      setIsSyncing(true);
      setSyncMessage(null);

      try {
        const result = (await (syncType === "escrow"
          ? syncEscrowStatusAction({
              escrowId: sanitizedEscrowId,
              expectedEscrowContractId: ESCROW_CONTRACT_ID ?? "",
              expectedNetworkPassphrase: STELLAR_NETWORK_PASSPHRASE,
            })
          : syncReputationRecordAction({ escrowId: sanitizedEscrowId }))) as TSyncResult;
        setSyncMessage(formatSyncMessage(result));
      } catch (error) {
        setSyncMessage(
          error instanceof Error
            ? `Could not refresh this receipt: ${error.message}`
            : "Could not refresh this receipt.",
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [sanitizedEscrowId, syncEscrowStatusAction, syncReputationRecordAction],
  );

  useEffect(() => {
    if (!sanitizedEscrowId || proof === undefined || proof === null) {
      return;
    }

    if (autoSyncedEscrowIdsRef.current.has(sanitizedEscrowId)) {
      return;
    }

    autoSyncedEscrowIdsRef.current.add(sanitizedEscrowId);
    void runSync("escrow");
  }, [proof, runSync, sanitizedEscrowId]);

  useEffect(() => {
    if (
      !sanitizedEscrowId ||
      proof === undefined ||
      proof === null ||
      proof.escrow.status !== "released" ||
      proof.reputationRecord
    ) {
      return;
    }

    if (autoSyncedReputationIdsRef.current.has(sanitizedEscrowId)) {
      return;
    }

    autoSyncedReputationIdsRef.current.add(sanitizedEscrowId);
    void runSync("reputation");
  }, [proof, runSync, sanitizedEscrowId]);

  if (!sanitizedEscrowId) {
    return <ProofNotFound />;
  }

  if (proof === undefined) {
    return <PageLoadingState label="payment proof" />;
  }

  if (proof === null) {
    return <ProofNotFound />;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <EscrowProofHeader proof={proof} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <EscrowProofWorkDetails proof={proof} />
        <AgreementReferenceCard
          context={agreementContext}
          emptyMessage="No agreement version was attached to this proof submission."
        />
      </div>

      <EscrowProofTimeline proof={proof} />
      <EscrowProofReputationSection proof={proof} isSyncing={isSyncing} syncMessage={syncMessage} />
      <ProofAdvancedDetails>
        <EscrowProofShareActions proof={proof} />
        <EscrowProofExplanationCard proofStatus={proof.proofStatus} />
      </ProofAdvancedDetails>
    </div>
  );
}

function ProofAdvancedDetails({ children }: { readonly children: ReactNode }) {
  return (
    <Collapsible className="rounded-hr-lg border border-line bg-surface">
      <CollapsibleTrigger className="group flex w-full items-center justify-between gap-4 rounded-hr-lg px-5 py-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:px-6">
        <div>
          <h2 className="text-card-title font-semibold text-ink">Share and Explain This Receipt</h2>
          <p className="mt-0.5 text-body-sm text-ink-2">
            Share links and a plain-English explanation of what this proof shows.
          </p>
        </div>
        <ChevronDown
          className="h-5 w-5 shrink-0 text-ink-3 transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
          aria-hidden="true"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t border-line p-5 sm:p-6">
        <div className="grid gap-4 lg:grid-cols-2">{children}</div>
      </CollapsibleContent>
    </Collapsible>
  );
}

function ProofNotFound() {
  return (
    <EmptyState
      icon={SearchX}
      size="page"
      title="Proof Receipt Not Found"
      description="Check the escrow link and try again."
      action={
        <Link
          href="/dashboard"
          className="inline-flex h-10 items-center rounded-full border border-line px-5 text-label font-semibold text-ink hover:bg-surface-sunken"
        >
          Go to Dashboard
        </Link>
      }
    />
  );
}
