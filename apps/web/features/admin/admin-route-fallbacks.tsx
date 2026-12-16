import { Notice } from "@repo/ui/components/highrable/core/notice";
import { Skeleton, SkeletonGroup } from "@repo/ui/components/highrable/core/skeleton";
import React, { type ReactNode } from "react";

export function AdminRouteLoadingState({ label }: { readonly label: string }) {
  return (
    <SkeletonGroup label={`Loading ${label}...`} className="grid gap-3">
      <Skeleton variant="title" width="35%" />
      <Skeleton width="60%" />
      <Skeleton variant="media" height={160} />
    </SkeletonGroup>
  );
}

export function AdminRouteErrorState({
  message,
  reset,
}: {
  readonly message: string;
  readonly reset: () => void;
}) {
  return (
    <Notice
      tone="danger"
      action={
        <button
          type="button"
          className="text-body-sm font-semibold underline underline-offset-4"
          onClick={reset}
          aria-label="Retry admin route"
        >
          Retry
        </button>
      }
    >
      {message}
    </Notice>
  );
}

export function AdminRouteFallbackFrame({ children }: { readonly children: ReactNode }) {
  return <div className="mx-auto max-w-6xl">{children}</div>;
}
