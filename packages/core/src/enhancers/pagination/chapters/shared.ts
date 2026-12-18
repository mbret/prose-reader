import type { Manifest } from "@prose-reader/shared"
import type {
  ChapterInfo,
  FlatTocEntry,
  TocIndex,
  TocPathEntry,
} from "./types.ts"

type Toc = NonNullable<Manifest["nav"]>["toc"]

export const stripAnchor = (value: string) => {
  const indexOfHash = value.indexOf(`#`)

  return indexOfHash >= 0 ? value.substring(0, indexOfHash) : value
}

const getAnchorId = (value: string | undefined) => {
  if (!value) return undefined

  const hashIndex = value.indexOf(`#`)
  if (hashIndex < 0) return undefined

  const anchor = value.substring(hashIndex + 1)

  return anchor || undefined
}

export const safeDecode = (value: string) => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

const flattenToc = (
  toc: Toc,
  chain: TocPathEntry[] = [],
): Pick<FlatTocEntry, "chain" | "href" | "anchorId">[] => {
  return toc.flatMap((item) => {
    const nextChain = [...chain, { title: item.title, path: item.path }]
    const href = item.href || item.path

    return [
      {
        chain: nextChain,
        href,
        anchorId: getAnchorId(item.href) ?? getAnchorId(item.path),
      },
      ...flattenToc(item.contents, nextChain),
    ]
  })
}

export const getSpineItemIndexByHref = (manifest: Manifest) => {
  const indexByHref = new Map<string, number>()

  manifest.spineItems.forEach((item, index) => {
    if (!indexByHref.has(item.href)) {
      indexByHref.set(item.href, index)
    }
  })

  return indexByHref
}

export const buildTocIndex = (
  toc: Toc,
  spineItemIndexByHref: ReadonlyMap<string, number>,
): FlatTocEntry[] => {
  return flattenToc(toc).map((entry) => {
    const hrefWithoutAnchor = stripAnchor(entry.href)
    const spineItemIndex = spineItemIndexByHref.get(hrefWithoutAnchor) ?? -1

    return {
      ...entry,
      hrefWithoutAnchor,
      spineItemIndex,
    }
  })
}

export const memoizeByKey = <Value>(computeValue: (key: string) => Value) => {
  const entryByKey = new Map<string, { value: Value }>()

  return (key: string): Value => {
    const entry = entryByKey.get(key)
    if (entry) return entry.value

    const value = computeValue(key)
    entryByKey.set(key, { value })

    return value
  }
}

/**
 * The toc entries that may hold the chapter of a spine item's document, in toc
 * order. They are computed the first time a document asks for them.
 */
export const createTocCandidatesLookup = (tocIndex: TocIndex) => {
  const getTocCandidatesForHrefWithoutAnchor = memoizeByKey(
    (spineHrefWithoutAnchor) =>
      tocIndex.filter((entry) =>
        hrefMatchesWithoutAnchor(
          spineHrefWithoutAnchor,
          entry.hrefWithoutAnchor,
        ),
      ),
  )

  return (spineHref: string) =>
    getTocCandidatesForHrefWithoutAnchor(stripAnchor(spineHref))
}

const hrefMatchesWithoutAnchor = (
  aWithoutAnchor: string,
  bWithoutAnchor: string,
) => {
  return (
    aWithoutAnchor === bWithoutAnchor ||
    aWithoutAnchor.endsWith(bWithoutAnchor) ||
    bWithoutAnchor.endsWith(aWithoutAnchor)
  )
}

export const isPossibleTocItemCandidateForHref = (
  hrefWithoutAnchor: string,
  tocItemHrefWithoutAnchor: string,
) => {
  const hrefIsChapterHref = hrefWithoutAnchor.endsWith(tocItemHrefWithoutAnchor)
  const hrefWithoutFilename = hrefWithoutAnchor.substring(
    0,
    hrefWithoutAnchor.lastIndexOf("/"),
  )
  const tocItemHrefWithoutFilename = tocItemHrefWithoutAnchor.substring(
    0,
    tocItemHrefWithoutAnchor.lastIndexOf("/"),
  )
  const hrefIsWithinChapter =
    hrefWithoutFilename !== "" &&
    hrefWithoutFilename.endsWith(tocItemHrefWithoutFilename)

  return hrefIsChapterHref || hrefIsWithinChapter
}

export const buildChapterInfoFromChain = (
  chain: TocPathEntry[],
): ChapterInfo | undefined =>
  chain.reduceRight<ChapterInfo | undefined>(
    (subChapter, { title, path }) =>
      subChapter ? { title, path, subChapter } : { title, path },
    undefined,
  )
