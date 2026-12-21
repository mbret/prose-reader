import type { Page } from "@playwright/test"
import type { Reader } from "@prose-reader/core"
import type { NarrationEnhancerAPI } from "@prose-reader/enhancer-narration"
import {
  getNumberedSentence,
  NUMBERED_SENTENCES_ELEMENT_ID,
} from "../../server/numberedSentences"
import { getReader } from "../utils/reader"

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

/**
 * Whether any of a numbered sentence is on screen, as the page renders it:
 * its line boxes in its document, placed in the window through the frame of
 * that document.
 */
export const isNumberedSentenceOnScreen = async (
  page: Page,
  sentenceNumber: number,
) =>
  (await getReader(page)).evaluate(
    (reader, { sentence, id }) => {
      const chapterDocument = reader.book.spineItemsManager.get(
        reader.pagination.state.begin.spineItemIndex,
      )?.loadedDocument
      const text = chapterDocument?.getElementById(id)?.firstChild
      const frame = chapterDocument?.defaultView?.frameElement

      if (!chapterDocument || !text || !frame) {
        throw new Error("the chapter shown has no numbered sentences")
      }

      const sentenceStart = (text.textContent ?? "").indexOf(sentence)

      if (sentenceStart < 0) throw new Error(`no "${sentence}" in the chapter`)

      const range = chapterDocument.createRange()

      range.setStart(text, sentenceStart)
      range.setEnd(text, sentenceStart + sentence.length)

      // The frame can be scaled: its box in the window, over its own size.
      const frameBox = frame.getBoundingClientRect()
      const scale = {
        x: frameBox.width / frame.clientWidth,
        y: frameBox.height / frame.clientHeight,
      }

      return Array.from(range.getClientRects()).some((lineBox) => {
        const left = frameBox.left + lineBox.left * scale.x
        const right = frameBox.left + lineBox.right * scale.x
        const top = frameBox.top + lineBox.top * scale.y
        const bottom = frameBox.top + lineBox.bottom * scale.y

        return (
          right > 0 &&
          left < window.innerWidth &&
          bottom > 0 &&
          top < window.innerHeight
        )
      })
    },
    {
      sentence: getNumberedSentence(sentenceNumber),
      id: NUMBERED_SENTENCES_ELEMENT_ID,
    },
  )

/**
 * The element of the highlight that the reader paints for the active unit of
 * the narration. The reader has none while it paints no active unit.
 */
export const locatePaintedActiveUnit = (page: Page) =>
  page.locator("[data-prose-reader-narration-active-unit]")

/** The boxes of the painted active unit, in the order of its text. */
export const locateBoxesOfPaintedActiveUnit = (page: Page) =>
  locatePaintedActiveUnit(page).locator("> *")

/**
 * The cfi of the active unit of the narration, and the text of its range in
 * the book.
 */
export const readActiveUnit = async (page: Page) =>
  (await getReader<NarrationReader>(page)).evaluate((reader) => {
    const cfi = reader.narration.state.activeUnit?.cfi

    if (cfi === undefined) throw new Error("the narration has no active unit")

    return {
      cfi,
      text: reader.book.cfi
        .resolveCfi(reader.book.cfi.parseCfi(cfi))
        .range?.toString(),
    }
  })

/**
 * The tag of each element that a tap reaches at the middle of a box of the
 * painted active unit, each tag once. A box whose middle is out of the
 * window has none.
 */
export const readTagsOfElementsTappedOnPaintedActiveUnit = (page: Page) =>
  locateBoxesOfPaintedActiveUnit(page).evaluateAll((boxElements) => [
    ...new Set(
      boxElements.flatMap((boxElement) => {
        const { left, top, right, bottom } = boxElement.getBoundingClientRect()
        const tappedElement = document.elementFromPoint(
          (left + right) / 2,
          (top + bottom) / 2,
        )

        return tappedElement ? [tappedElement.tagName] : []
      }),
    ),
  ])

