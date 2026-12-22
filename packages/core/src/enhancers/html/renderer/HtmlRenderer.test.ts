import { resolveObjectURL } from "node:buffer"
import type { Manifest } from "@prose-reader/shared"
import {
  Document as HappyDOMDocument,
  type Window as HappyDOMWindow,
} from "happy-dom"
import { firstValueFrom, of } from "rxjs"
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest"
import { Context } from "../../../context/Context.ts"
import { HookManager } from "../../../hooks/HookManager.ts"
import { ReaderSettingsManager } from "../../../settings/ReaderSettingsManager.ts"
import { ResourceHandler } from "../../../spineItem/resources/ResourceHandler.ts"
import { createTestManifest } from "../../../tests/utils.ts"
import { Viewport } from "../../../viewport/Viewport.ts"
import { HtmlRenderer } from "./HtmlRenderer.ts"

const isHappyDOMWindow = (value: object): value is HappyDOMWindow =>
  `happyDOM` in value

const getHappyDOMWindow = () => {
  if (!isHappyDOMWindow(window)) throw new Error(`these tests need happy-dom`)

  return window
}

const SVG_NAMESPACE = `http://www.w3.org/2000/svg`
const XLINK_NAMESPACE = `http://www.w3.org/1999/xlink`

type Resource = { mediaType: string; body: string | Uint8Array<ArrayBuffer> }

const ONE_PIXEL_PNG_DATA_URL = `data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=`

type HeldRequest = { load: () => void; fail: () => void }

/** The part of a `FontFace` the renderer reads. */
type TestFontFace = {
  family: string
  readonly status: FontFaceLoadStatus
  loaded: Promise<unknown>
}

/**
 * The font faces of each document, as its `document.fonts` lists them.
 * happy-dom has no `document.fonts`.
 */
const fontFacesByDocument = new WeakMap<Document, TestFontFace[]>()

/**
 * A font face a document lists, `unloaded` until the document is measured,
 * as laying the document out requests the fonts its text uses, then held
 * until the test loads or fails it.
 */
const listHeldFontFace = ({
  frameDocument,
  family,
  onRequest,
}: {
  frameDocument: Document
  family: string
  onRequest: (request: HeldRequest) => void
}) => {
  let status: FontFaceLoadStatus = `unloaded`
  const request = Promise.withResolvers<void>()
  const loaded = request.promise.then(
    () => {
      status = `loaded`
    },
    (error) => {
      status = `error`

      throw error
    },
  )

  // A face nothing waits on would report its failure as unhandled.
  loaded.catch(() => undefined)

  const face: TestFontFace = {
    family,
    get status() {
      return status
    },
    loaded,
  }

  const root = frameDocument.documentElement
  const measureRoot = root.getBoundingClientRect.bind(root)

  root.getBoundingClientRect = () => {
    if (status === `unloaded`) {
      status = `loading`
      onRequest({
        load: () => request.resolve(),
        fail: () => request.reject(new Error(`${family} failed`)),
      })
    }

    return measureRoot()
  }

  fontFacesByDocument.set(frameDocument, [
    ...(fontFacesByDocument.get(frameDocument) ?? []),
    face,
  ])
}

const svgWith = (image: string) =>
  `<svg xmlns="${SVG_NAMESPACE}" xmlns:xlink="${XLINK_NAMESPACE}">${image}</svg>`

const getSvgImageReference = (image: Element) =>
  image.getAttributeNS(null, `href`) ??
  image.getAttributeNS(XLINK_NAMESPACE, `href`)

const documentWith = (head: string, body = `<p>content</p>`) =>
  `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <head>${head}</head>
  <body>${body}</body>
</html>`

const readObjectUrl = async (url: string | null | undefined) =>
  url ? resolveObjectURL(url)?.text() : undefined

/**
 * Serves the frame's blob urls through happy-dom's fetch interceptor, holding
 * each stylesheet, and each image when asked, until the test loads or fails
 * it. With `servesAtUrls`, `getResource` gives nothing, and the interceptor
 * serves the document and its resources at their urls instead, as a server or
 * a service worker does, answering any other url of the page's origin with a
 * 404.
 */
