import { identifierValue } from "@prose-reader/archive-reader"
import type { FetchMetadataInput } from "../../types/fetchMetadataInput.ts"
import type {
  MetadataCandidate,
  MetadataProvider,
  MetadataProviderContext,
} from "../../types/provider.ts"
import { isJsonRecord, readRecordArray } from "../../utils/json.ts"
import {
  catalogResponseError,
  discardResponse,
  retryCatalogRequest,
} from "../catalogRequest.ts"
import { GOOGLE_BOOKS_IDENTIFIER_SCHEME } from "./identifier.ts"
import { type GoogleBooksVolume, parseGoogleBooksVolume } from "./parse.ts"
import {
  googleBooksVolumeUrl,
  type ResolveGoogleBooksVolumeOptions,
  resolveGoogleBooksVolume,
} from "./resolve.ts"

const GOOGLE_BOOKS_MAX_RESULTS = 40
const GOOGLE_BOOKS_EXACT_OVERSAMPLE = 1
const GOOGLE_BOOKS_TITLE_OVERSAMPLE = 4

type GoogleBooksSearchOptions = {
  readonly apiKey: string
  readonly baseUrl: string
  readonly fetch: typeof globalThis.fetch
}

type GoogleBooksVolumeRecord = {
  readonly volume: GoogleBooksVolume
  readonly raw: unknown
}

type GoogleBooksRequestContext = Pick<MetadataProviderContext, "signal">

