import { toFriendlyError } from "@/features/common/lib/friendly-error";
import { describe, expect, it } from "vitest";

function named(name: string, message: string, code?: string) {
  return Object.assign(new Error(message), { name, ...(code ? { code } : {}) });
}

describe("toFriendlyError", () => {
  it("treats a declined wallet request as no money moved", () => {
    const result = toFriendlyError(new Error("Wallet signing was rejected."), "x");
    expect(result.kind).toBe("declined");
    expect(result.moneyMoved).toBe("no");
    expect(result.action).toBe("retry");
  });

  it("never offers a resend when the outcome is uncertain", () => {
    for (const error of [
      named("StellarTransactionPendingError", "Gas station busy"),
      new Error(
        "Stellar RPC timed out while confirming the transaction. Check the explorer before retrying.",
      ),
      named("UsdcTrustlineError", "slow", "CONFIRMATION_DELAYED"),
      named("PathPaymentError", "slow", "TIMEOUT"),
    ]) {
      const result = toFriendlyError(error, "x");
      expect(result.kind).toBe("uncertain");
      expect(result.moneyMoved).toBe("unknown");
      expect(result.action).toBe("check-status");
    }
  });

  it("recognises a short USDC balance", () => {
    const result = toFriendlyError(new Error("op_underfunded"), "x");
    expect(result.kind).toBe("not-enough-usdc");
    expect(result.action).toBe("top-up");
  });

  it("recognises a wallet that can't hold USDC yet", () => {
    expect(toFriendlyError(new Error("op_no_trust"), "x").kind).toBe("no-usdc-trustline");
    expect(toFriendlyError(named("PathPaymentError", "m", "TRUSTLINE_MISSING"), "x").kind).toBe(
      "no-usdc-trustline",
    );
  });

  it("recognises a step that is already done", () => {
    const result = toFriendlyError(
      new Error("Escrow is not in the required status for this action."),
      "x",
    );
    expect(result.kind).toBe("already-done");
    expect(result.action).toBe("refresh");
  });

  it("does not claim money is safe after a dropped connection", () => {
    const result = toFriendlyError(new Error("Failed to fetch"), "x");
    expect(result.kind).toBe("network");
    expect(result.moneyMoved).toBeUndefined();
  });

  it("keeps today's text for anything it doesn't know", () => {
    expect(toFriendlyError(new Error("Title is required."), "x").description).toBe(
      "Title is required.",
    );
    expect(toFriendlyError({ data: { message: "From Convex" } }, "x").description).toBe(
      "From Convex",
    );
    expect(toFriendlyError(undefined, "Couldn't fund the payment.").description).toBe(
      "Couldn't fund the payment.",
    );
  });
});

describe("toFriendlyError with escrow bookkeeping messages", () => {
  it("never suggests a resend after Stellar confirmed or may still confirm", () => {
    for (const message of [
      "Stellar confirmed transaction abc, but local escrow bookkeeping could not be completed. Wallet signing was rejected.",
      "Stellar has not confirmed transaction abc; escrow ID recovery could not establish its outcome. The transaction remains pending. Check its status before retrying. On-chain transaction failed: x",
    ]) {
      const result = toFriendlyError(new Error(message), "x");
      expect(result.moneyMoved).toBe("unknown");
      expect(result.action).toBe("check-status");
    }
  });
});
