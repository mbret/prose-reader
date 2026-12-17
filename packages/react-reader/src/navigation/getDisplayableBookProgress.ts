/**
 * The progress in the book as a whole percentage, rounded down, and at least
 * 1 once the book is open, so that a book just started does not read as not
 * started.
 */
export const getDisplayableBookProgress = (percentageEstimateOfBook: number) =>
  Math.max(1, Math.floor(percentageEstimateOfBook * 100))
