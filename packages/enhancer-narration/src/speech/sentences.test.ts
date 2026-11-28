// @vitest-environment jsdom
import { describe, expect, it } from "vitest"
import { getSpeakableSentencesOfDocument } from "./sentences.ts"

const createHtmlDocument = (bodyHtml: string, language?: string) => {
  const htmlDocument = document.implementation.createHTMLDocument()

  htmlDocument.body.innerHTML = bodyHtml

  if (language) htmlDocument.documentElement.setAttribute("lang", language)

  return htmlDocument
}

const createXhtmlDocument = (bodyXhtml: string, htmlAttributes = "") =>
  new DOMParser().parseFromString(
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" ${htmlAttributes}><head><title>The title</title></head><body>${bodyXhtml}</body></html>`,
    "application/xhtml+xml",
  )

const getSpokenTexts = (bodyHtml: string, language = "en") =>
  getSpeakableSentencesOfDocument(createHtmlDocument(bodyHtml, language)).map(
    ({ text }) => text,
  )

describe("getSpeakableSentencesOfDocument", () => {
  it("cuts a paragraph into its sentences, each with the range of its text", () => {
    const sentences = getSpeakableSentencesOfDocument(
      createHtmlDocument(`<p>The first one. The second one!</p>`, "en"),
    )

    expect(sentences.map(({ text }) => text)).toEqual([
      "The first one.",
      "The second one!",
    ])
    expect(sentences.map(({ range }) => range.toString())).toEqual([
      "The first one.",
      "The second one!",
    ])
  })

  it("keeps a sentence whole across its inline elements", () => {
    const [sentence, ...otherSentences] = getSpeakableSentencesOfDocument(
      createHtmlDocument(
        `<p>One <em>big <b>bold</b></em> thing. Two.</p>`,
        "en",
      ),
    )

    expect(sentence?.range.toString()).toBe("One big bold thing.")
    expect(sentence?.range.startContainer.nodeValue).toBe("One ")
    expect(sentence?.range.endContainer.nodeValue).toBe(" thing. Two.")
    expect(sentence?.range.endOffset).toBe(" thing.".length)
    expect(otherSentences.map(({ text }) => text)).toEqual(["Two."])
  })

  it("ends a sentence at a block boundary, with or without punctuation", () => {
    expect(
      getSpokenTexts(
        `<h1>Chapter one</h1><div>A line<p>A paragraph</p>and a tail<div></div>after an empty block</div><ul><li>first</li><li>second</li></ul>`,
      ),
    ).toEqual([
      "Chapter one",
      "A line",
      "A paragraph",
      "and a tail",
      "after an empty block",
      "first",
      "second",
    ])
  })

  it("reads the line feeds of the source and a line break as white space, not as the end of a sentence", () => {
    const [sentence, ...otherSentences] = getSpeakableSentencesOfDocument(
      createHtmlDocument(
        `<p>\n  The first line\n      goes on here<br>and here.\n</p>`,
        "en",
      ),
    )

    expect(sentence?.text).toBe("The first line goes on here and here.")
    // The range is the sentence without the white space around it.
    expect(sentence?.range.toString()).toBe(
      "The first line\n      goes on hereand here.",
    )
    expect(otherSentences).toEqual([])
  })

  it.each([
    {
      title: "a title before a name",
      bodyHtml: `<p>Mr. Smith met Dr. Jones. They talked.</p>`,
      expected: ["Mr. Smith met Dr. Jones.", "They talked."],
    },
    {
      title: "initials",
      bodyHtml: `<p>J. R. R. Tolkien wrote it. It sold well.</p>`,
      expected: ["J. R. R. Tolkien wrote it.", "It sold well."],
    },
    {
      title: "a paragraph that ends on an abbreviation",
      bodyHtml: `<p>He signed as Jr.</p><p>Next.</p>`,
      expected: ["He signed as Jr.", "Next."],
    },
  ])("does not end a sentence after $title", ({ bodyHtml, expected }) => {
    expect(getSpokenTexts(bodyHtml)).toEqual(expected)
  })

  it("keeps the closing mark of a quotation with the sentence it closes", () => {
    expect(
      getSpokenTexts(
        `<p>Il a dit : « Bonjour ! » puis il est parti. Elle est restée.</p>`,
        "fr",
      ),
    ).toEqual([
      "Il a dit : « Bonjour ! » puis il est parti.",
      "Elle est restée.",
    ])
  })

  it("cuts a text that has no space between its sentences", () => {
    expect(
      getSpokenTexts(`<p>これは文です。これも文です！そうですか？</p>`, "ja"),
    ).toEqual(["これは文です。", "これも文です！", "そうですか？"])
  })

  it("gives no sentence for text with nothing to say", () => {
    expect(
      getSpokenTexts(
        `<p>Before.</p><p>* * *</p><p>—</p><p>   </p><p>After.</p>`,
      ),
    ).toEqual(["Before.", "After."])
  })

  it.each([
    { title: "a script", unspokenHtml: `<script>var unspoken = 1</script>` },
    { title: "a style sheet", unspokenHtml: `<style>p { color: red }</style>` },
    { title: "a hidden element", unspokenHtml: `<span hidden>unspoken</span>` },
    {
      title: "an element hidden from assistive technology",
      unspokenHtml: `<span aria-hidden="true">unspoken</span>`,
    },
    {
      title: "the mark of a note, by its role",
      unspokenHtml: `<a role="doc-noteref" href="#note">12</a>`,
    },
    {
      title: "the mark of a note, by its epub:type",
      unspokenHtml: `<sup><a epub:type="noteref" href="#note">12</a></sup>`,
    },
    {
      title: "a page number of the print edition",
      unspokenHtml: `<span role="doc-pagebreak" id="page12">12</span>`,
    },
    {
      title: "a formula",
      unspokenHtml: `<math><mi>x</mi><mo>=</mo><mn>2</mn></math>`,
    },
    {
      title: "the title of an inline image",
      unspokenHtml: `<svg><title>unspoken</title><circle r="1"></circle></svg>`,
    },
  ])("does not speak $title", ({ unspokenHtml }) => {
    expect(
      getSpokenTexts(`<p>The start${unspokenHtml} and the end.</p>`),
    ).toEqual(["The start and the end."])
  })

  it("speaks the base text of a ruby annotation, not its reading", () => {
    expect(
      getSpokenTexts(
        `<p><ruby>漢字<rp>(</rp><rt>かんじ</rt><rp>)</rp></ruby>を読む。</p>`,
        "ja",
      ),
    ).toEqual(["漢字を読む。"])
  })

  it("gives each sentence the language of its closest element that names one", () => {
    const sentences = getSpeakableSentencesOfDocument(
      createHtmlDocument(
        `<p>An English one.</p><div lang="fr"><p>Une phrase française.</p></div><p xml:lang="de">Ein deutscher Satz.</p>`,
        "en",
      ),
    )

    expect(sentences.map(({ language }) => language)).toEqual([
      "en",
      "fr",
      "de",
    ])
  })

  it("gives no language when the document names none", () => {
    const [sentence] = getSpeakableSentencesOfDocument(
      createHtmlDocument(`<p>No language is named.</p>`),
    )

    expect(sentence?.language).toBeUndefined()
    expect(sentence?.text).toBe("No language is named.")
  })

  it("cuts the sentences of a language tag that is not valid", () => {
    expect(getSpokenTexts(`<p>One. Two.</p>`, "not a language tag!")).toEqual([
      "One.",
      "Two.",
    ])
  })

  describe("in an XHTML document", () => {
    it("reads the body, with the language of xml:lang and the semantics of epub:type", () => {
      const sentences = getSpeakableSentencesOfDocument(
        createXhtmlDocument(
          `<p>The start<a epub:type="noteref" href="#note">12</a> and the end.</p><span epub:type="pagebreak" id="page12">12</span><p>Next.</p>`,
          `xml:lang="en-GB"`,
        ),
      )

      expect(sentences.map(({ text }) => text)).toEqual([
        "The start and the end.",
        "Next.",
      ])
      expect(sentences.map(({ language }) => language)).toEqual([
        "en-GB",
        "en-GB",
      ])
    })

    it("reads the EPUB semantics under the prefix the book gave their namespace", () => {
      const sentences = getSpeakableSentencesOfDocument(
        new DOMParser().parseFromString(
          `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:semantics="http://www.idpf.org/2007/ops"><body><p>The start<a semantics:type="noteref" href="#note">12</a> and the end.</p></body></html>`,
          "application/xhtml+xml",
        ),
      )

      expect(sentences.map(({ text }) => text)).toEqual([
        "The start and the end.",
      ])
    })
  })
})
