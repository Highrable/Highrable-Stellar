// @vitest-environment jsdom

import ServiceInquiryRoute from "@/app/marketplace/services/inquiries/[inquiryId]/page";
import { toDatetimeLocalValue } from "@/features/deadlines/lib";
import { SocialSessionProvider } from "@/features/newsfeed/session";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  calls,
  CLIENT,
  decideOffer,
  FREELANCER,
  INQUIRY_ID,
  resetInquiryBackend,
  seedDiscussion,
  seedOffer,
  type TAccount,
} from "../testing/private-inquiry-backend";

// The route, session provider, offer panel and form are real and share one in-memory backend.
// Only the wallet, the session request, Convex, the asset config and the date picker are replaced.
const mocks = vi.hoisted(() => ({
  identity: { isConnected: true, walletAddress: "", walletType: "external_wallet" },
  session: vi.fn(),
}));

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
vi.mock("@/core/wallet/hooks/use-highrable-wallet-identity", () => ({
  useHighrableWalletIdentity: () => mocks.identity,
}));
vi.mock("@/core/wallet/hooks/use-wallet", () => ({
  useWallet: () => ({ authenticateWallet: vi.fn() }),
}));
vi.mock("@/core/wallet/passkey-smart-account-context", () => ({
  usePasskeySmartAccount: () => ({ credentialId: "credential" }),
}));
vi.mock("@/core/wallet/components/wallet-connect-trigger", () => ({
  WalletConnectTrigger: () => <button type="button">Connect wallet</button>,
}));
vi.mock("@/core/wallet/auth/social-session-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/core/wallet/auth/social-session-client")>()),
  requestVerifiedSession: mocks.session,
}));
vi.mock("convex/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("convex/react")>()),
  ...(await import("../testing/private-inquiry-backend")).convexHooks,
}));
vi.mock("@repo/ui/components/ui-customs/date-time-picker", () => ({
  DateTimePicker: ({
    id,
    value,
    disabled,
    onValueChange,
  }: {
    id?: string;
    value: string;
    disabled?: boolean;
    onValueChange: (value: string) => void;
  }) => (
    <input
      id={id}
      aria-label="Delivery Deadline"
      value={value}
      disabled={disabled}
      onChange={(event) => onValueChange(event.target.value)}
    />
  ),
}));

// Accessible-role queries over the whole page are slow in jsdom when the machine is busy.
vi.setConfig({ testTimeout: 20_000 });

const NEWER_OFFER = "A newer offer is available. Review your edits against its terms.";
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const findButton = (name: string) => screen.findByRole<HTMLButtonElement>("button", { name });
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const currentVersion = (version: number) =>
  screen.findByRole("heading", { name: new RegExp(`^Current version ${version} `) });
const sentVersions = () => calls.propose.mock.calls.map(([args]) => args.expectedVersion);

async function openAs(account: TAccount) {
  mocks.identity = { ...mocks.identity, walletAddress: account.wallet };
  const page = await ServiceInquiryRoute({ params: Promise.resolve({ inquiryId: INQUIRY_ID }) });
  render(<SocialSessionProvider>{page}</SocialSessionProvider>);
  await screen.findByText(account === CLIENT ? "You’re the client" : "You’re the freelancer");
  await waitFor(() => expect(screen.queryByText("Loading offer terms…")).toBeNull());
}

function enter(name: string, value: string) {
  fireEvent.change(field(name), { target: { value } });
}

/** Opens a prefilled form and moves an edited draft to its preview. */
async function previewEdit(action: string, scope: string) {
  fireEvent.click(await findButton(action));
  enter("Scope", scope);
  fireEvent.click(button("Preview Offer"));
}

const send = () => act(async () => button("Send Offer").click());

/** Holds the next proposal until the test settles it. */
function deferProposal() {
  const respond = calls.propose.getMockImplementation()!;
  let settle!: (failure?: Error) => void;
  const gate = new Promise<void>((resolve, reject) => {
    settle = (failure) => (failure ? reject(failure) : resolve());
  });
  calls.propose.mockImplementationOnce(async (args) => {
    await gate;
    return respond(args);
  });
  return (failure?: Error) => act(async () => settle(failure));
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  // Render the confirm dialog as the desktop Radix dialog.
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: true,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  resetInquiryBackend();
  seedDiscussion();
  mocks.session.mockImplementation(async ({ address }: { address: string }) => ({
    token: [CLIENT, FREELANCER].find(({ wallet }) => wallet === address)?.token,
    expiresAt: Date.now() + 60_000,
  }));
});

