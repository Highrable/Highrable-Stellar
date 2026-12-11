interface ITransactionStatusBannerProps {
  readonly error: string | null;
  readonly success: string | null;
  readonly txExplorerUrl: string | null;
}

export function TransactionStatusBanner({
  error,
  success,
  txExplorerUrl,
}: ITransactionStatusBannerProps) {
  if (!error && !success && !txExplorerUrl) {
    return null;
  }

  return (
    <div
      className="mt-4 space-y-2"
      role="region"
      aria-live="polite"
      aria-label="Transaction status"
    >
      {error ? (
        <p
          className="rounded-hr-md border border-danger-line bg-danger-soft px-3 py-2.5 text-body-sm text-danger-text"
          role="alert"
          aria-atomic="true"
        >
          {error}
        </p>
      ) : null}
      {success ? (
        <p
          className="rounded-hr-md border border-success-line bg-success-soft px-3 py-2.5 text-body-sm text-success-text"
          role="status"
          aria-atomic="true"
        >
          {success}
        </p>
      ) : null}
      {txExplorerUrl ? (
        <a
          href={txExplorerUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex text-sm font-medium text-accent-text hover:underline"
          aria-label="View transaction in Stellar Testnet Explorer (opens in new window)"
        >
          View transaction on Stellar
        </a>
      ) : null}
    </div>
  );
}
