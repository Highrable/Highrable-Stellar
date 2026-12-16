import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { config, proxy } from "./proxy";

describe("waitlist proxy", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each(["/", "/?ref=highrable", "/home", "/home/", "/api/newsfeed/session", "/logo/icon.jpg"])(
    "bypasses Proxy for %s",
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url })).toBe(false);
    },
  );

  it.each(["/marketplace", "/dashboard?mode=client", "/marketplace/jobs/job-id", "/home/other"])(
    "continues to gate %s",
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, nextConfig: {}, url })).toBe(true);
      const request = new NextRequest(new URL(url, "https://highrable.example"));

      vi.stubEnv("NEXT_PUBLIC_WAITLIST_MODE", "true");
      const redirect = proxy(request);
      expect(redirect.status).toBe(307);
      expect(redirect.headers.get("location")).toBe("https://highrable.example/");

      vi.stubEnv("NEXT_PUBLIC_WAITLIST_MODE", "false");
      expect(proxy(request).headers.get("x-middleware-next")).toBe("1");
    },
  );
});