/**
 * Ends the text the voice speaks, and gives the next one, read once the
 * narration plays it.
 */
export const speakNextText = async (page: Page) => {
  const reader = await getReader<NarrationReader>(page)
  // The page's window is untyped: the scenario's index.tsx sets the texts
  // its engine was asked to speak, and what ends the one it speaks.
  const numberOfSpokenTexts = await page.evaluate(() => {
    const { spokenTexts, endTextBeingSpoken } = window as unknown as {
      spokenTexts: string[]
      endTextBeingSpoken: () => void
    }
    const numberOfSpokenTexts = spokenTexts.length

    endTextBeingSpoken()

    return numberOfSpokenTexts
  })
  const handle = await page.waitForFunction(
    ({ reader, numberOfSpokenTexts }) => {
      const { spokenTexts } = window as unknown as { spokenTexts: string[] }

      return reader.narration.state.status === "playing" &&
        spokenTexts.length > numberOfSpokenTexts
        ? spokenTexts[spokenTexts.length - 1]
        : undefined
    },
    { reader, numberOfSpokenTexts },
  )
  const nextText = await handle.jsonValue()

  if (nextText === undefined) throw new Error("the narration does not go on")

  return nextText
}

/**
 * The page of its spine item that the active unit of the narration starts
 * on, as its document is laid out now. The spine item of that unit has to be
 * loaded: the reader shows it.
 */
export const readPageOfActiveUnit = async (page: Page) =>
  (await getReader<NarrationReader>(page)).evaluate((reader) => {
    const { activeUnit } = reader.narration.state

    if (!activeUnit) throw new Error("the narration has no active unit")

    const { range, spineItem } = reader.book.cfi.resolveCfi(
      reader.book.cfi.parseCfi(activeUnit.cfi),
    )

    if (!range || !spineItem) {
      throw new Error("the active unit is not in a loaded document")
    }

    return reader.book.spine.locator.getSpineItemPageIndexFromNode(
      { node: range.startContainer, offset: range.startOffset },
      spineItem,
    )
  })

/**
 * Starts to record the navigation requests the reader is told of, and gives
 * a function that reads the type of the target of each one so far.
 */
export const recordTargetTypesOfNavigationRequests = async (page: Page) => {
  const targetTypes = await (
    await getReader<NarrationReader>(page)
  ).evaluateHandle((reader) => {
    const targetTypes: string[] = []

    reader.navigation.navigationRequest$.subscribe(({ target }) => {
      targetTypes.push(target.type)
    })

    return targetTypes
  })

  return () => targetTypes.jsonValue()
}

/**
 * Starts the narration at the last text of a spine item, and gives the text
 * its voice speaks, read once the narration plays it.
 */
export const playFromLastTextOfSpineItem = async (
  page: Page,
  spineItemIndex: number,
) => {
  const reader = await getReader<NarrationReader>(page)

  await reader.evaluate((reader, spineItemIndex) => {
    const spineItem = reader.book.spineItemsManager.get(spineItemIndex)
    const spineItemDocument = spineItem?.loadedDocument

    if (!spineItem || !spineItemDocument) {
      throw new Error(`spine item ${spineItemIndex} has no loaded document`)
    }

    const texts = spineItemDocument.createTreeWalker(
      spineItemDocument.body,
      NodeFilter.SHOW_TEXT,
    )
    let lastText: Node | undefined

    while (texts.nextNode()) {
      if (texts.currentNode.textContent?.trim()) lastText = texts.currentNode
    }

    if (!lastText) throw new Error(`spine item ${spineItemIndex} has no text`)

    const range = spineItemDocument.createRange()

    range.setStart(lastText, 0)
    range.collapse(true)
    reader.narration.playFromCfi(
      reader.book.cfi.generateCfiFromRange(range, spineItem.item),
    )
  }, spineItemIndex)

  await page.waitForFunction(
    (reader) => reader.narration.state.status === "playing",
    reader,
  )
}
