export { resolveChapterInfoFromVisibleNode } from "./node.ts"
export {
  buildTocCandidatesBySpineHref,
  buildTocIndex,
  getSpineItemIndexByHref,
} from "./shared.ts"
export { buildChaptersInfo, createStaticChapterResolver } from "./static.ts"
export type {
  ChapterInfo,
  TocCandidatesBySpineHref,
  TocIndex,
} from "./types.ts"
