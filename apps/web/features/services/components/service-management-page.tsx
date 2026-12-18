"use client";

import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { SocialSession, useSocialSession } from "@/features/newsfeed/session";
import { ServiceListingForm } from "@/features/services/components/service-listing-form";
import {
  ServiceManagementView,
  type IServiceManagementPagination,
  type IServicePendingPublication,
  type IServicePublicationError,
  type TServiceListingId,
  type TServiceManagementState,
  type TServicePublicationAction,
} from "@/features/services/components/service-management-view";
import { useOwnedServiceListings } from "@/features/services/hooks/use-owned-service-listings";
import {
  SERVICE_DETAIL_ROUTE_AVAILABLE,
  getServiceDetailHref,
  getServiceListingErrorCode,
  getServiceListingErrorMessage,
  type TSanitizedServiceListingFormValues,
  type TServiceListingFormValues,
} from "@/features/services/lib/listing-fields";
import { api } from "@repo/convex-client";
import { Card } from "@repo/ui/components/highrable/core/card";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { Skeleton, SkeletonGroup } from "@repo/ui/components/highrable/core/skeleton";
import { Button } from "@repo/ui/components/ui/button";
import { useAction, useMutation } from "convex/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import * as React from "react";

const LOAD_EDIT_ERROR = "Could not load this service. Try again.";
const SAVE_ERROR = "Could not save your service. Your changes are still here; try again.";
const PUBLISH_ERROR = "Could not publish this service. Try again.";
const UNPUBLISH_ERROR = "Could not move this service back to drafts. Try again.";

type TEditLoad =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly values: TServiceListingFormValues }
  | { readonly status: "unavailable" }
  | { readonly status: "error"; readonly message: string };

type TEditorState =
  | null
  | { readonly kind: "create" }
  | { readonly kind: "edit"; readonly listingId: TServiceListingId; readonly load: TEditLoad };

/** Owner service management at `/dashboard/services` (C08, publication controls C09). */
export function ServiceManagementPage() {
  return (
    <SocialSession>
      <ServiceManagementContainer />
    </SocialSession>
  );
}

