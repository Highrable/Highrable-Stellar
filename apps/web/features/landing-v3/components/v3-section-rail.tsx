"use client";

import { cn } from "@repo/ui/lib/utils";
import React from "react";

import { DECK_SECTIONS } from "../constants/landing-v3.constants";

interface IV3SectionRailProps {
  readonly activeId: string;
}

/**
 * Where you are and how much is left. From `sm` up: fixed dots on the right edge that jump to any
 * section. On phones the dots would crowd the copy, so a thin segmented bar sits under the navbar.
 */
export function V3SectionRail({ activeId }: IV3SectionRailProps) {
  const activeIndex = DECK_SECTIONS.findIndex((section) => section.id === activeId);

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-[4.5rem] z-30 flex gap-1 px-4 sm:hidden"
      >
        {DECK_SECTIONS.map((section, index) => (
          <span
            key={section.id}
            className={cn(
              "h-[3px] flex-1 rounded-full transition-colors duration-300",
              index <= activeIndex ? "bg-[#ff8c42]" : "bg-foreground/15",
            )}
          />
        ))}
      </div>
      <nav
        aria-label="Page sections"
        className="fixed top-1/2 right-5 z-30 hidden -translate-y-1/2 sm:block"
      >
        <ol className="flex flex-col items-end gap-2.5">
          {DECK_SECTIONS.map((section) => {
            const isActive = section.id === activeId;
            return (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  aria-current={isActive ? "true" : undefined}
                  className="group flex items-center gap-3 rounded-full p-1 focus-visible:ring-2 focus-visible:ring-[#b94a00] focus-visible:outline-none"
                >
                  <span
                    className={cn(
                      "hidden text-xs font-semibold whitespace-nowrap transition-opacity duration-300 lg:inline",
                      "text-foreground",
                      isActive ? "opacity-100" : "opacity-0 group-hover:opacity-70",
                    )}
                  >
                    {section.label}
                  </span>
                  <span className="sr-only lg:hidden">{section.label}</span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "block w-1.5 rounded-full transition-all duration-300",
                      isActive ? "h-6" : "h-1.5",
                      isActive ? "bg-[#ff8c42]" : "bg-foreground/25",
                    )}
                  />
                </a>
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}
