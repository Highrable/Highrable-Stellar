import { Footer } from "@/features/common/components/layout/footer";

import { V3Deck } from "./components/v3-deck";
import { V3Stage } from "./components/v3-stage";

/**
 * Highrable marketing landing page (v3): a single-column deck that snaps one full screen per
 * scroll. One pinned stage crossfades from the hero through the five strengths on one still phone,
 * then to how it works and the final invitation. Only the footer scrolls in normally.
 */
export function LandingPageV3() {
  return (
    <div
      className={`landing-v2-page min-h-screen bg-background font-sans text-foreground antialiased`}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#1a1a1a] focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <V3Deck>
        <main id="main-content">
          <V3Stage />
        </main>
        {/* The footer is the last snap point, aligned to the bottom edge. */}
        <div className="snap-end">
          <Footer />
        </div>
      </V3Deck>
    </div>
  );
}
