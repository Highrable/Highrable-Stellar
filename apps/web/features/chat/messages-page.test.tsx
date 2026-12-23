import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TConvexDoc } from "@repo/convex-client";

import { MessagesPage } from "./messages-page";

const SESSION_A = "verified-session";
const WALLET_A = "G" + "A".repeat(55);

const mocks = vi.hoisted(() => ({
  token: "verified-session",
  wallet: "G" + "A".repeat(55),
  /** Inbox results keyed by the session token they were fetched with. */
  inboxByToken: {} as Record<string, Array<Record<string, unknown>>>,
  people: [] as Array<Record<string, unknown>>,
  messages: [] as Array<Record<string, unknown>>,
  mutation: vi.fn(),
  loadMore: vi.fn(),
}));

vi.mock("@/features/newsfeed/session", () => ({
  SocialSession: ({ children }: { children: React.ReactNode }) => children,
  useSocialSession: () => ({ token: mocks.token, viewer: null }),
}));
vi.mock("@/core/wallet/hooks/use-highrable-wallet-identity", () => ({
  useHighrableWalletIdentity: () => ({ walletAddress: mocks.wallet }),
}));
vi.mock("@/features/attachments/components", () => ({
  AttachmentFileIcon: () => null,
  AttachmentPreviewCard: () => null,
  AttachmentTypeBadge: ({ type }: { type: string }) => <span>{type}</span>,
  AttachmentUploader: ({
    onChange,
  }: {
    onChange: (value: Array<{ id: string; name: string; type: string; status: "ready" }>) => void;
  }) => (
    <button
      type="button"
      onClick={() =>
        onChange([{ id: "attachment-photo", name: "photo.png", type: "image", status: "ready" }])
      }
    >
      Add sample photo
    </button>
  ),
}));
vi.mock("convex/react", () => ({
  useQuery: (_reference: unknown, args: unknown) => {
    if (args !== "skip" && typeof args === "object" && args !== null && "conversationId" in args) {
      return { participantWallets: [], participantWalletTypes: [] };
    }
    if (args !== "skip" && typeof args === "object" && args !== null && "term" in args) {
      return mocks.people;
    }
    if (args !== "skip" && typeof args === "object" && args !== null && "sessionToken" in args) {
      const { sessionToken } = args as { sessionToken: string };
      return mocks.inboxByToken[sessionToken] ?? [];
    }
    return undefined;
  },
  useMutation: () => mocks.mutation,
  usePaginatedQuery: () => ({
    results: mocks.messages,
    status: "Exhausted",
    loadMore: mocks.loadMore,
  }),
}));

beforeEach(() => {
  vi.stubGlobal("React", React);
  mocks.token = SESSION_A;
  mocks.wallet = WALLET_A;
  mocks.inboxByToken = {};
  mocks.people = [];
  mocks.messages = [];
  mocks.mutation.mockReset();
  mocks.loadMore.mockReset();
  mocks.mutation.mockImplementation(async () => "conversation-1");
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("shows verified-session state before loading any private conversations", () => {
  mocks.token = "";
  render(<MessagesPage />);
  expect(screen.getByRole("heading", { name: "Messages" })).toBeTruthy();
  expect(screen.getByRole("status").textContent).toContain(
    "Verify your connected wallet or passkey",
  );
});

it("renders the General and Clients empty states and switches categories accessibly", () => {
  render(<MessagesPage />);
  expect(screen.getByText("No general chats yet")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Clients" }));
  expect(screen.getByText("No client conversations yet")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Clients" }).getAttribute("aria-pressed")).toBe("true");
});

it("filters the selected category locally by conversation name and preview", () => {
  mocks.inboxByToken[SESSION_A] = [
    {
      _id: "conversation-marcus",
      parentType: "direct",
      participantWallets: [mocks.wallet, "G" + "B".repeat(55)],
      participantProfiles: [
        { walletAddress: mocks.wallet, displayName: "Ada" },
        { walletAddress: "G" + "B".repeat(55), displayName: "Marcus Thorne" },
      ],
      lastMessagePreview: "The gradient looks much better now.",
      unread: false,
      status: "active",
    },
    {
      _id: "conversation-elena",
      parentType: "direct",
      participantWallets: [mocks.wallet, "G" + "C".repeat(55)],
      participantProfiles: [
        { walletAddress: mocks.wallet, displayName: "Ada" },
        { walletAddress: "G" + "C".repeat(55), displayName: "Elena Rodriguez" },
      ],
      lastMessagePreview: "Sent a voice message",
      unread: false,
      status: "active",
    },
  ];
  render(<MessagesPage />);

  fireEvent.change(screen.getByRole("textbox", { name: "Search conversations" }), {
    target: { value: "gradient" },
  });

  expect(screen.getByRole("button", { name: /Marcus Thorne/ })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Elena Rodriguez/ })).toBeNull();

  fireEvent.change(screen.getByRole("textbox", { name: "Search conversations" }), {
    target: { value: "marcus" },
  });
  expect(screen.getByRole("button", { name: /Marcus Thorne/ })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Elena Rodriguez/ })).toBeNull();
});

