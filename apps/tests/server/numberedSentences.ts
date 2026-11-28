/**
 * The book whose pages each start with a paragraph of numbered sentences,
 * long enough to fill several pages of a window. The paragraph has no inline
 * element, and each of its sentences says its own number, so a spec can tell
 * which sentence a page starts in, and find that sentence in the page.
 */
export const NUMBERED_SENTENCES_BOOK =
  "accessible_epub_3-numbered-sentences.epub"

export const NUMBERED_SENTENCES_ELEMENT_ID = "numbered-sentences"

export const NUMBER_OF_NUMBERED_SENTENCES = 400

export const getNumberedSentence = (sentenceNumber: number) =>
  `This is sentence number ${sentenceNumber} of the paragraph of the test.`

/** The number a numbered sentence has, `undefined` for any other text. */
export const getNumberOfSentence = (text: string) => {
  const number = /^This is sentence number (\d+) of/.exec(text)?.[1]

  return number === undefined ? undefined : Number(number)
}
