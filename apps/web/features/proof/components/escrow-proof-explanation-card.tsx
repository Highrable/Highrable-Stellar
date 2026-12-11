import { HighrableV2IconNotice } from "@repo/ui/components/highrable/v2-marketing";

import type { TProofStatus } from "../types";

export function EscrowProofExplanationCard({
  proofStatus,
}: {
  readonly proofStatus: TProofStatus;
}) {
  const isCompleted = proofStatus === "paid";

  return (
    <section className="h-full rounded-hr-md border border-line bg-surface-sunken p-4">
      <div className="flex items-center gap-2">
        <p className="text-caption text-ink-3">Context</p>
        <HighrableV2IconNotice
          label="Privacy controls status"
          message="Avoid sharing sensitive proof links outside the people who need this receipt."
          tone="neutral"
        />
      </div>
      <h2 className="mt-2 text-card-title font-semibold text-ink">Why This Proof Matters</h2>
      <p className="mt-2 text-body-sm leading-6 text-ink-2">
        {isCompleted
          ? "A completed proof means the client set money aside, the freelancer finished the work, and payment was released. This makes the review harder to fake than a normal marketplace rating."
          : "This receipt shows where the work payment currently stands. A verified trust badge appears after payment is released."}
      </p>
    </section>
  );
}
