import {
  type Archive,
  blobFileAccessors,
  createArchive,
} from "@prose-reader/archive-reader"
import { of } from "rxjs"
import { describe, expect, it, vi } from "vitest"
import { Streamer } from "./index.ts"

const createArchiveWithOnePage = ({
  body,
  close = () => Promise.resolve(),
}: {
  body: string
  close?: () => Promise<void>
}) =>
  createArchive({
    close,
    filename: "",
    records: [
      {
        ...blobFileAccessors(() =>
          Promise.resolve(new Blob([body], { type: "image/jpeg" })),
        ),
        basename: "page.jpg",
        dir: false,
        encodingFormat: "image/jpeg",
        size: body.length,
        uri: "page.jpg",
      },
    ],
  })

describe("Given a streamer serving a single book", () => {
  it("should serve the manifest and its resources without a key", async () => {
    const getArchive = vi.fn(async () =>
      createArchiveWithOnePage({ body: "page-body" }),
    )
    const streamer = new Streamer({ cleanArchiveAfter: Infinity, getArchive })

    const manifestResponse = await streamer.fetchManifest()
    const manifest = await manifestResponse.json()
    const resourceResponse = await streamer.fetchResource({
      resourcePath: manifest.spineItems[0].href,
    })

    expect(manifestResponse.status).toBe(200)
    expect(await resourceResponse.text()).toBe("page-body")
    expect(getArchive).toHaveBeenCalledTimes(1)
  })

  it("should close that book once a book is asked for by its key", async () => {
    const closeBookWithoutKey = vi.fn(() => Promise.resolve())
    const bookWithoutKey = createArchiveWithOnePage({
      body: "book without key",
      close: closeBookWithoutKey,
    })
    const bookWithKey = createArchiveWithOnePage({ body: "book with key" })
    const streamer = new Streamer({
      cleanArchiveAfter: Infinity,
      getArchive: async (key) =>
        key === "book-with-key" ? bookWithKey : bookWithoutKey,
    })

    await streamer.fetchResource({ resourcePath: "page.jpg" })
    await streamer.fetchManifest({ key: "book-with-key" })

    expect(closeBookWithoutKey).toHaveBeenCalledTimes(1)
  })
})

describe("Given an archive held through accessArchive", () => {
  it("should keep it open through a prune until the subscription ends", async () => {
    const closeBook = vi.fn(() => Promise.resolve())
    const streamer = new Streamer({
      cleanArchiveAfter: Infinity,
      getArchive: async () =>
        createArchiveWithOnePage({ body: "page", close: closeBook }),
    })
    const archive = Promise.withResolvers<Archive>()

    const hold = streamer.accessArchive("book").subscribe(archive.resolve)

    await archive.promise
    streamer.prune()

    expect(closeBook).not.toHaveBeenCalled()

    hold.unsubscribe()

    expect(closeBook).toHaveBeenCalledOnce()
  })
})

/**
 * A streamer whose archives load when the test says, and the keys of the
 * archives that are open.
 */
const createStreamerWithArchivesLoadedByTheTest = () => {
  const openArchiveKeys = new Set<string>()
  const archiveLoads = new Map<string, PromiseWithResolvers<Archive>>()
  const streamer = new Streamer({
    cleanArchiveAfter: Infinity,
    getArchive: (key) => {
      const archiveLoad = Promise.withResolvers<Archive>()

      archiveLoads.set(key, archiveLoad)

      return archiveLoad.promise
    },
  })

  const finishLoadingArchive = async (key: string) => {
    const archiveLoad = archiveLoads.get(key)

    openArchiveKeys.add(key)
    archiveLoad?.resolve(
      createArchiveWithOnePage({
        body: key,
        close: async () => {
          openArchiveKeys.delete(key)
        },
      }),
    )

    await archiveLoad?.promise
  }

  return { streamer, openArchiveKeys, finishLoadingArchive }
}

