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
      const chapterDocument = reader.spineItemsManager.get(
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