it("finds a registered person and opens a direct conversation", async () => {
  const person = { userId: "user-ben", name: "Ben Designer" };
  mocks.people = [person];
  mocks.mutation.mockImplementation(async () => {
    mocks.inboxByToken[SESSION_A] = [
      {
        _id: "conversation-1",
        parentType: "direct",
        participantWallets: [mocks.wallet, "G" + "B".repeat(55)],
        participantProfiles: [
          { walletAddress: mocks.wallet, displayName: "Ada" },
          { walletAddress: "G" + "B".repeat(55), displayName: "Ben Designer" },
        ],
        unread: false,
      },
    ];
    return "conversation-1";
  });
  render(<MessagesPage />);
  fireEvent.click(screen.getByRole("button", { name: "New message" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Search registered people" }), {
    target: { value: "Ben" },
  });
  fireEvent.click(await screen.findByRole("button", { name: "Ben Designer" }));
  await waitFor(() => expect(screen.getByText("Direct conversation")).toBeTruthy());
  expect(mocks.mutation).toHaveBeenCalledWith({
    sessionToken: "verified-session",
    otherUserId: "user-ben",
  });
});

it("sends uploaded media IDs with a message from the conversation composer", async () => {
  mocks.inboxByToken[SESSION_A] = [
    {
      _id: "conversation-1",
      parentType: "direct",
      participantWallets: [mocks.wallet, "G" + "B".repeat(55)],
      participantProfiles: [
        { walletAddress: mocks.wallet, displayName: "Ada" },
        { walletAddress: "G" + "B".repeat(55), displayName: "Ben Designer" },
      ],
      unread: false,
      status: "active",
    },
  ];
  render(<MessagesPage />);
  fireEvent.click(screen.getByRole("button", { name: /Ben Designer/ }));
  fireEvent.click(screen.getByRole("button", { name: "Attach files or media" }));
  fireEvent.click(screen.getByRole("button", { name: "Add sample photo" }));
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));

  await waitFor(() =>
    expect(mocks.mutation).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: "conversation-1",
        sessionToken: "verified-session",
        body: "",
        attachmentIds: ["attachment-photo"],
      }),
    ),
  );
});

it("submits with Enter from the keyboard composer", async () => {
  mocks.inboxByToken[SESSION_A] = [
    {
      _id: "conversation-1",
      parentType: "direct",
      participantWallets: [mocks.wallet, "G" + "B".repeat(55)],
      participantProfiles: [
        { walletAddress: mocks.wallet, displayName: "Ada" },
        { walletAddress: "G" + "B".repeat(55), displayName: "Ben Designer" },
      ],
      unread: false,
      status: "active",
    },
  ];
  render(<MessagesPage />);
  fireEvent.click(screen.getByRole("button", { name: /Ben Designer/ }));
  const composer = screen.getByRole("textbox", { name: "Message text" });
  fireEvent.change(composer, { target: { value: "Quick update" } });
  fireEvent.keyDown(composer, { key: "Enter", shiftKey: true });
  expect(mocks.mutation).not.toHaveBeenCalled();

  fireEvent.keyDown(composer, { key: "Enter", shiftKey: false });
  await waitFor(() =>
    expect(mocks.mutation).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: "conversation-1",
        sessionToken: "verified-session",
        body: "Quick update",
      }),
    ),
  );
});

