"use client";

/**
 * SidePanel: slides in from the right so people can look at details without
 * leaving the page: an applicant's profile while reviewing applicants, a
 * job's chat, a piece of dispute evidence. 440px wide; full screen on phones.
 *
 * Same header as Modal (title, description, close); the body scrolls; an
 * optional footer holds one main action ("Hire Maya"). The page behind keeps
 * its scroll position and focus returns to whatever opened the panel. For
 * reading and light actions only: anything that moves money opens a
 * ConfirmDialog from the footer button.
 */

import { Dialog as DialogPrimitive } from "radix-ui";

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";
import { ModalBody, ModalFooter, ModalHeader } from "./modal";

interface ISidePanelProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly children?: ReactNode;
  readonly footer?: ReactNode;
  readonly className?: string;
}

export function SidePanel({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
}: ISidePanelProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none dark:bg-black/65" />
        <DialogPrimitive.Content
          data-slot="hr-side-panel"
          className={cn(
            "fixed inset-y-0 right-0 z-50 flex w-full flex-col bg-surface text-ink shadow-float outline-none md:w-[440px] md:rounded-l-hr-lg md:border-l md:border-line",
            "data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:animate-in data-[state=open]:slide-in-from-right motion-reduce:animate-none",
            className,
          )}
        >
          <ModalHeader
            title={title}
            description={description}
            dismissible
            Title={DialogPrimitive.Title}
            Description={DialogPrimitive.Description}
            Close={DialogPrimitive.Close}
          />
          <ModalBody>{children}</ModalBody>
          <ModalFooter>{footer}</ModalFooter>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
