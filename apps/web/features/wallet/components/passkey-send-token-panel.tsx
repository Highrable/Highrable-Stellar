"use client";

import { STELLAR_NETWORK } from "@/core/config/stellar-contracts";
import { fromTokenUnits } from "@/core/stellar/amounts";
import { getEscrowAssetBySymbol } from "@/core/stellar/payment-assets";
import { stablecoinConfig } from "@/core/stellar/stablecoin-config";
import { usePasskeySmartWalletTransfer } from "@/features/wallet/hooks/use-passkey-smart-wallet-transfer";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { Button } from "@repo/ui/components/ui/button";
import { Input } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import { cn } from "@repo/ui/lib/utils";
import { ArrowRight, ExternalLink, KeyRound, Loader2, Send } from "lucide-react";
import { useEffect } from "react";

interface IPasskeySendTokenPanelProps {
  readonly smartAccountAddress: string;
  readonly isPasskeyConnected: boolean;
  readonly stablecoinBalanceAtomic: bigint | null;
  readonly xlmBalanceAtomic: bigint | null;
  readonly onTransferSettled: () => Promise<void> | void;
  readonly onClose: () => void;
}

function formatAddress(address: string): string {
  return `${address.slice(0, 8)}...${address.slice(-8)}`;
}

export function PasskeySendTokenPanel({
  smartAccountAddress,
  isPasskeyConnected,
  stablecoinBalanceAtomic,
  xlmBalanceAtomic,
  onTransferSettled,
  onClose,
}: IPasskeySendTokenPanelProps) {
  const transfer = usePasskeySmartWalletTransfer({
    smartAccountAddress,
    isPasskeyConnected,
    stablecoinBalanceAtomic,
    xlmBalanceAtomic,
    onTransferSettled,
  });

  useEffect(() => {
    void transfer.refreshReadiness();
  }, [transfer.refreshReadiness]);

  const nativeXlmAsset = getEscrowAssetBySymbol("XLM");
  const xlmTransfersEnabled = Boolean(nativeXlmAsset?.isConfigured);
  const selectedAssetSymbol = transfer.draft.asset === "XLM" ? "XLM" : stablecoinConfig.symbol;
  const selectedAssetDecimals =
    transfer.draft.asset === "XLM" ? (nativeXlmAsset?.decimals ?? 7) : stablecoinConfig.decimals;
  const selectedBalanceAtomic =
    transfer.draft.asset === "XLM" ? xlmBalanceAtomic : stablecoinBalanceAtomic;
  const balanceDisplay =
    selectedBalanceAtomic === null
      ? "Unreadable"
      : `${fromTokenUnits(selectedBalanceAtomic, selectedAssetDecimals)} ${selectedAssetSymbol}`;
  const feePath =
    transfer.readiness.usesRelayer === null
      ? "Checking"
      : transfer.readiness.usesRelayer
        ? "Relayer"
        : "Source account";
  const primaryDisabled =
    transfer.step === "submitting" ||
    transfer.readiness.isChecking ||
    !transfer.readiness.canSend ||
    !transfer.validation.isValid;

  if (transfer.step === "confirm") {
    return (
      <section className="overflow-hidden rounded-hr-lg border border-line bg-surface">
        {/* Header */}
        <div className="border-b border-line bg-surface-sunken px-5 py-4">
          <h3 className="text-card-title font-semibold text-ink">Confirm Transfer</h3>
          <p className="mt-0.5 text-body-sm text-ink-2">Review before passkey approval.</p>
        </div>

        <div className="space-y-5 p-5">
          <dl className="grid gap-4 rounded-hr-md border border-line p-4 sm:grid-cols-2">
            <div>
              <dt className="text-caption text-ink-3">Asset</dt>
              <dd className="mt-1 text-body-sm font-semibold text-ink">{selectedAssetSymbol}</dd>
            </div>
            <div>
              <dt className="text-caption text-ink-3">Amount</dt>
              <dd className="mt-1 text-body-sm font-semibold text-ink">
                {transfer.draft.amount} {selectedAssetSymbol}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-ink-3">From</dt>
              <dd className="mt-1 font-mono text-caption break-all text-ink">
                {formatAddress(smartAccountAddress)}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-ink-3">Recipient</dt>
              <dd className="mt-1 font-mono text-caption break-all text-ink">
                {formatAddress(transfer.draft.recipientAddress.trim().toUpperCase())}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-ink-3">Recipient Type</dt>
              <dd className="mt-1 text-body-sm text-ink">
                {transfer.validation.recipientType === "contract_account"
                  ? "Passkey Account"
                  : "External Wallet"}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-ink-3">Network</dt>
              <dd className="mt-1 text-body-sm text-ink">{STELLAR_NETWORK}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-caption text-ink-3">Estimated Fee Path</dt>
              <dd className="mt-1 text-body-sm text-ink">
                {feePath}
                {transfer.readiness.feeSourceAddress
                  ? ` (${formatAddress(transfer.readiness.feeSourceAddress)})`
                  : ""}
              </dd>
            </div>
          </dl>

          <Notice tone="warning">
            Transfers are irreversible. Only approve if the recipient and amount are correct.
          </Notice>

          <div className="flex flex-wrap gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              className="rounded-full border-line font-semibold"
              onClick={() => transfer.updateDraft({})}
            >
              Back
            </Button>
            <Button
              type="button"
              className="rounded-full font-semibold"
              onClick={() => void transfer.submitTransfer()}
            >
              <KeyRound className="mr-2 h-4 w-4" aria-hidden="true" />
              Approve with Passkey
            </Button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-hr-lg border border-line bg-surface">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-sunken px-5 py-4">
        <div>
          <h3 className="text-card-title font-semibold text-ink">Send Token</h3>
          <p className="mt-0.5 text-body-sm text-ink-2">Passkey account transfer</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClose}
          className="rounded-full font-medium text-ink-2 hover:text-ink"
        >
          Close
        </Button>
      </div>

      <div className="space-y-5 p-5">
        {!transfer.readiness.canSend && transfer.readiness.reason ? (
          <Notice tone="warning">{transfer.readiness.reason}</Notice>
        ) : null}

        {/* Asset + Recipient row */}
        <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
          <div className="space-y-2">
            <Label htmlFor="passkey-transfer-asset" className="text-label font-semibold text-ink">
              Asset
            </Label>
            <Select
              value={transfer.draft.asset}
              onValueChange={(value) =>
                transfer.updateDraft({ asset: value === "XLM" ? "XLM" : "USDC" })
              }
            >
              <SelectTrigger id="passkey-transfer-asset" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="USDC">{stablecoinConfig.symbol}</SelectItem>
                <SelectItem value="XLM" disabled={!xlmTransfersEnabled}>
                  XLM
                </SelectItem>
              </SelectContent>
            </Select>
            {!xlmTransfersEnabled ? (
              <p className="text-caption text-ink-3">
                XLM transfers require NEXT_PUBLIC_NATIVE_XLM_TOKEN_CONTRACT_ID.
              </p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label
              htmlFor="passkey-transfer-recipient"
              className="text-label font-semibold text-ink"
            >
              Recipient
            </Label>
            <Input
              id="passkey-transfer-recipient"
              value={transfer.draft.recipientAddress}
              onChange={(event) =>
                transfer.updateDraft({ recipientAddress: event.target.value.trim().toUpperCase() })
              }
              spellCheck={false}
              placeholder="G... or C..."
              className="font-mono text-caption"
            />
          </div>
        </div>

        {/* Amount + Balance row */}
        <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
          <div className="space-y-2">
            <Label htmlFor="passkey-transfer-amount" className="text-label font-semibold text-ink">
              Amount
            </Label>
            <Input
              id="passkey-transfer-amount"
              inputMode="decimal"
              value={transfer.draft.amount}
              onChange={(event) => transfer.updateDraft({ amount: event.target.value.trim() })}
              placeholder="0.00"
              className="font-mono"
            />
          </div>
          <div className="rounded-hr-md border border-line bg-surface-sunken px-4 py-3">
            <p className="text-caption text-ink-3">Balance</p>
            <p className="mt-1 font-mono text-body-sm font-semibold text-ink tabular-nums">
              {balanceDisplay}
            </p>
          </div>
        </div>

        {/* Info bar */}
        <div className="grid gap-2 rounded-hr-md border border-line bg-surface-sunken p-4 text-caption text-ink-2 sm:grid-cols-3">
          <p className="flex items-center gap-2">
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-(--accent-fill)"
              aria-hidden="true"
            />
            Network: {STELLAR_NETWORK}
          </p>
          <p className="flex items-center gap-2">
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-(--accent-fill)"
              aria-hidden="true"
            />
            Fee: {feePath}
          </p>
          <p className="flex items-center gap-2">
            <span
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-(--accent-fill)"
              aria-hidden="true"
            />
            Recipient:{" "}
            {transfer.validation.recipientType === "contract_account"
              ? "Smart account"
              : transfer.validation.recipientType === "classic_account"
                ? "External wallet"
                : "Invalid"}
          </p>
        </div>

        {(transfer.error ?? transfer.validation.message) ? (
          <p
            role={transfer.error ? "alert" : undefined}
            className={cn(
              "text-body-sm font-medium",
              transfer.error ? "text-danger-text" : "text-warning-text",
            )}
          >
            {transfer.error ?? transfer.validation.message}
          </p>
        ) : null}

        {transfer.step === "success" && transfer.txExplorerUrl ? (
          <Notice tone="success">
            Transfer submitted.{" "}
            <a
              href={transfer.txExplorerUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center font-semibold underline"
            >
              View Transaction
              <ExternalLink className="ml-1 h-3 w-3" aria-hidden="true" />
            </a>
          </Notice>
        ) : null}

        {transfer.step === "submitting" ? (
          <p role="status" className="flex items-center gap-2 text-body-sm text-ink-2">
            <Loader2
              className="h-4 w-4 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
            Waiting for passkey approval and Stellar confirmation.
          </p>
        ) : null}

        {/* Actions */}
        <div className="flex flex-wrap gap-3 pt-1">
          <Button
            type="button"
            className="rounded-full font-semibold"
            disabled={primaryDisabled}
            onClick={transfer.prepareConfirmation}
          >
            <Send className="mr-2 h-4 w-4" aria-hidden="true" />
            Send
            <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="outline"
            className="rounded-full border-line font-semibold"
            onClick={() => void transfer.refreshReadiness()}
          >
            Refresh Readiness
          </Button>
        </div>
      </div>
    </section>
  );
}
