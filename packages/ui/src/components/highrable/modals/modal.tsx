"use client";

/**
 * Modal: the base for every popup. Header with title, one-line description
 * and a close button; a body that scrolls; a footer that stays put with the
 * actions. From 768px it is a centred dialog; on phones it slides up from the
 * bottom as a sheet, with full-width buttons stacked (main action on top).
 *
 * Sizes: `sm` 420px (short questions; use ConfirmDialog), `md` 560px (forms
 * with a few fields, the default), `lg` 760px (flows with steps or a lot to
 * read: Fund Payment, Open Dispute, Create Group, Host Event).
 *
 * Rules: one primary button on the right of the footer, Cancel or Back
 * (variant "outline") on its left, an optional `footerNote` on the far left.
 * Title says what the modal does, in Title Case. Esc and the close button
 * close it unless `dismissible={false}` (a wallet signature is in progress);
 * then say why in `footerNote`. Never open a modal from inside a modal: move
 * to the next step inside the same one. For things people read and come back
 * to, use a page or a SidePanel.
 */

import { XIcon } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Drawer as DrawerPrimitive } from "vaul";

import type { ReactNode } from "react";

import { useMediaQuery } from "../../../hooks/use-media-query";
import { cn } from "../../../lib/utils";

export type TModalSize = "sm" | "md" | "lg";

const SIZE_CLASSES: Record<TModalSize, string> = {
  sm: "max-w-[420px]",
  md: "max-w-[560px]",
  lg: "max-w-[760px]",
};

/* ---------- Shared parts (also used by SidePanel and ConfirmDialog) ---------- */

interface IModalHeaderProps {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly dismissible: boolean;
  readonly closeLabel?: string;
  /** Hide the title visually (it stays the dialog's accessible name). */
  readonly hideTitle?: boolean;
  /** `bordered` for Modal and SidePanel; `plain` for ConfirmDialog. */
  readonly variant?: "bordered" | "plain";
  /** Title and Description components of the primitive in use. */
  readonly Title: typeof DialogPrimitive.Title;
  readonly Description: typeof DialogPrimitive.Description;
  readonly Close: typeof DialogPrimitive.Close;
}

export function ModalHeader({
  title,
  description,
  dismissible,
  closeLabel = "Close",
  hideTitle = false,
  variant = "bordered",
  Title,
  Description,
  Close,
}: IModalHeaderProps) {
  const plain = variant === "plain";
  if (hideTitle) {
    return (
      <>
        <Title className="sr-only">{title}</Title>
        {description ? <Description className="sr-only">{description}</Description> : null}
      </>
    );
  }
  return (
    <div
      className={cn(
        "flex flex-none items-start gap-3",
        plain ? "px-6 pt-6" : "border-b border-line px-6 pt-5 pb-4",
      )}
    >
      <div className="min-w-0 flex-1">
        <Title className="m-0 text-section-title text-ink">{title}</Title>
        {description ? (
          <Description className="mt-0.5 mb-0 text-body-sm text-ink-2">{description}</Description>
        ) : (
          // Radix warns without a description; an empty one keeps it quiet.
          <Description className="sr-only" />
        )}
      </div>
      {plain ? null : (
        <Close
          disabled={!dismissible}
          aria-label={closeLabel}
          className="-mt-1 -mr-2 grid size-9 flex-none place-items-center rounded-hr-md text-ink-2 hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-40"
        >
          <XIcon className="size-[18px]" aria-hidden="true" />
        </Close>
      )}
    </div>
  );
}

