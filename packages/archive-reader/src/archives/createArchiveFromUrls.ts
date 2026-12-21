import {
  createXmlSafeIdFactory,
  detectMimeTypeFromUrl,
  getUriBasename,
} from "@prose-reader/shared"
import { createArchive } from "./createArchive.ts"
import { blobFileAccessors } from "./fileAccessors.ts"
import type { Archive } from "./types.ts"

/**
 * @important
 * Make sure the urls are on the same origin or the cors header is set otherwise
 * the resource cannot be consumed as it is on the web.
 *
 * A list of urls is no file, so it has no media type of its own: declare the
 * type of book it stands for as `encodingFormat`, such as a comic's
 * (`application/vnd.comicbook+zip`).
 */
export const createArchiveFromUrls = async (
  urls: string[],
  options: { useRenditionFlow?: boolean; encodingFormat?: string } = {},
): Promise<Archive> => {
  const createSafeId = createXmlSafeIdFactory()
  const resources = urls.map((url) => ({
    id: createSafeId(url),
    url,
    mediaType: detectMimeTypeFromUrl(url),
  }))
  const filesFromUrl: Archive[`records`] = resources.map(
    ({ url, mediaType }) => ({
      dir: false,
      basename: getUriBasename(url),
      encodingFormat: mediaType,
      uri: url,
      size: 0,
      ...blobFileAccessors(async () => {
        const response = await fetch(url)

        return response.blob()
      }),
    }),
  )

  return createArchive({
    encodingFormat: options.encodingFormat,
    records: filesFromUrl,
    structure: {
      readingOrder: resources.map(({ id, url }) => ({ uri: url, id })),
      renditionLayout: options.useRenditionFlow
        ? `reflowable`
        : `pre-paginated`,
      renditionFlow: options.useRenditionFlow
        ? `scrolled-continuous`
        : undefined,
      // a url reads as folders, which are no chapters of the book
      toc: [],
    },
    close: () => Promise.resolve(),
  })
}
