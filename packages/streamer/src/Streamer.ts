import type { Archive } from "@prose-reader/archive-reader"
import type { Manifest } from "@prose-reader/shared"
import {
  catchError,
  defer,
  first,
  from,
  last,
  lastValueFrom,
  map,
  type Observable,
  of,
  switchMap,
} from "rxjs"
import { createArchiveLoader } from "./archiveLoader.ts"
import { ARCHIVE_ROOT_URL } from "./generators/manifest/createManifestResourceHref.ts"
import { generateManifestFromArchive } from "./generators/manifest/index.ts"
import { generateResourceFromArchive } from "./generators/resources/index.ts"
import type { StreamerHooks } from "./hooks.ts"
import { createRangeResponse } from "./utils/createRangeResponse.ts"

type OnError = (error: unknown) => Response
type OnManifestSuccess = (params: {
  manifest: Manifest
  archive: Archive
}) => Observable<Manifest> | Promise<Manifest>
type WithArchiveResponse = (
  archive: Archive,
) => Observable<Response> | Promise<Response>

/**
 * The key a call that names no archive is served under, so a streamer serving
 * a single book never has to make one up.
 */
const defaultArchiveKey = `prose-reader-default-archive`

const httpProtocolPattern = /^https?:\/\//

const decodeResourcePath = (resourcePath: string) => {
  try {
    return decodeURIComponent(resourcePath)
  } catch {
    return resourcePath
  }
}

const stripArchiveRootUrl = (resourcePath: string) =>
  resourcePath.startsWith(ARCHIVE_ROOT_URL)
    ? resourcePath.slice(ARCHIVE_ROOT_URL.length)
    : resourcePath

const normalizeResourcePath = (resourcePath: string) => {
  const resourcePathWithoutArchiveRootUrl = stripArchiveRootUrl(resourcePath)

  if (httpProtocolPattern.test(resourcePathWithoutArchiveRootUrl)) {
    return resourcePathWithoutArchiveRootUrl
  }

  return stripArchiveRootUrl(
    decodeResourcePath(resourcePathWithoutArchiveRootUrl),
  )
}

export class Streamer {
  protected archiveLoader: ReturnType<typeof createArchiveLoader>
  protected onError: OnError = (error) => {
    console.error(error)

    return new Response(String(error), { status: 500 })
  }
  protected hooks: StreamerHooks
  protected onManifestSuccess: OnManifestSuccess
  protected lastAccessedKey: string | undefined

  constructor({
    hooks,
    onError,
    onManifestSuccess,
    ...rest
  }: Parameters<typeof createArchiveLoader>[0] & {
    hooks?: StreamerHooks
    onError?: OnError
    onManifestSuccess?: OnManifestSuccess
  }) {
    this.archiveLoader = createArchiveLoader(rest)
    this.hooks = hooks ?? {}

    this.onManifestSuccess =
      onManifestSuccess ?? (({ manifest }) => Promise.resolve(manifest))
    this.onError = onError ?? this.onError
  }

  /**
   * Closes every loaded archive once nothing holds it: at once for one
   * nothing holds, on its release for one an `accessArchive` holds, unless it
   * is accessed again before.
   */
  public prune() {
    this.archiveLoader.purge()
  }

  /**
   * Emits the archive of `key`, loading it through `getArchive` on the first
   * access, and holds it open until you unsubscribe. An access to another key
   * than the last one prunes first.
   */
  public accessArchive(key = defaultArchiveKey): Observable<Archive> {
    return defer(() => {
      const isAnotherArchive =
        this.lastAccessedKey !== undefined && this.lastAccessedKey !== key

      if (isAnotherArchive) this.archiveLoader.purge()

      this.lastAccessedKey = key

      return this.archiveLoader.access(key)
    })
  }

  protected withArchiveResponse({
    key,
    getResponse,
  }: {
    key: string
    getResponse: WithArchiveResponse
  }) {
    const response$ = this.accessArchive(key).pipe(
      switchMap((archive) => from(getResponse(archive)).pipe(last())),
      first(),
      catchError((error) => {
        return of(this.onError(error))
      }),
    )

    return lastValueFrom(response$)
  }

  public fetchManifest({
    key = defaultArchiveKey,
    baseUrl,
  }: {
    key?: string
    baseUrl?: string
  } = {}) {
    return this.withArchiveResponse({
      key,
      getResponse: (archive) => {
        const manifest$ = from(
          generateManifestFromArchive(archive, {
            baseUrl,
            hooks: this.hooks.manifest,
          }),
        )

        return manifest$.pipe(
          switchMap((manifest) =>
            from(this.onManifestSuccess({ manifest, archive })),
          ),
          map(
            (manifest) =>
              new Response(JSON.stringify(manifest satisfies Manifest), {
                status: 200,
              }),
          ),
        )
      },
    })
  }

  public fetchResource({
    key = defaultArchiveKey,
    resourcePath,
    request,
  }: {
    key?: string
    resourcePath: string
    request?: Request
  }) {
    return this.withArchiveResponse({
      key,
      getResponse: (archive) => {
        /**
         * A manifest without a base url serves its resources under
         * `https://book.invalid/`, which the archive paths do not carry.
         */
        const cleanedResourcePath = normalizeResourcePath(resourcePath)

        /**
         * Reader hot path: one `generateResourceFromArchive` per request. For
         * EPUBs, `defaultHook` re-reads and re-parses the package OPF each time
         * (no `archiveOpf` threading yet). See `generateResourceFromArchive` JSDoc.
         */
        const resource$ = from(
          generateResourceFromArchive(archive, cleanedResourcePath, {
            hooks: this.hooks.resource,
          }),
        )

        return resource$.pipe(
          map((resource) =>
            createRangeResponse({
              body: resource.body ?? "",
              contentType: resource.params.contentType,
              rangeHeader: request?.headers.get("range"),
            }),
          ),
        )
      },
    })
  }
}
