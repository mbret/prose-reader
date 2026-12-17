import type { CreateReaderOptions } from "@prose-reader/core"
import { openBook } from "@prose-reader/streamer"
import { getScenarioResourceLoading } from "./utils/resourceLoading"

/**
 * The manifest of a book the test app serves, a file of `public/epubs` or a
 * book rewritten from one (see `server/serveBooks.ts`), and the `getResource`
 * its reader needs, for the resource loading the scenario's project asks for
 * (see `utils/resourceLoading.ts`). Pass both to the reader as they are.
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

  return openBook(`/epubs/${encodeURIComponent(bookName)}`)
}
