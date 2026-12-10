import type { Page } from "@playwright/test"
import type { Reader } from "@prose-reader/core"
import type { NarrationEnhancerAPI } from "@prose-reader/enhancer-narration"
import {
  getNumberedSentence,
  NUMBERED_SENTENCES_ELEMENT_ID,
} from "../../server/numberedSentences"
import { getReader } from "../utils/reader"
import { isBoxOnScreen } from "../utils/visibility"

export type NarrationReader = Reader & NarrationEnhancerAPI

/**
 * Starts the narration, and gives the first text its voice speaks, read once
 * the narration plays it.
 */
export const playAndReadFirstSpokenText = async (page: Page) => {
  const reader = await getReader<NarrationReader>(page)

  await reader.evaluate((reader) => {
    reader.narration.play()
  })

  const handle = await page.waitForFunction((reader) => {
    if (reader.narration.state.status !== "playing") return undefined

    // The page's window is untyped: the scenario's index.tsx sets the texts
    // its engine was asked to speak.
    const { spokenTexts } = window as unknown as { spokenTexts: string[] }

    return { firstSpokenText: spokenTexts[0], spokenTexts }
  }, reader)
  const spoken = await handle.jsonValue()

  if (!spoken) throw new Error("the narration does not play")

  return spoken
}

/** A box, by its edges in the window. */
type BoxEdgesInWindow = {
  left: number
  top: number
  right: number
  bottom: number
}

/**
 * Selects the element of the highlight that the reader paints for the active
 * unit of the narration. The reader has none while it paints no active unit.
 */
const SELECTOR_OF_PAINTED_ACTIVE_UNIT =
  "[data-prose-reader-narration-active-unit]"

/**
 * What the page renders of numbered sentences and of the painted active unit
 * of the narration, with the size of the window. All are read in one go, so
 * they describe the same moment.
 *
 * - Of each sentence: the boxes of its text, of its first character and of
 *   its last one. Each is measured in the document of the sentence, and
 *   placed in the window through the frame of that document.
 * - Of the painted active unit: its boxes, each with the tag of the element
 *   that a tap on its middle reaches, which a box out of the window does not
 *   have.
 */
const readNumberedSentencesAndPaintedActiveUnit = async (
  page: Page,
  sentenceNumbers: readonly number[],
) =>
  (await getReader(page)).evaluate(
    (reader, { sentences, id, selectorOfPaintedActiveUnit }) => {
      const chapterDocument = reader.spineItemsManager.get(
        reader.pagination.state.begin.spineItemIndex,
      )?.loadedDocument
      const text = chapterDocument?.getElementById(id)?.firstChild
      const frame = chapterDocument?.defaultView?.frameElement

      if (!chapterDocument || !text || !frame) {
        throw new Error("the chapter shown has no numbered sentences")
      }

      const range = chapterDocument.createRange()
      // The frame can be scaled: its box in the window, over its own size.
      const frameBox = frame.getBoundingClientRect()
      const scale = {
        x: frameBox.width / frame.clientWidth,
        y: frameBox.height / frame.clientHeight,
      }

      const readBoxesOfCharacters = (start: number, end: number) => {
        range.setStart(text, start)
        range.setEnd(text, end)

        return Array.from(range.getClientRects(), (box) => ({
          left: frameBox.left + box.left * scale.x,
          right: frameBox.left + box.right * scale.x,
          top: frameBox.top + box.top * scale.y,
          bottom: frameBox.top + box.bottom * scale.y,
        }))
      }

      return {
        sentences: sentences.map((sentence) => {
          const sentenceStart = (text.textContent ?? "").indexOf(sentence)

          if (sentenceStart < 0) {
            throw new Error(`no "${sentence}" in the chapter`)
          }

          const sentenceEnd = sentenceStart + sentence.length

          return {
            boxesOfText: readBoxesOfCharacters(sentenceStart, sentenceEnd),
            boxesOfFirstCharacter: readBoxesOfCharacters(
              sentenceStart,
              sentenceStart + 1,
            ),
            boxesOfLastCharacter: readBoxesOfCharacters(
              sentenceEnd - 1,
              sentenceEnd,
            ),
          }
        }),
        boxesOfPaintedActiveUnit: Array.from(
          document.querySelectorAll(`${selectorOfPaintedActiveUnit} > *`),
          (boxElement) => {
            const { left, top, right, bottom } =
              boxElement.getBoundingClientRect()

            return {
              left,
              top,
              right,
              bottom,
              tagOfElementTappedAtMiddle: document.elementFromPoint(
                (left + right) / 2,
                (top + bottom) / 2,
              )?.tagName,
            }
          },
        ),
        window: { width: window.innerWidth, height: window.innerHeight },
      }
    },
    {
      sentences: sentenceNumbers.map(getNumberedSentence),
      id: NUMBERED_SENTENCES_ELEMENT_ID,
      selectorOfPaintedActiveUnit: SELECTOR_OF_PAINTED_ACTIVE_UNIT,
    },
  )

