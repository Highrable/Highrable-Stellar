import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { TWalletType } from "../users/schema";
import type {
  TConversationParentArgument,
  TConversationParentType,
  TMessageEventType,
  TMessageKind,
  TMessageSenderRole,
  TSystemMessageParentArgument,
} from "./schema";

import { BadRequestError, ForbiddenError, NotFoundError } from "../_shared/errors";
import { normalizeWalletAddress, optionalNonEmptyString } from "../_shared/input";
import { verifyToken } from "../newsfeed/auth";
import { findServiceInquiryParticipant } from "../service_inquiries/helpers";

const MAX_MESSAGE_BODY_LENGTH = 4000;
const MAX_ATTACHMENTS_PER_MESSAGE = 10;

export type TConversationParticipant = {
  walletAddress: string;
  walletType?: TWalletType;
};

export type TResolvedConversationParent = {
  parentType: TConversationParentArgument;
  parentId: string;
  initialStatus?: "active" | "locked";
  jobId?: Id<"jobs">;
  microGigId?: Id<"jobs">;
  milestoneId?: Id<"milestones">;
  escrowId?: Id<"escrows">;
  workSubmissionId?: Id<"workSubmissions">;
  disputeId?: string;
  clientWallet?: string;
  freelancerWallet?: string;
  title?: string;
  participants: TConversationParticipant[];
};

export function normalizeMessageBody(body: string): string {
  return body.replace(/\r\n/g, "\n").replace(/\s+$/g, "").slice(0, MAX_MESSAGE_BODY_LENGTH);
}

export function buildMessagePreview(input: {
  body: string;
  attachmentCount: number;
  kind?: TMessageKind;
  eventType?: TMessageEventType;
}): string {
  const body = normalizeMessageBody(input.body).replace(/\s+/g, " ").trim();
  if (body.length > 0) {
    return body.length > 140 ? `${body.slice(0, 137)}...` : body;
  }

  if (input.kind === "event" && input.eventType) {
    return formatEventMessage(input.eventType);
  }

  if (input.attachmentCount > 0) {
    return `${input.attachmentCount} attachment${input.attachmentCount === 1 ? "" : "s"}`;
  }

  return "Message";
}

export function formatEventMessage(eventType: TMessageEventType): string {
  const labels: Record<TMessageEventType, string> = {
    escrow_created: "Escrow was created.",
    escrow_funded: "Escrow was funded.",
    work_submitted: "Proof of work was submitted.",
    preview_submitted: "Work preview was submitted.",
    preview_accepted: "Work preview was accepted for final submission.",
    proof_anchored: "Proof hash was anchored on-chain.",
    work_approved: "Work was approved.",
    escrow_released: "Escrow payment was released.",
    escrow_cancelled: "Escrow was cancelled.",
    revision_requested: "Revision was requested.",
    revision_submitted: "Revision was submitted.",
    deadline_warning: "Deadline warning.",
    deadline_missed: "Deadline missed.",
    dispute_opened: "Dispute was opened.",
    dispute_on_chain_marked: "Escrow was marked disputed on-chain.",
    dispute_on_chain_mark_failed: "On-chain dispute marking failed.",
    dispute_evidence_added: "Dispute evidence was added.",
    dispute_status_changed: "Dispute status changed.",
    dispute_resolved: "Dispute was resolved.",
    cancellation_requested: "Cancellation was requested.",
    cancellation_accepted: "Cancellation was accepted.",
    cancellation_rejected: "Cancellation was rejected.",
    cancellation_approved: "Cancellation was approved for on-chain execution.",
    cancellation_on_chain_started: "On-chain cancellation started.",
    cancellation_on_chain_succeeded: "Escrow cancellation was confirmed.",
    cancellation_on_chain_failed: "On-chain cancellation failed.",
    cancellation_withdrawn: "Cancellation request was withdrawn.",
    cancellation_expired: "Cancellation request expired.",
    agreement_sent: "Work agreement was sent.",
    agreement_accepted: "Work agreement was accepted.",
    agreement_rejected: "Work agreement was rejected.",
    agreement_locked: "Work agreement was locked.",
    agreement_amendment_proposed: "Agreement amendment was proposed.",
    agreement_amendment_accepted: "Agreement amendment was accepted.",
    agreement_amendment_rejected: "Agreement amendment was rejected.",
    agreement_superseded: "Agreement was superseded.",
    agreement_referenced_in_dispute: "Agreement was attached to dispute context.",
    agreement_referenced_in_cancellation: "Agreement was attached to cancellation context.",
  };

  return labels[eventType];
}

