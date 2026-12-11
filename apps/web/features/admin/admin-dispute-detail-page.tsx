"use client";

import { getRequiredAdminContractConfig } from "@/core/config/stellar-contracts";
import { formatAssetLabel } from "@/core/stellar/assets";
import { markDisputedOnChain } from "@/core/stellar/escrow-contract";
import { getTxExplorerUrl } from "@/core/stellar/explorer";
import { getPasskeyEscrowExecutionReadiness } from "@/core/stellar/passkeySmartAccountExecutor";
import { stablecoinConfig } from "@/core/stellar/stablecoin-config";
import {
  isPendingStellarTransactionError,
  normalizeStellarError,
} from "@/core/stellar/transaction";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { useWallet } from "@/core/wallet/hooks/use-wallet";
import { AdminEvidenceList } from "@/features/admin/admin-evidence-list";
import {
  AdminSessionGate,
  ADMIN_QUERY_KEY,
  useAdminSessionAccess,
} from "@/features/admin/admin-session-gate";
import { AdminMark } from "@/features/admin/components/admin-mark";
import { AdminSection } from "@/features/admin/components/admin-operations-ui";
import { useAdminSettlement } from "@/features/admin/hooks/use-admin-settlement";
import {
  AdminApiError,
  fetchAdminDispute,
  fetchAdminMembershipManagement,
  getAdminApiErrorMessage,
  isAdminAccessError,
  isAdminConsistencyError,
  isAdminNetworkError,
  postAdminModeratorNote,
  postAdminAssignDispute,
  postAdminClaimDispute,
  postAdminReviewStatus,
  shouldRetryAdminRead,
} from "@/features/admin/lib/admin-api";
import { invalidateAdminDisputeCaches } from "@/features/admin/lib/admin-query-cache";
import {
  canClaimAdminDispute,
  canOwnerAssignAdminDispute,
  dedupeAdminWallets,
  getEligibleAdminWallets,
  isDisputeParticipant,
  normalizeAdminWallet,
} from "@/features/admin/lib/assignment-validation";
import { getSettlementPreview } from "@/features/admin/lib/settlement-preview";
import {
  deriveSettlementEligibility,
  getResolutionShareDisplayValue,
  isActiveSettlementAttemptStatus,
  validateResolutionShare,
} from "@/features/admin/lib/settlement-validation";
import { ProductPageHero, sanitizeMultilineInput, showWarningToast } from "@/features/common";
import { PageLoadingState } from "@/features/common/components/layout/page-loading-state";
import { formatAmount } from "@/features/dashboard/lib/format";
import { DisputeOnChainStatusBadge, DisputeStatusBadge } from "@/features/disputes";
import {
  formatDisputeDate,
  getDisputeOnChainStatusLabel,
  getDisputeReasonLabel,
  getDisputeStatusLabel,
  isTerminalDisputeStatus,
} from "@/features/disputes/lib";
import { api } from "@repo/convex-client";
import { DetailList } from "@repo/ui/components/highrable/core/detail-list";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { ChoiceCard } from "@repo/ui/components/highrable/forms/choice-card";
import { ConfirmDialog } from "@repo/ui/components/highrable/modals/confirm-dialog";
import { Button } from "@repo/ui/components/ui/button";
import { Input as AppInput } from "@repo/ui/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@repo/ui/components/ui/native-select";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { cn } from "@repo/ui/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMutation } from "convex/react";
import { ArrowLeft, ExternalLink, Loader2, RefreshCw, RotateCcw } from "lucide-react";
import Link from "next/link";
import React, { useCallback, useEffect, useState } from "react";

import type {
  IAdminDisputeDetail,
  TAdminResolutionStatus,
  TAdminReviewStatus,
} from "@/features/admin/types";
import type { TDisputeParentType, TDisputeStatus } from "@/features/disputes/types";
import type { ReactNode } from "react";

const MAX_MODERATOR_NOTE_LENGTH = 4000;
const MAX_REVIEW_MESSAGE_LENGTH = 4000;
const MAX_RESOLUTION_NOTE_LENGTH = 2000;

const REVIEW_STATUS_OPTIONS = [
  { value: "under_review", label: getDisputeStatusLabel("under_review") },
  { value: "awaiting_client_response", label: getDisputeStatusLabel("awaiting_client_response") },
  {
    value: "awaiting_freelancer_response",
    label: getDisputeStatusLabel("awaiting_freelancer_response"),
  },
] satisfies ReadonlyArray<{ value: TAdminReviewStatus; label: string }>;

function isAdminReviewStatus(value: string): value is TAdminReviewStatus {
  return REVIEW_STATUS_OPTIONS.some((option) => option.value === value);
}

function getReviewStatusForDispute(status: TDisputeStatus): TAdminReviewStatus {
  return isAdminReviewStatus(status) ? status : "under_review";
}

function canAdminReviewDispute(detail: IAdminDisputeDetail, verifiedWallet: string): boolean {
  const normalizedWallet = normalizeAdminWallet(verifiedWallet);

  return (
    normalizedWallet.length > 0 &&
    normalizeAdminWallet(detail.dispute.assignedAdminWallet) === normalizedWallet &&
    !isDisputeParticipant(detail.dispute, normalizedWallet) &&
    !isTerminalDisputeStatus(detail.dispute.status)
  );
}

const RESOLUTION_STATUS_OPTIONS = [
  { value: "resolved_client", label: getDisputeStatusLabel("resolved_client") },
  { value: "resolved_freelancer", label: getDisputeStatusLabel("resolved_freelancer") },
  { value: "split_resolution", label: getDisputeStatusLabel("split_resolution") },
] satisfies ReadonlyArray<{ value: TAdminResolutionStatus; label: string }>;

interface IAdminDisputeDetailActionsProps {
  readonly detail: IAdminDisputeDetail;
  readonly canRetryMarkDisputed: boolean;
  readonly isSubmitting: boolean;
  readonly isRefreshing: boolean;
  readonly onRefresh: () => void;
  readonly onRetryMarkDisputed: () => void;
}

interface IAdminCaseBriefProps {
  readonly detail: IAdminDisputeDetail;
}

interface IAdminModeratorWorkspaceProps {
  readonly moderatorNote: string;
  readonly reviewMessage: string;
  readonly reviewStatus: TAdminReviewStatus;
  readonly isSubmitting: boolean;
  readonly onModeratorNoteChange: (value: string) => void;
  readonly onReviewMessageChange: (value: string) => void;
  readonly onReviewStatusChange: (value: TAdminReviewStatus) => void;
  readonly onAddModeratorNote: () => void;
  readonly onChangeReviewStatus: () => void;
}

interface IAdminResolutionWorkspaceProps {
  readonly resolutionStatus: TAdminResolutionStatus;
  readonly resolutionShareInput: string;
  readonly resolutionShareError: string | null;
  readonly freelancerShareBps: number | null;
  readonly resolutionNote: string;
  readonly escrowAmount: number | null;
  readonly escrowAssetLabel: string;
  readonly settlementBlockingReason: string | null;
  readonly canSettle: boolean;
  readonly isSubmitting: boolean;
  readonly onResolutionStatusChange: (value: TAdminResolutionStatus) => void;
  readonly onResolutionShareInputChange: (value: string) => void;
  readonly onResolutionNoteChange: (value: string) => void;
  readonly onResolveOnChain: () => void;
}

interface IAdminTimelineProps {
  readonly detail: IAdminDisputeDetail;
}

interface IDefinitionItemProps {
  readonly label: string;
  readonly children: ReactNode;
}

function createClientRequestId(escrowId: string): string {
  const uniqueId =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `mark_disputed:retry:${escrowId}:${uniqueId}`;
}

function sanitizeLimitedMultilineInput(value: string, maxLength: number): string {
  return sanitizeMultilineInput(value).slice(0, maxLength);
}

