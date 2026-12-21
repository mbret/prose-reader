import { describe, expect, it } from "vitest"
import { createArchive } from "../archives/createArchive.ts"
import { blobFileAccessors } from "../archives/fileAccessors.ts"
import { resolveArchiveToc } from "./resolveArchiveToc.ts"

const textRecord = (uri: string, content = ``) => ({
  dir: false,
  basename: uri.split(`/`).pop() ?? uri,
  uri,
  size: content.length,
  ...blobFileAccessors(() => Promise.resolve(new Blob([content]))),
})

const packageDocument = `<?xml version="1.0"?>
  <package xmlns="http://www.idpf.org/2007/opf" version="3.0">
    <manifest>
      <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    </manifest>
    <spine/>
  </package>`

const resolveTocOfNavDocumentBody = (body: string) =>
  resolveArchiveToc(
    createArchive({
      filename: `book.epub`,
      records: [
        textRecord(`content.opf`, packageDocument),
        textRecord(
          `nav.xhtml`,
          `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body>${body}</body></html>`,
        ),
      ],
      close: () => Promise.resolve(),
    }),
  )

const chapter = (title: string) => ({
  title,
  path: `chapter-1.xhtml`,
  containerHref: `chapter-1.xhtml`,
  contents: [],
})

describe(`Given a nav document with several nav elements`, () => {
  const landmarks = `<nav epub:type="landmarks"><ol><li><a href="cover.xhtml">Cover</a></li></ol></nav>`
  const toc = `<nav epub:type="toc"><h1>Contents</h1><ol><li><a href="chapter-1.xhtml">Chapter 1</a></li></ol></nav>`

  it.each([
    [`after another one`, `${landmarks}${toc}`],
    [`before another one`, `${toc}${landmarks}`],
    [`in other elements`, `${landmarks}<main><div>${toc}</div></main>`],
    [
      `with a second type`,
      `${landmarks}${toc.replace(`"toc"`, `"frontmatter toc"`)}`,
    ],
  ])(`should read the one of type toc, %s`, async (_, body) => {
    expect(await resolveTocOfNavDocumentBody(body)).toEqual([
      chapter(`Chapter 1`),
    ])
  })
})

describe(`Given a nav document whose only nav element has no type`, () => {
  it(`should read it as the table of contents`, async () => {
    expect(
      await resolveTocOfNavDocumentBody(
        `<section><nav><ol><li><a href="chapter-1.xhtml">Chapter 1</a></li></ol></nav></section>`,
      ),
    ).toEqual([chapter(`Chapter 1`)])
  })
})

describe(`Given the label of a link in the table of contents`, () => {
  it.each([
    [`a text with inline elements`, `Chapter <em>one</em>`, `Chapter one`],
    [
      `an inline element for each word`,
      `<span>Chapter </span><span>one</span>`,
      `Chapter one`,
    ],
    [`a text on several lines`, `Chapter\n      one`, `Chapter one`],
    [`a line break`, `Chapter one<br/>The start`, `Chapter one The start`],
    [`an image`, `<img src="1.png" alt="Chapter one"/>`, `Chapter one`],
    [
      `an image with an alt and a title`,
      `<img src="1.png" alt="Chapter one" title="Drawing"/>`,
      `Chapter one`,
    ],
    [
      `an image with a title only`,
      `<img src="1.png" title="Chapter one"/>`,
      `Chapter one`,
    ],
    [
      `an image beside a text`,
      `<img src="1.png" alt="Chapter"/> one`,
      `Chapter one`,
    ],
    [
      `an SVG image`,
      `<svg xmlns="http://www.w3.org/2000/svg"><title>Chapter one</title><path d="M0 0"/></svg>`,
      `Chapter one`,
    ],
  ])(`should read %s`, async (_, label, title) => {
    expect(
      await resolveTocOfNavDocumentBody(
        `<nav epub:type="toc"><ol><li><a href="chapter-1.xhtml">${label}</a></li></ol></nav>`,
      ),
    ).toEqual([chapter(title)])
  })

  it.each([
    [`its text rather than its title`, `Chapter one`, `Chapter one`],
    [
      `its title when nothing inside has a text`,
      `<img src="1.png"/>`,
      `Go to chapter one`,
    ],
    [
      `its title when an image beside its text has no alternative`,
      `Chapter one <b><img src="map.png"/></b>`,
      `Go to chapter one`,
    ],
    [
      `its title when an SVG image beside its text has no title`,
      `Chapter one <svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>`,
      `Go to chapter one`,
    ],
    [
      `its text when the image beside it is a decoration`,
      `Chapter one <img src="line.png" alt=""/>`,
      `Chapter one`,
    ],
  ])(`should read %s`, async (_, label, title) => {
    expect(
      await resolveTocOfNavDocumentBody(
        `<nav epub:type="toc"><ol><li><a href="chapter-1.xhtml" title="Go to chapter one">${label}</a></li></ol></nav>`,
      ),
    ).toEqual([chapter(title)])
  })
})

describe(`Given a heading in the table of contents`, () => {
  it(`should read its label and its entries, with no target`, async () => {
    expect(
      await resolveTocOfNavDocumentBody(
        `<nav epub:type="toc"><ol><li><span>Part <b>one</b></span><ol><li><a href="chapter-1.xhtml">Chapter 1</a></li></ol></li></ol></nav>`,
      ),
    ).toEqual([
      {
        title: `Part one`,
        path: ``,
        containerHref: ``,
        contents: [chapter(`Chapter 1`)],
      },
    ])
  })

  it(`should read the target of a link inside it`, async () => {
    expect(
      await resolveTocOfNavDocumentBody(
        `<nav epub:type="toc"><ol><li><span><a href="chapter-1.xhtml">Chapter 1</a></span></li></ol></nav>`,
      ),
    ).toEqual([chapter(`Chapter 1`)])
  })
})
