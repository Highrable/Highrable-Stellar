"use client";

/**
 * ConfirmDialog: the last stop before anything final: funding, releasing
 * payment, hiring, cancelling, settling a dispute, granting or revoking admin
 * access, deleting a post.
 *
 * - Title is a question with the action verb: "Release 1,250.00 USDC to Maya?"
 * - `description`: one line on what happens next and whether it can be undone.
 * - `children`: the facts, usually a MoneySummary or a DetailList.
 * - `confirmLabel` repeats the verb ("Release Payment"). `tone="danger"` for
 *   removals. Never "Are you sure?" or "OK"; never the browser's confirm().
 * - While the wallet signs, pass `pending`: the button shows
 *   "Waiting for Your Wallet…" and Cancel stays available. Pass `locked` once
 *   the transaction is submitted, so it can't be closed half-way.
 *
 * Built on Modal (size sm): a bottom sheet with full-width buttons on phones.
 */

import { Loader2 } from "lucide-react";

import type { ReactNode } from "react";

import { Button } from "../../ui/button";
import { Modal } from "./modal";

interface IConfirmDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  /** Summary content: MoneySummary, DetailList or a short Notice. */
  readonly children?: ReactNode;
  readonly confirmLabel: string;
  readonly cancelLabel?: string;
  readonly tone?: "primary" | "danger";
  readonly onConfirm: () => void;
  /** The action is running (usually waiting for a wallet signature). */
  readonly pending?: boolean;
  readonly pendingLabel?: string;
  /** Submitted: Cancel and close are disabled until it settles. */
  readonly locked?: boolean;
  /** Disable the action, e.g. until a required choice is made. */
  readonly confirmDisabled?: boolean;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel = "Cancel",
  tone = "primary",
  onConfirm,
  pending = false,
  pendingLabel = "Waiting for Your Wallet…",
  locked = false,
  confirmDisabled = false,
}: IConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      size="sm"
      variant="plain"
      dismissible={!locked}
      footer={
        <>
          <Button variant="outline" disabled={locked} onClick={() => onOpenChange(false)}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            disabled={pending || locked || confirmDisabled}
            aria-busy={pending || undefined}
            onClick={onConfirm}
          >
            {pending ? (
              <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : null}
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </>
      }
    >
      {children}
    </Modal>
  );
}