afterEach(() => {
  cleanup();
  mocks.session.mockReset();
  vi.unstubAllGlobals();
});

describe("sending an offer from the private panel", () => {
  it("sends a first offer without an expected version, then shows version 1", async () => {
    await openAs(FREELANCER);
    fireEvent.click(await findButton("Create offer"));
    enter("Scope", "Design a logo");
    enter("Deliverables", "SVG files");
    enter("Amount", "120");
    enter("Delivery Deadline", toDatetimeLocalValue(Date.now() + 86_400_000));
    enter("Review Window (Days)", "5");
    fireEvent.click(button("Preview Offer"));
    await send();

    expect(await currentVersion(1)).toBeTruthy();
    expect(calls.propose).toHaveBeenCalledOnce();
    expect(calls.propose.mock.calls[0]![0]).not.toHaveProperty("expectedVersion");
    expect(calls.propose.mock.calls[0]![0]).toMatchObject({
      inquiryId: INQUIRY_ID,
      sessionToken: FREELANCER.token,
      terms: { scope: "Design a logo", amount: "120" },
    });
    expect(screen.getByText("Offer Sent", { selector: "[tabindex] *" })).toBeTruthy();
    expect(button("Revise offer")).toBeTruthy();
  });

  it("revises the version shown and opens the next revision on the new terms", async () => {
    seedOffer();
    await openAs(FREELANCER);
    await previewEdit("Revise offer", "Second scope");
    await send();
    expect(await currentVersion(2)).toBeTruthy();

    fireEvent.click(button("Revise offer"));
    expect(field("Scope").value).toBe("Second scope");
    enter("Scope", "Third scope");
    fireEvent.click(button("Preview Offer"));
    await send();
    expect(await currentVersion(3)).toBeTruthy();
    expect(sentVersions()).toEqual([1, 2]);
  });

  it("sends a new offer after a decline", async () => {
    seedOffer({}, "declined");
    await openAs(FREELANCER);
    await previewEdit("Send a new offer", "Smaller scope");
    await send();
    expect(await currentVersion(2)).toBeTruthy();
    expect(sentVersions()).toEqual([1]);

    // The sent notice must not outlive the version it describes.
    decideOffer("declined");
    fireEvent.click(button("Refresh offer"));
    expect(await findButton("Send a new offer")).toBeTruthy();
    expect(screen.queryByText(/saved in this inquiry for the client/)).toBeNull();
  });
});

