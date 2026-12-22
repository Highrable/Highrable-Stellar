/** The agreed private inquiry route. C09 uses it to normalize analytics page paths. */
export const SERVICE_INQUIRY_ROUTE_TEMPLATE = "/marketplace/services/inquiries/[inquiryId]";

export function getServiceInquiryHref(inquiryId: string): string {
  return `/marketplace/services/inquiries/${encodeURIComponent(inquiryId)}`;
}

/**
 * Whether the private inquiry route exists. Stays `false` until the C09 route lands;
 * C11 sets it to `true` so confirmations link to the discussion without a 404.
 */
export const SERVICE_INQUIRY_ROUTE_AVAILABLE: boolean = false;
