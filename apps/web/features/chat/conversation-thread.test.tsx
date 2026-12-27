import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ConversationThread } from "./components/conversation-thread";

const mocks = vi.hoisted(() => ({
  token: "verified-session",
  wallet: "G" + "A".repeat(55),
  conversation: {
    _id: "work-conversation",
    parentType: "job",
    clientWallet: "G" + "A".repeat(55),
    status: "active",
    lastMessageId: "message-peer",
  } as Record<string, unknown>,
  messages: [] as Array<Record<string, unknown>>,
  mutation: vi.fn(),
  lookup: vi.fn(),
  page: vi.fn(),
  loadMore: vi.fn(),
  pageStatus: "Exhausted",
}));

vi.mock("@/features/newsfeed/session", () => ({
  useSocialSession: () => ({ token: mocks.token, viewer: null }),
}));
vi.mock("@/core/wallet/hooks/use-highrable-wallet-identity", () => ({
  useHighrableWalletIdentity: () => ({ walletAddress: mocks.wallet, walletType: "freighter" }),
}));
vi.mock("@/features/common", () => ({
  sanitizeMultilineInput: (value: string) => value,
  showWarningToast: vi.fn(),
}));
vi.mock("@/features/attachments/components", () => ({
  AttachmentFileIcon: () => null,
  AttachmentTypeBadge: ({ type }: { type: string }) => <span>{type}</span>,
  AttachmentUploader: ({
    onChange,
  }: {
    onChange: (value: Array<{ id: string; name: string; type: string; status: "ready" }>) => void;
  }) => (
    <button
      type="button"
      onClick={() =>
        onChange([{ id: "work-attachment", name: "brief.pdf", type: "document", status: "ready" }])
      }
    >
      Add work attachment
    </button>
  ),
}));
vi.mock("@repo/ui/components/highrable/v2-marketing", () => ({
  HighrableV2Badge: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));
vi.mock("@repo/ui/components/highrable/v2-theme", () => ({
  V2_BUTTON_PRIMARY_CLASS: "primary",
}));
vi.mock("@repo/ui/components/ui/sheet", () => ({
  Sheet: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SheetTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SheetClose: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SheetContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SheetHeader: ({ children }: { children: React.ReactNode }) => <header>{children}</header>,
  SheetTitle: ({ children, ...props }: React.HTMLAttributes<HTMLHeadingElement>) => (
    <h2 {...props}>{children}</h2>
  ),
  SheetDescription: ({ children, ...props }: React.HTMLAttributes<HTMLParagraphElement>) => (
    <p {...props}>{children}</p>
  ),
}));
vi.mock("convex/react", () => ({
  useQuery: (_reference: unknown, args: unknown) => mocks.lookup(args),
  useMutation: () => mocks.mutation,
  usePaginatedQuery: (_reference: unknown, args: unknown) => {
    mocks.page(args);
    return { results: mocks.messages, status: mocks.pageStatus, loadMore: mocks.loadMore };
  },
}));

beforeEach(() => {
  vi.stubGlobal("React", React);
  mocks.token = "verified-session";
  mocks.wallet = "G" + "A".repeat(55);
  mocks.conversation = {
    _id: "work-conversation",
    parentType: "job",
    clientWallet: mocks.wallet,
    status: "active",
    lastMessageId: "message-peer",
  };
  mocks.messages = [
    {
      _id: "message-peer",
      kind: "user",
      body: "I uploaded the first draft.",
      senderWallet: "G" + "B".repeat(55),
      senderRole: "freelancer",
      senderWalletType: "freighter",
      senderProfile: {
        walletAddress: "G" + "B".repeat(55),
        displayName: "Ben Designer",
        avatarUrl: "/ben.png",
      },
      status: "active",
      createdAt: Date.now(),
      attachments: [],
    },
  ];
  mocks.mutation.mockReset();
  mocks.lookup
    .mockReset()
    .mockImplementation((args) => (args === "skip" ? undefined : mocks.conversation));
  mocks.page.mockClear();
  mocks.loadMore.mockClear();
  mocks.pageStatus = "Exhausted";
  mocks.mutation.mockResolvedValue(undefined);
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("keeps work-thread replies and attachments connected to the current conversation", async () => {
  render(<ConversationThread parentType="job" parentId="job-1" title="Brand refresh" />);

  fireEvent.click(screen.getByRole("button", { name: "Reply" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Message text" }), {
    target: { value: "I will review the draft." },
  });
  fireEvent.click(screen.getByRole("button", { name: "Show attachment uploader" }));
  fireEvent.click(screen.getByRole("button", { name: "Add work attachment" }));
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));

  await waitFor(() =>
    expect(mocks.mutation).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: "work-conversation",
        sessionToken: "verified-session",
        body: "I will review the draft.",
        attachmentIds: ["work-attachment"],
        replyToMessageId: "message-peer",
      }),
    ),
  );
});

