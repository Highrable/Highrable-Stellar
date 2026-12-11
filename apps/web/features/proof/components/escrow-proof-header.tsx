import { formatAssetLabel } from "@/core/stellar/assets";
import { StatusText } from "@/features/common";
import { formatAmount } from "@/features/dashboard/lib/format";
import React from "react";

import type { TEscrowProof } from "../types";

import { formatProofDate } from "../lib/format";
import {
  PROOF_STATUS_LABELS,
  PROOF_TYPE_LABELS,
  getPaymentStatusLabel,
  getProofSummary,
} from "../lib/proof-status";

export function EscrowProofHeader({ proof }: { readonly proof: TEscrowProof }) {
  const amount = proof.milestone?.amount ?? proof.escrow.amount;
  const asset = proof.milestone?.asset ?? proof.escrow.asset;

  return (
    <header className="grid gap-6 border-b border-line pb-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-end">
      <div className="min-w-0 space-y-2">
        <p className="text-caption text-ink-3">
          Work Receipt · {PROOF_TYPE_LABELS[proof.proofType]}
        </p>
        <h1 className="text-[26px] leading-tight font-bold tracking-tight text-ink sm:text-[30px]">
          {proof.job.title}
        </h1>
        <StatusText tone={proof.proofStatus === "paid" ? "success" : "neutral"}>
          {PROOF_STATUS_LABELS[proof.proofStatus]}
        </StatusText>
        <p className="max-w-2xl text-body-sm leading-relaxed text-ink-2">
          {getProofSummary(proof.proofStatus, proof.proofType)}
          {proof.proofStatus === "paid" && proof.reputationRecord
            ? " The payment also created a reputation record for the freelancer."
            : null}
        </p>
      </div>

      <dl className="space-y-2 rounded-hr-lg border border-line bg-surface p-4 text-body-sm lg:p-5">
        <div>
          <dt className="text-caption text-ink-3">Amount</dt>
          <dd className="font-mono text-section-title font-semibold text-ink tabular-nums">
            {formatAmount(amount)} {formatAssetLabel(asset)}
          </dd>
        </div>
        <div className="flex justify-between gap-4 border-t border-line pt-2">
          <dt className="text-ink-2">Payment</dt>
          <dd className="font-medium text-ink">{getPaymentStatusLabel(proof.escrow.status)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-ink-2">Created</dt>
          <dd className="font-medium text-ink">{formatProofDate(proof.escrow.createdAt)}</dd>
        </div>
      </dl>
    </header>
  );
}
