"use client";

import { cn } from "@repo/ui/lib/utils";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import React from "react";

import type { ReactNode } from "react";

import styles from "../landing-v3.module.css";
import { PhoneFrame } from "./phone-frame";

export const STAGE_EASE = [0.2, 0.8, 0.2, 1] as const;
/**
 * Replays each time the phone comes back into view. The amount is low because the section crops
 * most of the phone: a higher one could never be reached.
 */
const VIEWPORT = { amount: 0.1, once: false } as const;

/** The notification-style card that pops over the phone. */
export function NotificationChip({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-black/5 bg-white/95 py-2.5 pr-5 pl-2.5 text-left whitespace-nowrap text-[#1a1a1a] shadow-[0_18px_40px_-12px_rgb(124_45_0/0.45)] backdrop-blur">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[linear-gradient(to_right,#ff8703,#fe6002)] text-white">
        <Check className="size-5" strokeWidth={3} aria-hidden="true" />
      </span>
      <span className="flex flex-col">
        <span className="text-[0.9375rem] leading-tight font-bold">{title}</span>
        <span className="text-[0.8125rem] leading-tight text-[#5f5f5f]">{detail}</span>
      </span>
    </div>
  );
}

/** Where the chip sits over the phone, shared so the hero and the stage line up. */
export const CHIP_POSITION_CLASS = "absolute top-[26%] left-1/2 z-10 -translate-x-1/2";

interface IRisingPhoneProps {
  readonly label: string;
  readonly children: ReactNode;
}

/** A phone that rises from the bottom edge of its area when it comes into view. */
export function RisingPhone({ label, children }: IRisingPhoneProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 90 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT}
      transition={{ duration: 0.8, ease: STAGE_EASE }}
      className={cn(styles.phone, "absolute top-0 left-1/2 -translate-x-1/2")}
    >
      <PhoneFrame label={label}>{children}</PhoneFrame>
    </motion.div>
  );
}