function ServiceManagementContainer() {
  const identity = useHighrableWalletIdentity();
  const { token, status: sessionStatus } = useSocialSession();
  const list = useOwnedServiceListings(token);
  const getOwnedListingForEdit = useAction(api.service_listings.getOwnedListingForEdit);
  const createServiceListingDraft = useMutation(api.service_listings.createServiceListingDraft);
  const updateOwnedServiceListing = useMutation(api.service_listings.updateOwnedServiceListing);
  const publishOwnedServiceListing = useMutation(api.service_listings.publishOwnedServiceListing);
  const unpublishOwnedServiceListing = useMutation(
    api.service_listings.unpublishOwnedServiceListing,
  );

  const [editor, setEditor] = useState<TEditorState>(null);
  const [notice, setNotice] = useState<React.ReactNode>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingPublication, setPendingPublication] = useState<IServicePendingPublication | null>(
    null,
  );
  const [publicationError, setPublicationError] = useState<IServicePublicationError | null>(null);
  const [previousAccountKey, setPreviousAccountKey] = useState(list.accountKey);
  /** Bumped whenever the editor target changes, so stale edit loads are dropped. */
  const editRequestRef = useRef(0);
  const isSubmittingRef = useRef(false);
  /** One publication call at a time; saves wait for it too. */
  const publishingRef = useRef(false);
  const refreshRef = useRef(list.refresh);

  useEffect(() => {
    refreshRef.current = list.refresh;
  }, [list.refresh]);

  // The editor, selection and messages belong to one account: discard them
  // during render when the account changes, like the listing results.
  if (previousAccountKey !== list.accountKey) {
    setPreviousAccountKey(list.accountKey);
    setEditor(null);
    setNotice(null);
    setSubmitError(null);
    setIsSubmitting(false);
    setPendingPublication(null);
    setPublicationError(null);
  }

  useEffect(() => {
    // The account changed: forget any pending edit load, save or publication lock.
    editRequestRef.current += 1;
    isSubmittingRef.current = false;
    publishingRef.current = false;
  }, [list.accountKey]);

  function openCreate() {
    if (isSubmittingRef.current) return;
    editRequestRef.current += 1;
    setNotice(null);
    setSubmitError(null);
    setPublicationError(null);
    setEditor({ kind: "create" });
  }

  function openEdit(listingId: TServiceListingId) {
    if (!token || isSubmittingRef.current) return;
    const request = ++editRequestRef.current;
    const isCurrentAccount = list.captureAccount();
    const isCurrent = () => isCurrentAccount() && editRequestRef.current === request;

    setNotice(null);
    setSubmitError(null);
    setPublicationError(null);
    setEditor({ kind: "edit", listingId, load: { status: "loading" } });

    getOwnedListingForEdit({ sessionToken: token, listingId }).then(
      (listing) => {
        if (!isCurrent()) return;
        setEditor({
          kind: "edit",
          listingId,
          load: listing
            ? {
                status: "ready",
                values: {
                  title: listing.title,
                  category: listing.category,
                  description: listing.description,
                },
              }
            : { status: "unavailable" },
        });
      },
      (error: unknown) => {
        if (!isCurrent()) return;
        setEditor({
          kind: "edit",
          listingId,
          load: { status: "error", message: getServiceListingErrorMessage(error, LOAD_EDIT_ERROR) },
        });
      },
    );
  }

  function closeEditor() {
    if (isSubmittingRef.current) return;
    editRequestRef.current += 1;
    setSubmitError(null);
    setEditor(null);
  }

  async function saveListing(values: TSanitizedServiceListingFormValues): Promise<boolean> {
    if (!token || !editor || isSubmittingRef.current || publishingRef.current) return false;
    if (editor.kind === "edit" && editor.load.status !== "ready") return false;

    const isCurrentAccount = list.captureAccount();
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    setPublicationError(null);

    try {
      if (editor.kind === "create") {
        await createServiceListingDraft({ sessionToken: token, ...values });
      } else {
        await updateOwnedServiceListing({
          sessionToken: token,
          listingId: editor.listingId,
          ...values,
        });
      }
      // A save that finishes after an account switch must not reach the new account.
      if (!isCurrentAccount()) return false;
      editRequestRef.current += 1;
      setEditor(null);
      setNotice(editor.kind === "create" ? "Draft saved." : "Changes saved.");
      refreshRef.current();
      return true;
    } catch (error) {
      if (!isCurrentAccount()) return false;
      setSubmitError(getServiceListingErrorMessage(error, SAVE_ERROR));
      return false;
    } finally {
      if (isCurrentAccount()) {
        isSubmittingRef.current = false;
        setIsSubmitting(false);
      }
    }
  }

  async function changePublication(
    listingId: TServiceListingId,
    action: TServicePublicationAction,
  ): Promise<void> {
    if (!token || publishingRef.current || isSubmittingRef.current) return;

    const isCurrentAccount = list.captureAccount();
    const title = list.listings.find((listing) => listing._id === listingId)?.title;
    const name = title ? `“${title}”` : "Your service";
    publishingRef.current = true;
    setPendingPublication({ listingId, action });
    setNotice(null);
    setPublicationError(null);

    try {
      const args = { sessionToken: token, listingId };
      const result =
        action === "publish"
          ? await publishOwnedServiceListing(args)
          : await unpublishOwnedServiceListing(args);
      // A result that lands after an account switch must not reach the new account.
      if (!isCurrentAccount()) return;
      list.setListingStatus(result.listingId, result.status);
      setNotice(
        result.status === "published" ? (
          <span>
            {name} is published.
            {SERVICE_DETAIL_ROUTE_AVAILABLE ? (
              <>
                {" "}
                <Link
                  href={getServiceDetailHref(result.listingId)}
                  className="font-semibold underline underline-offset-2"
                >
                  View listing
                </Link>
              </>
            ) : null}
          </span>
        ) : (
          `${name} is back in drafts. Clients can no longer see it.`
        ),
      );
      refreshRef.current();
    } catch (error) {
      if (!isCurrentAccount()) return;
      const canFixInEditor =
        action === "publish" && getServiceListingErrorCode(error) === "BAD_REQUEST";
      setPublicationError({
        listingId,
        message: getServiceListingErrorMessage(
          error,
          action === "publish" ? PUBLISH_ERROR : UNPUBLISH_ERROR,
        ),
        onEdit: canFixInEditor ? () => openEdit(listingId) : undefined,
      });
    } finally {
      if (isCurrentAccount()) {
        publishingRef.current = false;
        setPendingPublication(null);
      }
    }
  }

  let state: TServiceManagementState;
  if (!identity.isConnected) {
    state = { kind: "signed-out" };
  } else if (!token) {
    state = { kind: "verifying", sessionStatus: sessionStatus || undefined };
  } else if (list.status === "idle" || list.status === "loading") {
    state = { kind: "loading" };
  } else if (list.status === "error") {
    state = {
      kind: "error",
      message: list.error ?? "Could not load your services.",
      onRetry: list.retry,
    };
  } else {
    state = { kind: "ready", listings: list.listings };
  }

  const pagination: IServiceManagementPagination = {
    canLoadMore: !list.isDone && list.continueCursor !== null,
    isLoadingMore: list.isLoadingMore,
    loadMoreError: list.loadMoreError,
    onLoadMore: list.loadMore,
  };

  const editorNode =
    token && editor ? (
      <ServiceEditor
        editor={editor}
        isSubmitting={isSubmitting}
        // A save waits for a pending publication call on the same list.
        disabled={pendingPublication !== null}
        submitError={submitError}
        onSubmit={saveListing}
        onCancel={closeEditor}
        onRetryLoad={editor.kind === "edit" ? () => openEdit(editor.listingId) : undefined}
      />
    ) : null;

  return (
    <ServiceManagementView
      state={state}
      onCreate={token ? openCreate : undefined}
      onEdit={token ? openEdit : undefined}
      editor={editorNode}
      notice={notice}
      pagination={pagination}
      onPublish={token ? (listingId) => void changePublication(listingId, "publish") : undefined}
      onUnpublish={
        token ? (listingId) => void changePublication(listingId, "unpublish") : undefined
      }
      pendingPublication={pendingPublication}
      publicationDisabled={isSubmitting}
      publicationError={publicationError}
      getPublishedHref={SERVICE_DETAIL_ROUTE_AVAILABLE ? getServiceDetailHref : undefined}
    />
  );
}

