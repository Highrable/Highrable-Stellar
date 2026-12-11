import { DeadlineBadge } from "@/features/deadlines";
import { shortenWalletAddress } from "@/features/marketplace/lib/wallet";
import Link from "next/link";

import type { TEscrowProof, TProofProfile } from "../types";

function getJobTypeLabel(jobType: string): string {
  return jobType === "milestone_project" ? "Milestone Project" : "Quick Job";
}

function getDisplayName(profile: TProofProfile | undefined, fallback: string): string {
  return profile?.companyName ?? profile?.name ?? fallback;
}

function ParticipantRow({
  label,
  walletAddress,
  profile,
  href,
}: {
  readonly label: string;
  readonly walletAddress: string | undefined;
  readonly profile?: TProofProfile;
  readonly href?: string;
}) {
  if (!walletAddress) {
    return (
      <div className="flex justify-between gap-4 py-2.5 text-body-sm text-ink-2">
        <span>{label}</span>
        <span>Not assigned yet</span>
      </div>
    );
  }

  const shortenedWallet = shortenWalletAddress(walletAddress);

  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-body-sm">
      <span className="text-ink-2">{label}</span>
      <div className="min-w-0 text-right">
        <p className="font-medium text-ink">{getDisplayName(profile, shortenedWallet)}</p>
        {href ? (
          <Link
            href={href}
            className="font-mono text-caption break-all text-accent-text hover:underline"
          >
            {shortenedWallet}
          </Link>
        ) : (
          <p className="font-mono text-caption break-all text-ink-2">{shortenedWallet}</p>
        )}
        {profile?.walletType ? (
          <p className="text-caption text-ink-3">
            {profile.walletType === "passkey_smart_account"
              ? "Secured with Highrable passkey"
              : "Connected wallet"}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function EscrowProofWorkDetails({ proof }: { readonly proof: TEscrowProof }) {
  return (
    <section
      aria-labelledby="proof-work-title"
      className="space-y-4 rounded-hr-lg border border-line bg-surface p-5 sm:p-6"
    >
      <h2 id="proof-work-title" className="text-section-title font-semibold text-ink">
        The Work
      </h2>

      {proof.milestone ? (
        <div className="space-y-1">
          <p className="text-caption text-ink-3">Milestone {proof.milestone.order}</p>
          <p className="text-body-sm font-medium text-ink">{proof.milestone.title}</p>
          {proof.milestone.description ? (
            <p className="text-body-sm leading-relaxed text-ink-2">{proof.milestone.description}</p>
          ) : null}
        </div>
      ) : null}

      {proof.job.description ? (
        <p className="text-body-sm leading-relaxed whitespace-pre-line text-ink-2">
          {proof.job.description}
        </p>
      ) : null}

      <dl className="divide-y divide-line border-y border-line text-body-sm">
        <div className="flex justify-between gap-4 py-2.5">
          <dt className="text-ink-2">Job Type</dt>
          <dd className="font-medium text-ink">{getJobTypeLabel(proof.job.jobType)}</dd>
        </div>
        <div className="flex items-start justify-between gap-4 py-2.5">
          <dt className="text-ink-2">Deadline</dt>
          <dd className="text-right">
            <DeadlineBadge
              deadlineAt={proof.milestone?.deadlineAt ?? proof.job.deadlineAt}
              submittedAt={proof.milestone?.submittedAt ?? proof.job.submittedAt}
              completedAt={proof.milestone?.completedAt ?? proof.job.completedAt}
              approvedAt={proof.milestone?.approvedAt ?? proof.job.approvedAt}
              escrowStatus={proof.escrow.status}
              workStatus={proof.milestone?.status ?? proof.job.status}
              compact
            />
          </dd>
        </div>
        <ParticipantRow
          label="Client"
          walletAddress={proof.escrow.clientWallet}
          profile={proof.clientProfile}
          href={`/clients/${encodeURIComponent(proof.escrow.clientWallet)}`}
        />
        <ParticipantRow
          label="Freelancer"
          walletAddress={proof.escrow.freelancerWallet}
          profile={proof.freelancerProfile}
          href={
            proof.escrow.freelancerWallet
              ? `/freelancers/${encodeURIComponent(proof.escrow.freelancerWallet)}`
              : undefined
          }
        />
      </dl>
    </section>
  );
}