function DefinitionItem({ label, children }: IDefinitionItemProps) {
  return (
    <div className="min-w-0">
      <dt className="text-caption text-ink-3">{label}</dt>
      <dd className="m-0 mt-0.5 min-w-0 text-body-sm [overflow-wrap:anywhere] text-ink">
        {children}
      </dd>
    </div>
  );
}

function getAdminParentTypeLabel(parentType: TDisputeParentType): string {
  switch (parentType) {
    case "micro_gig":
      return "Micro-gig";
    case "milestone":
      return "Milestone";
    case "escrow":
      return "Escrow";
    case "job":
      return "Job";
  }
}

function formatAssignmentEventType(type: string): string {
  const words = type.split("_").filter(Boolean);
  const sentence = words.join(" ");
  return sentence ? `${sentence[0]?.toUpperCase() ?? ""}${sentence.slice(1)}` : type;
}

function getAdminOpenedByRoleLabel(role: "client" | "freelancer"): string {
  return role === "client" ? "Client" : "Freelancer";
}

function AdminDisputeDetailActions({
  detail,
  canRetryMarkDisputed,
  isSubmitting,
  isRefreshing,
  onRefresh,
  onRetryMarkDisputed,
}: IAdminDisputeDetailActionsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onRefresh}
        disabled={isRefreshing || isSubmitting}
      >
        <RefreshCw
          className={cn("size-4", isRefreshing && "animate-spin motion-reduce:animate-none")}
          aria-hidden="true"
        />
        {isRefreshing ? "Refreshing..." : "Refresh detail"}
      </Button>
      {detail.dispute.resolutionStellarExpertUrl ? (
        <Button asChild variant="outline" size="sm">
          <a href={detail.dispute.resolutionStellarExpertUrl} target="_blank" rel="noreferrer">
            <ExternalLink className="size-4" aria-hidden="true" />
            Resolution Transaction
          </a>
        </Button>
      ) : null}
      {canRetryMarkDisputed ? (
        <Button type="button" size="sm" onClick={onRetryMarkDisputed} disabled={isSubmitting}>
          <RotateCcw className="size-4" aria-hidden="true" />
          {isSubmitting ? "Retrying..." : "Retry mark_disputed"}
        </Button>
      ) : null}
    </div>
  );
}

function AdminCaseBrief({ detail }: IAdminCaseBriefProps) {
  const parentTypeLabel = getAdminParentTypeLabel(detail.dispute.parentType);
  const hasLinkedJob =
    Boolean(detail.dispute.jobId) ||
    Boolean(detail.dispute.microGigId) ||
    detail.job !== null ||
    detail.dispute.parentType === "milestone" ||
    detail.dispute.parentType === "escrow" ||
    detail.dispute.parentType === "micro_gig" ||
    detail.dispute.parentType === "job" ||
    Boolean(detail.dispute.milestoneId);
  const hasLinkedMilestone =
    Boolean(detail.dispute.milestoneId) ||
    detail.milestone !== null ||
    detail.dispute.parentType === "milestone";

  return (
    <section className="grid gap-5 rounded-hr-lg border border-line bg-surface p-5">
      <div className="grid gap-3">
        <div className="flex flex-wrap gap-2">
          <DisputeStatusBadge status={detail.dispute.status} />
          <DisputeOnChainStatusBadge status={detail.dispute.onChainStatus} />
        </div>
        <h2 className="m-0 text-section-title text-ink">{detail.dispute.title}</h2>
        <p className="m-0 max-w-3xl text-body whitespace-pre-wrap text-ink-2">
          {detail.dispute.description}
        </p>
      </div>

      <dl className="m-0 grid gap-x-6 gap-y-4 border-t border-line pt-5 sm:grid-cols-2 lg:grid-cols-3">
        <DefinitionItem label="Reason">
          {getDisputeReasonLabel(detail.dispute.reasonCategory)}
        </DefinitionItem>
        <DefinitionItem label="Opened">{formatDisputeDate(detail.dispute.openedAt)}</DefinitionItem>
        <DefinitionItem label="Updated">
          {formatDisputeDate(detail.dispute.updatedAt)}
        </DefinitionItem>
        <DefinitionItem label="Parent">
          {parentTypeLabel} · {detail.dispute.parentId}
        </DefinitionItem>
        <DefinitionItem label="Opened By">
          <span className="break-all">
            {`${getAdminOpenedByRoleLabel(detail.dispute.openedByRole)} · ${detail.dispute.openedByWallet}`}
          </span>
        </DefinitionItem>
        <DefinitionItem label="Job">
          {hasLinkedJob ? (detail.job?.title ?? "Unavailable linked job") : "Not linked"}
        </DefinitionItem>
        <DefinitionItem label="Milestone">
          {hasLinkedMilestone
            ? (detail.milestone?.title ?? "Unavailable linked milestone")
            : "Not linked"}
        </DefinitionItem>
        <DefinitionItem label="Client Wallet">
          <span className="font-mono text-caption break-all">{detail.dispute.clientWallet}</span>
        </DefinitionItem>
        <DefinitionItem label="Freelancer Wallet">
          <span className="font-mono text-caption break-all">
            {detail.dispute.freelancerWallet}
          </span>
        </DefinitionItem>
        <DefinitionItem label="Escrow ID">
          {detail.dispute.onChainEscrowId ?? detail.dispute.escrowId ?? "Not recorded"}
        </DefinitionItem>
        <DefinitionItem label="Resolution">
          {detail.dispute.resolutionNote ?? "No final note recorded"}
        </DefinitionItem>
      </dl>
    </section>
  );
}

function AdminCaseEvidence({ detail }: IAdminCaseBriefProps) {
  return (
    <AdminSection
      title="Case Evidence"
      description="Files attached to the dispute itself. Files added later appear in the timeline."
    >
      <AdminEvidenceList
        attachmentIds={detail.dispute.evidenceAttachmentIds}
        attachments={detail.dispute.attachments}
      />
    </AdminSection>
  );
}

type TAdminLinkedRecordGroup = {
  readonly label: string;
  readonly ids: readonly string[];
};

function dedupeLinkedRecordIds(ids: readonly string[] | undefined): readonly string[] {
  return ids ? Array.from(new Set(ids.map(String))) : [];
}

function getAdminLinkedRecordGroups(
  detail: IAdminDisputeDetail,
): readonly TAdminLinkedRecordGroup[] {
  return [
    {
      label: "Submissions",
      ids: dedupeLinkedRecordIds(detail.dispute.relatedWorkSubmissionIds),
    },
    {
      label: "Revisions",
      ids: dedupeLinkedRecordIds(detail.dispute.relatedRevisionRequestIds),
    },
    {
      label: "Messages",
      ids: dedupeLinkedRecordIds(detail.dispute.relatedMessageIds),
    },
    {
      label: "Deadlines",
      ids: dedupeLinkedRecordIds(detail.dispute.relatedDeadlineEventIds),
    },
  ];
}

