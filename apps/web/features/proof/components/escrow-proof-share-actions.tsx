"use client";

import { Button } from "@repo/ui/components/ui/button";
import { Check, Copy } from "lucide-react";
import { useCallback, useMemo, useState } from "react";

import type { TEscrowProof } from "../types";

type TCopyTarget = "proof_link" | "escrow_id" | "release_tx";

const COPY_SUCCESS_MESSAGE: Record<TCopyTarget, string> = {
  proof_link: "Copied proof link.",
  escrow_id: "Copied payment ID.",
  release_tx: "Copied release transaction ID.",
};

async function copyText(value: string): Promise<void> {
  await navigator.clipboard.writeText(value);
}

export function EscrowProofShareActions({ proof }: { readonly proof: TEscrowProof }) {
  const [copiedTarget, setCopiedTarget] = useState<TCopyTarget | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const proofLink = useMemo(() => {
    if (typeof window === "undefined") {
      return `/proof/${encodeURIComponent(proof.escrow.escrowId)}`;
    }

    return window.location.href;
  }, [proof.escrow.escrowId]);

  const handleCopy = useCallback(async (target: TCopyTarget, value: string | undefined) => {
    if (!value) {
      setCopyError("Nothing to copy.");
      return;
    }

    try {
      await copyText(value);
      setCopiedTarget(target);
      setCopyError(null);
      window.setTimeout(() => setCopiedTarget(null), 2000);
    } catch {
      setCopyError("Couldn't copy. Try again.");
    }
  }, []);

  const actions: Array<{ target: TCopyTarget; label: string; value?: string }> = [
    { target: "proof_link", label: "Copy Proof Link", value: proofLink },
    { target: "escrow_id", label: "Copy Payment ID", value: proof.escrow.escrowId },
    {
      target: "release_tx",
      label: "Copy Release Transaction ID",
      value: proof.escrow.releaseTxHash,
    },
  ];

  return (
    <section className="h-full rounded-hr-md border border-line bg-surface p-4">
      <p className="text-caption text-ink-3">Share</p>
      <h2 className="mt-2 text-card-title font-semibold text-ink">Copy Receipt Details</h2>
      <div className="mt-4 flex flex-wrap gap-2">
        {actions.map((action) => (
          <Button
            key={action.target}
            type="button"
            variant="outline"
            disabled={!action.value}
            onClick={() => void handleCopy(action.target, action.value)}
            className="h-9 rounded-full border-line"
          >
            {copiedTarget === action.target ? (
              <Check className="h-4 w-4" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            {action.label}
          </Button>
        ))}
      </div>
      {copiedTarget ? (
        <p role="status" className="mt-3 text-body-sm text-success-text">
          {COPY_SUCCESS_MESSAGE[copiedTarget]}
        </p>
      ) : null}
      {copyError ? (
        <p role="alert" className="mt-3 text-body-sm text-danger-text">
          {copyError}
        </p>
      ) : null}
    </section>
  );
}
