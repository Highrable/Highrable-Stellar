import {
  formatEscrowAssetAmount,
  parseEscrowAssetAmount,
  requireSupportedEscrowAsset,
  type TEscrowPaymentAsset,
} from "@/core/stellar/payment-assets";
import { parseDatetimeLocalValue, validateDeadlineTimestamp } from "@/features/deadlines/lib";

import type { TProposeServiceInquiryOfferArgs } from "@repo/convex-client";

/**
 * Custom offer term contract (Sprint 2 Deliverable 3, C02).
 *
 * The form keeps every value as typed text. `getServiceOfferFieldErrors` turns
 * it into `TServiceOfferTerms`, which `toServiceOfferProposalTerms` maps to the
 * proposal mutation's field names and units.
 * These checks help the freelancer; the server must repeat all of them.
 */

/** Text limits are counted after trimming. The review window is in whole days. */
export const SERVICE_OFFER_LIMITS = {
  scope: { max: 2000 },
  deliverables: { max: 2000 },
  reviewWindowDays: { min: 1, max: 30 },
} as const;

/** The escrow contract stores amounts as `i128` token units. */
const MAX_TOKEN_UNITS = 2n ** 127n - 1n;

const SECONDS_PER_DAY = 86_400;

export type TServiceOfferFormValues = {
  readonly scope: string;
  readonly deliverables: string;
  readonly amount: string;
  readonly assetContractId: string;
  /** `datetime-local` value in the freelancer's own timezone. */
  readonly deadlineAt: string;
  readonly reviewWindowDays: string;
};

export type TServiceOfferTerms = {
  readonly scope: string;
  readonly deliverables: string;
  /** Exact decimal string in whole asset units. Never convert it to a number. */
  readonly amount: string;
  readonly assetContractId: string;
  /** Unix milliseconds. */
  readonly deadlineAt: number;
  readonly reviewWindowDays: number;
};

export type TServiceOfferField = keyof TServiceOfferFormValues;
export type TServiceOfferFieldErrors = Partial<Record<TServiceOfferField, string>>;

/** Matches the order of the controls, so focus lands on the first visible error. */
export const SERVICE_OFFER_FIELDS: readonly TServiceOfferField[] = [
  "scope",
  "deliverables",
  "amount",
  "assetContractId",
  "deadlineAt",
  "reviewWindowDays",
];

export const EMPTY_SERVICE_OFFER_VALUES: TServiceOfferFormValues = {
  scope: "",
  deliverables: "",
  amount: "",
  assetContractId: "",
  deadlineAt: "",
  reviewWindowDays: "",
};

export type TServiceOfferFieldErrorsResult =
  | { readonly success: true; readonly data: TServiceOfferTerms }
  | { readonly success: false; readonly fieldErrors: TServiceOfferFieldErrors };

function getTextError(label: string, value: string, max: number): string | undefined {
  if (!value) return `Enter the ${label.toLowerCase()}.`;
  if (value.length > max) {
    return `${label} must be ${max.toLocaleString("en-US")} characters or fewer.`;
  }
  return undefined;
}

function findSupportedAsset(contractId: string): TEscrowPaymentAsset | null {
  try {
    return requireSupportedEscrowAsset(contractId);
  } catch {
    return null;
  }
}

function parseAmount(
  asset: TEscrowPaymentAsset,
  value: string,
): { readonly amount: string } | { readonly error: string } {
  let tokenUnits: bigint;
  try {
    tokenUnits = parseEscrowAssetAmount(asset, value);
  } catch {
    // The shared helper's message always says "Stablecoin", even for XLM.
    return {
      error: `Enter an amount above 0 with up to ${asset.decimals} decimal places, e.g. 250.50.`,
    };
  }
  if (tokenUnits > MAX_TOKEN_UNITS) return { error: "Amount is too large. Enter a smaller one." };
  return { amount: formatEscrowAssetAmount(asset, tokenUnits) };
}

function parseReviewWindowDays(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const days = Number(trimmed);
  const { min, max } = SERVICE_OFFER_LIMITS.reviewWindowDays;
  return days >= min && days <= max ? days : null;
}

/** Returns sanitized terms, or the first message per field. */
export function getServiceOfferFieldErrors(
  values: TServiceOfferFormValues,
  now = Date.now(),
): TServiceOfferFieldErrorsResult {
  const fieldErrors: TServiceOfferFieldErrors = {};

  // Plain text: trimmed only, so line breaks are kept.
  const scope = values.scope.trim();
  const scopeError = getTextError("Scope", scope, SERVICE_OFFER_LIMITS.scope.max);
  if (scopeError) fieldErrors.scope = scopeError;

  const deliverables = values.deliverables.trim();
  const deliverablesError = getTextError(
    "Deliverables",
    deliverables,
    SERVICE_OFFER_LIMITS.deliverables.max,
  );
  if (deliverablesError) fieldErrors.deliverables = deliverablesError;

  const asset = findSupportedAsset(values.assetContractId);
  let amount: string | null = null;
  if (!asset) {
    fieldErrors.assetContractId = "Choose a supported payment asset.";
    // Precision depends on the asset, so only a missing amount can be reported here.
    if (!values.amount.trim()) fieldErrors.amount = "Enter an amount above 0.";
  } else {
    const parsed = parseAmount(asset, values.amount);
    if ("error" in parsed) fieldErrors.amount = parsed.error;
    else amount = parsed.amount;
  }

  const deadlineAt = parseDatetimeLocalValue(values.deadlineAt);
  const deadlineError = validateDeadlineTimestamp(deadlineAt, now);
  if (deadlineError) fieldErrors.deadlineAt = deadlineError;

  const reviewWindowDays = parseReviewWindowDays(values.reviewWindowDays);
  if (reviewWindowDays === null) {
    const { min, max } = SERVICE_OFFER_LIMITS.reviewWindowDays;
    fieldErrors.reviewWindowDays = `Enter a whole number of days from ${min} to ${max}.`;
  }

  if (
    Object.keys(fieldErrors).length > 0 ||
    !asset ||
    amount === null ||
    deadlineAt === null ||
    reviewWindowDays === null
  ) {
    return { success: false, fieldErrors };
  }

  return {
    success: true,
    data: {
      scope,
      deliverables,
      amount,
      assetContractId: asset.tokenContractId,
      deadlineAt,
      reviewWindowDays,
    },
  };
}

/** Lists every field: the mutation rejects unknown ones. */
export function toServiceOfferProposalTerms(
  terms: TServiceOfferTerms,
): TProposeServiceInquiryOfferArgs["terms"] {
  return {
    scope: terms.scope,
    deliverables: terms.deliverables,
    amount: terms.amount,
    assetContractId: terms.assetContractId,
    deliveryDeadlineAt: terms.deadlineAt,
    reviewWindowSeconds: terms.reviewWindowDays * SECONDS_PER_DAY,
  };
}

export type TServiceOfferDeadlineLabel = {
  /** Viewer's local time, with its zone. */
  readonly local: string;
  readonly utc: string;
};

function formatInTimeZone(timestamp: number, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
    timeZone,
  }).format(timestamp);
}

/** One instant in local time and UTC, so both participants can compare it. */
export function formatOfferDeadline(
  timestamp: number,
  timeZone?: string,
): TServiceOfferDeadlineLabel {
  return {
    local: formatInTimeZone(timestamp, timeZone),
    utc: formatInTimeZone(timestamp, "UTC"),
  };
}
