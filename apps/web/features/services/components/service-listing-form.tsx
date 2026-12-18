"use client";

import {
  EMPTY_SERVICE_LISTING_VALUES,
  SERVICE_CATEGORIES,
  SERVICE_LISTING_FIELDS,
  SERVICE_LISTING_LIMITS,
  getServiceListingFieldErrors,
  type TSanitizedServiceListingFormValues,
  type TServiceListingField,
  type TServiceListingFieldErrors,
  type TServiceListingFormValues,
} from "@/features/services/lib/listing-fields";
import { Field } from "@repo/ui/components/highrable/core/field";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { TextArea, TextInput } from "@repo/ui/components/highrable/forms/text-input";
import { Button } from "@repo/ui/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@repo/ui/components/ui/native-select";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import * as React from "react";

const FIELD_IDS: Record<TServiceListingField, string> = {
  title: "service-listing-title",
  category: "service-listing-category",
  description: "service-listing-description",
};

export interface IServiceListingFormProps {
  readonly mode: "create" | "edit";
  readonly initialValues?: Partial<TServiceListingFormValues>;
  /**
   * Receives sanitized values. Resolve `false` (or throw and pass
   * `submitError`) when saving failed; the typed input is kept either way.
   */
  readonly onSubmit: (values: TSanitizedServiceListingFormValues) => Promise<boolean | void>;
  readonly isSubmitting?: boolean;
  readonly submitError?: string | null;
  readonly disabled?: boolean;
  readonly onCancel?: () => void;
}

export function ServiceListingForm({
  mode,
  initialValues,
  onSubmit,
  isSubmitting = false,
  submitError,
  disabled = false,
  onCancel,
}: IServiceListingFormProps) {
  const [values, setValues] = useState<TServiceListingFormValues>({
    ...EMPTY_SERVICE_LISTING_VALUES,
    ...initialValues,
  });
  const [fieldErrors, setFieldErrors] = useState<TServiceListingFieldErrors>({});
  const isLocked = disabled || isSubmitting;
  const titleLength = values.title.trim().length;
  const descriptionLength = values.description.trim().length;

  function setField(field: TServiceListingField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  }

  function validateField(field: TServiceListingField) {
    const result = getServiceListingFieldErrors(values);
    const message = result.success ? undefined : result.fieldErrors[field];
    setFieldErrors((current) => ({ ...current, [field]: message }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLocked) return;

    const result = getServiceListingFieldErrors(values);
    if (!result.success) {
      setFieldErrors(result.fieldErrors);
      const firstInvalid = SERVICE_LISTING_FIELDS.find((field) => result.fieldErrors[field]);
      if (firstInvalid) document.getElementById(FIELD_IDS[firstInvalid])?.focus();
      return;
    }

    setFieldErrors({});
    await onSubmit(result.data);
  }

  const submitLabel = mode === "create" ? "Save Draft" : "Save Changes";

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(event)} className="grid gap-5">
      <Field
        label="Title"
        id={FIELD_IDS.title}
        hint={`${SERVICE_LISTING_LIMITS.title.min} to ${SERVICE_LISTING_LIMITS.title.max} characters. ${titleLength}/${SERVICE_LISTING_LIMITS.title.max}`}
        error={fieldErrors.title}
      >
        <TextInput
          placeholder="e.g. Soroban smart contract review"
          maxLength={SERVICE_LISTING_LIMITS.title.max + 20}
          required
          disabled={isLocked}
          value={values.title}
          onChange={(event) => setField("title", event.target.value)}
          onBlur={() => validateField("title")}
        />
      </Field>

      <Field
        label="Category"
        id={FIELD_IDS.category}
        error={fieldErrors.category}
        className="[&>div]:w-full"
      >
        <NativeSelect
          required
          disabled={isLocked}
          value={values.category}
          onChange={(event) => setField("category", event.target.value)}
          onBlur={() => validateField("category")}
          className="h-10 max-sm:text-base"
        >
          <NativeSelectOption value="">Choose a category</NativeSelectOption>
          {SERVICE_CATEGORIES.map((category) => (
            <NativeSelectOption key={category.value} value={category.value}>
              {category.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>

      <Field
        label="Description"
        id={FIELD_IDS.description}
        hint={`Describe what you offer and what clients receive. ${descriptionLength.toLocaleString("en-US")}/${SERVICE_LISTING_LIMITS.description.max.toLocaleString("en-US")}`}
        error={fieldErrors.description}
      >
        <TextArea
          rows={6}
          placeholder="What's included, how you work, and what you need from the client."
          maxLength={SERVICE_LISTING_LIMITS.description.max + 200}
          required
          disabled={isLocked}
          value={values.description}
          onChange={(event) => setField("description", event.target.value)}
          onBlur={() => validateField("description")}
        />
      </Field>

      {submitError ? <Notice tone="danger">{submitError}</Notice> : null}

      <div className="flex flex-wrap justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="outline" disabled={isSubmitting} onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" disabled={isLocked} aria-busy={isSubmitting || undefined}>
          {isSubmitting ? (
            <Loader2
              className="size-4 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : null}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
