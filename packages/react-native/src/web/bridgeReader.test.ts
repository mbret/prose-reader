// @vitest-environment jsdom
import {
  createReader,
  type Manifest,
  type NavigationTarget,
  type Reader,
  type ReadingPosition,
} from "@prose-reader/core"
import { BehaviorSubject, of, Subject } from "rxjs"
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest"
import type { ReaderLoadOptions } from "../shared/index.ts"
import { bridgeReader, createReaderBridge } from "./index.ts"

/**
 * The webview side of the bridge, standing in for `@webview-bridge/web`,
 * which needs a real React Native WebView to talk to. `emit` is what a
 * `postMessage` from the native side triggers.
 */
const { fakeBridges } = vi.hoisted(() => {
  const createFakeBridge = () => {
    const listeners = new Map<string, ((data: unknown) => void)[]>()

    return {
      addEventListener: (event: string, listener: (data: unknown) => void) => {
        listeners.set(event, [...(listeners.get(event) ?? []), listener])
      },
      report: vi.fn(
        async (_load: number, _state: Record<string, unknown>) => {},
      ),
      emit: (event: string, data?: unknown) => {
        for (const listener of listeners.get(event) ?? []) {
          listener(data)
        }
      },
    }
  }

  return {
    fakeBridges: {
      created: [] as ReturnType<typeof createFakeBridge>[],
      create: createFakeBridge,
    },
  }
})

vi.mock("@webview-bridge/web", () => ({
  linkBridge: () => {
    const bridge = fakeBridges.create()

    fakeBridges.created.push(bridge)

    return bridge
  },
}))

const manifest: Manifest = {
  filename: "",
  mediaType: "application/vnd.comicbook+zip",
  items: [],
  readingDirection: "ltr",
  renditionLayout: "pre-paginated",
  renditionSpread: "auto",
  spineItems: [
    {
      href: "/chapter_1/page_1.jpg",
      containerUri: "chapter_1/page_1.jpg",
      id: "1",
      pageSpreadLeft: true,
      pageSpreadRight: true,
      progressionWeight: 0,
      renditionLayout: "pre-paginated",
      index: 0,
    },
    {
      href: "/chapter_2/page_1.jpg",
      containerUri: "chapter_2/page_1.jpg",
      id: "2",
      pageSpreadLeft: true,
      pageSpreadRight: true,
      progressionWeight: 0,
      renditionLayout: "pre-paginated",
      index: 1,
    },
  ],
  title: "",
}

/** The start of the second spine item, somewhere other than the book's start. */
const secondChapterCfi = "epubcfi(/6/4[2]!)"

beforeAll(() => {
  // jsdom has no layout engine, so neither observer exists there
  for (const observer of ["ResizeObserver", "IntersectionObserver"]) {
    vi.stubGlobal(
      observer,
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
          return []
        }
      },
    )
  }
})

afterAll(() => {
  vi.unstubAllGlobals()
})

let container: HTMLElement

beforeEach(() => {
  container = document.createElement("div")
  document.body.appendChild(container)
})

afterEach(() => {
  container.remove()
})

const getResource = () => of(new Response("", { status: 200 }))

/**
 * The bridge destroys a reader only when the next `load` replaces it, which
 * leaves the last one of each test running.
 */
const createTestReader = () => {
  const reader = createReader({})
  const { element } = reader.viewport.value

  // jsdom lays nothing out: the size the webview gives the viewport. Without
  // one, the reader waits for a size before it lays out and navigates.
  vi.spyOn(element, "clientWidth", "get").mockReturnValue(100)
  vi.spyOn(element, "clientHeight", "get").mockReturnValue(100)

  onTestFinished(() => reader.destroy())

  return reader
}

const currentReadingPosition = (reader: Reader) => {
  let readingPosition: ReadingPosition | undefined

  reader.navigation.readingPosition$
    .subscribe((value) => {
      readingPosition = value
    })
    .unsubscribe()

  return readingPosition
}

