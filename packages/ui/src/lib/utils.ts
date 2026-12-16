import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge only knows Tailwind's built-in scales. Without this it reads
 * `text-body-sm` as a colour and drops it next to `text-ink`. Keep these lists
 * in step with the type, radius and shadow tokens in styles/globals.css.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "page-title",
            "section-title",
            "card-title",
            "body",
            "body-sm",
            "label",
            "caption",
            "amount",
            "amount-lg",
          ],
        },
      ],
      rounded: [{ rounded: ["hr-sm", "hr-md", "hr-lg", "hr-xl"] }],
      shadow: [{ shadow: ["float", "tactile", "button-social"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