describe("Given another book is asked for", () => {
  it("should close the previous one as soon as it has loaded when it was still loading", async () => {
    const { streamer, openArchiveKeys, finishLoadingArchive } =
      createStreamerWithArchivesLoadedByTheTest()

    streamer.accessArchive("previous").subscribe().unsubscribe()
    streamer.accessArchive("next").subscribe().unsubscribe()

    await finishLoadingArchive("next")
    await finishLoadingArchive("previous")

    expect([...openArchiveKeys]).toEqual(["next"])
  })

  it("should serve the previous one that was still loading, then close it", async () => {
    const { streamer, openArchiveKeys, finishLoadingArchive } =
      createStreamerWithArchivesLoadedByTheTest()

    const previousPage = streamer.fetchResource({
      key: "previous",
      resourcePath: "page.jpg",
    })

    streamer.accessArchive("next").subscribe().unsubscribe()

    await finishLoadingArchive("next")
    await finishLoadingArchive("previous")

    expect(await (await previousPage).text()).toBe("previous")
    expect([...openArchiveKeys]).toEqual(["next"])
  })

  it("should close the previous one on its release when it was asked for again in between", async () => {
    const { streamer, openArchiveKeys, finishLoadingArchive } =
      createStreamerWithArchivesLoadedByTheTest()

    const firstHold = streamer.accessArchive("previous").subscribe()

    await finishLoadingArchive("previous")

    streamer.accessArchive("next").subscribe()

    await finishLoadingArchive("next")

    const secondHold = streamer.accessArchive("previous").subscribe()

    streamer.accessArchive("next").subscribe()
    firstHold.unsubscribe()

    expect([...openArchiveKeys]).toEqual(["previous", "next"])

    secondHold.unsubscribe()

    expect([...openArchiveKeys]).toEqual(["next"])
  })

  it("should keep the previous one instead when it is asked for again before its release", async () => {
    const { streamer, openArchiveKeys, finishLoadingArchive } =
      createStreamerWithArchivesLoadedByTheTest()

    const firstHold = streamer.accessArchive("previous").subscribe()

    await finishLoadingArchive("previous")

    streamer.accessArchive("next").subscribe().unsubscribe()
    streamer.accessArchive("previous").subscribe().unsubscribe()
    firstHold.unsubscribe()

    await finishLoadingArchive("next")

    expect([...openArchiveKeys]).toEqual(["previous"])
  })
})

describe("Given an onManifestSuccess that emits more than one manifest", () => {
  it("should serve the last manifest it emits", async () => {
    const streamer = new Streamer({
      cleanArchiveAfter: Infinity,
      getArchive: async () => createArchiveWithOnePage({ body: "page" }),
      onManifestSuccess: ({ manifest }) =>
        of({ ...manifest, title: "first" }, { ...manifest, title: "last" }),
    })

    const manifest = await (await streamer.fetchManifest()).json()

    expect(manifest.title).toBe("last")
  })
})

describe("Given custom error on get Archive", () => {
  it("should return correct error", async () => {
    class MyError extends Error {}

    const streamer = new Streamer({
      cleanArchiveAfter: 1,
      getArchive: async () => {
        throw new MyError()
      },
      onError: (error) => {
        if (error instanceof MyError)
          return new Response(`myError`, { status: 500 })

        return new Response(``, { status: 500 })
      },
    })

    const response = await streamer.fetchManifest({ key: "any" })

    expect(await response.text()).toBe(`myError`)
    expect(response.status).toBe(500)
  })
})

describe("Given a manifest href with encoded local characters", () => {
  it("should fetch the archive resource from the manifest href in direct streamer mode", async () => {
    const body = "image-body"
    const archive = createArchive({
      close: () => Promise.resolve(),
      filename: "",
      records: [
        {
          ...blobFileAccessors(() =>
            Promise.resolve(new Blob([body], { type: "image/jpeg" })),
          ),
          basename: "page [1].jpg",
          dir: false,
          encodingFormat: "image/jpeg",
          size: body.length,
          uri: "Chapter 1/page [1].jpg",
        },
      ],
    })
    const streamer = new Streamer({
      cleanArchiveAfter: Infinity,
      getArchive: async () => archive,
    })
    const manifestResponse = await streamer.fetchManifest({ key: "book" })
    const manifest = await manifestResponse.json()
    const [spineItem] = manifest.spineItems

    const resourceResponse = await streamer.fetchResource({
      key: "book",
      resourcePath: spineItem.href,
    })

    expect(spineItem.href).toBe(
      "https://book.invalid/Chapter%201/page%20%5B1%5D.jpg",
    )
    expect(await resourceResponse.text()).toBe(body)
    expect(resourceResponse.headers.get("Content-Type")).toBe("image/jpg")
  })
})

describe("Given streamer hooks", () => {
  it("should thread hooks into manifest and resource generation", async () => {
    const archive = createArchive({
      close: () => Promise.resolve(),
      filename: "",
      records: [],
    })
    const streamer = new Streamer({
      cleanArchiveAfter: Infinity,
      getArchive: async () => archive,
      hooks: {
        manifest: [
          () => async (manifest) => ({
            ...manifest,
            title: "hooked manifest",
          }),
        ],
        resource: [
          () => async (resource) => ({
            ...resource,
            body: "hooked resource",
            params: {
              ...resource.params,
              contentType: "text/plain",
            },
          }),
        ],
      },
    })

    const manifestResponse = await streamer.fetchManifest({ key: "book" })
    const resourceResponse = await streamer.fetchResource({
      key: "book",
      resourcePath: "virtual.txt",
    })

    expect(await manifestResponse.json()).toMatchObject({
      title: "hooked manifest",
    })
    expect(await resourceResponse.text()).toBe("hooked resource")
    expect(resourceResponse.headers.get("Content-Type")).toBe("text/plain")
  })
})
