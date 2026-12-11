import { getTxExplorerUrl } from "@/core/stellar/explorer";
import { StatusText } from "@/features/common";
import { ExternalLink, Star } from "lucide-react";

import type { TEscrowProof } from "../types";
import type { ReactNode } from "react";

export interface IRatingStarsProps {
  readonly rating: number;
}

export interface IEscrowProofReputationSectionProps {
  readonly proof: TEscrowProof;
  readonly isSyncing: boolean;
  readonly syncMessage: string | null;
}

function RatingStars({ rating }: IRatingStarsProps) {
  const normalizedRating = Math.max(0, Math.min(5, Math.round(rating)));

  return (
    <span className="flex items-center gap-0.5 text-warning-text">
      {Array.from({ length: 5 }).map((_, index) => (
        <Star
          key={index}
          className="h-4 w-4"
          fill={index < normalizedRating ? "currentColor" : "none"}
          strokeWidth={1.5}
        />
      ))}
      <span className="ml-2 font-mono text-caption font-medium text-ink-2">
        {normalizedRating}/5
      </span>
    </span>
  );
}

export function EscrowProofReputationSection({
  proof,
  isSyncing,
  syncMessage,
}: IEscrowProofReputationSectionProps) {
  const reputationRecord = proof.reputationRecord;

  if (proof.escrow.status !== "released") {
    return (
      <TrustInfoRow
        title="Trust Badge Not Ready Yet"
        tone="muted"
        content={
          <p>
            A verified trust badge appears after the client approves the work and payment is
            released.
          </p>
        }
      />
    );
  }

  if (!reputationRecord) {
    return (
      <TrustInfoRow
        title={isSyncing ? "Preparing Trust Badge" : "Trust Badge Pending"}
        tone="warning"
        content={
          <div className="space-y-2">
            <p>
              Payment is complete. Highrable is checking the record and will show the trust badge
              here when it is ready.
            </p>
            {syncMessage ? <p className="text-caption text-warning-text">{syncMessage}</p> : null}
          </div>
        }
      />
    );
  }

  return (
    <TrustInfoRow
      title="Verified Paid Work"
      tone="success"
      content={
        <div className="space-y-4">
          <p>
            This review is tied to paid work on Highrable, so it is harder to fake than a normal
            marketplace rating.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-caption text-ink-3">Rating</p>
              <div className="mt-2 text-body-sm font-medium">
                <RatingStars rating={reputationRecord.rating} />
              </div>
            </div>

            <div>
              <p className="text-caption text-ink-3">Review</p>
              <p className="mt-2 text-body-sm font-semibold text-ink">
                {reputationRecord.reviewText ? "Written feedback included" : "Paid work confirmed"}
              </p>
            </div>
          </div>

          {reputationRecord.reviewText ? (
            <div className="border-t border-line pt-4">
              <p className="text-caption text-ink-3">Client Feedback</p>
              <p className="mt-1 text-body-sm leading-relaxed text-ink">
                "{reputationRecord.reviewText}"
              </p>
            </div>
          ) : null}

          <div className="border-t border-line pt-4">
            {reputationRecord.txHash ? (
              <a
                href={getTxExplorerUrl(reputationRecord.txHash)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-body-sm font-medium text-accent-text hover:underline"
              >
                Payment Transaction on Stellar
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            ) : (
              <p className="text-caption text-ink-3">Transaction link not available</p>
            )}
          </div>
        </div>
      }
    />
  );
}

function TrustInfoRow({
  title,
  content,
  tone,
}: {
  readonly title: string;
  readonly content: ReactNode;
  readonly tone: "muted" | "warning" | "success";
}) {
  return (
    <section
      aria-labelledby="proof-reputation-title"
      className="space-y-3 rounded-hr-lg border border-line bg-surface p-5 sm:p-6"
    >
      <h2 id="proof-reputation-title" className="text-section-title font-semibold text-ink">
        Reputation Record
      </h2>
      <StatusText tone={tone === "muted" ? "neutral" : tone}>{title}</StatusText>
      <div className="max-w-3xl text-body-sm leading-relaxed text-ink-2">{content}</div>
    </section>
  );
}