const createHarness = ({
  documentHref,
  resources,
  failingResources = [],
  holdsImages = false,
  servesAtUrls = false,
  resourceUrls = {},
  fontFamilies = [],
  spineItem = {},
}: {
  documentHref: string
  resources: Record<string, Resource>
  failingResources?: string[]
  holdsImages?: boolean
  servesAtUrls?: boolean
  /** The url `getResource` gives for a resource, by the resource's href. */
  resourceUrls?: Record<string, string>
  /** The fonts the document's text uses, each held once requested. */
  fontFamilies?: string[]
  /** What the manifest says of the document's item, over the defaults. */
  spineItem?: Partial<Manifest[`spineItems`][number]>
}) => {
  const happyDOMWindow = getHappyDOMWindow()
  const stylesheetRequests: HeldRequest[] = []
  const imageRequests: HeldRequest[] = []
  const fontRequests: HeldRequest[] = []
  const served: Record<string, Resource> = { ...resources }
  let holdsStylesheets = true

  const getRequestedResource = async (
    url: string,
  ): Promise<Resource | undefined> => {
    const blob = resolveObjectURL(url)

    if (blob) return { mediaType: blob.type, body: await blob.text() }

    return servesAtUrls ? served[url] : undefined
  }

  happyDOMWindow.happyDOM.settings.enableImageFileLoading = true
  happyDOMWindow.happyDOM.settings.fetch.interceptor = {
    beforeAsyncRequest: async ({ request, window: requestWindow }) => {
      const resource = await getRequestedResource(request.url)

      if (!resource) {
        return servesAtUrls && request.url.startsWith(window.location.origin)
          ? new requestWindow.Response(``, { status: 404 })
          : undefined
      }

      const respond = () =>
        new requestWindow.Response(resource.body, {
          headers: { "content-type": resource.mediaType },
        })

      const heldRequests =
        resource.mediaType === `text/css` && holdsStylesheets
          ? stylesheetRequests
          : holdsImages && resource.mediaType.startsWith(`image/`)
            ? imageRequests
            : undefined

      if (!heldRequests) return respond()

      return new Promise((resolve, reject) => {
        heldRequests.push({
          load: () => resolve(respond()),
          fail: () => reject(new Error(`${resource.mediaType} failed`)),
        })
      })
    },
  }

  const item: Manifest[`spineItems`][number] = {
    id: `document`,
    index: 0,
    href: documentHref,
    containerUri: `EPUB/Content/page.xhtml`,
    mediaType: `application/xhtml+xml`,
    ...spineItem,
  }
  /** The href of each resource the reader asked `getResource` for. */
  const requestedResourceHrefs: string[] = []
  const context = new Context(
    createTestManifest({
      spineItems: [item],
      items: [
        item,
        ...Object.entries(resources).map(([href, { mediaType }], index) => ({
          id: `resource-${index}`,
          href,
          mediaType,
        })),
        ...failingResources.map((href, index) => ({
          id: `failing-resource-${index}`,
          href,
        })),
      ],
    }),
  )
  const settings = new ReaderSettingsManager(
    {
      getResource: (resourceItem) => {
        requestedResourceHrefs.push(resourceItem.href)

        if (failingResources.includes(resourceItem.href)) {
          throw new Error(`the archive could not read ${resourceItem.href}`)
        }

        const resourceUrl = resourceUrls[resourceItem.href]

        if (resourceUrl) return of(new URL(resourceUrl))

        const resource = served[resourceItem.href]

        return of(
          resource && !servesAtUrls
            ? new Response(resource.body, {
                headers: { "content-type": resource.mediaType },
              })
            : undefined,
        )
      },
    },
    context,
  )
  const viewport = new Viewport(context, settings)
  // happy-dom lays nothing out: the size a shown container gives the viewport
  let viewportSize = { width: 100, height: 100 }

  vi.spyOn(viewport.value.element, `clientWidth`, `get`).mockImplementation(
    () => viewportSize.width,
  )
  vi.spyOn(viewport.value.element, `clientHeight`, `get`).mockImplementation(
    () => viewportSize.height,
  )

  const hookManager = new HookManager()
  const containerElement = document.createElement(`div`)
  let hasFrameLoaded = false

  hookManager.register(`item.onDocumentCreated`, ({ documentContainer }) => {
    documentContainer.addEventListener(`load`, () => {
      hasFrameLoaded = true
    })
  })

  /**
   * happy-dom never loads an SVG image, so this reports each one loaded once
   * it is swapped in, from a task as a browser does.
   */
  if (!holdsImages) {
    hookManager.register(`item.onDocumentCreated`, ({ documentContainer }) => {
      if (!(documentContainer instanceof HTMLIFrameElement)) return

      documentContainer.addEventListener(`load`, () => {
        const frameDocument = documentContainer.contentDocument
        const frameView = frameDocument?.defaultView

        if (!frameDocument || !frameView) return

        const reportedImages = new Set<Element>()

        new frameView.MutationObserver(() => {
          for (const image of frameDocument.querySelectorAll(`image`)) {
            const isSwapped = getSvgImageReference(image)?.startsWith(`blob:`)

            if (!isSwapped || reportedImages.has(image)) continue

            reportedImages.add(image)
            setTimeout(() => image.dispatchEvent(new Event(`load`)))
          }
        }).observe(frameDocument, { attributes: true, subtree: true })
      })
    })
  }

  /**
   * happy-dom never loads an image from its `srcset`, and reports it complete
   * at once. Holding images, this holds each one without a `src` as a browser
   * loading the candidate it picks would, until the test loads or fails it.
   * It runs before the renderer hears that the frame loaded.
   */
  if (holdsImages) {
    hookManager.register(`item.onDocumentCreated`, ({ documentContainer }) => {
      if (!(documentContainer instanceof HTMLIFrameElement)) return

      documentContainer.addEventListener(`load`, () => {
        const imagesWithoutSrc =
          documentContainer.contentDocument?.querySelectorAll(
            `img:not([src])`,
          ) ?? []

        for (const image of imagesWithoutSrc) {
          let isComplete = false

          Object.defineProperty(image, `complete`, { get: () => isComplete })
          imageRequests.push({
            load: () => {
              isComplete = true
              image.dispatchEvent(new Event(`load`))
            },
            fail: () => {
              isComplete = true
              image.dispatchEvent(new Event(`error`))
            },
          })
        }
      })
    })
  }

  hookManager.register(`item.onDocumentCreated`, ({ documentContainer }) => {
    if (!(documentContainer instanceof HTMLIFrameElement)) return

    documentContainer.addEventListener(`load`, () => {
      const frameDocument = documentContainer.contentDocument

      if (!frameDocument) return

      for (const family of fontFamilies) {
        listHeldFontFace({
          frameDocument,
          family,
          onRequest: (request) => fontRequests.push(request),
        })
      }
    })
  })

  document.body.appendChild(containerElement)

  const renderer = new HtmlRenderer({
    context,
    settings,
    hookManager,
    item,
    containerElement,
    resourcesHandler: new ResourceHandler(item, settings),
    viewport,
  })

  const getDocument = () => renderer.getDocumentFrame()?.contentDocument

  const waitForSwappedSvgImages = () =>
    vi.waitFor(() => {
      const images = Array.from(getDocument()?.querySelectorAll(`image`) ?? [])

      expect(images).not.toHaveLength(0)

      for (const image of images) {
        expect(getSvgImageReference(image)).toMatch(/^blob:/)
      }

      return images
    })

  return {
    requestedResourceHrefs,
    renderer,
    getDocument,
    waitForFrameLoaded: () =>
      vi.waitFor(() => expect(hasFrameLoaded).toBe(true)),
    load: (body: string) => {
      served[documentHref] = { mediaType: `application/xhtml+xml`, body }
      renderer.load()
    },
    waitForStylesheetRequests: (count: number) =>
      vi.waitFor(() => {
        expect(stylesheetRequests).toHaveLength(count)

        return stylesheetRequests
      }),
    /** Answers the stylesheet requests held, and those made from now on. */
    releaseStylesheets: () => {
      holdsStylesheets = false

      for (const request of stylesheetRequests) request.load()
    },
    waitForFontRequests: (count: number) =>
      vi.waitFor(() => {
        expect(
          fontRequests,
          `the fonts laying the document out requested`,
        ).toHaveLength(count)

        return fontRequests
      }),
    /** Lists one more font the document's text uses, held once requested. */
    listFontFace: (family: string) => {
      const frameDocument = getDocument()

      if (!frameDocument) throw new Error(`no document to list a font in`)

      listHeldFontFace({
        frameDocument,
        family,
        onRequest: (request) => fontRequests.push(request),
      })
    },
    waitForImageRequests: (count: number) =>
      vi.waitFor(() => {
        expect(imageRequests).toHaveLength(count)

        return imageRequests
      }),
    waitForSwappedSvgImages,
    waitForLoaded: () =>
      vi.waitFor(() => expect(renderer.value.loadStatus).toBe(`loaded`)),
    /** A release of the document waits for the viewport to be free. */
    setViewportState: (state: `free` | `busy`) => {
      context.bridgeEvent.viewportStateSubject.next(state)
    },
    /** Resizes the viewport, and reports it as a browser does once laid out. */
    resizeViewport: (size: { width: number; height: number }) => {
      viewportSize = size
      reportResize()
    },
    cleanup: () => {
      renderer.destroy()
      viewport.destroy()
      settings.destroy()
      context.destroy()
      containerElement.remove()
    },
  }
}

const resizeReports = new Set<() => void>()

/** How many resize observers watch an element, such as the viewport's. */
const watchingResizeObservers = () => resizeReports.size

const reportResize = () => {
  for (const report of [...resizeReports]) report()
}

/** A resize observer that reports only when a test resizes the viewport. */
class TestResizeObserver {
  private readonly report: () => void

  constructor(callback: ResizeObserverCallback) {
    // Cast: the viewport reads no entry, nor the observer it is given.
    this.report = () => callback([], this as unknown as ResizeObserver)
  }

  observe() {
    resizeReports.add(this.report)
  }

  unobserve() {
    resizeReports.delete(this.report)
  }

  disconnect() {
    resizeReports.delete(this.report)
  }
}

beforeAll(() => {
  vi.stubGlobal(`ResizeObserver`, TestResizeObserver)
})

afterAll(() => {
  vi.unstubAllGlobals()
})

/**
 * happy-dom has no `document.fonts`, which the renderer waits on. Its `ready`
 * is settled whatever is loading, as WebKit's is once a font has been loading
 * for longer than its block period.
 */
beforeAll(() => {
  Object.defineProperty(HappyDOMDocument.prototype, `fonts`, {
    configurable: true,
    get(this: Document) {
      const faces = fontFacesByDocument.get(this) ?? []

      return {
        ready: Promise.resolve(),
        [Symbol.iterator]: () => faces[Symbol.iterator](),
      }
    },
  })
})

afterAll(() => {
  Reflect.deleteProperty(HappyDOMDocument.prototype, `fonts`)
})

let cleanup: (() => void) | undefined

afterEach(() => {
  cleanup?.()
  cleanup = undefined
  getHappyDOMWindow().happyDOM.settings.fetch.interceptor = null
  getHappyDOMWindow().happyDOM.settings.enableImageFileLoading = false
  vi.useRealTimers()
})

