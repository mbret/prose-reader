import type { Archive } from "../archives/types.ts"
import {
  type ArchiveOpfParsed,
  readArchiveOpf,
} from "../metadata/opf/readArchiveOpf.ts"
import { resolveManifestFallbacks } from "../metadata/opf/resolveManifestFallbacks.ts"
import {
  splitReferencePath,
  toContainerHref,
  toContainerUri,
} from "../utils/toContainerUri.ts"
import { buildTocFromFolders } from "./folders.ts"
import { resolveTocFromNav } from "./nav.ts"
import { resolveTocFromNcx } from "./ncx.ts"
import type { ArchiveTocItem } from "./types.ts"

/**
 * Leads the links to a file that some browsers cannot show to its fallback,
 * which is what the reading order holds.
 */
const leadToFallbacks = (
  toc: ArchiveTocItem[],
  archiveOpf: ArchiveOpfParsed,
) => {
  const fallbackByUri = resolveManifestFallbacks(archiveOpf)

  const leadToFallback = (item: ArchiveTocItem): ArchiveTocItem => {
    const { path, queryAndFragment } = splitReferencePath(item.containerHref)
    const fallback = fallbackByUri.get(toContainerUri(path, ``))
    const contents = item.contents.map(leadToFallback)

    if (!fallback) return { ...item, contents }

    const containerHref =
      toContainerHref(fallback.href, archiveOpf.basePath) + queryAndFragment

    return { ...item, path: containerHref, containerHref, contents }
  }

  return toc.map(leadToFallback)
}

/**
 * Resolve the table of contents of an archive into a generic, container
 * relative JSON structure ({@link ArchiveTocItem}). Consumers never have to
 * deal with the underlying XML (EPUB nav document, NCX) or archive layout.
 *
 * Strategies, in order:
 * - The table of contents the creator of the archive gives in
 *   `archive.structure`
 * - EPUB nav document (`properties="nav"` manifest item)
 * - NCX (`spine@toc` idref)
 * - EPUB-like containers with neither resolve to an explicit empty TOC — the
 *   folder layout of an EPUB zip is not a meaningful TOC.
 * - Anything else falls back to the folder hierarchy, or `undefined` when the
 *   archive is flat (no folder to derive entries from).
 *
 * Pass `opf` when you already hold the parsed OPF (e.g. during manifest
 * generation) to skip the internal lookup.
 */
export const resolveArchiveToc = async (
  archive: Archive,
  { opf }: { opf?: ArchiveOpfParsed } = {},
): Promise<ArchiveTocItem[] | undefined> => {
  if (archive.structure?.toc) return archive.structure.toc

  const archiveOpf = opf ?? (await readArchiveOpf(archive))

  if (archiveOpf) {
    const source = {
      opf: archiveOpf.opf,
      opfBasePath: archiveOpf.basePath,
      archive,
    }
    const toc =
      (await resolveTocFromNav(source)) ?? (await resolveTocFromNcx(source))

    return leadToFallbacks(toc ?? [], archiveOpf)
  }

  const tocFromFolders = buildTocFromFolders(archive)

  return tocFromFolders.length === 0 ? undefined : tocFromFolders
}
