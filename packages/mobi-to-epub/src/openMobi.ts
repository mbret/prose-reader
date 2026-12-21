import {
  openMobiContainer,
  openMobiEdition,
} from "./container/openMobiContainer.ts"
import type { MobiEpub } from "./epub/MobiEpub.ts"
import { convertKf8 } from "./kf8/convertKf8.ts"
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
 * of the book when the file holds one, else the MOBI 7 edition. If the KF8
 * edition of a combined file cannot be converted, converts its MOBI 7
 * edition. Reads the headers and the indexes at open, and keeps none of the
 * text: each file is converted when it is read. A MOBI 7 edition reads its
 * whole text once at open, to find its chapters.
 *
 * Rejects with a {@link MobiError} when the file cannot be converted, such as
 * an encrypted (DRM) book.
 */
export const openMobi = async (
  source: Blob | RandomAccessReader,
  options: OpenMobiOptions = {},
): Promise<MobiEpub> => {
  const container = await openMobiContainer(toRandomAccessReader(source))
  const { database, resourceRecords } = container
  const convertMobi7Edition = async (headerRecord: number) =>
    convertMobi7(
      await openMobiEdition(database, headerRecord),
      database.modificationTime,
      options,
    )
  const convertKf8Edition = async (headerRecord: number) =>
    convertKf8({
      edition: await openMobiEdition(database, headerRecord),
      database,
      resourceRecords,
    })

  if (container.mobi7HeaderRecord === undefined) {
    return convertKf8Edition(container.kf8HeaderRecord)
  }

  if (container.kf8HeaderRecord === undefined) {
    return convertMobi7Edition(container.mobi7HeaderRecord)
  }

  try {
    return await convertKf8Edition(container.kf8HeaderRecord)
  } catch (error) {
    // The MOBI 7 edition of the same book is read instead, unless the book
    // is encrypted.
    if (!(error instanceof MobiError) || error.reason === "drm") throw error
  }

  return convertMobi7Edition(container.mobi7HeaderRecord)
}
