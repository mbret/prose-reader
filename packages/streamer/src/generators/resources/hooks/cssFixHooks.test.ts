import { blobFileAccessors, createArchive } from "@prose-reader/archive-reader"
import { describe, expect, it } from "vitest"
import { generateResourceFromArchive } from "../index.ts"

const serve = async (uri: string, content: BlobPart) => {
  const archive = createArchive({
    filename: `book.epub`,
    records: [
      {
        ...blobFileAccessors(() => Promise.resolve(new Blob([content]))),
        basename: uri,
        uri,
        dir: false,
        size: 1,
      },
    ],
    close: () => Promise.resolve(),
  })
  const { body } = await generateResourceFromArchive(archive, uri)

  return new Response(body).bytes()
}

const serveText = async (uri: string, content: string) =>
  new TextDecoder().decode(await serve(uri, content))

describe(`Given a style sheet with the prefixed properties of EPUB`, () => {
  it.each([
    [`-epub-writing-mode: vertical-rl`, `writing-mode: vertical-rl`],
    [`-epub-hyphens:none`, `hyphens:none`],
    [
      `-epub-text-emphasis-style: filled dot`,
      `text-emphasis-style: filled dot`,
    ],
    [`-epub-text-orientation: vertical-right`, `text-orientation: mixed`],
    [`-epub-text-orientation: rotate-right`, `text-orientation: sideways`],
    [`-epub-text-orientation: sideways-right`, `text-orientation: sideways`],
    [`-epub-text-orientation: rotate-normal`, `text-orientation: sideways`],
    [`-epub-text-combine-horizontal: all`, `text-combine-upright: all`],
    [`-epub-text-combine: horizontal`, `text-combine-upright: all`],
    [`-epub-text-combine: none`, `text-combine-upright: none`],
    [
      `-epub-text-underline-position: alphabetic`,
      `text-underline-position: auto`,
    ],
    [`text-transform: -epub-fullwidth`, `text-transform: full-width`],
    [`-webkit-writing-mode: vertical-rl`, `writing-mode: vertical-rl`],
    [
      `-epub-text-combine: horizontal !important`,
      `text-combine-upright: all !important`,
    ],
  ])(`should serve "%s" as "%s"`, async (prefixed, standard) => {
    expect(await serveText(`style.css`, `p{${prefixed}}`)).toBe(
      `p{${standard}}`,
    )
    expect(
      await serveText(`style.css`, `p { color: red; ${prefixed}; margin: 0 }`),
    ).toBe(`p { color: red; ${standard}; margin: 0 }`)
  })

  it(`should leave the names that only look like a prefixed property`, async () => {
    const css = `.-epub-note:hover { --epub-hyphens: none; --x-epub-hyphens: none }`

    expect(await serveText(`style.css`, css)).toBe(css)
  })

  it.each([
    `p::before { content: "; -epub-hyphens: none" }`,
    `p::before { content: 'a "quote" \\' -epub-hyphens: none' }`,
    `p::before { content: "text-transform: -epub-fullwidth" }`,
    `/* ; -epub-hyphens: none */`,
  ])(`should leave the strings and the comments of %s`, async (css) => {
    expect(await serveText(`style.css`, css)).toBe(css)
  })
})

describe(`Given a document with the prefixed properties of EPUB`, () => {
  it.each([`xhtml`, `html`, `svg`])(
    `should serve its styles with the standard properties, and its text as it is, in a .%s file`,
    async (extension) => {
      const documentWith = (property: string) => `<html>
  <head>
    <style type="text/css">body { ${property}: vertical-rl }</style>
  </head>
  <body style="${property}: vertical-rl;">
    <p class="a" style='${property}: vertical-lr'>
      <code>-epub-writing-mode: vertical-rl</code>
      <code>&lt;p style="-epub-writing-mode: vertical-rl"></code>
    </p>
  </body>
</html>`

      expect(
        await serveText(
          `page.${extension}`,
          documentWith(`-epub-writing-mode`),
        ),
      ).toBe(documentWith(`writing-mode`))
    },
  )

  it(`should serve the standard keyword of a style attribute that holds one property`, async () => {
    expect(
      await serveText(
        `page.xhtml`,
        `<b style="-epub-text-combine: horizontal">12</b>`,
      ),
    ).toBe(`<b style="text-combine-upright: all">12</b>`)
  })

  it.each([
    [
      `another attribute`,
      `<b title="Use style='-epub-hyphens: none'" class=' style="-epub-hyphens: none"'>a</b>`,
    ],
    [
      `a CDATA section`,
      `<b><![CDATA[<p style="-epub-hyphens: none"> <style>p { -epub-hyphens: none }</style>]]></b>`,
    ],
    [`a comment`, `<b><!-- <p style="-epub-hyphens: none"> --></b>`],
  ])(`should leave what looks like a style in %s`, async (_, markup) => {
    expect(await serveText(`page.xhtml`, markup)).toBe(markup)
  })

  it(`should serve the standard properties of a style element that wraps its rules in CDATA`, async () => {
    expect(
      await serveText(
        `page.xhtml`,
        `<b><style><![CDATA[p > b { -epub-hyphens: none }]]></style></b>`,
      ),
    ).toBe(`<b><style><![CDATA[p > b { hyphens: none }]]></style></b>`)
  })

  it(`should leave the text after an empty style element`, async () => {
    const svg = `<svg><style/><text>p { -epub-hyphens: none }</text><style>p { color: red }</style></svg>`

    expect(await serveText(`page.svg`, svg)).toBe(svg)
  })
})

describe(`Given a file without a prefixed property`, () => {
  it.each([`style.css`, `page.xhtml`])(
    `should serve %s byte for byte, whatever its encoding`,
    async (uri) => {
      const latin1 = Uint8Array.from(`<b>é</b>`, (character) =>
        character.charCodeAt(0),
      )

      expect(await serve(uri, latin1)).toEqual(latin1)
    },
  )
})