it.each(["locked", "archived"])("keeps %s work threads read-only", (status) => {
  mocks.conversation.status = status;
  render(<ConversationThread parentType="job" parentId="job-1" title="Brand refresh" />);

  expect(screen.getByRole("status").textContent).toContain(`This conversation is ${status}.`);
  expect(screen.getByRole("textbox", { name: "Message text" }).hasAttribute("disabled")).toBe(true);
  expect(
    screen.getByRole("button", { name: "Show attachment uploader" }).hasAttribute("disabled"),
  ).toBe(true);
  expect(screen.getByRole("button", { name: "Send message" }).hasAttribute("disabled")).toBe(true);
});

const inquiry = () => <ConversationThread parentType="service_inquiry" parentId="inquiry-a" />;

it.each(["client", "freelancer"])(
  "lets the %s page and reply inline without attachments",
  async (role) => {
    mocks.conversation = {
      ...mocks.conversation,
      _id: "discussion",
      parentType: "service_inquiry",
      clientWallet: role === "client" ? mocks.wallet : "other",
    };
    mocks.pageStatus = "CanLoadMore";
    render(inquiry());
    expect(mocks.lookup).toHaveBeenCalledWith({
      parentType: "service_inquiry",
      parentId: "inquiry-a",
      sessionToken: mocks.token,
    });
    expect(mocks.page).toHaveBeenCalledWith({
      conversationId: "discussion",
      sessionToken: mocks.token,
    });
    expect(screen.queryByRole("button", { name: /attachment|open work chat/i })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Load older messages" }));
    expect(mocks.loadMore).toHaveBeenCalledWith(50);
    fireEvent.click(screen.getByRole("button", { name: "Reply" }));
    const input = screen.getByRole("textbox", { name: "Message text" });
    expect(document.activeElement).toBe(input);
    fireEvent.change(input, { target: { value: "How about Friday?" } });
    mocks.mutation.mockClear();
    fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(mocks.mutation).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(mocks.mutation).toHaveBeenCalledWith({
      sessionToken: mocks.token,
      conversationId: "discussion",
      replyToMessageId: "message-peer",
      attachmentIds: [],
      body: "How about Friday?",
    });
    await waitFor(() => expect(screen.queryByLabelText("Cancel reply")).toBeNull());
  },
);

it("waits for lookup and retries provisioning an older inquiry with no thread", async () => {
  mocks.messages = [];
  mocks.lookup.mockReturnValueOnce(undefined).mockReturnValue(null);
  mocks.mutation
    .mockRejectedValueOnce(new Error("private metadata"))
    .mockResolvedValueOnce("new-thread");
  const view = render(inquiry());
  expect(screen.getByRole("status").textContent).toContain("Loading conversation");
  expect(mocks.mutation).not.toHaveBeenCalled();
  view.rerender(inquiry());
  expect((await screen.findByRole("alert")).textContent).not.toContain("private metadata");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("No messages yet.")).toBeTruthy();
  expect(mocks.mutation).toHaveBeenNthCalledWith(2, {
    parentType: "service_inquiry",
    parentId: "inquiry-a",
    sessionToken: mocks.token,
  });
  expect(mocks.page).toHaveBeenLastCalledWith({
    conversationId: "new-thread",
    sessionToken: mocks.token,
  });
  expect(screen.queryByText(/attach a file/i)).toBeNull();
});

