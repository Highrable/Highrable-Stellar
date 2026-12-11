import { cn } from "../../lib/utils";

interface IRichTextContentProps {
  html: string | undefined;
  fallbackText?: string | undefined;
  emptyLabel?: string;
  className?: string;
}

/** @deprecated Use `RichText` from `../highrable/forms/rich-text` instead (switch in Step 5). */
export function RichTextContent({
  html,
  fallbackText,
  emptyLabel = "No description provided.",
  className,
}: IRichTextContentProps) {
  if (html?.trim()) {
    return (
      <div
        className={cn(
          "issue-rich-text max-w-full min-w-0 text-sm leading-6 text-foreground",
          className,
        )}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  if (fallbackText?.trim()) {
    return (
      <p
        className={cn(
          "max-w-full min-w-0 text-sm leading-6 wrap-break-word whitespace-pre-wrap text-foreground",
          className,
        )}
      >
        {fallbackText}
      </p>
    );
  }

  return <p className={cn("text-sm text-[#9ca3af]", className)}>{emptyLabel}</p>;
}