describe("coordinating with close and refresh", () => {
  it("blocks close and refresh while an offer is sending, then restores them on failure", async () => {
    seedOffer({}, "declined");
    await openAs(FREELANCER);
    await previewEdit("Send a new offer", "Smaller scope");
    const settle = deferProposal();
    const sendButton = button("Send Offer");
    act(() => {
      sendButton.click();
      sendButton.click();
    });
    expect(calls.propose).toHaveBeenCalledOnce();
    expect(button("Close discussion").disabled).toBe(true);
    expect(button("Refresh offer").disabled).toBe(true);
    fireEvent.click(button("Close discussion"));
    expect(screen.queryByRole("dialog")).toBeNull();

    await settle(new Error("socket closed"));
    expect(button("Close discussion").disabled).toBe(false);
    expect(button("Refresh offer").disabled).toBe(false);
    // An unknown result can be resent with the same operation ID.
    await send();
    expect(calls.propose.mock.calls[1]).toEqual(calls.propose.mock.calls[0]);
    expect(await currentVersion(2)).toBeTruthy();
    expect(calls.close).not.toHaveBeenCalled();
  });

  it("retries only the read when a confirmed offer can't be read back", async () => {
    seedOffer({}, "declined");
    await openAs(FREELANCER);
    await previewEdit("Send a new offer", "Smaller scope");
    calls.offer.mockRejectedValueOnce(new Error("Private backend detail"));
    await send();

    const retry = await findButton("Retry offer");
    expect(screen.getByText(/saved in this inquiry for the client/)).toBeTruthy();
    expect(button("Close discussion").disabled).toBe(true);
    for (const name of ["Send Offer", "Preview Offer", "Send a new offer", "Revise offer"]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }

    const reads = calls.offer.mock.calls.length;
    fireEvent.click(retry);
    expect(await currentVersion(2)).toBeTruthy();
    expect(calls.offer).toHaveBeenCalledTimes(reads + 1);
    expect(calls.propose).toHaveBeenCalledOnce();
    expect(button("Revise offer")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Close discussion" })).toBeNull();
  });

  it("keeps an open revision draft through a failed refresh", async () => {
    seedOffer();
    await openAs(FREELANCER);
    fireEvent.click(await findButton("Revise offer"));
    enter("Scope", "Edited scope");
    calls.offer.mockRejectedValueOnce(new Error("Private backend detail"));
    fireEvent.click(button("Refresh offer"));

    fireEvent.click(await findButton("Retry offer"));
    expect(field("Scope").value).toBe("Edited scope");
    expect(screen.queryByText(NEWER_OFFER)).toBeNull();
    expect(await currentVersion(1)).toBeTruthy();
    expect(field("Scope").value).toBe("Edited scope");
    fireEvent.click(button("Preview Offer"));
    await send();
    expect(sentVersions()).toEqual([1]);
  });

  it("loads the latest terms next to the edits after a conflict", async () => {
    seedOffer();
    await openAs(FREELANCER);
    await previewEdit("Revise offer", "My edited scope");
    seedOffer({ scope: "Scope from another tab" });
    await send();

    expect(await currentVersion(2)).toBeTruthy();
    expect(screen.getByText("Scope from another tab")).toBeTruthy();
    expect(screen.getByText("My edited scope")).toBeTruthy();
    expect(screen.getByText(NEWER_OFFER)).toBeTruthy();
    expect(button("Send Offer").disabled).toBe(true);
    expect(calls.propose).toHaveBeenCalledOnce();
  });

  it("disables the form while a close is in flight", async () => {
    seedOffer({}, "declined");
    await openAs(FREELANCER);
    await previewEdit("Send a new offer", "Smaller scope");
    let fail!: (error: Error) => void;
    calls.close.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    fireEvent.click(button("Close discussion"));
    fireEvent.click(await findButton("Close Discussion"));
    // Cancel hides the dialog but can't stop the close.
    fireEvent.click(button("Cancel"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(button("Send Offer").disabled).toBe(true);

    await act(async () => fail(new Error("offline")));
    expect(button("Send Offer").disabled).toBe(false);
    expect(calls.propose).not.toHaveBeenCalled();
  });
});

describe("who sees the offer controls", () => {
  const actions = /^(Create offer|Revise offer|Send a new offer)$/;

  it.each(["none", "proposed", "declined"] as const)(
    "hides them from the client when the offer is %s",
    async (offer) => {
      if (offer !== "none") seedOffer({}, offer === "declined" ? offer : undefined);
      await openAs(CLIENT);
      await screen.findByText(offer === "none" ? "No offer yet." : /^Current version 1/);
      expect(screen.queryByRole("button", { name: actions })).toBeNull();
    },
  );

  it("hides them from the freelancer once the offer is accepted", async () => {
    seedOffer({}, "accepted");
    await openAs(FREELANCER);
    await currentVersion(1);
    expect(screen.queryByRole("button", { name: actions })).toBeNull();
  });

  it("removes them when the freelancer closes the discussion", async () => {
    await openAs(FREELANCER);
    await findButton("Create offer");
    fireEvent.click(button("Close discussion"));
    fireEvent.click(await findButton("Close Discussion"));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: actions, hidden: true })).toBeNull(),
    );
    expect(calls.close).toHaveBeenCalledOnce();
  });

  it("waits for the offer before naming an action", async () => {
    seedOffer({}, "declined");
    calls.offer.mockRejectedValueOnce(new Error("offline"));
    await openAs(FREELANCER);
    const retry = await findButton("Retry offer");
    expect(screen.queryByRole("button", { name: actions })).toBeNull();
    fireEvent.click(retry);
    expect(await findButton("Send a new offer")).toBeTruthy();
  });
});

it("moves focus to the form heading on open and back to the button on cancel", async () => {
  seedOffer();
  await openAs(FREELANCER);
  fireEvent.click(await findButton("Revise offer"));
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Revise offer" }));
  fireEvent.click(button("Cancel"));
  expect(document.activeElement).toBe(button("Revise offer"));
  expect(screen.queryByLabelText("Scope")).toBeNull();
});
