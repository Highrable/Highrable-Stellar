// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { IFormStep } from "./form/form-stepper";

import { FormStepPanel, FormStepTabs } from "./form/form-stepper";
import { StatusText } from "./status-text";

const steps: readonly IFormStep[] = [
  { id: "details", title: "Details", hint: "Describe the work." },
  { id: "budget", title: "Budget", hint: "Set a budget." },
  { id: "review", title: "Review", hint: "Check the job." },
];

describe("product UI primitives", () => {
  afterEach(cleanup);

  it("moves through form steps with arrow keys and reports progress", () => {
    const onSelect = vi.fn();
    render(<FormStepTabs steps={steps} activeIndex={0} onSelect={onSelect} idPrefix="job-form" />);

    const activeTab = screen.getByRole("tab", { name: /Details/ });
    expect(activeTab.tabIndex).toBe(0);
    fireEvent.keyDown(activeTab, { key: "ArrowRight" });

    expect(onSelect).toHaveBeenCalledWith(1);
    expect(Number(screen.getByRole("progressbar").getAttribute("aria-valuenow"))).toBeCloseTo(
      33.333,
      2,
    );
  });

  it("keeps disabled steps out of click and keyboard navigation", () => {
    const onSelect = vi.fn();
    const gatedSteps = [
      steps[0]!,
      { ...steps[1]!, disabled: true, disabledReason: "Select a freelancer first." },
      steps[2]!,
    ];
    render(
      <FormStepTabs steps={gatedSteps} activeIndex={0} onSelect={onSelect} idPrefix="workflow" />,
    );

    const lockedTab = screen.getByRole("tab", { name: /Budget/ });
    fireEvent.click(lockedTab);
    fireEvent.keyDown(screen.getByRole("tab", { name: /Details/ }), { key: "ArrowRight" });

    expect(lockedTab.hasAttribute("disabled")).toBe(true);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(2);

    fireEvent.keyDown(screen.getByRole("tab", { name: /Review/ }), { key: "Home" });
    expect(onSelect).toHaveBeenLastCalledWith(0);
  });

  it("keeps completed steps available for navigation", () => {
    const onSelect = vi.fn();
    render(
      <FormStepTabs
        steps={[{ ...steps[0]!, isComplete: true }, steps[1]!]}
        activeIndex={1}
        onSelect={onSelect}
        idPrefix="workflow-complete"
      />,
    );

    const completedTab = screen.getByRole("tab", { name: /Details/ });
    expect(completedTab.hasAttribute("disabled")).toBe(false);
    fireEvent.click(completedTab);
    expect(onSelect).toHaveBeenCalledWith(0);
  });

  it("keeps inactive panel form state mounted", () => {
    const { rerender } = render(
      <FormStepPanel stepId="work" isActive idPrefix="workflow-state">
        <input aria-label="Work draft" defaultValue="Draft text" />
      </FormStepPanel>,
    );
    const draft = screen.getByRole("textbox", { name: "Work draft" }) as HTMLInputElement;
    fireEvent.change(draft, { target: { value: "Updated draft" } });

    rerender(
      <FormStepPanel stepId="work" isActive={false} idPrefix="workflow-state">
        <input aria-label="Work draft" defaultValue="Draft text" />
      </FormStepPanel>,
    );
    rerender(
      <FormStepPanel stepId="work" isActive idPrefix="workflow-state">
        <input aria-label="Work draft" defaultValue="Draft text" />
      </FormStepPanel>,
    );

    expect((screen.getByRole("textbox", { name: "Work draft" }) as HTMLInputElement).value).toBe(
      "Updated draft",
    );
  });

  it("renders statuses as labeled semantic color badges", () => {
    render(<StatusText tone="success">Published</StatusText>);

    const badge = screen.getByText("Published");
    expect(badge.getAttribute("data-tone")).toBe("success");
    expect(badge.className).toContain("bg-success-soft");
  });

  it("supports workflow strips with completion progress and a named tab list", () => {
    const onSelect = vi.fn();
    const workflowSteps: readonly IFormStep[] = Array.from({ length: 6 }, (_, index) => ({
      id: `milestone-${index + 1}`,
      title: `Milestone ${index + 1}`,
      hint: "Fund, deliver, and release.",
      isComplete: index === 0,
      hasError: index === 2,
    }));
    render(
      <FormStepTabs
        steps={workflowSteps}
        activeIndex={1}
        onSelect={onSelect}
        idPrefix="project-workflow"
        ariaLabel="Project workflow steps"
        progressValue={25}
        progressLabel="Milestones paid"
        progressText="1 of 4 milestones paid"
        scrollable
      />,
    );

    expect(screen.getByRole("tablist", { name: "Project workflow steps" })).toBeTruthy();
    expect(screen.getAllByRole("tab")).toHaveLength(6);
    const progress = screen.getByRole("progressbar", { name: "Milestones paid" });
    expect(Number(progress.getAttribute("aria-valuenow"))).toBe(25);
    expect(screen.getByText("1 of 4 milestones paid")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /Milestone 3/ }));
    expect(onSelect).toHaveBeenCalledWith(2);
  });
});
