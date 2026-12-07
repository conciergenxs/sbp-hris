/**
 * `cn` for the employee app. Same as `@/lib/utils` but tailwind-merge knows
 * the app type scale (`text-app-title1`…) is a font size, so it isn't
 * dropped when combined with a text colour like `text-app-ink`.
 * Always import `cn` from here in app code.
 */
import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "app-display",
            "app-title1",
            "app-title2",
            "app-title3",
            "app-headline",
            "app-body",
            "app-callout",
            "app-subhead",
            "app-footnote",
            "app-caption",
          ],
        },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
