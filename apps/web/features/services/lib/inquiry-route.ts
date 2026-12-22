/** The agreed private inquiry route. C09 uses it to normalize analytics page paths. */
export const SERVICE_INQUIRY_ROUTE_TEMPLATE = "/marketplace/services/inquiries/[inquiryId]";

export function getServiceInquiryHref(inquiryId: string): string {
  return `/marketplace/services/inquiries/${encodeURIComponent(inquiryId)}`;
}

/** C11 enables the confirmation link separately from C09 direct access. */
export const SERVICE_INQUIRY_ROUTE_AVAILABLE: boolean = false;
