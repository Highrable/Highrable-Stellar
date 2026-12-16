import type { TStatusTone } from "@/features/common/components/status-text";
import type { TEscrowStatus, TJobStatus, TMilestoneStatus } from "@/features/marketplace/types";

export type TMarketplaceStatus = TJobStatus | TEscrowStatus | TMilestoneStatus;

type TMarketplaceStatusMeta = {
  label: string;
  description: string;
  tone: TStatusTone;
  trustWarning: string | null;
};

const MARKETPLACE_STATUS_META: Record<TMarketplaceStatus, TMarketplaceStatusMeta> = {
  draft: {
    label: "Draft",
    description: "Milestone is drafted and not open yet.",
    tone: "neutral",
    trustWarning: null,
  },
  open: {
    label: "Open",
    description: "Job is open and accepting freelancer applications.",
    tone: "success",
    trustWarning: null,
  },
  selected: {
    label: "Freelancer Selected",
    description: "A freelancer was chosen. The payment hold still needs to be created and funded.",
    tone: "warning",
    trustWarning: "Don't start work yet. The client must create and fund the payment hold first.",
  },
  assigned: {
    label: "Assigned",
    description:
      "This milestone has a freelancer. Its payment hold still needs to be created and funded.",
    tone: "warning",
    trustWarning:
      "Don't start work yet. The client must create and fund this milestone's payment hold first.",
  },
  created: {
    label: "Payment Hold Created",
    description: "The payment hold is set up on Stellar, but the money isn't in it yet.",
    tone: "warning",
    trustWarning: "The payment hold isn't funded. Start work only after it shows Payment Secured.",
  },
  escrow_created: {
    label: "Payment Hold Created",
    description:
      "This milestone's payment hold is set up on Stellar, but the money isn't in it yet.",
    tone: "warning",
    trustWarning:
      "This milestone's payment hold isn't funded. Start work only after it shows Payment Secured.",
  },
  funded: {
    label: "Payment Secured",
    description: "The money is in the payment hold. The freelancer can start work.",
    tone: "info",
    trustWarning: null,
  },
  submitted: {
    label: "Work Submitted",
    description: "Freelancer submitted work. Client review is pending.",
    tone: "info",
    trustWarning: null,
  },
  revision_requested: {
    label: "Revision Requested",
    description: "Client requested changes. Freelancer response is pending.",
    tone: "warning",
    trustWarning: null,
  },
  revision_submitted: {
    label: "Revision Submitted",
    description: "Freelancer submitted revised work. Client review is pending.",
    tone: "info",
    trustWarning: null,
  },
  released: {
    label: "Paid",
    description: "Payment has been released to the freelancer.",
    tone: "success",
    trustWarning: null,
  },
  completed: {
    label: "Paid",
    description: "Job is complete and payment is finalized.",
    tone: "success",
    trustWarning: null,
  },
  cancelled: {
    label: "Cancelled",
    description: "The job or its payment hold was cancelled before it finished.",
    tone: "neutral",
    trustWarning: null,
  },
  disputed: {
    label: "Disputed",
    description: "The payment hold is in a dispute, waiting for a decision.",
    tone: "danger",
    trustWarning: null,
  },
};

export function getMarketplaceStatus(
  jobStatus: TJobStatus,
  escrowStatus: TEscrowStatus | null | undefined,
): TMarketplaceStatus {
  return escrowStatus ?? jobStatus;
}

export function getMarketplaceStatusMeta(status: TMarketplaceStatus): TMarketplaceStatusMeta {
  return MARKETPLACE_STATUS_META[status];
}
