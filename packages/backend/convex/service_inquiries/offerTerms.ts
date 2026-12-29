import type { TServiceOfferTerms } from "./schema";

import { BadRequestError } from "../_shared/errors";
import { resolveStablecoinEscrowAssetId } from "../_shared/escrowAssets";

const MAX_TOKEN_UNITS = 2n ** 127n - 1n;
const TOKEN_UNIT_SCALE = 10n;
const REVIEW_DAY_SECONDS = 86_400;
const MIN_REVIEW_DAYS = 1;
const MAX_REVIEW_DAYS = 30;
const MIN_DEADLINE_LEAD_MS = 30 * 60 * 1_000;
const MAX_DATE_MS = 8.64e15;
const DEFAULT_STABLECOIN_DECIMALS = 7;
const NATIVE_XLM_DECIMALS = 7;

type TConfiguredOfferAsset = {
  contractId: string;
  decimals: number;
};

function getStablecoinDecimals(): number {
  const rawValue = process.env.NEXT_PUBLIC_STABLECOIN_DECIMALS?.trim();
  if (!rawValue) return DEFAULT_STABLECOIN_DECIMALS;

  const value = Number(rawValue);
  return Number.isInteger(value) && value >= 0 && value <= 18 ? value : DEFAULT_STABLECOIN_DECIMALS;
}

function resolveConfiguredOfferAsset(assetContractId: string): TConfiguredOfferAsset {
  const contractId = assetContractId.trim();
  if (!/^C[A-Z2-7]{55}$/.test(contractId)) {
    throw new BadRequestError("Payment asset must be a Stellar contract ID.");
  }

  let stablecoinContractId: string | null = null;
  try {
    stablecoinContractId = resolveStablecoinEscrowAssetId(
      process.env.NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID,
    );
  } catch {
    // A malformed stablecoin setting should not prevent a separately configured XLM asset.
  }
  if (stablecoinContractId && contractId === stablecoinContractId) {
    return { contractId, decimals: getStablecoinDecimals() };
  }

  const nativeXlmContractId = process.env.NEXT_PUBLIC_NATIVE_XLM_TOKEN_CONTRACT_ID?.trim();
  if (nativeXlmContractId && contractId === nativeXlmContractId) {
    return { contractId, decimals: NATIVE_XLM_DECIMALS };
  }

  throw new BadRequestError("Choose a payment asset configured for this deployment.");
}

function formatTokenUnits(tokenUnits: bigint, decimals: number): string {
  if (decimals === 0) return tokenUnits.toString();

  const scale = TOKEN_UNIT_SCALE ** BigInt(decimals);
  const whole = tokenUnits / scale;
  const fractional = (tokenUnits % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return fractional ? `${whole}.${fractional}` : whole.toString();
}

function parsePositiveAmount(amount: string, decimals: number): string {
  const value = amount.trim();
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) {
    throw new BadRequestError("Amount must be a positive decimal string.");
  }

  const wholePart = match[1]!;
  const fractionalPart = match[2] ?? "";
  if (fractionalPart.length > decimals) {
    throw new BadRequestError(`Amount supports up to ${decimals} decimal places.`);
  }

  const scale = TOKEN_UNIT_SCALE ** BigInt(decimals);
  const tokenUnits =
    BigInt(wholePart) * scale + BigInt(fractionalPart.padEnd(decimals, "0") || "0");
  if (tokenUnits <= 0n) {
    throw new BadRequestError("Amount must be greater than zero.");
  }
  if (tokenUnits > MAX_TOKEN_UNITS) {
    throw new BadRequestError("Amount exceeds the Soroban token limit.");
  }

  return formatTokenUnits(tokenUnits, decimals);
}

export function normalizeServiceOfferTermsForReplay(terms: TServiceOfferTerms): TServiceOfferTerms {
  const amount = terms.amount.trim();
  const decimalMatch = /^(\d+)(?:\.(\d+))?$/.exec(amount);
  const comparableAmount = decimalMatch
    ? `${decimalMatch[1]!.replace(/^0+(?=\d)/, "") || "0"}${
        (decimalMatch[2] ?? "").replace(/0+$/, "")
          ? `.${(decimalMatch[2] ?? "").replace(/0+$/, "")}`
          : ""
      }`
    : amount;

  return {
    scope: terms.scope.trim(),
    deliverables: terms.deliverables.trim(),
    amount: comparableAmount,
    assetContractId: terms.assetContractId.trim(),
    deliveryDeadlineAt: terms.deliveryDeadlineAt,
    reviewWindowSeconds: terms.reviewWindowSeconds,
  };
}

export function serviceOfferTermsMatch(left: TServiceOfferTerms, right: TServiceOfferTerms) {
  const normalizedLeft = normalizeServiceOfferTermsForReplay(left);
  const normalizedRight = normalizeServiceOfferTermsForReplay(right);
  return (
    normalizedLeft.scope === normalizedRight.scope &&
    normalizedLeft.deliverables === normalizedRight.deliverables &&
    normalizedLeft.amount === normalizedRight.amount &&
    normalizedLeft.assetContractId === normalizedRight.assetContractId &&
    normalizedLeft.deliveryDeadlineAt === normalizedRight.deliveryDeadlineAt &&
    normalizedLeft.reviewWindowSeconds === normalizedRight.reviewWindowSeconds
  );
}

export function validateAndNormalizeServiceOfferTerms(
  terms: TServiceOfferTerms,
  now: number,
): TServiceOfferTerms {
  const scope = terms.scope.trim();
  if (scope.length < 1 || scope.length > 2_000) {
    throw new BadRequestError("Scope must be 1 to 2,000 characters.");
  }

  const deliverables = terms.deliverables.trim();
  if (deliverables.length < 1 || deliverables.length > 2_000) {
    throw new BadRequestError("Deliverables must be 1 to 2,000 characters.");
  }

  const asset = resolveConfiguredOfferAsset(terms.assetContractId);
  const amount = parsePositiveAmount(terms.amount, asset.decimals);

  if (
    !Number.isSafeInteger(terms.deliveryDeadlineAt) ||
    terms.deliveryDeadlineAt <= 0 ||
    terms.deliveryDeadlineAt > MAX_DATE_MS ||
    terms.deliveryDeadlineAt < now + MIN_DEADLINE_LEAD_MS
  ) {
    throw new BadRequestError("Delivery deadline must be at least 30 minutes in the future.");
  }

  const reviewDays = terms.reviewWindowSeconds / REVIEW_DAY_SECONDS;
  if (
    !Number.isInteger(terms.reviewWindowSeconds) ||
    !Number.isInteger(reviewDays) ||
    reviewDays < MIN_REVIEW_DAYS ||
    reviewDays > MAX_REVIEW_DAYS
  ) {
    throw new BadRequestError("Review window must be a whole number of days from 1 to 30.");
  }

  return {
    scope,
    deliverables,
    amount,
    assetContractId: asset.contractId,
    deliveryDeadlineAt: terms.deliveryDeadlineAt,
    reviewWindowSeconds: terms.reviewWindowSeconds,
  };
}
