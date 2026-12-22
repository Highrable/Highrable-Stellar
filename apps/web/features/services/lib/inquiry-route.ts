/** The agreed private inquiry route. C09 uses it to normalize analytics page paths. */
export const SERVICE_INQUIRY_ROUTE_TEMPLATE = "/marketplace/services/inquiries/[inquiryId]";

export function getServiceInquiryHref(inquiryId: string): string {
  return `/marketplace/services/inquiries/${encodeURIComponent(inquiryId)}`;
}

/**
 * Gates only the Messages → Clients inquiry rows. The listing confirmation links to the
 * saved inquiry unconditionally since C11; C14 finishes the inbox path and removes this flag.
 */
export const SERVICE_INQUIRY_ROUTE_AVAILABLE: boolean = false;
