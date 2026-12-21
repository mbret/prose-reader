/* @vitest-environment happy-dom */

import { ChakraProvider, defaultSystem } from "@chakra-ui/react"
import { type Book, createReader, type Manifest } from "@prose-reader/core"
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"
import { Activity, act, type ReactNode, StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { filter, map, NEVER, skip } from "rxjs"
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest"
import { MAX_ZOOM_SCALE } from "./constants.ts"
import { useReaderViewContext } from "./context/ReaderViewContext.ts"
import { useReader } from "./context/useReader.ts"
import { useReaderContext } from "./context/useReaderContext.ts"
import { ReactReader } from "./ReactReader.tsx"
import {
  ReactReaderProvider,
  type ReactReaderProviderProps,
} from "./ReactReaderProvider.tsx"
import type { ReactReaderSettings } from "./settings/managedSettings.ts"
import { useManagedSetting } from "./settings/useManagedSetting.ts"
import { setWindowWidth } from "./tests/setWindowWidth.ts"

const ONE_PAGE_MANIFEST: Manifest = {
  filename: `comic`,
  mediaType: `application/epub+zip`,
  title: `comic`,
  renditionLayout: `pre-paginated`,
  renditionSpread: undefined,
  readingDirection: `ltr`,
  spineItems: [
    {
      id: `page-1`,
      href: `/page_1.jpg`,
      containerUri: `page_1.jpg`,
      index: 0,
      renditionLayout: `pre-paginated`,
      progressionWeight: 0,
    },
  ],
  items: [],
}

const ONE_PAGE_BOOK: Book = {
  manifest: ONE_PAGE_MANIFEST,
  getResource: () => NEVER,
}

/** A book of one page with a manifest of its own, for a switch of books. */
const createOnePageBook = (): Book => ({
  manifest: { ...ONE_PAGE_MANIFEST },
  getResource: () => NEVER,
})

const createAppReader = gesturesEnhancer(createReader)

type AppReader = ReturnType<typeof createAppReader>

const createReaderFactory = (creationSettings: ReactReaderSettings = {}) => {
  const onMounted = vi.fn()
  const onDestroyed = vi.fn()
  const createReaderForProvider = vi.fn(function createReaderForProvider() {
    const reader = createAppReader(creationSettings)

    reader.mounted$
      .pipe(
        filter(Boolean),
        map(function readManagedSettings() {
          const { fontScale, spreadMode, theme } = reader.settings.values

          return { fontScale, spreadMode, theme }
        }),
      )
      .subscribe(onMounted)
    reader.$.destroy$.subscribe(function reportDestroyed() {
      onDestroyed(reader)
    })
    // Records each load, and still loads.
    vi.spyOn(reader, `load`)

    return reader
  })

  const getCreatedReaders = (): AppReader[] =>
    createReaderForProvider.mock.results.map(({ value }) => value)

  return { createReaderForProvider, onMounted, onDestroyed, getCreatedReaders }
}

const nameReaders = (
  calls: unknown[][],
  readers: Record<string, AppReader | undefined>,
) =>
  calls.map(function nameReader([reader]) {
    if (reader === undefined) return undefined

    const [name = `an unknown reader`] =
      Object.entries(readers).find(([, known]) => known === reader) ?? []

    return name
  })

function QuickMenuToggle({
  onQuickMenuRendered,
}: {
  onQuickMenuRendered?: (quickMenuOpen: boolean) => void
}) {
  const { quickMenuOpen, onQuickMenuOpenChange } = useReaderViewContext()

  onQuickMenuRendered?.(quickMenuOpen)

  return (
    <button
      type="button"
      data-toggle-quick-menu
      onClick={function toggleQuickMenu() {
        onQuickMenuOpenChange((open) => !open)
      }}
    />
  )
}

const DEFAULT_WINDOW_WIDTH = window.innerWidth

describe(`ReactReaderProvider and ReactReader`, () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  const renderRoot = async (rootElement: ReactNode) => {
    await act(async () => {
      root.render(rootElement)
    })
  }

  const clickQuickMenuToggle = () =>
    act(async () => {
      container
        .querySelector<HTMLButtonElement>(`[data-toggle-quick-menu]`)
        ?.click()
    })

  const render = (element: ReactNode) =>
    renderRoot(<ChakraProvider value={defaultSystem}>{element}</ChakraProvider>)

  const renderAndGetThrownMessage = async (element: ReactNode) => {
    const throwingContainer = document.createElement(`div`)
    document.body.appendChild(throwingContainer)
    const throwingRoot = createRoot(throwingContainer)

    onTestFinished(async function removeThrowingRoot() {
      await act(async () => {
        throwingRoot.unmount()
      })
      throwingContainer.remove()
    })

    try {
      await act(async () => {
        throwingRoot.render(
          <ChakraProvider value={defaultSystem}>{element}</ChakraProvider>,
        )
      })
    } catch (error) {
      return error instanceof Error ? error.message : error
    }

    return undefined
  }

  const isElementInReactReader = (element: HTMLElement | undefined) =>
    [...container.querySelectorAll(`[data-prose-react-reader]`)].some(
      (reactReaderElement) => reactReaderElement.contains(element ?? null),
    )

  const setWindowWidthForTest = (width: number) => {
    setWindowWidth(width)
    onTestFinished(function restoreWindowWidth() {
      setWindowWidth(DEFAULT_WINDOW_WIDTH)
    })
  }

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    container = document.createElement(`div`)
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
  })

  it(`creates the reader on the settings it manages, and mounts it in the element of ReactReader`, async () => {
    const { createReaderForProvider, onMounted, getCreatedReaders } =
      createReaderFactory()
    const appSettings = {
      fontScale: 1.5,
      spreadMode: `never`,
      theme: `night`,
    } satisfies ReactReaderSettings

    await render(
      <ReactReaderProvider
        createReader={createReaderForProvider}
        book={ONE_PAGE_BOOK}
        settings={appSettings}
      >
        <ReactReader />
      </ReactReaderProvider>,
    )
    const [reader] = getCreatedReaders()

    expect({
      settingsWhenMounted: onMounted.mock.calls,
      isReaderElementInReactReader: isElementInReactReader(
        reader?.context.value.rootElement,
      ),
    }).toEqual({
      settingsWhenMounted: [[appSettings]],
      isReaderElementInReactReader: true,
    })
  })

  it(`mounts the reader on defaultSettings, else the reader's default, for a setting the app gives no value, over the value it was created with, and reports no change`, async () => {
    const { createReaderForProvider, onMounted } = createReaderFactory({
      spreadMode: `always`,
      theme: `sepia`,
    })
    const onSettingsChange = vi.fn()

    await render(
      <ReactReaderProvider
        createReader={createReaderForProvider}
        book={ONE_PAGE_BOOK}
        settings={{ fontScale: 1.5 }}
        defaultSettings={{ spreadMode: `never` }}
        onSettingsChange={onSettingsChange}
      >
        <ReactReader />
      </ReactReaderProvider>,
    )

    expect({
      settingsWhenMounted: onMounted.mock.calls,
      settingsChangesReported: onSettingsChange.mock.calls,
    }).toEqual({
      settingsWhenMounted: [
        [{ fontScale: 1.5, spreadMode: `never`, theme: `bright` }],
      ],
      settingsChangesReported: [],
    })
  })
  it(`mounts the reader on the value of a setting's screen scope`, async () => {
    const { createReaderForProvider, onMounted } = createReaderFactory()

    setWindowWidthForTest(1400)
    await render(
      <ReactReaderProvider
        createReader={createReaderForProvider}
        book={ONE_PAGE_BOOK}
        settingsScopes={{ spreadMode: `screen` }}
        settingsByScope={{ desktop: { spreadMode: `always` } }}
      >
        <ReactReader />
      </ReactReaderProvider>,
    )

    expect(onMounted.mock.calls).toEqual([
      [expect.objectContaining({ spreadMode: `always` })],
    ])
  })

  it(`keeps the reader on the settings the app changes`, async () => {
    const { createReaderForProvider, getCreatedReaders } = createReaderFactory()
    const renderWithFontScale = (fontScale: number) =>
      render(
        <ReactReaderProvider
          createReader={createReaderForProvider}
          book={ONE_PAGE_BOOK}
          settings={{ fontScale }}
        >
          <ReactReader />
        </ReactReaderProvider>,
      )

    await renderWithFontScale(1.5)
    await renderWithFontScale(2)
    const [reader] = getCreatedReaders()

    expect({
      creations: createReaderForProvider.mock.calls.length,
      fontScale: reader?.settings.values.fontScale,
    }).toEqual({ creations: 1, fontScale: 2 })
  })

  it(`puts back the default of a prop the app stops passing`, async () => {
    const { createReaderForProvider, getCreatedReaders } = createReaderFactory()

    await render(
      <ReactReaderProvider
        createReader={createReaderForProvider}
        book={ONE_PAGE_BOOK}
        zoomMaxScale={3}
      >
        <ReactReader />
      </ReactReaderProvider>,
    )
    const [reader] = getCreatedReaders()
    const zoomMaxScaleWhenPassed = reader?.gestures.settings.values.zoomMaxScale
    await render(
      <ReactReaderProvider
        createReader={createReaderForProvider}
        book={ONE_PAGE_BOOK}
      >
        <ReactReader />
      </ReactReaderProvider>,
    )

    expect({
      zoomMaxScaleWhenPassed,
      zoomMaxScaleOnceDropped: reader?.gestures.settings.values.zoomMaxScale,
    }).toEqual({
      zoomMaxScaleWhenPassed: 3,
      zoomMaxScaleOnceDropped: MAX_ZOOM_SCALE,
    })
  })

  it(`creates a new reader, on the settings of the same render, once it destroyed the previous one`, async () => {
    const firstBook = createReaderFactory()
    const secondBook = createReaderFactory()
    const secondBookSettings = {
      fontScale: 2,
      spreadMode: `always`,
      theme: `sepia`,
    } satisfies ReactReaderSettings

    await render(
      <ReactReaderProvider
        createReader={firstBook.createReaderForProvider}
        book={ONE_PAGE_BOOK}
        settings={{ fontScale: 1.5, spreadMode: `never`, theme: `night` }}
      >
        <ReactReader />
      </ReactReaderProvider>,
    )
    await render(
      <ReactReaderProvider
        createReader={secondBook.createReaderForProvider}
        book={ONE_PAGE_BOOK}
        settings={secondBookSettings}
      >
        <ReactReader />
      </ReactReaderProvider>,
    )
    const [secondReader] = secondBook.getCreatedReaders()
    const [firstDestroyedAt] = firstBook.onDestroyed.mock.invocationCallOrder
    const [secondCreatedAt] =
      secondBook.createReaderForProvider.mock.invocationCallOrder

    expect({
      secondBookSettingsWhenMounted: secondBook.onMounted.mock.calls,
      isFirstDestroyedBeforeSecondCreated:
        Number(firstDestroyedAt) < Number(secondCreatedAt),
      isSecondElementInReactReader: isElementInReactReader(
        secondReader?.context.value.rootElement,
      ),
    }).toEqual({
      secondBookSettingsWhenMounted: [[secondBookSettings]],
      isFirstDestroyedBeforeSecondCreated: true,
      isSecondElementInReactReader: true,
    })
  })

  it(`mounts the next reader on the values react-reader kept as its own`, async () => {
    const firstBook = createReaderFactory()
    const secondBook = createReaderFactory()

    await render(
      <ReactReaderProvider
        createReader={firstBook.createReaderForProvider}
        book={ONE_PAGE_BOOK}
      >
        <ReactReader />
      </ReactReaderProvider>,
    )
    const [firstReader] = firstBook.getCreatedReaders()
    await act(async () => {
      firstReader?.settings.update({ theme: `night` })
    })
    await render(
      <ReactReaderProvider
        createReader={secondBook.createReaderForProvider}
        book={ONE_PAGE_BOOK}
      >
        <ReactReader />
      </ReactReaderProvider>,
    )

    expect(secondBook.onMounted.mock.calls).toEqual([
      [expect.objectContaining({ theme: `night` })],
    ])
  })

  it(`drops react-reader's own book value once it destroys the reader, so the next reader never takes it, and keeps its global one`, async () => {
    const firstBook = createReaderFactory()
    const secondBook = createReaderFactory()
    const menus: {
      spreadMode?: ReturnType<typeof useManagedSetting<"spreadMode">>
      theme?: ReturnType<typeof useManagedSetting<"theme">>
    } = {}
    const SettingMenus = () => {
      menus.spreadMode = useManagedSetting(`spreadMode`)
      menus.theme = useManagedSetting(`theme`)

      return null
    }
    const renderBook = (book: ReturnType<typeof createReaderFactory>) =>
      render(
        <ReactReaderProvider
          createReader={book.createReaderForProvider}
          book={ONE_PAGE_BOOK}
          settingsScopes={{ spreadMode: `book` }}
        >
          <ReactReader />
          <SettingMenus />
        </ReactReaderProvider>,
      )

    await renderBook(firstBook)
    await act(async () => {
      menus.spreadMode?.changeValueForScope(`book`, `never`)
      menus.theme?.changeValueForScope(`global`, `sepia`)
    })
    const [firstReader] = firstBook.getCreatedReaders()
    const firstReaderValues = {
      spreadMode: firstReader?.settings.values.spreadMode,
      theme: firstReader?.settings.values.theme,
    }
    await renderBook(secondBook)

    expect({
      firstReaderValues,
      secondReaderWhenMounted: secondBook.onMounted.mock.calls,
    }).toEqual({
      firstReaderValues: { spreadMode: `never`, theme: `sepia` },
      secondReaderWhenMounted: [
        [{ fontScale: 1, spreadMode: `auto`, theme: `sepia` }],
      ],
    })
  })

  it(`drops react-reader's own book value when the provider loads the next book, before its first layout, and keeps its global one`, async () => {
    const factory = createReaderFactory()
    const menus: {
      spreadMode?: ReturnType<typeof useManagedSetting<"spreadMode">>
      theme?: ReturnType<typeof useManagedSetting<"theme">>
    } = {}
    const SettingMenus = () => {
      menus.spreadMode = useManagedSetting(`spreadMode`)
      menus.theme = useManagedSetting(`theme`)

      return null
    }

    const renderBook = (book: Book) =>
      render(
        <ReactReaderProvider
          createReader={factory.createReaderForProvider}
          book={book}
          settingsScopes={{ spreadMode: `book` }}
        >
          <ReactReader />
          <SettingMenus />
        </ReactReaderProvider>,
      )

    await renderBook(createOnePageBook())
    await act(async () => {
      menus.spreadMode?.changeValueForScope(`book`, `never`)
      menus.theme?.changeValueForScope(`global`, `sepia`)
    })

    const [reader] = factory.getCreatedReaders()
    const valuesOfNextBookBeforeItsLayout: unknown[] = []

    // load() lays the next book out once every book$ subscriber has run.
    reader?.book$.pipe(skip(1)).subscribe(function recordValues() {
      const { spreadMode, theme } = reader.settings.values

      valuesOfNextBookBeforeItsLayout.push({ spreadMode, theme })
    })
    await renderBook(createOnePageBook())

    expect(valuesOfNextBookBeforeItsLayout[0]).toEqual({
      spreadMode: `auto`,
      theme: `sepia`,
    })
  })

  it(`lets the next book follow the global value of a setting whose book value it dropped`, async () => {
    const factory = createReaderFactory()
    const onSettingsChange = vi.fn()
    const menus: {
      spreadMode?: ReturnType<typeof useManagedSetting<"spreadMode">>
    } = {}
    const SettingMenus = () => {
      menus.spreadMode = useManagedSetting(`spreadMode`)

      return null
    }

    const renderBook = (book: Book) =>
      render(
        <ReactReaderProvider
          createReader={factory.createReaderForProvider}
          book={book}
          settingsScopes={{ spreadMode: `book` }}
          onSettingsChange={onSettingsChange}
        >
          <ReactReader />
          <SettingMenus />
        </ReactReaderProvider>,
      )

    await renderBook(createOnePageBook())
    await act(async () => {
      menus.spreadMode?.changeValueForScope(`book`, `never`)
    })

    const [reader] = factory.getCreatedReaders()

    await renderBook(createOnePageBook())
    const changesReportedOnNextBook = onSettingsChange.mock.calls.slice(1)
    await act(async () => {
      menus.spreadMode?.changeValueForScope(`global`, `always`)
    })

    expect({
      changesReportedOnNextBook,
      spreadModeOfReader: reader?.settings.values.spreadMode,
    }).toEqual({
      changesReportedOnNextBook: [],
      spreadModeOfReader: `always`,
    })
  })

  it(`keeps the reader when the window crosses a breakpoint`, async () => {
    const { createReaderForProvider, onDestroyed } = createReaderFactory()

    setWindowWidthForTest(800)
    await render(
      <ReactReaderProvider
        createReader={createReaderForProvider}
        book={ONE_PAGE_BOOK}
      >
        <ReactReader />
      </ReactReaderProvider>,
    )
    await act(async () => {
      setWindowWidth(1400)
    })

    expect({
      creations: createReaderForProvider.mock.calls.length,
      destroyed: nameReaders(onDestroyed.mock.calls, {}),
    }).toEqual({ creations: 1, destroyed: [] })
  })

  it(`gives the reader to the components under the provider, then undefined once createReader goes back to undefined`, async () => {
    const { createReaderForProvider, onDestroyed, getCreatedReaders } =
      createReaderFactory()
    const onReaderRendered = vi.fn()

    function ReaderUser() {
      onReaderRendered(useReader())

      return null
    }

    await render(
      <ReactReaderProvider
        createReader={createReaderForProvider}
        book={ONE_PAGE_BOOK}
      >
        <ReactReader />
        <ReaderUser />
      </ReactReaderProvider>,
    )
    const [reader] = getCreatedReaders()
    const readerRenderedWithCreateReader = nameReaders(
      onReaderRendered.mock.calls,
      { reader },
    ).at(-1)
    await render(
      <ReactReaderProvider createReader={undefined}>
        <ReactReader />
        <ReaderUser />
      </ReactReaderProvider>,
    )

    expect({
      readerRenderedWithCreateReader,
      destroyed: nameReaders(onDestroyed.mock.calls, { reader }),
      readerRenderedOnceDropped: nameReaders(onReaderRendered.mock.calls, {
        reader,
      }).at(-1),
    }).toEqual({
      readerRenderedWithCreateReader: `reader`,
      destroyed: [`reader`],
      readerRenderedOnceDropped: undefined,
    })
  })

  it(`creates the reader once createReader arrives under a mounted ReactReader`, async () => {
    const { createReaderForProvider, getCreatedReaders } = createReaderFactory()

    await render(
      <ReactReaderProvider createReader={undefined}>
        <ReactReader />
      </ReactReaderProvider>,
    )
    await render(
      <ReactReaderProvider
        createReader={createReaderForProvider}
        book={ONE_PAGE_BOOK}
      >
        <ReactReader />
      </ReactReaderProvider>,
    )
    const [reader] = getCreatedReaders()

    expect({
      creations: createReaderForProvider.mock.calls.length,
      isReaderElementInReactReader: isElementInReactReader(
        reader?.context.value.rootElement,
      ),
    }).toEqual({
      creations: 1,
      isReaderElementInReactReader: true,
    })
  })

  it(`loads book into the reader it creates, at target, and loads nothing before book arrives`, async () => {
    const { createReaderForProvider, getCreatedReaders } = createReaderFactory()
    const target = { type: `spineItem`, value: 0 } as const
    const renderWithBook = (book: Book | undefined) =>
      render(
        <StrictMode>
          <ReactReaderProvider
            createReader={createReaderForProvider}
            book={book}
            target={target}
          >
            <ReactReader />
          </ReactReaderProvider>
        </StrictMode>,
      )

    await renderWithBook(undefined)
    const [reader] = getCreatedReaders().slice(-1)
    const bookBeforeBookArrives = reader?.book
    await renderWithBook(ONE_PAGE_BOOK)

    expect({
      bookBeforeBookArrives,
      loads: reader && vi.mocked(reader.load).mock.calls,
      manifestShown: reader?.book?.manifest,
    }).toEqual({
      bookBeforeBookArrives: undefined,
      loads: [[ONE_PAGE_BOOK, { target }]],
      manifestShown: ONE_PAGE_MANIFEST,
    })
  })

  it(`loads a book with another manifest into the same reader as book changes, and nothing for the same manifest`, async () => {
    const { createReaderForProvider, getCreatedReaders } = createReaderFactory()
    const nextBook = createOnePageBook()
    const renderWithBook = (book: Book) =>
      render(
        <ReactReaderProvider createReader={createReaderForProvider} book={book}>
          <ReactReader />
        </ReactReaderProvider>,
      )

    await renderWithBook(ONE_PAGE_BOOK)
    await renderWithBook({ ...ONE_PAGE_BOOK })
    await renderWithBook(nextBook)
    const [reader] = getCreatedReaders()

    expect({
      creations: createReaderForProvider.mock.calls.length,
      loadedBooks:
        reader && vi.mocked(reader.load).mock.calls.map(([book]) => book),
      manifestShown: reader?.book?.manifest,
    }).toEqual({
      creations: 1,
      loadedBooks: [ONE_PAGE_BOOK, nextBook],
      manifestShown: nextBook.manifest,
    })
  })

  it(`loads book into the next reader it creates, at the target it has then`, async () => {
    const firstFactory = createReaderFactory()
    const nextFactory = createReaderFactory()
    const renderWith = (
      factory: ReturnType<typeof createReaderFactory>,
      target: ReactReaderProviderProps[`target`],
    ) =>
      render(
        <ReactReaderProvider
          createReader={factory.createReaderForProvider}
          book={ONE_PAGE_BOOK}
          target={target}
        >
          <ReactReader />
        </ReactReaderProvider>,
      )

    await renderWith(firstFactory, { type: `cfi`, value: `epubcfi(/6/2!)` })
    await renderWith(nextFactory, { type: `spineItem`, value: 0 })
    const [nextReader] = nextFactory.getCreatedReaders()

    expect(nextReader && vi.mocked(nextReader.load).mock.calls).toEqual([
      [ONE_PAGE_BOOK, { target: { type: `spineItem`, value: 0 } }],
    ])
  })

  it(`loads nothing into the reader it destroys when createReader and book change together`, async () => {
    const firstFactory = createReaderFactory()
    const nextFactory = createReaderFactory()
    const nextBook = createOnePageBook()
    const renderWith = (
      factory: ReturnType<typeof createReaderFactory>,
      book: Book,
    ) =>
      render(
        <ReactReaderProvider
          createReader={factory.createReaderForProvider}
          book={book}
        >
          <ReactReader />
        </ReactReaderProvider>,
      )

    await renderWith(firstFactory, ONE_PAGE_BOOK)
    await renderWith(nextFactory, nextBook)
    const [firstReader] = firstFactory.getCreatedReaders()
    const [nextReader] = nextFactory.getCreatedReaders()

    expect({
      firstReaderLoads: firstReader && vi.mocked(firstReader.load).mock.calls,
      nextReaderLoads: nextReader && vi.mocked(nextReader.load).mock.calls,
    }).toEqual({
      firstReaderLoads: [[ONE_PAGE_BOOK, { target: undefined }]],
      nextReaderLoads: [[nextBook, { target: undefined }]],
    })
  })

  it(`creates the reader in a ReactReader rendered into a container that joins the document later`, async () => {
    const { createReaderForProvider, getCreatedReaders } = createReaderFactory()
    const detachedContainer = document.createElement(`div`)
    const detachedRoot = createRoot(detachedContainer)

    onTestFinished(async function removeDetachedRoot() {
      await act(async () => {
        detachedRoot.unmount()
      })
      detachedContainer.remove()
    })

    await act(async () => {
      detachedRoot.render(
        <ChakraProvider value={defaultSystem}>
          <ReactReaderProvider
            createReader={createReaderForProvider}
            book={ONE_PAGE_BOOK}
          >
            <ReactReader />
          </ReactReaderProvider>
        </ChakraProvider>,
      )
    })
    await act(async () => {
      document.body.appendChild(detachedContainer)
    })
    const [reader] = getCreatedReaders()

    expect({
      creations: createReaderForProvider.mock.calls.length,
      isReaderElementInReactReader:
        detachedContainer
          .querySelector(`[data-prose-react-reader]`)
          ?.contains(reader?.context.value.rootElement ?? null) ?? false,
    }).toEqual({ creations: 1, isReaderElementInReactReader: true })
  })

  it(`creates no reader in the element of a ReactReader that unmounts as createReader arrives`, async () => {
    const { createReaderForProvider } = createReaderFactory()

    await render(
      <ReactReaderProvider createReader={undefined}>
        <ReactReader />
      </ReactReaderProvider>,
    )
    await render(
      <ReactReaderProvider
        createReader={createReaderForProvider}
        book={ONE_PAGE_BOOK}
      />,
    )
    const creationsWithoutReactReader =
      createReaderForProvider.mock.calls.length
    await render(
      <ReactReaderProvider
        createReader={createReaderForProvider}
        book={ONE_PAGE_BOOK}
      >
        <ReactReader />
      </ReactReaderProvider>,
    )

    expect({
      creationsWithoutReactReader,
      creations: createReaderForProvider.mock.calls.length,
    }).toEqual({ creationsWithoutReactReader: 0, creations: 1 })
  })

  it(`keeps the reader while an Activity hides ReactReader, on the settings the app changes meanwhile`, async () => {
    const { createReaderForProvider, onDestroyed, getCreatedReaders } =
      createReaderFactory()
    const renderInActivity = (
      mode: `visible` | `hidden`,
      settings: ReactReaderSettings,
    ) =>
      render(
        <ReactReaderProvider
          createReader={createReaderForProvider}
          book={ONE_PAGE_BOOK}
          settings={settings}
        >
          <Activity mode={mode}>
            <ReactReader />
          </Activity>
        </ReactReaderProvider>,
      )

    await renderInActivity(`visible`, { fontScale: 1.5 })
    await renderInActivity(`hidden`, { fontScale: 1.5 })
    await renderInActivity(`hidden`, { fontScale: 2 })
    const [reader] = getCreatedReaders()
    const fontScaleWhileHidden = reader?.settings.values.fontScale
    await renderInActivity(`visible`, { fontScale: 2 })

    expect({
      creations: createReaderForProvider.mock.calls.length,
      destroyed: nameReaders(onDestroyed.mock.calls, { reader }),
      fontScaleWhileHidden,
      isReaderElementInReactReader: isElementInReactReader(
        reader?.context.value.rootElement,
      ),
    }).toEqual({
      creations: 1,
      destroyed: [],
      fontScaleWhileHidden: 2,
      isReaderElementInReactReader: true,
    })
  })

  it(`destroys the reader while an Activity hides the provider, and creates a new one in the same element when it shows again`, async () => {
    const { createReaderForProvider, onDestroyed, getCreatedReaders } =
      createReaderFactory()
    const renderInActivity = (mode: `visible` | `hidden`) =>
      render(
        <Activity mode={mode}>
          <ReactReaderProvider
            createReader={createReaderForProvider}
            book={ONE_PAGE_BOOK}
          >
            <ReactReader />
          </ReactReaderProvider>
        </Activity>,
      )

    await renderInActivity(`visible`)
    await renderInActivity(`hidden`)
    const [hiddenReader] = getCreatedReaders()
    const destroyedWhileHidden = nameReaders(onDestroyed.mock.calls, {
      hiddenReader,
    })
    await renderInActivity(`visible`)
    const [, shownReader] = getCreatedReaders()

    expect({
      destroyedWhileHidden,
      creations: createReaderForProvider.mock.calls.length,
      isShownReaderInTheSameElement:
        shownReader?.context.value.rootElement ===
        hiddenReader?.context.value.rootElement,
      isShownReaderElementInReactReader: isElementInReactReader(
        shownReader?.context.value.rootElement,
      ),
    }).toEqual({
      destroyedWhileHidden: [`hiddenReader`],
      creations: 2,
      isShownReaderInTheSameElement: true,
      isShownReaderElementInReactReader: true,
    })
  })

  it(`keeps one reader when strict mode runs the effects twice, also as an Activity shows ReactReader again`, async () => {
    const { createReaderForProvider, onDestroyed } = createReaderFactory()
    const renderInActivity = (mode: `visible` | `hidden`) =>
      renderRoot(
        <StrictMode>
          <ChakraProvider value={defaultSystem}>
            <ReactReaderProvider
              createReader={createReaderForProvider}
              book={ONE_PAGE_BOOK}
            >
              <Activity mode={mode}>
                <ReactReader />
              </Activity>
            </ReactReaderProvider>
          </ChakraProvider>
        </StrictMode>,
      )

    await renderInActivity(`visible`)
    await renderInActivity(`hidden`)
    await renderInActivity(`visible`)

    expect({
      creations: createReaderForProvider.mock.calls.length,
      destroyed: nameReaders(onDestroyed.mock.calls, {}),
    }).toEqual({ creations: 1, destroyed: [] })
  })

  it(`destroys the reader once ReactReader unmounts, and creates one in the element of the next ReactReader`, async () => {
    const { createReaderForProvider, onDestroyed, getCreatedReaders } =
      createReaderFactory()
    const renderWithReactReader = (reactReader: ReactNode) =>
      render(
        <ReactReaderProvider
          createReader={createReaderForProvider}
          book={ONE_PAGE_BOOK}
        >
          {reactReader}
        </ReactReaderProvider>,
      )

    await renderWithReactReader(<ReactReader key="first" />)
    await renderWithReactReader(null)
    const [firstReader] = getCreatedReaders()
    const destroyedOnceUnmounted = nameReaders(onDestroyed.mock.calls, {
      firstReader,
    })
    await renderWithReactReader(<ReactReader key="next" />)
    const [, nextReader] = getCreatedReaders()

    expect({
      destroyedOnceUnmounted,
      creations: createReaderForProvider.mock.calls.length,
      isNextReaderElementInReactReader: isElementInReactReader(
        nextReader?.context.value.rootElement,
      ),
    }).toEqual({
      destroyedOnceUnmounted: [`firstReader`],
      creations: 2,
      isNextReaderElementInReactReader: true,
    })
  })

  it(`creates a reader in a ReactReader that replaces a hidden one in the same render`, async () => {
    const { createReaderForProvider, onDestroyed, getCreatedReaders } =
      createReaderFactory()
    const renderInActivity = (mode: `visible` | `hidden`, key: string) =>
      render(
        <ReactReaderProvider
          createReader={createReaderForProvider}
          book={ONE_PAGE_BOOK}
        >
          <Activity mode={mode}>
            <ReactReader key={key} />
          </Activity>
        </ReactReaderProvider>,
      )

    await renderInActivity(`visible`, `first`)
    await renderInActivity(`hidden`, `first`)
    await renderInActivity(`visible`, `next`)
    const [firstReader, nextReader] = getCreatedReaders()

    expect({
      destroyed: nameReaders(onDestroyed.mock.calls, {
        firstReader,
        nextReader,
      }),
      isNextReaderElementInReactReader: isElementInReactReader(
        nextReader?.context.value.rootElement,
      ),
    }).toEqual({
      destroyed: [`firstReader`],
      isNextReaderElementInReactReader: true,
    })
  })

  it(`stops watching the element of a ReactReader that an Activity shows again`, async () => {
    const { createReaderForProvider, onDestroyed, getCreatedReaders } =
      createReaderFactory()
    const renderInActivity = (mode: `visible` | `hidden`) =>
      render(
        <ReactReaderProvider
          createReader={createReaderForProvider}
          book={ONE_PAGE_BOOK}
        >
          <Activity mode={mode}>
            <ReactReader />
          </Activity>
        </ReactReaderProvider>,
      )

    await renderInActivity(`visible`)
    await renderInActivity(`hidden`)
    await renderInActivity(`visible`)
    await act(async () => {
      container.remove()
      await Promise.resolve()
      document.body.appendChild(container)
    })
    const [reader] = getCreatedReaders()

    expect(nameReaders(onDestroyed.mock.calls, { reader })).toEqual([])
  })

  it(`destroys the reader once React removes a ReactReader that an Activity hides`, async () => {
    const { createReaderForProvider, onDestroyed, getCreatedReaders } =
      createReaderFactory()
    const renderWithReactReader = (reactReader: ReactNode) =>
      render(
        <ReactReaderProvider
          createReader={createReaderForProvider}
          book={ONE_PAGE_BOOK}
        >
          {reactReader}
        </ReactReaderProvider>,
      )

    await renderWithReactReader(
      <Activity mode="visible">
        <ReactReader />
      </Activity>,
    )
    await renderWithReactReader(
      <Activity mode="hidden">
        <ReactReader />
      </Activity>,
    )
    const [reader] = getCreatedReaders()
    const destroyedWhileHidden = nameReaders(onDestroyed.mock.calls, {
      reader,
    })
    await renderWithReactReader(null)

    expect({
      destroyedWhileHidden,
      destroyedOnceRemoved: nameReaders(onDestroyed.mock.calls, { reader }),
    }).toEqual({ destroyedWhileHidden: [], destroyedOnceRemoved: [`reader`] })
  })

  it(`opens a ReactReader that mounts again with its menus closed, and keeps open menus open while an Activity hides it`, async () => {
    const { createReaderForProvider } = createReaderFactory()
    const onMenusRendered =
      vi.fn<
        (menus: { quickMenuOpen: boolean; fontSizeMenuOpen: boolean }) => void
      >()

    function MenusUser() {
      const {
        quickMenuOpen,
        onQuickMenuOpenChange,
        fontSizeMenuOpen,
        onFontSizeMenuOpenChange,
      } = useReaderViewContext()

      onMenusRendered({ quickMenuOpen, fontSizeMenuOpen })

      return (
        <button
          type="button"
          data-open-menus
          onClick={function openQuickMenuAndFontSizeMenu() {
            onQuickMenuOpenChange(true)
            onFontSizeMenuOpenChange(true)
          }}
        />
      )
    }

    const renderReactReader = (reactReader: ReactNode) =>
      render(
        <ReactReaderProvider
          createReader={createReaderForProvider}
          book={ONE_PAGE_BOOK}
        >
          {reactReader}
        </ReactReaderProvider>,
      )
    const getLastMenus = () => onMenusRendered.mock.lastCall?.[0]

    await renderReactReader(
      <Activity mode="visible">
        <ReactReader key="first">
          <MenusUser />
        </ReactReader>
      </Activity>,
    )
    await act(async () => {
      container.querySelector<HTMLButtonElement>(`[data-open-menus]`)?.click()
    })
    const menusOnceOpened = getLastMenus()
    await renderReactReader(
      <Activity mode="hidden">
        <ReactReader key="first">
          <MenusUser />
        </ReactReader>
      </Activity>,
    )
    await renderReactReader(
      <Activity mode="visible">
        <ReactReader key="first">
          <MenusUser />
        </ReactReader>
      </Activity>,
    )
    const menusOnceShownAgain = getLastMenus()
    onMenusRendered.mockClear()
    await renderReactReader(
      <ReactReader key="next">
        <MenusUser />
      </ReactReader>,
    )
    const [menusOnFirstRenderOfTheNextReactReader] =
      onMenusRendered.mock.calls[0] ?? []

    expect({
      menusOnceOpened,
      menusOnceShownAgain,
      menusOnFirstRenderOfTheNextReactReader,
    }).toEqual({
      menusOnceOpened: { quickMenuOpen: true, fontSizeMenuOpen: true },
      menusOnceShownAgain: { quickMenuOpen: true, fontSizeMenuOpen: true },
      menusOnFirstRenderOfTheNextReactReader: {
        quickMenuOpen: false,
        fontSizeMenuOpen: false,
      },
    })
  })

  it(`opens react-reader's own quick menu unless the app controls it`, async () => {
    const { createReaderForProvider } = createReaderFactory()
    const onQuickMenuRendered = vi.fn<(quickMenuOpen: boolean) => void>()
    const onAppQuickMenuOpenChange = vi.fn()

    await render(
      <ReactReaderProvider
        createReader={createReaderForProvider}
        book={ONE_PAGE_BOOK}
      >
        <ReactReader key="own">
          <QuickMenuToggle onQuickMenuRendered={onQuickMenuRendered} />
        </ReactReader>
      </ReactReaderProvider>,
    )
    await clickQuickMenuToggle()
    const ownQuickMenuOpen = onQuickMenuRendered.mock.lastCall?.[0]
    await render(
      <ReactReaderProvider
        createReader={createReaderForProvider}
        book={ONE_PAGE_BOOK}
      >
        <ReactReader
          key="app"
          quickMenuOpen
          onQuickMenuOpenChange={onAppQuickMenuOpenChange}
        >
          <QuickMenuToggle onQuickMenuRendered={onQuickMenuRendered} />
        </ReactReader>
      </ReactReaderProvider>,
    )
    await clickQuickMenuToggle()

    expect({
      ownQuickMenuOpen,
      appQuickMenuOpen: onQuickMenuRendered.mock.lastCall?.[0],
      appQuickMenuOpenChanges: onAppQuickMenuOpenChange.mock.calls,
    }).toEqual({
      ownQuickMenuOpen: true,
      appQuickMenuOpen: true,
      appQuickMenuOpenChanges: [[false]],
    })
  })

  it(`keeps its own quick menu, and reports each change, when the app only listens to it`, async () => {
    const { createReaderForProvider } = createReaderFactory()
    const onQuickMenuRendered = vi.fn<(quickMenuOpen: boolean) => void>()
    const onAppQuickMenuOpenChange = vi.fn()

    await render(
      <ReactReaderProvider
        createReader={createReaderForProvider}
        book={ONE_PAGE_BOOK}
      >
        <ReactReader onQuickMenuOpenChange={onAppQuickMenuOpenChange}>
          <QuickMenuToggle onQuickMenuRendered={onQuickMenuRendered} />
        </ReactReader>
      </ReactReaderProvider>,
    )
    await clickQuickMenuToggle()

    expect({
      quickMenuOpen: onQuickMenuRendered.mock.lastCall?.[0],
      appQuickMenuOpenChanges: onAppQuickMenuOpenChange.mock.calls,
    }).toEqual({
      quickMenuOpen: true,
      appQuickMenuOpenChanges: [[true]],
    })
  })

  it(`hides the floating progress while a quick menu the app does not control is open`, async () => {
    const { createReaderForProvider } = createReaderFactory()
    const getFloatingProgressState = () =>
      [...container.querySelectorAll(`[data-scope="presence"]`)]
        .find((presence) => presence.textContent?.endsWith(` %`))
        ?.getAttribute(`data-state`)

    await render(
      <ReactReaderProvider
        createReader={createReaderForProvider}
        book={ONE_PAGE_BOOK}
      >
        <ReactReader>
          <QuickMenuToggle />
        </ReactReader>
      </ReactReaderProvider>,
    )
    const stateWithQuickMenuClosed = getFloatingProgressState()
    await clickQuickMenuToggle()

    expect({
      stateWithQuickMenuClosed,
      stateWithQuickMenuOpen: getFloatingProgressState(),
    }).toEqual({
      stateWithQuickMenuClosed: `open`,
      stateWithQuickMenuOpen: `closed`,
    })
  })

  it(`hides the floating time while a quick menu the app does not control is open`, async () => {
    const { createReaderForProvider } = createReaderFactory()
    const getFloatingTimeState = () =>
      [...container.querySelectorAll(`[data-scope="presence"]`)]
        .find((presence) => /^\d{1,2}:\d{2}/.test(presence.textContent ?? ``))
        ?.getAttribute(`data-state`)

    await render(
      <ReactReaderProvider
        createReader={createReaderForProvider}
        book={ONE_PAGE_BOOK}
      >
        <ReactReader enableFloatingTime>
          <QuickMenuToggle />
        </ReactReader>
      </ReactReaderProvider>,
    )
    const stateWithQuickMenuClosed = getFloatingTimeState()
    await clickQuickMenuToggle()

    expect({
      stateWithQuickMenuClosed,
      stateWithQuickMenuOpen: getFloatingTimeState(),
    }).toEqual({
      stateWithQuickMenuClosed: `open`,
      stateWithQuickMenuOpen: `closed`,
    })
  })

  it(`clears the selected highlight when it destroys the reader`, async () => {
    const firstBook = createReaderFactory()
    const secondBook = createReaderFactory()
    const onContextRendered =
      vi.fn<(context: ReturnType<typeof useReaderContext>) => void>()

    function ContextUser() {
      onContextRendered(useReaderContext())

      return null
    }

    await render(
      <ReactReaderProvider
        createReader={firstBook.createReaderForProvider}
        book={ONE_PAGE_BOOK}
      >
        <ReactReader />
        <ContextUser />
      </ReactReaderProvider>,
    )
    const [context] = onContextRendered.mock.lastCall ?? []
    await act(async () => {
      context?.update((old) => ({ ...old, selectedHighlight: {} }))
    })
    const selectedHighlightOnFirstReader = context?.value.selectedHighlight
    await render(
      <ReactReaderProvider
        createReader={secondBook.createReaderForProvider}
        book={ONE_PAGE_BOOK}
      >
        <ReactReader />
        <ContextUser />
      </ReactReaderProvider>,
    )

    expect({
      selectedHighlightOnFirstReader,
      selectedHighlightOnSecondReader: context?.value.selectedHighlight,
    }).toEqual({
      selectedHighlightOnFirstReader: {},
      selectedHighlightOnSecondReader: undefined,
    })
  })

  it(`destroys the reader when the provider unmounts`, async () => {
    const { createReaderForProvider, onDestroyed, getCreatedReaders } =
      createReaderFactory()

    await render(
      <ReactReaderProvider
        createReader={createReaderForProvider}
        book={ONE_PAGE_BOOK}
      >
        <ReactReader />
      </ReactReaderProvider>,
    )
    await render(null)
    const [reader] = getCreatedReaders()

    expect(nameReaders(onDestroyed.mock.calls, { reader })).toEqual([`reader`])
  })

  it(`throws when a second ReactReader renders under the same provider`, async () => {
    const { createReaderForProvider } = createReaderFactory()

    const error = await renderAndGetThrownMessage(
      <ReactReaderProvider
        createReader={createReaderForProvider}
        book={ONE_PAGE_BOOK}
      >
        <ReactReader />
        <ReactReader />
      </ReactReaderProvider>,
    )

    expect(error).toBe(`Render one ReactReader per ReactReaderProvider`)
  })

  it(`throws when useReader runs outside a provider`, async () => {
    function ReaderUser() {
      useReader()

      return null
    }

    const error = await renderAndGetThrownMessage(<ReaderUser />)

    expect(error).toBe(
      `ReactReader and useReader need a ReactReaderProvider above them`,
    )
  })
})
