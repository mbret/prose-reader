/**
 * A sentence of a document that a voice can speak.
 */
export type SpeakableSentence = {
  /** The sentence in its document, without the white space around it. */
  range: Range
  /** What a voice says: the text of the sentence, on one line. */
  text: string
  /**
   * The language of the sentence: the closest `lang` or `xml:lang` attribute
   * of the text it starts in. `undefined` when the document names none.
   */
  language: string | undefined
}

/**
 * `textNode` is `undefined` for white space the document does not hold as
 * text: a line break, or an element that is left out between two words.
 */
type TextRunPiece = {
  textNode: Text | undefined
  text: string
}

/**
 * A stretch of text with no block boundary in it: the text a reader sees as
 * one line or one paragraph, wherever its inline elements start and end.
 */
type TextRun = TextRunPiece[]

/**
 * Elements whose start and end separate two paragraphs of text: those the
 * style sheet of the HTML standard displays as a block, a list item or a part
 * of a table.
 *
 * The tag decides, not the computed style. A style says how a box is laid
 * out, not whether its text goes on: a drop cap that floats is a block, in
 * the middle of a word.
 */
const blockElementNames = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "body",
  "caption",
  "center",
  "dd",
  "details",
  "dialog",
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
])

/**
 * Elements whose text is not part of what the book says: scripts and style
 * sheets, formulas, whose text nodes are symbols without the words between
 * them, the title and the description of an inline image, which the page
 * does not show, the text a media element or an embedded one falls back to,
 * and form controls with the options they suggest.
 */
const unspokenElementNames = new Set([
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
])

/**
 * The reading of a ruby annotation, which doubles its base text. It is left
 * out with nothing in its place: it is inside a word.
 */
const rubyReadingElementNames = new Set(["rp", "rt"])

/**
 * The EPUB structural semantics, and their ARIA roles, of content that
 * interrupts the text when it is read aloud: the mark of a note, and a page
 * number of the print edition.
 */
const unspokenEpubTypes = ["noteref", "pagebreak"]
const unspokenRoles = ["doc-noteref", "doc-pagebreak"]

const EPUB_NAMESPACE = "http://www.idpf.org/2007/ops"

// `instanceof` would fail on the nodes of a document of another window. A
// `CDATASection` is a `Text` node too, and its text is read the same.
const isTextNode = (node: Node): node is Text =>
  node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE

const isElementNode = (node: Node): node is Element =>
  node.nodeType === Node.ELEMENT_NODE

const hasOneOfTokens = (attributeValue: string | null, tokens: string[]) =>
  (attributeValue?.split(/\s+/u) ?? []).some((token) => tokens.includes(token))

const isUnspokenElement = (element: Element) =>
  unspokenElementNames.has(element.localName) ||
  element.hasAttribute("hidden") ||
  // A page shows a dialog only while it is open.
  (element.localName === "dialog" && !element.hasAttribute("open")) ||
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
    // The closest element that has the attribute names the language. An
    // empty value says that the language is unknown.
    const language =
      ancestor.getAttribute("lang") ?? ancestor.getAttribute("xml:lang")

    if (language !== null) return language || undefined
  }

  return undefined
}

/** White space the document does not hold as text. */
const separatorPiece: TextRunPiece = { textNode: undefined, text: " " }