export function getParticipantWallets(participants: readonly TConversationParticipant[]) {
  return Array.from(new Set(participants.map((participant) => participant.walletAddress))).sort();
}

function getSenderRole(
  walletAddress: string,
  conversation: Pick<Doc<"conversations">, "parentType" | "clientWallet" | "freelancerWallet">,
): TMessageSenderRole {
  if (conversation.parentType === "direct" || conversation.parentType === "group") {
    return "participant";
  }
  if (conversation.clientWallet === walletAddress) {
    return "client";
  }
  if (conversation.freelancerWallet === walletAddress) {
    return "freelancer";
  }

  throw new ForbiddenError("Only the client and assigned freelancer can use this chat.");
}

export function assertParticipant(
  conversation: Pick<Doc<"conversations">, "participantWallets">,
  walletAddress: string,
) {
  const normalizedWallet = normalizeWalletAddress(walletAddress);
  if (!conversation.participantWallets.includes(normalizedWallet)) {
    throw new ForbiddenError("You do not have access to this conversation.");
  }

  return normalizedWallet;
}

export function assertCanSendMessage(
  conversation: Pick<
    Doc<"conversations">,
    "participantWallets" | "status" | "parentType" | "clientWallet" | "freelancerWallet"
  >,
  walletAddress: string,
) {
  const normalizedWallet = assertParticipant(conversation, walletAddress);
  if (conversation.status === "locked") {
    throw new ForbiddenError("This conversation is locked.");
  }
  if (conversation.status === "archived") {
    throw new ForbiddenError("This conversation is archived.");
  }

  return {
    walletAddress: normalizedWallet,
    senderRole: getSenderRole(normalizedWallet, conversation),
  };
}

export async function getConversationOrThrow(ctx: QueryCtx, conversationId: Id<"conversations">) {
  const conversation = await ctx.db.get(conversationId);
  if (!conversation) {
    throw new NotFoundError("Conversation not found.");
  }

  return conversation;
}

export async function requireSessionParticipant(ctx: QueryCtx, token: string) {
  const walletAddress = normalizeWalletAddress(await verifyToken(token));
  const user = await ctx.db
    .query("users")
    .withIndex("by_walletAddress", (q) => q.eq("walletAddress", walletAddress))
    .unique();
  if (!user) {
    throw new ForbiddenError(
      "Your verified Highrable session is no longer available. Sign in again.",
    );
  }
  return {
    user,
    walletAddress,
    walletType:
      user.walletType ??
      (walletAddress.startsWith("C")
        ? ("passkey_smart_account" as const)
        : ("external_wallet" as const)),
  };
}

export async function upsertConversationParticipant(
  ctx: MutationCtx,
  input: {
    conversationId: Id<"conversations">;
    walletAddress: string;
    walletType?: TWalletType;
    status?: "active" | "removed" | "left";
    joinedAt?: number;
  },
) {
  const walletAddress = normalizeWalletAddress(input.walletAddress);
  const existing = await ctx.db
    .query("conversationParticipants")
    .withIndex("by_conversation_wallet", (q) =>
      q.eq("conversationId", input.conversationId).eq("walletAddress", walletAddress),
    )
    .unique();
  const now = Date.now();
  const status = input.status ?? "active";
  if (existing) {
    await ctx.db.patch(existing._id, {
      status,
      ...(input.walletType ? { walletType: input.walletType } : {}),
      ...(status === "active" ? { joinedAt: input.joinedAt ?? existing.joinedAt } : {}),
      updatedAt: now,
    });
    return existing._id;
  }
  return await ctx.db.insert("conversationParticipants", {
    conversationId: input.conversationId,
    walletAddress,
    ...(input.walletType ? { walletType: input.walletType } : {}),
    status,
    joinedAt: input.joinedAt ?? now,
    updatedAt: now,
  });
}

export async function getConversationByParent(
  ctx: QueryCtx,
  parentType: TConversationParentType,
  parentId: string,
) {
  return await ctx.db
    .query("conversations")
    .withIndex("by_parent", (q) => q.eq("parentType", parentType).eq("parentId", parentId))
    .first();
}

