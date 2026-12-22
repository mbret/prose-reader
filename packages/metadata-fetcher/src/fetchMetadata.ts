import {
  DEFAULT_METADATA_MATCH_MIN_SCORE,
  scoreMetadataCandidate,
} from "./match/scoreMetadataCandidate.ts"
import { responseErrorStatus } from "./providers/responseError.ts"
import { Report } from "./report.ts"
import {
  type FailedMetadataProvider,
  FETCHED_METADATA_VERSION,
  type FetchedMetadata,
  type FetchedMetadataSource,
} from "./types/fetchedMetadata.ts"
import type { FetchMetadataInput } from "./types/fetchMetadataInput.ts"
import type { MetadataMatch } from "./types/match.ts"
import type { MetadataCandidate, MetadataProvider } from "./types/provider.ts"
import { omitUndefined } from "./utils/omitUndefined.ts"

export type FetchMetadataOptions = {
  /**
   * The catalogs to ask, queried concurrently. Their order is the tie-break
   * precedence: equally-scored matches rank in the order declared here.
   */
  readonly providers: ReadonlyArray<MetadataProvider>
  /**
   * Hard cap on the matches kept **per provider**, best first; also the
   * page-size hint each provider receives. Defaults to `5`.
   */
  readonly limit?: number
  /**
   * Score a match must reach to be `accepted`. Defaults to
   * {@link DEFAULT_METADATA_MATCH_MIN_SCORE}, `0.5`. Below it,
   * matches are still returned and ranked, for a consumer to offer as "did
   * you mean?".
   */
  readonly minScore?: number
  /**
   * Keep each provider's own record on `match.raw`. Defaults to `false`: it is
   * provenance most consumers don't need, and can dwarf what they persist.
   */
  readonly includeRaw?: boolean
  /**
   * How long each provider has to give its matches, as a whole number of
   * milliseconds. It covers the provider's whole work: its search, the full
   * record of its best match, and their retries. A provider that takes longer
   * is listed in `failedProviders` as `timedOut`, and the matches of the others
   * are kept. Leave it out for no limit.
   */
  readonly providerTimeoutMs?: number
  /** Cancels the whole fetch, which then rejects. */
  readonly signal?: AbortSignal
}

const DEFAULT_LIMIT = 5

type ScoredCandidate = {
  readonly candidate: MetadataCandidate
  readonly score: number
  readonly signals: MetadataMatch["signals"]
}

// `sort` is stable, so equally-scored candidates keep the order the provider
// ranked them in
const sortByScoreDescending = (
  scoredCandidates: ReadonlyArray<ScoredCandidate>,
): ScoredCandidate[] => [...scoredCandidates].sort((a, b) => b.score - a.score)

const toMatch = ({
  candidate,
  providerId,
  score,
  signals,
  accepted,
  includeRaw,
}: {
  candidate: MetadataCandidate
  providerId: string
  score: number
  signals: MetadataMatch["signals"]
  accepted: boolean
  includeRaw: boolean
}): MetadataMatch =>
  omitUndefined({
    providerId,
    score,
    signals,
    accepted,
    metadata: candidate.metadata,
    id: candidate.id,
    url: candidate.url,
    raw: includeRaw ? candidate.raw : undefined,
  })

/**
 * Rejects once the signal aborts even when the work goes on, since a custom
 * provider can ignore its signal.
 */
const settleUnlessAborted = <Value>(
  work: Promise<Value>,
  signal: AbortSignal,
): Promise<Value> =>
  new Promise((resolve, reject) => {
    const rejectWithAbortReason = () => reject(signal.reason)

    if (signal.aborted) rejectWithAbortReason()

    signal.addEventListener("abort", rejectWithAbortReason, { once: true })
    work
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", rejectWithAbortReason))
  })

/**
 * Asks every provider what it knows about a book, scores the answers against
 * what you gave it, and returns the ranked candidates with the evidence behind
 * each score. The input contains only fields understood for lookup and
 * matching; candidates retain archive-reader's rich `ResolvedMetadata`
 * vocabulary, including catalog-only covers, descriptions and subjects.
 *
 * ```ts
 * import { resolveArchive } from "@prose-reader/archive-reader"
 * import {
 *   createGoogleBooksProvider,
 *   createOpenLibraryProvider,
 *   createProjectGutenbergProvider,
 *   fetchMetadata,
 *   metadataInputFromResolvedArchive,
 * } from "@prose-reader/metadata-fetcher"
 *
 * const resolved = await resolveArchive(archive)
 * const fetched = await fetchMetadata(metadataInputFromResolvedArchive(resolved), {
 *   providers: [
 *     createProjectGutenbergProvider(),
 *     createGoogleBooksProvider({ apiKey: "your-api-key" }),
 *     createOpenLibraryProvider(),
 *   ],
 * })
 *
 * // what the best accepted candidate says, and why we believe it
 * const match = fetched.matches.find(({ accepted }) => accepted)
 * match?.metadata.cover?.uri
 * match?.signals // [{ field: "isbn", score: 1, … }, …]
 * ```
 *
 * A provider whose search returns summaries, such as Google Books, gives each
 * candidate a `fetchFullRecord`. The best match of that provider, when
 * accepted, is fetched in full and scored again, so the match a consumer
 * keeps carries every field the catalog has.
 *
 * Error policy mirrors `resolveArchive`: a provider that throws, or that
 * outlives `providerTimeoutMs`, never fails the fetch — it is logged through
 * the debug `Report` and listed in `failedProviders`. An abort is the
 * exception: cancelling through `signal` rejects, since the caller asked for
 * it.
 */