const linkNativeSide = () => {
  const bridge = createReaderBridge()
  const native = fakeBridges.created.at(-1)

  if (!native) throw new Error("createReaderBridge did not link a bridge")

  let loads = 0

  /** Sends a book the way the native side's `load` does, numbering each. */
  const load = (options?: Omit<ReaderLoadOptions, "manifest">) =>
    native.emit("load", {
      load: ++loads,
      options: { manifest, ...options },
    })

  /** Every value reported for `key`, with the load it was tagged with. */
  const reported = (key: string) =>
    native.report.mock.calls
      .filter(([, state]) => key in state)
      .map(([load, state]) => [load, state[key]])

  return { bridge, native, load, reported }
}

const setup = () => {
  const { bridge, native, load, reported } = linkNativeSide()
  const readers: Reader[] = []
  let failNextReaderLoad = false

  const controller = bridgeReader({
    bridge,
    containerElement: container,
    getResource,
    createReader: () => {
      const reader = createTestReader()
      const load = vi.spyOn(reader, "load")

      vi.spyOn(reader, "destroy")

      if (failNextReaderLoad) {
        load.mockImplementation(() => {
          throw new Error("invalid book")
        })
      }

      readers.push(reader)

      return reader
    },
  })

  const reader = (index: number) => {
    const found = readers[index]

    if (!found) throw new Error(`no reader was created at ${index}`)

    return found
  }

  const failNextLoad = () => {
    failNextReaderLoad = true
  }

  return {
    controller,
    native,
    load,
    reported,
    reader,
    failNextLoad,
  }
}