export function ModalBody({
  children,
  plain = false,
  className,
}: {
  readonly children: ReactNode;
  readonly plain?: boolean;
  readonly className?: string;
}) {
  return (
    <div
      className={cn(
        "grid min-h-0 flex-1 content-start gap-4 overflow-y-auto *:min-w-0",
        plain ? "px-6 pt-4" : "px-6 py-5",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function ModalFooter({
  children,
  note,
  plain = false,
}: {
  readonly children?: ReactNode;
  readonly note?: ReactNode;
  readonly plain?: boolean;
}) {
  if (!children && !note) return null;
  return (
    <div
      className={cn(
        "flex flex-none items-center justify-end gap-2 bg-surface",
        plain ? "px-6 pt-6 pb-6" : "border-t border-line px-6 py-4",
        "max-md:flex-col-reverse max-md:items-stretch max-md:[&_[data-slot=button]]:h-(--control-lg) max-md:[&_[data-slot=button]]:w-full",
      )}
    >
      {note ? (
        <p className="m-0 mr-auto text-caption text-ink-3 max-md:mr-0 max-md:text-center">{note}</p>
      ) : null}
      {children}
    </div>
  );
}

/* ---------- Modal ---------- */

export interface IModalProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly size?: TModalSize;
  readonly children?: ReactNode;
  /** Footer actions: Cancel or Back first, then the one primary button. */
  readonly footer?: ReactNode;
  /** Short note on the footer's left ("Saved on this device"). */
  readonly footerNote?: ReactNode;
  /** `false` while a wallet signature is open: Esc, outside click and close do nothing. */
  readonly dismissible?: boolean;
  /** Hide the header visually, e.g. for an Outcome screen. */
  readonly hideHeader?: boolean;
  /** `plain` drops the header and footer rules and the close button (ConfirmDialog). */
  readonly variant?: "bordered" | "plain";
  readonly className?: string;
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  size = "md",
  children,
  footer,
  footerNote,
  dismissible = true,
  hideHeader = false,
  variant = "bordered",
  className,
}: IModalProps) {
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const plain = variant === "plain";
  const handleOpenChange = (next: boolean) => {
    if (!next && !dismissible) return;
    onOpenChange(next);
  };

  const inner = (Parts: {
    Title: typeof DialogPrimitive.Title;
    Description: typeof DialogPrimitive.Description;
    Close: typeof DialogPrimitive.Close;
  }) => (
    <>
      <ModalHeader
        title={title}
        description={description}
        dismissible={dismissible}
        hideTitle={hideHeader}
        variant={variant}
        {...Parts}
      />
      <ModalBody plain={plain} className={hideHeader ? "pt-6" : undefined}>
        {children}
      </ModalBody>
      <ModalFooter note={footerNote} plain={plain}>
        {footer}
      </ModalFooter>
    </>
  );

  if (isDesktop) {
    return (
      <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay
            data-slot="hr-modal-overlay"
            className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/45 p-4 backdrop-blur-[2px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none dark:bg-black/65"
          >
            <DialogPrimitive.Content
              data-slot="hr-modal"
              onEscapeKeyDown={(event) => {
                if (!dismissible) event.preventDefault();
              }}
              onInteractOutside={(event) => {
                if (!dismissible) event.preventDefault();
              }}
              className={cn(
                "relative flex max-h-[min(640px,calc(100dvh-2rem))] w-full flex-col overflow-hidden rounded-hr-lg bg-surface text-ink shadow-float outline-none",
                "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 motion-reduce:animate-none",
                SIZE_CLASSES[size],
                className,
              )}
            >
              {inner({
                Title: DialogPrimitive.Title,
                Description: DialogPrimitive.Description,
                Close: DialogPrimitive.Close,
              })}
            </DialogPrimitive.Content>
          </DialogPrimitive.Overlay>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    );
  }

  return (
    <DrawerPrimitive.Root open={open} onOpenChange={handleOpenChange} dismissible={dismissible}>
      <DrawerPrimitive.Portal>
        <DrawerPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 dark:bg-black/65" />
        <DrawerPrimitive.Content
          data-slot="hr-modal"
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-hr-lg bg-surface text-ink shadow-float outline-none",
            className,
          )}
        >
          <div
            aria-hidden="true"
            className="mx-auto mt-2.5 h-1.5 w-12 flex-none rounded-full bg-line-strong"
          />
          {inner({
            Title: DrawerPrimitive.Title as typeof DialogPrimitive.Title,
            Description: DrawerPrimitive.Description as typeof DialogPrimitive.Description,
            Close: DrawerPrimitive.Close as typeof DialogPrimitive.Close,
          })}
        </DrawerPrimitive.Content>
      </DrawerPrimitive.Portal>
    </DrawerPrimitive.Root>
  );
}