function AdminLinkedRecordGroup({ group }: { readonly group: TAdminLinkedRecordGroup }) {
  if (group.ids.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby={`linked-records-${group.label.toLowerCase()}`} className="space-y-2">
      <h3 id={`linked-records-${group.label.toLowerCase()}`} className="m-0 text-label text-ink">
        {group.label}
      </h3>
      <ul className="m-0 grid list-none gap-2 p-0">
        {group.ids.map((id) => (
          <li
            key={id}
            className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-hr-md bg-surface-sunken px-3 py-2"
          >
            <span className="min-w-0 font-mono text-caption break-all text-ink">{id}</span>
            <span className="text-caption text-ink-3">Content unavailable in this view.</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AdminLinkedRecords({ detail }: IAdminCaseBriefProps) {
  const groups = getAdminLinkedRecordGroups(detail);
  const hasLinkedRecords = groups.some((group) => group.ids.length > 0);

  return (
    <AdminSection
      title="Linked Records"
      description="Only reference IDs are shown here. Protected submission, revision, message and deadline content stays hidden."
    >
      {hasLinkedRecords ? (
        <div className="grid gap-5 sm:grid-cols-2">
          {groups.map((group) => (
            <AdminLinkedRecordGroup key={group.label} group={group} />
          ))}
        </div>
      ) : (
        <p className="m-0 text-body-sm text-ink-3">No linked records.</p>
      )}
    </AdminSection>
  );
}

function AdminAssignmentWorkspace({
  detail,
  verifiedWallet,
  isOwner,
  activeAdminWallets,
  assignedAdminAccessState,
  isMembershipLoading,
  isMembershipError,
  isMembershipReady,
  isSettlementActive,
  isSubmitting,
  onClaim,
  onAssign,
}: {
  readonly detail: IAdminDisputeDetail;
  readonly verifiedWallet: string;
  readonly isOwner: boolean;
  readonly activeAdminWallets: readonly string[];
  readonly assignedAdminAccessState?: string;
  readonly isMembershipLoading: boolean;
  readonly isMembershipError: boolean;
  readonly isMembershipReady: boolean;
  readonly isSettlementActive: boolean;
  readonly isSubmitting: boolean;
  readonly onClaim: () => void;
  readonly onAssign: (wallet: string | null) => void;
}) {
  const assignedWallet = normalizeAdminWallet(detail.dispute.assignedAdminWallet) || null;
  const eligibleAdminWallets = getEligibleAdminWallets(detail.dispute, activeAdminWallets);
  const canAssign =
    canOwnerAssignAdminDispute(detail.dispute, verifiedWallet, isOwner) && isMembershipReady;
  const canClaim = canClaimAdminDispute(detail.dispute, verifiedWallet);
  const unavailableAssignedWallet =
    assignedWallet && !eligibleAdminWallets.includes(assignedWallet) ? assignedWallet : null;

  return (
    <AdminSection
      title="Assignment"
      description="Case actions are available to the assigned active admin. The platform owner can reassign or release cases."
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="m-0 text-label text-ink">Current Assignee</p>
          <p className="m-0 mt-1 font-mono text-body-sm break-all text-ink-2">
            {assignedWallet ?? "Unassigned"}
            {assignedWallet && assignedAdminAccessState && assignedAdminAccessState !== "active"
              ? ` (${assignedAdminAccessState})`
              : ""}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {canClaim ? (
            <Button type="button" size="sm" disabled={isSubmitting} onClick={onClaim}>
              Claim Case
            </Button>
          ) : null}
          {isOwner ? (
            <select
              aria-label="Assign case to dispute admin"
              className="h-10 w-full max-w-full min-w-0 rounded-hr-md border border-line-strong bg-surface px-3 text-body-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus disabled:opacity-60 max-sm:text-base sm:w-72"
              value={assignedWallet ?? ""}
              disabled={isSubmitting || !canAssign || isSettlementActive}
              onChange={(event) => onAssign(event.target.value || null)}
            >
              <option value="">Unassigned</option>
              {unavailableAssignedWallet ? (
                <option value={unavailableAssignedWallet} disabled>
                  Unavailable: {unavailableAssignedWallet}
                </option>
              ) : null}
              {eligibleAdminWallets.map((wallet) => (
                <option key={wallet} value={wallet}>
                  {wallet === normalizeAdminWallet(verifiedWallet) ? "Owner (you)" : wallet}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      </div>
      {isOwner && isMembershipLoading ? (
        <Notice tone="info" role="status" className="mt-4">
          Loading eligible dispute admins. Assignment remains disabled until membership is verified.
        </Notice>
      ) : null}
      {isOwner && isMembershipError ? (
        <Notice tone="danger" className="mt-4">
          Eligible dispute admins could not be loaded. Assignment remains disabled until the
          membership read succeeds.
        </Notice>
      ) : null}
      {isOwner && isSettlementActive ? (
        <Notice tone="warning" role="status" className="mt-4">
          Reassignment is disabled while a settlement attempt is active.
        </Notice>
      ) : null}
      {detail.assignmentEvents.length ? (
        <details className="mt-5 border-t border-line pt-4">
          <summary className="cursor-pointer text-label text-ink">
            Assignment History ({detail.assignmentEvents.length})
          </summary>
          <ol className="m-0 mt-3 grid list-none gap-3 p-0">
            {detail.assignmentEvents.map((event) => (
              <li key={event._id} className="grid gap-0.5 text-body-sm">
                <span className="text-ink">
                  {formatAssignmentEventType(event.type)}{" "}
                  <span className="text-ink-3">{formatDisputeDate(event.createdAt)}</span>
                </span>
                <span className="font-mono text-caption break-all text-ink-3">
                  By {event.actorWallet}
                  {event.assignedAdminWallet ? `, to ${event.assignedAdminWallet}` : ""}
                  {event.previousAdminWallet ? `, from ${event.previousAdminWallet}` : ""}
                </span>
              </li>
            ))}
          </ol>
        </details>
      ) : null}
    </AdminSection>
  );
}

function AdminModeratorWorkspace({
  moderatorNote,
  reviewMessage,
  reviewStatus,
  isSubmitting,
  onModeratorNoteChange,
  onReviewMessageChange,
  onReviewStatusChange,
  onAddModeratorNote,
  onChangeReviewStatus,
}: IAdminModeratorWorkspaceProps) {
  return (
    <AdminSection
      title="Moderator Workflow"
      description="Add internal context or request a party response without leaving the case record."
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <label htmlFor="moderator-note" className="text-label text-ink">
            Moderator note
          </label>
          <Textarea
            id="moderator-note"
            value={moderatorNote}
            onChange={(event) => onModeratorNoteChange(event.target.value)}
            className="min-h-36"
            placeholder="Add context for the dispute timeline."
            disabled={isSubmitting}
            maxLength={MAX_MODERATOR_NOTE_LENGTH}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-label text-ink">
              {moderatorNote.length}/{MAX_MODERATOR_NOTE_LENGTH}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={onAddModeratorNote}
              disabled={isSubmitting}
            >
              Save Note
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          <label htmlFor="review-status" className="text-label text-ink">
            Review status
          </label>
          <div className="[&>div]:w-full">
            <NativeSelect
              id="review-status"
              value={reviewStatus}
              onChange={(event) => {
                const nextValue = event.target.value;
                if (isAdminReviewStatus(nextValue)) {
                  onReviewStatusChange(nextValue);
                }
              }}
              className="h-11 w-full"
              disabled={isSubmitting}
            >
              {REVIEW_STATUS_OPTIONS.map((option) => (
                <NativeSelectOption key={option.value} value={option.value}>
                  {option.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <label htmlFor="review-message" className="text-label text-ink">
            Optional review message
          </label>
          <Textarea
            id="review-message"
            value={reviewMessage}
            onChange={(event) => onReviewMessageChange(event.target.value)}
            className="min-h-24"
            placeholder="Optional status message"
            disabled={isSubmitting}
            maxLength={MAX_REVIEW_MESSAGE_LENGTH}
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-label text-ink">
              {reviewMessage.length}/{MAX_REVIEW_MESSAGE_LENGTH}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={onChangeReviewStatus}
              disabled={isSubmitting}
            >
              Update Status
            </Button>
          </div>
        </div>
      </div>
    </AdminSection>
  );
}

const RESOLUTION_CHOICES: Record<
  TAdminResolutionStatus,
  { readonly title: string; readonly description: string }
> = {
  resolved_client: {
    title: "Refund Client",
    description: "The client gets the full amount back.",
  },
  resolved_freelancer: {
    title: "Pay Freelancer",
    description: "The freelancer gets the full amount.",
  },
  split_resolution: {
    title: "Split",
    description: "Each side gets a share you set.",
  },
};

function formatPercent(value: number): string {
  return `${Number.isInteger(value) ? value : value.toFixed(2)}%`;
}

function SettlementShareTile({
  label,
  amount,
  percent,
  assetLabel,
}: {
  readonly label: string;
  readonly amount: number | null;
  readonly percent: number | null;
  readonly assetLabel: string;
}) {
  return (
    <div className="min-w-0 rounded-hr-md bg-surface-sunken px-4 py-3">
      <p className="text-caption text-ink-2">{label}</p>
      <p className="text-[20px] leading-7 font-bold text-ink tabular-nums">
        {amount === null
          ? percent === null
            ? "—"
            : formatPercent(percent)
          : `${formatAmount(amount)} ${assetLabel}`}
      </p>
      {amount !== null && percent !== null ? (
        <p className="text-caption text-ink-3 tabular-nums">{formatPercent(percent)}</p>
      ) : null}
    </div>
  );
}

function AdminResolutionWorkspace({
  resolutionStatus,
  resolutionShareInput,
  resolutionShareError,
  freelancerShareBps,
  resolutionNote,
  escrowAmount,
  escrowAssetLabel,
  settlementBlockingReason,
  canSettle,
  isSubmitting,
  onResolutionStatusChange,
  onResolutionShareInputChange,
  onResolutionNoteChange,
  onResolveOnChain,
}: IAdminResolutionWorkspaceProps) {
  const [isConfirming, setIsConfirming] = useState(false);
  const preview =
    freelancerShareBps === null ? null : getSettlementPreview(escrowAmount, freelancerShareBps);
  const isSplit = resolutionStatus === "split_resolution";
  const canReview = !isSubmitting && canSettle && resolutionShareError === null;
  const choice = RESOLUTION_CHOICES[resolutionStatus];
  const trimmedNote = resolutionNote.trim();

  return (
    <AdminSection
      title="Settle Dispute"
      description="Choose who gets the money on hold. Nothing moves until you confirm and sign with the assigned dispute admin wallet."
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
        <div className="grid min-w-0 gap-5">
          <ChoiceCard
            name="resolution-status"
            legend="Resolution"
            value={resolutionStatus}
            onChange={onResolutionStatusChange}
            options={RESOLUTION_STATUS_OPTIONS.map((option) => ({
              value: option.value,
              title: RESOLUTION_CHOICES[option.value].title,
              description: RESOLUTION_CHOICES[option.value].description,
              disabled: isSubmitting,
            }))}
          />

          {isSplit ? (
            <div className="grid gap-1.5">
              <label htmlFor="resolution-share-bps" className="text-label text-ink">
                Freelancer Share (Basis Points)
              </label>
              <p id="resolution-share-bps-hint" className="text-body-sm text-ink-2">
                100 basis points = 1%. Enter a whole number from 1 to 9999.
              </p>
              <AppInput
                id="resolution-share-bps"
                aria-label="Freelancer share in basis points"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={getResolutionShareDisplayValue(resolutionStatus, resolutionShareInput)}
                onChange={(event) => onResolutionShareInputChange(event.target.value)}
                disabled={isSubmitting}
                aria-invalid={resolutionShareError !== null}
                aria-describedby={
                  resolutionShareError
                    ? "resolution-share-bps-hint resolution-share-bps-error"
                    : "resolution-share-bps-hint"
                }
                className="h-11 max-w-56 tabular-nums max-sm:text-base"
              />
              {resolutionShareError ? (
                <p
                  id="resolution-share-bps-error"
                  className="text-body-sm text-danger-text"
                  role="alert"
                >
                  {resolutionShareError}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid gap-1.5">
            <label htmlFor="resolution-note" className="text-label text-ink">
              Resolution Note <span className="font-normal text-ink-3">(optional)</span>
            </label>
            <Textarea
              id="resolution-note"
              aria-label="Resolution note"
              value={resolutionNote}
              onChange={(event) => onResolutionNoteChange(event.target.value)}
              className="min-h-24 max-sm:text-base"
              disabled={isSubmitting}
              placeholder="Why you settled it this way."
              maxLength={MAX_RESOLUTION_NOTE_LENGTH}
            />
            <p className="text-caption text-ink-3 tabular-nums">
              {resolutionNote.length}/{MAX_RESOLUTION_NOTE_LENGTH}
            </p>
          </div>
        </div>

        <div className="grid content-start gap-3" aria-live="polite">
          <p className="text-label text-ink">Who Gets What</p>
          <SettlementShareTile
            label="Freelancer Gets"
            amount={preview?.freelancerAmount ?? null}
            percent={preview?.freelancerPercent ?? null}
            assetLabel={escrowAssetLabel}
          />
          <SettlementShareTile
            label="Client Gets"
            amount={preview?.clientAmount ?? null}
            percent={preview?.clientPercent ?? null}
            assetLabel={escrowAssetLabel}
          />
          <p className="text-caption text-ink-3">
            {escrowAmount === null
              ? "The amount on hold isn't recorded here, so shares are shown as percentages."
              : `${formatAmount(escrowAmount)} ${escrowAssetLabel} on hold. The contract does the final rounding.`}
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 sm:max-w-2xl">
          {settlementBlockingReason ? (
            <Notice tone="warning" role="status" aria-live="polite">
              {settlementBlockingReason}
            </Notice>
          ) : (
            <p className="text-body-sm text-ink-2">
              You&apos;ll see both amounts again before your wallet signs.
            </p>
          )}
        </div>
        <Button
          type="button"
          onClick={() => setIsConfirming(true)}
          disabled={!canReview}
          className="w-full sm:w-auto"
        >
          {isSubmitting ? "Settling..." : "Review Settlement"}
        </Button>
      </div>

      <ConfirmDialog
        open={isConfirming && canReview}
        onOpenChange={setIsConfirming}
        title="Settle This Dispute?"
        description="The money moves on Stellar as shown. This can't be undone."
        confirmLabel="Settle Dispute"
        onConfirm={() => {
          setIsConfirming(false);
          onResolveOnChain();
        }}
      >
        <DetailList
          items={[
            { label: "Decision", value: choice.title },
            {
              label: "Freelancer Gets",
              value:
                preview?.freelancerAmount != null
                  ? `${formatAmount(preview.freelancerAmount)} ${escrowAssetLabel} (${formatPercent(preview.freelancerPercent)})`
                  : preview
                    ? formatPercent(preview.freelancerPercent)
                    : "—",
            },
            {
              label: "Client Gets",
              value:
                preview?.clientAmount != null
                  ? `${formatAmount(preview.clientAmount)} ${escrowAssetLabel} (${formatPercent(preview.clientPercent)})`
                  : preview
                    ? formatPercent(preview.clientPercent)
                    : "—",
            },
            ...(trimmedNote ? [{ label: "Note", value: trimmedNote }] : []),
          ]}
        />
      </ConfirmDialog>
    </AdminSection>
  );
}

function AdminTimeline({ detail }: IAdminTimelineProps) {
  return (
    <AdminSection
      title="Timeline"
      description="Everything that happened on this case, oldest first."
      action={
        <p className="text-label text-ink">
          {detail.timeline.length} {detail.timeline.length === 1 ? "Event" : "Events"}
        </p>
      }
    >
      {detail.timeline.length === 0 ? (
        <p className="m-0 text-body-sm text-ink-3">No timeline events yet.</p>
      ) : (
        <ol className="relative m-0 list-none space-y-0 border-l border-line p-0">
          {detail.timeline.map((event) => (
            <li key={event._id} className="relative grid gap-2 pb-6 pl-6 last:pb-0">
              <span
                className="absolute top-1.5 -left-[5px] size-2.5 rounded-full border border-accent-text/50 bg-accent-soft"
                aria-hidden="true"
              />
              <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_190px] lg:items-start">
                <p className="m-0 text-body-sm font-medium text-ink">{event.message}</p>
                <time className="text-caption text-ink-3 lg:text-right">
                  {formatDisputeDate(event.createdAt)}
                </time>
              </div>
              {(event.attachmentIds?.length ?? 0) > 0 || (event.attachments?.length ?? 0) > 0 ? (
                <AdminEvidenceList
                  attachmentIds={event.attachmentIds ?? []}
                  attachments={event.attachments ?? []}
                />
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </AdminSection>
  );
}

interface IAdminSettlementProgressProps {
  readonly phase: string;
  readonly phaseLabel: string;
  readonly isExecuting: boolean;
  readonly operationId: string | null;
  readonly transactionHash: string | null;
  readonly transactionExplorerUrl: string | null;
  readonly error: string | null;
  readonly success: string | null;
}

function AdminSettlementProgress({
  phase,
  phaseLabel,
  isExecuting,
  operationId,
  transactionHash,
  transactionExplorerUrl,
  error,
  success,
}: IAdminSettlementProgressProps) {
  if (phase === "idle" && !operationId && !error && !success) {
    return null;
  }

  return (
    <AdminSection title={phaseLabel} description="Settlement Status">
      <div className="grid gap-2 text-body-sm text-ink-2" role="status" aria-live="polite">
        <p className="m-0 flex items-center gap-2 font-medium text-ink">
          {isExecuting ? (
            <Loader2
              className="size-4 animate-spin text-accent-text motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : null}
          {isExecuting ? `${phaseLabel}…` : phaseLabel}
        </p>
        {operationId ? (
          <p className="m-0 font-mono text-caption break-all text-ink-3">
            Operation: {operationId}
          </p>
        ) : null}
        {transactionHash ? (
          <p className="m-0 font-mono text-caption break-all text-ink-3">
            Transaction:{" "}
            {transactionExplorerUrl ? (
              <a
                href={transactionExplorerUrl}
                target="_blank"
                rel="noreferrer"
                className="text-accent-text underline underline-offset-3"
              >
                {transactionHash}
              </a>
            ) : (
              transactionHash
            )}
          </p>
        ) : null}
        {error ? (
          <p className="m-0 text-danger-text" role="alert">
            {phaseLabel}: {error}
          </p>
        ) : null}
        {success ? <p className="m-0 text-success-text">{success}</p> : null}
      </div>
    </AdminSection>
  );
}

async function assertWalletExecutionReady(args: {
  walletType: "external_wallet" | "passkey_smart_account";
  address: string | null;
  isConnected: boolean;
  isTestnet: boolean;
  network: string;
  canWriteContracts: boolean | undefined;
}): Promise<void> {
  if (args.walletType === "passkey_smart_account") {
    const readiness = await getPasskeyEscrowExecutionReadiness();
    if (!readiness.canExecute) {
      throw new Error(readiness.reason ?? "Smart account is not ready for contract execution.");
    }
    return;
  }

  if (!args.address || !args.isConnected) {
    throw new Error("Connect a Stellar wallet to continue.");
  }
  if ((args.network === "testnet") !== args.isTestnet) {
    throw new Error(`Switch wallet network to Stellar ${args.network}.`);
  }
  if (args.canWriteContracts === false) {
    throw new Error("Current wallet cannot sign escrow contract actions.");
  }
}

function getConfiguredAdminNetwork(): string | null {
  try {
    return getRequiredAdminContractConfig().network;
  } catch {
    return null;
  }
}

function AdminDisputeDetailContent({ disputeId }: { readonly disputeId: string }) {
  const walletIdentity = useHighrableWalletIdentity();
  const { verifiedWallet, isOwner, handleProtectedApiError } = useAdminSessionAccess();
  const { address, walletState, signTransaction } = useWallet();
  const queryClient = useQueryClient();

  const markStarted = useMutation(api.disputes.markDisputeOnChainStarted);
  const markSucceeded = useMutation(api.disputes.markDisputeOnChainSucceeded);
  const markFailed = useMutation(api.disputes.markDisputeOnChainFailed);
  const updateEscrowStatus = useMutation(api.escrows.updateEscrowStatus);
  const updateMilestoneEscrowStatus = useMutation(api.milestones.updateMilestoneEscrowStatus);
  const createTransaction = useMutation(api.transactions.createTransaction);
  const updateTransactionStatus = useMutation(api.transactions.updateTransactionStatus);

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [moderatorNote, setModeratorNote] = useState("");
  const [reviewStatus, setReviewStatus] = useState<TAdminReviewStatus>("under_review");
  const [reviewMessage, setReviewMessage] = useState("");
  const [resolutionStatus, setResolutionStatus] =
    useState<TAdminResolutionStatus>("resolved_client");
  const [resolutionShareInput, setResolutionShareInput] = useState("5000");
  const [resolutionNote, setResolutionNote] = useState("");
  const [reviewStatusRefreshFailed, setReviewStatusRefreshFailed] = useState(false);
  const [assignmentRefreshFailed, setAssignmentRefreshFailed] = useState(false);
  const [detailRefreshFailed, setDetailRefreshFailed] = useState(false);

  const detailQuery = useQuery<IAdminDisputeDetail, AdminApiError>({
    queryKey: [...ADMIN_QUERY_KEY, "dispute", verifiedWallet, disputeId],
    queryFn: ({ signal }) => fetchAdminDispute(disputeId, { signal }),
    retry: shouldRetryAdminRead,
  });
  const membershipQuery = useQuery({
    queryKey: [...ADMIN_QUERY_KEY, "admins", verifiedWallet],
    queryFn: ({ signal }) => fetchAdminMembershipManagement({ signal }),
    enabled: isOwner,
    retry: shouldRetryAdminRead,
  });
  const detail = detailQuery.data ?? null;
  const canReviewCurrentDispute = detail ? canAdminReviewDispute(detail, verifiedWallet) : false;
  const loadDetail = useCallback(async () => {
    const result = await detailQuery.refetch();
    if (result.error) {
      setDetailRefreshFailed(true);
      throw result.error;
    }
    setDetailRefreshFailed(false);
  }, [detailQuery.refetch]);

  const invalidateAdminDisputeQueue = useCallback(async () => {
    await invalidateAdminDisputeCaches(queryClient, verifiedWallet, disputeId);
  }, [disputeId, queryClient, verifiedWallet]);

  useEffect(() => {
    if (detail) {
      setReviewStatus(getReviewStatusForDispute(detail.dispute.status));
    }
  }, [detail?.dispute._id, detail?.dispute.status]);

  useEffect(() => {
    setModeratorNote("");
    setReviewMessage("");
    setResolutionStatus("resolved_client");
    setResolutionShareInput("5000");
    setResolutionNote("");
    setReviewStatusRefreshFailed(false);
    setAssignmentRefreshFailed(false);
    setDetailRefreshFailed(false);
  }, [disputeId]);

  useEffect(() => {
    if (detailQuery.error) {
      handleProtectedApiError(detailQuery.error);
    }
  }, [detailQuery.error, handleProtectedApiError]);

  useEffect(() => {
    if (membershipQuery.error) {
      handleProtectedApiError(membershipQuery.error);
    }
  }, [handleProtectedApiError, membershipQuery.error]);

  const activeWalletAddress = walletIdentity.walletAddress;
  const activeWalletType = walletIdentity.walletType;
  const settlementEligibility = deriveSettlementEligibility({
    detail,
    verifiedWallet,
    activeWalletAddress,
    activeWalletType,
    connectedWalletAddress: address,
    isConnected: walletState.isConnected,
    canWriteContracts: walletState.canWriteContracts,
    isTestnet: walletState.isTestnet,
    configuredNetwork: getConfiguredAdminNetwork(),
    isActionRunning: isSubmitting,
  });
  const resolutionShareValidation = validateResolutionShare(resolutionStatus, resolutionShareInput);
  const settlement = useAdminSettlement({
    disputeId,
    detail,
    verifiedWallet,
    activeWalletAddress,
    activeWalletType,
    connectedWalletAddress: address,
    isWalletConnected: walletState.isConnected,
    isTestnet: walletState.isTestnet,
    canWriteContracts: walletState.canWriteContracts,
    signTransaction,
    resolutionStatus,
    freelancerShareBps: resolutionShareValidation.freelancerShareBps,
    resolutionNote: sanitizeLimitedMultilineInput(resolutionNote, MAX_RESOLUTION_NOTE_LENGTH),
    canSettle: settlementEligibility.canSettle,
    blockingReason: settlementEligibility.blockingReason,
    loadDetail,
    invalidateAdminDisputeQueue,
    handleProtectedApiError,
  });
  const isAnyActionRunning = isSubmitting || settlement.isExecuting;
  const isSettlementAttemptActive =
    detail?.settlementAttempts.some((attempt) => isActiveSettlementAttemptStatus(attempt.status)) ??
    false;
  const isMembershipReady = !isOwner || membershipQuery.isSuccess;
  const activeAdminWallets = membershipQuery.isSuccess
    ? dedupeAdminWallets([
        verifiedWallet,
        ...membershipQuery.data.admins
          .filter((admin) => admin.accessState === "active")
          .map((admin) => admin.wallet),
      ])
    : [];
  const canClaimCurrentDispute = detail
    ? canClaimAdminDispute(detail.dispute, verifiedWallet)
    : false;
  const canAssignCurrentDispute = detail
    ? canOwnerAssignAdminDispute(detail.dispute, verifiedWallet, isOwner) && isMembershipReady
    : false;
  const canSettle = settlementEligibility.canSettle && !settlement.blocksNewAttempt;
  const settlementBlockingReason = settlement.blocksNewAttempt
    ? "Settlement requires reconciliation before another attempt can start."
    : settlementEligibility.blockingReason;

  const handleClaimCase = useCallback(async () => {
    if (isAnyActionRunning) {
      return;
    }

    if (!detail || !canClaimCurrentDispute) {
      const nextWarning =
        "Claim requires an unassigned, nonterminal case and a verified nonparticipant admin wallet.";
      setActionError(nextWarning);
      showWarningToast(nextWarning);
      return;
    }

    setIsSubmitting(true);
    setActionError(null);
    setActionSuccess(null);
    setAssignmentRefreshFailed(false);
    let assignmentWriteSucceeded = false;
    try {
      await postAdminClaimDispute(disputeId);
      assignmentWriteSucceeded = true;
      await invalidateAdminDisputeQueue();
      await loadDetail();
      setActionSuccess("Case claimed.");
    } catch (error) {
      handleProtectedApiError(error);
      if (assignmentWriteSucceeded) {
        if (isAdminAccessError(error)) {
          return;
        }
        setAssignmentRefreshFailed(true);
        setActionError(
          "The case was claimed, but the detail could not be refreshed. Retry the read; the claim will not be repeated.",
        );
      } else {
        setActionError(error instanceof Error ? error.message : "Could not claim the case.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }, [
    canClaimCurrentDispute,
    detail,
    disputeId,
    handleProtectedApiError,
    invalidateAdminDisputeQueue,
    isAnyActionRunning,
    loadDetail,
  ]);

  const handleAssignCase = useCallback(
    async (assignedAdminWallet: string | null) => {
      if (isAnyActionRunning) {
        return;
      }

      const eligibleAdminWallets = detail
        ? getEligibleAdminWallets(detail.dispute, activeAdminWallets)
        : [];
      const normalizedAssignedWallet = normalizeAdminWallet(assignedAdminWallet);
      const isValidAssignmentTarget =
        !normalizedAssignedWallet || eligibleAdminWallets.includes(normalizedAssignedWallet);

      if (
        !detail ||
        !canAssignCurrentDispute ||
        isSettlementAttemptActive ||
        !isValidAssignmentTarget
      ) {
        const nextWarning = !detail
          ? "Assignment is unavailable until dispute details are loaded."
          : isSettlementAttemptActive
            ? "Reassignment is unavailable while a settlement attempt is active."
            : !canAssignCurrentDispute
              ? "Only a verified nonparticipant owner can assign this case after membership is loaded."
              : "Select an active, nonparticipant dispute admin.";
        setActionError(nextWarning);
        showWarningToast(nextWarning);
        return;
      }

      setIsSubmitting(true);
      setActionError(null);
      setActionSuccess(null);
      setAssignmentRefreshFailed(false);
      let assignmentWriteSucceeded = false;
      try {
        await postAdminAssignDispute(disputeId, normalizedAssignedWallet || null);
        assignmentWriteSucceeded = true;
        await invalidateAdminDisputeQueue();
        await loadDetail();
        setActionSuccess(
          normalizedAssignedWallet ? "Case assignment updated." : "Case unassigned.",
        );
      } catch (error) {
        handleProtectedApiError(error);
        if (assignmentWriteSucceeded) {
          if (isAdminAccessError(error)) {
            return;
          }
          setAssignmentRefreshFailed(true);
          setActionError(
            "The case assignment was saved, but the detail could not be refreshed. Retry the read; the assignment will not be repeated.",
          );
        } else {
          setActionError(
            error instanceof Error ? error.message : "Could not update case assignment.",
          );
        }
      } finally {
        setIsSubmitting(false);
      }
    },
    [
      activeAdminWallets,
      canAssignCurrentDispute,
      detail,
      disputeId,
      handleProtectedApiError,
      invalidateAdminDisputeQueue,
      isSettlementAttemptActive,
      isAnyActionRunning,
      loadDetail,
    ],
  );

  const canRetryMarkDisputed =
    detail?.dispute.onChainStatus === "mark_failed" &&
    Boolean(detail?.dispute.onChainEscrowId) &&
    Boolean(activeWalletAddress) &&
    Boolean(activeWalletType);

  const handleAddModeratorNote = useCallback(async () => {
    if (isAnyActionRunning) {
      return;
    }

    const sanitizedModeratorNote = sanitizeLimitedMultilineInput(
      moderatorNote,
      MAX_MODERATOR_NOTE_LENGTH,
    );

    if (!sanitizedModeratorNote) {
      const nextWarning = "Write a moderator note before submitting.";
      setActionError(nextWarning);
      showWarningToast(nextWarning);
      return;
    }

    setIsSubmitting(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await postAdminModeratorNote(disputeId, sanitizedModeratorNote);
      setModeratorNote("");
      setActionSuccess("Moderator note added.");
      await loadDetail();
    } catch (nextError) {
      handleProtectedApiError(nextError);
      setActionError(nextError instanceof Error ? nextError.message : "Failed to add note.");
    } finally {
      setIsSubmitting(false);
    }
  }, [disputeId, handleProtectedApiError, isAnyActionRunning, loadDetail, moderatorNote]);

  const handleChangeReviewStatus = useCallback(async () => {
    if (isAnyActionRunning) {
      return;
    }

    if (!detail || !canReviewCurrentDispute) {
      const nextWarning =
        "Assign this nonterminal case to your verified admin wallet before changing review status.";
      setActionError(nextWarning);
      showWarningToast(nextWarning);
      return;
    }

    const sanitizedReviewMessage = sanitizeLimitedMultilineInput(
      reviewMessage,
      MAX_REVIEW_MESSAGE_LENGTH,
    );

    setIsSubmitting(true);
    setActionError(null);
    setActionSuccess(null);
    setReviewStatusRefreshFailed(false);
    setAssignmentRefreshFailed(false);
    let statusWriteSucceeded = false;
    try {
      await postAdminReviewStatus(disputeId, reviewStatus, sanitizedReviewMessage || undefined);
      statusWriteSucceeded = true;
      setReviewMessage("");
      await invalidateAdminDisputeQueue();
      await loadDetail();
      setActionSuccess("Dispute review status updated.");
    } catch (nextError) {
      handleProtectedApiError(nextError);
      if (statusWriteSucceeded && isAdminAccessError(nextError)) {
        return;
      }
      if (statusWriteSucceeded) {
        setReviewStatusRefreshFailed(true);
        setActionError(
          "Review status was saved, but the detail could not be refreshed. Retry the read; the status mutation will not be repeated.",
        );
      } else {
        setActionError(nextError instanceof Error ? nextError.message : "Failed to update status.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }, [
    canReviewCurrentDispute,
    detail,
    disputeId,
    handleProtectedApiError,
    invalidateAdminDisputeQueue,
    isAnyActionRunning,
    loadDetail,
    reviewMessage,
    reviewStatus,
  ]);

  const handleRetryDetailRead = useCallback(async () => {
    if (detailQuery.isFetching) {
      return;
    }

    const result = await detailQuery.refetch();
    if (result.error) {
      setDetailRefreshFailed(true);
      return;
    }
    setDetailRefreshFailed(false);
    setReviewStatusRefreshFailed(false);
    setAssignmentRefreshFailed(false);
    settlement.clearRefreshError();
    setActionError(null);
  }, [detailQuery.isFetching, detailQuery.refetch, settlement]);

  const handleRetryMarkDisputed = useCallback(async () => {
    if (!detail || !detail.dispute.onChainEscrowId || !activeWalletAddress || !activeWalletType) {
      const nextWarning = "Missing dispute or wallet context for retry.";
      setActionError(nextWarning);
      showWarningToast(nextWarning);
      return;
    }

    setIsSubmitting(true);
    setActionError(null);
    setActionSuccess(null);
    const clientRequestId = createClientRequestId(detail.dispute.onChainEscrowId);

    try {
      const config = getRequiredAdminContractConfig();
      await assertWalletExecutionReady({
        walletType: activeWalletType,
        address,
        isConnected: walletState.isConnected,
        isTestnet: walletState.isTestnet,
        network: config.network,
        canWriteContracts: walletState.canWriteContracts,
      });

      await createTransaction({
        walletAddress: activeWalletAddress,
        walletType: activeWalletType,
        type: "mark_disputed",
        clientRequestId,
        escrowId: detail.dispute.onChainEscrowId,
        ...(detail.dispute.jobId ? { jobId: detail.dispute.jobId } : {}),
        ...(detail.dispute.milestoneId ? { milestoneId: detail.dispute.milestoneId } : {}),
        status: "pending",
      });

      await markStarted({
        disputeId: detail.dispute._id,
        actorWallet: activeWalletAddress,
        actorWalletType: activeWalletType,
      });

      const txResult = await markDisputedOnChain({
        rpcUrl: config.rpcUrl,
        networkPassphrase: config.networkPassphrase,
        escrowContractId: config.escrowContractId,
        sourceAddress: activeWalletAddress,
        signTransaction,
        walletType: activeWalletType,
        operationId: clientRequestId,
        caller: activeWalletAddress,
        escrowId: detail.dispute.onChainEscrowId,
      });

      await updateTransactionStatus({
        clientRequestId,
        txHash: txResult.txHash,
        status: "success",
      });

      if (detail.dispute.milestoneId) {
        await updateMilestoneEscrowStatus({
          milestoneId: detail.dispute.milestoneId,
          escrowId: detail.dispute.onChainEscrowId,
          status: "disputed",
          txHash: txResult.txHash,
          txType: "mark_disputed",
        });
      } else {
        await updateEscrowStatus({
          escrowId: detail.dispute.onChainEscrowId,
          status: "disputed",
          txHash: txResult.txHash,
          txType: "mark_disputed",
        });
      }

      await markSucceeded({
        disputeId: detail.dispute._id,
        actorWallet: activeWalletAddress,
        actorWalletType: activeWalletType,
        transactionHash: txResult.txHash,
        stellarExpertUrl: getTxExplorerUrl(txResult.txHash),
      });

      setActionSuccess("On-chain mark_disputed retry succeeded.");
      await loadDetail();
    } catch (nextError) {
      handleProtectedApiError(nextError);
      const normalizedError = normalizeStellarError(nextError);
      const failedTxHash =
        typeof nextError === "object" &&
        nextError !== null &&
        "txHash" in nextError &&
        typeof nextError.txHash === "string"
          ? nextError.txHash
          : undefined;

      try {
        await updateTransactionStatus({
          clientRequestId,
          ...(failedTxHash ? { txHash: failedTxHash } : {}),
          status: isPendingStellarTransactionError(nextError) ? "pending" : "failed",
          errorMessage: normalizedError,
        });
      } catch {
        // Best-effort transaction update.
      }

      try {
        await markFailed({
          disputeId: detail.dispute._id,
          actorWallet: activeWalletAddress,
          actorWalletType: activeWalletType,
          errorMessage: normalizedError,
          ...(failedTxHash ? { transactionHash: failedTxHash } : {}),
        });
      } catch {
        // Best-effort event update.
      }

      setActionError(normalizedError);
      await loadDetail();
    } finally {
      setIsSubmitting(false);
    }
  }, [
    activeWalletAddress,
    activeWalletType,
    address,
    createTransaction,
    detail,
    handleProtectedApiError,
    loadDetail,
    markFailed,
    markStarted,
    markSucceeded,
    signTransaction,
    updateEscrowStatus,
    updateMilestoneEscrowStatus,
    updateTransactionStatus,
    walletState.canWriteContracts,
    walletState.isConnected,
    walletState.isTestnet,
  ]);

  if (detailQuery.isPending) {
    return <PageLoadingState label="dispute detail" />;
  }

  if (detailQuery.isError || detailRefreshFailed) {
    const detailError = detailQuery.error;
    if (!detailError) {
      return (
        <Notice tone="danger">
          Dispute detail could not be loaded. Retry the request or return to the queue.{" "}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-3"
            onClick={() => void handleRetryDetailRead()}
            disabled={detailQuery.isFetching}
          >
            Retry
          </Button>
        </Notice>
      );
    }

    if (isAdminConsistencyError(detailError)) {
      return (
        <Notice tone="danger">
          <span>Dispute detail could not be verified for consistency.</span>{" "}
          <Link
            className="font-medium text-accent-text underline underline-offset-3"
            href="/admin/disputes"
          >
            Return to the dispute queue
          </Link>{" "}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-3"
            onClick={() => void handleRetryDetailRead()}
            disabled={detailQuery.isFetching}
          >
            {detailQuery.isFetching ? "Retrying..." : "Retry read"}
          </Button>
        </Notice>
      );
    }

    if (
      !reviewStatusRefreshFailed &&
      !assignmentRefreshFailed &&
      !settlement.refreshError &&
      detailError.status === 404
    ) {
      return (
        <Notice tone="warning" role="alert">
          <span>Dispute not found.</span>{" "}
          <Link
            className="font-medium text-accent-text underline underline-offset-3"
            href="/admin/disputes"
          >
            Return to the dispute queue
          </Link>
        </Notice>
      );
    }

    if (
      !reviewStatusRefreshFailed &&
      !assignmentRefreshFailed &&
      !settlement.refreshError &&
      detailError.status === 400
    ) {
      return (
        <Notice tone="danger">
          This dispute request is invalid. Check the dispute ID and return to the queue.
        </Notice>
      );
    }

    return (
      <Notice tone="danger">
        {detailError.status === 401
          ? "Admin authentication is required before this dispute can be read."
          : detailError.status === 403
            ? "Admin access is forbidden for this dispute request."
            : assignmentRefreshFailed
              ? "The assignment was saved, but the detail refresh failed. Retry the read; the assignment mutation will not be repeated."
              : reviewStatusRefreshFailed
                ? "Review status was saved, but the detail refresh failed. Retry the read; the status mutation will not be repeated."
                : settlement.refreshError
                  ? settlement.refreshError
                  : isAdminNetworkError(detailError)
                    ? "The dispute detail could not be reached. Check your connection and retry."
                    : getAdminApiErrorMessage(detailError) ||
                      "Dispute detail could not be loaded."}{" "}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="ml-3"
          onClick={() => void handleRetryDetailRead()}
          disabled={detailQuery.isFetching}
        >
          Retry
        </Button>
      </Notice>
    );
  }

  if (!detail) {
    return (
      <Notice tone="danger">
        Dispute detail could not be loaded. Retry the request or return to the queue.
      </Notice>
    );
  }

  const isReadOnlyDispute = isTerminalDisputeStatus(detail.dispute.status);
  const canShowRetryMarkDisputed = canRetryMarkDisputed && !isReadOnlyDispute;
  const isAssignedAdmin = canReviewCurrentDispute;
  const assignedAdminAccessState = detail.dispute.assignedAdminWallet
    ? (membershipQuery.data?.admins.find(
        (admin) =>
          normalizeAdminWallet(admin.wallet) ===
          normalizeAdminWallet(detail.dispute.assignedAdminWallet),
      )?.accessState ??
      (normalizeAdminWallet(detail.dispute.assignedAdminWallet) ===
      normalizeAdminWallet(verifiedWallet)
        ? "active"
        : "not active"))
    : undefined;

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Link
          href="/admin/disputes"
          className="inline-flex items-center gap-1.5 text-body-sm text-ink-2 hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          All Disputes
        </Link>
        <ProductPageHero
          meta={
            <span className="inline-flex flex-wrap items-center gap-3">
              <AdminMark />
              <span className="font-mono">{detail.dispute.disputeNumber}</span>
            </span>
          }
          title="Dispute Review"
          description={`${getDisputeReasonLabel(detail.dispute.reasonCategory)}. Opened ${formatDisputeDate(detail.dispute.openedAt)}.`}
        />
        <p className="m-0 flex flex-wrap gap-x-5 gap-y-1 text-body-sm text-ink-2">
          <span>Status: {getDisputeStatusLabel(detail.dispute.status)}</span>
          <span>On-chain: {getDisputeOnChainStatusLabel(detail.dispute.onChainStatus)}</span>
          <span>Events: {detail.timeline.length}</span>
        </p>
      </div>

      <AdminDisputeDetailActions
        detail={detail}
        canRetryMarkDisputed={canShowRetryMarkDisputed}
        isSubmitting={isAnyActionRunning}
        isRefreshing={detailQuery.isFetching}
        onRefresh={() => void handleRetryDetailRead()}
        onRetryMarkDisputed={() => void handleRetryMarkDisputed()}
      />

      {canShowRetryMarkDisputed ? (
        <Notice tone="danger">
          The previous on-chain dispute mark failed. Retry will attempt mark_disputed again and sync
          escrow status. This starts a new chain operation; the failure label alone does not
          establish transaction retry safety.
        </Notice>
      ) : null}

      <AdminCaseBrief detail={detail} />

      <AdminCaseEvidence detail={detail} />

      <AdminLinkedRecords detail={detail} />

      <AdminAssignmentWorkspace
        detail={detail}
        verifiedWallet={verifiedWallet}
        isOwner={isOwner}
        activeAdminWallets={activeAdminWallets}
        assignedAdminAccessState={assignedAdminAccessState}
        isMembershipLoading={isOwner && membershipQuery.isPending}
        isMembershipError={isOwner && membershipQuery.isError}
        isMembershipReady={isMembershipReady}
        isSettlementActive={isSettlementAttemptActive}
        isSubmitting={isAnyActionRunning}
        onClaim={() => void handleClaimCase()}
        onAssign={(wallet) => void handleAssignCase(wallet)}
      />

      {detail.settlementAttempts.some((attempt) =>
        isActiveSettlementAttemptStatus(attempt.status),
      ) ? (
        <AdminSection
          title="Pending Transaction"
          description="Recovery checks the persisted transaction identity and never submits it again."
        >
          <div className="space-y-3">
            {detail.settlementAttempts
              .filter((attempt) => isActiveSettlementAttemptStatus(attempt.status))
              .map((attempt) => (
                <div
                  key={attempt._id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-hr-md bg-surface-sunken p-4"
                >
                  <div className="grid min-w-0 gap-1">
                    <p className="m-0 text-body-sm font-medium text-ink capitalize">
                      {attempt.status.replaceAll("_", " ")}
                    </p>
                    <p className="m-0 font-mono text-caption break-all text-ink-3">
                      Signer: {attempt.actorWallet}
                    </p>
                    <p className="m-0 font-mono text-caption break-all text-ink-3">
                      {attempt.transactionHash ?? "Awaiting signed transaction"}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={
                      isAnyActionRunning ||
                      (!attempt.transactionHash && attempt.status !== "started")
                    }
                    onClick={() =>
                      void settlement.reconcile(attempt.operationId, attempt.transactionHash)
                    }
                  >
                    {isAnyActionRunning ? "Checking…" : "Reconcile"}
                  </Button>
                </div>
              ))}
          </div>
        </AdminSection>
      ) : null}

      {!isReadOnlyDispute && !isAssignedAdmin ? (
        <Notice tone="warning">
          Assign this case to your wallet before adding moderator notes, changing review status, or
          starting settlement.
        </Notice>
      ) : null}

      {!isReadOnlyDispute && isAssignedAdmin ? (
        <>
          <AdminModeratorWorkspace
            moderatorNote={moderatorNote}
            reviewMessage={reviewMessage}
            reviewStatus={reviewStatus}
            isSubmitting={isAnyActionRunning}
            onModeratorNoteChange={(value) =>
              setModeratorNote(value.slice(0, MAX_MODERATOR_NOTE_LENGTH))
            }
            onReviewMessageChange={(value) =>
              setReviewMessage(value.slice(0, MAX_REVIEW_MESSAGE_LENGTH))
            }
            onReviewStatusChange={setReviewStatus}
            onAddModeratorNote={() => void handleAddModeratorNote()}
            onChangeReviewStatus={() => void handleChangeReviewStatus()}
          />
        </>
      ) : null}

      {!isReadOnlyDispute ? (
        <AdminResolutionWorkspace
          resolutionStatus={resolutionStatus}
          resolutionShareInput={resolutionShareInput}
          resolutionShareError={resolutionShareValidation.error}
          freelancerShareBps={resolutionShareValidation.freelancerShareBps}
          resolutionNote={resolutionNote}
          escrowAmount={typeof detail.escrow?.amount === "number" ? detail.escrow.amount : null}
          escrowAssetLabel={
            typeof detail.escrow?.asset === "string"
              ? formatAssetLabel(detail.escrow.asset)
              : stablecoinConfig.symbol
          }
          settlementBlockingReason={settlementBlockingReason}
          canSettle={canSettle}
          isSubmitting={isAnyActionRunning}
          onResolutionStatusChange={(value) => {
            setResolutionStatus(value);
          }}
          onResolutionShareInputChange={setResolutionShareInput}
          onResolutionNoteChange={(value) =>
            setResolutionNote(value.slice(0, MAX_RESOLUTION_NOTE_LENGTH))
          }
          onResolveOnChain={() => void settlement.resolve()}
        />
      ) : null}

      <AdminSettlementProgress
        phase={settlement.phase}
        phaseLabel={settlement.phaseLabel}
        isExecuting={settlement.isExecuting}
        operationId={settlement.attempt?.operationId ?? null}
        transactionHash={settlement.attempt?.transactionHash ?? null}
        transactionExplorerUrl={settlement.transactionExplorerUrl}
        error={settlement.error}
        success={settlement.success}
      />

      {actionError ? <Notice tone="danger">{actionError}</Notice> : null}
      {actionSuccess ? <Notice tone="success">{actionSuccess}</Notice> : null}

      <AdminTimeline detail={detail} />
    </div>
  );
}

export function AdminDisputeDetailPage({ disputeId }: { readonly disputeId: string }) {
  return (
    <AdminSessionGate>
      <AdminDisputeDetailContent key={disputeId} disputeId={disputeId} />
    </AdminSessionGate>
  );
}
