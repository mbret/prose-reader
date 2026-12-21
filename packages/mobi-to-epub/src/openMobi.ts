import {
  openMobiContainer,
  openMobiEdition,
} from "./container/openMobiContainer.ts"
import type { MobiEpub } from "./epub/MobiEpub.ts"
import { convertKf8 } from "./kf8/convertKf8.ts"
import type { MobiError } from "./MobiError.ts"
import { convertMobi7 } from "./mobi7/convertMobi7.ts"
import {
  type RandomAccessReader,
  toRandomAccessReader,
} from "./RandomAccessReader.ts"

/**
 * Turns the HTML document of a chapter into an XHTML document. `path` is the
 * path of the document in the EPUB, such as `OEBPS/part0000.xhtml`.
 */
export type HtmlToXhtml = (
  html: string,
  path: string,
) => string | Promise<string>

export type OpenMobiOptions = {
  /**
   * Makes the documents of a MOBI 7 book XHTML. The documents of a KF8 book
   * are XHTML already. MOBI 7 markup is HTML, often not well formed, and
   * stays HTML (`text/html`) by default: a browser reads it, a strict EPUB
   * reader may not. With this hook, each document goes
   * through it and the EPUB declares it XHTML (`.xhtml`,
   * `application/xhtml+xml`). On a page, `DOMParser` and `XMLSerializer` do
   * it; in a worker or in Node, a parser such as htmlparser2.
   */
  htmlToXhtml?: HtmlToXhtml
}

/**
 * Opens a MOBI file as the files of an EPUB. Converts the KF8 (AZW3) edition
 * of a file that holds only that edition, else the MOBI 7 edition. Reads the
 * headers and the indexes at open, and keeps none of the text: each file is
 * converted when it is read. A MOBI 7 edition reads its whole text once at
 * open, to find its chapters.
 *
 * Rejects with a {@link MobiError} when the file cannot be converted, such as
 * an encrypted (DRM) book.
 */
export const openMobi = async (
  source: Blob | RandomAccessReader,
  options: OpenMobiOptions = {},
): Promise<MobiEpub> => {
  const container = await openMobiContainer(toRandomAccessReader(source))
  const { database } = container

  if (container.mobi7HeaderRecord === undefined) {
    return convertKf8({
      edition: await openMobiEdition(database, container.kf8HeaderRecord),
      database,
    })
  }

  return convertMobi7(
    await openMobiEdition(database, container.mobi7HeaderRecord),
    database.modificationTime,
    options,
  )
}