export async function resolveServiceInquiryConversationParent(ctx: QueryCtx, parentId: string) {
  const inquiryId = ctx.db.normalizeId("serviceInquiries", parentId);
  if (!inquiryId) return null;
  const inquiry = await ctx.db.get(inquiryId);
  if (!inquiry) return null;

  const [client, freelancer, listing] = await Promise.all([
    ctx.db.get(inquiry.clientId),
    ctx.db.get(inquiry.freelancerId),
    ctx.db.get(inquiry.listingId),
  ]);
  if (!client || !freelancer || !listing) return null;

  const clientWallet = normalizeWalletAddress(client.walletAddress);
  const freelancerWallet = normalizeWalletAddress(freelancer.walletAddress);
  if (clientWallet === freelancerWallet) return null;
  const participantType = (user: typeof client, walletAddress: string): TWalletType =>
    user.walletType ??
    (walletAddress.startsWith("C") ? "passkey_smart_account" : "external_wallet");
  const participants = [
    { walletAddress: clientWallet, walletType: participantType(client, clientWallet) },
    { walletAddress: freelancerWallet, walletType: participantType(freelancer, freelancerWallet) },
  ];

  return {
    inquiry,
    inquiryId,
    resolved: {
      parentType: "service_inquiry" as const,
      parentId: inquiryId,
      initialStatus: inquiry.status === "closed" ? ("locked" as const) : ("active" as const),
      clientWallet,
      freelancerWallet,
      title: listing.title,
      participants,
    } satisfies TResolvedConversationParent,
  };
}

export async function isCanonicalServiceInquiryConversation(
  ctx: QueryCtx,
  conversation: Doc<"conversations">,
  viewerUserId: Id<"users">,
) {
  if (conversation.parentType !== "service_inquiry") return true;
  const participant = await findServiceInquiryParticipant(ctx, conversation.parentId, viewerUserId);
  if (!participant) return false;

  const parent = await resolveServiceInquiryConversationParent(ctx, conversation.parentId);
  if (!parent || String(parent.inquiryId) !== conversation.parentId) return false;
  const canonical = await getConversationByParent(ctx, "service_inquiry", parent.inquiryId);
  if (!canonical || canonical._id !== conversation._id) return false;

  const wallets = getParticipantWallets(parent.resolved.participants);
  return (
    conversation.clientWallet === parent.resolved.clientWallet &&
    conversation.freelancerWallet === parent.resolved.freelancerWallet &&
    wallets.length === 2 &&
    wallets.every((wallet) => conversation.participantWallets.includes(wallet)) &&
    conversation.participantWallets.length === 2
  );
}

export async function assertConversationParticipant(
  ctx: QueryCtx,
  conversation: Doc<"conversations">,
  viewer: { userId: Id<"users">; walletAddress: string },
) {
  if (conversation.parentType === "service_inquiry") {
    if (!(await isCanonicalServiceInquiryConversation(ctx, conversation, viewer.userId))) {
      throw new NotFoundError("Conversation not found.");
    }
    if (!conversation.participantWallets.includes(viewer.walletAddress)) {
      throw new NotFoundError("Conversation not found.");
    }
    return viewer.walletAddress;
  }
  return assertParticipant(conversation, viewer.walletAddress);
}

