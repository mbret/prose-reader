/**
 * A sentence of a document that a voice can speak.
 */
export type SpeakableSentence = {
  /** The sentence in its document, without the white space around it. */
  range: Range
  /** What a voice says: the text of the sentence, on one line. */
  text: string
  /**
   * The language of the sentence, from the closest `lang` or `xml:lang`
   * attribute. `undefined` when the document names none.
   */
  language: string | undefined
}

/**
 * A stretch of text with no block boundary in it: the text a reader sees as
 * one line or one paragraph, wherever its inline elements start and end.
 */
type TextRun = {
  pieces: TextRunPiece[]
  language: string | undefined
}

/**
 * `textNode` is `undefined` for white space the document does not hold as
 * text: a line break element.
 */
type TextRunPiece = {
  textNode: Text | undefined
  text: string
}

/**
 * Elements whose start and end separate two paragraphs of text. A headless
 * document has no layout, so the tag is all there is to go by.
 */
const blockElementNames = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "body",
  "caption",
  "dd",
  "details",
  "dialog",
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
  "li",
  "main",
  "nav",
  "ol",
  "p",
  "pre",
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
])

/**
 * Elements whose text is not part of what the book says: code, the reading of
 * a ruby annotation, which doubles its base text, formulas, whose text nodes
 * are symbols without the words between them, and the title of an inline
 * image, which the page does not show.
 */
const unspokenElementNames = new Set([
  "math",
  "noscript",
  "rp",
  "rt",
  "script",
  "style",
  "template",
  "title",
])

/**
 * The EPUB structural semantics, and their ARIA roles, of content that
 * interrupts the text when it is read aloud: the mark of a note, and a page
 * number of the print edition.
 */
const unspokenEpubTypes = ["noteref", "pagebreak"]
const unspokenRoles = ["doc-noteref", "doc-pagebreak"]

const EPUB_NAMESPACE = "http://www.idpf.org/2007/ops"

// `instanceof` would fail on the nodes of a document of another window.
const isTextNode = (node: Node): node is Text =>
  node.nodeType === Node.TEXT_NODE

const isElementNode = (node: Node): node is Element =>
  node.nodeType === Node.ELEMENT_NODE

const hasOneOfTokens = (attributeValue: string | null, tokens: string[]) =>
  (attributeValue?.split(/\s+/u) ?? []).some((token) => tokens.includes(token))

const isUnspokenElement = (element: Element) =>
  unspokenElementNames.has(element.localName) ||
  element.hasAttribute("hidden") ||
  element.getAttribute("aria-hidden") === "true" ||
  hasOneOfTokens(
    // An HTML parser keeps `epub:type` as the name of the attribute. An XML
    // parser puts `type` in the namespace, whatever prefix the book gave it.
    element.getAttribute("epub:type") ??
      element.getAttributeNS(EPUB_NAMESPACE, "type"),
    unspokenEpubTypes,
  ) ||
  hasOneOfTokens(element.getAttribute("role"), unspokenRoles)

const getLanguageOfElement = (element: Element | null): string | undefined => {
  for (
    let ancestor = element;
    ancestor !== null;
    ancestor = ancestor.parentElement
  ) {
    const language =
      ancestor.getAttribute("lang") || ancestor.getAttribute("xml:lang")

    if (language) return language
  }

  return undefined
}

/**
 * Appends the text runs of the subtree to `textRuns`, in document order. The
 * last one is the run that the next text continues, until a block boundary
 * ends it.
 */
const collectTextRunsOfNode = (node: Node, textRuns: TextRun[]) => {
  const endCurrentTextRun = () => {
    if (textRuns.at(-1)?.pieces.length !== 0) {
      textRuns.push({ pieces: [], language: undefined })
    }
  }

  for (const childNode of node.childNodes) {
    const currentTextRun = textRuns.at(-1)

    if (!currentTextRun) return

    if (isTextNode(childNode)) {
      if (currentTextRun.pieces.length === 0) {
        currentTextRun.language = getLanguageOfElement(childNode.parentElement)
      }

      currentTextRun.pieces.push({
        textNode: childNode,
        text: childNode.data,
      })

      continue
    }

    if (!isElementNode(childNode) || isUnspokenElement(childNode)) continue

    if (childNode.localName === "br") {
      // A line break is white space between two words. At the start of a
      // run it separates nothing.
      if (currentTextRun.pieces.length > 0) {
        currentTextRun.pieces.push({ textNode: undefined, text: " " })
      }

      continue
    }

    const isBlockElement = blockElementNames.has(childNode.localName)

    if (isBlockElement) endCurrentTextRun()

    collectTextRunsOfNode(childNode, textRuns)

    if (isBlockElement) endCurrentTextRun()
  }
}

const sentenceSegmenterByLanguage = new Map<
  string | undefined,
  Intl.Segmenter
>()

