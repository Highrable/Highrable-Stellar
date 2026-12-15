import { GoogleAnalytics } from "@/core/analytics/google-analytics";
import { AppProviders } from "@/core/providers/app-providers";
import {
  buildCanonicalUrl,
  buildOrganizationJsonLd,
  buildWebsiteJsonLd,
  SEO_CONFIG,
  SeoJsonLd,
} from "@/core/seo";
import { AppShell } from "@/features/common/components/layout/app-shell";
import { Analytics } from "@vercel/analytics/next";
import "@repo/ui/globals.css";
import localFont from "next/font/local";

import type { Metadata } from "next";

import "./globals.css";

// App-wide fonts. The variables feed --hr-font-sans / --hr-font-mono in @repo/ui tokens.css.
// They ship with the app (see app/fonts/README.md) so the build never fetches from Google Fonts.
const plusJakartaSans = localFont({
  src: "./fonts/PlusJakartaSans-Variable.woff2",
  weight: "200 800",
  display: "swap",
  variable: "--font-jakarta",
  fallback: ["system-ui", "sans-serif"],
});

const jetBrainsMono = localFont({
  src: "./fonts/JetBrainsMono-Regular.woff2",
  weight: "400",
  display: "swap",
  variable: "--font-jetbrains",
  fallback: ["ui-monospace", "monospace"],
});

export const metadata: Metadata = {
  metadataBase: SEO_CONFIG.siteUrl,
  title: {
    default: SEO_CONFIG.defaultTitle,
    template: SEO_CONFIG.titleTemplate,
  },
  description: SEO_CONFIG.description,
  alternates: {
    canonical: buildCanonicalUrl("/"),
  },
  icons: {
    icon: [{ url: "/logo/highrable-icon.jpg", type: "image/jpeg" }, { url: "/favicon.ico" }],
    shortcut: "/logo/highrable-icon.jpg",
    apple: "/logo/highrable-icon.jpg",
  },
  openGraph: {
    title: SEO_CONFIG.defaultTitle,
    description: SEO_CONFIG.description,
    url: buildCanonicalUrl("/"),
    siteName: SEO_CONFIG.appName,
    type: "website",
    images: [
      {
        url: buildCanonicalUrl(SEO_CONFIG.defaultImagePath),
        alt: SEO_CONFIG.appName,
      },
    ],
  },
  twitter: {
    card: SEO_CONFIG.twitterCard,
    title: SEO_CONFIG.defaultTitle,
    description: SEO_CONFIG.description,
    images: [buildCanonicalUrl(SEO_CONFIG.defaultImagePath).toString()],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={`${plusJakartaSans.variable} ${jetBrainsMono.variable}`}
    >
      <body>
        <AppProviders>
          <SeoJsonLd id="website-json-ld" data={buildWebsiteJsonLd()} />
          <SeoJsonLd id="organization-json-ld" data={buildOrganizationJsonLd()} />
          <AppShell>{children}</AppShell>
        </AppProviders>
        <GoogleAnalytics />
        <Analytics />
      </body>
    </html>
  );
}