/** Whether any of a numbered sentence is on screen, as the page renders it. */
export const isNumberedSentenceOnScreen = async (
  page: Page,
  sentenceNumber: number,
) => {
  const { sentences, window } = await readNumberedSentencesAndPaintedActiveUnit(
    page,
    [sentenceNumber],
  )

  return sentences.some(({ boxesOfText }) =>
    boxesOfText.some((box) => isBoxOnScreen({ box, window })),
  )
}

export const locatePaintedActiveUnit = (page: Page) =>
  page.locator(SELECTOR_OF_PAINTED_ACTIVE_UNIT)

/**
 * Whether the middle of a character is in one of `boxes`. The character is
 * measured where it has an area: a browser can give a character at the start
 * of a line a first box with no area, at the end of the line before.
 */
const isMiddleOfCharacterInAnyBox = (
  boxesOfCharacter: readonly BoxEdgesInWindow[],
  boxes: readonly BoxEdgesInWindow[],
) => {
  const boxOfCharacter = boxesOfCharacter.find(
    ({ left, top, right, bottom }) => right > left && bottom > top,
  )

  if (!boxOfCharacter) throw new Error("the character has no box on the page")

  const x = (boxOfCharacter.left + boxOfCharacter.right) / 2
  const y = (boxOfCharacter.top + boxOfCharacter.bottom) / 2

  return boxes.some(
    (box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom,
  )
}

/**
 * What the painted active unit is on the page, around a numbered sentence
 * that has a sentence before it and one after:
 *
 * - whether its boxes cover the first and the last character of the
 *   sentence, the last character of the sentence before, and the first
 *   character of the sentence after;
 * - whether any of its boxes is on screen;
 * - the tag of each element that a tap on the middle of one of its boxes on
 *   screen reaches, each tag once.
 */
export const readPaintedActiveUnitAroundNumberedSentence = async (
  page: Page,
  sentenceNumber: number,
) => {
  const { sentences, boxesOfPaintedActiveUnit, window } =
    await readNumberedSentencesAndPaintedActiveUnit(page, [
      sentenceNumber - 1,
      sentenceNumber,
      sentenceNumber + 1,
    ])
  const [sentenceBefore, sentence, sentenceAfter] = sentences

  if (!sentenceBefore || !sentence || !sentenceAfter) {
    throw new Error("the page gave less than the three sentences asked for")
  }

  const isPainted = (boxesOfCharacter: readonly BoxEdgesInWindow[]) =>
    isMiddleOfCharacterInAnyBox(boxesOfCharacter, boxesOfPaintedActiveUnit)
  const paintedBoxesOnScreen = boxesOfPaintedActiveUnit.filter((box) =>
    isBoxOnScreen({ box, window }),
  )

  return {
    coversLastCharacterOfSentenceBefore: isPainted(
      sentenceBefore.boxesOfLastCharacter,
    ),
    coversFirstCharacterOfSentence: isPainted(sentence.boxesOfFirstCharacter),
    coversLastCharacterOfSentence: isPainted(sentence.boxesOfLastCharacter),
    coversFirstCharacterOfSentenceAfter: isPainted(
      sentenceAfter.boxesOfFirstCharacter,
    ),
    isOnScreen: paintedBoxesOnScreen.length > 0,
    tagsOfElementsTappedThroughBoxesOnScreen: Array.from(
      new Set(
        paintedBoxesOnScreen.map(
          ({ tagOfElementTappedAtMiddle }) => tagOfElementTappedAtMiddle,
        ),
      ),
    ),
  }
}
