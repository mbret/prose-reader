import {
  buildChapterInfoFromChain,
  isPossibleTocItemCandidateForHref,
  memoizeByKey,
  stripAnchor,
} from "./shared.ts"
import type { FlatTocEntry, TocIndex, TocPathEntry } from "./types.ts"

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

/**
 * @important compare only a path with a path, or an href with an href: the two
 * are not comparable, since either can hold encoded values.
 */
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
 * The chapter of a spine item's document from the toc alone: the last toc entry
 * that can hold it, at or before it in the spine. It is computed the first time
 * a document asks for it.
 */
export const createStaticChapterInfoLookup = ({
  tocIndex,
  spineItemIndexByHref,
}: {
  tocIndex: TocIndex
  spineItemIndexByHref: ReadonlyMap<string, number>
}) =>
  memoizeByKey((spineHref) => {
    const chain = findChapterChainByHref({
      href: spineHref,
      tocIndex,
      spineItemIndexByHref,
    })

    return chain ? buildChapterInfoFromChain(chain) : undefined
  })
