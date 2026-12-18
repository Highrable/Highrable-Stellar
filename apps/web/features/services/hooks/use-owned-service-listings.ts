"use client";

import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import {
  getServiceListingErrorMessage,
  type TOwnerServiceListingSummary,
  type TServiceListingStatus,
} from "@/features/services/lib/listing-fields";
import { api, type TListOwnedServiceListingsResult } from "@repo/convex-client";
import { useAction } from "convex/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/** The backend caps owner list pages at 50 rows. */
export const OWNED_SERVICE_LISTINGS_PAGE_SIZE = 20;

const LOAD_ERROR = "Could not load your services. Check your connection and try again.";
const LOAD_MORE_ERROR = "Could not load more services. Try again.";

export type TOwnedServiceListingsStatus = "idle" | "loading" | "ready" | "error";

export interface IOwnedServiceListingsState {
  readonly status: TOwnedServiceListingsStatus;
  readonly listings: readonly TOwnerServiceListingSummary[];
  readonly error: string | null;
  readonly continueCursor: string | null;
  readonly isDone: boolean;
  readonly isLoadingMore: boolean;
  readonly loadMoreError: string | null;
}

export interface IUseOwnedServiceListingsResult extends IOwnedServiceListingsState {
  /**
   * `walletType:walletAddress`, or null when signed out. Listing results,
   * cursors and pending responses never outlive a change of this key.
   */
  readonly accountKey: string | null;
  readonly loadMore: () => void;
  /** Reloads from the first page, keeping the current rows visible meanwhile. */
  readonly refresh: () => void;
  readonly retry: () => void;
  /**
   * Captures the current account. The returned check is false once the
   * account has changed, so a pending call can drop its late result.
   */
  readonly captureAccount: () => () => boolean;
  /**
   * Shows a confirmed publication result on its row right away, before
   * `refresh()` replaces the row with server truth. Callers guard it with
   * `captureAccount()`. Does nothing unless the list is ready.
   */
  readonly setListingStatus: (
    listingId: TOwnerServiceListingSummary["_id"],
    status: TServiceListingStatus,
  ) => void;
}

const INITIAL_STATE: IOwnedServiceListingsState = {
  status: "idle",
  listings: [],
  error: null,
  continueCursor: null,
  isDone: false,
  isLoadingMore: false,
  loadMoreError: null,
};

function toSummary(
  row: TListOwnedServiceListingsResult["page"][number],
): TOwnerServiceListingSummary {
  return {
    _id: row._id,
    title: row.title,
    category: row.category,
    status: row.status,
    updatedAt: row.updatedAt,
    publishedAt: row.publishedAt,
  };
}

/**
 * Owner service listings for the verified session (C02 `listOwnedListings`).
 * The owner is derived by Convex from `sessionToken`; nothing runs without one.
 */
export function useOwnedServiceListings(sessionToken: string): IUseOwnedServiceListingsResult {
  const identity = useHighrableWalletIdentity();
  const accountKey =
    identity.isConnected && identity.walletAddress
      ? `${identity.walletType ?? "unknown"}:${identity.walletAddress}`
      : null;
  const listOwnedListings = useAction(api.service_listings.listOwnedListings);

  const [state, setState] = useState<IOwnedServiceListingsState>(INITIAL_STATE);
  const [account, setAccount] = useState({ key: accountKey, generation: 0 });
  const generationRef = useRef(0);
  /** Bumped by every first-page request; a load-more is valid only for its base. */
  const sequenceRef = useRef(0);

  // Discard everything from the previous account during render, so no frame
  // shows its rows (same "previous key" pattern as the shared session).
  let generation = account.generation;
  if (account.key !== accountKey) {
    generation = account.generation + 1;
    setAccount({ key: accountKey, generation });
    setState(INITIAL_STATE);
  }

  useLayoutEffect(() => {
    generationRef.current = generation;
  }, [generation]);

  const captureAccount = useCallback(() => {
    const captured = generationRef.current;
    return () => generationRef.current === captured;
  }, []);

  const fetchFirstPage = useCallback(
    (keepRows: boolean) => {
      if (!sessionToken) return;
      const isCurrentAccount = captureAccount();
      const sequence = ++sequenceRef.current;
      const isCurrent = () => isCurrentAccount() && sequenceRef.current === sequence;

      setState((current) =>
        keepRows && current.status === "ready"
          ? { ...current, isLoadingMore: false, loadMoreError: null }
          : { ...INITIAL_STATE, status: "loading" },
      );

      listOwnedListings({
        sessionToken,
        paginationOpts: { numItems: OWNED_SERVICE_LISTINGS_PAGE_SIZE, cursor: null },
      }).then(
        (result) => {
          if (!isCurrent()) return;
          setState({
            ...INITIAL_STATE,
            status: "ready",
            listings: result.page.map(toSummary),
            continueCursor: result.continueCursor,
            isDone: result.isDone,
          });
        },
        (error: unknown) => {
          if (!isCurrent()) return;
          setState({
            ...INITIAL_STATE,
            status: "error",
            error: getServiceListingErrorMessage(error, LOAD_ERROR),
          });
        },
      );
    },
    [captureAccount, listOwnedListings, sessionToken],
  );

  const shouldLoad = Boolean(sessionToken) && state.status === "idle";
  useEffect(() => {
    if (shouldLoad) fetchFirstPage(false);
  }, [fetchFirstPage, shouldLoad]);

  const loadMore = useCallback(() => {
    if (
      !sessionToken ||
      state.status !== "ready" ||
      state.isDone ||
      state.isLoadingMore ||
      state.continueCursor === null
    ) {
      return;
    }
    const isCurrentAccount = captureAccount();
    const sequence = sequenceRef.current;
    const isCurrent = () => isCurrentAccount() && sequenceRef.current === sequence;
    const cursor = state.continueCursor;

    setState((current) => ({ ...current, isLoadingMore: true, loadMoreError: null }));
    listOwnedListings({
      sessionToken,
      paginationOpts: { numItems: OWNED_SERVICE_LISTINGS_PAGE_SIZE, cursor },
    }).then(
      (result) => {
        if (!isCurrent()) return;
        setState((current) => {
          const known = new Set(current.listings.map((listing) => listing._id));
          return {
            ...current,
            listings: [
              ...current.listings,
              ...result.page.map(toSummary).filter((listing) => !known.has(listing._id)),
            ],
            continueCursor: result.continueCursor,
            isDone: result.isDone,
            isLoadingMore: false,
            loadMoreError: null,
          };
        });
      },
      (error: unknown) => {
        if (!isCurrent()) return;
        setState((current) => ({
          ...current,
          isLoadingMore: false,
          loadMoreError: getServiceListingErrorMessage(error, LOAD_MORE_ERROR),
        }));
      },
    );
  }, [
    captureAccount,
    listOwnedListings,
    sessionToken,
    state.continueCursor,
    state.isDone,
    state.isLoadingMore,
    state.status,
  ]);

  const refresh = useCallback(() => fetchFirstPage(true), [fetchFirstPage]);
  const retry = useCallback(() => fetchFirstPage(false), [fetchFirstPage]);

  const setListingStatus = useCallback(
    (listingId: TOwnerServiceListingSummary["_id"], status: TServiceListingStatus) => {
      setState((current) =>
        current.status === "ready"
          ? {
              ...current,
              listings: current.listings.map((listing) =>
                listing._id === listingId ? { ...listing, status } : listing,
              ),
            }
          : current,
      );
    },
    [],
  );

  return { ...state, accountKey, loadMore, refresh, retry, captureAccount, setListingStatus };
}
