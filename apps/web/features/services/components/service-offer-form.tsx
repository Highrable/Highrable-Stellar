"use client";

import { getConfiguredEscrowAssets } from "@/core/stellar/payment-assets";
import {
  MIN_DEADLINE_LEAD_MS,
  getLocalTimezoneLabel,
  parseDatetimeLocalValue,
  toDatetimeLocalValue,
} from "@/features/deadlines/lib";
import { ServiceOfferTermsSummary } from "@/features/services/components/service-offer-terms-summary";
import {
  EMPTY_SERVICE_OFFER_VALUES,
  SERVICE_OFFER_FIELDS,
  SERVICE_OFFER_LIMITS,
  formatOfferDeadline,
  getServiceOfferFieldErrors,
  type TServiceOfferField,
  type TServiceOfferFieldErrors,
  type TServiceOfferFormValues,
  type TServiceOfferTerms,
} from "@/features/services/lib/offer-terms";
import { AmountInput, Field } from "@repo/ui/components/highrable/core/field";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { TextArea, TextInput } from "@repo/ui/components/highrable/forms/text-input";
import { DateTimePicker } from "@repo/ui/components/ui-customs/date-time-picker";
import { Button } from "@repo/ui/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@repo/ui/components/ui/native-select";
import { Loader2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import * as React from "react";

/** The picker offers five-minute steps. */
const PICKER_STEP_MS = 5 * 60 * 1000;

/** Rounds up: the picker drops seconds, which would fall below the minimum. */
function getMinimumDeadlineValue(): string {
  const earliest = Date.now() + MIN_DEADLINE_LEAD_MS;
  return toDatetimeLocalValue(Math.ceil(earliest / PICKER_STEP_MS) * PICKER_STEP_MS);
}

function getLengthHint(value: string, max: number): string {
  return `${value.trim().length.toLocaleString("en-US")}/${max.toLocaleString("en-US")}`;
}

export interface IServiceOfferFormProps {
  readonly initialValues?: Partial<TServiceOfferFormValues>;
  /**
   * Receives sanitized terms after the freelancer confirms the preview. On
   * failure, resolve and pass `submitError`; the terms are kept either way.
   */
  readonly onSubmit: (terms: TServiceOfferTerms) => Promise<boolean | void>;
  readonly isSubmitting?: boolean;
  readonly submitError?: string | null;
  readonly disabled?: boolean;
  readonly onCancel?: () => void;
}

export function ServiceOfferForm({
  initialValues,
  onSubmit,
  isSubmitting = false,
  submitError,
  disabled = false,
  onCancel,
}: IServiceOfferFormProps) {
  const baseId = useId();
  const previewHeadingId = `${baseId}-preview`;
  const getFieldId = (field: TServiceOfferField) => `${baseId}-${field}`;

  const assets = getConfiguredEscrowAssets();
  const [values, setValues] = useState<TServiceOfferFormValues>(() => ({
    ...EMPTY_SERVICE_OFFER_VALUES,
    assetContractId: assets[0]?.tokenContractId ?? "",
    ...initialValues,
  }));
  const [fieldErrors, setFieldErrors] = useState<TServiceOfferFieldErrors>({});
  const [preview, setPreview] = useState<TServiceOfferTerms | null>(null);
  const [isSending, setIsSending] = useState(false);
  // Blocks a second click before the pending state has rendered.
  const isSendingRef = useRef(false);
  // The element to focus once the form or the preview has replaced the other.
  const nextFocusIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!nextFocusIdRef.current) return;
    document.getElementById(nextFocusIdRef.current)?.focus();
    nextFocusIdRef.current = null;
  }, [preview]);

  const isPending = isSubmitting || isSending;
  const isLocked = disabled || isPending;
  const hasAsset = assets.length > 0;
  const selectedAsset = assets.find((asset) => asset.tokenContractId === values.assetContractId);

  const deadlineTimestamp = parseDatetimeLocalValue(values.deadlineAt);
  // The picker is labelled "Delivery Deadline", which hides the chosen date
  // from screen readers, so its message repeats the date.
  const chosenDeadline =
    deadlineTimestamp === null
      ? null
      : `Selected: ${formatOfferDeadline(deadlineTimestamp).local}.`;

  function setField(field: TServiceOfferField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({
      ...current,
      [field]: undefined,
      // The allowed decimal places depend on the asset.
      ...(field === "assetContractId" ? { amount: undefined } : {}),
    }));
  }

  function validateField(field: TServiceOfferField) {
    const result = getServiceOfferFieldErrors(values);
    const message = result.success ? undefined : result.fieldErrors[field];
    setFieldErrors((current) => ({ ...current, [field]: message }));
  }

  function getFirstInvalidId(errors: TServiceOfferFieldErrors): string | null {
    const field = SERVICE_OFFER_FIELDS.find((entry) => errors[entry]);
    return field ? getFieldId(field) : null;
  }

  function handlePreview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLocked || !hasAsset) return;

    const result = getServiceOfferFieldErrors(values);
    if (!result.success) {
      setFieldErrors(result.fieldErrors);
      const firstInvalidId = getFirstInvalidId(result.fieldErrors);
      if (firstInvalidId) document.getElementById(firstInvalidId)?.focus();
      return;
    }

    setFieldErrors({});
    nextFocusIdRef.current = previewHeadingId;
    setPreview(result.data);
  }

  function handleEdit() {
    nextFocusIdRef.current = getFieldId("scope");
    setPreview(null);
  }

  async function handleSend() {
    if (isLocked || isSendingRef.current) return;

    // The deadline can expire while the preview is open.
    const result = getServiceOfferFieldErrors(values);
    if (!result.success) {
      setFieldErrors(result.fieldErrors);
      nextFocusIdRef.current = getFirstInvalidId(result.fieldErrors);
      setPreview(null);
      return;
    }

    isSendingRef.current = true;
    setIsSending(true);
    try {
      await onSubmit(result.data);
    } finally {
      isSendingRef.current = false;
      setIsSending(false);
    }
  }

  const errorNotice = submitError ? <Notice tone="danger">{submitError}</Notice> : null;
  const cancelButton = onCancel ? (
    <Button type="button" variant="outline" disabled={isPending} onClick={onCancel}>
      Cancel
    </Button>
  ) : null;

  if (preview) {
    return (
      <section aria-labelledby={previewHeadingId} className="grid gap-5">
        <div>
          <h2
            id={previewHeadingId}
            tabIndex={-1}
            className="m-0 text-section-title text-ink focus:outline-none"
          >
            Review Your Offer
          </h2>
          <p className="mt-0.5 mb-0 text-body-sm text-ink-2">
            Check every term. The client sees exactly this.
          </p>
        </div>

        <ServiceOfferTermsSummary terms={preview} />

        {errorNotice}

        <div className="flex flex-wrap justify-end gap-2">
          {cancelButton}
          <Button type="button" variant="outline" disabled={isLocked} onClick={handleEdit}>
            Edit Terms
          </Button>
          <Button
            type="button"
            disabled={isLocked}
            aria-busy={isPending || undefined}
            onClick={() => void handleSend()}
          >
            {isPending ? (
              <Loader2
                className="size-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : null}
            Send Offer
          </Button>
        </div>
      </section>
    );
  }

  const { min: minDays, max: maxDays } = SERVICE_OFFER_LIMITS.reviewWindowDays;

  return (
    <form noValidate onSubmit={handlePreview} className="grid gap-5">
      {hasAsset ? null : (
        <Notice tone="warning" title="Offers are unavailable">
          No payment asset is set up for this site, so an offer can&apos;t be priced yet.
        </Notice>
      )}

      <Field
        label="Scope"
        id={getFieldId("scope")}
        hint={`Describe the work you will do. ${getLengthHint(values.scope, SERVICE_OFFER_LIMITS.scope.max)}`}
        error={fieldErrors.scope}
      >
        <TextArea
          rows={5}
          required
          disabled={isLocked}
          value={values.scope}
          onChange={(event) => setField("scope", event.target.value)}
          onBlur={() => validateField("scope")}
        />
      </Field>

      <Field
        label="Deliverables"
        id={getFieldId("deliverables")}
        hint={`List what the client receives. ${getLengthHint(values.deliverables, SERVICE_OFFER_LIMITS.deliverables.max)}`}
        error={fieldErrors.deliverables}
      >
        <TextArea
          rows={5}
          required
          disabled={isLocked}
          value={values.deliverables}
          onChange={(event) => setField("deliverables", event.target.value)}
          onBlur={() => validateField("deliverables")}
        />
      </Field>

      <div className="grid items-start gap-5 sm:grid-cols-2">
        <Field
          label="Amount"
          id={getFieldId("amount")}
          hint={
            selectedAsset
              ? `Total price, with up to ${selectedAsset.decimals} decimal places.`
              : "Total price."
          }
          error={fieldErrors.amount}
        >
          <AmountInput
            currency={selectedAsset?.symbol ?? ""}
            required
            disabled={isLocked}
            value={values.amount}
            onChange={(event) => setField("amount", event.target.value)}
            onBlur={() => validateField("amount")}
          />
        </Field>

        <Field
          label="Payment Asset"
          id={getFieldId("assetContractId")}
          error={fieldErrors.assetContractId}
          className="[&>div]:w-full"
        >
          <NativeSelect
            required
            disabled={isLocked || !hasAsset}
            value={selectedAsset?.tokenContractId ?? ""}
            onChange={(event) => setField("assetContractId", event.target.value)}
            onBlur={() => validateField("assetContractId")}
            className="h-10 max-sm:text-base"
          >
            <NativeSelectOption value="">Choose an asset</NativeSelectOption>
            {assets.map((asset) => (
              <NativeSelectOption key={asset.tokenContractId} value={asset.tokenContractId}>
                {asset.symbol}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>

        {/* No blur check: opening the picker moves focus off its button. */}
        <Field
          label="Delivery Deadline"
          id={getFieldId("deadlineAt")}
          hint={
            <>
              At least 30 minutes from now, in your local time ({getLocalTimezoneLabel()}).{" "}
              {chosenDeadline}
            </>
          }
          error={
            fieldErrors.deadlineAt ? (
              <>
                <span>{fieldErrors.deadlineAt}</span> {chosenDeadline}
              </>
            ) : undefined
          }
        >
          <DateTimePicker
            disabled={isLocked}
            min={getMinimumDeadlineValue()}
            value={values.deadlineAt}
            onValueChange={(value) => setField("deadlineAt", value)}
            className="h-10"
          />
        </Field>

        <Field
          label="Review Window (Days)"
          id={getFieldId("reviewWindowDays")}
          hint={`Days the client has to review your delivery, ${minDays} to ${maxDays}.`}
          error={fieldErrors.reviewWindowDays}
        >
          <TextInput
            inputMode="numeric"
            autoComplete="off"
            required
            disabled={isLocked}
            value={values.reviewWindowDays}
            onChange={(event) => setField("reviewWindowDays", event.target.value)}
            onBlur={() => validateField("reviewWindowDays")}
          />
        </Field>
      </div>

      {errorNotice}

      <div className="flex flex-wrap justify-end gap-2">
        {cancelButton}
        <Button type="submit" disabled={isLocked || !hasAsset}>
          Preview Offer
        </Button>
      </div>
    </form>
  );
}
