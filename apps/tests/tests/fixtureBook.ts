import { createArchiveFromJszip } from "@prose-reader/archive-reader/archives/createArchiveFromJszip"
import { createArchiveFromMobi } from "@prose-reader/archive-reader/archives/createArchiveFromMobi"
import type { CreateReaderOptions } from "@prose-reader/core"
import { Streamer } from "@prose-reader/streamer"
import { loadAsync } from "jszip"
import { getScenarioResourceLoading } from "./utils/resourceLoading"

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
    const manifestResponse = await fetch(
      `/streamer/${encodeURIComponent(bookName)}/manifest`,
    )

    return { manifest: await manifestResponse.json() }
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