export const fetchMetadata = async (
  input: FetchMetadataInput,
  options: FetchMetadataOptions,
): Promise<FetchedMetadata> => {
  const limit = options.limit ?? DEFAULT_LIMIT
  const minScore = options.minScore ?? DEFAULT_METADATA_MATCH_MIN_SCORE
  const includeRaw = options.includeRaw === true
  // One timer for every provider, since they all start now. The `catch` below
  // must keep a reference to it: Node 22.12 garbage collects a timeout that
  // only `AbortSignal.any` refers to, and it then never aborts.
  const providersDeadline =
    options.providerTimeoutMs !== undefined
      ? AbortSignal.timeout(options.providerTimeoutMs)
      : undefined
  const providerSignal = AbortSignal.any(
    [options.signal, providersDeadline].filter(
      (signal) => signal !== undefined,
    ),
  )

  const scoreCandidate = (candidate: MetadataCandidate): ScoredCandidate => ({
    candidate,
    ...scoreMetadataCandidate(input, candidate.metadata),
  })

  const rankCandidatesWithBestMatchInFull = async (
    candidates: ReadonlyArray<MetadataCandidate>,
  ): Promise<ReadonlyArray<ScoredCandidate>> => {
    const [bestMatch, ...otherMatches] = sortByScoreDescending(
      candidates.map(scoreCandidate),
    )

    if (bestMatch === undefined) return []

    const isBestMatchAccepted = bestMatch.score >= minScore

    if (
      !isBestMatchAccepted ||
      bestMatch.candidate.fetchFullRecord === undefined
    ) {
      return [bestMatch, ...otherMatches]
    }

    const bestMatchInFull = await bestMatch.candidate.fetchFullRecord({
      signal: providerSignal,
    })

    return sortByScoreDescending([
      scoreCandidate(bestMatchInFull),
      ...otherMatches,
    ])
  }

  const searchAndRankCandidates = async (
    provider: MetadataProvider,
  ): Promise<ReadonlyArray<ScoredCandidate>> =>
    rankCandidatesWithBestMatchInFull(
      await provider.search(input, { limit, signal: providerSignal }),
    )

  const results = await Promise.all(
    options.providers.map(async (provider) => {
      try {
        const rankedCandidates = await settleUnlessAborted(
          searchAndRankCandidates(provider),
          providerSignal,
        )

        return { provider, rankedCandidates, failure: undefined }
      } catch (error) {
        // the caller pulled the plug: their cancellation, their rejection
        if (options.signal?.aborted === true) throw error

        // catalogs in the wild are flaky: a failing provider never fails the
        // fetch, it just doesn't contribute. The status, when the catalog
        // answered with one, is what tells a rate limit from an outage.
        Report.error(`fetchMetadata: provider "${provider.id}" failed`, error)

        const failure: FailedMetadataProvider =
          providersDeadline?.aborted === true
            ? { id: provider.id, timedOut: true }
            : omitUndefined({
                id: provider.id,
                status: responseErrorStatus(error),
              })

        return { provider, rankedCandidates: undefined, failure }
      }
    }),
  )

  const failedProviders: FailedMetadataProvider[] = results.flatMap((result) =>
    result.failure !== undefined ? [result.failure] : [],
  )

  const sources: Record<string, FetchedMetadataSource> = {}
  const matches: MetadataMatch[] = []

  for (const { provider, rankedCandidates } of results) {
    if (rankedCandidates === undefined) continue

    const providerMatches = rankedCandidates
      .slice(0, limit)
      .map(({ candidate, score, signals }) =>
        toMatch({
          candidate,
          providerId: provider.id,
          score,
          signals,
          accepted: score >= minScore,
          includeRaw,
        }),
      )

    // ids key `sources`, so a duplicate would silently drop a provider's
    // detail — the kind of thing that costs an hour to notice
    if (sources[provider.id] !== undefined) {
      Report.warn(
        `fetchMetadata: several providers share the id "${provider.id}"`,
      )
    }

    sources[provider.id] = {
      provider: { id: provider.id, name: provider.name },
      matches: providerMatches,
    }

    matches.push(...providerMatches)
  }

  // again stable: providers were walked in declaration order, so that order
  // breaks ties between equally convincing catalogs
  const rankedMatches = [...matches].sort((a, b) => b.score - a.score)

  return {
    version: FETCHED_METADATA_VERSION,
    matches: rankedMatches,
    sources,
    failedProviders,
  }
}