function ServiceEditor({
  editor,
  isSubmitting,
  disabled,
  submitError,
  onSubmit,
  onCancel,
  onRetryLoad,
}: {
  readonly editor: NonNullable<TEditorState>;
  readonly isSubmitting: boolean;
  readonly disabled: boolean;
  readonly submitError: string | null;
  readonly onSubmit: (values: TSanitizedServiceListingFormValues) => Promise<boolean>;
  readonly onCancel: () => void;
  readonly onRetryLoad?: () => void;
}) {
  const title = editor.kind === "create" ? "Create Service" : "Edit Service";
  const description =
    editor.kind === "create"
      ? "Saved services start as private drafts."
      : "Changes apply to this listing right away.";

  let body: React.ReactNode;
  if (editor.kind === "create") {
    body = (
      <ServiceListingForm
        key="create"
        mode="create"
        onSubmit={onSubmit}
        isSubmitting={isSubmitting}
        disabled={disabled}
        submitError={submitError}
        onCancel={onCancel}
      />
    );
  } else if (editor.load.status === "loading") {
    body = (
      <SkeletonGroup label="Loading service" className="grid gap-3">
        <Skeleton variant="title" width="60%" />
        <Skeleton width="40%" />
        <Skeleton width="90%" />
      </SkeletonGroup>
    );
  } else if (editor.load.status === "unavailable") {
    body = (
      <Notice
        tone="warning"
        title="This service isn't available"
        action={
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            Close
          </Button>
        }
      >
        It may have been removed, or it belongs to another account.
      </Notice>
    );
  } else if (editor.load.status === "error") {
    body = (
      <Notice
        tone="danger"
        title="Couldn't load this service"
        action={
          <div className="flex gap-2">
            {onRetryLoad ? (
              <Button type="button" variant="outline" size="sm" onClick={onRetryLoad}>
                Retry
              </Button>
            ) : null}
            <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
              Close
            </Button>
          </div>
        }
      >
        {editor.load.message}
      </Notice>
    );
  } else {
    body = (
      <ServiceListingForm
        key={`edit:${editor.listingId}`}
        mode="edit"
        initialValues={editor.load.values}
        onSubmit={onSubmit}
        isSubmitting={isSubmitting}
        disabled={disabled}
        submitError={submitError}
        onCancel={onCancel}
      />
    );
  }

  return (
    <Card title={title} description={description}>
      {body}
    </Card>
  );
}