it("shows the mobile back action and returns to the conversation list", () => {
  mocks.inboxByToken[SESSION_A] = [
    {
      _id: "conversation-1",
      parentType: "direct",
      participantWallets: [mocks.wallet, "G" + "B".repeat(55)],
      participantProfiles: [
        { walletAddress: mocks.wallet, displayName: "Ada" },
        { walletAddress: "G" + "B".repeat(55), displayName: "Ben Designer" },
      ],
      unread: false,
      status: "active",
    },
  ];
  render(<MessagesPage />);
  fireEvent.click(screen.getByRole("button", { name: /Ben Designer/ }));
  expect(screen.getByRole("button", { name: "Back to conversations" })).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Back to conversations" }));

  expect(screen.queryByRole("region", { name: "Conversation" })).toBeNull();
  expect(screen.getByRole("button", { name: /Ben Designer/ })).toBeTruthy();
});

it("keeps reply and delete actions connected to the selected messages", async () => {
  mocks.inboxByToken[SESSION_A] = [
    {
      _id: "conversation-1",
      parentType: "direct",
      participantWallets: [mocks.wallet, "G" + "B".repeat(55)],
      participantProfiles: [
        { walletAddress: mocks.wallet, displayName: "Ada" },
        { walletAddress: "G" + "B".repeat(55), displayName: "Ben Designer" },
      ],
      unread: false,
      status: "active",
    },
  ];
  mocks.messages = [
    {
      _id: "message-incoming",
      kind: "user",
      body: "Can you review this?",
      senderWallet: "G" + "B".repeat(55),
      senderProfile: { walletAddress: "G" + "B".repeat(55), displayName: "Ben Designer" },
      status: "active",
      createdAt: Date.now(),
      attachments: [],
    },
    {
      _id: "message-own",
      kind: "user",
      body: "I will take a look.",
      senderWallet: mocks.wallet,
      senderProfile: { walletAddress: mocks.wallet, displayName: "Ada" },
      status: "active",
      createdAt: Date.now() + 1000,
      attachments: [],
    },
  ];
  render(<MessagesPage />);
  fireEvent.click(screen.getByRole("button", { name: /Ben Designer/ }));

  fireEvent.click(screen.getAllByRole("button", { name: "Reply" })[0]!);
  const composer = screen.getByRole("textbox", { name: "Message text" });
  fireEvent.change(composer, { target: { value: "Thanks, reviewing now." } });
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));

  await waitFor(() =>
    expect(mocks.mutation).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: "conversation-1",
        body: "Thanks, reviewing now.",
        replyToMessageId: "message-incoming",
      }),
    ),
  );

  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  await waitFor(() =>
    expect(mocks.mutation).toHaveBeenCalledWith(
      expect.objectContaining({ messageId: "message-own", sessionToken: "verified-session" }),
    ),
  );
});

it.each([
  ["locked", "This conversation is locked."],
  ["archived", "This conversation is archived."],
] as const)("keeps %s conversations read-only", (status, message) => {
  mocks.inboxByToken[SESSION_A] = [
    {
      _id: "conversation-1",
      parentType: "direct",
      participantWallets: [mocks.wallet, "G" + "B".repeat(55)],
      participantProfiles: [
        { walletAddress: mocks.wallet, displayName: "Ada" },
        { walletAddress: "G" + "B".repeat(55), displayName: "Ben Designer" },
      ],
      unread: false,
      status,
    },
  ];
  render(<MessagesPage />);
  fireEvent.click(screen.getByRole("button", { name: /Ben Designer/ }));

  expect(screen.getByRole("status").textContent).toContain(message);
  expect(screen.getByRole("textbox", { name: "Message text" }).hasAttribute("disabled")).toBe(true);
  expect(
    screen.getByRole("button", { name: "Attach files or media" }).hasAttribute("disabled"),
  ).toBe(true);
  expect(screen.getByRole("button", { name: "Send message" }).hasAttribute("disabled")).toBe(true);
});

