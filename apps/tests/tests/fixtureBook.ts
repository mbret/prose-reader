import { createArchiveFromJszip } from "@prose-reader/archive-reader/archives/createArchiveFromJszip"
import { createArchiveFromMobi } from "@prose-reader/archive-reader/archives/createArchiveFromMobi"
import type { CreateReaderOptions } from "@prose-reader/core"
import { Streamer } from "@prose-reader/streamer"
import { loadAsync } from "jszip"
import { getScenarioResourceLoading } from "./utils/resourceLoading"

const fetchManifestOfStreamedBook = async (
  origin: string,
  bookName: string,
) => {
  const manifestResponse = await fetch(
    `${origin}/streamer/${encodeURIComponent(bookName)}/manifest`,
  )

  return await manifestResponse.json()
}

/**
 * The manifest of a book the test app streams from another origin than the
 * page's, whatever the resource loading of the scenario's project: the pages
 * are on `localhost`, and the server answers on `127.0.0.1` too.
 */
export const openFixtureBookOfOtherOrigin = async (
  bookName: string,
): Promise<Pick<CreateReaderOptions, "manifest">> => ({
  manifest: await fetchManifestOfStreamedBook(
    "http://127.0.0.1:3333",
    bookName,
  ),
})

/**
 * The manifest of a book the test app serves, a file of `public/epubs` (an
 * EPUB, a comic or a `.mobi` book) or a book rewritten from one (see
 * `server/serveBooks.ts`), and the `getResource` its reader needs, for the
 * resource loading the scenario's project asks for (see
 * `utils/resourceLoading.ts`). Pass both to the reader as they are.
 */
export const openFixtureBook = async (
  bookName: string,
): Promise<Pick<CreateReaderOptions, "manifest" | "getResource">> => {
  if (getScenarioResourceLoading() === "http") {
    return {
      manifest: await fetchManifestOfStreamedBook(
        window.location.origin,
        bookName,
      ),
    }
  }

  const streamer = new Streamer({
    getArchive: async () => {
      const bookResponse = await fetch(`/epubs/${encodeURIComponent(bookName)}`)
      const bookFile = await bookResponse.blob()

      return bookName.endsWith(".mobi")
        ? createArchiveFromMobi(bookFile, { name: bookName })
        : createArchiveFromJszip(await loadAsync(bookFile))
    },
  })
  const manifestResponse = await streamer.fetchManifest()

  return {
    manifest: await manifestResponse.json(),
    getResource: (item) => streamer.fetchResource({ resourcePath: item.href }),
  }
}
