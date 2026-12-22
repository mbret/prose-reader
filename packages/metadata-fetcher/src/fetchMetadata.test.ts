import { mainTitle } from "@prose-reader/archive-reader"
import { describe, expect, it, vi } from "vitest"
import { fetchMetadata } from "./fetchMetadata.ts"
import { DEFAULT_METADATA_MATCH_MIN_SCORE } from "./match/scoreMetadataCandidate.ts"
import { createOpenLibraryProvider } from "./providers/openLibrary/createOpenLibraryProvider.ts"
import { MetadataProviderResponseError } from "./providers/responseError.ts"
import { FETCHED_METADATA_VERSION } from "./types/fetchedMetadata.ts"
import type { FetchMetadataInput } from "./types/fetchMetadataInput.ts"
import type { MetadataCandidate, MetadataProvider } from "./types/provider.ts"

const providerReturning = (
  id: string,
  candidates: ReadonlyArray<MetadataCandidate>,
): MetadataProvider => ({
  id,
  name: `${id} catalog`,
  search: () => Promise.resolve(candidates),
})

const failingProvider = (id: string, error = new Error("boom")) => ({
  id,
  name: `${id} catalog`,
  search: () => Promise.reject(error),
})

const hungProviderIgnoringItsSignal = (id: string) => ({
  id,
  name: `${id} catalog`,
  search: vi.fn<MetadataProvider["search"]>(() => new Promise(() => {})),
})

const book: FetchMetadataInput = {
  title: "Dune",
  authors: ["Frank Herbert"],
}

