import { getFunctionName, type FunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import { useSyncExternalStore } from "react";
import { vi } from "vitest";

/**
 * In-memory stand-in for the Convex functions behind one private service inquiry.
 * Both participants read the same records, so a test can follow one discussion across accounts.
 * It mirrors the access rules the UI relies on; the real rules are tested in `packages/backend`.
 */

export const LISTING_ID = "listing-logo";
export const INQUIRY_ID = "inquiry-logo";
export const CONVERSATION_ID = "conversation-logo";
export const OFFER_ID = "offer-logo";
export const LISTING_TITLE = "Logo refresh";

export const CLIENT = { wallet: "G" + "C".repeat(55), token: "client-session", name: "Cleo" };
export const FREELANCER = {
  wallet: "G" + "F".repeat(55),
  token: "freelancer-session",
  name: "Finn",
};
export const OUTSIDER = { wallet: "G" + "X".repeat(55), token: "outsider-session", name: "Otto" };

export type TAccount = typeof CLIENT;
type TArgs = Record<string, unknown>;
type TMessage = {
  _id: string;
  kind: "user";
  body: string;
  senderWallet: string;
  senderRole: "client" | "freelancer";
  senderWalletType: string;
  senderProfile: { walletAddress: string; displayName: string };
  status: "active" | "deleted";
  createdAt: number;
  attachmentIds: string[];
  attachments: never[];
  replyToMessageId?: string;
};

type TOfferTerms = {
  scope: string;
  deliverables: string;
  amount: string;
  assetContractId: string;
  deliveryDeadlineAt: number;
  reviewWindowSeconds: number;
};
type TOfferVersion = {
  versionNumber: number;
  terms: TOfferTerms;
  proposedByUserId: string;
  proposedAt: number;
  operationId: string;
  decision?: { status: "accepted" | "declined" };
};

const PARTICIPANTS: readonly TAccount[] = [CLIENT, FREELANCER];
const FIRST_MESSAGE_AT = new Date(2026, 0, 5, 9).getTime();

let requested = false;
let closed = false;
let messages: readonly TMessage[] = [];
let offerVersions: readonly TOfferVersion[] = [];
let version = 0;
const listeners = new Set<() => void>();

function commit(change: () => void) {
  change();
  version += 1;
  for (const listener of listeners) listener();
}

function participant(token: unknown) {
  return PARTICIPANTS.find((account) => account.token === token);
}

function requireParticipant(args: TArgs) {
  const account = participant(args.sessionToken);
  if (!account || !requested) throw new Error("Private backend detail: not a participant");
  return account;
}

function requireOpenThread(args: TArgs) {
  const account = requireParticipant(args);
  if (closed) throw new Error("Private backend detail: thread locked");
  return account;
}

function inquiryStatus() {
  if (closed) return "closed";
  const current = offerVersions.at(-1);
  if (!current || current.decision?.status === "declined") return "open";
  return current.decision ? "accepted" : "offer_sent";
}

function addOfferVersion(terms: TOfferTerms, operationId: string) {
  const added: TOfferVersion = {
    versionNumber: offerVersions.length + 1,
    terms,
    proposedByUserId: "user-freelancer",
    proposedAt: FIRST_MESSAGE_AT,
    operationId,
  };
  commit(() => {
    offerVersions = [...offerVersions, added];
  });
  return added;
}

function offerReceipt({ versionNumber, proposedAt }: TOfferVersion) {
  return {
    inquiryId: INQUIRY_ID,
    offerId: OFFER_ID,
    versionNumber,
    proposedAt,
    status: "offer_sent",
  };
}

function conversation() {
  const last = messages.at(-1);
  return {
    _id: CONVERSATION_ID,
    parentType: "service_inquiry",
    parentId: INQUIRY_ID,
    title: LISTING_TITLE,
    status: closed ? "locked" : "active",
    clientWallet: CLIENT.wallet,
    participantWallets: PARTICIPANTS.map(({ wallet }) => wallet),
    participantProfiles: PARTICIPANTS.map(({ wallet, name }) => ({
      walletAddress: wallet,
      displayName: name,
    })),
    unread: false,
    ...(last ? { lastMessageId: last._id, lastMessagePreview: last.body } : {}),
  };
}

function append(account: TAccount, body: string, replyToMessageId?: string) {
  const message: TMessage = {
    _id: `message-${messages.length + 1}`,
    kind: "user",
    body,
    senderWallet: account.wallet,
    senderRole: account === CLIENT ? "client" : "freelancer",
    senderWalletType: "external_wallet",
    senderProfile: { walletAddress: account.wallet, displayName: account.name },
    status: "active",
    createdAt: FIRST_MESSAGE_AT + messages.length * 60_000,
    attachmentIds: [],
    attachments: [],
    ...(replyToMessageId ? { replyToMessageId } : {}),
  };
  commit(() => {
    messages = [...messages, message];
  });
  return message._id;
}

/** Actions and mutations. Override one call with `mockReturnValueOnce` to defer or fail it. */
export const calls = {
  request: vi.fn(async (_args: TArgs): Promise<string> => INQUIRY_ID),
  detail: vi.fn(async (_args: TArgs): Promise<unknown> => null),
  offer: vi.fn(async (_args: TArgs): Promise<unknown> => null),
  propose: vi.fn(async (_args: TArgs): Promise<unknown> => null),
  close: vi.fn(async (_args: TArgs): Promise<unknown> => null),
  open: vi.fn(async (_args: TArgs): Promise<string> => CONVERSATION_ID),
  send: vi.fn(async (_args: TArgs): Promise<string> => ""),
  remove: vi.fn(async (_args: TArgs): Promise<void> => undefined),
  markRead: vi.fn(async (_args: TArgs): Promise<void> => undefined),
  /** Arguments of every private query that was not skipped. */
  query: vi.fn((_name: string, _args: TArgs): void => undefined),
  loadMore: vi.fn(),
};

const functions: Record<string, (args: TArgs) => Promise<unknown>> = {
  "service_listings:requestServiceListing": calls.request,
  "service_inquiries:getServiceInquiryOffer": calls.offer,
  "service_inquiries:proposeServiceInquiryOffer": calls.propose,
  "service_inquiries:decideServiceInquiryOffer": vi.fn(),
  "service_inquiries:getServiceInquiryDetail": calls.detail,
  "service_inquiries:closeServiceInquiry": calls.close,
  "conversations:getOrCreateConversationForParent": calls.open,
  "conversations:sendMessage": calls.send,
  "conversations:softDeleteMessage": calls.remove,
  "conversations:markConversationRead": calls.markRead,
};

function readQuery(name: string, args: TArgs): unknown {
  if (name === "service_listings:getPublishedListing") {
    return {
      _id: args.listingId,
      title: LISTING_TITLE,
      category: "design",
      description: "A refreshed logo for your site",
      freelancer: { displayName: FREELANCER.name },
    };
  }
  if (name === "newsfeed/queries:viewer") return { _id: "viewer" };
  calls.query(name, args);
  const isParticipant = requested && !!participant(args.sessionToken);
  if (name === "conversations:getConversationsForCurrentWallet") {
    return isParticipant ? [conversation()] : [];
  }
  if (name === "conversations:getConversationByParent") {
    return isParticipant && args.parentId === INQUIRY_ID ? conversation() : null;
  }
  throw new Error(`Unexpected query: ${name}`);
}

function useBackendVersion() {
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return useSyncExternalStore(subscribe, () => version);
}

function useCall(reference: FunctionReference<"mutation" | "action">) {
  const name = getFunctionName(reference);
  // Screens also bind functions these tests never run, such as group membership changes.
  return functions[name] ?? unexpectedCall;
}

async function unexpectedCall() {
  throw new Error("Unexpected backend call");
}

const convexClient = {};

/** Spread over the real `convex/react` module in `vi.mock`. */
export const convexHooks = {
  useConvex: () => convexClient,
  useMutation: useCall,
  useAction: useCall,
  useQuery: (reference: FunctionReference<"query">, args: TArgs | "skip") => {
    useBackendVersion();
    return args === "skip" ? undefined : readQuery(getFunctionName(reference), args);
  },
  usePaginatedQuery: (reference: FunctionReference<"query">, args: TArgs | "skip") => {
    useBackendVersion();
    if (args === "skip")
      return { results: [], status: "LoadingFirstPage", loadMore: calls.loadMore };
    calls.query(getFunctionName(reference), args);
    const allowed = participant(args.sessionToken) && args.conversationId === CONVERSATION_ID;
    return { results: allowed ? messages : [], status: "Exhausted", loadMore: calls.loadMore };
  },
};

/** Clears the records and call history. Call it before each test. */
export function resetInquiryBackend() {
  requested = false;
  closed = false;
  messages = [];
  offerVersions = [];
  for (const call of Object.values(calls)) call.mockReset();
  calls.request.mockImplementation(async (args) => {
    if (args.sessionToken !== CLIENT.token) throw new Error("Private backend detail: not a client");
    commit(() => {
      requested = true;
    });
    return INQUIRY_ID;
  });
  calls.detail.mockImplementation(async (args) => {
    const account = participant(args.sessionToken);
    if (!account || !requested || args.inquiryId !== INQUIRY_ID) return null;
    return {
      role: account === CLIENT ? "client" : "freelancer",
      listingTitle: LISTING_TITLE,
      status: inquiryStatus(),
    };
  });
  calls.offer.mockImplementation(async (args) => {
    if (!participant(args.sessionToken) || !requested || args.inquiryId !== INQUIRY_ID) return null;
    return {
      status: inquiryStatus(),
      offer: offerVersions.length
        ? {
            offerId: OFFER_ID,
            currentVersion: offerVersions.length,
            versions: offerVersions.map(({ operationId: _operationId, ...shown }) => shown),
          }
        : null,
    };
  });
  calls.propose.mockImplementation(async (args) => {
    if (requireParticipant(args) !== FREELANCER) {
      throw new ConvexError({ code: "FORBIDDEN", message: "Private backend detail" });
    }
    const replayed = offerVersions.find(({ operationId }) => operationId === args.operationId);
    if (replayed) return offerReceipt(replayed);
    if (args.expectedVersion !== offerVersions.at(-1)?.versionNumber) {
      throw new ConvexError({ code: "CONFLICT", message: "Private backend detail" });
    }
    if (closed || inquiryStatus() === "accepted") {
      throw new ConvexError({ code: "BAD_REQUEST", message: "This inquiry can't take an offer." });
    }
    return offerReceipt(addOfferVersion(args.terms as TOfferTerms, String(args.operationId)));
  });
  calls.close.mockImplementation(async (args) => {
    requireParticipant(args);
    if (inquiryStatus() === "offer_sent" || inquiryStatus() === "accepted") {
      throw new ConvexError({ code: "BAD_REQUEST", message: "Private backend detail" });
    }
    commit(() => {
      closed = true;
    });
    return { inquiryId: INQUIRY_ID, status: "closed" };
  });
  calls.open.mockImplementation(async (args) => {
    requireParticipant(args);
    return CONVERSATION_ID;
  });
  calls.send.mockImplementation(async (args) =>
    append(requireOpenThread(args), String(args.body), args.replyToMessageId as string | undefined),
  );
  calls.remove.mockImplementation(async (args) => {
    requireOpenThread(args);
    commit(() => {
      messages = messages.map((message) =>
        message._id === args.messageId ? { ...message, status: "deleted", body: "" } : message,
      );
    });
  });
  calls.markRead.mockResolvedValue(undefined);
}

/** Seeds an inquiry that was already requested, with one message from each participant. */
export function seedDiscussion() {
  commit(() => {
    requested = true;
  });
  append(CLIENT, "Could you share your timeline?");
  append(FREELANCER, "Two weeks works for me.");
}

/** Adds the next offer version, as if the freelancer had sent it from another page. */
export function seedOffer(
  terms: Partial<TOfferTerms> = {},
  decision?: NonNullable<TOfferVersion["decision"]>["status"],
) {
  addOfferVersion(
    {
      scope: "Logo refresh",
      deliverables: "SVG and PNG files",
      amount: "250",
      assetContractId: "C" + "A".repeat(55),
      deliveryDeadlineAt: Math.ceil(Date.now() / 60_000) * 60_000 + 7 * 86_400_000,
      reviewWindowSeconds: 7 * 86_400,
      ...terms,
    },
    `seeded-${offerVersions.length + 1}`,
  );
  if (decision) decideOffer(decision);
}

/** Records the client's decision on the current version. */
export function decideOffer(status: NonNullable<TOfferVersion["decision"]>["status"]) {
  commit(() => {
    offerVersions = offerVersions.map((entry, index) =>
      index === offerVersions.length - 1 ? { ...entry, decision: { status } } : entry,
    );
  });
}
