import { describe, expect, it } from "vitest";

import { getInitialQuickJobWorkflowStep, getQuickJobWorkflowState } from "./quick-job-workflow";

describe("quick job workflow tabs", () => {
  it("keeps hiring and payment available for pre-funded jobs before selection", () => {
    const state = getQuickJobWorkflowState({
      jobStatus: "open",
      escrowStatus: "funded",
      agreementStatus: null,
    });

    expect(state.isAgreementAvailable).toBe(false);
    expect(state.isWorkAvailable).toBe(false);
    expect(state.isHiringComplete).toBe(false);
    expect(state.agreementDisabledReason).toMatch(/freelancer must be selected/i);
    expect(state.workDisabledReason).toMatch(/select a freelancer/i);
    expect(getInitialQuickJobWorkflowStep(state)).toBe(0);
  });

  it("opens the agreement step after selection and Work after acceptance and funding", () => {
    const selected = getQuickJobWorkflowState({
      jobStatus: "selected",
      selectedFreelancerWallet: "GCLIENTSELECTED",
      escrowStatus: "created",
      agreementStatus: "pending_acceptance",
    });
    expect(selected.isAgreementAvailable).toBe(true);
    expect(selected.isAgreementComplete).toBe(false);
    expect(selected.isWorkAvailable).toBe(false);
    expect(selected.workDisabledReason).toMatch(/waiting for the freelancer/i);
    expect(getInitialQuickJobWorkflowStep(selected)).toBe(1);

    const ready = getQuickJobWorkflowState({
      jobStatus: "funded",
      selectedFreelancerWallet: "GCLIENTSELECTED",
      escrowStatus: "funded",
      agreementStatus: "accepted",
    });
    expect(ready.isHiringComplete).toBe(true);
    expect(ready.isAgreementComplete).toBe(true);
    expect(ready.isWorkAvailable).toBe(true);
    expect(getInitialQuickJobWorkflowStep(ready)).toBe(2);
  });

  it("preserves access to progressed legacy and terminal jobs", () => {
    const progressed = getQuickJobWorkflowState({
      jobStatus: "revision_submitted",
      selectedFreelancerWallet: "GCLIENTSELECTED",
      escrowStatus: "submitted",
      agreementStatus: null,
    });
    expect(progressed.isAgreementComplete).toBe(true);
    expect(progressed.isWorkAvailable).toBe(true);

    for (const jobStatus of ["cancelled", "disputed"] as const) {
      const terminal = getQuickJobWorkflowState({
        jobStatus,
        agreementStatus: null,
        isEscrowLoading: true,
        isAgreementLoading: true,
      });
      expect(terminal.isWorkAvailable).toBe(true);
      expect(terminal.isWorkComplete).toBe(true);
    }
  });

  it("shows loading guidance while payment and agreement state is unresolved", () => {
    const state = getQuickJobWorkflowState({
      jobStatus: "selected",
      selectedFreelancerWallet: "GCLIENTSELECTED",
      isEscrowLoading: true,
      isAgreementLoading: true,
    });

    expect(state.isWorkAvailable).toBe(false);
    expect(state.workDisabledReason).toMatch(/checking payment and agreement/i);
  });
});
