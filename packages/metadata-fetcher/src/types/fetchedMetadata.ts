import type { MetadataMatch } from "./match.ts"

/**
 * The schema version {@link FetchedMetadata.version} carries. Bumped only when
 * the shape or meaning of existing fields changes incompatibly, including the
 * shape of a {@link MetadataMatch}.
 *
 * Exported for consumers that persist part of the entity, such as a single
 * match, without the `FetchedMetadata` around it, or that build the shape
 * themselves without calling `fetchMetadata` — scoring stored records with
 * `scoreMetadataCandidate`, for instance.
 */
export const FETCHED_METADATA_VERSION = 5

/**
 * What one provider had to say: every candidate, with the provider identity
 * needed to present or revisit those results independently.
 */
export type FetchedMetadataSource = {
  readonly provider: {
    readonly id: string
    readonly name: string
  }
  /**
   * Every candidate the provider returned, scored, ranked best-first and
   * capped to `limit` — rejected ones included, since "found three books, none
   * convincing" is an answer rather than an absence.
   */
  readonly matches: ReadonlyArray<MetadataMatch>
}

/**
 * Per-provider detail, keyed by {@link MetadataProvider.id}. Open-ended:
 * unlike the closed set of archive sources, the keys are whatever providers
 * you passed.
 */
export type FetchedMetadataSources = Readonly<
  Record<string, FetchedMetadataSource>
>

export type FailedMetadataProvider = {
  readonly id: string
  /**
   * Set when the failure was a response rather than a timeout, a network
   * error, a malformed payload or a bug — the difference between "rate
   * limited, ask again later" (`429`), "the catalog is down" (`5xx`) and "we
   * asked wrong" (`4xx`), which a bare "it failed" cannot express.
   *
   * Providers report it by throwing `MetadataProviderResponseError`, or any
   * error carrying a numeric `status`.
   */
  readonly status?: number
  /**
   * Set when the provider was still working after `providerTimeoutMs`. The
   * entry then has no `status`, even if the provider was waiting to retry a
   * failed response.
   */
  readonly timedOut?: true
}

/**
 * What remote catalogs found for a book, kept as ranked alternatives rather
 * than consolidated into a potentially synthetic record. The entity is plain
 * JSON: structured-clone-able, persistable and cacheable.
 */
export type FetchedMetadata = {
  /**
   * Schema version, for consumers persisting the entity: always
   * {@link FETCHED_METADATA_VERSION}.
   */
  readonly version: number
  /**
   * Every match across every provider, ranked best-first — the list a "did you
   * mean?" picker renders. Ties keep the order the providers were declared in,
   * so that order doubles as your tie-break precedence.
   */
  readonly matches: ReadonlyArray<MetadataMatch>
  readonly sources: FetchedMetadataSources
  /**
   * Providers that threw or outlived `providerTimeoutMs`, each with what is
   * known of the reason. Always present, and the only trace a swallowed failure
   * leaves — a consumer refusing to cache a partial answer needs it.
   *
   * ```ts
   * const input = metadataInputFromResolvedArchive(resolved)
   * const fetched = await fetchMetadata(input, { providers })
   *
   * // don't persist "we found nothing" when we simply couldn't ask
   * if (fetched.failedProviders.length === 0) cache.set(bookId, fetched)
   *
   * // rate limited rather than broken: worth asking again, later
   * const throttled = fetched.failedProviders.filter(({ status }) => status === 429)
   * ```
   */
  readonly failedProviders: ReadonlyArray<FailedMetadataProvider>
}
