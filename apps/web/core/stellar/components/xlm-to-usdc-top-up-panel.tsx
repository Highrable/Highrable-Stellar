"use client";

import { getTxExplorerUrl } from "@/core/stellar/explorer";
import {
  useXlmToUsdcTopUp,
  type TUseXlmToUsdcTopUpResult,
} from "@/core/stellar/hooks/use-xlm-to-usdc-top-up";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { StatusBadge } from "@repo/ui/components/highrable/core/status-badge";
import { Button } from "@repo/ui/components/ui/button";

type TWalletType = "external_wallet" | "passkey_smart_account";

interface IXlmToUsdcTopUpPanelProps {
  readonly walletAddress?: string | null;
  readonly walletType?: TWalletType | null;
  readonly missingUsdcAmount?: string | null;
  readonly usdcBalance?: string | null;
  readonly xlmFeeBalance?: string | null;
  readonly jobAssetContractId?: string | null;
  readonly onRefreshBalance?: () => Promise<void> | void;
  readonly onFundEscrow?: () => Promise<void> | void;
  readonly canFundEscrow?: boolean;
  readonly isFundEscrowPending?: boolean;
}

function formatRoute(topUp: TUseXlmToUsdcTopUpResult): string {
  if (!topUp.quote) {
    return "XLM -> USDC";
  }

  const intermediateAssets = topUp.quote.path.map((asset) => {
    if (asset.assetType === "native") {
      return "XLM";
    }

    return asset.assetCode ?? asset.assetType;
  });

  return ["XLM", ...intermediateAssets, topUp.quote.destinationAssetCode].join(" -> ");
}

function ConversionMetric({
  label,
  value,
  className = "",
}: {
  readonly label: string;
  readonly value: string;
  readonly className?: string;
}) {
  return (
    <div className={`border-l border-line pl-4 ${className}`}>
      <dt className="text-caption text-ink-3">{label}</dt>
      <dd className="mt-1 text-body-sm font-semibold break-words text-ink">{value}</dd>
    </div>
  );
}

export function XlmToUsdcTopUpPanel({
  walletAddress,
  walletType,
  missingUsdcAmount,
  usdcBalance,
  xlmFeeBalance,
  jobAssetContractId,
  onRefreshBalance,
  onFundEscrow,
  canFundEscrow,
  isFundEscrowPending,
}: IXlmToUsdcTopUpPanelProps) {
  const topUp = useXlmToUsdcTopUp({
    walletAddress,
    walletType,
    missingUsdcAmount,
    usdcBalance,
    xlmFeeBalance,
    jobAssetContractId,
    onSuccess: onRefreshBalance,
  });
  const txExplorerUrl = topUp.lastTxHash ? getTxExplorerUrl(topUp.lastTxHash) : null;

  if (
    walletType === "passkey_smart_account" &&
    missingUsdcAmount &&
    Number(missingUsdcAmount) > 0
  ) {
    return (
      <Notice tone="warning">
        XLM to USDC conversion is currently available only for external wallets. To use this top-up
        flow, switch to Freighter or WalletConnect. Passkey smart accounts can fund escrow once they
        already hold USDC.
      </Notice>
    );
  }

  if (!topUp.isAvailable) {
    return null;
  }

  return (
    <div className="space-y-5 rounded-hr-lg border border-line bg-surface-sunken p-5">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
        <div>
          <p className="mb-1 text-caption text-ink-3">Stellar Path Payment</p>
          <h3 className="text-card-title font-semibold text-ink">Convert XLM to USDC</h3>
          <p className="mt-2 max-w-2xl text-body-sm leading-relaxed text-ink-2">
            You need more USDC to fund this payment hold. Convert XLM to USDC first, then fund the
            payment hold.
          </p>
        </div>
        <StatusBadge tone="info" className="w-fit">
          XLM -&gt; USDC
        </StatusBadge>
      </div>

      <dl className="grid gap-4 text-body-sm sm:grid-cols-2 lg:grid-cols-4">
        <ConversionMetric label="USDC Needed" value={`${missingUsdcAmount ?? "0"} USDC`} />
        <ConversionMetric
          label="Estimated XLM"
          value={`${topUp.quote?.estimatedSendAmount ?? "-"} ${topUp.quote ? "XLM" : ""}`.trim()}
        />
        <ConversionMetric
          label="Max XLM Spend"
          value={`${topUp.quote?.sendMax ?? "-"} ${topUp.quote ? "XLM" : ""}`.trim()}
        />
        <ConversionMetric label="Slippage" value="1%" />
        <ConversionMetric
          label="Route"
          value={formatRoute(topUp)}
          className="sm:col-span-2 lg:col-span-4"
        />
      </dl>

      <div className="grid gap-x-6 gap-y-2 border-t border-line pt-4 text-caption text-ink-2 sm:grid-cols-2">
        <p>Network fee not included in conversion amount.</p>
        <p>Conversion depends on available Stellar DEX liquidity.</p>
        <p>The transaction can fail if the route changes before submission.</p>
        <p>Highrable does not set the exchange rate.</p>
        <p>This conversion is external-wallet-only.</p>
      </div>

      {topUp.quoteError ? <Notice tone="danger">{topUp.quoteError}</Notice> : null}

      {topUp.executionError ? <Notice tone="danger">{topUp.executionError}</Notice> : null}

      {topUp.lastTxHash ? (
        <Notice tone="success">
          <p>Conversion submitted. Refresh your balance, then fund payment hold normally.</p>
          {txExplorerUrl ? (
            <a
              href={txExplorerUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex font-medium underline"
            >
              View Transaction
            </a>
          ) : null}
        </Notice>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={topUp.isQuoting || topUp.isExecuting}
          onClick={() => void topUp.requestQuote()}
          className="rounded-full border border-line bg-surface font-semibold text-ink hover:bg-surface-sunken disabled:cursor-not-allowed disabled:opacity-60"
        >
          {topUp.isQuoting ? "Getting Quote..." : "Get Quote"}
        </Button>
        <Button
          type="button"
          disabled={!topUp.quote || topUp.isExecuting || topUp.isQuoting}
          onClick={() => void topUp.executeTopUp().catch(() => undefined)}
          className="rounded-full font-semibold disabled:cursor-not-allowed disabled:opacity-60"
        >
          {topUp.isExecuting ? "Converting..." : "Convert XLM to USDC"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={topUp.isExecuting}
          onClick={() => void onRefreshBalance?.()}
          className="rounded-full border border-line bg-surface font-semibold text-ink hover:bg-surface-sunken disabled:cursor-not-allowed disabled:opacity-60"
        >
          Refresh Balance
        </Button>
        {canFundEscrow ? (
          <Button
            type="button"
            disabled={isFundEscrowPending}
            onClick={() => void onFundEscrow?.()}
            className="rounded-full font-semibold disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isFundEscrowPending ? "Funding Payment Hold..." : "Secure Payment"}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