export async function getOrCreateConversationForResolvedParent(
  ctx: MutationCtx,
  input: {
    resolved: TResolvedConversationParent;
    createdByWallet: string;
    createdByWalletType?: TWalletType;
    title?: string;
    metadata?: unknown;
  },
) {
  const existing = await getConversationByParent(
    ctx,
    input.resolved.parentType,
    input.resolved.parentId,
  );
  if (existing) {
    if (input.resolved.initialStatus === "locked" && existing.status !== "locked") {
      await ctx.db.patch(existing._id, { status: "locked", updatedAt: Date.now() });
    }
    return existing._id;
  }

  const createdByWallet = normalizeWalletAddress(input.createdByWallet);
  const now = Date.now();
  const title = input.title?.trim() ? input.title.trim().slice(0, 160) : input.resolved.title;
  const conversationId = await ctx.db.insert("conversations", {
    parentType: input.resolved.parentType,
    parentId: input.resolved.parentId,
    ...(input.resolved.jobId !== undefined ? { jobId: input.resolved.jobId } : {}),
    ...(input.resolved.microGigId !== undefined ? { microGigId: input.resolved.microGigId } : {}),
    ...(input.resolved.milestoneId !== undefined
      ? { milestoneId: input.resolved.milestoneId }
      : {}),
    ...(input.resolved.escrowId !== undefined ? { escrowId: input.resolved.escrowId } : {}),
    ...(input.resolved.workSubmissionId !== undefined
      ? { workSubmissionId: input.resolved.workSubmissionId }
      : {}),
    ...(input.resolved.disputeId !== undefined ? { disputeId: input.resolved.disputeId } : {}),
    participantWallets: getParticipantWallets(input.resolved.participants),
    participantWalletTypes: input.resolved.participants.map((participant) => ({
      walletAddress: participant.walletAddress,
      ...(participant.walletAddress === createdByWallet && input.createdByWalletType !== undefined
        ? { walletType: input.createdByWalletType }
        : participant.walletType !== undefined
          ? { walletType: participant.walletType }
          : {}),
    })),
    ...(input.resolved.clientWallet !== undefined
      ? { clientWallet: input.resolved.clientWallet }
      : {}),
    ...(input.resolved.freelancerWallet !== undefined
      ? { freelancerWallet: input.resolved.freelancerWallet }
      : {}),
    ...(title ? { title } : {}),
    status: input.resolved.initialStatus ?? "active",
    createdByWallet,
    ...(input.createdByWalletType !== undefined
      ? { createdByWalletType: input.createdByWalletType }
      : {}),
    createdAt: now,
    updatedAt: now,
    ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
  });
  await Promise.all(
    input.resolved.participants.map((participant) =>
      upsertConversationParticipant(ctx, {
        conversationId,
        walletAddress: participant.walletAddress,
        ...(participant.walletType !== undefined ? { walletType: participant.walletType } : {}),
      }),
    ),
  );
  return conversationId;
}

function ensureRelationshipParticipants(input: {
  clientWallet?: string;
  freelancerWallet?: string;
  parentLabel: string;
}) {
  if (!input.clientWallet || !input.freelancerWallet) {
    throw new ForbiddenError(
      `${input.parentLabel} chat is available after a client and freelancer are assigned.`,
    );
  }

  const clientWallet = normalizeWalletAddress(input.clientWallet);
  const freelancerWallet = normalizeWalletAddress(input.freelancerWallet);

  return {
    clientWallet,
    freelancerWallet,
    participants: [{ walletAddress: clientWallet }, { walletAddress: freelancerWallet }],
  };
}

