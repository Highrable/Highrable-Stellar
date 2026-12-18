"use client";

import { WalletConnectTrigger } from "@/core/wallet/components/wallet-connect-trigger";
import { ProductPageHero } from "@/features/common";
import {
  SERVICE_LISTING_STATUS,
  getServiceCategoryLabel,
  type TOwnerServiceListingSummary,
} from "@/features/services/lib/listing-fields";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { IconTile } from "@repo/ui/components/highrable/core/icon-tile";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { Skeleton, SkeletonGroup } from "@repo/ui/components/highrable/core/skeleton";
import { StatusBadge } from "@repo/ui/components/highrable/core/status-badge";
import { Button } from "@repo/ui/components/ui/button";
import { BriefcaseBusiness, Loader2, Plus, Wallet } from "lucide-react";
import * as React from "react";

import type { ReactNode } from "react";

/**
 * What the page can show. `ServiceManagementPage` derives this from the wallet
 * identity, the social session and the C02 owner list action; this view only
 * renders it.
 */
export type TServiceManagementState =
  | { readonly kind: "signed-out" }
  | { readonly kind: "verifying"; readonly sessionStatus?: ReactNode }
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly message: string; readonly onRetry?: () => void }
  | { readonly kind: "ready"; readonly listings: readonly TOwnerServiceListingSummary[] };

export type TServiceListingId = TOwnerServiceListingSummary["_id"];

export interface IServiceManagementPagination {
  readonly canLoadMore: boolean;
  readonly isLoadingMore: boolean;
  readonly loadMoreError?: string | null;
  readonly onLoadMore: () => void;
}

export interface IServiceManagementViewProps {
  readonly state: TServiceManagementState;
  readonly onCreate?: () => void;
  readonly onEdit?: (id: TServiceListingId) => void;
  /** Slot for the create/edit form. */
  readonly editor?: ReactNode;
  /** Slot for save confirmations; announced politely. */
  readonly notice?: ReactNode;
  /** Shown under a non-empty ready list. */
  readonly pagination?: IServiceManagementPagination;
}

const DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function ServiceManagementView({
  state,
  onCreate,
  onEdit,
  editor,
  notice,
  pagination,
}: IServiceManagementViewProps) {
  if (state.kind === "signed-out") {
    return (
      <main className="mx-auto grid max-w-md justify-items-center gap-4 rounded-hr-lg border border-line bg-surface px-6 py-10 text-center">
        <IconTile icon={Wallet} tone="accent" size="lg" />
        <div className="grid gap-1.5">
          <h1 className="m-0 text-page-title text-ink">Manage Your Services</h1>
          <p className="m-0 text-body text-ink-2">
            Connect a wallet or passkey account to create and manage your service listings.
          </p>
        </div>
        <WalletConnectTrigger className="h-11 px-6" />
      </main>
    );
  }

  const createButton = onCreate ? (
    <Button type="button" onClick={onCreate}>
      <Plus className="size-4" aria-hidden="true" />
      Create Service
    </Button>
  ) : null;

  return (
    <main className="grid gap-6">
      <ProductPageHero
        title="My Services"
        description="Create and manage the services clients can find on Highrable."
        actions={state.kind === "ready" ? createButton : undefined}
      />

      {notice ? <Notice tone="success">{notice}</Notice> : null}

      {editor ? <section aria-label="Service editor">{editor}</section> : null}

      {state.kind === "verifying" ? (
        <Notice tone="info">{state.sessionStatus ?? <span>Verifying your session…</span>}</Notice>
      ) : null}

      {state.kind === "loading" ? <ServiceListSkeleton /> : null}

      {state.kind === "error" ? (
        <Notice
          tone="danger"
          title="Couldn't load your services"
          action={
            state.onRetry ? (
              <Button type="button" variant="outline" size="sm" onClick={state.onRetry}>
                Retry
              </Button>
            ) : undefined
          }
        >
          {state.message}
        </Notice>
      ) : null}

      {state.kind === "ready" ? (
        state.listings.length === 0 ? (
          <EmptyState
            icon={BriefcaseBusiness}
            tone={onCreate ? "accent" : "neutral"}
            title="No Services Yet"
            description="Your service listings will appear here. Start with a draft; you can publish it later."
            action={createButton}
          />
        ) : (
          <div className="grid gap-3">
            <ul aria-label="Your services" className="m-0 grid list-none gap-3 p-0">
              {state.listings.map((listing) => (
                <ServiceListingRow key={listing._id} listing={listing} onEdit={onEdit} />
              ))}
            </ul>
            {pagination ? <ServiceListPagination pagination={pagination} /> : null}
          </div>
        )
      ) : null}
    </main>
  );
}

function ServiceListingRow({
  listing,
  onEdit,
}: {
  readonly listing: TOwnerServiceListingSummary;
  readonly onEdit?: (id: TServiceListingId) => void;
}) {
  const status = SERVICE_LISTING_STATUS[listing.status];
  return (
    <li className="flex flex-col gap-3 rounded-hr-lg border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="grid min-w-0 gap-1">
        <h2 className="m-0 truncate text-card-title text-ink">{listing.title}</h2>
        <p className="m-0 flex flex-wrap items-center gap-2 text-body-sm text-ink-2">
          <span>{getServiceCategoryLabel(listing.category)}</span>
          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
          <span>
            Updated{" "}
            <time dateTime={new Date(listing.updatedAt).toISOString()}>
              {DATE_FORMAT.format(listing.updatedAt)}
            </time>
          </span>
        </p>
      </div>
      {onEdit ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onEdit(listing._id)}
          aria-label={`Edit ${listing.title}`}
        >
          Edit
        </Button>
      ) : null}
    </li>
  );
}

function ServiceListPagination({
  pagination,
}: {
  readonly pagination: IServiceManagementPagination;
}) {
  const { canLoadMore, isLoadingMore, loadMoreError, onLoadMore } = pagination;
  if (loadMoreError) {
    return (
      <Notice
        tone="danger"
        title="Couldn't load more services"
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isLoadingMore}
            onClick={onLoadMore}
          >
            Retry
          </Button>
        }
      >
        {loadMoreError}
      </Notice>
    );
  }
  if (!canLoadMore && !isLoadingMore) return null;
  return (
    <div className="flex justify-center">
      <Button
        type="button"
        variant="outline"
        disabled={isLoadingMore}
        aria-busy={isLoadingMore || undefined}
        onClick={onLoadMore}
      >
        {isLoadingMore ? (
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : null}
        Load more
      </Button>
    </div>
  );
}

function ServiceListSkeleton() {
  return (
    <SkeletonGroup label="Loading your services" className="grid gap-3">
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="rounded-hr-lg border border-line bg-surface p-4">
          <Skeleton variant="title" width="45%" />
          <Skeleton width="30%" />
        </div>
      ))}
    </SkeletonGroup>
  );
}
