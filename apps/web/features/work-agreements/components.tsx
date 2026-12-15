"use client";

import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { AttachmentPreviewCard } from "@/features/attachments/components";
import {
  getReadableAttachmentError,
  normalizeAttachmentType,
  validateAttachmentFile,
} from "@/features/attachments/lib";
import { showWarningToast } from "@/features/common";
import { formatAmount } from "@/features/dashboard/lib/format";
import { shortenWalletAddress } from "@/features/marketplace/lib/wallet";
import { api } from "@repo/convex-client";
import { DetailList } from "@repo/ui/components/highrable/core/detail-list";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { Field } from "@repo/ui/components/highrable/core/field";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { Skeleton, SkeletonGroup } from "@repo/ui/components/highrable/core/skeleton";
import { StatusBadge } from "@repo/ui/components/highrable/core/status-badge";
import { Steps } from "@repo/ui/components/highrable/core/steps";
import { ChoiceCard } from "@repo/ui/components/highrable/forms/choice-card";
import { TextArea, TextInput } from "@repo/ui/components/highrable/forms/text-input";
import { ConfirmDialog } from "@repo/ui/components/highrable/modals/confirm-dialog";
import { Modal } from "@repo/ui/components/highrable/modals/modal";
import { RichTextContent } from "@repo/ui/components/ui-customs/rich-text-content";
import { RichTextEditor } from "@repo/ui/components/ui-customs/rich-text-editor";
import { Button } from "@repo/ui/components/ui/button";
import { Checkbox } from "@repo/ui/components/ui/checkbox";
import { useMutation, useQuery } from "convex/react";
import { Download, FileSignature, FileText, Loader2, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import React from "react";

import type { TAgreementStatus, TAgreementViewerRole } from "./lib/agreement-status";
import type { TAttachmentType } from "@/features/attachments/types";
import type { TConvexDoc, TConvexId } from "@repo/convex-client";
import type { ReactNode } from "react";

import {
  agreementNeedsAction,
  AGREEMENT_STEPS,
  describeRevisions,
  getAgreementButtonLabel,
  getAgreementStatus,
  getAgreementStep,
  getAgreementSummary,
} from "./lib/agreement-status";

type TWalletType = "external_wallet" | "passkey_smart_account";
type TStorageId = string & { __tableName: "_storage" };
type TAgreementType = "client_uploaded" | "highrable_generated";

type TWorkAgreement = TConvexDoc<"workAgreements"> & {
  contentDelta?: string;
  contentHtml?: string;
  contentMarkdown?: string;
  sourceAttachment?: (TConvexDoc<"attachments"> & { url?: string | null }) | null;
};
type TAgreementRichTextInput = {
  delta: string;
  html: string;
  text: string;
};
type TAgreementVersion = Omit<TConvexDoc<"workAgreementVersions">, "_id"> & {
  _id?: TConvexId<"workAgreementVersions"> | null;
  contentDelta?: string;
  contentHtml?: string;
  contentMarkdown?: string;
};
type TAgreementActionAvailability = {
  editable: boolean;
  sendable: boolean;
  cancellable: boolean;
  rejected: boolean;
  accepted: boolean;
  reviewable: boolean;
};
type TAgreementContext = {
  agreement: TWorkAgreement;
  version?: TAgreementVersion | null;
  label: string;
  agreementHash?: string | null;
  versionNumber: number;
  fallback?: string | null;
} | null;

interface IAgreementFreelancerResponsePanelProps {
  agreementId: TConvexId<"workAgreements">;
  walletAddress: string | null | undefined;
  walletType: TWalletType | null | undefined;
  showReviewLink?: boolean;
}

interface IWorkAgreementSetupPanelProps {
  jobId: TConvexId<"jobs">;
  viewerRole: TAgreementViewerRole;
  escrowId?: TConvexId<"escrows">;
}

const AGREEMENT_ACCEPT =
  "application/pdf,text/markdown,text/plain,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const AGREEMENT_TITLE_MAX_LENGTH = 120;
const AGREEMENT_CONTENT_MAX_LENGTH = 30000;
const REJECTION_REASON_MAX_LENGTH = 1000;
const AGREEMENT_TEMPLATE_NOTICE = {
  title: "Workflow Template",
  body: "Highrable-generated terms are a workflow template, not legal advice. Use professional review for regulated, jurisdiction-specific, or high-value work.",
} as const;

function sanitizeAgreementTitleInput(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, AGREEMENT_TITLE_MAX_LENGTH);
}

function sanitizeRejectionReasonInput(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim()
    .slice(0, REJECTION_REASON_MAX_LENGTH);
}

function getReadableError(error: unknown, fallback: string): string {
  return getReadableAttachmentError(error, fallback);
}

function getAgreementActionAvailability(agreement: TWorkAgreement): TAgreementActionAvailability {
  const editable = agreement.status === "draft" || agreement.status === "pending_preview";
  const sendable =
    agreement.status === "draft" ||
    agreement.status === "pending_preview" ||
    agreement.status === "ready_to_send";
  const cancellable =
    agreement.status === "draft" ||
    agreement.status === "pending_preview" ||
    agreement.status === "ready_to_send" ||
    agreement.status === "pending_acceptance" ||
    agreement.status === "accepted";

  return {
    editable,
    sendable,
    cancellable,
    rejected: agreement.status === "rejected",
    accepted: agreement.status === "accepted",
    reviewable: agreement.status === "pending_acceptance" && Boolean(agreement.freelancerWallet),
  };
}

