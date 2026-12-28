// @vitest-environment jsdom

import { createReader, type SpineItem } from "@prose-reader/core"
import { filter, firstValueFrom, from } from "rxjs"
import { describe, expect, it, onTestFinished, vi } from "vitest"
import { pdfEnhancer } from "../pdfEnhancer.ts"
import {
  createArchiveFromMockedPdf,
  onePagePdfManifest,
} from "../tests/onePagePdf.ts"

/**
 * The mocked pdf.js opens a one-page document with no outline. It draws the
 * page at once, renders its text with `renderTextLayer`, and lists each text
 * layer in creation order.
 */
const pdfjs = vi.hoisted(() => {
  const renderTextLayer = vi.fn(() => Promise.resolve())

  class TextLayer {
    update = vi.fn()
    cancel = vi.fn()
    render = renderTextLayer

    constructor() {
      textLayers.push(this)
    }
  }

  const textLayers: TextLayer[] = []
  const page = {
    getViewport: () => ({ width: 100, height: 200 }),
    render: () => ({ promise: Promise.resolve(), cancel: () => undefined }),
    streamTextContent: () => new ReadableStream(),
    cleanup: () => undefined,
  }

  return {
    TextLayer,
    textLayers,
    renderTextLayer,
    document: {
      numPages: 1,
      getPage: () => Promise.resolve(page),
      getOutline: () => Promise.resolve(null),
    },
  }
})

vi.mock("pdfjs-dist", () => ({
  getDocument: () => ({
    promise: Promise.resolve(pdfjs.document),
    destroy: () => Promise.resolve(),
  }),
  RenderingCancelledException: class RenderingCancelledException extends Error {},
  TextLayer: pdfjs.TextLayer,
}))

/** jsdom has no such observers, and nothing here depends on what they report. */
class InertObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

/**
 * The only page of a PDF, attached to the document. Its reader is not mounted,
 * so the page loads, unloads and is laid out only when a test asks.
 */
const createPdfPage = () => {
  vi.stubGlobal(`IntersectionObserver`, InertObserver)
  vi.stubGlobal(`ResizeObserver`, InertObserver)
  onTestFinished(() => {
    vi.unstubAllGlobals()
  })

  const reader = pdfEnhancer(createReader)({
    manifest: onePagePdfManifest,
    pdf: {
      pdfjsViewerInlineCss: ``,
      getArchiveForItem: () => from(createArchiveFromMockedPdf()),
    },
  })
  const spineItem = reader.spineItemsManager.get(0)

  if (!spineItem) throw new Error(`the book has no page`)

  /**
   * Overrides a property of the blank document of each frame created from now
   * on. jsdom loads the frame as it is attached, before the renderer reads
   * its document.
   */
  const overrideInNewFrameDocuments = (
    property: `fonts` | `readyState`,
    value: unknown,
  ) => {
    reader.hookManager.register(
      `item.onDocumentCreated`,
      function overrideOnceFrameHasDocument({ documentContainer }) {
        const frame = documentContainer.querySelector(`iframe`)

        frame?.addEventListener(
          `load`,
          () => {
            Object.defineProperty(frame.contentDocument, property, { value })
          },
          { once: true },
        )
      },
    )
  }

  // jsdom has no `document.fonts`, which the renderer waits on.
  overrideInNewFrameDocuments(`fonts`, [])

  spineItem.attach(document.body)
  onTestFinished(() => {
    reader.destroy()
  })

  return {
    spineItem,
    /**
     * Keeps each new frame loading once it is attached, as a browser that
     * loads a blank frame later does.
     */
    holdFrameLoads: () => {
      overrideInNewFrameDocuments(`readyState`, `loading`)

      return function endFrameLoad() {
        spineItem.renderer.getDocumentFrame()?.dispatchEvent(new Event(`load`))
      }
    },
  }
}

const waitForLoaded = (spineItem: SpineItem) =>
  firstValueFrom(
    spineItem
      .watch(`loadStatus`)
      .pipe(filter((loadStatus) => loadStatus === `loaded`)),
  )

const layOut = (spineItem: SpineItem) =>
  firstValueFrom(
    spineItem.layout({
      spreadPosition: `none`,
      horizontalOffset: 0,
      isLastItem: true,
      edgeX: 0,
      edgeY: 0,
    }),
  )

const getUpdateCountOfEachTextLayer = () =>
  pdfjs.textLayers.map(({ update }) => update.mock.calls.length)

describe(`PdfRenderer`, () => {
  it(`sizes no text layer while a page loads again, and sizes the new one once it is loaded`, async () => {
    const { spineItem, holdFrameLoads } = createPdfPage()

    spineItem.load()
    await waitForLoaded(spineItem)
    await layOut(spineItem)

    expect(getUpdateCountOfEachTextLayer()).toEqual([1])

    const endFrameLoad = holdFrameLoads()
    const newTextLayerRender = Promise.withResolvers<void>()

    pdfjs.renderTextLayer.mockReturnValueOnce(newTextLayerRender.promise)
    spineItem.unload()
    spineItem.load()

    const frameDocument = await vi.waitFor(() => {
      const document = spineItem.renderer.getDocumentFrame()?.contentDocument

      if (!document) throw new Error(`the new frame is not attached yet`)

      return document
    })

    await layOut(spineItem)

    expect(
      getUpdateCountOfEachTextLayer(),
      `a layout while the frame loads leaves the previous text layer alone`,
    ).toEqual([1])
    expect(
      frameDocument.body.getAttribute(`style`),
      `a layout while the frame loads leaves its blank document alone`,
    ).toBeNull()

    endFrameLoad()
    await layOut(spineItem)

    expect(
      getUpdateCountOfEachTextLayer(),
      `a layout while the new text layer renders leaves both alone`,
    ).toEqual([1, 0])

    newTextLayerRender.resolve()
    await waitForLoaded(spineItem)
    await layOut(spineItem)

    expect(getUpdateCountOfEachTextLayer()).toEqual([1, 1])
  })
})
