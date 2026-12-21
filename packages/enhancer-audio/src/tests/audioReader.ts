import type {
  PaginationEdge,
  PaginationInfo,
  ResourceHandler,
} from "@prose-reader/core"
import type { Manifest } from "@prose-reader/shared"
import { BehaviorSubject } from "rxjs"
import { vi } from "vitest"
import { AudioElementAdapter } from "../playback/AudioElementAdapter.ts"
import type { AudioControllerReader } from "../playback/types.ts"
import { AudioVisualizer } from "../visualizer/index.ts"

export const flush = async () => {
  await Promise.resolve()
  await Promise.resolve()
}

export const createManifestSpineItem = ({
  id = `track-1`,
  href = `${id}.mp3`,
  index = 0,
  mediaType = `audio/mpeg`,
}: {
  id?: string
  href?: string
  index?: number
  mediaType?: string
} = {}) => ({
  id,
  href,
  containerUri: href,
  index,
  mediaType,
})

const createManifest = (spineItems: Manifest["spineItems"] = []): Manifest => ({
  filename: ``,
  mediaType: `application/zip`,
  title: ``,
  renditionLayout: undefined,
  renditionSpread: undefined,
  readingDirection: `ltr`,
  spineItems,
  items: [],
})

const createPaginationEdge = (
  spineItemIndex: number | undefined,
): PaginationEdge => ({
  cfi: undefined,
  spineItemIndex,
  pageIndexInSpineItem: undefined,
  numberOfPagesInSpineItem: 0,
})

export const createPaginationState = ({
  beginSpineItemIndex,
  endSpineItemIndex,
}: {
  beginSpineItemIndex: number | undefined
  endSpineItemIndex: number | undefined
}): PaginationInfo => ({
  isSettled: false,
  begin: createPaginationEdge(beginSpineItemIndex),
  end: createPaginationEdge(endSpineItemIndex),
})

export const createUrlResource = (href: string) =>
  new URL(`https://example.com/${href}`)

export const createAudio = () => {
  const audio = new AudioElementAdapter()
  const visualizer = new AudioVisualizer(audio.element)
  const pauseSpy = vi
    .spyOn(audio.element, `pause`)
    .mockImplementation(() => undefined)
  const loadSpy = vi
    .spyOn(audio.element, `load`)
    .mockImplementation(() => undefined)

  return { audio, visualizer, pauseSpy, loadSpy }
}

export const createReader = ({
  spineItems = [],
  spineItemResources = new Map<
    number,
    ResourceHandler["getResource"] | undefined
  >(),
  initialPagination = {
    beginSpineItemIndex: undefined,
    endSpineItemIndex: undefined,
  },
}: {
  spineItems?: Array<ReturnType<typeof createManifestSpineItem>>
  spineItemResources?: Map<number, ResourceHandler["getResource"] | undefined>
  initialPagination?: Parameters<typeof createPaginationState>[0]
} = {}): {
  paginationState$: BehaviorSubject<PaginationInfo>
  reader: AudioControllerReader
} => {
  const paginationState$ = new BehaviorSubject(
    createPaginationState(initialPagination),
  )

  for (const spineItem of spineItems) {
    if (!spineItemResources.has(spineItem.index)) {
      spineItemResources.set(spineItem.index, async () =>
        createUrlResource(spineItem.href),
      )
    }
  }

  const reader = {
    book: {
      manifest: createManifest(spineItems),
      spineItemsManager: {
        get: vi.fn((index: number) => {
          const getResource = spineItemResources.get(index)

          if (!getResource) return undefined

          return {
            resourcesHandler: {
              getResource,
            },
          }
        }),
      },
    },
    pagination: {
      state$: paginationState$,
    },
    navigation: {
      navigate: vi.fn(),
      goToRightOrBottomSpineItem: vi.fn(),
    },
  }

  return {
    paginationState$,
    reader,
  }
}
