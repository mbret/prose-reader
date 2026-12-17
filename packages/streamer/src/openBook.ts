import {
  type Archive,
  createArchiveFromZip,
} from "@prose-reader/archive-reader"
import type { Manifest } from "@prose-reader/shared"
import { from, type Observable } from "rxjs"
import { generateManifestFromArchive } from "./generators/manifest/index.ts"
import type { StreamerHooks } from "./hooks.ts"
import { Streamer } from "./Streamer.ts"

/**
 * What a reader needs to read a book that its own page serves. Pass it to
 * `createReader` as it is, or spread it into the reader's options.
 */
export type OpenedBook = {
  manifest: Manifest
  /**
   * Serves each resource of the book from its archive, as the streamer
   * serves it over HTTP: a resource it cannot serve is a `500` response.
   */
  getResource: (item: Manifest["items"][number]) => Observable<Response>
}

/** The last segment of the url's path: the name the server gives the file. */
const getServedFilename = (url: string) => {
  try {
    const { pathname } = new URL(url, globalThis.location?.href)

    return (
      decodeURIComponent(pathname.slice(pathname.lastIndexOf(`/`) + 1)) ||
      undefined
    )
  } catch {
    return undefined
  }
}

const fetchZipArchive = async (url: string | URL) => {
  const response = await fetch(url)

  if (!response.ok) {
    throw new Error(
      `Fetching ${url} failed with the status ${response.status}.`,
    )
  }

  return createArchiveFromZip(await response.blob(), {
    name: getServedFilename(response.url || String(url)),
  })
}

/**
 * Opens a book for a reader in this page, with no server and no service
 * worker: the page reads the archive, generates the manifest and serves the
 * resources.
 *
 * - A url or a `Blob`, such as a `File` the user picked, is a zip: an EPUB, a
 *   CBZ or a zip of images, read by `createArchiveFromZip`. A url is fetched,
 *   and the last segment of the response's url, after redirects, names the
 *   book.
 * - An `Archive` is any other format, or a zip you name or sort yourself:
 *   create it with a `createArchiveFrom*` creator. You keep it, so close it
 *   once you destroy the reader.
 */
export const openBook = async (
  book: string | URL | Blob | Archive,
  { hooks }: { hooks?: StreamerHooks } = {},
): Promise<OpenedBook> => {
  const archive =
    book instanceof Blob
      ? await createArchiveFromZip(book)
      : typeof book === `string` || book instanceof URL
        ? await fetchZipArchive(book)
        : book
  const manifest = await generateManifestFromArchive(archive, {
    hooks: hooks?.manifest,
  })
  // Never closes the archive: a zip it reads holds nothing to release, and
  // the caller keeps any archive it gives.
  const streamer = new Streamer({
    getArchive: async () => archive,
    cleanArchiveAfter: Infinity,
    hooks,
  })

  return {
    manifest,
    getResource: (item) =>
      from(streamer.fetchResource({ resourcePath: item.href })),
  }
}
