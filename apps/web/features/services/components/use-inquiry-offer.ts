import { getEscrowAssetByContractId } from "@/core/stellar/payment-assets";
import {
  api,
  type TGetServiceInquiryOfferArgs,
  type TGetServiceInquiryOfferResult,
} from "@repo/convex-client";
import { useAction, useMutation } from "convex/react";
import { useCallback, useEffect, useRef, useState } from "react";

import type { TDecideServiceOffer } from "./service-offer-decision-actions";
import type { OfferPanelState } from "./service-offer-panel";

type Snapshot = NonNullable<TGetServiceInquiryOfferResult>;

export function useInquiryOffer(
  inquiryId: TGetServiceInquiryOfferArgs["inquiryId"],
  sessionToken: string,
  enabled: boolean,
  updateStatus: (status: Snapshot["status"]) => void,
): {
  panel: OfferPanelState;
  /** True once the offer has been read, even if a later refresh failed. */
  isLoaded: boolean;
  /** The current version as last read. */
  currentVersion: NonNullable<Snapshot["offer"]>["versions"][number] | undefined;
  refresh: () => Promise<Snapshot | null>;
  onDecide: TDecideServiceOffer;
} {
  const read = useAction(api.service_inquiries.getServiceInquiryOffer);
  const decide = useMutation(api.service_inquiries.decideServiceInquiryOffer);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const generation = useRef(0);
  const operations = useRef(new Map<string, string>());
  const refresh = useCallback(async () => {
    const attempt = ++generation.current;
    try {
      const result = await read({ inquiryId, sessionToken });
      if (attempt !== generation.current) return null;
      if (!result) throw new Error("Inquiry unavailable");
      setSnapshot(result);
      setFailed(false);
      updateStatus(result.status);
      return result;
    } catch {
      if (attempt === generation.current) {
        // Keep the last snapshot: an open revision draft is based on its version.
        setFailed(true);
      }
      return null;
    }
  }, [inquiryId, sessionToken, read, updateStatus]);
  useEffect(() => {
    if (enabled) void refresh();
    return () => {
      generation.current++;
    };
  }, [enabled, refresh]);
  const onDecide: TDecideServiceOffer = async ({ version, decision }) => {
    const latest = await refresh();
    const offer = latest?.offer;
    if (
      !offer ||
      latest.status !== "offer_sent" ||
      offer.offerId !== snapshot?.offer?.offerId ||
      offer.currentVersion !== version
    )
      throw new Error("Review the latest offer before confirming.");
    const key = [offer.offerId, version, decision].join("/");
    const operationId = operations.current.get(key) ?? crypto.randomUUID();
    operations.current.set(key, operationId);
    await decide({
      inquiryId,
      sessionToken,
      offerId: offer.offerId,
      expectedVersion: version,
      decision,
      operationId,
    });
    await refresh();
  };
  const panel: OfferPanelState = failed
    ? { kind: "error", onRetry: refresh }
    : !snapshot
      ? { kind: "loading" }
      : {
          kind: "ready",
          versions: (snapshot.offer?.versions ?? []).map(({ terms, versionNumber, decision }) => ({
            version: versionNumber,
            status:
              decision?.status ??
              (snapshot.offer?.currentVersion === versionNumber ? "proposed" : "superseded"),
            scope: terms.scope,
            deliverables: terms.deliverables,
            amount: terms.amount,
            assetContractId: terms.assetContractId,
            assetSymbol: getEscrowAssetByContractId(terms.assetContractId)?.symbol ?? "",
            deadlineUtc: new Date(terms.deliveryDeadlineAt).toISOString(),
            reviewWindowHours: terms.reviewWindowSeconds / 3600,
          })),
        };
  const currentVersion = snapshot?.offer?.versions.find(
    ({ versionNumber }) => versionNumber === snapshot.offer?.currentVersion,
  );
  return { panel, isLoaded: snapshot !== null, currentVersion, refresh, onDecide };
}
