import {
  openMobiContainer,
  openMobiEdition,
} from "./container/openMobiContainer.ts"
import type { MobiEpub } from "./epub/MobiEpub.ts"
import { MobiError } from "./MobiError.ts"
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
   * Makes the documents of a MOBI 7 book XHTML. MOBI 7 markup is HTML, often
   * not well formed, and stays HTML (`text/html`) by default: a browser reads
   * it, a strict EPUB reader may not. With this hook, each document goes
   * through it and the EPUB declares it XHTML (`.xhtml`,
   * `application/xhtml+xml`). On a page, `DOMParser` and `XMLSerializer` do
   * it; in a worker or in Node, a parser such as htmlparser2.
   */
  htmlToXhtml?: HtmlToXhtml
}

/**
 * Opens a MOBI file as the files of an EPUB. Reads the headers, the indexes
 * and one pass of the text, but keeps none of the text: each file is
 * converted when it is read.
 *
 * Rejects with a {@link MobiError} when the file cannot be converted, such as
 * an encrypted (DRM) book.
 */
export const openMobi = async (
  source: Blob | RandomAccessReader,
  options: OpenMobiOptions = {},
): Promise<MobiEpub> => {
  const { database, mobi7HeaderRecord } = await openMobiContainer(
    toRandomAccessReader(source),
  )

  if (mobi7HeaderRecord === undefined) {
    throw new MobiError(
      "unsupported-format",
      "The file holds only a KF8 (AZW3) book, which cannot be converted yet",
    )
  }

  return convertMobi7(
    await openMobiEdition(database, mobi7HeaderRecord),
    database.modificationTime,
    options,
  )
}
