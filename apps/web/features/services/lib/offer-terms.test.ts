import { describe, expect, it, vi } from "vitest";

const USDC = `C${"A".repeat(55)}`;
const XLM = `C${"B".repeat(55)}`;

vi.mock("@/core/config/env", () => ({
  env: {
    NEXT_PUBLIC_STELLAR_NETWORK: "testnet",
    NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE: "Test SDF Network ; September 2015",
    NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID: `C${"A".repeat(55)}`,
    NEXT_PUBLIC_STABLECOIN_DECIMALS: 6,
    NEXT_PUBLIC_STABLECOIN_SYMBOL: "USDC",
    NEXT_PUBLIC_NATIVE_XLM_TOKEN_CONTRACT_ID: `C${"B".repeat(55)}`,
  },
}));

import { toDatetimeLocalValue } from "@/features/deadlines/lib";

import {
  formatOfferDeadline,
  getServiceOfferFieldErrors,
  toServiceOfferProposalTerms,
  type TServiceOfferField,
  type TServiceOfferFormValues,
} from "./offer-terms";

const MINUTE = 60_000;
const NOW = Date.UTC(2027, 0, 4, 12, 0);
const DEADLINE = NOW + 24 * 60 * MINUTE;

const VALID: TServiceOfferFormValues = {
  scope: "  Review the contract.\nReport issues.  ",
  deliverables: " A PDF report ",
  amount: "0250.50",
  assetContractId: USDC,
  deadlineAt: toDatetimeLocalValue(DEADLINE),
  reviewWindowDays: " 7 ",
};

function errorFor(field: TServiceOfferField, overrides: Partial<TServiceOfferFormValues>) {
  const result = getServiceOfferFieldErrors({ ...VALID, ...overrides }, NOW);
  if (result.success) return null;
  expect(Object.keys(result.fieldErrors)).toEqual([field]);
  return result.fieldErrors[field];
}

describe("getServiceOfferFieldErrors", () => {
  it("returns sanitized terms and keeps line breaks", () => {
    expect(getServiceOfferFieldErrors(VALID, NOW)).toEqual({
      success: true,
      data: {
        scope: "Review the contract.\nReport issues.",
        deliverables: "A PDF report",
        amount: "250.5",
        assetContractId: USDC,
        deadlineAt: DEADLINE,
        reviewWindowDays: 7,
      },
    });
  });

  it.each(["scope", "deliverables"] as const)("requires %s and enforces its limit", (field) => {
    expect(errorFor(field, { [field]: " \n " })).toBe(`Enter the ${field}.`);
    expect(errorFor(field, { [field]: "a".repeat(2001) })).toContain("2,000 characters or fewer");
    expect(errorFor(field, { [field]: ` ${"a".repeat(2000)} ` })).toBeNull();
  });

  it.each(["", "0", "0.00", "-5", "abc", "1e3", "1,000", "1.0000001"])(
    "rejects the amount %j",
    (amount) => {
      expect(errorFor("amount", { amount })).toBe(
        "Enter an amount above 0 with up to 6 decimal places, e.g. 250.50.",
      );
    },
  );

  it("uses the selected asset's precision without calling XLM a stablecoin", () => {
    expect(errorFor("amount", { assetContractId: XLM, amount: "1.0000001" })).toBeNull();
    const message = errorFor("amount", { assetContractId: XLM, amount: "1.00000001" });
    expect(message).toContain("up to 7 decimal places");
    expect(message).not.toMatch(/stablecoin/i);
  });

  it("keeps large amounts exact and stops at the i128 limit", () => {
    // 2^127 - 1 token units at 6 decimals.
    const largest = "170141183460469231731687303715884.105727";
    const result = getServiceOfferFieldErrors({ ...VALID, amount: largest }, NOW);
    expect(result.success && result.data.amount).toBe(largest);
    expect(errorFor("amount", { amount: "170141183460469231731687303715884.105728" })).toContain(
      "too large",
    );
  });

  it.each(["", `C${"D".repeat(55)}`])("rejects the unsupported asset %j", (assetContractId) => {
    expect(errorFor("assetContractId", { assetContractId })).toBe(
      "Choose a supported payment asset.",
    );
  });

  it("requires a deadline at least 30 minutes ahead", () => {
    const at = (offset: number) => ({ deadlineAt: toDatetimeLocalValue(NOW + offset) });
    expect(errorFor("deadlineAt", { deadlineAt: "" })).toBe("Deadline is required.");
    expect(errorFor("deadlineAt", at(-MINUTE))).toBe("Deadline must be in the future.");
    expect(errorFor("deadlineAt", at(29 * MINUTE))).toContain("at least 30 minutes");
    expect(errorFor("deadlineAt", at(30 * MINUTE))).toBeNull();
  });

  it.each(["", "0", "31", "1.5", "-1", "week"])("rejects the review window %j", (value) => {
    expect(errorFor("reviewWindowDays", { reviewWindowDays: value })).toBe(
      "Enter a whole number of days from 1 to 30.",
    );
  });

  it.each(["1", "30"])("accepts a review window of %s days", (value) => {
    expect(errorFor("reviewWindowDays", { reviewWindowDays: value })).toBeNull();
  });
});

describe("toServiceOfferProposalTerms", () => {
  it("maps to exactly the mutation's fields, with the review window in seconds", () => {
    const terms = {
      scope: "Review the contract.\nReport issues.",
      deliverables: "A PDF report",
      amount: "170141183460469231731687303715884.105727",
      assetContractId: USDC,
      deadlineAt: DEADLINE,
      reviewWindowDays: 7,
    };
    expect(toServiceOfferProposalTerms(terms)).toStrictEqual({
      scope: terms.scope,
      deliverables: terms.deliverables,
      amount: terms.amount,
      assetContractId: USDC,
      deliveryDeadlineAt: DEADLINE,
      reviewWindowSeconds: 604_800,
    });
  });
});

describe("formatOfferDeadline", () => {
  it("shows the same instant in local time with its zone and in UTC", () => {
    const label = formatOfferDeadline(Date.UTC(2027, 0, 4, 20, 0), "Asia/Manila");
    // Some ICU versions put a narrow no-break space before AM/PM.
    const clean = (value: string) => value.replace(/\s/g, " ");
    expect(clean(label.local)).toBe("Jan 5, 2027, 4:00 AM GMT+8");
    expect(clean(label.utc)).toBe("Jan 4, 2027, 8:00 PM UTC");
  });
});
