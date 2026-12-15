"use client";

/**
 * ReportDialog: how anyone reports a post, comment, person, group, page,
 * event or job. One dialog for all of them, so admins get the same kind of
 * report every time.
 *
 * The title names the thing ("Report This Post?"). Reasons are a ChoiceCard
 * set; a reason with `needsDetails` opens a short text field. The button is
 * "Send Report". After `onSubmit` resolves, the dialog shows an Outcome:
 * "Report Sent. Our team will review it." If it rejects, a danger Notice says
 * so and the choice is kept so the person can send again.
 */

import { Loader2 } from "lucide-react";
import { useState } from "react";

import type { IChoiceOption } from "../forms/choice-card";

import { Button } from "../../ui/button";
import { Field } from "../core/field";
import { Notice } from "../core/notice";
import { Outcome } from "../core/outcome";
import { ChoiceCard } from "../forms/choice-card";
import { TextArea } from "../forms/text-input";
import { Modal } from "./modal";

export type TReportTargetKind = "post" | "comment" | "person" | "group" | "page" | "event" | "job";

const KIND_LABEL: Record<TReportTargetKind, string> = {
  post: "Post",
  comment: "Comment",
  person: "Person",
  group: "Group",
  page: "Page",
  event: "Event",
  job: "Job",
};

export interface IReportReason extends IChoiceOption<string> {
  /** Opens a short text field ("Something Else"). */
  readonly needsDetails?: boolean;
}

interface IReportDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly target: { readonly kind: TReportTargetKind; readonly id: string };
  readonly reasons: readonly IReportReason[];
  readonly onSubmit: (report: {
    readonly target: { readonly kind: TReportTargetKind; readonly id: string };
    readonly reason: string;
    readonly details?: string;
  }) => Promise<void>;
}

export function ReportDialog({
  open,
  onOpenChange,
  target,
  reasons,
  onSubmit,
}: IReportDialogProps) {
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "failed">("idle");

  // Start fresh each time it opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setReason(null);
      setDetails("");
      setStatus("idle");
    }
  }

  const chosen = reasons.find((item) => item.value === reason);
  const needsDetails = Boolean(chosen?.needsDetails);
  const canSend = Boolean(reason) && (!needsDetails || details.trim().length > 0);
  const kind = KIND_LABEL[target.kind];

  const send = async () => {
    if (!reason || !canSend) return;
    setStatus("sending");
    try {
      await onSubmit({ target, reason, details: needsDetails ? details.trim() : undefined });
      setStatus("sent");
    } catch {
      setStatus("failed");
    }
  };

  if (status === "sent") {
    return (
      <Modal
        open={open}
        onOpenChange={onOpenChange}
        size="sm"
        variant="plain"
        title="Report Sent"
        hideHeader
        footer={<Button onClick={() => onOpenChange(false)}>Done</Button>}
      >
        <Outcome title="Report Sent" description="Our team will review it." />
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="sm"
      variant="plain"
      title={`Report This ${kind}?`}
      description="They won't see who reported it."
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={send}
            disabled={!canSend || status === "sending"}
            aria-busy={status === "sending" || undefined}
          >
            {status === "sending" ? (
              <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : null}
            {status === "sending" ? "Sending…" : "Send Report"}
          </Button>
        </>
      }
    >
      <ChoiceCard
        name={`report-${target.kind}-${target.id}`}
        legend="Why are you reporting it?"
        hideLegend
        options={reasons}
        value={reason}
        onChange={setReason}
      />
      {needsDetails ? (
        <Field label="What's Wrong?">
          <TextArea rows={3} value={details} onChange={(event) => setDetails(event.target.value)} />
        </Field>
      ) : null}
      {status === "failed" ? (
        <Notice tone="danger" title="The Report Wasn't Sent">
          Check your connection and send it again.
        </Notice>
      ) : null}
    </Modal>
  );
}