type TConversationFixture = Pick<
  TConvexDoc<"conversations">,
  "_id" | "parentType" | "parentId" | "participantWallets" | "status"
> & {
  title?: string;
  lastMessagePreview?: string;
  unread: boolean;
  participantProfiles: Array<{ walletAddress: string; displayName: string }>;
};

const clientWallet = "G" + "D".repeat(55);
const participants = (otherName: string) => ({
  participantWallets: [mocks.wallet, clientWallet],
  participantProfiles: [
    { walletAddress: mocks.wallet, displayName: "Ada" },
    { walletAddress: clientWallet, displayName: otherName },
  ],
});

function inquiryConversation(): TConversationFixture {
  return {
    _id: "conversation-inquiry" as TConversationFixture["_id"],
    parentType: "service_inquiry",
    parentId: "inquiry-123",
    title: "Logo refresh",
    lastMessagePreview: "Could you share your timeline?",
    unread: true,
    status: "active",
    ...participants("Client Inquirer"),
  };
}

function jobConversation(): TConversationFixture {
  return {
    _id: "conversation-job" as TConversationFixture["_id"],
    parentType: "job",
    parentId: "job-456",
    title: "Brand guidelines job",
    lastMessagePreview: "Milestone one is ready.",
    unread: false,
    status: "active",
    ...participants("Job Client"),
  };
}

