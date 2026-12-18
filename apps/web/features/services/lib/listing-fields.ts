import { z } from "zod";

import type { TStatusTone } from "@repo/ui/components/highrable/core/status-badge";

/**
 * Agreed owner service listing field contract (Sprint 2 Deliverable 1, C03).
 *
 * The Convex listing table and owner functions (C01/C02) do not exist yet, so
 * this file is the single frontend source for field names, the category
 * vocabulary and text limits. C08 swaps the summary type for the generated
 * `@repo/convex-client` return type; C01 should mirror (or correct) the
 * limits below so the frontend and backend reject the same input.
 */

export const SERVICE_CATEGORIES = [
  { value: "development", label: "Development" },
  { value: "design", label: "Design" },
  { value: "writing", label: "Writing" },
  { value: "marketing", label: "Marketing" },
  { value: "other", label: "Other" },
] as const;

export type TServiceCategory = (typeof SERVICE_CATEGORIES)[number]["value"];

const SERVICE_CATEGORY_VALUES = SERVICE_CATEGORIES.map((category) => category.value) as [
  TServiceCategory,
  ...TServiceCategory[],
];

export function getServiceCategoryLabel(category: string): string {
  return SERVICE_CATEGORIES.find((entry) => entry.value === category)?.label ?? "Other";
}

/** Text limits, counted after trimming. Mirror these in the C01 Convex validators. */
export const SERVICE_LISTING_LIMITS = {
  title: { min: 5, max: 80 },
  description: { min: 20, max: 2000 },
} as const;

const { title: TITLE, description: DESCRIPTION } = SERVICE_LISTING_LIMITS;
const TITLE_MESSAGE = `Title must be ${TITLE.min} to ${TITLE.max} characters.`;
const DESCRIPTION_MESSAGE = `Description must be ${DESCRIPTION.min} to ${DESCRIPTION.max.toLocaleString("en-US")} characters.`;

export const TServiceListingFormSchema = z.object({
  title: z
    .string()
    .transform((value) => value.trim().replace(/\s+/g, " "))
    .pipe(z.string().min(TITLE.min, TITLE_MESSAGE).max(TITLE.max, TITLE_MESSAGE)),
  category: z
    .string()
    .transform((value) => value.trim())
    .pipe(z.enum(SERVICE_CATEGORY_VALUES, { error: "Choose a category." })),
  // Plain text: trimmed only, so the owner's line breaks are kept.
  description: z
    .string()
    .transform((value) => value.trim())
    .pipe(
      z
        .string()
        .min(DESCRIPTION.min, DESCRIPTION_MESSAGE)
        .max(DESCRIPTION.max, DESCRIPTION_MESSAGE),
    ),
});

export type TServiceListingFormValues = z.input<typeof TServiceListingFormSchema>;
export type TSanitizedServiceListingFormValues = z.output<typeof TServiceListingFormSchema>;
export type TServiceListingField = keyof TServiceListingFormValues;
export type TServiceListingFieldErrors = Partial<Record<TServiceListingField, string>>;

export const SERVICE_LISTING_FIELDS: readonly TServiceListingField[] = [
  "title",
  "category",
  "description",
];

export const EMPTY_SERVICE_LISTING_VALUES: TServiceListingFormValues = {
  title: "",
  category: "",
  description: "",
};

export type TServiceListingFieldErrorsResult =
  | { readonly success: true; readonly data: TSanitizedServiceListingFormValues }
  | { readonly success: false; readonly fieldErrors: TServiceListingFieldErrors };

/** Validates form values and returns the first message per field. */
export function getServiceListingFieldErrors(
  values: TServiceListingFormValues,
): TServiceListingFieldErrorsResult {
  const parsed = TServiceListingFormSchema.safeParse(values);
  if (parsed.success) return { success: true, data: parsed.data };

  const fieldErrors: TServiceListingFieldErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && (SERVICE_LISTING_FIELDS as string[]).includes(field)) {
      fieldErrors[field as TServiceListingField] ??= issue.message;
    }
  }
  return { success: false, fieldErrors };
}

export type TServiceListingStatus = "draft" | "published";

/** The one shared status → label/tone table for listing badges. */
export const SERVICE_LISTING_STATUS: Record<
  TServiceListingStatus,
  { readonly label: string; readonly tone: TStatusTone }
> = {
  draft: { label: "Draft", tone: "neutral" },
  published: { label: "Published", tone: "success" },
};

/**
 * Row shape for the owner management list.
 * C08 replaces this with the `@repo/convex-client` return type of the C02
 * owner list query.
 */
export interface IOwnerServiceListingSummary {
  readonly id: string;
  readonly title: string;
  readonly category: TServiceCategory;
  readonly status: TServiceListingStatus;
  /** Milliseconds since epoch. */
  readonly updatedAt: number;
  readonly publishedAt?: number;
}