const QUERY_BREAKING_CHARACTERS = /["\\]+/g
const FIELD_OPERATOR_SEPARATOR = /:/g
const TERM_EXCLUSION_PREFIX = /(^|\s)-+/g
const REPEATED_WHITESPACE = /\s+/g

/**
 * Terms reach Google's field operators unquoted on purpose: `intitle:"…"`
 * demands the phrase verbatim, which a title carrying a volume marker, a
 * scanner tag or a translated subtitle never satisfies, and no query
 * relaxation follows to recover with — the lookup would report nothing for a
 * book Google holds. Loose ranking here, precision in the scorer.
 *
 * Unquoted, though, the term is parsed as query syntax rather than carried as
 * a literal, so anything Google would read as an instruction goes: a colon
 * would promote the rest of a scanner-derived title into another field
 * (`Dune inauthor:Asimov` searching authors), a leading hyphen would exclude
 * the word behind it (`BLAME! -Master Edition-` demanding books *without*
 * "Master"), and both mutations can return results, which also robs the
 * title-only fallback of its turn.
 */
const searchTerm = (value: string): string =>
  value
    .replace(QUERY_BREAKING_CHARACTERS, " ")
    .replace(FIELD_OPERATOR_SEPARATOR, " ")
    .replace(TERM_EXCLUSION_PREFIX, " ")
    .replace(REPEATED_WHITESPACE, " ")
    .trim()

const isSearchable = (term: string): boolean => term.length > 0

const titleSearchTerms = (
  input: FetchMetadataInput,
): { readonly title: string; readonly author?: string } | undefined => {
  const title = searchTerm(input.title ?? "")

  if (title.length === 0) return undefined

  const author = input.authors?.map(searchTerm).find(isSearchable)

  return {
    title,
    ...(author !== undefined ? { author } : {}),
  }
}

const parseVolumeRecord = (
  payload: unknown,
): GoogleBooksVolumeRecord | undefined => {
  const volume = parseGoogleBooksVolume(payload)

  return volume !== undefined ? { volume, raw: payload } : undefined
}

const parseVolumeRecords = (
  payload: unknown,
): ReadonlyArray<GoogleBooksVolumeRecord> => {
  if (!isJsonRecord(payload)) return []

  return readRecordArray(payload, "items").flatMap((raw) => {
    const record = parseVolumeRecord(raw)

    return record !== undefined ? [record] : []
  })
}

const toCandidate = (
  { volume, raw }: GoogleBooksVolumeRecord,
  resolveOptions: ResolveGoogleBooksVolumeOptions = {},
): MetadataCandidate => ({
  metadata: resolveGoogleBooksVolume(volume, resolveOptions),
  id: volume.id,
  url: googleBooksVolumeUrl(volume),
  raw,
})

/**
 * Creates the Google Books lookup pipeline. Lookup order is an exact volume
 * identifier, ISBN, then title plus first author with a title-only fallback.
 * A title search asks for several pages worth of `limit` because Google ranks
 * it, not the matcher: the edition the caller described can sit below the ones
 * Google finds most popular, and `fetchMetadata` trims to `limit` after scoring.
 */
export const createGoogleBooksSearch = (
  options: GoogleBooksSearchOptions,
): MetadataProvider["search"] => {
  const volumesUrl = `${options.baseUrl.replace(/\/+$/, "")}/volumes`

  const request = async (
    url: URL,
    context: GoogleBooksRequestContext,
    notFoundIsEmpty = false,
  ): Promise<Response | undefined> => {
    url.searchParams.set("key", options.apiKey)

    return retryCatalogRequest(async () => {
      const response = await options.fetch(url.toString(), {
        signal: context.signal,
        headers: { Accept: "application/json" },
      })

      if (notFoundIsEmpty && response.status === 404) {
        await discardResponse(response)

        return undefined
      }

      if (!response.ok) {
        throw await catalogResponseError(
          response,
          `Google Books lookup failed with status ${response.status}`,
        )
      }

      return response
    }, context.signal)
  }

  /**
   * A volume's own record, the only one Google gives a novel's series in,
   * and only with `includeNonComicsSeries`. It also links the larger covers.
   */
  const findByVolumeId = async (
    id: string,
    context: GoogleBooksRequestContext,
  ): Promise<GoogleBooksVolumeRecord | undefined> => {
    const url = new URL(`${volumesUrl}/${encodeURIComponent(id)}`)

    url.searchParams.set("includeNonComicsSeries", "true")

    const response = await request(url, context, true)

    if (response === undefined) return undefined

    const record = parseVolumeRecord(await response.json())

    if (record?.volume.id !== id) {
      throw new Error(
        `Google Books response did not contain the requested volume ${id}`,
      )
    }

    return record
  }

  const searchVolumes = async (
    query: string,
    context: MetadataProviderContext,
    oversample: number,
  ): Promise<ReadonlyArray<GoogleBooksVolumeRecord>> => {
    const pageSize = Math.min(
      Math.ceil(context.limit * oversample),
      GOOGLE_BOOKS_MAX_RESULTS,
    )

    if (pageSize <= 0) return []

    const url = new URL(volumesUrl)

    url.searchParams.set("q", query)
    url.searchParams.set("maxResults", String(pageSize))
    url.searchParams.set("orderBy", "relevance")
    url.searchParams.set("printType", "books")

    const response = await request(url, context)

    return response !== undefined
      ? parseVolumeRecords(await response.json())
      : []
  }

  /**
   * A search result is a summary: it never states a novel's series, and links
   * only the small covers. `fetchMetadata` fetches the full record of the
   * best match with `fetchFullRecord`.
   */
  const toSummaryCandidates = (
    records: ReadonlyArray<GoogleBooksVolumeRecord>,
    resolveOptions: ResolveGoogleBooksVolumeOptions = {},
  ): ReadonlyArray<MetadataCandidate> =>
    records.map((record) => {
      const summaryCandidate = toCandidate(record, resolveOptions)
      const volumeId = record.volume.id

      if (volumeId === undefined) return summaryCandidate

      return {
        ...summaryCandidate,
        fetchFullRecord: async (context) => {
          const fullRecord = await findByVolumeId(volumeId, context)

          return fullRecord !== undefined
            ? toCandidate(fullRecord, resolveOptions)
            : summaryCandidate
        },
      }
    })

  return async (input, context) => {
    const volumeId = identifierValue(
      input.identifiers,
      GOOGLE_BOOKS_IDENTIFIER_SCHEME,
    )

    if (volumeId !== undefined) {
      const record = await findByVolumeId(volumeId, context)

      if (record !== undefined) return [toCandidate(record)]
    }

    const isbn = identifierValue(input.identifiers, "ISBN")

    if (isbn !== undefined) {
      const volumes = await searchVolumes(
        `isbn:${isbn}`,
        context,
        GOOGLE_BOOKS_EXACT_OVERSAMPLE,
      )

      if (volumes.length > 0) {
        return toSummaryCandidates(volumes, { matchedIsbn: isbn })
      }
    }

    const terms = titleSearchTerms(input)

    if (terms === undefined) return []

    const titleQuery = `intitle:${terms.title}`
    const preciseQuery =
      terms.author !== undefined
        ? `${titleQuery} inauthor:${terms.author}`
        : titleQuery
    const volumes = await searchVolumes(
      preciseQuery,
      context,
      GOOGLE_BOOKS_TITLE_OVERSAMPLE,
    )

    if (volumes.length > 0 || terms.author === undefined) {
      return toSummaryCandidates(volumes)
    }

    return toSummaryCandidates(
      await searchVolumes(titleQuery, context, GOOGLE_BOOKS_TITLE_OVERSAMPLE),
    )
  }
}
