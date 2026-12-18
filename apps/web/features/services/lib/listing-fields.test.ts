import { ConvexError } from "convex/values";
import { describe, expect, it } from "vitest";

import {
  SERVICE_DETAIL_ROUTE_AVAILABLE,
  SERVICE_LISTING_LIMITS,
  SERVICE_LISTING_STATUS,
  getServiceDetailHref,
  getServiceListingErrorCode,
  getServiceListingFieldErrors,
} from "./listing-fields";

const VALID = {
  title: "Soroban contract review",
  category: "development",
  description: "I review Soroban contracts for correctness and safety.",
};

describe("service listing field contract", () => {
  it("trims values and collapses whitespace in the title only", () => {
    const result = getServiceListingFieldErrors({
      title: "  Soroban    contract\treview  ",
      category: " design ",
      description: "  Line one of the description.\n\nLine two stays.  ",
    });
    expect(result).toEqual({
      success: true,
      data: {
        title: "Soroban contract review",
        category: "design",
        description: "Line one of the description.\n\nLine two stays.",
      },
    });
  });

  it("accepts boundary lengths and rejects one past them", () => {
    const { title, description } = SERVICE_LISTING_LIMITS;
    expect(getServiceListingFieldErrors({ ...VALID, title: "a".repeat(title.min) }).success).toBe(
      true,
    );
    expect(getServiceListingFieldErrors({ ...VALID, title: "a".repeat(title.max) }).success).toBe(
      true,
    );
    expect(
      getServiceListingFieldErrors({ ...VALID, description: "a".repeat(description.min) }).success,
    ).toBe(true);
    expect(
      getServiceListingFieldErrors({ ...VALID, description: "a".repeat(description.max) }).success,
    ).toBe(true);

    expect(getServiceListingFieldErrors({ ...VALID, title: "a".repeat(title.min - 1) })).toEqual({
      success: false,
      fieldErrors: { title: "Title must be 5 to 80 characters." },
    });
    expect(getServiceListingFieldErrors({ ...VALID, title: "a".repeat(title.max + 1) })).toEqual({
      success: false,
      fieldErrors: { title: "Title must be 5 to 80 characters." },
    });
    expect(
      getServiceListingFieldErrors({ ...VALID, description: "a".repeat(description.max + 1) }),
    ).toEqual({
      success: false,
      fieldErrors: { description: "Description must be 20 to 2,000 characters." },
    });
  });

  it("rejects whitespace-only text", () => {
    const result = getServiceListingFieldErrors({ ...VALID, title: "      ", description: " \n " });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors.title).toBe("Title must be 5 to 80 characters.");
      expect(result.fieldErrors.description).toBe("Description must be 20 to 2,000 characters.");
    }
  });

  it("rejects empty and unknown categories", () => {
    for (const category of ["", "consulting", "Development"]) {
      expect(getServiceListingFieldErrors({ ...VALID, category })).toEqual({
        success: false,
        fieldErrors: { category: "Choose a category." },
      });
    }
  });

  it("maps every status to one label and tone", () => {
    expect(SERVICE_LISTING_STATUS.draft).toEqual({ label: "Draft", tone: "neutral" });
    expect(SERVICE_LISTING_STATUS.published).toEqual({ label: "Published", tone: "success" });
  });
});

describe("service detail link and error codes", () => {
  it("enables the public detail route and encodes the listing ID", () => {
    expect(getServiceDetailHref("listing 1/a")).toBe("/marketplace/services/listing%201%2Fa");
    expect(SERVICE_DETAIL_ROUTE_AVAILABLE).toBe(true);
  });

  it("reads the backend error code from a ConvexError payload", () => {
    expect(
      getServiceListingErrorCode(new ConvexError({ code: "BAD_REQUEST", message: "Bad title." })),
    ).toBe("BAD_REQUEST");
    expect(getServiceListingErrorCode(new ConvexError("plain"))).toBeNull();
    expect(getServiceListingErrorCode(new Error("network"))).toBeNull();
  });
});
