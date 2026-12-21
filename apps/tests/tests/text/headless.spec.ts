import { expect } from "@playwright/test"
import { waitForSpineItemReady } from "../utils"
import { getReader } from "../utils/reader"
import { test } from "../utils/test"

// The phrase comes after a character that is not ASCII, and after characters
// that are markup in HTML: a document that reads them another way has the
// phrase at another offset.
const TEXT_OF_BOOK = `Call me Ishmaël. If a<b && c>d, never mind how long, I went to sea.`
const PHRASE = `never mind how long`

test.describe("Given a text file", () => {
  test("a cfi made in its headless document resolves to the same text in the document on screen", async ({
    page,
  }) => {
    await page.goto(
      `http://localhost:3333/tests/text/index.html?text=${encodeURIComponent(TEXT_OF_BOOK)}`,
    )
    await waitForSpineItemReady(page, [0])

    const phraseInBothDocuments = await (await getReader(page)).evaluate(
      async (reader, phrase) => {
        const spineItem = reader.book.spineItemsManager.get(0)

        if (!spineItem) throw new Error("the book has no spine item")

        const headlessDocument = await new Promise<
          { doc: Document; release: () => void } | undefined
        >((resolve, reject) => {
          reader.renderHeadless(0).subscribe({ next: resolve, error: reject })
        })

        if (!headlessDocument) return { hasHeadlessDocument: false }

        const texts = headlessDocument.doc.createTreeWalker(
          headlessDocument.doc.body,
          NodeFilter.SHOW_TEXT,
        )
        let text = texts.nextNode()

        while (text && !text.textContent?.includes(phrase)) {
          text = texts.nextNode()
        }

        if (!text) throw new Error("the headless document has no such phrase")

        const offsetOfPhrase = text.textContent?.indexOf(phrase) ?? 0
        const rangeInHeadlessDocument = headlessDocument.doc.createRange()

        rangeInHeadlessDocument.setStart(text, offsetOfPhrase)
        rangeInHeadlessDocument.setEnd(text, offsetOfPhrase + phrase.length)

        const cfi = reader.book.cfi.generateCfiFromRange(
          rangeInHeadlessDocument,
          spineItem.item,
        )
        const { range: rangeOnScreen } = reader.book.cfi.resolveCfi(
          reader.book.cfi.parseCfi(cfi),
        )

        headlessDocument.release()

        return {
          hasHeadlessDocument: true,
          textInHeadlessDocument: rangeInHeadlessDocument.toString(),
          textOnScreen: rangeOnScreen?.toString(),
          isRangeInDocumentOnScreen:
            rangeOnScreen?.startContainer.ownerDocument ===
            spineItem.renderer.getDocumentFrame()?.contentDocument,
          textOfBookOnScreen: spineItem.renderer
            .getDocumentFrame()
            ?.contentDocument?.querySelector("pre")?.textContent,
        }
      },
      PHRASE,
    )

    expect(phraseInBothDocuments).toEqual({
      hasHeadlessDocument: true,
      textInHeadlessDocument: PHRASE,
      textOnScreen: PHRASE,
      isRangeInDocumentOnScreen: true,
      textOfBookOnScreen: TEXT_OF_BOOK,
    })
  })
})