/** The text runs of the subtree of `root`, in document order. */
const getTextRunsOfNode = (root: Node): TextRun[] => {
  const textRuns: TextRun[] = []
  let currentTextRun: TextRun = []

  const endCurrentTextRun = () => {
    if (currentTextRun.length === 0) return

    textRuns.push(currentTextRun)
    currentTextRun = []
  }

  const collectTextOfNode = (node: Node) => {
    for (const childNode of node.childNodes) {
      if (isTextNode(childNode)) {
        currentTextRun.push({ textNode: childNode, text: childNode.data })

        continue
      }

      if (
        !isElementNode(childNode) ||
        rubyReadingElementNames.has(childNode.localName)
      ) {
        continue
      }

      const isBlockElement = blockElementNames.has(childNode.localName)

      if (isBlockElement) endCurrentTextRun()

      if (isUnspokenElement(childNode) || childNode.localName === "br") {
        // What is left out between two words separates them, as a line
        // break does.
        if (!isBlockElement) currentTextRun.push(separatorPiece)

        continue
      }

      collectTextOfNode(childNode)

      if (isBlockElement) endCurrentTextRun()
    }
  }

  collectTextOfNode(root)
  endCurrentTextRun()

  return textRuns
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
 * initial, such as the "J." of "J. R. R. Tolkien". The titles are those of
 * English and of French, in any language.
 */
const endsWithAbbreviation = (sentence: string) =>
  /(?:^|[^\p{L}\p{N}])(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|Mt|vs|Mme|Mlle|Mgr|\p{Lu})\.\s*$/u.test(
    sentence,
  )

/**
 * French puts a space before a closing guillemet. A segmenter then ends a
 * sentence on the "!" or "?" of a quotation, and gives the guillemet to the
 * next sentence.
 */
const startsWithClosingMark = (sentence: string) => sentence.startsWith("»")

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
 *
 * `pieceEndOffsets` holds where each piece ends in the text of the run. The
 * piece is found by binary search: a run can have as many pieces as words,
 * and each of its sentences looks two offsets up.
 */
const getTextNodePositionAtOffset = (
  pieces: TextRun,
  pieceEndOffsets: number[],
  offset: number,
  { isEndOffset }: { isEndOffset: boolean },
) => {
  // The first piece that ends after the offset, or at it for an end offset.
  let lowestCandidateIndex = 0
  let indexAfterCandidates = pieces.length

  while (lowestCandidateIndex < indexAfterCandidates) {
    const middleIndex = Math.floor(
      (lowestCandidateIndex + indexAfterCandidates) / 2,
    )
    const middlePieceEnd = pieceEndOffsets[middleIndex] ?? 0

    if (isEndOffset ? middlePieceEnd >= offset : middlePieceEnd > offset) {
      indexAfterCandidates = middleIndex
    } else {
      lowestCandidateIndex = middleIndex + 1
    }
  }

  const piece = pieces[lowestCandidateIndex]

  // A sentence starts and ends on a word character, which a text node holds.
  if (!piece?.textNode) return undefined

  return {
    textNode: piece.textNode,
    offsetInTextNode:
      offset -
      ((pieceEndOffsets[lowestCandidateIndex] ?? 0) - piece.text.length),
  }
}

const getSpeakableSentencesOfTextRun = (
  pieces: TextRun,
  document: Document,
): SpeakableSentence[] => {
  // A segmenter ends a sentence at a line feed, and the line feeds of a
  // document are only how its source is wrapped. Each white space character
  // becomes one space, so that the offsets stay those of the text nodes.
  const text = pieces
    .map((piece) => piece.text)
    .join("")
    .replace(/\s/gu, " ")
  const firstTextWithWords = pieces.find(
    (piece) => piece.textNode && hasWordCharacter(piece.text),
  )?.textNode

  // A run of white space and marks has nothing to say.
  if (!firstTextWithWords) return []

  let pieceEndOffset = 0
  const pieceEndOffsets = pieces.map((piece) => {
    pieceEndOffset += piece.text.length

    return pieceEndOffset
  })

  return getSentenceOffsetsOfText(
    text,
    // The sentences of a run are cut in the language its words start in.
    getLanguageOfElement(firstTextWithWords.parentElement),
  ).flatMap(({ start, end }) => {
    const startPosition = getTextNodePositionAtOffset(
      pieces,
      pieceEndOffsets,
      start,
      { isEndOffset: false },
    )
    const endPosition = getTextNodePositionAtOffset(
      pieces,
      pieceEndOffsets,
      end,
      { isEndOffset: true },
    )

    if (!startPosition || !endPosition) return []

    const range = document.createRange()

    range.setStart(startPosition.textNode, startPosition.offsetInTextNode)
    range.setEnd(endPosition.textNode, endPosition.offsetInTextNode)

    return [
      {
        range,
        text: text.slice(start, end).replace(/ {2,}/gu, " "),
        language: getLanguageOfElement(startPosition.textNode.parentElement),
      },
    ]
  })
}

/**
 * The sentences of a document, in reading order.
 *
 * It reads the document as a tree: the tags and the attributes of its
 * elements, not their styles.
 */
export const getSpeakableSentencesOfDocument = (
  document: Document,
): SpeakableSentence[] =>
  // From the root: a document that is not HTML has no body, and the head of
  // one that is has nothing that is spoken.
  getTextRunsOfNode(document.documentElement).flatMap((textRun) =>
    getSpeakableSentencesOfTextRun(textRun, document),
  )