describe("fetchMetadata", () => {
  it("accepts the compact lookup input", async () => {
    const providers = [
      providerReturning("a", [
        {
          metadata: {
            titles: [{ value: "Dune" }],
            publication: { edition: { publisher: "Ace" } },
          },
        },
      ]),
    ]
    const fetched = await fetchMetadata(book, { providers })

    expect(fetched.matches[0]?.metadata).toEqual({
      titles: [{ value: "Dune" }],
      publication: { edition: { publisher: "Ace" } },
    })
  })

  it("hands every provider the metadata itself, verbatim", async () => {
    const search = vi.fn().mockResolvedValue([])

    await fetchMetadata(book, {
      providers: [{ id: "a", name: "A", search }],
      limit: 3,
    })

    expect(search).toHaveBeenCalledWith(
      book,
      expect.objectContaining({ limit: 3 }),
    )
  })

  it("ranks matches across providers, best first", async () => {
    const fetched = await fetchMetadata(book, {
      providers: [
        providerReturning("weak", [
          { metadata: { titles: [{ value: "Duna" }] } },
        ]),
        providerReturning("strong", [
          { metadata: { titles: [{ value: "Dune" }] } },
        ]),
      ],
    })

    expect(fetched.matches.map((match) => match.providerId)).toEqual([
      "strong",
      "weak",
    ])
    expect(fetched.matches[0]?.score).toBe(1)
  })

  it("breaks ties in the order the providers were declared", async () => {
    const fetched = await fetchMetadata(book, {
      providers: [
        providerReturning("first", [
          { metadata: { titles: [{ value: "Dune" }] } },
        ]),
        providerReturning("second", [
          { metadata: { titles: [{ value: "Dune" }] } },
        ]),
      ],
    })

    expect(fetched.matches.map((match) => match.providerId)).toEqual([
      "first",
      "second",
    ])
  })

  it("marks matches on either side of the acceptance threshold", async () => {
    const fetched = await fetchMetadata(book, {
      providers: [
        providerReturning("weak", [
          {
            metadata: {
              titles: [{ value: "Something Else" }],
              publication: { edition: { publisher: "Wrong" } },
            },
          },
        ]),
        providerReturning("strong", [
          { metadata: { titles: [{ value: "Dune" }], numberOfPages: 412 } },
        ]),
      ],
    })

    expect(
      fetched.matches.map(({ providerId, accepted }) => ({
        providerId,
        accepted,
      })),
    ).toEqual([
      { providerId: "strong", accepted: true },
      { providerId: "weak", accepted: false },
    ])
  })

  it("keeps the rejected matches, ranked, for manual confirmation", async () => {
    const fetched = await fetchMetadata(book, {
      providers: [
        providerReturning("a", [
          { metadata: { titles: [{ value: "Neuromancer" }] } },
        ]),
      ],
    })

    expect(fetched.matches).toHaveLength(1)
    expect(fetched.matches[0]?.accepted).toBe(false)
    expect(fetched.sources.a?.matches[0]?.signals).toContainEqual(
      expect.objectContaining({ field: "title" }),
    )
  })

  it("honors minScore", async () => {
    const providers = [
      providerReturning("a", [
        { metadata: { titles: [{ value: "Dune Messiah" }] } },
      ]),
    ]

    expect(
      (await fetchMetadata(book, { providers, minScore: 1 })).matches[0]
        ?.accepted,
    ).toBe(false)
    expect(
      (await fetchMetadata(book, { providers, minScore: 0.1 })).matches[0]
        ?.accepted,
    ).toBe(true)
  })

  it("accepts by DEFAULT_METADATA_MATCH_MIN_SCORE when given no minScore", async () => {
    const providers = [
      providerReturning("a", [
        { metadata: { titles: [{ value: "Dune" }] } },
        { metadata: { titles: [{ value: "Dune Messiah" }] } },
        { metadata: { titles: [{ value: "Neuromancer" }] } },
      ]),
    ]

    const { matches } = await fetchMetadata(book, { providers })

    expect(matches.map(({ accepted }) => accepted)).toEqual([
      true,
      false,
      false,
    ])
    for (const match of matches) {
      expect(match.accepted).toBe(
        match.score >= DEFAULT_METADATA_MATCH_MIN_SCORE,
      )
    }
  })

  it("caps the matches a provider contributes, best first", async () => {
    const fetched = await fetchMetadata(book, {
      providers: [
        providerReturning("a", [
          { metadata: { titles: [{ value: "Neuromancer" }] } },
          { metadata: { titles: [{ value: "Dune" }] } },
          { metadata: { titles: [{ value: "Duna" }] } },
        ]),
      ],
      limit: 2,
    })

    expect(
      fetched.sources.a?.matches.map((match) => mainTitle(match.metadata)),
    ).toEqual(["Dune", "Duna"])
  })

  it("fetches a provider's best accepted match in full and scores the full record", async () => {
    const controller = new AbortController()
    const fetchFullRecord = vi.fn<
      NonNullable<MetadataCandidate["fetchFullRecord"]>
    >(() =>
      Promise.resolve({
        id: "dune",
        metadata: {
          titles: [{ value: "Dune" }],
          belongsTo: { series: [{ name: "Dune", position: 1 }] },
        },
      }),
    )
    const fetched = await fetchMetadata(book, {
      providers: [
        providerReturning("a", [
          {
            id: "dune",
            metadata: { titles: [{ value: "Dune" }] },
            fetchFullRecord,
          },
        ]),
      ],
      signal: controller.signal,
    })

    expect(fetchFullRecord).toHaveBeenCalledOnce()

    const fullRecordSignal = fetchFullRecord.mock.calls[0]?.[0].signal

    expect(fullRecordSignal?.aborted).toBe(false)
    controller.abort()
    expect(fullRecordSignal?.aborted).toBe(true)
    expect(fetched.matches).toEqual([
      expect.objectContaining({
        id: "dune",
        accepted: true,
        metadata: {
          titles: [{ value: "Dune" }],
          belongsTo: { series: [{ name: "Dune", position: 1 }] },
        },
      }),
    ])
    expect(fetched.matches[0]).not.toHaveProperty("fetchFullRecord")
  })

  it("fetches in full neither a rejected best match nor the matches behind the best", async () => {
    const fetchRejectedInFull =
      vi.fn<NonNullable<MetadataCandidate["fetchFullRecord"]>>()
    const fetchSecondInFull =
      vi.fn<NonNullable<MetadataCandidate["fetchFullRecord"]>>()
    const fetchBestInFull = vi.fn<
      NonNullable<MetadataCandidate["fetchFullRecord"]>
    >(() => Promise.resolve({ metadata: { titles: [{ value: "Dune" }] } }))

    await fetchMetadata(book, {
      providers: [
        providerReturning("rejected", [
          {
            metadata: { titles: [{ value: "Neuromancer" }] },
            fetchFullRecord: fetchRejectedInFull,
          },
        ]),
        providerReturning("accepted", [
          {
            metadata: { titles: [{ value: "Dune: A Novel" }] },
            fetchFullRecord: fetchSecondInFull,
          },
          {
            metadata: { titles: [{ value: "Dune" }] },
            fetchFullRecord: fetchBestInFull,
          },
        ]),
      ],
    })

    expect(fetchRejectedInFull).not.toHaveBeenCalled()
    expect(fetchSecondInFull).not.toHaveBeenCalled()
    expect(fetchBestInFull).toHaveBeenCalledOnce()
  })

  it("ranks the full record again among the provider's other matches", async () => {
    const fetched = await fetchMetadata(book, {
      providers: [
        providerReturning("a", [
          {
            id: "summary-matches-better",
            metadata: { titles: [{ value: "Dune" }] },
            fetchFullRecord: () =>
              Promise.resolve({
                id: "summary-matches-better",
                metadata: {
                  titles: [{ value: "Dune" }],
                  contributors: [{ name: "Brian Herbert", roles: ["author"] }],
                },
              }),
          },
          {
            id: "runner-up",
            metadata: {
              titles: [{ value: "Dune" }],
              contributors: [{ name: "Frank Herbert", roles: ["author"] }],
            },
          },
        ]),
      ],
    })

    expect(fetched.matches.map((match) => match.id)).toEqual([
      "runner-up",
      "summary-matches-better",
    ])
  })

  it("lists a provider whose full record fetch fails, without its matches", async () => {
    const fetched = await fetchMetadata(book, {
      providers: [
        providerReturning("a", [
          {
            metadata: { titles: [{ value: "Dune" }] },
            fetchFullRecord: () =>
              Promise.reject(new MetadataProviderResponseError(429)),
          },
        ]),
      ],
    })

    expect(fetched.matches).toEqual([])
    expect(fetched.sources).toEqual({})
    expect(fetched.failedProviders).toEqual([{ id: "a", status: 429 }])
  })

  it("reports the identity of every provider that answered", async () => {
    const fetched = await fetchMetadata(book, {
      providers: [providerReturning("a", [])],
    })

    expect(fetched.sources).toEqual({
      a: { provider: { id: "a", name: "a catalog" }, matches: [] },
    })
  })

  it("reports the status when a catalog answered with one", async () => {
    const rateLimited: MetadataProvider = {
      id: "throttled",
      name: "Throttled Catalog",
      search: () =>
        Promise.reject(new MetadataProviderResponseError(429, "slow down")),
    }
    // another HTTP client's error, carrying the status structurally
    const foreign: MetadataProvider = {
      id: "foreign",
      name: "Foreign Client",
      search: () =>
        Promise.reject(
          Object.assign(new Error("Service Unavailable"), { status: 503 }),
        ),
    }

    const fetched = await fetchMetadata(book, {
      providers: [rateLimited, foreign, failingProvider("network")],
    })

    expect(fetched.failedProviders).toEqual([
      { id: "throttled", status: 429 },
      { id: "foreign", status: 503 },
      { id: "network" },
    ])
  })

  it("survives a failing provider and lists it", async () => {
    const fetched = await fetchMetadata(book, {
      providers: [
        failingProvider("down"),
        providerReturning("up", [
          { metadata: { titles: [{ value: "Dune" }] } },
        ]),
      ],
    })

    expect(fetched.failedProviders).toEqual([{ id: "down" }])
    expect(fetched.sources).not.toHaveProperty("down")
    expect(fetched.matches[0]?.metadata).toEqual({
      titles: [{ value: "Dune" }],
    })
  })

  it("rejects when the caller has already aborted", async () => {
    await expect(
      fetchMetadata(book, {
        providers: [hungProviderIgnoringItsSignal("a")],
        signal: AbortSignal.abort(new Error("cancelled by the caller")),
      }),
    ).rejects.toThrow("cancelled by the caller")
  })

  it("fails only the provider that outlives its deadline, even one that ignores its signal", async () => {
    const hungProvider = hungProviderIgnoringItsSignal("hung")

    const fetched = await fetchMetadata(book, {
      providers: [
        hungProvider,
        failingProvider("throttled", new MetadataProviderResponseError(429)),
        providerReturning("up", [
          { metadata: { titles: [{ value: "Dune" }] } },
        ]),
      ],
      providerTimeoutMs: 20,
    })

    expect(fetched.failedProviders).toEqual([
      { id: "hung", timedOut: true },
      { id: "throttled", status: 429 },
    ])
    expect(fetched.matches.map(({ providerId }) => providerId)).toEqual(["up"])
    expect(hungProvider.search.mock.calls[0]?.[1].signal?.aborted).toBe(true)
  })

  it("counts the retries of a request in the provider's deadline", async () => {
    const fetchUnavailable = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response(null, { status: 503 })),
    )

    const fetched = await fetchMetadata(book, {
      providers: [createOpenLibraryProvider({ fetch: fetchUnavailable })],
      providerTimeoutMs: 20,
    })

    expect(fetched.failedProviders).toEqual([
      { id: "openLibrary", timedOut: true },
    ])
    expect(fetchUnavailable).toHaveBeenCalledOnce()
  })

  it("counts the full record of the best match in the provider's deadline", async () => {
    const fetchFullRecord = vi.fn<
      NonNullable<MetadataCandidate["fetchFullRecord"]>
    >(() => new Promise(() => {}))
    const fetched = await fetchMetadata(book, {
      providers: [
        providerReturning("a", [
          {
            metadata: { titles: [{ value: "Dune" }] },
            fetchFullRecord,
          },
        ]),
      ],
      providerTimeoutMs: 20,
    })

    expect(fetched.failedProviders).toEqual([{ id: "a", timedOut: true }])
    expect(fetched.matches).toEqual([])
    expect(fetchFullRecord.mock.calls[0]?.[0].signal?.aborted).toBe(true)
  })

  it("rejects when the caller aborts before the providers' deadline", async () => {
    const controller = new AbortController()
    const hungProvider = hungProviderIgnoringItsSignal("a")
    const fetching = fetchMetadata(book, {
      providers: [hungProvider],
      providerTimeoutMs: 60_000,
      signal: controller.signal,
    })

    controller.abort(new Error("cancelled by the caller"))

    await expect(fetching).rejects.toThrow("cancelled by the caller")
    expect(hungProvider.search.mock.calls[0]?.[1].signal?.aborted).toBe(true)
  })

  it("keeps the provider payload only when asked", async () => {
    const providers = [
      providerReturning("a", [
        { metadata: { titles: [{ value: "Dune" }] }, raw: { id: 1 } },
      ]),
    ]

    expect(
      (await fetchMetadata(book, { providers })).matches[0],
    ).not.toHaveProperty("raw")
    expect(
      (await fetchMetadata(book, { providers, includeRaw: true })).matches[0]
        ?.raw,
    ).toEqual({ id: 1 })
  })

  it("returns an empty, versioned entity when no provider is passed", async () => {
    expect(await fetchMetadata(book, { providers: [] })).toEqual({
      version: FETCHED_METADATA_VERSION,
      matches: [],
      sources: {},
      failedProviders: [],
    })
  })
})
