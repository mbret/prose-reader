import type { Manifest } from "@prose-reader/shared"
import {
  buildTocIndex,
  createTocCandidatesLookup,
  getSpineItemIndexByHref,
} from "./shared.ts"
import { createStaticChapterInfoLookup } from "./static.ts"

export const createChapterLookups = (manifest: Manifest) => {
  const spineItemIndexByHref = getSpineItemIndexByHref(manifest)
  const tocIndex = buildTocIndex(manifest.nav?.toc ?? [], spineItemIndexByHref)

  return {
    getTocCandidatesForSpineHref: createTocCandidatesLookup(tocIndex),
    getStaticChapterInfoForSpineHref: createStaticChapterInfoLookup({
      tocIndex,
      spineItemIndexByHref,
    }),
  }
}

export type ChapterLookups = ReturnType<typeof createChapterLookups>
