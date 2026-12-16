const STELLAR_DECIMALS = 7;
const UNIT = 10 ** STELLAR_DECIMALS;
const FULL_SHARE_BPS = 10_000n;

export interface ISettlementPreview {
  /** Freelancer's share as a percentage, e.g. 43.21. */
  readonly freelancerPercent: number;
  readonly clientPercent: number;
  /** Amounts in display units, or null when the amount on hold is unknown. */
  readonly freelancerAmount: number | null;
  readonly clientAmount: number | null;
  readonly totalAmount: number | null;
}

/**
 * Preview of who gets what, for display only. Mirrors the escrow contract:
 * the freelancer amount is floored at 7 decimal places and the client gets
 * the remainder. The contract still decides the final split.
 */
export function getSettlementPreview(
  totalAmount: number | null | undefined,
  freelancerShareBps: number,
): ISettlementPreview {
  const freelancerPercent = freelancerShareBps / 100;
  const clientPercent = (10_000 - freelancerShareBps) / 100;

  if (
    typeof totalAmount !== "number" ||
    !Number.isFinite(totalAmount) ||
    totalAmount < 0 ||
    !Number.isSafeInteger(freelancerShareBps) ||
    freelancerShareBps < 0 ||
    freelancerShareBps > 10_000
  ) {
    return {
      freelancerPercent,
      clientPercent,
      freelancerAmount: null,
      clientAmount: null,
      totalAmount:
        typeof totalAmount === "number" && Number.isFinite(totalAmount) ? totalAmount : null,
    };
  }

  const totalUnits = BigInt(Math.round(totalAmount * UNIT));
  const freelancerUnits = (totalUnits * BigInt(freelancerShareBps)) / FULL_SHARE_BPS;
  const clientUnits = totalUnits - freelancerUnits;

  return {
    freelancerPercent,
    clientPercent,
    freelancerAmount: Number(freelancerUnits) / UNIT,
    clientAmount: Number(clientUnits) / UNIT,
    totalAmount: Number(totalUnits) / UNIT,
  };
}
