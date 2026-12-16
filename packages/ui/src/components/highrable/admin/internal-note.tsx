"use client";

/**
 * InternalNote: where admins write notes on a case that the client and
 * freelancer never see. The label carries a lock and "Only Admins See This".
 * "Add Note" is an outline button so it never competes with the case's main
 * action. Saved notes appear in the CaseTimeline with a warning dot. Messages
 * the parties should see go through a separate "Ask for a Response" Modal.
 */

import { Loader2, Lock } from "lucide-react";
import { useId, useState } from "react";

import { cn } from "../../../lib/utils";
import { Button } from "../../ui/button";
import { TextArea } from "../forms/text-input";

interface IInternalNoteProps {
  /** Resolves when saved; the field clears. Rejects to keep the text. */
  readonly onSubmit: (text: string) => Promise<void>;
  readonly className?: string;
}

export function InternalNote({ onSubmit, className }: IInternalNoteProps) {
  const id = useId();
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "failed">("idle");

  const save = async () => {
    if (!text.trim()) return;
    setStatus("saving");
    try {
      await onSubmit(text.trim());
      setText("");
      setStatus("idle");
    } catch {
      setStatus("failed");
    }
  };

  return (
    <div className={cn("grid gap-3", className)}>
      <div className="grid gap-1.5">
        <label
          htmlFor={id}
          className="flex flex-wrap items-center justify-between gap-2 text-label text-ink"
        >
          Internal Note
          <span className="inline-flex items-center gap-1.5 text-caption font-normal text-warning-text">
            <Lock className="size-3.5" aria-hidden="true" />
            Only Admins See This
          </span>
        </label>
        <TextArea
          id={id}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="What did you check, and what's next?"
          aria-describedby={status === "failed" ? `${id}-error` : undefined}
        />
        {status === "failed" ? (
          <p id={`${id}-error`} className="m-0 text-caption text-danger-text">
            The note wasn't saved. Try again.
          </p>
        ) : null}
      </div>
      <div className="flex justify-end">
        <Button variant="outline" onClick={save} disabled={!text.trim() || status === "saving"}>
          {status === "saving" ? (
            <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
          ) : null}
          Add Note
        </Button>
      </div>
    </div>
  );
}
