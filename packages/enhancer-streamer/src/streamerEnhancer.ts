import {
  type Archive,
  createArchiveFromText,
} from "@prose-reader/archive-reader"
import { createArchiveFromZipJs } from "@prose-reader/archive-reader/archives/createArchiveFromZipJs"
import type { CreateReaderOptions, Reader } from "@prose-reader/core"
import {
  detectMimeTypeFromName,
  getUriBasename,
  type Manifest,
} from "@prose-reader/shared"
import { Streamer } from "@prose-reader/streamer"
import { BlobReader, ZipReader } from "@zip.js/zip.js"

export type StreamerEnhancerOptions = {
  /**
   * The book to open: a url, which is fetched, or a `File` or `Blob` that the
   * page holds. It reads an EPUB, a CBZ or a zip of images, and a text file:
   * one typed `text/plain` or named `.txt`. The last segment of a url's path
   * names the book, and a `File` keeps its own name.
   */
  book: string | URL | Blob
  /**
   * Cancels the open. The creator then rejects with the signal's reason and
   * creates no reader.
   */
  signal?: AbortSignal
}

/** The options of the reader that the enhancer gives in place of `book`. */
type BookReaderOptions = Pick<CreateReaderOptions, "manifest" | "getResource">

type BookFile = {
  file: Blob
  /** The name of the file, which tells its format when its type does not. */
  name: string | undefined
}

/**
 * The last segment of a url's path, decoded: the name that a server gives the
 * file it serves there.
 */
const getServedFileName = (url: string) => {
  const fileName = getUriBasename(url.split(/[?#]/)[0] ?? url)

  try {
    return decodeURIComponent(fileName) || undefined
  } catch {
    return fileName || undefined
  }
}

const fetchBookFile = async (
  url: string | URL,
  signal: AbortSignal | undefined,
): Promise<BookFile> => {
  const response = await fetch(url, { signal })

  if (!response.ok) {
    throw new Error(
      `streamerEnhancer could not fetch ${url}: the server answered ${response.status}.`,
    )
  }

  return {
    file: await response.blob(),
    // a redirect gives the file the name of the url it ends on
    name: getServedFileName(response.url || String(url)),
  }
}

const isTextBookFile = ({ file, name }: BookFile) =>
  file.type.startsWith(`text/plain`) ||
  (name !== undefined && detectMimeTypeFromName(name) === `text/plain`)

const openBookArchive = async (bookFile: BookFile): Promise<Archive> => {
  if (isTextBookFile(bookFile)) {
    return createArchiveFromText(bookFile.file, {
      name: bookFile.name,
      mimeType: bookFile.file.type || undefined,
    })
  }

  try {
    return await createArchiveFromZipJs(
      new ZipReader(new BlobReader(bookFile.file)),
      { name: bookFile.name, encodingFormat: bookFile.file.type || undefined },
    )
  } catch (error) {
    throw new Error(
      `streamerEnhancer could not read ${bookFile.name ?? `the book`}. It reads EPUB, CBZ, zip and text files. To open another format, such as a RAR or a PDF, create its archive with a createArchiveFrom* creator and serve it with a Streamer: https://doc.prose-reader.com/learn/streamer`,
      { cause: error },
    )
  }
}

const fetchBookManifest = async (
  streamer: Streamer,
  bookFile: BookFile,
): Promise<Manifest> => {
  const manifestResponse = await streamer.fetchManifest()

  if (!manifestResponse.ok) {
    throw new Error(
      `streamerEnhancer could not generate the manifest of ${bookFile.name ?? `the book`}: ${await manifestResponse.text()}`,
    )
  }

  return manifestResponse.json()
}

/**
 * Opens a book when the reader is created, with no server and no service
 * worker. Pass `book`, a url or a `File`, in place of `manifest` and
 * `getResource`: a `Streamer` in the page generates the manifest and serves
 * the resources from the book's file. Every other option goes to the reader.
 *
 * The creator it returns is async, since the reader needs the manifest when
 * it is created, so this enhancer wraps the others. The book stays open while
 * the reader lives, and `reader.destroy()` closes it.
 */
export const streamerEnhancer =
  <InheritOptions extends BookReaderOptions, InheritOutput extends Reader>(
    next: (options: InheritOptions) => InheritOutput,
  ) =>
  async ({
    book,
    signal,
    ...readerOptions
  }: Omit<InheritOptions, keyof BookReaderOptions> &
    StreamerEnhancerOptions): Promise<InheritOutput> => {
    const bookFile =
      book instanceof Blob
        ? { file: book, name: book instanceof File ? book.name : undefined }
        : await fetchBookFile(book, signal)
    const archive = await openBookArchive(bookFile)
    const streamer = new Streamer({
      getArchive: async () => archive,
      // the enhancer owns the archive: it closes it with the reader
      cleanArchiveAfter: Infinity,
    })

    try {
      const manifest = await fetchBookManifest(streamer, bookFile)

      signal?.throwIfAborted()

      const bookReaderOptions: BookReaderOptions = {
        manifest,
        getResource: (item) =>
          streamer.fetchResource({ resourcePath: item.href }),
      }
      const reader = next({
        ...readerOptions,
        ...bookReaderOptions,
        // TypeScript cannot prove that the options without `manifest` and
        // `getResource`, with both given back, are the options `next` takes.
      } as InheritOptions)

      return {
        ...reader,
        destroy: () => {
          reader.destroy()
          archive.close()
        },
      }
    } catch (error) {
      await archive.close()

      throw error
    }
  }
