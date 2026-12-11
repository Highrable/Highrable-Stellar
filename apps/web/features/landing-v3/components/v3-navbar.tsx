"use client";

import { LandingConnectButton } from "@/features/landing-v2/components/landing-connect-button";
import { ThemeToggle } from "@repo/ui/components/highrable/theme-toggle";
import { V2_BUTTON_PRIMARY_CLASS } from "@repo/ui/components/highrable/v2-theme";
import Link from "next/link";
import React from "react";

export function V3Navbar() {
  return (
    <header className="fixed inset-x-0 top-0 z-40 bg-background/80 backdrop-blur-md supports-backdrop-filter:bg-background/70">
      <div className="mx-auto flex h-18 max-w-312 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="rounded-lg focus-visible:ring-2 focus-visible:ring-[#b94a00] focus-visible:outline-none"
        >
          <img
            src="/logo/highrable-landscape.png"
            alt="Highrable home"
            width={1080}
            height={300}
            className="h-8 w-auto sm:h-9"
          />
        </Link>

        <div className="flex items-center gap-2">
          <a
            href="#how-it-works"
            className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-[#b94a00] focus-visible:outline-none md:inline-flex"
          >
            How it works
          </a>
          <ThemeToggle />
          <LandingConnectButton
            className={`${V2_BUTTON_PRIMARY_CLASS} hr-button-hover-shadow inline-flex h-10 items-center rounded-xl px-4 font-sans text-xs font-semibold tracking-widest uppercase transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[#b94a00] focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none`}
          />
        </div>
      </div>
    </header>
  );
}
