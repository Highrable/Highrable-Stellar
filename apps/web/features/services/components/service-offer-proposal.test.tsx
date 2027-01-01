// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { getFunctionName, type FunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const USDC = `C${"A".repeat(55)}`;

const mocks = vi.hoisted(() => ({ propose: vi.fn() }));

vi.mock("@/core/config/env", () => ({
  env: {
    NEXT_PUBLIC_STELLAR_NETWORK: "testnet",
    NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE: "Test SDF Network ; September 2015",
    NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID: `C${"A".repeat(55)}`,
    NEXT_PUBLIC_STABLECOIN_DECIMALS: 7,
    NEXT_PUBLIC_STABLECOIN_SYMBOL: "USDC",
    NEXT_PUBLIC_NATIVE_XLM_TOKEN_CONTRACT_ID: undefined,
  },
}));
vi.mock("convex/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("convex/react")>()),
  useMutation: (mutation: FunctionReference<"mutation">) => {
    expect(getFunctionName(mutation)).toBe("service_inquiries:proposeServiceInquiryOffer");
    return mocks.propose;
  },
}));

import { toDatetimeLocalValue } from "@/features/deadlines/lib";

import { ServiceOfferProposal, type IServiceOfferProposalProps } from "./service-offer-proposal";

const NOW = Date.UTC(2027, 0, 4, 12, 0);
const DEADLINE = NOW + 60 * 60_000;
const RECEIPT = {
  inquiryId: "inquiry-a",
  offerId: "offer-a",
  versionNumber: 1,
  proposedAt: NOW,
  status: "offer_sent",
};
const UNCONFIRMED =
  "We couldn't confirm your offer was sent. Your terms are kept, and it's safe to send again.";

function renderProposal(
  onProposed = vi.fn(),
  props: Pick<IServiceOfferProposalProps, "disabled" | "onSendingChange" | "onRejected"> = {},
) {
  const view = render(
    <ServiceOfferProposal
      inquiryId="inquiry-a"
      sessionToken="token-a"
      initialValues={{
        scope: "Review all contracts",
        deliverables: "A PDF report",
        amount: "250.50",
        deadlineAt: toDatetimeLocalValue(DEADLINE),
        reviewWindowDays: "7",
      }}
      onProposed={onProposed}
      {...props}
    />,
  );
  fireEvent.click(button("Preview Offer"));
  return { onProposed, ...view };
}

const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const send = () => act(async () => button("Send Offer").click());
const sentArgs = (call: number) => mocks.propose.mock.calls[call]![0];

function editScope(value: string) {
  fireEvent.click(button("Edit Terms"));
  fireEvent.change(screen.getByLabelText("Scope"), { target: { value } });
  fireEvent.click(button("Preview Offer"));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  mocks.propose.mockResolvedValue(RECEIPT);
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.useRealTimers();
});