export async function resolveConversationParticipants(
  ctx: QueryCtx,
  input: { parentType: TConversationParentArgument; parentId: string },
): Promise<TResolvedConversationParent> {
  const parentId = optionalNonEmptyString(input.parentId, "parentId");
  if (!parentId) {
    throw new BadRequestError("Parent context is required.");
  }

  if (input.parentType === "job" || input.parentType === "micro_gig") {
    const job = await ctx.db.get(parentId as Id<"jobs">);
    if (!job) {
      throw new NotFoundError("Parent job was not found.");
    }
    const participants = ensureRelationshipParticipants({
      clientWallet: job.clientWallet,
      freelancerWallet: job.selectedFreelancerWallet,
      parentLabel: "Work",
    });
    return {
      parentType: input.parentType,
      parentId,
      jobId: job._id,
      ...(input.parentType === "micro_gig" ? { microGigId: job._id } : {}),
      clientWallet: participants.clientWallet,
      freelancerWallet: participants.freelancerWallet,
      title: job.title,
      participants: participants.participants,
    };
  }

  if (input.parentType === "milestone") {
    const milestone = await ctx.db.get(parentId as Id<"milestones">);
    if (!milestone) {
      throw new NotFoundError("Parent milestone was not found.");
    }
    const job = await ctx.db.get(milestone.jobId);
    if (!job) {
      throw new NotFoundError("Parent job was not found.");
    }
    const participants = ensureRelationshipParticipants({
      clientWallet: job.clientWallet,
      freelancerWallet: milestone.assignedFreelancerWallet,
      parentLabel: "Milestone",
    });
    return {
      parentType: "milestone",
      parentId,
      jobId: job._id,
      milestoneId: milestone._id,
      clientWallet: participants.clientWallet,
      freelancerWallet: participants.freelancerWallet,
      title: milestone.title,
      participants: participants.participants,
    };
  }

  if (input.parentType === "escrow") {
    const escrow = await ctx.db.get(parentId as Id<"escrows">);
    if (!escrow) {
      throw new NotFoundError("Parent escrow was not found.");
    }
    const job = await ctx.db.get(escrow.jobId);
    const participants = ensureRelationshipParticipants({
      clientWallet: escrow.clientWallet,
      freelancerWallet: escrow.freelancerWallet,
      parentLabel: "Escrow",
    });
    return {
      parentType: "escrow",
      parentId,
      jobId: escrow.jobId,
      ...(job?.jobType === "micro_gig" ? { microGigId: escrow.jobId } : {}),
      ...(escrow.milestoneId !== undefined ? { milestoneId: escrow.milestoneId } : {}),
      escrowId: escrow._id,
      clientWallet: participants.clientWallet,
      freelancerWallet: participants.freelancerWallet,
      title: job?.title ?? `Escrow ${escrow.escrowId}`,
      participants: participants.participants,
    };
  }

  if (input.parentType === "work_submission") {
    const submission = await ctx.db.get(parentId as Id<"workSubmissions">);
    if (!submission || submission.status === "cancelled") {
      throw new NotFoundError("Proof submission was not found.");
    }
    const participants = ensureRelationshipParticipants({
      clientWallet: submission.clientWallet,
      freelancerWallet: submission.freelancerWallet,
      parentLabel: "Proof",
    });
    return {
      parentType: "work_submission",
      parentId,
      ...(submission.jobId !== undefined ? { jobId: submission.jobId } : {}),
      ...(submission.milestoneId !== undefined ? { milestoneId: submission.milestoneId } : {}),
      ...(submission.escrowId !== undefined ? { escrowId: submission.escrowId } : {}),
      workSubmissionId: submission._id,
      clientWallet: participants.clientWallet,
      freelancerWallet: participants.freelancerWallet,
      title: "Proof submission",
      participants: participants.participants,
    };
  }

  if (input.parentType === "dispute") {
    const dispute = await ctx.db.get(parentId as Id<"disputes">);
    if (!dispute) {
      throw new NotFoundError("Dispute was not found.");
    }
    const participants = ensureRelationshipParticipants({
      clientWallet: dispute.clientWallet,
      freelancerWallet: dispute.freelancerWallet,
      parentLabel: "Dispute",
    });
    return {
      parentType: "dispute",
      parentId,
      ...(dispute.jobId !== undefined ? { jobId: dispute.jobId } : {}),
      ...(dispute.microGigId !== undefined ? { microGigId: dispute.microGigId } : {}),
      ...(dispute.milestoneId !== undefined ? { milestoneId: dispute.milestoneId } : {}),
      ...(dispute.escrowId !== undefined ? { escrowId: dispute.escrowId } : {}),
      disputeId: dispute._id,
      clientWallet: participants.clientWallet,
      freelancerWallet: participants.freelancerWallet,
      title: dispute.title,
      participants: participants.participants,
    };
  }

  if (input.parentType === "service_inquiry") {
    const parent = await resolveServiceInquiryConversationParent(ctx, parentId);
    if (!parent) throw new NotFoundError("Conversation not found.");
    return parent.resolved;
  }

  throw new BadRequestError("This conversation parent type is not supported yet.");
}

export function validateMessagePayload(input: {
  body: string;
  attachmentIds: Id<"attachments">[];
}) {
  const body = normalizeMessageBody(input.body);
  if (input.attachmentIds.length > MAX_ATTACHMENTS_PER_MESSAGE) {
    throw new BadRequestError("Attach 10 files or fewer per message.");
  }
  if (body.trim().length === 0 && input.attachmentIds.length === 0) {
    throw new BadRequestError("Write a message or attach a file before sending.");
  }

  return body;
}

