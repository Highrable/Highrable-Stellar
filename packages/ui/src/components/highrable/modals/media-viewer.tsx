"use client";

/**
 * MediaViewer: a full look at a file: portfolio work, submitted work, dispute
 * evidence, post photos. Dark backdrop in both themes so the work is what
 * you see.
 *
 * - Top bar: file name, who added it and when, Download (only when
 *   `canDownload`), Close. Admins can get an "Access Log" link.
 * - Arrow buttons and the Left and Right keys move between files; "2 of 5"
 *   shows the position.
 * - Protected work before payment shows a watermark line and no Download:
 *   "Download unlocks when the payment is released."
 *
 * The parent decides what may be shown and downloaded (same checks as today);
 * this only displays the URLs it is given.
 */

import { ChevronLeft, ChevronRight, Download, FileText, XIcon } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useState } from "react";

import type { KeyboardEvent, ReactNode } from "react";

import { cn } from "../../../lib/utils";

export interface IMediaFile {
  readonly id: string;
  readonly name: string;
  readonly url: string;
  readonly kind: "image" | "video" | "pdf" | "other";
  /** "Added by Maya Reyes, Jan 10" */
  readonly meta?: ReactNode;
  readonly alt?: string;
}

interface IMediaViewerProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly files: readonly IMediaFile[];
  readonly startIndex?: number;
  /** Accessible name for the viewer, e.g. "Final logo files". */
  readonly label?: string;
  readonly canDownload?: boolean;
  /** Called with the file to download; the parent fetches it as today. */
  readonly onDownload?: (file: IMediaFile) => void;
  /** Shown instead of Download when it is locked. */
  readonly lockedNote?: string;
  /** Show the watermark line (protected work before payment). */
  readonly watermark?: boolean;
  readonly accessLogHref?: string;
}

const BAR_BUTTON =
  "inline-flex h-9 items-center gap-1.5 rounded-hr-md px-3 text-[14px] font-medium text-[#f5f5f5] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

export function MediaViewer({
  open,
  onOpenChange,
  files,
  startIndex = 0,
  label = "File viewer",
  canDownload = false,
  onDownload,
  lockedNote = "Download unlocks when the payment is released.",
  watermark = false,
  accessLogHref,
}: IMediaViewerProps) {
  const [index, setIndex] = useState(startIndex);
  // Jump to `startIndex` each time it opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setIndex(startIndex);
  }

  const count = files.length;
  const file = files[Math.min(index, count - 1)];
  const go = (delta: number) => setIndex((current) => (current + delta + count) % count);

  const onKeyDown = (event: KeyboardEvent) => {
    if (count < 2) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      go(1);
    }
  };

  if (!file) return null;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/80" />
        <DialogPrimitive.Content
          aria-label={label}
          onKeyDown={onKeyDown}
          className="fixed inset-0 z-50 grid grid-rows-[auto_1fr_auto] bg-[#111111] text-[#f5f5f5] outline-none md:inset-6 md:rounded-hr-lg"
        >
          <DialogPrimitive.Title className="sr-only">{label}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            {count > 1 ? "Use the left and right arrow keys to move between files." : file.name}
          </DialogPrimitive.Description>

          <div className="flex items-center gap-3 px-4 py-3 text-[14px]">
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{file.name}</div>
              {file.meta ? <div className="text-caption text-[#a3a3a3]">{file.meta}</div> : null}
            </div>
            {accessLogHref ? (
              <a href={accessLogHref} className={BAR_BUTTON}>
                Access Log
              </a>
            ) : null}
            <button
              type="button"
              className={BAR_BUTTON}
              disabled={!canDownload || !onDownload}
              onClick={() => onDownload?.(file)}
              title={canDownload ? undefined : lockedNote}
            >
              <Download className="size-4" aria-hidden="true" />
              <span className="max-sm:sr-only">Download</span>
            </button>
            <DialogPrimitive.Close className={BAR_BUTTON} aria-label="Close">
              <XIcon className="size-[18px]" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>

          <div className="relative mx-4 grid min-h-0 place-items-center overflow-hidden rounded-hr-md bg-[#262626]">
            {file.kind === "image" ? (
              <img
                src={file.url}
                alt={file.alt ?? file.name}
                className="max-h-full max-w-full object-contain"
                draggable={!watermark}
              />
            ) : file.kind === "video" ? (
              <video
                src={file.url}
                controls
                controlsList={canDownload ? undefined : "nodownload"}
                className="max-h-full max-w-full"
              />
            ) : file.kind === "pdf" ? (
              <iframe src={file.url} title={file.name} className="size-full border-0 bg-white" />
            ) : (
              <div className="grid justify-items-center gap-2 p-6 text-center text-caption text-[#a3a3a3]">
                <FileText className="size-8" aria-hidden="true" />
                <span>No preview for this file type.</span>
              </div>
            )}
            {watermark ? (
              <span className="pointer-events-none absolute right-3 bottom-3 rounded-hr-sm bg-black/50 px-2 py-1 text-[12px] text-white/70">
                Preview. {lockedNote}
              </span>
            ) : null}
          </div>

          <div
            className={cn(
              "flex items-center px-4 py-3 text-caption text-[#c7c7c7]",
              count > 1 ? "justify-between" : "justify-center",
            )}
          >
            {count > 1 ? (
              <button
                type="button"
                className={BAR_BUTTON}
                aria-label="Previous file"
                onClick={() => go(-1)}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
            ) : null}
            <span aria-live="polite">
              {index + 1} of {count}
            </span>
            {count > 1 ? (
              <button
                type="button"
                className={BAR_BUTTON}
                aria-label="Next file"
                onClick={() => go(1)}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
