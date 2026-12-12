import type { RuntimeAnnotation } from "@prose-reader/enhancer-annotations"

/**
 * A bookmark is anchored to a page, not to a passage within it: its cfi is not
 * a range. It can carry a note. Any other annotation is a highlight, as is one
 * whose cfi cannot be read.
 */
export const isBookmark = (annotation: RuntimeAnnotation) =>
  annotation.parsedCfi?.isCfiRange === false
