import type { Manifest } from "@prose-reader/shared"
import { afterEach, expect, test, vi } from "vitest"
import { createHtmlPageFromResource } from "./createHtmlPageFromResource.ts"

afterEach(() => {
  vi.unstubAllGlobals()
})

test(`keeps generated image object URLs alive for cloned gallery frames`, async () => {
  const objectUrl = `blob:http://localhost/image-1`
  const createObjectURL = vi.fn(() => objectUrl)

  vi.stubGlobal(`URL`, {
    createObjectURL,
  })
  vi.stubGlobal(
    `createImageBitmap`,
    vi.fn(async () => ({
      width: 640,
      height: 960,
      close: vi.fn(),
    })),
  )

  const item: Manifest[`spineItems`][number] = {
    id: `page-1`,
    index: 0,
    href: `page-1.jpg`,
    containerUri: `page-1.jpg`,
    mediaType: `image/jpeg`,
    renditionLayout: `pre-paginated`,
  }
  const response = new Response(new Blob([`image`], { type: `image/jpeg` }), {
    headers: { "Content-Type": `image/jpeg` },
  })

  const htmlBlob = await createHtmlPageFromResource(response, item)
  const html = await htmlBlob.text()

  expect(createObjectURL).toHaveBeenCalledTimes(1)
  expect(html).toContain(`src="${objectUrl}"`)
  expect(html).toContain(
    `<meta name="viewport" content="width=640, height=960">`,
  )
  expect(html).not.toContain(`revokeObjectURL`)
})

test(`wraps avif images into a generated html page`, async () => {
  const objectUrl = `blob:http://localhost/image-2`

  vi.stubGlobal(`URL`, {
    createObjectURL: vi.fn(() => objectUrl),
  })
  vi.stubGlobal(
    `createImageBitmap`,
    vi.fn(async () => ({
      width: 800,
      height: 1200,
      close: vi.fn(),
    })),
  )

  const item: Manifest[`spineItems`][number] = {
    id: `page-1`,
    index: 0,
    href: `page-1.avif`,
    containerUri: `page-1.avif`,
    mediaType: `image/avif`,
    renditionLayout: `pre-paginated`,
  }
  const response = new Response(new Blob([`image`], { type: `image/avif` }), {
    headers: { "Content-Type": `image/avif` },
  })

  const htmlBlob = await createHtmlPageFromResource(response, item)
  const html = await htmlBlob.text()

  expect(htmlBlob.type).toBe(`text/html`)
  expect(html).toContain(`src="${objectUrl}"`)
  expect(html).toContain(
    `<meta name="viewport" content="width=800, height=1200">`,
  )
})

test(`builds the page of a text file from its text, read in the charset its content type declares, as a page in UTF-8`, async () => {
  const item: Manifest[`spineItems`][number] = {
    id: `chapter`,
    index: 0,
    href: `chapter.txt`,
    containerUri: `chapter.txt`,
  }
  // "café", with its é as the one byte of windows-1252.
  const response = new Response(new Uint8Array([0x63, 0x61, 0x66, 0xe9]), {
    headers: { "Content-Type": `text/plain; charset=windows-1252` },
  })

  const page = await createHtmlPageFromResource(response, item)

  expect(await page.text()).toContain(`<pre>café</pre>`)
  // A page with no charset is read in the charset of the page of the app.
  expect(page.type).toBe(`text/html;charset=utf-8`)
})