// rxjs schedules delays with intervals
const useRxjsFakeTimers = () =>
  vi.useFakeTimers({
    toFake: [`setTimeout`, `clearTimeout`, `setInterval`, `clearInterval`],
  })

const setup = (params: Parameters<typeof createHarness>[0]) => {
  const harness = createHarness(params)

  cleanup = harness.cleanup

  return harness
}

describe(`HtmlRenderer`, () => {
  describe(`given a headless render`, () => {
    const documentHref = `https://book.invalid/EPUB/chapter.xhtml`
    const renderHeadlessWithMediaType = (mediaType: string) => {
      const { renderer } = setup({
        documentHref,
        resources: {
          [documentHref]: {
            mediaType,
            body: documentWith(``, `<p>a text</p>`),
          },
        },
      })

      return firstValueFrom(renderer.renderHeadless())
    }

    it.each([
      `application/xhtml+xml`,
      `text/html`,
      // A server can add parameters to the media type, and write it in any case.
      `application/xhtml+xml; charset=utf-8`,
      `text/html;charset=UTF-8`,
      `Text/HTML`,
    ])(`gives the document of a resource served as %s`, async (mediaType) => {
      const headlessDocument = await renderHeadlessWithMediaType(mediaType)

      expect(headlessDocument?.doc.querySelector(`p`)?.textContent).toBe(
        `a text`,
      )
    })

    /** The bytes of a document that says "café", with its é as `eAcute`. */
    const getBytesOfCafeDocument = (eAcute: number[]) => {
      const textEncoder = new TextEncoder()

      return new Uint8Array([
        ...textEncoder.encode(`<html><body><p>caf`),
        ...eAcute,
        ...textEncoder.encode(`</p></body></html>`),
      ])
    }

    const renderHeadlessParagraph = async (resource: Resource) => {
      const { renderer } = setup({
        documentHref,
        resources: { [documentHref]: resource },
      })
      const headlessDocument = await firstValueFrom(renderer.renderHeadless())

      return headlessDocument?.doc.querySelector(`p`)?.textContent
    }

    it(`reads the text of a document in the charset its content type declares`, async () => {
      expect(
        await renderHeadlessParagraph({
          mediaType: `text/html; charset=windows-1252`,
          // In windows-1252 an é is one byte, which is not valid UTF-8.
          body: getBytesOfCafeDocument([0xe9]),
        }),
      ).toBe(`café`)
    })

    it.each([`text/html`, `text/html; charset=not-a-charset`])(
      `reads as UTF-8 the text of a document served as %s`,
      async (mediaType) => {
        expect(
          await renderHeadlessParagraph({
            mediaType,
            body: getBytesOfCafeDocument([0xc3, 0xa9]),
          }),
        ).toBe(`café`)
      },
    )

    it.each([`image/png`, `application/octet-stream`])(
      `gives no document for a resource served as %s, which is not one`,
      async (mediaType) => {
        expect(await renderHeadlessWithMediaType(mediaType)).toBeUndefined()
      },
    )

    it.each([
      {
        name: `the media type of its item`,
        href: `https://book.invalid/EPUB/page`,
        spineItem: { mediaType: `image/png` },
      },
      {
        name: `the extension of its item`,
        href: `https://book.invalid/EPUB/page.png`,
        spineItem: { mediaType: undefined },
      },
    ])(
      `does not request the resource of an image, known by $name: a comic has one for each page`,
      async ({ href, spineItem }) => {
        const { renderer, requestedResourceHrefs } = setup({
          documentHref: href,
          spineItem,
          resources: { [href]: { mediaType: `image/png`, body: `a` } },
        })

        expect(await firstValueFrom(renderer.renderHeadless())).toBeUndefined()
        expect(requestedResourceHrefs).toEqual([])
      },
    )

    it(`does not build the page of an image, which decodes the image`, async () => {
      const createImageBitmapOfTest = vi.fn()
      const createImageBitmapOfEnvironment = globalThis.createImageBitmap

      Object.assign(globalThis, { createImageBitmap: createImageBitmapOfTest })
      onTestFinished(() => {
        Object.assign(globalThis, {
          createImageBitmap: createImageBitmapOfEnvironment,
        })
      })

      await renderHeadlessWithMediaType(`image/png`)

      expect(createImageBitmapOfTest).not.toHaveBeenCalled()
    })

    describe(`of a text file`, () => {
      const textFileHref = `https://book.invalid/EPUB/chapter.txt`
      const textFile: Resource = {
        mediaType: `text/plain; charset=utf-8`,
        body: `Call me Ishmael.\nSome years ago.`,
      }

      const renderTextFileHeadless = async (resource: Resource) => {
        const { renderer } = setup({
          documentHref: textFileHref,
          resources: { [textFileHref]: resource },
        })

        return (await firstValueFrom(renderer.renderHeadless()))?.doc
      }

      it(`gives the page the file is shown as, with its text`, async () => {
        const headlessDocument = await renderTextFileHeadless(textFile)

        expect(headlessDocument?.querySelector(`pre`)?.textContent).toBe(
          `Call me Ishmael.\nSome years ago.`,
        )
      })

      const textFileInWindows1252: Resource = {
        mediaType: `text/plain; charset=windows-1252`,
        // "café", with its é as the one byte of windows-1252.
        body: new Uint8Array([0x63, 0x61, 0x66, 0xe9]),
      }

      it(`reads its text in the charset its content type declares`, async () => {
        const headlessDocument = await renderTextFileHeadless(
          textFileInWindows1252,
        )

        expect(headlessDocument?.querySelector(`pre`)?.textContent).toBe(`café`)
      })

      it(`shows the characters of the file as text, not as markup`, async () => {
        const textOfFile = `if (a<b && c>d) return "<b>bold</b>" &amp; more`
        const headlessDocument = await renderTextFileHeadless({
          mediaType: `text/plain`,
          body: textOfFile,
        })
        const pre = headlessDocument?.querySelector(`pre`)

        expect(pre?.textContent).toBe(textOfFile)
        expect(pre?.children).toHaveLength(0)
      })

      it(`is found by the extension of its item when its resource declares no media type`, async () => {
        const headlessDocument = await renderTextFileHeadless({
          mediaType: ``,
          body: `a text`,
        })

        expect(headlessDocument?.querySelector(`pre`)?.textContent).toBe(
          `a text`,
        )
      })
    })

    it(`gives no document for a document whose resource declares no media type, which the frame cannot show either`, async () => {
      expect(await renderHeadlessWithMediaType(``)).toBeUndefined()
    })

    /** The bytes of a document that says "café", in UTF-16. */
    const getBytesOfCafeDocumentInUtf16 = (isLittleEndian: boolean) => {
      const textOfDocument = `<html><body><p>café</p></body></html>`
      const bytes = new Uint8Array(textOfDocument.length * 2)
      const view = new DataView(bytes.buffer)

      for (const [index, character] of [...textOfDocument].entries()) {
        view.setUint16(index * 2, character.charCodeAt(0), isLittleEndian)
      }

      return [...bytes]
    }

    it.each([
      {
        name: `UTF-8`,
        byteOrderMark: [0xef, 0xbb, 0xbf],
        bytesOfDocument: [...getBytesOfCafeDocument([0xc3, 0xa9])],
      },
      {
        name: `UTF-16 in big endian`,
        byteOrderMark: [0xfe, 0xff],
        bytesOfDocument: getBytesOfCafeDocumentInUtf16(false),
      },
      {
        name: `UTF-16 in little endian`,
        byteOrderMark: [0xff, 0xfe],
        bytesOfDocument: getBytesOfCafeDocumentInUtf16(true),
      },
    ])(
      `reads the text of a document in $name by its byte order mark, over the charset its content type declares`,
      async ({ byteOrderMark, bytesOfDocument }) => {
        expect(
          await renderHeadlessParagraph({
            mediaType: `text/html; charset=windows-1252`,
            body: new Uint8Array([...byteOrderMark, ...bytesOfDocument]),
          }),
        ).toBe(`café`)
      },
    )
  })

  /**
   * Hidden under `display: none`, the viewport measures 0 by 0, and so does
   * the frame: the browser requests none of its fonts, which then read as
   * ready before they arrive.
   */
  describe(`given a viewport with no size, as when its container is hidden`, () => {
    it(`is not loaded until the viewport has a size`, async () => {
      const { load, resizeViewport, renderer, waitForLoaded } = setup({
        documentHref: `https://book.invalid/EPUB/chapter.xhtml`,
        resources: {},
      })

      resizeViewport({ width: 0, height: 0 })
      load(documentWith(``))

      // the document waits on the viewport's size
      await vi.waitFor(() => expect(watchingResizeObservers()).toBe(1))

      expect(renderer.value.loadStatus).toBe(`loading`)

      resizeViewport({ width: 100, height: 100 })

      await waitForLoaded()
    })
  })

  describe(`given a document with links the browser never fetches`, () => {
    const head = `
      <link rel="stylesheet" href="css/epub.css" />
      <link rel="pronunciation" href="lexicon/en.pls" type="application/pls+xml" hreflang="en" />
      <link rel="pronunciation" href="lexicon/fr.pls" type="application/pls+xml" hreflang="fr" />
    `
    const resources = {
      "https://book.invalid/EPUB/css/epub.css": {
        mediaType: `text/css`,
        body: `p {}`,
      },
      "https://book.invalid/EPUB/lexicon/en.pls": {
        mediaType: `application/pls+xml`,
        body: `<lexicon xml:lang="en"/>`,
      },
      "https://book.invalid/EPUB/lexicon/fr.pls": {
        mediaType: `application/pls+xml`,
        body: `<lexicon xml:lang="fr"/>`,
      },
    }

    it(`loads once its stylesheet has, without waiting on the other links`, async () => {
      const { load, waitForStylesheetRequests, waitForLoaded, renderer } =
        setup({
          documentHref: `https://book.invalid/EPUB/ch03s03.xhtml`,
          resources,
        })

      load(documentWith(head))

      const [stylesheet] = await waitForStylesheetRequests(1)

      expect(renderer.value.loadStatus).toBe(`loading`)

      stylesheet?.load()

      await waitForLoaded()
    })

    it(`still points those links at their content`, async () => {
      const { load, waitForStylesheetRequests, waitForLoaded, getDocument } =
        setup({
          documentHref: `https://book.invalid/EPUB/ch03s03.xhtml`,
          resources,
        })

      load(documentWith(head))

      const [stylesheet] = await waitForStylesheetRequests(1)

      stylesheet?.load()

      await waitForLoaded()

      const lexicons = Array.from(
        getDocument()?.querySelectorAll(`link[rel="pronunciation"]`) ?? [],
        (link) => readObjectUrl(link.getAttribute(`href`)),
      )

      expect(await Promise.all(lexicons)).toEqual([
        `<lexicon xml:lang="en"/>`,
        `<lexicon xml:lang="fr"/>`,
      ])
    })
  })

  describe(`given a document with stylesheets`, () => {
    const resources = {
      "https://book.invalid/EPUB/css/a.css": {
        mediaType: `text/css`,
        body: `.a {}`,
      },
      "https://book.invalid/EPUB/css/b.css": {
        mediaType: `text/css`,
        body: `.b {}`,
      },
    }
    const head = `
      <link rel="stylesheet" href="css/a.css" />
      <link rel="stylesheet" media="speech" href="css/b.css" />
    `

    it(`is not loaded until every one of them has settled`, async () => {
      const {
        load,
        waitForStylesheetRequests,
        waitForLoaded,
        renderer,
        getDocument,
      } = setup({
        documentHref: `https://book.invalid/EPUB/chapter.xhtml`,
        resources,
      })

      load(documentWith(head))

      const [first, second] = await waitForStylesheetRequests(2)

      first?.load()

      await vi.waitFor(() => expect(getDocument()?.styleSheets).toHaveLength(1))

      expect(renderer.value.loadStatus).toBe(`loading`)

      second?.load()

      await waitForLoaded()
    })

    it(`loads without one that fails`, async () => {
      const { load, waitForStylesheetRequests, waitForLoaded } = setup({
        documentHref: `https://book.invalid/EPUB/chapter.xhtml`,
        resources,
      })

      load(documentWith(head))

      const [first, second] = await waitForStylesheetRequests(2)

      first?.fail()
      second?.load()

      await waitForLoaded()
    })

    it(`loads without one that never reports, once it stops waiting for it`, async () => {
      useRxjsFakeTimers()

      const { load, waitForStylesheetRequests, waitForLoaded, renderer } =
        setup({
          documentHref: `https://book.invalid/EPUB/chapter.xhtml`,
          resources,
        })

      load(documentWith(head))

      const [first] = await waitForStylesheetRequests(2)

      first?.load()

      await vi.advanceTimersByTimeAsync(4_000)

      expect(renderer.value.loadStatus).toBe(`loading`)

      await vi.advanceTimersByTimeAsync(1_000)

      await waitForLoaded()
    })

    it(`does not wait for one the archive does not have, whose reference the browser cannot resolve against the document's blob url`, async () => {
      useRxjsFakeTimers()

      const { load, waitForFrameLoaded, renderer, getDocument } = setup({
        documentHref: `https://book.invalid/EPUB/chapter.xhtml`,
        resources,
      })

      load(documentWith(`<link rel="stylesheet" href="css/missing.css" />`))

      await waitForFrameLoaded()
      // well short of the 5 seconds the reader waits for a stylesheet at most
      await vi.advanceTimersByTimeAsync(1_000)

      expect(getDocument()?.URL).toMatch(/^blob:/)
      expect(renderer.value.loadStatus).toBe(`loaded`)
    })

    it(`waits for one whose relation is written in another case`, async () => {
      const { load, waitForLoaded, renderer, getDocument } = setup({
        documentHref: `https://book.invalid/EPUB/chapter.xhtml`,
        resources,
      })

      load(documentWith(`<link rel="StyleSheet" href="css/a.css" />`))

      // happy-dom does not fetch it, so the test reports in its place
      const link = await vi.waitFor(() => {
        const link = getDocument()?.querySelector(`link`)

        expect(link?.getAttribute(`href`)).toMatch(/^blob:/)

        return link
      })

      expect(renderer.value.loadStatus).toBe(`loading`)

      link?.dispatchEvent(new Event(`load`))

      await waitForLoaded()
    })

    it.each([
      [
        `disabled`,
        `<link rel="stylesheet" disabled="disabled" href="css/a.css" />`,
      ],
      [
        `typed as another language`,
        `<link rel="stylesheet" type="text/x-scss" href="css/a.css" />`,
      ],
    ])(
      `does not wait for one that is %s, which the browser does not fetch`,
      async (_, link) => {
        const { load, waitForLoaded, getDocument } = setup({
          documentHref: `https://book.invalid/EPUB/chapter.xhtml`,
          resources,
        })

        load(documentWith(link))

        await waitForLoaded()

        expect(
          await readObjectUrl(
            getDocument()?.querySelector(`link`)?.getAttribute(`href`),
          ),
        ).toBe(`.a {}`)
      },
    )
  })

  describe(`given a document with images`, () => {
    const documentHref = `https://book.invalid/EPUB/chapter.xhtml`
    const resources = {
      "https://book.invalid/EPUB/images/a.png": {
        mediaType: `image/png`,
        body: `a`,
      },
      "https://book.invalid/EPUB/images/b.png": {
        mediaType: `image/png`,
        body: `b`,
      },
    }

    it(`is not loaded until each of them has loaded`, async () => {
      const {
        load,
        waitForImageRequests,
        waitForLoaded,
        renderer,
        getDocument,
      } = setup({ documentHref, resources, holdsImages: true })

      load(
        documentWith(
          ``,
          `<img src="images/a.png" /><img src="images/b.png" />`,
        ),
      )

      const [first, second] = await waitForImageRequests(2)
      // `load` does not bubble, but a listener capturing on the document sees it
      const firstImageLoaded = new Promise((resolve) => {
        getDocument()?.addEventListener(`load`, resolve, {
          capture: true,
          once: true,
        })
      })

      first?.load()
      await firstImageLoaded

      expect(renderer.value.loadStatus).toBe(`loading`)

      second?.load()

      await waitForLoaded()
    })

    it(`is not loaded until its SVG image has loaded`, async () => {
      const { load, waitForSwappedSvgImages, waitForLoaded, renderer } = setup({
        documentHref,
        resources,
        holdsImages: true,
      })

      load(documentWith(``, svgWith(`<image href="images/a.png" />`)))

      const [image] = await waitForSwappedSvgImages()

      expect(renderer.value.loadStatus).toBe(`loading`)

      image?.dispatchEvent(new Event(`load`))

      await waitForLoaded()
    })

    it(`loads without the images that fail`, async () => {
      const {
        load,
        waitForImageRequests,
        waitForSwappedSvgImages,
        waitForLoaded,
      } = setup({ documentHref, resources, holdsImages: true })

      load(
        documentWith(
          ``,
          `<img src="images/a.png" />${svgWith(`<image href="images/b.png" />`)}`,
        ),
      )

      const [image] = await waitForImageRequests(1)
      const [svgImage] = await waitForSwappedSvgImages()

      image?.fail()
      svgImage?.dispatchEvent(new Event(`error`))

      await waitForLoaded()
    })

    it(`loads without an image that never reports, once it stops waiting for it`, async () => {
      useRxjsFakeTimers()

      const { load, waitForImageRequests, waitForLoaded, renderer } = setup({
        documentHref,
        resources,
        holdsImages: true,
      })

      load(documentWith(``, `<img src="images/a.png" />`))

      await waitForImageRequests(1)
      await vi.advanceTimersByTimeAsync(4_000)

      expect(renderer.value.loadStatus).toBe(`loading`)

      await vi.advanceTimersByTimeAsync(1_000)

      await waitForLoaded()
    })

    it(`marks a lazy image eager`, async () => {
      const { load, waitForLoaded, getDocument } = setup({
        documentHref,
        resources,
      })

      load(documentWith(``, `<img loading="lazy" src="images/a.png" />`))

      await waitForLoaded()

      expect(getDocument()?.querySelector(`img`)?.getAttribute(`loading`)).toBe(
        `eager`,
      )
    })

    it(`marks a lazy image with only a srcset eager`, async () => {
      const { load, waitForLoaded, getDocument } = setup({
        documentHref,
        resources,
      })

      load(documentWith(``, `<img loading="lazy" srcset="images/a.png 1x" />`))

      await waitForLoaded()

      expect(getDocument()?.querySelector(`img`)?.getAttribute(`loading`)).toBe(
        `eager`,
      )
    })

    it(`does not load when it unloads while an image is loading, and revokes the image's blob url`, async () => {
      const { load, waitForImageRequests, renderer, getDocument } = setup({
        documentHref,
        resources,
        holdsImages: true,
      })
      const loadStatuses: string[] = []

      renderer.state$.subscribe(({ loadStatus }) => {
        loadStatuses.push(loadStatus)
      })

      load(documentWith(``, `<img src="images/a.png" />`))

      await waitForImageRequests(1)

      const imageUrl = getDocument()?.querySelector(`img`)?.getAttribute(`src`)

      expect(await readObjectUrl(imageUrl)).toBe(`a`)

      renderer.unload()

      await vi.waitFor(() => expect(renderer.value.loadStatus).toBe(`idle`))

      expect(loadStatuses).not.toContain(`loaded`)
      expect(await readObjectUrl(imageUrl)).toBeUndefined()
    })
  })

  /**
   * The frame is blank until its document is in. A blank frame is 0 high in a
   * scrolled book, so a layout during the load must give no size.
   */
  describe(`given a layout while the document loads`, () => {
    const documentHref = `https://book.invalid/EPUB/chapter.xhtml`
    const resources = {
      "https://book.invalid/EPUB/images/a.png": {
        mediaType: `image/png`,
        body: `a`,
      },
    }
    const layoutParams = {
      blankPagePosition: `none`,
      minPageSpread: 1,
      minimumWidth: 100,
      spreadPosition: `none`,
    } as const

    it(`gives no size until the document has loaded`, async () => {
      const { load, waitForImageRequests, waitForLoaded, renderer } = setup({
        documentHref,
        resources,
        holdsImages: true,
      })

      load(documentWith(``, `<img src="images/a.png" />`))

      // The frame is in the page, and its document waits for its image.
      const [image] = await waitForImageRequests(1)
      const loadStatusWhenLaidOut = renderer.value.loadStatus
      const sizeWhileLoading = await firstValueFrom(
        renderer.layout(layoutParams),
      )

      image?.load()
      await waitForLoaded()

      expect({
        loadStatusWhenLaidOut,
        sizeWhileLoading,
        sizeOnceLoaded: await firstValueFrom(renderer.layout(layoutParams)),
      }).toEqual({
        loadStatusWhenLaidOut: `loading`,
        sizeWhileLoading: undefined,
        sizeOnceLoaded: {
          width: expect.any(Number),
          height: expect.any(Number),
        },
      })
    })

    it(`gives no size once an unload has cancelled the load, while the frame waits for its release`, async () => {
      const { load, waitForImageRequests, setViewportState, renderer } = setup({
        documentHref,
        resources,
        holdsImages: true,
      })

      load(documentWith(``, `<img src="images/a.png" />`))
      await waitForImageRequests(1)
      setViewportState(`busy`)
      renderer.unload()

      expect({
        loadStatusWhenLaidOut: renderer.value.loadStatus,
        size: await firstValueFrom(renderer.layout(layoutParams)),
      }).toEqual({ loadStatusWhenLaidOut: `unloading`, size: undefined })
    })

    // The item then keeps the size of its last layout, as an unloaded one.
    it(`gives no size once the loaded document unloads, while the frame waits for its release`, async () => {
      const { load, waitForLoaded, setViewportState, renderer } = setup({
        documentHref,
        resources,
      })

      load(documentWith(``, `<img src="images/a.png" />`))
      await waitForLoaded()
      setViewportState(`busy`)
      renderer.unload()

      expect({
        loadStatusWhenLaidOut: renderer.value.loadStatus,
        size: await firstValueFrom(renderer.layout(layoutParams)),
      }).toEqual({ loadStatusWhenLaidOut: `unloading`, size: undefined })
    })
  })

  describe(`given a document loaded by its url, with images`, () => {
    // On the page's origin, so the frame loads the document from its url.
    const documentHref = `${window.location.origin}/EPUB/chapter.xhtml`
    const resources = {
      [`${window.location.origin}/EPUB/images/a.png`]: {
        mediaType: `image/png`,
        body: `a`,
      },
    }

    it(`is not loaded until each of them has loaded, though its frame has`, async () => {
      useRxjsFakeTimers()

      const {
        load,
        waitForImageRequests,
        waitForFrameLoaded,
        waitForLoaded,
        renderer,
        getDocument,
      } = setup({
        documentHref,
        resources,
        holdsImages: true,
        servesAtUrls: true,
      })

      load(documentWith(``, `<img src="images/a.png" />`))

      const [image] = await waitForImageRequests(1)

      await waitForFrameLoaded()
      // well short of the 5 seconds the reader waits for an image at most
      await vi.advanceTimersByTimeAsync(1_000)

      expect(getDocument()?.URL).toBe(documentHref)
      expect(renderer.value.loadStatus).toBe(`loading`)

      image?.load()

      await waitForLoaded()
    })

    it(`does not wait for an image that has already loaded`, async () => {
      useRxjsFakeTimers()

      const { load, waitForFrameLoaded, renderer, getDocument } = setup({
        documentHref,
        resources,
        servesAtUrls: true,
      })

      // A data url loads as the document is parsed, before its frame's load.
      load(documentWith(``, `<img src="${ONE_PIXEL_PNG_DATA_URL}" />`))

      await waitForFrameLoaded()
      // well short of the 5 seconds the reader waits for an image at most
      await vi.advanceTimersByTimeAsync(1_000)

      expect(getDocument()?.querySelector(`img`)?.complete).toBe(true)
      expect(renderer.value.loadStatus).toBe(`loaded`)
    })

    it(`marks a lazy image eager`, async () => {
      const { load, waitForLoaded, getDocument } = setup({
        documentHref,
        resources,
        servesAtUrls: true,
      })

      load(documentWith(``, `<img loading="lazy" src="images/a.png" />`))

      await waitForLoaded()

      expect(getDocument()?.querySelector(`img`)?.getAttribute(`loading`)).toBe(
        `eager`,
      )
    })

    describe(`with only a srcset, which the reader has no reference to swap in`, () => {
      it(`is not loaded until that image has loaded, though its frame has`, async () => {
        useRxjsFakeTimers()

        const {
          load,
          waitForImageRequests,
          waitForFrameLoaded,
          waitForLoaded,
          renderer,
        } = setup({
          documentHref,
          resources,
          holdsImages: true,
          servesAtUrls: true,
        })

        load(documentWith(``, `<img srcset="images/a.png 1x" />`))

        const [image] = await waitForImageRequests(1)

        await waitForFrameLoaded()
        // well short of the 5 seconds the reader waits for an image at most
        await vi.advanceTimersByTimeAsync(1_000)

        expect(renderer.value.loadStatus).toBe(`loading`)

        image?.load()

        await waitForLoaded()
      })

      it(`marks it eager when lazy`, async () => {
        const { load, waitForLoaded, getDocument } = setup({
          documentHref,
          resources,
          servesAtUrls: true,
        })

        load(
          documentWith(``, `<img loading="lazy" srcset="images/a.png 1x" />`),
        )

        await waitForLoaded()

        expect(
          getDocument()?.querySelector(`img`)?.getAttribute(`loading`),
        ).toBe(`eager`)
      })
    })
  })

  describe(`given a document loaded by its url, with a stylesheet`, () => {
    // On the page's origin, so the frame loads the document from its url.
    const documentHref = `${window.location.origin}/EPUB/chapter.xhtml`
    const resources = {
      [`${window.location.origin}/EPUB/css/a.css`]: {
        mediaType: `text/css`,
        body: `.a {}`,
      },
    }

    /**
     * happy-dom fires the frame's `load` before its stylesheets are in, as
     * WebKit does when another frame is already fetching one.
     */
    it(`is not loaded until its stylesheet is in, though its frame has loaded`, async () => {
      useRxjsFakeTimers()

      const {
        load,
        waitForFrameLoaded,
        releaseStylesheets,
        waitForLoaded,
        renderer,
        getDocument,
      } = setup({ documentHref, resources, servesAtUrls: true })

      load(documentWith(`<link rel="stylesheet" href="css/a.css" />`))

      await waitForFrameLoaded()
      // well short of the 5 seconds the reader waits for a stylesheet at most
      await vi.advanceTimersByTimeAsync(1_000)

      expect(getDocument()?.styleSheets).toHaveLength(0)
      expect(renderer.value.loadStatus).toBe(`loading`)

      releaseStylesheets()

      await waitForLoaded()

      expect(getDocument()?.styleSheets).toHaveLength(1)
    })

    it(`loads without one the server does not have, once the server says so`, async () => {
      useRxjsFakeTimers()

      const { load, waitForFrameLoaded, renderer } = setup({
        documentHref,
        resources,
        servesAtUrls: true,
      })

      load(documentWith(`<link rel="stylesheet" href="css/missing.css" />`))

      await waitForFrameLoaded()
      // well short of the 5 seconds the reader waits for a stylesheet at most
      await vi.advanceTimersByTimeAsync(1_000)

      expect(renderer.value.loadStatus).toBe(`loaded`)
    })
  })

  describe(`given a book served by url from another origin than the page's`, () => {
    const documentHref = `https://cdn.example/EPUB/Text/chapter.xhtml`
    const imageHref = `https://cdn.example/EPUB/Images/a.png`
    const stylesheetHref = `https://cdn.example/EPUB/Styles/a.css`
    const fontHref = `https://cdn.example/EPUB/Styles/fonts/serif.otf`
    const resources = {
      [imageHref]: { mediaType: `image/png`, body: `a` },
      [stylesheetHref]: {
        mediaType: `text/css`,
        body: `@font-face { font-family: Serif; src: url(fonts/serif.otf); }`,
      },
      [fontHref]: { mediaType: `font/otf`, body: `serif` },
    }

    it(`is not loaded until its image has, fetched from its url`, async () => {
      useRxjsFakeTimers()

      const {
        load,
        waitForFrameLoaded,
        waitForImageRequests,
        waitForLoaded,
        renderer,
        getDocument,
      } = setup({
        documentHref,
        resources,
        holdsImages: true,
        servesAtUrls: true,
      })

      load(documentWith(``, `<img src="../Images/a.png" />`))

      const [image] = await waitForImageRequests(1)

      await waitForFrameLoaded()
      // well short of the 5 seconds the reader waits for an image at most
      await vi.advanceTimersByTimeAsync(1_000)

      expect(getDocument()?.URL).toMatch(/^blob:/)
      expect(getDocument()?.querySelector(`img`)?.getAttribute(`src`)).toBe(
        imageHref,
      )
      expect(renderer.value.loadStatus).toBe(`loading`)

      image?.load()

      await waitForLoaded()
    })

    it(`is not loaded until its stylesheet has, whose fonts are left to the browser`, async () => {
      useRxjsFakeTimers()

      const {
        load,
        waitForStylesheetRequests,
        waitForLoaded,
        requestedResourceHrefs,
        renderer,
        getDocument,
      } = setup({ documentHref, resources, servesAtUrls: true })

      load(documentWith(`<link rel="stylesheet" href="../Styles/a.css" />`))

      const [stylesheet] = await waitForStylesheetRequests(1)

      // well short of the 5 seconds the reader waits for a stylesheet at most
      await vi.advanceTimersByTimeAsync(1_000)

      expect(getDocument()?.querySelector(`link`)?.getAttribute(`href`)).toBe(
        stylesheetHref,
      )
      expect(renderer.value.loadStatus).toBe(`loading`)

      stylesheet?.load()

      await waitForLoaded()

      expect(requestedResourceHrefs).toContain(stylesheetHref)
      expect(requestedResourceHrefs).not.toContain(fontHref)
    })
  })

  describe(`given a getResource that gives a url`, () => {
    it(`does not load the document by a url of another origin, though its item is on the page's`, async () => {
      // Another port, which starts as the page's does.
      const documentUrl = `${window.location.origin}1/chapter.xhtml`
      const { load, waitForLoaded, getDocument } = setup({
        documentHref: `${window.location.origin}/EPUB/chapter.xhtml`,
        resources: {
          [documentUrl]: {
            mediaType: `application/xhtml+xml`,
            body: documentWith(``),
          },
        },
        servesAtUrls: true,
        resourceUrls: {
          [`${window.location.origin}/EPUB/chapter.xhtml`]: documentUrl,
        },
      })

      load(``)

      await waitForLoaded()

      expect(getDocument()?.URL).toMatch(/^blob:/)
    })

    it(`points a font at it, in a stylesheet whose content it gives`, async () => {
      const fontHref = `https://book.invalid/EPUB/fonts/serif.otf`
      const fontUrl = `https://cdn.example/serif.otf`
      const { load, releaseStylesheets, waitForLoaded, getDocument } = setup({
        documentHref: `https://book.invalid/EPUB/chapter.xhtml`,
        resources: {
          "https://book.invalid/EPUB/style.css": {
            mediaType: `text/css`,
            body: `@font-face { font-family: Serif; src: url(fonts/serif.otf); }`,
          },
          [fontHref]: { mediaType: `font/otf`, body: `serif` },
        },
        resourceUrls: { [fontHref]: fontUrl },
      })

      releaseStylesheets()
      load(documentWith(`<link rel="stylesheet" href="style.css" />`))

      await waitForLoaded()

      expect(getDocument()?.styleSheets[0]?.cssRules[0]?.cssText).toContain(
        `url("${fontUrl}")`,
      )
    })

    it(`points an image at it, though its reference resolves to another url`, async () => {
      const documentHref = `https://book.invalid/EPUB/chapter.xhtml`
      const imageHref = `https://book.invalid/EPUB/a.png`
      const documentUrl = `${window.location.origin}/file?id=chapter`
      const imageUrl = `${window.location.origin}/file?id=image`
      const { load, waitForLoaded, getDocument } = setup({
        documentHref,
        resources: {
          [documentUrl]: {
            mediaType: `application/xhtml+xml`,
            body: documentWith(``, `<img src="a.png" />`),
          },
          [imageHref]: { mediaType: `image/png`, body: `a` },
          [imageUrl]: { mediaType: `image/png`, body: `a` },
        },
        servesAtUrls: true,
        resourceUrls: { [documentHref]: documentUrl, [imageHref]: imageUrl },
      })

      load(``)

      await waitForLoaded()

      expect(getDocument()?.URL).toBe(documentUrl)
      expect(getDocument()?.querySelector(`img`)?.getAttribute(`src`)).toBe(
        imageUrl,
      )
    })

    it(`leaves a blob url of the app usable once the document unloads`, async () => {
      const imageHref = `https://book.invalid/EPUB/a.png`
      const blobUrlOfApp = URL.createObjectURL(
        new Blob([`a`], { type: `image/png` }),
      )

      onTestFinished(() => URL.revokeObjectURL(blobUrlOfApp))

      const { load, waitForLoaded, renderer, getDocument } = setup({
        documentHref: `https://book.invalid/EPUB/chapter.xhtml`,
        resources: { [imageHref]: { mediaType: `image/png`, body: `a` } },
        resourceUrls: { [imageHref]: blobUrlOfApp },
      })

      load(documentWith(``, `<img src="a.png" />`))

      await waitForLoaded()

      expect(
        await readObjectUrl(
          getDocument()?.querySelector(`img`)?.getAttribute(`src`),
        ),
      ).toBe(`a`)

      renderer.unload()

      await vi.waitFor(() => expect(renderer.value.loadStatus).toBe(`idle`))

      expect(await readObjectUrl(blobUrlOfApp)).toBe(`a`)
    })
  })

  describe(`given a document whose text uses web fonts`, () => {
    const documentHref = `https://book.invalid/EPUB/chapter.xhtml`

    // Lets the renderer act on what the test just did.
    const settle = () => new Promise((resolve) => setTimeout(resolve))

    it(`is not loaded until they are in, though document.fonts.ready has settled`, async () => {
      const { load, waitForFontRequests, waitForLoaded, renderer } = setup({
        documentHref,
        resources: {},
        fontFamilies: [`Free Serif`, `Free Sans Bold`],
      })

      load(documentWith(``))

      const [serif, sans] = await waitForFontRequests(2)

      serif?.load()
      await settle()

      expect(renderer.value.loadStatus).toBe(`loading`)

      sans?.load()

      await waitForLoaded()
    })

    it(`loads without one that fails`, async () => {
      const { load, waitForFontRequests, waitForLoaded } = setup({
        documentHref,
        resources: {},
        fontFamilies: [`Free Serif`],
      })

      load(documentWith(``))

      const [serif] = await waitForFontRequests(1)

      serif?.fail()

      await waitForLoaded()
    })

    it(`loads without one that never comes in, once it stops waiting for it`, async () => {
      useRxjsFakeTimers()

      const { load, waitForFontRequests, waitForLoaded, renderer } = setup({
        documentHref,
        resources: {},
        fontFamilies: [`Free Serif`],
      })

      load(documentWith(``))

      await waitForFontRequests(1)
      await vi.advanceTimersByTimeAsync(4_000)

      expect(renderer.value.loadStatus).toBe(`loading`)

      await vi.advanceTimersByTimeAsync(1_000)

      await waitForLoaded()
    })

    it(`waits for one its text requests once another is in`, async () => {
      const {
        load,
        waitForFontRequests,
        waitForLoaded,
        listFontFace,
        renderer,
      } = setup({
        documentHref,
        resources: {},
        fontFamilies: [`Free Serif`],
      })

      load(documentWith(``))

      const [serif] = await waitForFontRequests(1)

      // eg: for a glyph the first one turns out to lack
      listFontFace(`Free Sans Bold`)
      serif?.load()

      const [, sans] = await waitForFontRequests(2)

      expect(renderer.value.loadStatus).toBe(`loading`)

      sans?.load()

      await waitForLoaded()
    })
  })

  describe(`given an asset the archive cannot read`, () => {
    it(`loads without it`, async () => {
      const { load, waitForLoaded, getDocument } = setup({
        documentHref: `https://book.invalid/EPUB/chapter.xhtml`,
        resources: {
          "https://book.invalid/EPUB/images/b.png": {
            mediaType: `image/png`,
            body: `b`,
          },
        },
        failingResources: [`https://book.invalid/EPUB/images/a.png`],
      })

      load(
        documentWith(
          ``,
          `<img src="images/a.png" /><img src="images/b.png" />`,
        ),
      )

      await waitForLoaded()

      const [broken, image] = Array.from(
        getDocument()?.querySelectorAll(`img`) ?? [],
      )

      expect(broken?.getAttribute(`src`)).toBe(`images/a.png`)
      expect(await readObjectUrl(image?.getAttribute(`src`))).toBe(`b`)
    })
  })

  describe(`resolving references`, () => {
    it.each([
      [
        `an href under the root the streamer gives a book without a base url`,
        `https://book.invalid/EPUB/Text/chapter.xhtml`,
        `https://book.invalid/EPUB/Text/images/a.png`,
      ],
      [
        `items listed by their bare path in the archive`,
        `Text/chapter.xhtml`,
        `Text/images/a.png`,
      ],
      [
        `an http href`,
        `http://localhost:9000/book/EPUB/chapter.xhtml`,
        `http://localhost:9000/book/EPUB/images/a.png`,
      ],
    ])(
      `resolves an element's reference against the document, given %s`,
      async (_, documentHref, imageHref) => {
        const { load, waitForLoaded, getDocument } = setup({
          documentHref,
          resources: { [imageHref]: { mediaType: `image/png`, body: `a` } },
        })

        load(documentWith(``, `<img src="images/a.png" />`))

        await waitForLoaded()

        expect(
          await readObjectUrl(
            getDocument()?.querySelector(`img`)?.getAttribute(`src`),
          ),
        ).toBe(`a`)
      },
    )

    it(`tells apart two files whose names differ only by their case`, async () => {
      const { load, waitForLoaded, getDocument } = setup({
        documentHref: `https://book.invalid/EPUB/chapter.xhtml`,
        resources: {
          "https://book.invalid/EPUB/A.png": {
            mediaType: `image/png`,
            body: `upper case`,
          },
          "https://book.invalid/EPUB/a.png": {
            mediaType: `image/png`,
            body: `lower case`,
          },
        },
      })

      load(documentWith(``, `<img src="a.png" />`))

      await waitForLoaded()

      expect(
        await readObjectUrl(
          getDocument()?.querySelector(`img`)?.getAttribute(`src`),
        ),
      ).toBe(`lower case`)
    })

    it(`resolves a font face against its stylesheet, and rewrites it before the document is loaded`, async () => {
      const { load, waitForStylesheetRequests, renderer, getDocument } = setup({
        documentHref: `https://book.invalid/EPUB/Text/chapter.xhtml`,
        resources: {
          "https://book.invalid/EPUB/Styles/style.css": {
            mediaType: `text/css`,
            body: `@font-face {
              font-family: Serif;
              src: local("Serif"), url(fonts/serif.otf) format("opentype"), url(fonts/missing.woff) format("woff");
            }`,
          },
          "https://book.invalid/EPUB/Styles/fonts/serif.otf": {
            mediaType: `font/otf`,
            body: `serif`,
          },
        },
      })

      load(documentWith(`<link rel="stylesheet" href="../Styles/style.css" />`))

      const [stylesheet] = await waitForStylesheetRequests(1)
      const fontFaceSources = new Promise<string | undefined>((resolve) => {
        const subscription = renderer.state$.subscribe(({ loadStatus }) => {
          if (loadStatus !== `loaded`) return

          subscription.unsubscribe()
          resolve(
            Array.from(getDocument()?.styleSheets[0]?.cssRules ?? [])
              .find((rule) => rule instanceof CSSFontFaceRule)
              ?.style.getPropertyValue(`src`),
          )
        })
      })

      stylesheet?.load()

      const sources = await fontFaceSources
      const [local, font, missing] = sources?.split(`,`) ?? []
      const fontUrl = font?.match(/url\("?([^")]+)"?\)/)?.[1]

      expect(local?.trim()).toBe(`local("Serif")`)
      expect(await readObjectUrl(fontUrl)).toBe(`serif`)
      expect(font).toContain(`format("opentype")`)
      expect(missing?.trim()).toBe(`url(fonts/missing.woff) format("woff")`)
    })

    describe(`of an SVG image`, () => {
      const documentHref = `https://book.invalid/EPUB/Content/page.xhtml`
      const resources = {
        "https://book.invalid/EPUB/Image/a.jpg": {
          mediaType: `image/jpeg`,
          body: `a`,
        },
        "https://book.invalid/EPUB/Image/b.jpg": {
          mediaType: `image/jpeg`,
          body: `b`,
        },
      }

      it(`resolves its XLink href, as SVG 1.1 writes it, and swaps the picture in there`, async () => {
        const { load, waitForLoaded, getDocument } = setup({
          documentHref,
          resources,
        })

        load(documentWith(``, svgWith(`<image xlink:href="../Image/a.jpg" />`)))

        await waitForLoaded()

        const image = getDocument()?.querySelector(`image`)

        expect(
          await readObjectUrl(image?.getAttributeNS(XLINK_NAMESPACE, `href`)),
        ).toBe(`a`)
        expect(image?.hasAttributeNS(null, `href`)).toBe(false)
      })

      it(`resolves its href, as SVG 2 writes it`, async () => {
        const { load, waitForLoaded, getDocument } = setup({
          documentHref,
          resources,
        })

        load(documentWith(``, svgWith(`<image href="../Image/a.jpg" />`)))

        await waitForLoaded()

        expect(
          await readObjectUrl(
            getDocument()?.querySelector(`image`)?.getAttributeNS(null, `href`),
          ),
        ).toBe(`a`)
      })

      it(`resolves its href rather than its XLink href, as the browser draws it`, async () => {
        const { load, waitForLoaded, getDocument } = setup({
          documentHref,
          resources,
        })

        load(
          documentWith(
            ``,
            svgWith(
              `<image href="../Image/a.jpg" xlink:href="../Image/b.jpg" />`,
            ),
          ),
        )

        await waitForLoaded()

        const image = getDocument()?.querySelector(`image`)

        expect(await readObjectUrl(image?.getAttributeNS(null, `href`))).toBe(
          `a`,
        )
        expect(image?.getAttributeNS(XLINK_NAMESPACE, `href`)).toBe(
          `../Image/b.jpg`,
        )
      })
    })
  })

  describe(`before a load`, () => {
    it.each([
      {
        name: `a document may`,
        href: `https://book.invalid/EPUB/chapter.xhtml`,
        spineItem: {},
        mayContainText: true,
      },
      {
        name: `an image, known by the media type of its item, does not`,
        href: `https://book.invalid/EPUB/page`,
        spineItem: { mediaType: `image/png` },
        mayContainText: false,
      },
      {
        name: `an image, known by the extension of its item, does not`,
        href: `https://book.invalid/EPUB/page.png`,
        spineItem: { mediaType: undefined },
        mayContainText: false,
      },
      {
        name: `an SVG image, which is a document, may`,
        href: `https://book.invalid/EPUB/page.svg`,
        spineItem: { mediaType: `image/svg+xml` },
        mayContainText: true,
      },
    ])(
      `says whether its item may contain text: $name`,
      ({ href, spineItem, mayContainText }) => {
        const { renderer } = setup({
          documentHref: href,
          spineItem,
          resources: {},
        })

        expect(renderer.mayContainText).toBe(mayContainText)
        expect(renderer.value.loadStatus).toBe(`idle`)
      },
    )
  })

  describe(`when it unloads`, () => {
    it(`revokes the blob url of every asset and font it swapped in`, async () => {
      const { load, releaseStylesheets, waitForLoaded, getDocument, renderer } =
        setup({
          documentHref: `https://book.invalid/EPUB/Content/page.xhtml`,
          resources: {
            "https://book.invalid/EPUB/Style/a.css": {
              mediaType: `text/css`,
              body: `@font-face { font-family: Serif; src: url(serif.otf); }`,
            },
            "https://book.invalid/EPUB/Style/serif.otf": {
              mediaType: `font/otf`,
              body: `serif`,
            },
            "https://book.invalid/EPUB/Image/a.jpg": {
              mediaType: `image/jpeg`,
              body: `a`,
            },
            "https://book.invalid/EPUB/Image/b.jpg": {
              mediaType: `image/jpeg`,
              body: `b`,
            },
          },
        })

      releaseStylesheets()
      load(
        documentWith(
          `<link rel="stylesheet" href="../Style/a.css" />`,
          `<img src="../Image/a.jpg" />${svgWith(`<image xlink:href="../Image/b.jpg" />`)}`,
        ),
      )

      await waitForLoaded()

      const assetUrls = [
        getDocument()?.querySelector(`img`)?.getAttribute(`src`),
        getDocument()
          ?.querySelector(`image`)
          ?.getAttributeNS(XLINK_NAMESPACE, `href`),
        getDocument()?.styleSheets[0]?.cssRules[0]?.cssText.match(
          /url\("(blob:[^"]+)"\)/,
        )?.[1],
      ]

      expect(await Promise.all(assetUrls.map(readObjectUrl))).toEqual([
        `a`,
        `b`,
        `serif`,
      ])

      renderer.unload()

      await vi.waitFor(() => expect(renderer.value.loadStatus).toBe(`idle`))

      expect(await Promise.all(assetUrls.map(readObjectUrl))).toEqual([
        undefined,
        undefined,
        undefined,
      ])
    })
  })
})