const getSentenceSegmenter = (language: string | undefined) => {
  const knownSegmenter = sentenceSegmenterByLanguage.get(language)

  if (knownSegmenter) return knownSegmenter

  const createSegmenter = (locale: string | undefined) =>
    new Intl.Segmenter(locale, { granularity: "sentence" })

  let segmenter: Intl.Segmenter

  try {
    segmenter = createSegmenter(language)
  } catch {
    // A book can name a language that is not a valid tag. The default
    // locale then cuts its sentences.
    segmenter = createSegmenter(undefined)
  }

  sentenceSegmenterByLanguage.set(language, segmenter)

  return segmenter
}

/**
 * A segmenter ends a sentence after a title such as "Mr." and after an
 * initial, such as the "J." of "J. R. R. Tolkien".
 */
const endsWithAbbreviation = (sentence: string) =>
  /(?:^|[^\p{L}\p{N}])(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|Mt|vs|Mme|Mlle|Mgr|\p{Lu})\.\s*$/u.test(
    sentence,
  )

/**
 * A segmenter ends a sentence on the "!" or "?" of a quotation, and gives its
 * closing mark to the next sentence.
 */
const startsWithClosingMark = (sentence: string) =>
  /^\s*[»”)\]]/u.test(sentence)

const hasWordCharacter = (text: string) => /[\p{L}\p{N}]/u.test(text)

/**
 * The start and end offsets, in the text of a run, of each of its sentences,
 * without the white space around them.
 */
const getSentenceOffsetsOfText = (
  text: string,
  language: string | undefined,
) => {
  const sentenceOffsets: { start: number; end: number }[] = []
  let sentenceStart: number | undefined

  for (const { segment, index } of getSentenceSegmenter(language).segment(
    text,
  )) {
    const start = sentenceStart ?? index
    const end = index + segment.length
    const nextCharacters = text.slice(end)

    // The sentence goes on with the next segment.
    if (
      nextCharacters !== "" &&
      (endsWithAbbreviation(text.slice(start, end)) ||
        startsWithClosingMark(nextCharacters))
    ) {
      sentenceStart = start

      continue
    }

    sentenceStart = undefined

    const sentence = text.slice(start, end)

    // A rule of asterisks between two scenes, a lone dash: nothing to say.
    if (!hasWordCharacter(sentence)) continue

    sentenceOffsets.push({
      start: start + (sentence.length - sentence.trimStart().length),
      end: end - (sentence.length - sentence.trimEnd().length),
    })
  }

  return sentenceOffsets
}

/**
 * The text node that holds the character at `offset` of the text of a run,
 * and the offset of that character in the node. With `isEndOffset`, the
 * offset is the end of a sentence: it belongs to the node the sentence ends
 * in, not to the node that starts there.
 */
const getTextNodePositionAtOffset = (
  pieces: TextRunPiece[],
  offset: number,
  { isEndOffset }: { isEndOffset: boolean },
) => {
  let pieceStart = 0

  for (const { textNode, text } of pieces) {
    const pieceEnd = pieceStart + text.length
    const isOffsetInPiece = isEndOffset
      ? offset > pieceStart && offset <= pieceEnd
      : offset >= pieceStart && offset < pieceEnd

    if (isOffsetInPiece && textNode) {
      return { textNode, offsetInTextNode: offset - pieceStart }
    }

    pieceStart = pieceEnd
  }

  return undefined
}

const getSpeakableSentencesOfTextRun = (
  { pieces, language }: TextRun,
  document: Document,
): SpeakableSentence[] => {
  // A segmenter ends a sentence at a line feed, and the line feeds of a
  // document are only how its source is wrapped. Each white space character
  // becomes one space, so that the offsets stay those of the text nodes.
  const text = pieces
    .map((piece) => piece.text)
    .join("")
    .replace(/\s/gu, " ")

  return getSentenceOffsetsOfText(text, language).flatMap(({ start, end }) => {
    const startPosition = getTextNodePositionAtOffset(pieces, start, {
      isEndOffset: false,
    })
    const endPosition = getTextNodePositionAtOffset(pieces, end, {
      isEndOffset: true,
    })

    if (!startPosition || !endPosition) return []

    const range = document.createRange()

    range.setStart(startPosition.textNode, startPosition.offsetInTextNode)
    range.setEnd(endPosition.textNode, endPosition.offsetInTextNode)

    return [
      {
        range,
        text: text.slice(start, end).replace(/ {2,}/gu, " "),
        language,
      },
    ]
  })
}

/**
 * The sentences of a document, in reading order.
 *
 * It reads the document as a tree, without its layout: it is meant for a
 * headless document, where an element has no computed style.
 */
export const getSpeakableSentencesOfDocument = (
  document: Document,
): SpeakableSentence[] => {
  const textRuns: TextRun[] = [{ pieces: [], language: undefined }]

  collectTextRunsOfNode(document.body ?? document.documentElement, textRuns)

  return textRuns.flatMap((textRun) =>
    getSpeakableSentencesOfTextRun(textRun, document),
  )
}
