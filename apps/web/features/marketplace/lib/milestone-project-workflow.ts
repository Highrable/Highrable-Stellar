import type { TApplicationGateStatus } from "../types";
import type { TConvexDoc } from "@repo/convex-client";

export type TMilestoneWorkflowStatus = TConvexDoc<"milestones">["status"];

export type TMilestoneProjectAgreementStatus =
  | "draft"
  | "pending_preview"
  | "ready_to_send"
  | "pending_acceptance"
  | "accepted"
  | "locked"
  | "superseded"
  | "rejected"
  | "cancelled"
  | null
  | undefined;

/** How a milestone step reads in the project workflow. Meaning stays with Convex status. */
export type TMilestoneStepState =
  | "complete"
  | "in_progress"
  | "attention"
  | "upcoming"
  | "locked"
  | "closed";

export interface IMilestoneWorkflowInput {
  readonly id: string;
  readonly order: number;
  readonly title: string;
  readonly status: TMilestoneWorkflowStatus;
  readonly gateStatus?: TApplicationGateStatus;
  readonly gateMessage?: string;
}

export interface IMilestoneProjectWorkflowStep {
  readonly id: string;
  readonly kind: "agreement" | "milestone";
  readonly title: string;
  readonly hint: string;
  readonly isComplete: boolean;
  readonly hasError: boolean;
  /** Index into the input milestone list, for milestone steps. */
  readonly milestoneIndex?: number;
  readonly state?: TMilestoneStepState;
}

const IN_PROGRESS_STATUSES = new Set<TMilestoneWorkflowStatus>([
  "assigned",
  "escrow_created",
  "funded",
  "submitted",
  "revision_requested",
  "revision_submitted",
]);

const STEP_STATE_HINTS: Record<TMilestoneStepState, string> = {
  complete: "Paid. This milestone is finished.",
  in_progress: "In progress. Fund, deliver, review, and release this milestone.",
  attention: "Disputed. Payment actions are paused while the problem is reviewed.",
  upcoming: "Open for applications.",
  locked: "Available after the previous milestone is finished.",
  closed: "Cancelled. No further work happens on this milestone.",
};

export function getMilestoneStepState(
  status: TMilestoneWorkflowStatus,
  gateStatus?: TApplicationGateStatus,
): TMilestoneStepState {
  if (status === "released") return "complete";
  if (status === "disputed") return "attention";
  if (status === "cancelled") return "closed";
  if (IN_PROGRESS_STATUSES.has(status)) return "in_progress";
  if (gateStatus === "locked" || status === "draft") return "locked";
  return "upcoming";
}

export function isMilestoneProjectAgreementComplete(
  status: TMilestoneProjectAgreementStatus,
): boolean {
  return status === "accepted" || status === "locked";
}

/**
 * Builds the project workflow: an optional agreement step for participants, then one step per
 * milestone in order. Steps never become disabled; per-milestone gates and actions stay inside
 * each milestone panel and remain enforced by the backend.
 */
export function getMilestoneProjectWorkflowSteps({
  milestones,
  showAgreementStep,
  agreementStatus,
}: {
  readonly milestones: readonly IMilestoneWorkflowInput[];
  readonly showAgreementStep: boolean;
  readonly agreementStatus?: TMilestoneProjectAgreementStatus;
}): IMilestoneProjectWorkflowStep[] {
  const steps: IMilestoneProjectWorkflowStep[] = [];

  if (showAgreementStep) {
    steps.push({
      id: "agreement",
      kind: "agreement",
      title: "Agreement",
      hint: "Prepare, review, and accept the work agreement for this project.",
      isComplete: isMilestoneProjectAgreementComplete(agreementStatus),
      hasError: false,
    });
  }

  milestones.forEach((milestone, milestoneIndex) => {
    const state = getMilestoneStepState(milestone.status, milestone.gateStatus);
    const stateHint =
      state === "locked" && milestone.gateMessage ? milestone.gateMessage : STEP_STATE_HINTS[state];

    steps.push({
      id: `milestone-${milestone.id}`,
      kind: "milestone",
      title: `Milestone ${milestone.order}`,
      hint: `${milestone.title}. ${stateHint}`,
      isComplete: state === "complete",
      hasError: state === "attention",
      milestoneIndex,
      state,
    });
  });

  return steps;
}

/**
 * Opens the step that most likely needs the viewer: a disputed milestone first, then the first
 * milestone still in progress or open, otherwise the last milestone (a finished project).
 */
export function getInitialMilestoneProjectStep(
  steps: readonly IMilestoneProjectWorkflowStep[],
): number {
  if (steps.length === 0) return 0;

  const attentionIndex = steps.findIndex((step) => step.state === "attention");
  if (attentionIndex >= 0) return attentionIndex;

  const activeIndex = steps.findIndex(
    (step) => step.state === "in_progress" || step.state === "upcoming",
  );
  if (activeIndex >= 0) return activeIndex;

  for (let index = steps.length - 1; index >= 0; index -= 1) {
    if (steps[index]?.kind === "milestone") return index;
  }
  return 0;
}

/** Share of milestones paid, as a 0–100 progress value. */
export function getMilestoneProjectProgress(
  steps: readonly IMilestoneProjectWorkflowStep[],
): number {
  const milestoneSteps = steps.filter((step) => step.kind === "milestone");
  if (milestoneSteps.length === 0) return 0;
  const completed = milestoneSteps.filter((step) => step.isComplete).length;
  return (completed / milestoneSteps.length) * 100;
}
