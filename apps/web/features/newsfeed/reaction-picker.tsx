"use client";

import { Button } from "@repo/ui/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/components/ui/popover";
import Image from "next/image";
import { useEffect, useRef, useState, type PointerEvent } from "react";

export const reactionChoices = [
  { kind: "Like", label: "Kudos", image: "/newsfeed/reactions/kudos.png" },
  { kind: "Love", label: "Adore", image: "/newsfeed/reactions/adore.png" },
  { kind: "Funny", label: "Boost", image: "/newsfeed/reactions/boost.png" },
  { kind: "Insightful", label: "Spark", image: "/newsfeed/reactions/spark.png" },
  { kind: "Support", label: "Solid", image: "/newsfeed/reactions/solid.png" },
  { kind: "Celebrate", label: "Amazing", image: "/newsfeed/reactions/amazing.png" },
] as const;

export type ReactionKind = (typeof reactionChoices)[number]["kind"];

export function getReactionChoice(kind: ReactionKind) {
  return reactionChoices.find((choice) => choice.kind === kind) ?? reactionChoices[0];
}

export function ReactionImage({ kind, size = 32 }: { kind: ReactionKind; size?: number }) {
  const choice = getReactionChoice(kind);
  return (
    <Image
      src={choice.image}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      className="shrink-0 object-contain"
      draggable={false}
      unoptimized
    />
  );
}

export function ReactionPicker({
  selected,
  onSelect,
  disabled = false,
  size = "post",
}: {
  selected: ReactionKind | null;
  onSelect: (kind: ReactionKind | null) => void;
  disabled?: boolean;
  size?: "post" | "comment";
}) {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const current = selected ? getReactionChoice(selected) : reactionChoices[0];

  function cancelClose() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }

  function openFromPointer(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse") return;
    cancelClose();
    setOpen(true);
  }

  function scheduleClose(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse") return;
    cancelClose();
    closeTimer.current = setTimeout(() => setOpen(false), 250);
  }

  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    [],
  );

  const triggerClassName =
    size === "post"
      ? "h-12 w-full min-w-0 flex-col justify-center gap-0 px-1 text-[11px] leading-tight sm:h-10 sm:flex-row sm:gap-1 sm:px-2 sm:text-sm"
      : "h-7 px-2";
  const imageSize = size === "post" ? 22 : 18;

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) cancelClose();
        setOpen(nextOpen);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size={size === "post" ? "default" : "sm"}
          disabled={disabled}
          aria-label={current.label}
          className={triggerClassName}
          onPointerEnter={openFromPointer}
          onPointerLeave={scheduleClose}
          onFocus={() => {
            cancelClose();
            setOpen(true);
          }}
          onClick={(event) => {
            event.preventDefault();
            cancelClose();
            onSelect(selected ? null : "Like");
            setOpen(false);
          }}
        >
          <ReactionImage kind={current.kind} size={imageSize} />
          <span className={size === "post" ? "max-w-full truncate text-[10px] sm:text-sm" : ""}>
            {current.label}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto p-2"
        aria-label="Choose a reaction"
        sideOffset={8}
        onPointerEnter={openFromPointer}
        onPointerLeave={scheduleClose}
        onFocusCapture={cancelClose}
      >
        <div role="group" aria-label="Reactions" className="flex items-center gap-1">
          {reactionChoices.map((choice) => (
            <Button
              key={choice.kind}
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled}
              aria-label={`React ${choice.label}`}
              aria-pressed={selected === choice.kind}
              title={choice.label}
              className="size-10 transition-transform hover:scale-110 focus-visible:scale-110"
              onClick={() => {
                onSelect(selected === choice.kind ? null : choice.kind);
                setOpen(false);
              }}
            >
              <ReactionImage kind={choice.kind} size={32} />
            </Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
