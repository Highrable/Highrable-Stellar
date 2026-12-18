import { describe, expect, it } from "vitest";

import { MODE_NAVIGATION, getActiveNavHref } from "./mode-config";

describe("MODE_NAVIGATION", () => {
  it("lists My Services for freelancers only", () => {
    const freelancerHrefs = MODE_NAVIGATION.freelancer.map((item) => item.href);
    expect(freelancerHrefs).toContain("/dashboard/services");
    expect(freelancerHrefs.indexOf("/dashboard/services")).toBe(
      freelancerHrefs.indexOf("/dashboard") + 1,
    );
    expect(MODE_NAVIGATION.client.map((item) => item.href)).not.toContain("/dashboard/services");
  });

  it("lists Browse Services for clients only, after My Jobs", () => {
    const clientHrefs = MODE_NAVIGATION.client.map((item) => item.href);
    expect(clientHrefs).toContain("/marketplace/services");
    expect(clientHrefs.indexOf("/marketplace/services")).toBe(
      clientHrefs.indexOf("/dashboard") + 1,
    );
    expect(MODE_NAVIGATION.freelancer.map((item) => item.href)).not.toContain(
      "/marketplace/services",
    );
  });
});

describe("getActiveNavHref", () => {
  const items = MODE_NAVIGATION.freelancer;

  it("prefers the most specific matching entry", () => {
    expect(getActiveNavHref(items, "/dashboard/services")).toBe("/dashboard/services");
    expect(getActiveNavHref(items, "/dashboard/services/listing-1")).toBe("/dashboard/services");
  });

  it("matches the parent entry on its own path", () => {
    expect(getActiveNavHref(items, "/dashboard")).toBe("/dashboard");
    expect(getActiveNavHref(items, "/dashboard/jobs")).toBe("/dashboard");
  });

  it("does not match partial segments or unrelated paths", () => {
    expect(getActiveNavHref(items, "/dashboards")).toBeUndefined();
    expect(getActiveNavHref(items, "/newsfeed")).toBeUndefined();
  });
});
