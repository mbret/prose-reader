import {
  type OpenMobiOptions,
  openMobi,
  type RandomAccessReader,
} from "@prose-reader/mobi-to-epub"
import { detectMimeTypeFromName } from "@prose-reader/shared"
import { createArchiveFromEntries } from "./createArchiveFromEntries.ts"
import { uint8ArrayFileAccessors } from "./fileAccessors.ts"
import type { Archive } from "./types.ts"

export {
  type HtmlToXhtml,
  MobiError,
  type MobiErrorReason,
  type OpenMobiOptions,
  type RandomAccessReader,
} from "@prose-reader/mobi-to-epub"

const MOBI_MEDIA_TYPE = "application/x-mobipocket-ebook"

/** A `RandomAccessReader` that the archive closes when it is done with it. */
export type ClosableRandomAccessReader = RandomAccessReader & {
  close?: () => void | Promise<void>
}

/**
 * Opens a Kindle `.mobi` book as the archive of the EPUB that `openMobi` of
 * `@prose-reader/mobi-to-epub` converts it to. Rejects with a `MobiError` when
 * the book cannot be converted, such as a book with DRM.
 *
 * The archive reads its files from `source` until it closes. It then calls the
 * `close` of a source that has one, and so does a rejection.
 */
export const createArchiveFromMobi = async (
  source: Blob | ClosableRandomAccessReader,
  { name, ...openMobiOptions }: OpenMobiOptions & { name?: string } = {},
): Promise<Archive> => {
  const closeSource = async () => {
    if (!(source instanceof Blob)) await source.close?.()
  }
  const book = await openMobi(source, openMobiOptions).catch(
    async (error: unknown) => {
      await closeSource()

      throw error
    },
  )

  return createArchiveFromEntries(
    book.files,
    ({ path, estimatedSize }) => ({
      dir: false,
      uri: path,
      // The exact size is known only once the file is converted.
      size: estimatedSize ?? 0,
      ...uint8ArrayFileAccessors(
        () => book.getFile(path),
        detectMimeTypeFromName(path) ?? ``,
      ),
    }),
    { name, encodingFormat: MOBI_MEDIA_TYPE, close: closeSource },
  )
}
