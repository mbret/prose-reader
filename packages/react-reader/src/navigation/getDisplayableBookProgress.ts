/**
 * The progress in the book as a whole percentage, rounded down, and at least
 * 1 once the book is open, so that a book just started does not read as not
 * started.
 */
export const getDisplayableBookProgress = (percentageEstimateOfBook: number) =>
  Math.max(1, Math.floor(percentageEstimateOfBook * 100))

/**
 * The progress in the book, labelled as such: the page footer and the quick
 * menu show it next to a count of pages in the chapter, which a bare
 * percentage would seem to belong to.
 */
export const getBookProgressLabel = (percentageEstimateOfBook: number) =>
  `${getDisplayableBookProgress(percentageEstimateOfBook)}% of book`
