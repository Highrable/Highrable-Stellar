import { formatAssetLabel } from "@/core/stellar/assets";
import { getTxExplorerUrl } from "@/core/stellar/explorer";
import { formatAmount } from "@/features/dashboard/lib/format";
import { cn } from "@repo/ui/lib/utils";
import { CheckCircle2, Circle, ExternalLink } from "lucide-react";

import type { TEscrowProof } from "../types";

import { formatProofDate } from "../lib/format";
import {
  getPaymentProofCopy,
  getPaymentStatusLabel,
  getTimelineEventState,
} from "../lib/proof-status";

type TTimelineItem = {
  readonly label: string;
  readonly description: string;
  readonly timestamp?: number;
  readonly txHash?: string;
  readonly state: "complete" | "current" | "pending";
};

function buildTimeline(proof: TEscrowProof): TTimelineItem[] {
  const items: TTimelineItem[] = [
    {
      label: "Payment Started",
      description: "Highrable opened a protected payment record for this work.",
      timestamp: proof.escrow.createdAt,
      txHash: proof.escrow.createTxHash,
      state: getTimelineEventState("created", proof.escrow, Boolean(proof.reputationRecord)),
    },
  ];

  if (proof.escrow.status === "cancelled") {
    return [
      ...items,
      {
        label: "Payment Cancelled",
        description: "This protected payment was cancelled.",
        timestamp: proof.escrow.updatedAt,
        txHash: proof.escrow.cancelTxHash,
        state: "complete",
      },
    ];
  }

  if (proof.escrow.status === "disputed") {
    return [
      ...items,
      {
        label: "Payment Under Review",
        description: "A review is needed before the payment can move forward.",
        timestamp: proof.escrow.updatedAt,
        txHash: proof.escrow.disputeTxHash,
        state: "complete",
      },
    ];
  }

  return [
    ...items,
    {
      label: "Payment Secured",
      description: `${formatAmount(proof.escrow.amount)} ${formatAssetLabel(
        proof.escrow.asset,
      )} went into the payment hold for this work.`,
      timestamp: proof.escrow.fundTxHash ? proof.escrow.updatedAt : undefined,
      txHash: proof.escrow.fundTxHash,
      state: getTimelineEventState("funded", proof.escrow, Boolean(proof.reputationRecord)),
    },
    {
      label: "Work Sent for Review",
      description: "The freelancer sent the work for client approval.",
      timestamp: proof.escrow.submitTxHash ? proof.escrow.updatedAt : undefined,
      txHash: proof.escrow.submitTxHash,
      state: getTimelineEventState("submitted", proof.escrow, Boolean(proof.reputationRecord)),
    },
    {
      label: "Payment Released",
      description: "The client approved the work and payment was released to the freelancer.",
      timestamp: proof.escrow.releaseTxHash ? proof.escrow.updatedAt : undefined,
      txHash: proof.escrow.releaseTxHash,
      state: getTimelineEventState("released", proof.escrow, Boolean(proof.reputationRecord)),
    },
    {
      label: "Paid Work Recorded",
      description: "After the payment is released, Highrable records this as paid work.",
      timestamp: proof.reputationRecord?.createdAt,
      txHash: proof.reputationRecord?.txHash ?? proof.escrow.releaseTxHash,
      state: getTimelineEventState("reputation", proof.escrow, Boolean(proof.reputationRecord)),
    },
  ];
}

export function EscrowProofTimeline({ proof }: { readonly proof: TEscrowProof }) {
  const timeline = buildTimeline(proof);

  return (
    <section
      aria-labelledby="proof-timeline-title"
      className="space-y-1 rounded-hr-lg border border-line bg-surface p-5 sm:p-6"
    >
      <h2 id="proof-timeline-title" className="text-section-title font-semibold text-ink">
        Timeline
      </h2>
      <p className="max-w-2xl text-body-sm leading-relaxed text-ink-2">
        {getPaymentProofCopy(proof.proofStatus)}
      </p>

      <dl className="mt-4 grid gap-4 rounded-hr-md bg-surface-sunken p-4 text-body-sm sm:grid-cols-3">
        <div>
          <dt className="text-caption text-ink-3">Amount</dt>
          <dd className="font-mono font-medium text-ink tabular-nums">
            {formatAmount(proof.escrow.amount)} {formatAssetLabel(proof.escrow.asset)}
          </dd>
        </div>
        <div>
          <dt className="text-caption text-ink-3">Payment Status</dt>
          <dd className="font-medium text-ink">{getPaymentStatusLabel(proof.escrow.status)}</dd>
        </div>
        <div>
          <dt className="text-caption text-ink-3">Currency</dt>
          <dd className="font-medium text-ink">{formatAssetLabel(proof.escrow.asset)}</dd>
        </div>
      </dl>

      <ol className="mt-5 space-y-4">
        {timeline.map((item) => (
          <li key={item.label} className="flex gap-3">
            <div
              className={cn(
                "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border",
                item.state === "complete" &&
                  "border-success-line bg-success-soft text-success-text",
                item.state === "current" && "border-accent-line bg-accent-soft text-accent-text",
                item.state === "pending" && "border-line bg-surface-sunken text-ink-3",
              )}
            >
              {item.state === "complete" ? (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Circle className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-body-sm font-semibold text-ink">{item.label}</p>
                <p className="text-caption text-ink-3">{formatProofDate(item.timestamp)}</p>
              </div>
              <p className="mt-1 text-body-sm text-ink-2">{item.description}</p>
              {item.txHash ? (
                <a
                  href={getTxExplorerUrl(item.txHash)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1 text-body-sm font-medium text-accent-text hover:underline"
                >
                  View on Stellar
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              ) : (
                <p className="mt-2 text-caption text-ink-3">Receipt link not available yet.</p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
