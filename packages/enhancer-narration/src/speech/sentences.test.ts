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

/**
 * What is spoken of `before <element>inside</element> after`. The element is
 * made with the DOM, so that a parser does not move it or its text.
 */
const getSpokenTextsAroundElement = (elementName: string) => {
  const htmlDocument = createHtmlDocument(`<div></div>`, "en")
  const element = htmlDocument.createElement(elementName)

  element.textContent = "inside"
  htmlDocument.querySelector("div")?.append("before ", element, " after")

  return getSpeakableSentencesOfDocument(htmlDocument).map(({ text }) => text)
}

const blockElementNames = [
  "address",
  "article",
  "aside",
  "blockquote",
  "body",
  "caption",
  "center",
  "dd",
  "details",
  "dir",
  "div",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "header",
  "hgroup",
  "hr",
  "legend",
  "li",
  "listing",
  "main",
  "menu",
  "nav",
  "ol",
  "p",
  "plaintext",
  "pre",
  "search",
  "section",
  "summary",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
  "ul",
  "xmp",
]

const unspokenElementNames = [
  "audio",
  "button",
  "canvas",
  "datalist",
  "desc",
  "iframe",
  "math",
  "noembed",
  "noframes",
  "noscript",
  "object",
  "script",
  "select",
  "style",
  "template",
  "textarea",
  "title",
  "video",
]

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

  it.each(blockElementNames)(
    "ends a sentence where a %s element starts, and where it ends",
    (elementName) => {
      expect(getSpokenTextsAroundElement(elementName)).toEqual([
        "before",
        "inside",
        "after",
      ])
    },
  )

  it.each(unspokenElementNames)(
    "does not speak the text of a %s element, and keeps the words around it apart",
    (elementName) => {
      expect(getSpokenTextsAroundElement(elementName)).toEqual(["before after"])
    },
  )

  it.each([
    {
      title: "a formula between two words",
      bodyHtml: `<p>Value<math><mi>x</mi></math>is two.</p>`,
      expected: ["Value is two."],
    },
    {
      title: "a block that is left out",
      bodyHtml: `<div>Line one<hr epub:type="pagebreak">Line two</div>`,
      expected: ["Line one", "Line two"],
    },
    {
      title: "a dialog that is not open",
      bodyHtml: `<div>Line one<dialog>unspoken</dialog>Line two</div>`,
      expected: ["Line one", "Line two"],
    },
    {
      title: "a dialog that is open",
      bodyHtml: `<div>Line one<dialog open>A dialog</dialog>Line two</div>`,
      expected: ["Line one", "A dialog", "Line two"],
    },
    {
      title: "a line break at the start of a paragraph",
      bodyHtml: `<p><br>After a line break.</p>`,
      expected: ["After a line break."],
    },
  ])("separates the words around $title", ({ bodyHtml, expected }) => {
    expect(getSpokenTexts(bodyHtml)).toEqual(expected)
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

  it.each([
    "Mr",
    "Mrs",
    "Ms",
    "Dr",
    "Prof",
    "Sr",
    "Jr",
    "St",
    "Mt",
    "vs",
    "Mme",
    "Mlle",
    "Mgr",
  ])("does not end a sentence after the title %s.", (title) => {
    expect(
      getSpokenTexts(`<p>He met ${title}. Smith there. Next.</p>`),
    ).toEqual([`He met ${title}. Smith there.`, "Next."])
  })

  it("cuts the sentences by the rules of their language", () => {
    // A semicolon ends a question in Greek, and no sentence in English.
    expect(getSpokenTexts(`<p>Τι κάνεις; Καλά.</p>`, "el")).toEqual([
      "Τι κάνεις;",
      "Καλά.",
    ])
    expect(getSpokenTexts(`<p>Τι κάνεις; Καλά.</p>`, "en")).toEqual([
      "Τι κάνεις; Καλά.",
    ])
  })

  it("speaks a text that is only a number", () => {
    expect(
      getSpokenTexts(`<table><tr><td>12</td><td>—</td></tr></table>`),
    ).toEqual(["12"])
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

  it("gives a sentence the language of the text it starts in, whatever the language of its block", () => {
    const sentences = getSpeakableSentencesOfDocument(
      createHtmlDocument(
        `<p>An English one. <span lang="fr">Une phrase française.</span> English again.</p><p>
          <i lang="fr">Bonjour.</i></p>`,
        "en",
      ),
    )

    expect(sentences.map(({ text, language }) => [text, language])).toEqual([
      ["An English one.", "en"],
      ["Une phrase française.", "fr"],
      ["English again.", "en"],
      ["Bonjour.", "fr"],
    ])
  })

  it("reads lang before xml:lang on an element that has both", () => {
    const [sentence] = getSpeakableSentencesOfDocument(
      createHtmlDocument(`<p lang="fr" xml:lang="de">Une phrase.</p>`, "en"),
    )

    expect(sentence?.language).toBe("fr")
  })

  it.each([
    {
      title: "an element that is not hidden from assistive technology",
      spokenHtml: `<span aria-hidden="false">spoken</span>`,
    },
    {
      title: "an element whose epub:type only has noteref in a longer word",
      spokenHtml: `<span epub:type="noterefs">spoken</span>`,
    },
  ])("speaks $title", ({ spokenHtml }) => {
    expect(
      getSpokenTexts(`<p>The start ${spokenHtml} and the end.</p>`),
    ).toEqual(["The start spoken and the end."])
  })

  it("does not speak an element that has noteref among its epub:type values", () => {
    expect(
      getSpokenTexts(
        `<p>The start<a epub:type="biblioref noteref" href="#n">1</a> and the end.</p>`,
      ),
    ).toEqual(["The start and the end."])
  })

  it("reads a document that has no body from its root", () => {
    const xmlDocument = new DOMParser().parseFromString(
      `<root><p>The only sentence.</p></root>`,
      "application/xml",
    )

    expect(
      getSpeakableSentencesOfDocument(xmlDocument).map(({ text }) => text),
    ).toEqual(["The only sentence."])
  })

  it.each([
    { title: "lang", attribute: "lang" },
    { title: "xml:lang", attribute: "xml:lang" },
  ])(
    "gives no language to a sentence whose closest $title is empty, which says that the language is unknown",
    ({ attribute }) => {
      const sentences = getSpeakableSentencesOfDocument(
        createHtmlDocument(
          `<div lang="fr"><p ${attribute}="">Unknown language.</p><p>Une phrase.</p></div>`,
          "en",
        ),
      )

      expect(sentences.map(({ language }) => language)).toEqual([
        undefined,
        "fr",
      ])
    },
  )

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

    it("speaks the text of a CDATA section as text, with its range", () => {
      const sentences = getSpeakableSentencesOfDocument(
        createXhtmlDocument(
          `<p><![CDATA[All in a section.]]></p><p>Before <![CDATA[and inside]]> after.</p>`,
          `xml:lang="en"`,
        ),
      )

      expect(
        sentences.map(({ text, range }) => ({
          text,
          rangeText: range.toString(),
        })),
      ).toEqual([
        { text: "All in a section.", rangeText: "All in a section." },
        {
          text: "Before and inside after.",
          rangeText: "Before and inside after.",
        },
      ])
    })
  })
})
