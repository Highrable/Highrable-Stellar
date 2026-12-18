"use client";

import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { SocialSession, useSocialSession } from "@/features/newsfeed/session";
import { ServiceListingForm } from "@/features/services/components/service-listing-form";
import {
  ServiceManagementView,
  type IServiceManagementPagination,
  type TServiceListingId,
  type TServiceManagementState,
} from "@/features/services/components/service-management-view";
import { useOwnedServiceListings } from "@/features/services/hooks/use-owned-service-listings";
import {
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
import { useEffect, useRef, useState } from "react";
import * as React from "react";

const LOAD_EDIT_ERROR = "Could not load this service. Try again.";
const SAVE_ERROR = "Could not save your service. Your changes are still here; try again.";

type TEditLoad =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly values: TServiceListingFormValues }
  | { readonly status: "unavailable" }
  | { readonly status: "error"; readonly message: string };

type TEditorState =
  | null
  | { readonly kind: "create" }
  | { readonly kind: "edit"; readonly listingId: TServiceListingId; readonly load: TEditLoad };

/** Owner service management at `/dashboard/services` (C08). */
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

  const [editor, setEditor] = useState<TEditorState>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [previousAccountKey, setPreviousAccountKey] = useState(list.accountKey);
  /** Bumped whenever the editor target changes, so stale edit loads are dropped. */
  const editRequestRef = useRef(0);
  const isSubmittingRef = useRef(false);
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
  }

  useEffect(() => {
    // The account changed: forget any pending edit load or save lock.
    editRequestRef.current += 1;
    isSubmittingRef.current = false;
  }, [list.accountKey]);

  function openCreate() {
    if (isSubmittingRef.current) return;
    editRequestRef.current += 1;
    setNotice(null);
    setSubmitError(null);
    setEditor({ kind: "create" });
  }

  function openEdit(listingId: TServiceListingId) {
    if (!token || isSubmittingRef.current) return;
    const request = ++editRequestRef.current;
    const isCurrentAccount = list.captureAccount();
    const isCurrent = () => isCurrentAccount() && editRequestRef.current === request;

    setNotice(null);
    setSubmitError(null);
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
    if (!token || !editor || isSubmittingRef.current) return false;
    if (editor.kind === "edit" && editor.load.status !== "ready") return false;

    const isCurrentAccount = list.captureAccount();
    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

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
    />
  );
}

function ServiceEditor({
  editor,
  isSubmitting,
  submitError,
  onSubmit,
  onCancel,
  onRetryLoad,
}: {
  readonly editor: NonNullable<TEditorState>;
  readonly isSubmitting: boolean;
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
