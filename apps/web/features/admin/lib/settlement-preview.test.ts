import { describe, expect, it } from "vitest";

import { getSettlementPreview } from "./settlement-preview";

describe("getSettlementPreview", () => {
  it("floors the freelancer side at 7 decimals and gives the client the rest", () => {
    const preview = getSettlementPreview(100, 3333);
    expect(preview.freelancerAmount).toBe(33.33);
    expect(preview.clientAmount).toBe(66.67);
    expect(preview.freelancerPercent).toBe(33.33);
    expect(preview.clientPercent).toBe(66.67);
  });

  it("matches the contract rounding on odd stroop totals", () => {
    const preview = getSettlementPreview(0.0000003, 5000);
    expect(preview.freelancerAmount).toBe(0.0000001);
    expect(preview.clientAmount).toBe(0.0000002);
  });

  it("handles full refunds and full payouts", () => {
    expect(getSettlementPreview(250, 0)).toMatchObject({ freelancerAmount: 0, clientAmount: 250 });
    expect(getSettlementPreview(250, 10_000)).toMatchObject({
      freelancerAmount: 250,
      clientAmount: 0,
    });
  });

  it("falls back to percentages when the amount is unknown", () => {
    expect(getSettlementPreview(undefined, 4321)).toEqual({
      freelancerPercent: 43.21,
      clientPercent: 56.79,
      freelancerAmount: null,
      clientAmount: null,
      totalAmount: null,
    });
  });
});