describe("service inquiries in the Clients inbox", () => {
  beforeEach(() => {
    mocks.inboxByToken[SESSION_A] = [inquiryConversation(), jobConversation()];
  });

  it("labels the inquiry row under Clients and keeps job chat unlabeled", () => {
    render(<MessagesPage />);
    expect(screen.queryByText("Logo refresh")).toBeNull();
    expect(screen.queryByText("Brand guidelines job")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Clients" }));
    const list = screen.getByRole("list", { name: "Conversations" });
    const items = Array.from(list.querySelectorAll("li"));
    const inquiryRow = items.find((item) => item.textContent?.includes("Logo refresh"));
    const jobRow = items.find((item) => item.textContent?.includes("Brand guidelines job"));

    expect(inquiryRow?.textContent).toContain("Service inquiry");
    expect(jobRow?.textContent).not.toContain("Service inquiry");

    fireEvent.click(screen.getByRole("button", { name: /Brand guidelines job/ }));
    expect(screen.getByText("Work conversation · active")).toBeTruthy();
  });

  it("links the inquiry row to its private route and never opens the inline pane", () => {
    render(<MessagesPage />);
    fireEvent.click(screen.getByRole("button", { name: "Clients" }));

    const link = screen.getByRole("link", { name: /Logo refresh.*Service inquiry/ });
    expect(link.getAttribute("href")).toBe("/marketplace/services/inquiries/inquiry-123");
    expect(screen.queryByRole("button", { name: /Logo refresh/ })).toBeNull();
    expect(screen.queryByText("Private discussion opens soon")).toBeNull();

    // jsdom cannot navigate; stop the default so only in-page behavior is observed.
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    expect(screen.queryByRole("region", { name: "Conversation" })).toBeNull();
  });

  it("links both the client and freelancer inbox rows to the same inquiry route", () => {
    const freelancerToken = "freelancer-session";
    const shared = inquiryConversation();
    mocks.inboxByToken[freelancerToken] = [shared];
    mocks.inboxByToken[SESSION_A] = [shared];

    const { rerender } = render(<MessagesPage />);
    fireEvent.click(screen.getByRole("button", { name: "Clients" }));
    expect(screen.getByRole("link", { name: /Logo refresh/ }).getAttribute("href")).toBe(
      "/marketplace/services/inquiries/inquiry-123",
    );

    mocks.wallet = clientWallet;
    mocks.token = freelancerToken;
    rerender(<MessagesPage />);
    fireEvent.click(screen.getByRole("button", { name: "Clients" }));
    expect(screen.getByRole("link", { name: /Logo refresh/ }).getAttribute("href")).toBe(
      "/marketplace/services/inquiries/inquiry-123",
    );
  });

  it("finds inquiry rows by the Service inquiry label", () => {
    render(<MessagesPage />);
    fireEvent.click(screen.getByRole("button", { name: "Clients" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Search conversations" }), {
      target: { value: "inquiry" },
    });

    expect(screen.getByText("Logo refresh")).toBeTruthy();
    expect(screen.queryByText("Brand guidelines job")).toBeNull();
  });
});

describe("account-scoped inbox state", () => {
  const walletB = "G" + "E".repeat(55);
  const sessionB = "session-b";

  function directConversation(id: string, wallet: string, otherName: string) {
    const other = "G" + "F".repeat(55);
    return {
      _id: id,
      parentType: "direct",
      participantWallets: [wallet, other],
      participantProfiles: [
        { walletAddress: wallet, displayName: "Me" },
        { walletAddress: other, displayName: otherName },
      ],
      lastMessagePreview: `Hello from ${otherName}`,
      unread: false,
      status: "active",
    };
  }

  function openAccountA() {
    mocks.inboxByToken[SESSION_A] = [
      directConversation("conversation-a", WALLET_A, "Alice Contact"),
      inquiryConversation(),
    ];
    const view = render(<MessagesPage />);
    fireEvent.click(screen.getByRole("button", { name: /Alice Contact/ }));
    expect(screen.getByRole("textbox", { name: "Message text" })).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: "Search conversations" }), {
      target: { value: "alice" },
    });
    return view;
  }

  function searchValue() {
    return (screen.getByRole("textbox", { name: "Search conversations" }) as HTMLInputElement)
      .value;
  }

  it("clears previews, selection and search when the wallet changes", () => {
    mocks.inboxByToken[sessionB] = [directConversation("conversation-b", walletB, "Bob Contact")];
    const { rerender } = openAccountA();

    // The session provider blanks the token synchronously on a wallet change.
    mocks.wallet = walletB;
    mocks.token = "";
    act(() => rerender(<MessagesPage />));
    expect(screen.getByRole("status").textContent).toContain(
      "Verify your connected wallet or passkey",
    );
    expect(screen.queryByText(/Alice Contact/)).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Message text" })).toBeNull();

    mocks.token = sessionB;
    act(() => rerender(<MessagesPage />));
    expect(screen.getByRole("button", { name: /Bob Contact/ })).toBeTruthy();
    expect(screen.queryByText(/Alice Contact/)).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Message text" })).toBeNull();
    expect(searchValue()).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Clients" }));
    expect(screen.queryByRole("link", { name: /Logo refresh/ })).toBeNull();
  });

  it("clears selection, search and previews after session expiry on the same wallet", () => {
    const { rerender } = openAccountA();

    mocks.token = "";
    act(() => rerender(<MessagesPage />));
    expect(screen.queryByText(/Alice Contact/)).toBeNull();

    const renewed = "verified-session-renewed";
    mocks.inboxByToken[renewed] = [directConversation("conversation-a", WALLET_A, "Alice Contact")];
    mocks.token = renewed;
    act(() => rerender(<MessagesPage />));
    expect(screen.getByRole("button", { name: /Alice Contact/ })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Message text" })).toBeNull();
    expect(searchValue()).toBe("");
  });

  it("resets selection when the token is replaced directly", () => {
    const { rerender } = openAccountA();

    const replaced = "verified-session-replaced";
    mocks.inboxByToken[replaced] = [
      directConversation("conversation-a", WALLET_A, "Alice Contact"),
    ];
    mocks.token = replaced;
    act(() => rerender(<MessagesPage />));
    expect(screen.getByRole("button", { name: /Alice Contact/ })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Message text" })).toBeNull();
    expect(searchValue()).toBe("");
  });
});