export async function assertCanAttachToMessage(
  ctx: MutationCtx,
  input: {
    attachmentIds: Id<"attachments">[];
    walletAddress: string;
    messageId: Id<"messages">;
  },
) {
  const normalizedWallet = normalizeWalletAddress(input.walletAddress);
  if (input.attachmentIds.length === 0) return;
  const message = await ctx.db.get(input.messageId);
  const conversation = message ? await ctx.db.get(message.conversationId) : null;
  if (conversation?.parentType === "service_inquiry") {
    throw new BadRequestError("Service inquiry messages cannot include attachments.");
  }
  const now = Date.now();

  for (const attachmentId of input.attachmentIds) {
    const attachment = await ctx.db.get(attachmentId);
    if (!attachment || attachment.status !== "active") {
      throw new BadRequestError("One or more attachments could not be sent.");
    }
    if (attachment.uploadedByWallet !== normalizedWallet) {
      throw new ForbiddenError("You cannot attach files owned by another wallet.");
    }
    if (attachment.parentType !== "unknown") {
      throw new BadRequestError("Attachment is already linked to another parent.");
    }

    await ctx.db.patch(attachmentId, {
      parentType: "chat_message",
      parentId: input.messageId,
      visibility: "participants",
      updatedAt: now,
    });
  }
}

export async function insertSystemMessage(
  ctx: MutationCtx,
  input: {
    conversation: Doc<"conversations">;
    eventType: TMessageEventType;
    body?: string;
    eventPayload?: unknown;
    createdAt?: number;
  },
) {
  const now = input.createdAt ?? Date.now();
  const body = normalizeMessageBody(input.body ?? formatEventMessage(input.eventType));
  const messageId = await ctx.db.insert("messages", {
    conversationId: input.conversation._id,
    parentType: input.conversation.parentType,
    parentId: input.conversation.parentId,
    senderWallet: "system",
    senderWalletType: "system",
    senderRole: "system",
    kind: "event",
    body,
    attachmentIds: [],
    eventType: input.eventType,
    ...(input.eventPayload !== undefined ? { eventPayload: input.eventPayload } : {}),
    status: "sent",
    createdAt: now,
    updatedAt: now,
  });

  await ctx.db.patch(input.conversation._id, {
    lastMessageId: messageId,
    lastMessagePreview: buildMessagePreview({
      body,
      attachmentCount: 0,
      kind: "event",
      eventType: input.eventType,
    }),
    lastMessageAt: now,
    updatedAt: now,
  });

  return messageId;
}

export async function createSystemMessageForEvent(
  ctx: MutationCtx,
  input: {
    parentType: TSystemMessageParentArgument;
    parentId: string;
    eventType: TMessageEventType;
    body?: string;
    eventPayload?: unknown;
  },
) {
  let conversation = await getConversationByParent(ctx, input.parentType, input.parentId);
  if (!conversation) {
    const resolved = await resolveConversationParticipants(ctx, input);
    const now = Date.now();
    const conversationId = await ctx.db.insert("conversations", {
      parentType: resolved.parentType,
      parentId: resolved.parentId,
      ...(resolved.jobId !== undefined ? { jobId: resolved.jobId } : {}),
      ...(resolved.microGigId !== undefined ? { microGigId: resolved.microGigId } : {}),
      ...(resolved.milestoneId !== undefined ? { milestoneId: resolved.milestoneId } : {}),
      ...(resolved.escrowId !== undefined ? { escrowId: resolved.escrowId } : {}),
      ...(resolved.workSubmissionId !== undefined
        ? { workSubmissionId: resolved.workSubmissionId }
        : {}),
      ...(resolved.disputeId !== undefined ? { disputeId: resolved.disputeId } : {}),
      participantWallets: getParticipantWallets(resolved.participants),
      participantWalletTypes: resolved.participants,
      ...(resolved.clientWallet !== undefined ? { clientWallet: resolved.clientWallet } : {}),
      ...(resolved.freelancerWallet !== undefined
        ? { freelancerWallet: resolved.freelancerWallet }
        : {}),
      ...(resolved.title !== undefined ? { title: resolved.title } : {}),
      status: "active",
      createdByWallet: "system",
      createdAt: now,
      updatedAt: now,
    });
    conversation = await getConversationOrThrow(ctx, conversationId);
  }

  return await insertSystemMessage(ctx, {
    conversation,
    eventType: input.eventType,
    body: input.body,
    eventPayload: input.eventPayload,
  });
}
