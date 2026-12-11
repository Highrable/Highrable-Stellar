"use client";

import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { useWallet } from "@/core/wallet/hooks/use-wallet";
import { AdminApiError, isAdminAccessError } from "@/features/admin/lib/admin-api";
import {
  ADMIN_QUERY_KEY,
  isMatchingWallet,
  useAdminSessionQuery,
} from "@/features/admin/lib/admin-session-query";
import { IconTile } from "@repo/ui/components/highrable/core/icon-tile";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { Button } from "@repo/ui/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Lock, ShieldAlert, Wallet } from "lucide-react";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

export { ADMIN_QUERY_KEY };

type TAdminSessionAccessContext = {
  readonly verifiedWallet: string;
  readonly isOwner: boolean;
  readonly isDisputeAdmin: boolean;
  readonly handleProtectedApiError: (error: unknown) => void;
};

const AdminSessionAccessContext = createContext<TAdminSessionAccessContext | null>(null);

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim().length > 0 ? error.message : fallback;
}

type TPanelKind = "waiting" | "wallet" | "sign-in" | "blocked";

const PANEL_ICONS = {
  waiting: { icon: Loader2, tone: "neutral" },
  wallet: { icon: Wallet, tone: "accent" },
  "sign-in": { icon: Lock, tone: "accent" },
  blocked: { icon: ShieldAlert, tone: "danger" },
} as const;

/** One centred card per access state: what's happening and the one thing to do. */
function AdminSessionPanel({
  title,
  description,
  kind = "waiting",
  children,
}: {
  readonly title: string;
  readonly description: string;
  readonly kind?: TPanelKind;
  readonly children?: React.ReactNode;
}) {
  const { icon, tone } = PANEL_ICONS[kind];
  return (
    <section
      aria-busy={kind === "waiting" ? true : undefined}
      className="mx-auto mt-6 grid max-w-xl gap-4 rounded-hr-lg border border-line bg-surface p-6 sm:p-8"
    >
      <IconTile icon={icon} tone={tone} size="lg" />
      <div className="grid gap-1">
        <p className="m-0 text-caption text-ink-2">Admin Access</p>
        <h1 className="m-0 text-section-title text-ink">{title}</h1>
        <p className="m-0 text-body-sm text-ink-2">{description}</p>
      </div>
      {children ? <div className="grid justify-items-start gap-3">{children}</div> : null}
    </section>
  );
}

export function useAdminSessionAccess(): TAdminSessionAccessContext {
  const context = useContext(AdminSessionAccessContext);
  if (!context) {
    throw new Error("useAdminSessionAccess must be used within AdminSessionGate");
  }

  return context;
}