describe("Given a bridged webview", () => {
  it("has no reader before the native side sends a book", () => {
    const { controller, native } = setup()

    expect(controller.getReader()).toBeUndefined()
    expect(() => native.emit("turnRight")).not.toThrow()
  })

  describe("when the native side sends a book", () => {
    it("renders it with a reader mounted in the container", () => {
      const { controller, load, reader } = setup()

      load()

      expect(controller.getReader()).toBe(reader(0))
      expect(container.children.length).toBeGreaterThan(0)
    })

    it("reports the reader's book to the native side", () => {
      const { load, reported } = setup()

      load()

      expect(reported("book")).not.toHaveLength(0)

      for (const [, book] of reported("book")) {
        expect(book).toMatchObject({ manifest, isRTL: false })
      }
    })

    it("reports the reader's pagination to the native side", () => {
      const { load, reported, reader } = setup()

      load()

      expect(reported("pagination").at(-1)).toEqual([
        1,
        reader(0).pagination.state,
      ])
    })

    it("reports the reader's reading position to the native side", () => {
      const { load, reported, reader } = setup()

      load()

      expect(reported("readingPosition").at(-1)).toEqual([
        1,
        currentReadingPosition(reader(0)),
      ])
    })
  })

  describe("when the native side sends a book with a cfi to open at", () => {
    const target: NavigationTarget<"cfi"> = {
      type: "cfi",
      value: secondChapterCfi,
    }

    it("loads the book in the reader, at the cfi", () => {
      const { load, reader } = setup()

      load({ target })

      expect(reader(0).load).toHaveBeenCalledExactlyOnceWith(
        { manifest, getResource },
        { target },
      )
    })

    /**
     * Any value the native side receives is one it may save, so the start of
     * the book, where the reader is not, must never be one.
     */
    it("reports that cfi as the first reading position, never the start of the book before it", () => {
      const { load, reported } = setup()

      load({ target })

      /**
       * The chapters weigh nothing in this manifest, so each holds half the
       * book. The chapter is not laid out yet, so the value is pending, and is
       * reported all the same: it is where the reader is.
       */
      expect(reported("readingPosition")).toEqual([
        [
          1,
          {
            cfi: secondChapterCfi,
            percentageEstimateOfBook: 0.5,
            status: "pending",
          },
        ],
      ])
    })

    it("turns the reader's pages on the native side's commands", () => {
      const { native, load, reader } = setup()

      load()

      const turnRight = vi.spyOn(reader(0).navigation, "turnRight")
      const turnLeft = vi.spyOn(reader(0).navigation, "turnLeft")

      native.emit("turnRight")
      native.emit("turnLeft")

      expect(turnRight).toHaveBeenCalledOnce()
      expect(turnLeft).toHaveBeenCalledOnce()
    })
  })

  describe("when the native side sends another book", () => {
    it("replaces the reader, so the container only ever holds one", () => {
      const { controller, load, reader } = setup()

      load()

      const previousElements = [...container.children]

      load()

      expect(controller.getReader()).toBe(reader(1))
      expect(container.children).toHaveLength(previousElements.length)

      for (const element of previousElements) {
        expect(container.contains(element)).toBe(false)
      }
    })

    it("tags every report of the new reader with the new load", () => {
      const { native, load } = setup()

      load()
      native.report.mockClear()
      load()

      expect(native.report).toHaveBeenCalled()

      for (const [reportedLoad] of native.report.mock.calls) {
        expect(reportedLoad).toBe(2)
      }
    })

    it("stops listening to the previous reader, even if its state never completes", () => {
      const { bridge, load, reported } = linkNativeSide()
      const pagination = new Subject<Record<string, unknown>>()
      const hasVerticalWriting = new Subject<boolean | undefined>()
      const book = new BehaviorSubject({
        hasVerticalWriting$: hasVerticalWriting,
      })
      const readingPosition = new Subject<ReadingPosition>()
      // Only the members bridgeReader touches. A destroyed core reader does
      // not complete its pagination stream, and none of these streams
      // completes here, so only unsubscribing can release them.
      const previous = {
        book$: book,
        destroy: () => {},
        load: () => {},
        mount: () => {},
        navigation: {
          readingPosition$: readingPosition,
          turnLeft: () => {},
          turnRight: () => {},
        },
        pagination: { state$: pagination },
      } as unknown as Reader
      let loads = 0

      bridgeReader({
        bridge,
        containerElement: container,
        createReader: () => (loads++ === 0 ? previous : createTestReader()),
      })

      load()

      expect(pagination.observed).toBe(true)
      expect(book.observed).toBe(true)
      expect(hasVerticalWriting.observed).toBe(true)
      expect(readingPosition.observed).toBe(true)

      load()

      expect(pagination.observed).toBe(false)
      expect(book.observed).toBe(false)
      expect(hasVerticalWriting.observed).toBe(false)
      expect(readingPosition.observed).toBe(false)

      readingPosition.next({
        cfi: secondChapterCfi,
        percentageEstimateOfBook: 0,
        status: "success",
      })

      expect(reported("readingPosition")).not.toContainEqual([
        expect.anything(),
        expect.objectContaining({ cfi: secondChapterCfi }),
      ])
    })

    it("turns the pages of the new reader only", () => {
      const { native, load, reader } = setup()

      load()
      load()

      const previous = vi.spyOn(reader(0).navigation, "turnRight")
      const current = vi.spyOn(reader(1).navigation, "turnRight")

      native.emit("turnRight")

      expect(previous).not.toHaveBeenCalled()
      expect(current).toHaveBeenCalledOnce()
    })
  })

  describe("when another book fails to load", () => {
    it("leaves no reader behind, rather than the destroyed one", () => {
      const { controller, native, load, reader, failNextLoad } = setup()

      load()

      const destroyed = reader(0)
      const turnRight = vi.spyOn(destroyed.navigation, "turnRight")

      failNextLoad()

      expect(load).toThrow("invalid book")
      expect(controller.getReader()).toBeUndefined()
      expect(container.children).toHaveLength(0)
      expect(reader(1).destroy).toHaveBeenCalled()

      native.emit("turnRight")

      expect(turnRight).not.toHaveBeenCalled()
    })
  })
})
