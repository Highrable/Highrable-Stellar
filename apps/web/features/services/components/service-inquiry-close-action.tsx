"use client";

import { Notice } from "@repo/ui/components/highrable/core/notice";
import { ConfirmDialog } from "@repo/ui/components/highrable/modals/confirm-dialog";
import { Button } from "@repo/ui/components/ui/button";
import React, { useRef, useState } from "react";

type Props = {
  /** Resolves once Convex confirms the close; rejects if it failed. */
  readonly onClose: () => Promise<void>;
  /** Blocks closing while an offer is being sent or its result is still being read. */
  readonly disabled?: boolean;
};

export function ServiceInquiryCloseAction({ onClose, disabled = false }: Props) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);

  async function confirm() {
    if (disabled || inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setFailed(false);
    try {
      // On success the parent applies the confirmed status and this action unmounts.
      await onClose();
      setOpen(false);
    } catch {
      // Keep the dialog open so the confirm button becomes the retry.
      setFailed(true);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled || pending}
        aria-busy={pending || undefined}
        onClick={() => {
          setFailed(false);
          setOpen(true);
        }}
      >
        Close discussion
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Close This Discussion?"
        description="You both keep the message history, but no one can send or delete messages. This can’t be undone."
        confirmLabel="Close Discussion"
        tone="danger"
        pending={pending}
        confirmDisabled={disabled}
        pendingLabel="Closing…"
        onConfirm={() => void confirm()}
      >
        {failed ? (
          <Notice role="alert" tone="danger">
            We couldn’t close the discussion. Check your connection and try again.
          </Notice>
        ) : null}
      </ConfirmDialog>
    </>
  );
}