export function AdminSessionGate({
  children,
  requiredCapability = "dispute",
}: {
  readonly children: React.ReactNode;
  readonly requiredCapability?: "owner" | "dispute";
}) {
  const walletIdentity = useHighrableWalletIdentity();
  const { authSession, authenticateWallet, logoutWallet, walletState } = useWallet();
  const queryClient = useQueryClient();
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authenticationError, setAuthenticationError] = useState<string | null>(null);
  const [forcedAccessError, setForcedAccessError] = useState<AdminApiError | null>(null);
  const previousExternalWalletRef = useRef<string | null>(null);

  const { sessionQuery, sessionQueryKey, externalWalletAddress } = useAdminSessionQuery();
  const isExternalWalletActive = walletIdentity.activeWalletMode === "external_wallet";

  const clearProtectedQueries = useCallback(
    async (preserveQueryKey?: readonly unknown[]) => {
      const shouldPreserve = (queryKey: readonly unknown[]): boolean =>
        preserveQueryKey !== undefined &&
        queryKey.length === preserveQueryKey.length &&
        queryKey.every((value, index) => Object.is(value, preserveQueryKey[index]));

      await queryClient.cancelQueries({
        queryKey: ADMIN_QUERY_KEY,
        predicate: (query) => !shouldPreserve(query.queryKey),
      });
      queryClient.removeQueries({
        queryKey: ADMIN_QUERY_KEY,
        predicate: (query) => !shouldPreserve(query.queryKey),
      });
    },
    [queryClient],
  );

  const handleProtectedApiError = useCallback(
    (error: unknown) => {
      if (!isAdminAccessError(error)) {
        return;
      }

      setForcedAccessError(error);
      void clearProtectedQueries();
      if (error.status === 401) {
        logoutWallet();
      }
    },
    [clearProtectedQueries, logoutWallet],
  );

  useEffect(() => {
    const hasPreviousIdentity = previousExternalWalletRef.current !== null;
    const identityChanged =
      hasPreviousIdentity && previousExternalWalletRef.current !== externalWalletAddress;

    if (identityChanged) {
      void clearProtectedQueries(sessionQueryKey);
      setForcedAccessError(null);
      setAuthenticationError(null);

      logoutWallet();
    }

    previousExternalWalletRef.current = externalWalletAddress;
  }, [clearProtectedQueries, externalWalletAddress, logoutWallet, sessionQueryKey]);

  const retryAccess = useCallback(async () => {
    setForcedAccessError(null);
    setAuthenticationError(null);
    await sessionQuery.refetch();
  }, [sessionQuery.refetch]);

  const handleAuthenticate = useCallback(async () => {
    if (isAuthenticating) {
      return;
    }

    setIsAuthenticating(true);
    setAuthenticationError(null);
    setForcedAccessError(null);

    try {
      await authenticateWallet();
      const refreshed = await sessionQuery.refetch();
      if (refreshed.error) {
        setAuthenticationError(
          refreshed.error.status === 401
            ? "Authentication was not accepted. Sign in with an authorized external wallet and try again."
            : getErrorMessage(refreshed.error, "Admin authentication could not be verified."),
        );
      }
    } catch (error) {
      setAuthenticationError(getErrorMessage(error, "Admin authentication failed. Try again."));
    } finally {
      setIsAuthenticating(false);
    }
  }, [authenticateWallet, isAuthenticating, sessionQuery.refetch]);

  const isAuthorized =
    sessionQuery.isSuccess &&
    externalWalletAddress !== null &&
    isMatchingWallet(sessionQuery.data.adminWallet, externalWalletAddress) &&
    (requiredCapability === "owner" ? sessionQuery.data.isOwner : sessionQuery.data.isDisputeAdmin);

  if (walletState.isConnecting || walletState.status === "connecting") {
    return (
      <AdminSessionPanel
        title="Connecting Admin Wallet"
        description="Wait for the external wallet connection to finish before access can be checked."
      />
    );
  }

  if (!isExternalWalletActive || walletIdentity.walletType === "passkey_smart_account") {
    return (
      <AdminSessionPanel
        title="Use an External Admin Wallet"
        kind="wallet"
        description="Dispute admins sign in with an external Stellar wallet. Switch away from passkey mode and connect an authorized wallet to continue."
      />
    );
  }

  if (!walletState.isConnected || !externalWalletAddress) {
    return (
      <AdminSessionPanel
        title="Connect an Admin Wallet"
        kind="wallet"
        description="Connect an authorized external dispute admin wallet to access dispute operations."
      />
    );
  }

  if (forcedAccessError) {
    if (forcedAccessError.status === 401) {
      return (
        <AdminSessionPanel
          title="Authentication Required"
          kind="sign-in"
          description="The admin session expired or is no longer valid. Authenticate the external wallet again."
        >
          <Notice tone="danger" className="w-full">
            {authenticationError ?? forcedAccessError.message}
          </Notice>
          <Button
            type="button"
            variant="primary"
            onClick={() => void handleAuthenticate()}
            disabled={isAuthenticating}
          >
            {isAuthenticating ? "Authenticating..." : "Authenticate Wallet"}
          </Button>
        </AdminSessionPanel>
      );
    }

    return (
      <AdminSessionPanel
        title="Admin Access Forbidden"
        kind="blocked"
        description="This wallet is not authorized for the protected admin page."
      >
        <Notice tone="danger" className="w-full">
          {forcedAccessError.message}
        </Notice>
        <Button
          type="button"
          variant="outline"
          onClick={() => void retryAccess()}
          disabled={sessionQuery.isFetching}
        >
          {sessionQuery.isFetching ? "Checking..." : "Retry access check"}
        </Button>
      </AdminSessionPanel>
    );
  }

  if (sessionQuery.isPending || sessionQuery.isFetching) {
    return (
      <AdminSessionPanel
        title="Checking Admin Access"
        description="Verifying the signed session and admin capabilities."
      />
    );
  }

  if (sessionQuery.error?.status === 401) {
    return (
      <AdminSessionPanel
        title={authSession ? "Admin Session Expired" : "Authentication Required"}
        kind="sign-in"
        description="Sign the Highrable session message with your external dispute admin wallet before protected content is shown."
      >
        {authenticationError ? (
          <Notice tone="danger" className="w-full">
            {authenticationError}
          </Notice>
        ) : null}
        <Button
          type="button"
          variant="primary"
          onClick={() => void handleAuthenticate()}
          disabled={isAuthenticating}
        >
          {isAuthenticating ? "Authenticating..." : "Authenticate Wallet"}
        </Button>
      </AdminSessionPanel>
    );
  }

  if (
    sessionQuery.data &&
    !sessionQuery.error &&
    externalWalletAddress !== null &&
    !isMatchingWallet(sessionQuery.data.adminWallet, externalWalletAddress)
  ) {
    return (
      <AdminSessionPanel
        title="Authenticate Connected Admin Wallet"
        kind="sign-in"
        description="The current session belongs to a different wallet. Verify the connected external wallet before continuing."
      >
        <Notice tone="danger" className="w-full">
          The signed session belongs to a different wallet. Authenticate the connected external
          wallet to check its admin access.
        </Notice>
        <Button
          type="button"
          variant="primary"
          onClick={() => void handleAuthenticate()}
          disabled={isAuthenticating}
        >
          {isAuthenticating ? "Authenticating..." : "Authenticate Wallet"}
        </Button>
      </AdminSessionPanel>
    );
  }

  if (sessionQuery.error?.status === 403 || (sessionQuery.data && !isAuthorized)) {
    return (
      <AdminSessionPanel
        title="Admin Access Forbidden"
        kind="blocked"
        description="The verified wallet does not have the capability required for this page."
      >
        <Notice tone="danger" className="w-full">
          {sessionQuery.error?.message ?? "Connect an authorized external admin wallet."}
        </Notice>
        <Button
          type="button"
          variant="outline"
          onClick={() => void retryAccess()}
          disabled={sessionQuery.isFetching}
        >
          {sessionQuery.isFetching ? "Checking..." : "Retry access check"}
        </Button>
      </AdminSessionPanel>
    );
  }

  if (sessionQuery.error) {
    return (
      <AdminSessionPanel
        title="Admin Access Check Failed"
        kind="blocked"
        description="The server could not verify admin access. Your protected content remains closed."
      >
        <Notice tone="danger" className="w-full">
          {sessionQuery.error.message}
        </Notice>
        <Button
          type="button"
          variant="outline"
          onClick={() => void retryAccess()}
          disabled={sessionQuery.isFetching}
        >
          {sessionQuery.isFetching ? "Retrying..." : "Retry access check"}
        </Button>
      </AdminSessionPanel>
    );
  }

  if (!isAuthorized || !sessionQuery.data) {
    return (
      <AdminSessionPanel
        title="Admin Access Unavailable"
        kind="blocked"
        description="The server returned an unexpected access result. Retry the check before continuing."
      >
        <Button
          type="button"
          variant="outline"
          onClick={() => void retryAccess()}
          disabled={sessionQuery.isFetching}
        >
          {sessionQuery.isFetching ? "Checking..." : "Retry access check"}
        </Button>
      </AdminSessionPanel>
    );
  }

  return (
    <AdminSessionAccessContext.Provider
      value={{
        verifiedWallet: sessionQuery.data.adminWallet,
        isOwner: sessionQuery.data.isOwner,
        isDisputeAdmin: sessionQuery.data.isDisputeAdmin,
        handleProtectedApiError,
      }}
    >
      {children}
    </AdminSessionAccessContext.Provider>
  );
}
