import { describe, expect, it } from "vitest";

import {
  getInitialMilestoneProjectStep,
  getMilestoneProjectProgress,
  getMilestoneProjectWorkflowSteps,
  getMilestoneStepState,
  type IMilestoneWorkflowInput,
} from "./milestone-project-workflow";

function milestone(
  order: number,
  status: IMilestoneWorkflowInput["status"],
  gateStatus?: IMilestoneWorkflowInput["gateStatus"],
  gateMessage?: string,
): IMilestoneWorkflowInput {
  return {
    id: `m${order}`,
    order,
    title: `Phase ${order}`,
    status,
    ...(gateStatus ? { gateStatus } : {}),
    ...(gateMessage ? { gateMessage } : {}),
  };
}

describe("milestone project workflow", () => {
  it("maps Convex milestone statuses to step states without inventing new ones", () => {
    expect(getMilestoneStepState("released")).toBe("complete");
    expect(getMilestoneStepState("disputed")).toBe("attention");
    expect(getMilestoneStepState("cancelled")).toBe("closed");
    for (const status of [
      "assigned",
      "escrow_created",
      "funded",
      "submitted",
      "revision_requested",
      "revision_submitted",
    ] as const) {
      expect(getMilestoneStepState(status)).toBe("in_progress");
    }
    expect(getMilestoneStepState("open", "open")).toBe("upcoming");
    expect(getMilestoneStepState("open", "locked")).toBe("locked");
    expect(getMilestoneStepState("draft")).toBe("locked");
  });

  it("adds the agreement step only for participants and marks it complete once accepted", () => {
    const milestones = [milestone(1, "open", "open")];

    const guestSteps = getMilestoneProjectWorkflowSteps({ milestones, showAgreementStep: false });
    expect(guestSteps.map((step) => step.id)).toEqual(["milestone-m1"]);

    const pending = getMilestoneProjectWorkflowSteps({
      milestones,
      showAgreementStep: true,
      agreementStatus: "pending_acceptance",
    });
    expect(pending.map((step) => step.kind)).toEqual(["agreement", "milestone"]);
    expect(pending[0]?.isComplete).toBe(false);

    for (const status of ["accepted", "locked"] as const) {
      const accepted = getMilestoneProjectWorkflowSteps({
        milestones,
        showAgreementStep: true,
        agreementStatus: status,
      });
      expect(accepted[0]?.isComplete).toBe(true);
    }
  });

  it("uses the backend gate message for locked milestones and flags disputes", () => {
    const steps = getMilestoneProjectWorkflowSteps({
      milestones: [
        milestone(1, "disputed"),
        milestone(2, "open", "locked", "Opens after milestone 1 is paid."),
      ],
      showAgreementStep: false,
    });

    expect(steps[0]?.hasError).toBe(true);
    expect(steps[0]?.isComplete).toBe(false);
    expect(steps[1]?.hint).toContain("Opens after milestone 1 is paid.");
    expect(steps[1]?.milestoneIndex).toBe(1);
  });

  it("opens a disputed milestone first, then the first unfinished one", () => {
    const disputed = getMilestoneProjectWorkflowSteps({
      milestones: [milestone(1, "funded"), milestone(2, "disputed")],
      showAgreementStep: true,
      agreementStatus: "accepted",
    });
    expect(getInitialMilestoneProjectStep(disputed)).toBe(2);

    const inProgress = getMilestoneProjectWorkflowSteps({
      milestones: [
        milestone(1, "released"),
        milestone(2, "funded"),
        milestone(3, "open", "locked"),
      ],
      showAgreementStep: true,
      agreementStatus: "accepted",
    });
    expect(getInitialMilestoneProjectStep(inProgress)).toBe(2);
  });

  it("falls back to the last milestone for finished projects and handles empty projects", () => {
    const finished = getMilestoneProjectWorkflowSteps({
      milestones: [milestone(1, "released"), milestone(2, "cancelled")],
      showAgreementStep: true,
      agreementStatus: "locked",
    });
    expect(getInitialMilestoneProjectStep(finished)).toBe(2);
    expect(getMilestoneProjectProgress(finished)).toBe(50);

    expect(getInitialMilestoneProjectStep([])).toBe(0);
    const agreementOnly = getMilestoneProjectWorkflowSteps({
      milestones: [],
      showAgreementStep: true,
      agreementStatus: null,
    });
    expect(getInitialMilestoneProjectStep(agreementOnly)).toBe(0);
    expect(getMilestoneProjectProgress(agreementOnly)).toBe(0);
  });
});
