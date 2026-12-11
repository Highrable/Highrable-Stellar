"use client";

import { STELLAR_NETWORK } from "@/core/config/stellar-contracts";
import { fromTokenUnits } from "@/core/stellar/amounts";
import {
  getPasskeyEscrowExecutionReadiness,
  type IPasskeyEscrowExecutionReadiness,
} from "@/core/stellar/passkeySmartAccountExecutor";
import {
  getSmartAccountNativeBalance,
  getSmartAccountStablecoinBalance,
  type ISmartAccountBalanceResult,
} from "@/core/stellar/smart-account-balances";
import { stablecoinConfig } from "@/core/stellar/stablecoin-config";
import { useWallet } from "@/core/wallet/hooks/use-wallet";
import { usePasskeySmartAccount } from "@/core/wallet/passkey-smart-account-context";
import { shortenWalletAddress } from "@/features/marketplace/lib/wallet";
import { PasskeySendTokenPanel } from "@/features/wallet/components/passkey-send-token-panel";
import { WalletTransferActivity } from "@/features/wallet/components/wallet-transfer-activity";
import { IconTile } from "@repo/ui/components/highrable/core/icon-tile";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { StatusBadge } from "@repo/ui/components/highrable/core/status-badge";
import { Button } from "@repo/ui/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/ui/dropdown-menu";
import {
  Check,
  Copy,
  KeyRound,
  LogOut,
  MoreVertical,
  RefreshCw,
  Send,
  Trash2,
  Wallet,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

const EMPTY_BALANCE_RESULT: ISmartAccountBalanceResult = {
  status: "limited",
  balance: null,
  message: "Balance has not been checked yet.",
};

function formatSmartBalance(
  result: ISmartAccountBalanceResult,
  symbol: string,
  decimals: number,
): string {
  if (result.balance === null) {
    return result.message ?? "Unreadable";
  }

  return `${fromTokenUnits(result.balance, decimals)} ${symbol}`;
}

function formatNativeBalance(result: ISmartAccountBalanceResult): string {
  if (result.balance === null) {
    return result.message ?? "Unreadable";
  }

  return `${fromTokenUnits(result.balance, 7)} XLM`;
}

function formatFeePath(readiness: IPasskeyEscrowExecutionReadiness | null): string {
  if (!readiness) {
    return "Checking";
  }

  if (readiness.feePath === "relayer") {
    return "Relayer configured";
  }

  if (readiness.feePath === "classic_source_account") {
    return "Using funded classic source account";
  }

  return "Missing fee path";
}

function getReadinessCopy(readiness: IPasskeyEscrowExecutionReadiness | null): string {
  if (!readiness) {
    return "Checking passkey payment hold execution readiness.";
  }

  if (readiness.canExecute && readiness.feePath === "classic_source_account") {
    return "Passkey payment hold is ready. Network fees will be paid by the configured classic source account.";
  }

  if (readiness.canExecute && readiness.feePath === "relayer") {
    return "Passkey payment hold is ready. Network fees will be paid by the configured relayer.";
  }

  if (readiness.missingReasons.length > 0) {
    return readiness.missingReasons[0]!;
  }

  return "Smart account transaction fees are not configured. Add a relayer URL or fund the classic SDK source account on mainnet.";
}

export function PasskeySmartAccountCard() {
  const {
    smartAccountAddress,
    isPasskeyConnected,
    isCreating,
    isReconnecting,
    isRestoring,
    discoveredContracts,
    error,
    isSupported,
    hasConfig,
    isContractPickerOpen,
    createPasskeyAccount,
    reconnectPasskeyAccount,
    selectDiscoveredPasskeyContract,
    dismissContractPicker,
    disconnectPasskeyAccount,
    clearLocalPasskeySession,
    clearPasskeyError,
    activeWalletMode,
    setActiveWalletMode,
  } = usePasskeySmartAccount();
  const { walletState } = useWallet();
  const [copied, setCopied] = useState(false);
  const [showSendPanel, setShowSendPanel] = useState(false);
  const [nativeBalance, setNativeBalance] =
    useState<ISmartAccountBalanceResult>(EMPTY_BALANCE_RESULT);
  const [stablecoinBalance, setStablecoinBalance] =
    useState<ISmartAccountBalanceResult>(EMPTY_BALANCE_RESULT);
  const [feeReadiness, setFeeReadiness] = useState<IPasskeyEscrowExecutionReadiness | null>(null);
  const [isRefreshingWalletDetails, setIsRefreshingWalletDetails] = useState(false);

  const runPasskeyUiAction = async (action: () => Promise<unknown>): Promise<void> => {
    try {
      await action();
    } catch {
      // The provider stores the user-facing error. Swallow here so cancelled
      // WebAuthn prompts do not become unhandled Next.js runtime errors.
    }
  };

  const handleCopy = async () => {
    if (!smartAccountAddress) {
      return;
    }

    try {
      await navigator.clipboard.writeText(smartAccountAddress);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const refreshWalletDetails = useCallback(async () => {
    if (!isPasskeyConnected || !smartAccountAddress) {
      setNativeBalance(EMPTY_BALANCE_RESULT);
      setStablecoinBalance(EMPTY_BALANCE_RESULT);
      setFeeReadiness(null);
      return;
    }

    setIsRefreshingWalletDetails(true);
    try {
      const [nextNativeBalance, nextStablecoinBalance, nextFeeReadiness] = await Promise.all([
        getSmartAccountNativeBalance(smartAccountAddress),
        getSmartAccountStablecoinBalance(
          smartAccountAddress,
          stablecoinConfig.tokenContractId ?? "",
        ),
        getPasskeyEscrowExecutionReadiness(),
      ]);

      setNativeBalance(nextNativeBalance);
      setStablecoinBalance(nextStablecoinBalance);
      setFeeReadiness(nextFeeReadiness);
    } finally {
      setIsRefreshingWalletDetails(false);
    }
  }, [isPasskeyConnected, smartAccountAddress]);

  useEffect(() => {
    void refreshWalletDetails();
  }, [refreshWalletDetails]);

  if (!isSupported) {
    return (
      <section className="w-full rounded-hr-lg border border-line bg-surface p-5">
        <div className="flex items-start gap-3">
          <IconTile icon={KeyRound} tone="warning" />
          <div>
            <h3 className="text-card-title text-ink">Passkeys Not Supported</h3>
            <p className="mt-1 text-body-sm text-ink-2">
              Passkeys are not supported on this browser or device. Please use a compatible browser
              with WebAuthn support.
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (!hasConfig) {
    return (
      <section className="w-full rounded-hr-lg border border-line bg-surface p-5">
        <div className="flex items-start gap-3">
          <IconTile icon={KeyRound} tone="danger" />
          <div>
            <h3 className="text-card-title text-ink">Configuration Missing</h3>
            <p className="mt-1 text-body-sm text-ink-2">
              Passkey account setup is not configured. Please contact support to enable this
              feature.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="passkey-account-title"
      className="w-full overflow-hidden rounded-hr-lg border border-line bg-surface p-5"
    >
      <div className="flex w-full flex-col items-start gap-4">
        <div className="flex w-full items-center gap-3">
          <IconTile icon={KeyRound} tone="accent" />
          <div className="min-w-0 flex-1">
            <h3 id="passkey-account-title" className="text-card-title text-ink">
              Passkey Smart Account
            </h3>
            <p className="text-caption text-ink-3">Secure device-backed account</p>
          </div>
        </div>

        <div className="w-full min-w-0">
          {isPasskeyConnected && smartAccountAddress ? (
            <div className="w-full space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone="info">Smart Account</StatusBadge>
                <StatusBadge className="font-mono">{STELLAR_NETWORK}</StatusBadge>
              </div>

              <div className="overflow-hidden rounded-hr-md border border-line bg-surface-sunken">
                <div className="border-b border-line px-4 py-4">
                  <p className="text-caption text-ink-2">Account Address</p>
                  <div className="mt-3 flex items-center gap-2">
                    <p className="min-w-0 flex-1 text-sm font-medium break-all text-ink">
                      {smartAccountAddress}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => void handleCopy()}
                      aria-label="Copy passkey account address"
                      className="h-9 w-9 shrink-0"
                    >
                      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-3 divide-x divide-line">
                  <div className="p-4">
                    <p className="text-caption text-ink-2">XLM Balance</p>
                    <p className="mt-1 text-base font-bold wrap-break-word text-ink">
                      {formatNativeBalance(nativeBalance)}
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-caption text-ink-2">{stablecoinConfig.symbol} Balance</p>
                    <p className="mt-1 text-base font-bold wrap-break-word text-ink">
                      {formatSmartBalance(
                        stablecoinBalance,
                        stablecoinConfig.symbol,
                        stablecoinConfig.decimals,
                      )}
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-caption text-ink-2">Fee Readiness</p>
                    <p className="mt-1 text-sm font-bold wrap-break-word text-ink">
                      {formatFeePath(feeReadiness)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="overflow-hidden rounded-hr-md border border-line bg-surface-sunken">
                <div className="flex flex-col items-start justify-between gap-4 border-b border-line px-5 py-4 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-caption text-ink-2">Passkey Execution Status</p>
                    <p className="mt-1 text-sm font-semibold text-ink">
                      {feeReadiness?.canExecute ? "Ready to execute payment hold" : "Not ready"}
                    </p>
                  </div>
                  <StatusBadge tone={feeReadiness?.canExecute ? "success" : "warning"}>
                    {feeReadiness?.canExecute ? "Ready" : "Pending"}
                  </StatusBadge>
                </div>
                <div className="grid gap-0 divide-y divide-line text-sm md:grid-cols-2 md:divide-x md:divide-y-0">
                  <div className="space-y-4 p-5">
                    <div>
                      <p className="text-caption text-ink-2">Wallet Mode</p>
                      <p className="mt-1 font-medium text-ink">{activeWalletMode}</p>
                    </div>
                    <div>
                      <p className="text-caption text-ink-2">Type</p>
                      <p className="mt-1 font-medium text-ink">passkey account</p>
                    </div>
                    <div>
                      <p className="text-caption text-ink-2">Network</p>
                      <p className="mt-1 font-medium text-ink">
                        {feeReadiness?.network ?? STELLAR_NETWORK}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-4 p-5">
                    <div>
                      <p className="text-caption text-ink-2">Classic Source</p>
                      <p className="mt-1 text-xs font-medium break-all text-ink">
                        {feeReadiness?.classicSourceAddress ?? "Not available"}
                      </p>
                    </div>
                    <div>
                      <p className="text-caption text-ink-2">Funded</p>
                      <p className="mt-1 font-medium text-ink">
                        {feeReadiness?.classicSourceIsFunded ? (
                          <span className="text-success-text">Funded</span>
                        ) : (
                          <span className="text-danger-text">Not funded</span>
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-caption text-ink-2">Digital Dollar Readiness</p>
                      <p className="mt-1 font-medium text-ink">
                        {stablecoinBalance.balance === null
                          ? "Balance unreadable. Funding actions will check balance when possible."
                          : `${fromTokenUnits(
                              stablecoinBalance.balance,
                              stablecoinConfig.decimals,
                            )} ${stablecoinConfig.symbol}`}
                      </p>
                    </div>
                  </div>
                </div>
                <div
                  className={`border-t px-5 py-4 text-body-sm font-medium ${
                    feeReadiness?.canExecute
                      ? "border-success-line bg-success-soft text-success-text"
                      : "border-warning-line bg-warning-soft text-warning-text"
                  }`}
                >
                  <p className="leading-relaxed wrap-break-word">
                    {getReadinessCopy(feeReadiness)}
                  </p>
                  {feeReadiness?.network === "mainnet" && feeReadiness.feePath === "missing" ? (
                    <p className="mt-2">
                      Friendbot is not available on mainnet. Ensure the classic source account has
                      XLM for fees.
                    </p>
                  ) : null}
                  {feeReadiness?.missingReasons.slice(1).map((reason) => (
                    <p key={reason} className="mt-2">
                      {reason}
                    </p>
                  ))}
                </div>
              </div>

              {feeReadiness && !feeReadiness.canExecute ? (
                <Notice tone="warning" title="Cannot Send at This Time">
                  <p className="wrap-break-word">{feeReadiness.reason}</p>
                </Notice>
              ) : null}

              <div className="space-y-3 pt-2">
                {/* Primary Action */}
                <Button
                  type="button"
                  variant="primary"
                  className="h-10 w-full rounded-full"
                  onClick={() => setShowSendPanel((currentValue) => !currentValue)}
                  disabled={Boolean(feeReadiness && !feeReadiness.canExecute)}
                >
                  <Send className="mr-2 h-4 w-4" aria-hidden="true" />
                  Send Funds
                </Button>

                {/* Utility Actions */}
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1 font-medium"
                    onClick={() => void refreshWalletDetails()}
                    disabled={isRefreshingWalletDetails}
                    title="Refresh Balances and Status"
                  >
                    <RefreshCw
                      className={`mr-1.5 h-4 w-4 ${isRefreshingWalletDetails ? "animate-spin" : ""}`}
                      aria-hidden="true"
                    />
                    <span className="hidden sm:inline">
                      {isRefreshingWalletDetails ? "Refreshing..." : "Refresh"}
                    </span>
                    <span className="sm:hidden">
                      {isRefreshingWalletDetails ? "..." : "Refresh"}
                    </span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1 font-medium"
                    onClick={() => void runPasskeyUiAction(reconnectPasskeyAccount)}
                    disabled={isCreating || isReconnecting || isRestoring}
                    title="Switch to Another Passkey Account"
                  >
                    <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    <span>Switch</span>
                  </Button>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" size="icon" variant="outline" title="More Options">
                        <MoreVertical className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>

                    <DropdownMenuContent align="end" className="w-48">
                      {walletState.isConnected && walletState.walletAddress ? (
                        <DropdownMenuItem onClick={() => setActiveWalletMode("external_wallet")}>
                          <Wallet className="mr-2 h-4 w-4" aria-hidden="true" />
                          <span>Use External Wallet</span>
                        </DropdownMenuItem>
                      ) : null}

                      <DropdownMenuItem
                        onClick={() => void disconnectPasskeyAccount()}
                        className="text-xs text-danger-text focus:text-danger-text"
                      >
                        <LogOut className="mr-2 h-3 w-3" aria-hidden="true" />
                        <span>Disconnect Account</span>
                      </DropdownMenuItem>

                      <DropdownMenuItem
                        onClick={() => void clearLocalPasskeySession()}
                        className="text-xs text-danger-text focus:text-danger-text"
                      >
                        <Trash2 className="mr-2 h-3 w-3" aria-hidden="true" />
                        <span>Clear Session</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              {showSendPanel ? (
                <PasskeySendTokenPanel
                  smartAccountAddress={smartAccountAddress}
                  isPasskeyConnected={isPasskeyConnected}
                  stablecoinBalanceAtomic={stablecoinBalance.balance}
                  xlmBalanceAtomic={nativeBalance.balance}
                  onTransferSettled={refreshWalletDetails}
                  onClose={() => setShowSendPanel(false)}
                />
              ) : null}

              <WalletTransferActivity walletAddress={smartAccountAddress} />
            </div>
          ) : (
            <div className="w-full space-y-4">
              <p className="text-body-sm text-ink-2">
                Secure your account with your device's biometric or PIN. No seed phrases needed.
              </p>
              {isCreating ? (
                <Notice tone="info">Creating account... Follow your device prompt.</Notice>
              ) : null}
              {isReconnecting ? (
                <Notice tone="info">Reconnecting... Follow your device prompt.</Notice>
              ) : null}
              {isRestoring ? <Notice tone="info">Restoring your session...</Notice> : null}
              <div className="flex flex-wrap gap-3 pt-2">
                <Button
                  type="button"
                  onClick={() => void runPasskeyUiAction(createPasskeyAccount)}
                  disabled={isCreating || isReconnecting || isRestoring}
                  className="min-w-max flex-1 rounded-full font-semibold"
                >
                  <KeyRound className="mr-2 h-4 w-4" aria-hidden="true" />
                  Create Account
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void runPasskeyUiAction(reconnectPasskeyAccount)}
                  disabled={isCreating || isReconnecting || isRestoring}
                  className="min-w-max flex-1 rounded-full font-semibold"
                >
                  <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
                  Reconnect
                </Button>
              </div>
              {error ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void clearLocalPasskeySession()}
                  disabled={isCreating || isReconnecting || isRestoring}
                  className="w-full rounded-full font-medium text-danger-text hover:bg-danger-soft hover:text-danger-text"
                >
                  <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                  Clear Session and Retry
                </Button>
              ) : null}
            </div>
          )}

          {error ? (
            <Notice
              tone="danger"
              className="mt-4"
              action={
                <Button type="button" variant="outline" size="sm" onClick={clearPasskeyError}>
                  Clear
                </Button>
              }
            >
              {error}
            </Notice>
          ) : null}
        </div>
      </div>

      <Dialog open={isContractPickerOpen} onOpenChange={(open) => !open && dismissContractPicker()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-section-title text-ink">
              Select Passkey Account
            </DialogTitle>
            <DialogDescription className="text-sm">
              This passkey can connect to multiple accounts. Choose the one you want to use.
            </DialogDescription>
          </DialogHeader>
          <div className="p-4">
            <p className="text-caption text-ink-2">Fee Path</p>
            <p className="mt-1 text-base font-bold wrap-break-word text-ink">
              {formatFeePath(feeReadiness)}
            </p>
          </div>
          {/* Contract selection list */}
          <div className="max-h-96 space-y-3 overflow-y-auto">
            {discoveredContracts.map((contract) => (
              <button
                key={contract.contract_id}
                type="button"
                className="w-full rounded-hr-md border border-line bg-surface p-4 text-left transition-colors hover:border-accent-line hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                aria-label={`Select contract ${contract.contract_id}`}
                onClick={() =>
                  void runPasskeyUiAction(() =>
                    selectDiscoveredPasskeyContract(contract.contract_id),
                  )
                }
              >
                <div className="flex items-start justify-between">
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-sm font-semibold break-all text-ink">
                      {contract.contract_id}
                    </p>
                    <p className="mt-2 text-xs text-ink-2">
                      {contract.context_rule_count} rule
                      {contract.context_rule_count === 1 ? "" : "s"} •{" "}
                      {contract.external_signer_count + contract.delegated_signer_count} signer
                      {contract.external_signer_count + contract.delegated_signer_count === 1
                        ? ""
                        : "s"}{" "}
                      • Ledger {contract.last_seen_ledger}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>
          <DialogFooter showCloseButton>
            <span className="text-xs text-ink-3">
              Current: {smartAccountAddress ? shortenWalletAddress(smartAccountAddress) : "none"}
            </span>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
