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
import { BriefcaseBusiness, ExternalLink, Loader2, Plus, Wallet } from "lucide-react";
import Link from "next/link";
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

export type TServicePublicationAction = "publish" | "unpublish";

/** The one publication call in flight; every publication control waits for it. */
export interface IServicePendingPublication {
  readonly listingId: TServiceListingId;
  readonly action: TServicePublicationAction;
}

/** A failed publish/unpublish, shown once above the list. */
export interface IServicePublicationError {
  readonly message: string;
  readonly listingId: TServiceListingId;
  /** Offered when the fix is in the listing itself (publish validation). */
  readonly onEdit?: () => void;
}

export interface IServiceManagementViewProps {
  readonly state: TServiceManagementState;
  readonly onCreate?: () => void;
  readonly onEdit?: (id: TServiceListingId) => void;
  /** Slot for the create/edit form. */
  readonly editor?: ReactNode;
  /** Slot for save and publication confirmations; announced politely. */
  readonly notice?: ReactNode;
  /** Shown under a non-empty ready list. */
  readonly pagination?: IServiceManagementPagination;
  /** Shown on draft rows. Convex decides whether the publish is allowed. */
  readonly onPublish?: (id: TServiceListingId) => void;
  /** Shown on published rows. */
  readonly onUnpublish?: (id: TServiceListingId) => void;
  readonly pendingPublication?: IServicePendingPublication | null;
  /** Disables publication controls while another write (a save) is running. */
  readonly publicationDisabled?: boolean;
  readonly publicationError?: IServicePublicationError | null;
  /** Published rows link to this href; omit while the detail route is unavailable. */
  readonly getPublishedHref?: (id: TServiceListingId) => string;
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
  onPublish,
  onUnpublish,
  pendingPublication = null,
  publicationDisabled = false,
  publicationError = null,
  getPublishedHref,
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

      {publicationError ? (
        <Notice
          tone="danger"
          title="Couldn't update this service"
          action={
            publicationError.onEdit ? (
              <Button type="button" variant="outline" size="sm" onClick={publicationError.onEdit}>
                Edit service
              </Button>
            ) : undefined
          }
        >
          {publicationError.message}
        </Notice>
      ) : null}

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
                <ServiceListingRow
                  key={listing._id}
                  listing={listing}
                  onEdit={onEdit}
                  onPublish={onPublish}
                  onUnpublish={onUnpublish}
                  pendingAction={
                    pendingPublication?.listingId === listing._id ? pendingPublication.action : null
                  }
                  publicationLocked={publicationDisabled || pendingPublication !== null}
                  publishedHref={
                    listing.status === "published" && getPublishedHref
                      ? getPublishedHref(listing._id)
                      : undefined
                  }
                />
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
  onPublish,
  onUnpublish,
  pendingAction,
  publicationLocked,
  publishedHref,
}: {
  readonly listing: TOwnerServiceListingSummary;
  readonly onEdit?: (id: TServiceListingId) => void;
  readonly onPublish?: (id: TServiceListingId) => void;
  readonly onUnpublish?: (id: TServiceListingId) => void;
  readonly pendingAction: TServicePublicationAction | null;
  readonly publicationLocked: boolean;
  readonly publishedHref?: string;
}) {
  const status = SERVICE_LISTING_STATUS[listing.status];
  const isPublished = listing.status === "published";
  const onPublication = isPublished ? onUnpublish : onPublish;
  const publicationLabel = isPublished ? "Unpublish" : "Publish";
  const isPending = pendingAction !== null;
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
      <div className="flex flex-wrap items-center gap-2">
        {publishedHref ? (
          <Button asChild variant="ghost" size="sm">
            <Link href={publishedHref} aria-label={`View ${listing.title}`}>
              <ExternalLink className="size-4" aria-hidden="true" />
              View listing
            </Link>
          </Button>
        ) : null}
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
        {onPublication ? (
          <Button
            type="button"
            variant={isPublished ? "outline" : "default"}
            size="sm"
            disabled={publicationLocked}
            aria-busy={isPending || undefined}
            onClick={() => onPublication(listing._id)}
            aria-label={`${publicationLabel} ${listing.title}`}
          >
            {isPending ? (
              <Loader2
                className="size-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : null}
            {publicationLabel}
          </Button>
        ) : null}
      </div>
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
