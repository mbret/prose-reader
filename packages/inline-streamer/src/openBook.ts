import {
  type Archive,
  createArchiveFromText,
} from "@prose-reader/archive-reader"
import { createArchiveFromZipJs } from "@prose-reader/archive-reader/archives/createArchiveFromZipJs"
import {
  detectMimeTypeFromName,
  getUriBasename,
  type Manifest,
} from "@prose-reader/shared"
import { Streamer } from "@prose-reader/streamer"
import { BlobReader, HttpRangeReader, ZipReader } from "@zip.js/zip.js"

export type OpenBookOptions = {
  /**
   * Cancels the open. `openBook` then rejects with the signal's reason, and
   * leaves no book open.
   */
  signal?: AbortSignal
}

/**
 * A book open in the page. Give its `manifest` and its `getResource` to
 * `createReader`, and `close` it once no reader shows it.
 */
export type OpenedBook = {
  manifest: Manifest
  /** Gives a resource of the book, read from the book's file. */
  getResource: (item: Manifest["items"][number]) => Promise<Response>
  /**
   * Closes the book's file. Call it after you destroy the last reader that
   * shows the book.
   */
  close: () => Promise<void>
}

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
      `openBook could not fetch ${url}: the server answered ${response.status}.`,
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
      `openBook could not read ${bookFile.name ?? `the book`}. It reads EPUB, CBZ, zip and text files. To open another format, such as a RAR or a PDF, create its archive with a createArchiveFrom* creator and serve it with a Streamer: https://doc.prose-reader.com/learn/streamer`,
      { cause: error },
    )
  }
}

/**
 * Sends a range request. A server that ignores the range answers with the
 * whole book: its download stops at once, and the request fails, so the book
 * is downloaded once rather than twice.
 */
const fetchRange = async (url: string, init: RequestInit | undefined) => {
  const response = await fetch(url, init)

  if (response.status === 200 && new Headers(init?.headers).has(`Range`)) {
    await response.body?.cancel()

    throw new Error(`The server of ${url} does not answer range requests.`)
  }

  return response
}

/**
 * Opens the zip at a url with range requests: zip.js reads the zip's index,
 * then each entry when the reader asks for it, so the book is never
 * downloaded whole. Every range request of the book carries `signal`.
 */
const openZipBookArchiveWithRanges = (url: string, signal: AbortSignal) =>
  createArchiveFromZipJs(
    new ZipReader(
      new HttpRangeReader(url, {
        fetch: (input, init) => fetchRange(input, { ...init, signal }),
      }),
    ),
    { name: getServedFileName(url) },
  )

const openUrlBookArchive = async (
  url: string | URL,
  signal: AbortSignal,
): Promise<Archive> => {
  try {
    return await openZipBookArchiveWithRanges(String(url), signal)
  } catch {
    signal.throwIfAborted()

    // the server refuses range requests, the book is not a zip, or a request
    // failed: the whole book is downloaded, which reads it or names the error
    return openBookArchive(await fetchBookFile(url, signal))
  }
}

/**
 * A signal that aborts with `signal` until it is disconnected, then never
 * aborts. The requests of an open follow the caller's signal, and the reads
 * that come after the open carry it without being cancelled.
 */
const followSignalUntilDisconnected = (signal: AbortSignal | undefined) => {
  const controller = new AbortController()
  const abort = () => controller.abort(signal?.reason)

  if (signal?.aborted) abort()

  signal?.addEventListener(`abort`, abort)

  return {
    signal: controller.signal,
    disconnect: () => signal?.removeEventListener(`abort`, abort),
  }
}

const fetchBookManifest = async (
  streamer: Streamer,
  archive: Archive,
): Promise<Manifest> => {
  const manifestResponse = await streamer.fetchManifest()

  if (!manifestResponse.ok) {
    throw new Error(
      `openBook could not generate the manifest of ${archive.filename ?? `the book`}: ${await manifestResponse.text()}`,
    )
  }

  return manifestResponse.json()
}

/**
 * Opens a book in the page, with no server and no service worker: a url, or a
 * `File` or `Blob` that the page holds. It reads an EPUB, a CBZ or a zip of
 * images, and a text file: one typed `text/plain` or named `.txt`. The last
 * segment of a url's path names the book, and a `File` keeps its own name.
 *
 * A zip at a url is read with range requests: only its index and the files
 * that the reader reads are downloaded. A server that does not answer them
 * with `Accept-Ranges: bytes`, exposed to the page when it is on another
 * origin, gets the whole book downloaded once instead.
 *
 * A `Streamer` in the page generates the manifest and serves the resources
 * from the book's file. The book stays open until `close`, so it can serve one
 * reader after another, such as each reader that react-reader creates.
 */
export const openBook = async (
  book: string | URL | Blob,
  { signal }: OpenBookOptions = {},
): Promise<OpenedBook> => {
  const openRequests = followSignalUntilDisconnected(signal)

  try {
    const archive =
      book instanceof Blob
        ? await openBookArchive({
            file: book,
            name: book instanceof File ? book.name : undefined,
          })
        : await openUrlBookArchive(book, openRequests.signal)
    const streamer = new Streamer({
      getArchive: async () => archive,
      // the opened book owns the archive: its `close` closes it
      cleanArchiveAfter: Infinity,
    })

    try {
      const manifest = await fetchBookManifest(streamer, archive)

      openRequests.signal.throwIfAborted()

      return {
        manifest,
        getResource: (item) =>
          streamer.fetchResource({ resourcePath: item.href }),
        close: () => archive.close(),
      }
    } catch (error) {
      await archive.close()

      throw error
    }
  } finally {
    openRequests.disconnect()
  }
}
