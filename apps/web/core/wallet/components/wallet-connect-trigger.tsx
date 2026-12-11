"use client";

import { WALLETCONNECT_ENABLED } from "@/core/wallet/config";
import { useWallet } from "@/core/wallet/hooks/use-wallet";
import { usePasskeySmartAccount } from "@/core/wallet/passkey-smart-account-context";
import { api } from "@repo/convex-client";
import { IconTile } from "@repo/ui/components/highrable/core/icon-tile";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
} from "@repo/ui/components/ui-customs/responsive-dialog";
import { Button } from "@repo/ui/components/ui/button";
import { cn } from "@repo/ui/lib/utils";
import { useMutation } from "convex/react";
import { Loader2, Wallet } from "lucide-react";
import dynamic from "next/dynamic";
import React from "react";
import { useState } from "react";

const PasskeySmartAccountCard = dynamic(
  () => import("./passkey-smart-account-card").then((module) => module.PasskeySmartAccountCard),
  { loading: () => <p role="status">Loading passkey options…</p> },
);

interface IWalletConnectTriggerProps {
  className?: string;
  label?: string;
  /** Called when the person opens the connect dialog. */
  onOpen?: () => void;
}

export function WalletConnectTrigger({
  className,
  label = "Connect Wallet",
  onOpen,
}: IWalletConnectTriggerProps) {
  const { clearWalletError, connectWallet, walletState } = useWallet();
  const { setActiveWalletMode } = usePasskeySmartAccount();
  const recordWalletIdentity = useMutation(api.users.recordWalletIdentity);
  const [isOpen, setIsOpen] = useState(false);
  const [connectionFeedback, setConnectionFeedback] = useState<string | null>(null);
  const [pendingIdentityAddress, setPendingIdentityAddress] = useState<string | null>(null);

  const saveExternalWalletIdentity = async (
    walletAddress: string,
    successNotice: string | null = null,
  ): Promise<void> => {
    try {
      await recordWalletIdentity({
        walletAddress,
        walletType: "external_wallet",
      });
      setPendingIdentityAddress(null);
      setConnectionFeedback(successNotice);
      setIsOpen(Boolean(successNotice));
    } catch {
      setPendingIdentityAddress(walletAddress);
      setConnectionFeedback(
        "Your wallet is connected, but Highrable could not save it to your account. Retry to finish setup.",
      );
      setIsOpen(true);
    }
  };

  const handleExternalWalletConnect = async () => {
    setActiveWalletMode("external_wallet");
    clearWalletError();
    setConnectionFeedback(null);

    if (pendingIdentityAddress) {
      await saveExternalWalletIdentity(pendingIdentityAddress);
      return;
    }

    setIsOpen(false);
    let walletConnectNotice: string | null = null;
    const walletAddress = await connectWallet((notice) => {
      walletConnectNotice = notice;
      setConnectionFeedback(notice);
    });

    if (!walletAddress) {
      if (!walletConnectNotice) {
        setConnectionFeedback(
          "Wallet connection was canceled or could not be completed. Try again.",
        );
      }
      setIsOpen(true);
      return;
    }

    await saveExternalWalletIdentity(walletAddress, walletConnectNotice);
  };

  const errorMessage = walletState.error
    ? /closed the modal|cancel(?:led|ed)?/i.test(walletState.error)
      ? "Connection canceled. Choose a wallet to try again."
      : walletState.error
    : connectionFeedback;

  return (
    <ResponsiveDialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        if (open) {
          onOpen?.();
        }
      }}
    >
      <ResponsiveDialogTrigger asChild>
        <Button
          type="button"
          variant="highrableGradient"
          disabled={walletState.isConnecting}
          aria-busy={walletState.isConnecting}
          className={cn("rounded-full font-sans text-sm font-semibold", className)}
        >
          <span aria-live="polite">
            {walletState.isConnecting ? "Connecting wallet..." : label}
          </span>
        </Button>
      </ResponsiveDialogTrigger>

      <ResponsiveDialogContent className="max-w-2xl">
        <ResponsiveDialogHeader className="shrink-0 space-y-2 group-data-[vaul-drawer-direction=bottom]/drawer-content:text-left">
          <ResponsiveDialogTitle>Connect Your Account</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            Connect your wallet and approve the sign-in request to access your Highrable account.
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
          {walletState.isConnecting ? (
            <Notice tone="info">
              Waiting for wallet approval. Return to Highrable after approving in your wallet.
            </Notice>
          ) : null}

          {errorMessage ? <Notice tone="danger">{errorMessage}</Notice> : null}

          <section
            aria-labelledby="external-wallet-title"
            className="grid gap-4 rounded-hr-lg border border-line bg-surface p-5"
          >
            <div className="flex items-start gap-3">
              <IconTile icon={Wallet} tone="accent" />
              <div className="min-w-0 flex-1">
                <h3 id="external-wallet-title" className="text-card-title text-ink">
                  External Wallet
                </h3>
                <p className="text-caption text-ink-3">
                  {WALLETCONNECT_ENABLED
                    ? "Freighter or WalletConnect"
                    : "Freighter or another supported Stellar wallet"}
                </p>
              </div>
            </div>

            <p className="text-body-sm text-ink-2">
              Connect your external wallet for transaction signing. This is required for payment
              hold operations and will work alongside your passkey account.
            </p>

            {WALLETCONNECT_ENABLED ? (
              <p className="text-body-sm text-ink-2">
                On a phone, approve the WalletConnect request in Freighter Mobile. On desktop, scan
                the QR code with Freighter Mobile, approve, then return here.
              </p>
            ) : null}

            <Button
              type="button"
              className="h-11 w-full rounded-full font-semibold"
              onClick={() => void handleExternalWalletConnect()}
              disabled={walletState.isConnecting}
              aria-busy={walletState.isConnecting}
            >
              {walletState.isConnecting ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Wallet className="h-4 w-4" aria-hidden="true" />
              )}
              {walletState.isConnecting
                ? "Opening wallet..."
                : pendingIdentityAddress
                  ? "Retry saving wallet"
                  : connectionFeedback || walletState.error
                    ? "Try wallet picker again"
                    : "Connect External Wallet"}
            </Button>
          </section>

          {isOpen ? <PasskeySmartAccountCard /> : null}
        </div>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
