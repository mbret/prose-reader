import { describe, expect, it } from "vitest"
import { createManifestResourceHref } from "./createManifestResourceHref.ts"

describe("createManifestResourceHref", () => {
  it("should create encoded file hrefs without a base URL", () => {
    expect(
      createManifestResourceHref({
        resourcePath: "Chapter 1/page [1].jpg",
      }),
    ).toBe("https://book.invalid/Chapter%201/page%20%5B1%5D.jpg")
  })

  it("should create encoded hrefs with a normalized base URL", () => {
    expect(
      createManifestResourceHref({
        baseUrl: "http://localhost:9000/streamer/book",
        resourcePath:
          "__prose-reader__/page-spread/folder%2Fpage.jpg/left.xhtml",
      }),
    ).toBe(
      "http://localhost:9000/streamer/book/__prose-reader__/page-spread/folder%252Fpage.jpg/left.xhtml",
    )
  })

  it("should escape fragment/query delimiters found in resource paths", () => {
    expect(
      createManifestResourceHref({
        baseUrl: "http://localhost:9000/streamer/book",
        resourcePath: "page #1.jpg",
      }),
    ).toBe("http://localhost:9000/streamer/book/page%20%231.jpg")

    expect(
      createManifestResourceHref({
        resourcePath: "who?.jpg",
      }),
    ).toBe("https://book.invalid/who%3F.jpg")
  })

  it("should keep a remote resource's url as given, escapes included", () => {
    const url = "https://cdn.example.com/page%201.jpg?token=a%2Fb"

    expect(createManifestResourceHref({ resourcePath: url })).toBe(url)
    expect(
      createManifestResourceHref({
        baseUrl: "http://localhost:9000/streamer/book",
        resourcePath: url,
      }),
    ).toBe(url)
  })
})
