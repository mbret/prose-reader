/**
 * The root a manifest without a base url serves its resources under: an origin
 * under `.invalid`, a top-level domain reserved never to resolve (RFC 6761),
 * since nothing fetches these urls. The archive path is the path of the url,
 * so every browser parses an href the same way and resolves a relative
 * reference against it. `file://OEBPS/chapter.xhtml` would read `OEBPS` as a
 * host, which Firefox drops.
 */
export const ARCHIVE_ROOT_URL = `https://book.invalid/`

const isHttpUrl = (value: string) => /^https?:\/\//.test(value)

const toServingRootUrl = (baseUrl: string) => {
  if (!baseUrl) return ARCHIVE_ROOT_URL

  return baseUrl.endsWith(`/`) ? baseUrl : `${baseUrl}/`
}

/**
 * The manifest href of a container href: a reference to a resource of the
 * archive, relative to its root and already escaped as a url, as a book
 * references it. A remote resource keeps its url. Every href of the spine, the
 * items and the table of contents of a generated manifest comes from here, so
 * a toc entry and the spine item it points to have the same href.
 */
export const toManifestHref = ({
  baseUrl,
  containerHref,
}: {
  baseUrl: string
  containerHref: string
}) =>
  isHttpUrl(containerHref)
    ? containerHref
    : `${toServingRootUrl(baseUrl)}${containerHref}`

// encodeURI leaves `#` and `?` untouched (reserved URI delimiters), but in
// a raw archive filename they are data and would otherwise be parsed as
// fragment/query by whatever fetches the href (a fragment never even reaches
// the streamer). Same escaping as the archive-reader toc containerHref.
const encodeResourcePath = (resourcePath: string) =>
  encodeURI(resourcePath).replace(/#/g, `%23`).replace(/\?/g, `%3F`)

/**
 * The manifest href of the archive record at `resourcePath`. A remote
 * resource's url is already escaped: it stays as given, so a signed query
 * keeps its escapes and the href still names the record.
 */
export const createManifestResourceHref = ({
  baseUrl = ``,
  resourcePath,
}: {
  baseUrl?: string
  resourcePath: string
}) =>
  toManifestHref({
    baseUrl,
    containerHref: isHttpUrl(resourcePath)
      ? resourcePath
      : encodeResourcePath(resourcePath),
  })