describe("ServiceOfferProposal", () => {
  it.each(["open", "offer_sent"] as const)(
    "submits the displayed version for a %s inquiry",
    async (status) => {
      render(
        <ServiceOfferProposal
          inquiryId="inquiry-a"
          sessionToken="token-a"
          status={status}
          currentVersion={{
            versionNumber: 2,
            proposedAt: NOW,
            proposedByUserId: "freelancer" as never,
            terms: {
              scope: "Review all contracts",
              deliverables: "A PDF report",
              amount: "250.5",
              assetContractId: USDC,
              deliveryDeadlineAt: DEADLINE,
              reviewWindowSeconds: 604800,
            },
          }}
          onProposed={vi.fn()}
        />,
      );
      fireEvent.click(button("Preview Offer"));
      await send();
      expect(sentArgs(0)).toMatchObject({
        expectedVersion: 2,
        terms: { scope: "Review all contracts", amount: "250.5" },
      });
    },
  );

  it("sends the exact arguments, then replaces the form and reports the receipt once", async () => {
    const { onProposed } = renderProposal();
    expect(mocks.propose).not.toHaveBeenCalled();
    await send();

    expect(mocks.propose).toHaveBeenCalledOnce();
    expect(sentArgs(0)).toStrictEqual({
      inquiryId: "inquiry-a",
      sessionToken: "token-a",
      operationId: expect.stringMatching(/^propose_offer:inquiry-a:.+/),
      terms: {
        scope: "Review all contracts",
        deliverables: "A PDF report",
        amount: "250.5",
        assetContractId: USDC,
        deliveryDeadlineAt: DEADLINE,
        reviewWindowSeconds: 604_800,
      },
    });
    expect(onProposed).toHaveBeenCalledOnce();
    expect(onProposed).toHaveBeenCalledWith(RECEIPT);
    const notice = screen.getByRole("status");
    expect(notice.textContent).toContain("Offer Sent");
    expect(document.activeElement).toBe(notice);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("makes one call for a double click and stays locked while pending", async () => {
    let finish!: (receipt: typeof RECEIPT) => void;
    mocks.propose.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const { onProposed } = renderProposal();
    const sendButton = button("Send Offer");
    act(() => {
      sendButton.click();
      sendButton.click();
    });
    expect(sendButton.disabled).toBe(true);
    expect(button("Edit Terms").disabled).toBe(true);
    fireEvent.click(sendButton);
    expect(mocks.propose).toHaveBeenCalledOnce();
    expect(onProposed).not.toHaveBeenCalled();

    await act(async () => finish(RECEIPT));
    expect(onProposed).toHaveBeenCalledOnce();
  });

  it("resends a lost response with the same operation ID and terms", async () => {
    mocks.propose.mockRejectedValueOnce(new Error("socket closed: request 42"));
    const { onProposed } = renderProposal();
    await send();
    expect(screen.getByRole("alert").textContent).toBe(UNCONFIRMED);
    expect(onProposed).not.toHaveBeenCalled();

    await send();
    expect(mocks.propose).toHaveBeenCalledTimes(2);
    expect(sentArgs(1)).toStrictEqual(sentArgs(0));
    expect(onProposed).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("uses a new ID for edited terms and the first ID for the original terms", async () => {
    mocks.propose.mockRejectedValue(new Error("network"));
    renderProposal();
    await send();
    editScope("Review one contract");
    await send();
    editScope("Review all contracts");
    await send();

    expect(sentArgs(1).terms.scope).toBe("Review one contract");
    expect(sentArgs(1).operationId).not.toBe(sentArgs(0).operationId);
    expect(sentArgs(2)).toStrictEqual(sentArgs(0));
  });

  it.each([
    ["BAD_REQUEST", "Offer amount is invalid.", "Offer amount is invalid."],
    [
      "FORBIDDEN",
      "A valid Highrable session is required.",
      "Reconnect the account you use for this inquiry, then try again.",
    ],
    ["INTERNAL", "raw server detail", UNCONFIRMED],
  ])("keeps the draft and allows a resend after %s", async (code, message, shown) => {
    mocks.propose.mockRejectedValueOnce(new ConvexError({ code, message }));
    const { onProposed } = renderProposal();
    await send();

    expect(screen.getByRole("alert").textContent).toBe(shown);
    expect(screen.getByText("250.5 USDC")).toBeTruthy();
    expect(onProposed).not.toHaveBeenCalled();
    expect(button("Send Offer").disabled).toBe(false);
    fireEvent.click(button("Edit Terms"));
    expect((screen.getByLabelText("Scope") as HTMLInputElement).value).toBe("Review all contracts");
    expect((screen.getByLabelText("Amount") as HTMLInputElement).value).toBe("250.50");
  });

  it.each([
    ["NOT_FOUND", "This inquiry is no longer available."],
    [
      "CONFLICT",
      "An offer was already sent for this inquiry. Reload the page to see the latest status.",
    ],
  ])("keeps the terms visible but locks the form after %s", async (code, shown) => {
    mocks.propose.mockRejectedValueOnce(new ConvexError({ code, message: "raw server detail" }));
    const { onProposed } = renderProposal();
    await send();

    expect(screen.getByRole("alert").textContent).toBe(shown);
    expect(screen.getByText("250.5 USDC")).toBeTruthy();
    expect(button("Edit Terms").disabled).toBe(true);
    expect(button("Send Offer").disabled).toBe(true);
    fireEvent.click(button("Send Offer"));
    expect(mocks.propose).toHaveBeenCalledOnce();
    expect(onProposed).not.toHaveBeenCalled();
  });

  it("does not report a receipt after unmounting", async () => {
    let finish!: (receipt: typeof RECEIPT) => void;
    mocks.propose.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const { onProposed, unmount } = renderProposal();
    await send();
    unmount();
    await act(async () => finish(RECEIPT));
    expect(onProposed).not.toHaveBeenCalled();
  });

  it("reports sending around the call, even after unmounting", async () => {
    let finish!: (receipt: typeof RECEIPT) => void;
    const onSendingChange = vi.fn();
    mocks.propose.mockImplementationOnce(() => {
      expect(onSendingChange.mock.calls).toEqual([[true]]);
      return new Promise((resolve) => (finish = resolve));
    });
    const { unmount } = renderProposal(vi.fn(), { onSendingChange });
    expect(onSendingChange).not.toHaveBeenCalled();
    await send();
    expect(mocks.propose).toHaveBeenCalledOnce();
    unmount();
    await act(async () => finish(RECEIPT));
    expect(onSendingChange.mock.calls).toEqual([[true], [false]]);
  });

  it.each([
    ["CONFLICT", 1],
    ["BAD_REQUEST", 1],
    ["NOT_FOUND", 1],
    ["FORBIDDEN", 0],
    [null, 0],
  ])("after %s, reports a refusal %i time(s)", async (code, times) => {
    const onRejected = vi.fn();
    const onSendingChange = vi.fn();
    mocks.propose.mockRejectedValueOnce(
      code ? new ConvexError({ code, message: "refused" }) : new Error("socket closed"),
    );
    renderProposal(vi.fn(), { onRejected, onSendingChange });
    await send();
    expect(onRejected).toHaveBeenCalledTimes(times);
    expect(onSendingChange).toHaveBeenLastCalledWith(false);
  });

  it("locks the form while the parent disables it", () => {
    render(
      <ServiceOfferProposal
        inquiryId="inquiry-a"
        sessionToken="token-a"
        disabled
        onProposed={vi.fn()}
      />,
    );
    expect(button("Preview Offer").disabled).toBe(true);
    expect((screen.getByLabelText("Scope") as HTMLInputElement).disabled).toBe(true);
  });
});