function hasClientAgreementActions(agreement: TWorkAgreement): boolean {
  const availability = getAgreementActionAvailability(agreement);
  return (
    availability.rejected ||
    (availability.editable && agreement.agreementType === "highrable_generated") ||
    availability.sendable ||
    availability.accepted ||
    availability.cancellable ||
    availability.reviewable
  );
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getPlainTextFromMarkdown(markdown: string | undefined): string {
  return (markdown ?? "")
    .replace(/^#{1,3}\s+/gm, "")
    .replace(/^-\s+/gm, "")
    .replace(/\u00a0/g, " ")
    .trim();
}

function getPlainTextFromHtml(html: string | undefined): string {
  if (!html) return "";
  if (typeof window === "undefined") {
    return html
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  const element = document.createElement("div");
  element.innerHTML = html;
  return (element.textContent ?? "").replace(/\s+/g, " ").trim();
}

function getAgreementRichTextValue(agreement: TWorkAgreement): TAgreementRichTextInput | undefined {
  if (agreement.contentDelta && agreement.contentHtml) {
    return {
      delta: agreement.contentDelta,
      html: agreement.contentHtml,
      text:
        getPlainTextFromMarkdown(agreement.contentMarkdown) ||
        getPlainTextFromHtml(agreement.contentHtml),
    };
  }

  if (!agreement.contentMarkdown) {
    return undefined;
  }

  const ops: Array<{ insert: string; attributes?: Record<string, unknown> }> = [];
  const htmlParts: string[] = [];
  let activeList = false;

  const closeList = () => {
    if (activeList) {
      htmlParts.push("</ul>");
      activeList = false;
    }
  };

  for (const rawLine of agreement.contentMarkdown.replace(/\r\n?/g, "\n").split("\n")) {
    const line = rawLine.trim();
    if (!line) {
      closeList();
      ops.push({ insert: "\n" });
      continue;
    }

    if (line.startsWith("# ")) {
      closeList();
      const text = line.slice(2).trim();
      ops.push({ insert: text }, { insert: "\n", attributes: { header: 1 } });
      htmlParts.push(`<h1>${escapeHtml(text)}</h1>`);
      continue;
    }

    if (line.startsWith("## ")) {
      closeList();
      const text = line.slice(3).trim();
      ops.push({ insert: text }, { insert: "\n", attributes: { header: 2 } });
      htmlParts.push(`<h2>${escapeHtml(text)}</h2>`);
      continue;
    }

    if (line.startsWith("### ")) {
      closeList();
      const text = line.slice(4).trim();
      ops.push({ insert: text, attributes: { bold: true } }, { insert: "\n" });
      htmlParts.push(`<p><strong>${escapeHtml(text)}</strong></p>`);
      continue;
    }

    if (line.startsWith("- ")) {
      const text = line.slice(2).trim();
      if (!activeList) {
        activeList = true;
        htmlParts.push("<ul>");
      }
      ops.push({ insert: text }, { insert: "\n", attributes: { list: "bullet" } });
      htmlParts.push(`<li>${escapeHtml(text)}</li>`);
      continue;
    }

    closeList();
    ops.push({ insert: line }, { insert: "\n" });
    htmlParts.push(`<p>${escapeHtml(line)}</p>`);
  }

  closeList();

  return {
    delta: JSON.stringify({ ops }),
    html: htmlParts.join(""),
    text: getPlainTextFromMarkdown(agreement.contentMarkdown),
  };
}

export function AgreementStatusBadge({ status }: { status?: TAgreementStatus }) {
  const { label, tone } = getAgreementStatus(status);
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}

export function AgreementSourceBadge({ type }: { type?: TAgreementType }) {
  const label =
    type === "client_uploaded"
      ? "Uploaded by Client"
      : type === "highrable_generated"
        ? "Highrable Template"
        : "No Agreement";
  return <span className="text-caption text-ink-2">{label}</span>;
}

export function AgreementLegalDisclaimer() {
  return <p className="m-0 text-caption text-ink-2">{AGREEMENT_TEMPLATE_NOTICE.body}</p>;
}

/** Shows a wallet's profile name, or the short wallet address when there is none. */
function PartyName({ wallet }: { wallet?: string | null }) {
  const user = useQuery(
    api.users.queries.getUserByWallet,
    wallet ? { walletAddress: wallet } : "skip",
  );
  if (!wallet) return <span className="text-ink-2">Not chosen yet</span>;
  return <>{user?.name?.trim() || shortenWalletAddress(wallet)}</>;
}

function AgreementTypeSelector({
  value,
  onChange,
  disabled,
}: {
  value: TAgreementType;
  onChange: (value: TAgreementType) => void;
  disabled?: boolean;
}) {
  return (
    <ChoiceCard
      name="agreement-type"
      legend="How do you want to set the terms?"
      value={value}
      onChange={onChange}
      className="sm:grid-cols-2"
      options={[
        {
          value: "highrable_generated",
          title: "Use the Highrable Template",
          description:
            "We fill in the job, payment and deadlines for you. You can edit the text before sending.",
          disabled,
        },
        {
          value: "client_uploaded",
          title: "Upload Your Own",
          description: "Use your own PDF, Word, Markdown or text file.",
          disabled,
        },
      ]}
    />
  );
}

function ClientUploadedAgreementPicker({
  disabled,
  onUploaded,
}: {
  disabled?: boolean;
  onUploaded: (attachmentId: TConvexId<"attachments">) => void;
}) {
  const walletIdentity = useHighrableWalletIdentity();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const generateUploadUrl = useMutation(api.attachments.generateUploadUrl);
  const saveUploadedAttachment = useMutation(api.attachments.saveUploadedAttachment);
  const [selectedFile, setSelectedFile] = useState<{
    id: string;
    name: string;
    type: TAttachmentType;
    size: number;
    mimeType?: string;
    status: "uploading" | "ready" | "failed";
    error?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File) => {
    if (!walletIdentity.walletAddress) {
      const nextWarning = "Connect your wallet first.";
      setError(nextWarning);
      showWarningToast(nextWarning);
      return;
    }
    const validationError = validateAttachmentFile(file);
    const type = normalizeAttachmentType(file);
    if (!["pdf", "document", "markdown", "file"].includes(type)) {
      const nextWarning = "Choose a PDF, Word, Markdown or text file.";
      setError(nextWarning);
      showWarningToast(nextWarning);
      return;
    }
    setSelectedFile({
      id: `${Date.now()}`,
      name: file.name,
      type,
      size: file.size,
      ...(file.type ? { mimeType: file.type } : {}),
      status: validationError ? "failed" : "uploading",
      ...(validationError ? { error: validationError } : {}),
    });
    if (validationError) {
      setError(validationError);
      showWarningToast(validationError);
      return;
    }

    try {
      const postUrl = await generateUploadUrl({
        walletAddress: walletIdentity.walletAddress,
        ...(walletIdentity.walletType ? { walletType: walletIdentity.walletType } : {}),
        name: file.name,
        size: file.size,
        ...(file.type ? { mimeType: file.type } : {}),
        type,
      });
      const result = await fetch(postUrl, {
        method: "POST",
        headers: file.type ? { "Content-Type": file.type } : undefined,
        body: file,
      });
      if (!result.ok) {
        throw new Error("Upload failed.");
      }
      const { storageId } = (await result.json()) as { storageId: TStorageId };
      const attachmentId = await saveUploadedAttachment({
        storageId,
        uploadedByWallet: walletIdentity.walletAddress,
        ...(walletIdentity.walletType ? { uploadedByWalletType: walletIdentity.walletType } : {}),
        ownerRole: "client",
        parentType: "unknown",
        visibility: "private",
        name: file.name,
        size: file.size,
        ...(file.type ? { mimeType: file.type } : {}),
        type,
      });
      setSelectedFile((current) =>
        current ? { ...current, id: attachmentId, status: "ready", error: undefined } : current,
      );
      onUploaded(attachmentId);
      setError(null);
    } catch (uploadError) {
      const message = getReadableError(uploadError, "The file didn't upload. Try again.");
      setSelectedFile((current) =>
        current ? { ...current, status: "failed", error: message } : current,
      );
      setError(message);
    }
  };

  return (
    <div className="grid gap-3">
      <input
        ref={inputRef}
        type="file"
        aria-label="Agreement file"
        accept={AGREEMENT_ACCEPT}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
          event.currentTarget.value = "";
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={disabled || !walletIdentity.walletAddress}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="mr-1 h-4 w-4" aria-hidden="true" />
          {selectedFile ? "Choose a Different File" : "Choose File"}
        </Button>
        {!selectedFile ? (
          <span className="text-caption text-ink-2">PDF, Word, Markdown or text.</span>
        ) : null}
      </div>

      {selectedFile ? (
        <div className="overflow-hidden rounded-hr-md border border-line">
          <AttachmentPreviewCard attachment={selectedFile} readOnly />
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="m-0 text-body-sm text-danger-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** The agreement text, shown as a page of paper. */
function AgreementMarkdownPreview({ markdown }: { markdown?: string }) {
  if (!markdown) {
    return (
      <p className="m-0 rounded-hr-md border border-dashed border-line p-4 text-body-sm text-ink-2">
        The agreement text couldn't be shown. Reload the page to try again.
      </p>
    );
  }

  return (
    <div className="max-h-[28rem] space-y-2 overflow-auto rounded-hr-md border border-line bg-white p-5 text-body-sm leading-relaxed text-[#1f1f1f]">
      {markdown.split("\n").map((line, index) => {
        const key = `${index}-${line.slice(0, 12)}`;
        if (line.startsWith("# ")) {
          return (
            <h2 key={key} className="pt-2 text-lg font-semibold">
              {line.replace(/^# /, "")}
            </h2>
          );
        }
        if (line.startsWith("## ")) {
          return (
            <h3 key={key} className="pt-4 text-base font-semibold">
              {line.replace(/^## /, "")}
            </h3>
          );
        }
        if (line.startsWith("### ")) {
          return (
            <h4 key={key} className="pt-3 font-semibold">
              {line.replace(/^### /, "")}
            </h4>
          );
        }
        if (line.startsWith("- ")) {
          return (
            <p key={key} className="pl-4 -indent-3">
              <span aria-hidden="true">•</span> {line.slice(2)}
            </p>
          );
        }
        return line.trim() ? <p key={key}>{line}</p> : <div key={key} className="h-2" />;
      })}
    </div>
  );
}

function AgreementRichTextPreview({ agreement }: { agreement: TWorkAgreement }) {
  if (agreement.contentHtml?.trim()) {
    return (
      <div className="max-h-[28rem] overflow-auto rounded-hr-md border border-line bg-white p-5">
        <RichTextContent
          html={agreement.contentHtml}
          fallbackText={getPlainTextFromMarkdown(agreement.contentMarkdown)}
          emptyLabel="The agreement text couldn't be shown. Reload the page to try again."
          className="text-[#1f1f1f]"
        />
      </div>
    );
  }

  return <AgreementMarkdownPreview markdown={agreement.contentMarkdown} />;
}

/** Payment, people, deadline and revisions: the terms everything else relies on. */
function AgreementKeyTerms({
  agreement,
  extra = [],
}: {
  agreement: TWorkAgreement;
  extra?: readonly { label: string; value: ReactNode }[];
}) {
  return (
    <DetailList
      items={[
        {
          label: "Payment",
          value: `${formatAmount(agreement.paymentAmount)} ${agreement.paymentAssetSymbol}`,
        },
        { label: "Client", value: <PartyName wallet={agreement.clientWallet} /> },
        { label: "Freelancer", value: <PartyName wallet={agreement.freelancerWallet} /> },
        {
          label: "Deadline",
          value: agreement.deadlineAt
            ? new Date(agreement.deadlineAt).toLocaleString()
            : "Each milestone has its own deadline, if set.",
        },
        {
          label: "Changes",
          value: describeRevisions(agreement.revisionPolicy, agreement.revisionLimit),
        },
        ...(agreement.acceptedByFreelancerAt
          ? [
              {
                label: "Accepted",
                value: new Date(agreement.acceptedByFreelancerAt).toLocaleString(),
              },
            ]
          : []),
        ...extra,
      ]}
    />
  );
}

/** The text of the agreement: an uploaded file, or the generated template. */
function AgreementTermsBody({ agreement }: { agreement: TWorkAgreement }) {
  if (agreement.agreementType === "client_uploaded") {
    return (
      <div className="grid gap-3">
        <p className="m-0 text-body-sm text-ink-2">
          The client uploaded this file and is responsible for what it says. Highrable keeps it with
          the work record but doesn't review it or give legal advice.
        </p>
        {agreement.sourceAttachment ? (
          <div className="overflow-hidden rounded-hr-md border border-line">
            <AttachmentPreviewCard attachment={agreement.sourceAttachment} readOnly />
          </div>
        ) : (
          <p className="m-0 text-body-sm text-ink-2">The uploaded file isn't available.</p>
        )}
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      <AgreementLegalDisclaimer />
      <AgreementRichTextPreview agreement={agreement} />
    </div>
  );
}

export function AgreementReferenceCard({
  context,
  emptyMessage = "No agreement version was attached to this record.",
}: {
  readonly context: TAgreementContext | undefined;
  readonly emptyMessage?: string;
}) {
  if (context === undefined) {
    return (
      <section className="rounded-hr-lg border border-line bg-surface p-4">
        <SkeletonGroup label="Loading agreement">
          <Skeleton variant="title" width="40%" />
          <Skeleton />
          <Skeleton width="70%" />
        </SkeletonGroup>
      </section>
    );
  }
  if (!context) {
    return (
      <section className="rounded-hr-lg border border-dashed border-line bg-surface p-4">
        <h3 className="m-0 text-card-title text-ink">Agreement</h3>
        <p className="mt-1 mb-0 text-body-sm text-ink-2">{emptyMessage}</p>
      </section>
    );
  }

  const agreement = context.agreement;
  const version = context.version;
  const revisionPolicy = version?.revisionPolicy ?? agreement.revisionPolicy;
  const revisionLimit = version?.revisionLimit ?? agreement.revisionLimit;
  const deadlineAt = version?.deadlineAt ?? agreement.deadlineAt;
  return (
    <section className="grid gap-4 rounded-hr-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="m-0 text-card-title text-ink">{context.label}</h3>
          <p className="mt-1 mb-0 text-body-sm text-ink-2">
            The agreed payment, deadline and change terms linked to this record.
          </p>
        </div>
        <AgreementStatusBadge status={version?.status ?? agreement.status} />
      </div>
      <DetailList
        items={[
          {
            label: "Payment",
            value: `${formatAmount(version?.paymentAmount ?? agreement.paymentAmount)} ${
              version?.paymentAssetSymbol ?? agreement.paymentAssetSymbol
            }`,
          },
          { label: "Changes", value: describeRevisions(revisionPolicy, revisionLimit) },
          {
            label: "Deadline",
            value: deadlineAt
              ? new Date(deadlineAt).toLocaleString()
              : "Each milestone has its own deadline, if set.",
          },
        ]}
      />
      <p className="m-0 text-caption text-ink-2">
        Version {context.versionNumber} of the agreement is the one Highrable uses for payment,
        changes, deadlines and access to protected work.
      </p>
      {context.fallback ? <Notice tone="warning">{context.fallback}</Notice> : null}
    </section>
  );
}

export function AgreementAmendmentBanner({
  agreementId: _agreementId,
}: {
  readonly agreementId?: TConvexId<"workAgreements">;
}) {
  return (
    <p className="m-0 text-body-sm text-ink-2">
      Locked terms stay fixed for the payment hold and any dispute. Changing them later will need
      both sides to approve a new version.
    </p>
  );
}

export function AgreementVersionCard({ version }: { readonly version: TAgreementVersion }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <p className="m-0 text-body-sm font-semibold text-ink">Version {version.versionNumber}</p>
        <p className="m-0 text-caption text-ink-2">
          Created {new Date(version.createdAt).toLocaleString()}
        </p>
        <p className="m-0 font-mono text-caption break-all text-ink-3">
          {version.agreementHash
            ? `Fingerprint ${version.agreementHash.slice(0, 12)}…`
            : "No fingerprint yet"}
        </p>
      </div>
      <AgreementStatusBadge status={version.status} />
    </li>
  );
}

export function AgreementVersionTimeline({
  agreementId,
}: {
  readonly agreementId: TConvexId<"workAgreements">;
}) {
  const walletIdentity = useHighrableWalletIdentity();
  const versions = useQuery(
    api.work_agreements.getAgreementVersions,
    walletIdentity.walletAddress
      ? { agreementId, viewerWallet: walletIdentity.walletAddress }
      : "skip",
  ) as TAgreementVersion[] | undefined;

  if (!walletIdentity.walletAddress || !versions || versions.length === 0) return null;
  return (
    <section className="grid gap-2">
      <h4 className="m-0 text-label text-ink">Versions</h4>
      <ol className="m-0 divide-y divide-line rounded-hr-md border border-line p-0">
        {versions.map((version) => (
          <AgreementVersionCard
            key={version._id ?? `${version.agreementId}-${version.versionNumber}`}
            version={version}
          />
        ))}
      </ol>
    </section>
  );
}

function toSentenceLabel(type: string): string {
  const words = type.replace(/_/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function AgreementAuditTimeline({
  agreementId,
}: {
  readonly agreementId: TConvexId<"workAgreements">;
}) {
  const walletIdentity = useHighrableWalletIdentity();
  const events = useQuery(
    api.work_agreements.getAgreementAuditTimeline,
    walletIdentity.walletAddress
      ? { agreementId, viewerWallet: walletIdentity.walletAddress }
      : "skip",
  );

  if (!walletIdentity.walletAddress || !events || events.length === 0) return null;
  return (
    <section className="grid gap-2">
      <h4 className="m-0 text-label text-ink">Activity</h4>
      <ol className="m-0 divide-y divide-line rounded-hr-md border border-line p-0">
        {events.map((event) => (
          <li
            key={event._id}
            className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-3"
          >
            <div className="min-w-0">
              <p className="m-0 text-body-sm text-ink">{event.message}</p>
              <p className="m-0 text-caption text-ink-2">
                {toSentenceLabel(event.type)}
                {event.newVersion ? `, version ${event.newVersion}` : ""}
              </p>
            </div>
            <span className="shrink-0 text-caption text-ink-3">
              {new Date(event.createdAt).toLocaleString()}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Version history, activity and export, folded away under one heading. */
function AgreementHistory({ agreement }: { agreement: TWorkAgreement }) {
  return (
    <details className="group rounded-hr-md border border-line bg-surface">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
        <span className="text-label text-ink">History and Export</span>
        <span className="text-caption text-ink-2 group-open:hidden">Show</span>
        <span className="hidden text-caption text-ink-2 group-open:inline">Hide</span>
      </summary>
      <div className="grid gap-4 border-t border-line p-4">
        <AgreementAmendmentBanner agreementId={agreement._id} />
        {agreement.agreementHash ? (
          <p className="m-0 text-caption text-ink-2">
            Agreement fingerprint (SHA-256):{" "}
            <span className="font-mono break-all text-ink">{agreement.agreementHash}</span>
          </p>
        ) : null}
        <div>
          <AgreementExportButton agreement={agreement} />
        </div>
        <AgreementVersionTimeline agreementId={agreement._id} />
        <AgreementAuditTimeline agreementId={agreement._id} />
      </div>
    </details>
  );
}

export function AgreementExportButton({ agreement }: { readonly agreement: TWorkAgreement }) {
  const walletIdentity = useHighrableWalletIdentity();
  const recordExported = useMutation(api.work_agreements.recordAgreementExported);
  const canExport = agreement.status === "accepted" || agreement.status === "locked";

  const exportMarkdown = async () => {
    if (!walletIdentity.walletAddress || !walletIdentity.walletType || !canExport) return;
    await recordExported({
      agreementId: agreement._id,
      walletAddress: walletIdentity.walletAddress,
      walletType: walletIdentity.walletType,
    });
    const metadata = [
      `# ${agreement.title}`,
      "",
      `Agreement version: ${agreement.version}`,
      `Agreement hash: ${agreement.agreementHash ?? "Not generated"}`,
      `Client wallet: ${agreement.clientWallet}`,
      `Client wallet type: ${agreement.clientWalletType}`,
      `Freelancer wallet: ${agreement.freelancerWallet ?? "Not selected"}`,
      `Freelancer wallet type: ${agreement.freelancerWalletType ?? "Not recorded"}`,
      `Accepted at: ${
        agreement.acceptedByFreelancerAt
          ? new Date(agreement.acceptedByFreelancerAt).toISOString()
          : "Not accepted"
      }`,
      `Locked at: ${agreement.lockedAt ? new Date(agreement.lockedAt).toISOString() : "Not locked"}`,
      "",
      "## Disclaimer",
      "Highrable provides this as a workflow template, not legal advice.",
      "",
    ];
    const exportBody = agreement.contentHtml
      ? [
          "<!doctype html>",
          '<html lang="en">',
          "<head>",
          '<meta charset="utf-8" />',
          `<title>${escapeHtml(agreement.title)}</title>`,
          "</head>",
          "<body>",
          `<pre>${escapeHtml(metadata.join("\n"))}</pre>`,
          agreement.contentHtml,
          "</body>",
          "</html>",
        ].join("\n")
      : [
          ...metadata,
          agreement.contentMarkdown ??
            "Client-uploaded agreement content is stored as an attachment.",
        ].join("\n");
    const blob = new Blob([exportBody], {
      type: agreement.contentHtml ? "text/html;charset=utf-8" : "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${agreement.agreementNumber}-v${agreement.version}.${
      agreement.contentHtml ? "html" : "md"
    }`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (!canExport) return null;
  return (
    <Button type="button" variant="outline" onClick={() => void exportMarkdown()}>
      <Download className="mr-1 h-4 w-4" aria-hidden="true" />
      Download Agreement
    </Button>
  );
}

type TConfirmKind = "regenerate" | "lock" | "cancel" | "abandon";

/** The client's buttons. Anything that can't be undone asks first. */
function AgreementActions({
  agreement,
  disabled,
  pending,
  canRevise = true,
  onRegenerate,
  onSend,
  onLock,
  onCancel,
  onRevise,
  onAbandon,
}: {
  agreement: TWorkAgreement;
  disabled?: boolean;
  pending?: boolean;
  canRevise?: boolean;
  onRegenerate: () => Promise<void>;
  onSend: () => Promise<void>;
  onLock: () => Promise<void>;
  onCancel: () => Promise<void>;
  onRevise: () => Promise<void>;
  onAbandon: () => Promise<void>;
}) {
  const availability = getAgreementActionAvailability(agreement);
  const [confirm, setConfirm] = useState<TConfirmKind | null>(null);
  const runConfirmed = (action: () => Promise<void>) => {
    void action().finally(() => setConfirm(null));
  };

  const confirmCopy: Record<
    TConfirmKind,
    {
      title: string;
      description: string;
      confirmLabel: string;
      pendingLabel: string;
      tone: "primary" | "danger";
      run: () => Promise<void>;
    }
  > = {
    regenerate: {
      title: "Rebuild the Terms?",
      description:
        "This replaces the text with a fresh template from the current job details. Any edits you made will be lost.",
      confirmLabel: "Rebuild Terms",
      pendingLabel: "Rebuilding…",
      tone: "primary",
      run: onRegenerate,
    },
    lock: {
      title: "Lock These Terms?",
      description: "Once locked, the terms can't change.",
      confirmLabel: "Lock Terms",
      pendingLabel: "Locking…",
      tone: "primary",
      run: onLock,
    },
    cancel: {
      title: "Cancel This Agreement?",
      description:
        agreement.status === "pending_acceptance" || agreement.status === "accepted"
          ? "The freelancer can no longer accept or rely on these terms. This can't be undone."
          : "This draft will be cancelled. This can't be undone.",
      confirmLabel: "Cancel Agreement",
      pendingLabel: "Cancelling…",
      tone: "danger",
      run: onCancel,
    },
    abandon: {
      title: "Choose Another Freelancer?",
      description: "This cancels the agreement so you can hire someone else. This can't be undone.",
      confirmLabel: "Choose Another Freelancer",
      pendingLabel: "Cancelling…",
      tone: "danger",
      run: onAbandon,
    },
  };
  const active = confirm ? confirmCopy[confirm] : null;

  return (
    <>
      <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:justify-end">
        {availability.cancellable ? (
          <Button
            type="button"
            variant="ghost"
            disabled={disabled}
            onClick={() => setConfirm("cancel")}
          >
            Cancel Agreement
          </Button>
        ) : null}
        {availability.rejected ? (
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            onClick={() => setConfirm("abandon")}
          >
            Choose Another Freelancer
          </Button>
        ) : null}
        {availability.editable && agreement.agreementType === "highrable_generated" ? (
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            onClick={() => setConfirm("regenerate")}
          >
            Rebuild Terms
          </Button>
        ) : null}
        {availability.reviewable ? (
          <Button asChild type="button" variant="outline">
            <Link href={`/work-agreements/${agreement._id}/review`}>Open Review Page</Link>
          </Button>
        ) : null}
        {availability.accepted ? (
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            onClick={() => setConfirm("lock")}
          >
            Lock Terms
          </Button>
        ) : null}
        {availability.rejected ? (
          <Button
            type="button"
            variant="primary"
            disabled={disabled || !canRevise}
            onClick={() => void onRevise()}
          >
            {pending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Revise Terms
          </Button>
        ) : null}
        {availability.sendable ? (
          <Button type="button" variant="primary" disabled={disabled} onClick={() => void onSend()}>
            {pending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            {pending ? "Sending…" : "Send to Freelancer"}
          </Button>
        ) : null}
      </div>

      {active ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open && !pending) setConfirm(null);
          }}
          title={active.title}
          description={active.description}
          confirmLabel={active.confirmLabel}
          cancelLabel="Go Back"
          tone={active.tone}
          pending={pending}
          pendingLabel={active.pendingLabel}
          onConfirm={() => runConfirmed(active.run)}
        />
      ) : null}
    </>
  );
}

function AgreementFreelancerResponsePanel({
  agreementId,
  walletAddress,
  walletType,
  showReviewLink = false,
}: IAgreementFreelancerResponsePanelProps) {
  const acceptAgreement = useMutation(api.work_agreements.acceptWorkAgreement);
  const rejectAgreement = useMutation(api.work_agreements.rejectWorkAgreement);
  const [accepted, setAccepted] = useState(false);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDeclineOpen, setIsDeclineOpen] = useState(false);

  const run = async (action: "accept" | "reject") => {
    if (!walletAddress || !walletType) {
      const nextWarning = "Connect your wallet first.";
      setError(nextWarning);
      showWarningToast(nextWarning);
      return;
    }
    if (action === "accept" && !accepted) {
      const nextWarning = "Tick the box to confirm you've read the terms.";
      setError(nextWarning);
      showWarningToast(nextWarning);
      return;
    }
    setIsSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      if (action === "accept") {
        await acceptAgreement({ agreementId, walletAddress, walletType });
        setMessage("You accepted the agreement.");
      } else {
        const rejectionReason = sanitizeRejectionReasonInput(reason);
        await rejectAgreement({
          agreementId,
          walletAddress,
          walletType,
          ...(rejectionReason ? { rejectionReason } : {}),
        });
        setMessage("You declined the agreement.");
      }
    } catch (actionError) {
      setError(getReadableError(actionError, "That didn't work. Try again."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid gap-4">
      <label
        htmlFor="accept-work-agreement"
        className="flex cursor-pointer gap-3 rounded-hr-md border border-line bg-surface p-4 text-body-sm text-ink"
      >
        <Checkbox
          id="accept-work-agreement"
          checked={accepted}
          onCheckedChange={(value) => setAccepted(value === true)}
          className="mt-0.5"
        />
        <span>
          I have reviewed the work agreement and accept the scope, payment terms, deadlines,
          revision policy, cancellation rules, dispute process, and Highrable workflow terms.
        </span>
      </label>

      {error ? <Notice tone="danger">{error}</Notice> : null}
      {message ? <Notice tone="success">{message}</Notice> : null}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
        {showReviewLink ? (
          <Button asChild type="button" variant="ghost">
            <Link href={`/work-agreements/${agreementId}/review`}>Open Full Page</Link>
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting}
          onClick={() => setIsDeclineOpen(true)}
        >
          Decline
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={isSubmitting || !accepted}
          onClick={() => void run("accept")}
        >
          {isSubmitting && !isDeclineOpen ? (
            <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />
          ) : null}
          {isSubmitting && !isDeclineOpen ? "Accepting…" : "Accept Agreement"}
        </Button>
      </div>

      <ConfirmDialog
        open={isDeclineOpen}
        onOpenChange={(open) => {
          if (!isSubmitting) setIsDeclineOpen(open);
        }}
        title="Decline This Agreement?"
        description="The client sees your reason and can send revised terms or choose another freelancer."
        confirmLabel="Decline Agreement"
        cancelLabel="Go Back"
        tone="danger"
        pending={isSubmitting}
        pendingLabel="Declining…"
        onConfirm={() => void run("reject").finally(() => setIsDeclineOpen(false))}
      >
        <Field label="Reason" optional hint="What would you like the client to change?">
          <TextArea
            value={reason}
            onChange={(event) =>
              setReason(event.target.value.slice(0, REJECTION_REASON_MAX_LENGTH))
            }
            maxLength={REJECTION_REASON_MAX_LENGTH}
            rows={4}
          />
        </Field>
      </ConfirmDialog>
    </div>
  );
}

export function FreelancerAgreementReview({
  agreementId,
}: {
  agreementId: TConvexId<"workAgreements">;
}) {
  const walletIdentity = useHighrableWalletIdentity();
  const agreement = useQuery(
    api.work_agreements.getAgreementForReview,
    walletIdentity.walletAddress
      ? { agreementId, viewerWallet: walletIdentity.walletAddress }
      : "skip",
  ) as TWorkAgreement | null | undefined;
  const recordViewed = useMutation(api.work_agreements.recordAgreementViewed);

  const walletAddress = walletIdentity.walletAddress;
  const walletType = walletIdentity.walletType as TWalletType | null;

  if (!walletAddress) {
    return (
      <EmptyState
        size="page"
        icon={FileSignature}
        title="Connect Your Wallet"
        description="Connect the wallet of the hired freelancer or the client to see this agreement."
      />
    );
  }

  if (agreement === undefined) {
    return (
      <SkeletonGroup label="Loading agreement" className="grid gap-4">
        <Skeleton variant="title" width="50%" />
        <Skeleton width="30%" />
        <Skeleton variant="media" height={240} />
      </SkeletonGroup>
    );
  }
  if (!agreement) {
    return (
      <EmptyState
        size="page"
        icon={FileSignature}
        title="Agreement Not Found"
        description="It may have been replaced by a newer version, or this wallet can't view it."
        action={
          <Button asChild variant="outline">
            <Link href="/dashboard">Go to Dashboard</Link>
          </Button>
        }
      />
    );
  }

  const viewOnce = () => {
    if (!walletAddress || !walletType) return;
    void recordViewed({ agreementId, walletAddress, walletType });
  };

  const step = getAgreementStep(agreement.status);
  return (
    <section className="grid gap-6" onMouseEnter={viewOnce}>
      <header className="grid gap-2 border-b border-line pb-5">
        <p className="m-0 text-caption text-ink-2">Work Agreement</p>
        <h1 className="m-0 text-page-title text-ink">{agreement.title}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <AgreementStatusBadge status={agreement.status} />
          <AgreementSourceBadge type={agreement.agreementType} />
          <span className="text-caption text-ink-2">Version {agreement.version}</span>
        </div>
      </header>

      {step ? <Steps steps={AGREEMENT_STEPS} current={step} /> : null}

      <AgreementKeyTerms
        agreement={agreement}
        extra={[
          {
            label: "Cancellation",
            value:
              "Follows Highrable's rules, based on whether the payment is funded, whether the work is overdue, and any dispute outcome.",
          },
          {
            label: "Disputes",
            value:
              "Evidence can include submitted work, change requests, deadlines, chat and files. Previews sent before payment may be protected, and each view is logged.",
          },
        ]}
      />

      <section className="grid gap-3">
        <h2 className="m-0 text-section-title text-ink">Terms</h2>
        <AgreementTermsBody agreement={agreement} />
      </section>

      {agreement.status === "pending_acceptance" ? (
        <section className="grid gap-3">
          <h2 className="m-0 text-section-title text-ink">Your Answer</h2>
          <AgreementFreelancerResponsePanel
            agreementId={agreement._id}
            walletAddress={walletAddress}
            walletType={walletType}
          />
        </section>
      ) : null}

      <AgreementHistory agreement={agreement} />
    </section>
  );
}

export function WorkAgreementSetupPanel({ jobId, viewerRole }: IWorkAgreementSetupPanelProps) {
  const walletIdentity = useHighrableWalletIdentity();
  const agreement = useQuery(
    api.work_agreements.getWorkAgreementByJob,
    walletIdentity.walletAddress ? { jobId, viewerWallet: walletIdentity.walletAddress } : "skip",
  ) as TWorkAgreement | null | undefined;
  const generateAgreement = useMutation(api.work_agreements.generateHighrableWorkAgreement);
  const createUploadedAgreement = useMutation(api.work_agreements.createClientUploadedAgreement);
  const regenerateAgreement = useMutation(api.work_agreements.regenerateHighrableWorkAgreement);
  const updateAgreementDraft = useMutation(api.work_agreements.updateWorkAgreementDraft);
  const sendAgreement = useMutation(api.work_agreements.sendAgreementForAcceptance);
  const lockAgreement = useMutation(api.work_agreements.lockWorkAgreement);
  const cancelDraft = useMutation(api.work_agreements.cancelWorkAgreementDraft);
  const cancelPending = useMutation(api.work_agreements.cancelPendingAgreement);
  const reviseRejectedAgreement = useMutation(api.work_agreements.reviseRejectedAgreement);
  const abandonRejectedAgreement = useMutation(api.work_agreements.abandonRejectedAgreement);

  const [agreementType, setAgreementType] = useState<TAgreementType>("highrable_generated");
  const [uploadedAttachmentId, setUploadedAttachmentId] = useState<TConvexId<"attachments"> | null>(
    null,
  );
  const [revisedAttachmentId, setRevisedAttachmentId] = useState<TConvexId<"attachments"> | null>(
    null,
  );
  const [title, setTitle] = useState("");
  const [isEditingAgreementContent, setIsEditingAgreementContent] = useState(false);
  const [agreementContentDraft, setAgreementContentDraft] = useState<
    TAgreementRichTextInput | undefined
  >(undefined);
  const [isAgreementWorkspaceOpen, setIsAgreementWorkspaceOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const walletAddress = walletIdentity.walletAddress;
  const walletType = walletIdentity.walletType as TWalletType | null;
  const isClientViewer = viewerRole === "client";
  const isFreelancerViewer = viewerRole === "freelancer";
  const canSubmit = Boolean(isClientViewer && walletAddress && walletType);

  useEffect(() => {
    setRevisedAttachmentId(null);
  }, [agreement?._id, agreement?.status]);

  useEffect(() => {
    setIsEditingAgreementContent(false);
    setAgreementContentDraft(agreement ? getAgreementRichTextValue(agreement) : undefined);
  }, [agreement?._id, agreement?.contentDelta, agreement?.contentHtml, agreement?.contentMarkdown]);

  const createAgreement = async () => {
    if (!walletAddress || !walletType) {
      const nextWarning = "Connect your wallet first.";
      setError(nextWarning);
      showWarningToast(nextWarning);
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      const sanitizedTitle = sanitizeAgreementTitleInput(title);
      if (agreementType === "client_uploaded") {
        if (!uploadedAttachmentId) {
          throw new Error("Choose a PDF, Word, Markdown or text file.");
        }
        await createUploadedAgreement({
          jobId,
          walletAddress,
          walletType,
          sourceAttachmentId: uploadedAttachmentId,
          ...(sanitizedTitle ? { title: sanitizedTitle } : {}),
        });
      } else {
        await generateAgreement({
          jobId,
          walletAddress,
          walletType,
          ...(sanitizedTitle ? { title: sanitizedTitle } : {}),
        });
      }
    } catch (createError) {
      setError(getReadableError(createError, "The agreement couldn't be created. Try again."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const runAgreementAction = async (action: () => Promise<unknown>, fallback: string) => {
    if (!walletAddress || !walletType || !agreement) {
      const nextWarning = "Connect your wallet first.";
      setError(nextWarning);
      showWarningToast(nextWarning);
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      await action();
    } catch (actionError) {
      setError(getReadableError(actionError, fallback));
    } finally {
      setIsSubmitting(false);
    }
  };

  const beginAgreementContentEdit = () => {
    if (!agreement || !isClientViewer) return;
    setAgreementContentDraft(getAgreementRichTextValue(agreement));
    setIsEditingAgreementContent(true);
    setError(null);
  };

  const cancelAgreementContentEdit = () => {
    if (!agreement) return;
    setAgreementContentDraft(getAgreementRichTextValue(agreement));
    setIsEditingAgreementContent(false);
    setError(null);
  };

  const saveAgreementContent = async () => {
    if (!walletAddress || !walletType || !agreement || !isClientViewer) {
      const nextWarning = "Connect your wallet first.";
      setError(nextWarning);
      showWarningToast(nextWarning);
      return;
    }
    if (!agreementContentDraft) {
      const nextWarning = "The agreement text can't be empty.";
      setError(nextWarning);
      showWarningToast(nextWarning);
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await updateAgreementDraft({
        agreementId: agreement._id,
        walletAddress,
        title: agreement.title,
        content: agreementContentDraft,
      });
      setIsEditingAgreementContent(false);
    } catch (saveError) {
      setError(getReadableError(saveError, "Your changes couldn't be saved. Try again."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const canEditGeneratedAgreement =
    agreement?.agreementType === "highrable_generated" &&
    isClientViewer &&
    (agreement.status === "draft" ||
      agreement.status === "pending_preview" ||
      agreement.status === "ready_to_send");

  const clientActions =
    agreement && isClientViewer && hasClientAgreementActions(agreement) ? (
      <AgreementActions
        agreement={agreement}
        disabled={isSubmitting || isEditingAgreementContent}
        pending={isSubmitting}
        canRevise={agreement.agreementType !== "client_uploaded" || Boolean(revisedAttachmentId)}
        onRegenerate={() =>
          runAgreementAction(
            () =>
              regenerateAgreement({
                agreementId: agreement._id,
                walletAddress: walletAddress!,
                walletType: walletType!,
              }),
            "The terms couldn't be rebuilt. Try again.",
          )
        }
        onSend={() =>
          runAgreementAction(
            () =>
              sendAgreement({
                agreementId: agreement._id,
                walletAddress: walletAddress!,
                walletType: walletType!,
              }),
            "The agreement couldn't be sent. Try again.",
          )
        }
        onLock={() =>
          runAgreementAction(
            () =>
              lockAgreement({
                agreementId: agreement._id,
                walletAddress: walletAddress!,
                walletType: walletType!,
                lockedBy: "client",
                lockReason: "manual_lock",
              }),
            "The terms couldn't be locked. Try again.",
          )
        }
        onCancel={() =>
          runAgreementAction(() => {
            const args = {
              agreementId: agreement._id,
              walletAddress: walletAddress!,
              walletType: walletType!,
            };
            return agreement.status === "draft" || agreement.status === "pending_preview"
              ? cancelDraft(args)
              : cancelPending(args);
          }, "The agreement couldn't be cancelled. Try again.")
        }
        onRevise={() =>
          runAgreementAction(() => {
            if (agreement.agreementType === "client_uploaded" && !revisedAttachmentId) {
              throw new Error("Upload a revised agreement file first.");
            }
            return reviseRejectedAgreement({
              agreementId: agreement._id,
              walletAddress: walletAddress!,
              walletType: walletType!,
              ...(agreement.agreementType === "client_uploaded" && revisedAttachmentId
                ? { sourceAttachmentId: revisedAttachmentId }
                : {}),
            });
          }, "The terms couldn't be revised. Try again.")
        }
        onAbandon={() =>
          runAgreementAction(
            () =>
              abandonRejectedAgreement({
                agreementId: agreement._id,
                walletAddress: walletAddress!,
                walletType: walletType!,
                statusReason: "Client abandoned the rejected agreement.",
              }),
            "The agreement couldn't be cancelled. Try again.",
          )
        }
      />
    ) : null;

  const step = agreement ? getAgreementStep(agreement.status) : null;

  return (
    <section
      aria-labelledby="work-agreement-title"
      className="rounded-hr-lg border border-line bg-surface p-4"
    >
      {!walletAddress ? (
        <div className="grid gap-1">
          <h2 id="work-agreement-title" className="m-0 text-card-title text-ink">
            Agreement
          </h2>
          <p className="m-0 text-body-sm text-ink-2">
            Connect the client's or the hired freelancer's wallet to see the agreement.
          </p>
        </div>
      ) : agreement === undefined ? (
        <SkeletonGroup label="Loading agreement">
          <Skeleton variant="title" width="30%" />
          <Skeleton width="60%" />
        </SkeletonGroup>
      ) : agreement ? (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid min-w-0 gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="work-agreement-title" className="m-0 text-card-title text-ink">
                  Agreement
                </h2>
                <AgreementStatusBadge status={agreement.status} />
              </div>
              <p className="m-0 text-body-sm text-ink-2">
                {getAgreementSummary(agreement.status, viewerRole)}
              </p>
            </div>
            <Button
              type="button"
              variant={agreementNeedsAction(agreement.status, viewerRole) ? "primary" : "outline"}
              className="shrink-0 self-start sm:self-center"
              onClick={() => setIsAgreementWorkspaceOpen(true)}
            >
              {getAgreementButtonLabel(agreement.status, viewerRole)}
            </Button>
          </div>

          <Modal
            open={isAgreementWorkspaceOpen}
            onOpenChange={setIsAgreementWorkspaceOpen}
            size="lg"
            title={agreement.title}
            description={
              <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
                <AgreementSourceBadge type={agreement.agreementType} />
                <span>Version {agreement.version}</span>
              </span>
            }
            footer={clientActions}
          >
            <div className="grid gap-6">
              {step ? <Steps steps={AGREEMENT_STEPS} current={step} /> : null}

              {error ? (
                <Notice tone="danger" title="That Didn't Work">
                  {error}
                </Notice>
              ) : null}

              {agreement.status === "rejected" ? (
                <Notice
                  tone="danger"
                  title={isClientViewer ? "The Freelancer Declined" : "You Declined"}
                >
                  <p className="m-0 whitespace-pre-wrap">
                    {agreement.rejectionReason || "No reason was given."}
                  </p>
                </Notice>
              ) : null}

              {agreement.status === "rejected" &&
              isClientViewer &&
              agreement.agreementType === "client_uploaded" ? (
                <section className="grid gap-2">
                  <h3 className="m-0 text-label text-ink">Upload the Revised File</h3>
                  <p className="m-0 text-body-sm text-ink-2">
                    Choose the updated file, then select Revise Terms.
                  </p>
                  <ClientUploadedAgreementPicker
                    disabled={isSubmitting}
                    onUploaded={setRevisedAttachmentId}
                  />
                </section>
              ) : null}

              <AgreementKeyTerms agreement={agreement} />

              <section className="grid gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="m-0 text-section-title text-ink">Terms</h3>
                  {!isEditingAgreementContent && canEditGeneratedAgreement ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isSubmitting}
                      onClick={beginAgreementContentEdit}
                    >
                      <FileText className="mr-1 h-4 w-4" aria-hidden="true" />
                      Edit Terms
                    </Button>
                  ) : null}
                </div>

                {isEditingAgreementContent ? (
                  <div className="grid gap-3">
                    <AgreementLegalDisclaimer />
                    <RichTextEditor
                      value={agreementContentDraft}
                      onChange={setAgreementContentDraft}
                      placeholder="Edit the agreement…"
                      disabled={isSubmitting}
                      maxLength={AGREEMENT_CONTENT_MAX_LENGTH}
                      aria-label="Agreement text"
                      editorClassName="[&_.ql-container]:max-h-[min(36rem,58svh)] [&_.ql-container]:overflow-hidden [&_.ql-editor]:max-h-[min(36rem,58svh)] [&_.ql-editor]:overflow-y-auto"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="m-0 text-caption text-ink-2">
                        {(agreementContentDraft?.text.length ?? 0).toLocaleString()} of{" "}
                        {AGREEMENT_CONTENT_MAX_LENGTH.toLocaleString()} characters
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          disabled={isSubmitting}
                          onClick={cancelAgreementContentEdit}
                        >
                          Discard Changes
                        </Button>
                        <Button
                          type="button"
                          variant="primary"
                          disabled={isSubmitting}
                          onClick={() => void saveAgreementContent()}
                        >
                          {isSubmitting ? (
                            <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />
                          ) : null}
                          {isSubmitting ? "Saving…" : "Save Changes"}
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <AgreementTermsBody agreement={agreement} />
                )}
              </section>

              {isFreelancerViewer && agreement.status === "pending_acceptance" ? (
                <section className="grid gap-3">
                  <h3 className="m-0 text-section-title text-ink">Your Answer</h3>
                  <AgreementFreelancerResponsePanel
                    agreementId={agreement._id}
                    walletAddress={walletAddress}
                    walletType={walletType}
                    showReviewLink
                  />
                </section>
              ) : null}

              <AgreementHistory agreement={agreement} />
            </div>
          </Modal>
        </>
      ) : isClientViewer ? (
        <div className="grid gap-5">
          <div className="grid gap-1">
            <h2 id="work-agreement-title" className="m-0 text-card-title text-ink">
              Agreement
            </h2>
            <p className="m-0 text-body-sm text-ink-2">
              Set the terms for this job. The freelancer accepts them before work starts.
            </p>
          </div>
          <AgreementTypeSelector
            value={agreementType}
            onChange={setAgreementType}
            disabled={isSubmitting}
          />
          {agreementType === "highrable_generated" ? <AgreementLegalDisclaimer /> : null}
          <Field label="Title" optional hint="Leave empty to use the job title.">
            <TextInput
              value={title}
              disabled={isSubmitting}
              maxLength={AGREEMENT_TITLE_MAX_LENGTH}
              onChange={(event) =>
                setTitle(event.target.value.slice(0, AGREEMENT_TITLE_MAX_LENGTH))
              }
              placeholder="Highrable Work Agreement"
            />
          </Field>
          {agreementType === "client_uploaded" ? (
            <ClientUploadedAgreementPicker
              disabled={isSubmitting}
              onUploaded={setUploadedAttachmentId}
            />
          ) : null}
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <div>
            <Button
              type="button"
              disabled={!canSubmit || isSubmitting}
              onClick={() => void createAgreement()}
              variant="primary"
            >
              {isSubmitting ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              {isSubmitting
                ? "Creating…"
                : agreementType === "client_uploaded"
                  ? "Use This File"
                  : "Create Draft"}
            </Button>
          </div>
        </div>
      ) : (
        <EmptyState
          icon={FileSignature}
          title="No Agreement Yet"
          description="The client hasn't sent the terms yet. You'll review and accept them here."
        />
      )}
    </section>
  );
}
