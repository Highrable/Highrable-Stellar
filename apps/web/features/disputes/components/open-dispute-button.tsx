"use client";

import { Button } from "@repo/ui/components/ui/button";
import { useState } from "react";

import type { TDisputeParentType } from "../types";
import type { TConvexDoc } from "@repo/convex-client";

import { OpenDisputeDialog } from "./open-dispute-dialog";

export function OpenDisputeButton({
  job,
  milestone,
  escrow,
  parentType,
  parentId,
  disabled,
  className,
}: {
  readonly job: TConvexDoc<"jobs">;
  readonly milestone?: TConvexDoc<"milestones">;
  readonly escrow: TConvexDoc<"escrows"> | null | undefined;
  readonly parentType: TDisputeParentType;
  readonly parentId: string;
  readonly disabled?: boolean;
  readonly className?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);

  if (!escrow) return null;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() => setIsOpen(true)}
        className={className ?? "text-danger-text"}
      >
        Open Dispute
      </Button>
      <OpenDisputeDialog
        key={escrow._id}
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        job={job}
        milestone={milestone}
        escrow={escrow}
        parentType={parentType}
        parentId={parentId}
      />
    </>
  );
}
