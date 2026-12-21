import type { Archive } from "../archives/types.ts"
import {
  type ArchiveOpfParsed,
  readArchiveOpf,
} from "../metadata/opf/readArchiveOpf.ts"
import { buildTocFromFolders } from "./folders.ts"
import { resolveTocFromNav } from "./nav.ts"
import { resolveTocFromNcx } from "./ncx.ts"
import type { ArchiveTocItem } from "./types.ts"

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
    const tocFromNav = await resolveTocFromNav({
      opf: archiveOpf.opf,
      opfBasePath: archiveOpf.basePath,
      archive,
    })

    if (tocFromNav) return tocFromNav

    const tocFromNcx = await resolveTocFromNcx({
      opf: archiveOpf.opf,
      opfBasePath: archiveOpf.basePath,
      archive,
    })

    if (tocFromNcx) return tocFromNcx

    return []
  }

  const tocFromFolders = buildTocFromFolders(archive)

  return tocFromFolders.length === 0 ? undefined : tocFromFolders
}
