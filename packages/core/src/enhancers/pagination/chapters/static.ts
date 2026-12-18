import type { Manifest } from "@prose-reader/shared"
import {
  buildChapterInfoFromChain,
  buildTocIndex,
  getSpineItemIndexByHref,
  isPossibleTocItemCandidateForHref,
  stripAnchor,
} from "./shared.ts"
import type {
  ChapterInfo,
  FlatTocEntry,
  TocIndex,
  TocPathEntry,
} from "./types.ts"

const shouldSkipAnchorSubChapter = ({
  candidate,
  hrefHasAnchor,
}: {
  candidate: FlatTocEntry
  hrefHasAnchor: boolean
}) => {
  if (hrefHasAnchor || !candidate.anchorId) return false

  const candidateEntry = candidate.chain[candidate.chain.length - 1]
  const parentEntry = candidate.chain[candidate.chain.length - 2]
  if (!candidateEntry || !parentEntry) return false

  return stripAnchor(candidateEntry.path) === stripAnchor(parentEntry.path)
}

const findChapterChainByHref = ({
  href,
  tocIndex,
  spineItemIndexByHref,
}: {
  href: string
  tocIndex: FlatTocEntry[]
  spineItemIndexByHref: ReadonlyMap<string, number>
}): TocPathEntry[] | undefined => {
  const hrefWithoutAnchor = stripAnchor(href)
  const hrefHasAnchor = href.includes(`#`)
  const spineItemIndex = spineItemIndexByHref.get(hrefWithoutAnchor) ?? -1

  let bestChain: TocPathEntry[] | undefined

  for (const candidate of tocIndex) {
    const isPossibleTocItemCandidate = isPossibleTocItemCandidateForHref(
      hrefWithoutAnchor,
      candidate.hrefWithoutAnchor,
    )
    if (!isPossibleTocItemCandidate) continue

    if (spineItemIndex < candidate.spineItemIndex) continue
    if (shouldSkipAnchorSubChapter({ candidate, hrefHasAnchor })) continue

    bestChain = candidate.chain
  }

  return bestChain
}

/**
 * @important it's important to compare only path vs path and or href vs href since
 * they have not comparable due to possible encoded values
 */
export const buildChaptersInfo = (
  href: string,
  tocItem: NonNullable<Manifest["nav"]>["toc"],
  manifest: Manifest,
): ChapterInfo | undefined => {
  const spineItemIndexByHref = getSpineItemIndexByHref(manifest)
  const tocIndex = buildTocIndex(tocItem, spineItemIndexByHref)
  return resolveStaticChapter(href, tocIndex, spineItemIndexByHref)
}

const resolveStaticChapter = (
  href: string,
  tocIndex: TocIndex,
  spineItemIndexByHref: ReadonlyMap<string, number>,
) => {
  const chain = findChapterChainByHref({ href, tocIndex, spineItemIndexByHref })
  return chain && buildChapterInfoFromChain(chain)
}

export const createStaticChapterResolver = (
  manifest: Manifest,
  tocIndex: TocIndex,
  spineItemIndexByHref: ReadonlyMap<string, number>,
) => {
  const hrefById = new Map<string, string>()
  for (const item of manifest.spineItems) hrefById.set(item.id, item.href)

  const chapterById = new Map<string, ChapterInfo | undefined>()
  return (id: string) => {
    const href = hrefById.get(id)
    if (href === undefined) return undefined
    if (!chapterById.has(id)) {
      chapterById.set(
        id,
        resolveStaticChapter(href, tocIndex, spineItemIndexByHref),
      )
    }
    return chapterById.get(id)
  }
}
