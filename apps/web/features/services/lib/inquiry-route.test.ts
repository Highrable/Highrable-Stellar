import { describe, expect, it } from "vitest";

import {
  SERVICE_INQUIRY_ROUTE_AVAILABLE,
  SERVICE_INQUIRY_ROUTE_TEMPLATE,
  getServiceInquiryHref,
} from "./inquiry-route";

describe("service inquiry route", () => {
  it("encodes the inquiry ID into the private discussion route", () => {
    expect(getServiceInquiryHref("inq 1/a")).toBe("/marketplace/services/inquiries/inq%201%2Fa");
  });

  it("uses the agreed kickoff route template", () => {
    expect(SERVICE_INQUIRY_ROUTE_TEMPLATE).toBe("/marketplace/services/inquiries/[inquiryId]");
  });

  it("keeps the discussion link hidden until the route exists", () => {
    expect(SERVICE_INQUIRY_ROUTE_AVAILABLE).toBe(false);
  });
});