it("announces pending sends, preserves a failed draft and allows a retry", async () => {
  mocks.messages = [];
  render(inquiry());
  mocks.mutation.mockClear();
  let fail!: (error: Error) => void;
  mocks.mutation.mockReturnValueOnce(
    new Promise((_, reject) => {
      fail = reject;
    }),
  );
  const input = screen.getByRole<HTMLTextAreaElement>("textbox");
  const send = screen.getByRole("button", { name: "Send message" });
  expect(send.hasAttribute("disabled")).toBe(true);
  fireEvent.change(input, { target: { value: "A question" } });
  fireEvent.click(send);
  expect(screen.getByText("Sending message…").getAttribute("role")).toBe("status");
  fireEvent.click(send);
  expect(mocks.mutation).toHaveBeenCalledOnce();
  await act(async () => fail(new Error("private metadata")));
  expect(screen.getByRole("alert").textContent).toContain("Message not sent");
  expect(input.value).toBe("A question");
  fireEvent.click(send);
  await waitFor(() => expect(input.value).toBe(""));
  expect(mocks.mutation).toHaveBeenCalledTimes(2);
});

describe("closed inquiry", () => {
  beforeEach(() => {
    mocks.conversation = {
      ...mocks.conversation,
      _id: "discussion",
      parentType: "service_inquiry",
    };
    mocks.messages = [
      ...mocks.messages,
      {
        _id: "message-own",
        kind: "user",
        body: "Thanks, I will review it.",
        senderWallet: mocks.wallet,
        senderRole: "client",
        senderWalletType: "freighter",
        status: "active",
        createdAt: Date.now() + 1,
        attachments: [],
      },
    ];
  });

  function expectReadOnlyHistory() {
    expect(screen.getByText("I uploaded the first draft.")).toBeTruthy();
    expect(screen.getByText("Thanks, I will review it.")).toBeTruthy();
    expect(screen.getByText(/This discussion is closed\./).getAttribute("role")).toBe("status");
    expect(screen.getByRole("textbox", { name: "Message text" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(screen.getByRole("button", { name: "Send message" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(screen.queryByRole("button", { name: "Reply" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  }

  it("keeps history read-only from the confirmed inquiry status", () => {
    render(<ConversationThread parentType="service_inquiry" parentId="inquiry-a" readOnly />);
    expectReadOnlyHistory();
    expect(mocks.page).toHaveBeenCalledWith({
      conversationId: "discussion",
      sessionToken: mocks.token,
    });
    expect(mocks.mutation).toHaveBeenCalledWith({
      conversationId: "discussion",
      sessionToken: mocks.token,
      lastReadMessageId: "message-peer",
    });
  });

  it("keeps history read-only from a locked thread lookup", () => {
    mocks.conversation.status = "locked";
    render(inquiry());
    expectReadOnlyHistory();
  });

  it("drops an in-progress reply when the discussion closes", () => {
    const view = render(inquiry());
    fireEvent.click(screen.getAllByRole("button", { name: "Reply" })[0]!);
    expect(screen.getByLabelText("Cancel reply")).toBeTruthy();
    view.rerender(
      <ConversationThread parentType="service_inquiry" parentId="inquiry-a" readOnly />,
    );
    expect(screen.queryByLabelText("Cancel reply")).toBeNull();
    expectReadOnlyHistory();
  });
});

it("keeps reply actions on a locked work thread", () => {
  mocks.conversation.status = "locked";
  render(<ConversationThread parentType="job" parentId="job-1" title="Brand refresh" />);
  expect(screen.getByRole("status").textContent).toContain("This conversation is locked.");
  expect(screen.getByRole("button", { name: "Reply" })).toBeTruthy();
});
