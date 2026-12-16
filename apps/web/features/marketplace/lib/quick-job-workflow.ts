export type TQuickJobStatus =
  | "open"
  | "selected"
  | "funded"
  | "submitted"
  | "revision_requested"
  | "revision_submitted"
  | "completed"
  | "cancelled"
  | "disputed";

export type TQuickJobEscrowStatus =
  | "created"
  | "funded"
  | "submitted"
  | "released"
  | "cancelled"
  | "disputed";

export type TQuickJobAgreementStatus =
  | "draft"
  | "pending_preview"
  | "ready_to_send"
  | "pending_acceptance"
  | "accepted"
  | "locked"
  | "superseded"
  | "rejected"
  | "cancelled"
  | null;

export interface IQuickJobWorkflowInput {
  readonly jobStatus: TQuickJobStatus;
  readonly jobSubmittedAt?: number;
  readonly jobCompletedAt?: number;
  readonly jobApprovedAt?: number;
  readonly selectedFreelancerWallet?: string;
  readonly escrowFreelancerWallet?: string;
  readonly escrowStatus?: TQuickJobEscrowStatus | null;
  readonly agreementStatus?: TQuickJobAgreementStatus;
  readonly isEscrowLoading?: boolean;
  readonly isAgreementLoading?: boolean;
}

export interface IQuickJobWorkflowState {
  readonly isAgreementAvailable: boolean;
  readonly isAgreementComplete: boolean;
  readonly isWorkAvailable: boolean;
  readonly isWorkComplete: boolean;
  readonly isHiringComplete: boolean;
  readonly agreementDisabledReason: string | null;
  readonly workDisabledReason: string | null;
}

const TERMINAL_STATUSES = new Set(["completed", "cancelled", "disputed", "released"]);

const WORK_READY_ESCROW_STATUSES = new Set(["funded", "submitted", "released"]);
const WORK_PROGRESS_JOB_STATUSES = new Set([
  "submitted",
  "revision_submitted",
  "completed",
  "cancelled",
  "disputed",
]);

function isLegacyAgreementExempt(input: IQuickJobWorkflowInput): boolean {
  return Boolean(
    input.jobSubmittedAt ||
    input.jobCompletedAt ||
    input.jobApprovedAt ||
    WORK_PROGRESS_JOB_STATUSES.has(input.jobStatus),
  );
}

function isTerminal(input: IQuickJobWorkflowInput): boolean {
  return (
    TERMINAL_STATUSES.has(input.jobStatus) ||
    (input.escrowStatus != null && TERMINAL_STATUSES.has(input.escrowStatus))
  );
}

export function getQuickJobWorkflowState(input: IQuickJobWorkflowInput): IQuickJobWorkflowState {
  const isTerminalState = isTerminal(input);
  const hasSelectedFreelancer = Boolean(
    input.selectedFreelancerWallet || input.escrowFreelancerWallet,
  );
  const isAgreementComplete =
    input.agreementStatus === "accepted" ||
    input.agreementStatus === "locked" ||
    isLegacyAgreementExempt(input);
  const isWorkComplete = isTerminalState;
  const workPaymentReady =
    (input.escrowStatus != null && WORK_READY_ESCROW_STATUSES.has(input.escrowStatus)) ||
    WORK_PROGRESS_JOB_STATUSES.has(input.jobStatus) ||
    Boolean(input.jobSubmittedAt || input.jobCompletedAt || input.jobApprovedAt);
  const isWorkAvailable =
    isTerminalState || (hasSelectedFreelancer && workPaymentReady && isAgreementComplete);
  const isHiringComplete = hasSelectedFreelancer && (workPaymentReady || isTerminalState);

  const agreementDisabledReason = hasSelectedFreelancer
    ? null
    : input.isEscrowLoading
      ? "Checking whether a freelancer has been selected."
      : "A freelancer must be selected before the agreement step is available.";

  let workDisabledReason: string | null = null;
  if (!isWorkAvailable && input.isEscrowLoading) {
    workDisabledReason = "Checking payment and agreement status.";
  } else if (
    !isWorkAvailable &&
    input.isAgreementLoading &&
    hasSelectedFreelancer &&
    workPaymentReady
  ) {
    workDisabledReason = "Checking agreement acceptance.";
  } else if (!isWorkAvailable && !hasSelectedFreelancer) {
    workDisabledReason = "Select a freelancer before work can begin.";
  } else if (!isWorkAvailable && !isAgreementComplete) {
    workDisabledReason =
      input.agreementStatus === "pending_acceptance"
        ? "Waiting for the freelancer to accept the agreement."
        : "The agreement must be accepted before work can begin.";
  } else if (!isWorkAvailable) {
    workDisabledReason = "Waiting for the client to fund the payment hold.";
  }

  return {
    isAgreementAvailable: hasSelectedFreelancer,
    isAgreementComplete,
    isWorkAvailable,
    isWorkComplete,
    isHiringComplete,
    agreementDisabledReason,
    workDisabledReason,
  };
}

export function getInitialQuickJobWorkflowStep(state: IQuickJobWorkflowState): number {
  if (state.isWorkAvailable) return 2;
  if (state.isAgreementAvailable && !state.isAgreementComplete) return 1;
  return 0;
}
