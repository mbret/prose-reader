/**
 * EPUB Canonical Fragment Identifier (CFI) utilities
 * Based on the EPUB CFI 1.1 specification: https://idpf.org/epub/linking/cfi/epub-cfi.html
 */

import {
  assertSpatialOffset,
  isCFI,
  isCfiSideBias,
  isParameterTheGrammarAllows,
} from "./utils.ts"

/**
 * The side bias of a point (`;s=`, EPUB CFI 3.1.9): before (`b`) or after
 * (`a`) the place it points at.
 */
export type CfiSideBias = "a" | "b"

/**
 * The extension parameters of an assertion (EPUB CFI 2.2, `parameter`): the
 * values of each parameter, by its name. `[;vnd.example.param=a,b]` is
 * `{ "vnd.example.param": ["a", "b"] }`.
 */
export type CfiExtensions = Record<string, [string, ...string[]]>

/**
 * A step of a path (`/`), and the assertion after it (EPUB CFI 2.2, `step`):
 * its ID assertion, its side bias and its extension parameters.
 */
export interface CfiStep {
  index: number
  id?: string
  side?: CfiSideBias
  extensions?: CfiExtensions
}

/**
 * Where an offset points (EPUB CFI 2.2, `offset`): a character offset, or a
 * temporal offset, a spatial offset or both.
 */
type CfiOffsetPosition =
  | {
      /**
       * The character offset (`:`). It counts from the start of the chunk of
       * character data the last step addresses (EPUB CFI 3.1.1), not from
       * the start of one DOM node.
       */
      character: number
      temporal?: never
      spatial?: never
    }
  | {
      character?: never
      /** The temporal offset in seconds (`~`). */
      temporal: number
      spatial?: [x: number, y: number]
    }
  | {
      character?: never
      temporal?: never
      /**
       * The spatial offset (`@x:y`): x and y in percent of the width and the
       * height (EPUB CFI 3.1.6).
       */
      spatial: [x: number, y: number]
    }

/**
 * What ends a path after its last step (EPUB CFI 2.2, `offset`), and the
 * assertion after it.
 */
export type CfiOffset = CfiOffsetPosition & {
  /**
   * The text assertion: the text before the point, and the text after it.
   * Each is as written, without its escapes and not trimmed.
   */
  text?: [before: string, after?: string]
  side?: CfiSideBias
  extensions?: CfiExtensions
}

/**
 * A path (EPUB CFI 2.2, `path` and `local_path`): its steps, split at each
 * indirection (`!`), and the offset that ends the last of them.
 * `epubcfi(/6/4!/4/1:3)` is
 * `{ steps: [[{ index: 6 }, { index: 4 }], [{ index: 4 }, { index: 1 }]], offset: { character: 3 } }`.
 */
export interface CfiPath {
  steps: CfiStep[][]
  offset?: CfiOffset
}

/**
 * A parsed CFI range (EPUB CFI 3.4): its parent path, which has no offset,
 * and the start and end paths that continue it. The first steps of the start
 * and of the end continue the last steps of the parent, so `,:3` is
 * `{ steps: [[]], offset: { character: 3 } }`. `collapse` gives the point a
 * range starts or ends at.
 */
export interface CfiRange {
  parent: CfiStep[][]
  start: CfiPath
  end: CfiPath
}

/**
 * A parsed CFI: a point, as its path, or a range.
 */
export type ParsedCfi = CfiPath | CfiRange

/**
 * Unwrap a CFI string from the epubcfi() function, which has to be closed at
 * the end of the string
 * @param cfi The CFI string to unwrap
 * @returns The unwrapped CFI string
 */
export function unwrapCfi(cfi: string): string {
  const match = cfi.match(isCFI)

  if (!match && cfi.startsWith("epubcfi(")) {
    throw new Error(
      `Expected CFI "${cfi}" to end with the ")" closing its "epubcfi("`,
    )
  }

  return match ? (match[1] ?? "") : cfi
}

/**
 * Token type for CFI parsing: a number, or the text between the brackets of
 * an assertion, as written.
 */
type CfiToken = [string, string | number]

/** The characters starting a token other than an assertion. */
const TOKEN_START_CHARACTERS = ["/", ":", "~", "@", "!", ","]

/** The number of a step or of a character offset. */
const INTEGER_TOKEN_VALUE = /^\d+$/

/** The number of a temporal or of a spatial offset. */
const DECIMAL_TOKEN_VALUE = /^\d+(\.\d+)?$/

/**
 * The parts of a text between each `separator` that is not escaped with `^`.
 * The escapes stay in the parts.
 */
const splitAtUnescaped = (text: string, separator: string) => {
  const parts = [""]
  let isEscaped = false

  for (const char of text) {
    if (char === separator && !isEscaped) {
      parts.push("")
      continue
    }

    isEscaped = char === "^" && !isEscaped
    parts[parts.length - 1] += char
  }

  return parts
}

/**
 * Tokenize a CFI string into an array of tokens. Every character is read as
 * part of a token, or it throws: see `parse`.
 * @param cfi The CFI string to tokenize
 * @returns An array of tokens
 */
function tokenize(cfi: string): CfiToken[] {
  const tokens: CfiToken[] = []
  let state: string | null = null
  let value = ""

  const push = (token: CfiToken) => {
    tokens.push(token)
    state = null
    value = ""
  }

  const pushNumberToken = (type: string) => {
    const expectedNumberFormat =
      type === "/" || type === ":" ? INTEGER_TOKEN_VALUE : DECIMAL_TOKEN_VALUE

    if (!expectedNumberFormat.test(value)) {
      throw new Error(`Expected a number after "${type}" in CFI "${cfi}"`)
    }

    push([type, Number(value)])
  }

  const unwrappedCfi = unwrapCfi(cfi.trim()).trim()
  const chars = Array.from(unwrappedCfi).concat("")

  for (let i = 0; i < chars.length; i++) {
    const char = chars[i]

    if (!char) {
      // End of string, push any pending token
      if (state === "/" || state === ":" || state === "~" || state === "@") {
        pushNumberToken(state)
      } else if (state === "!" || state === ",") {
        push([state, 0])
      }
      break
    }

    if (state === "!") {
      push(["!", 0])
    } else if (state === ",") {
      push([",", 0])
    } else if (state === "/" || state === ":") {
      if (/^\d$/.test(char)) {
        value += char
        continue
      }
      pushNumberToken(state)
    } else if (state === "~") {
      if (/^\d$/.test(char) || char === ".") {
        value += char
        continue
      }
      pushNumberToken("~")
    } else if (state === "@") {
      if (char === ":") {
        pushNumberToken("@")
        state = "@"
        continue
      }
      if (/^\d$/.test(char) || char === ".") {
        value += char
        continue
      }
      pushNumberToken("@")
    }

    if (char === "[") {
      const [assertionText = "", ...textsAfterAssertion] = splitAtUnescaped(
        chars.slice(i + 1).join(""),
        "]",
      )

      if (textsAfterAssertion.length === 0) {
        throw new Error(`Expected "]" to close an assertion in CFI "${cfi}"`)
      }

      push(["[", assertionText])
      i += Array.from(assertionText).length + 1
      continue
    }

    if (TOKEN_START_CHARACTERS.includes(char)) {
      state = char
      continue
    }

    throw new Error(`Unexpected character "${char}" in CFI "${cfi}"`)
  }

  return tokens
}

/**
 * Find indices of tokens with a specific type
 * @param tokens The tokens to search
 * @param type The type to find
 * @returns An array of indices
 */
function findTokenIndices(tokens: CfiToken[], type: string): number[] {
  return tokens
    .map((token, i) => (token[0] === type ? i : null))
    .filter((i): i is number => i !== null)
}

/**
 * Split an array at specific indices
 * @param arr The array to split
 * @param indices The indices to split at
 * @returns An array of arrays
 */
function splitAt<T>(arr: T[], indices: number[]): T[][] {
  const result: T[][] = []
  let start = 0

  for (const index of indices) {
    result.push(arr.slice(start, index))
    start = index
  }

  result.push(arr.slice(start))
  return result
}

const OFFSET_TOKEN_TYPES = [":", "~", "@"]

type CfiAssertion = {
  values: string[]
  side?: CfiSideBias
  extensions?: CfiExtensions
}

/**
 * Whether a text holds one of `characters` without the `^` that escapes it.
 */
const hasUnescaped = (text: string, characters: string[]) =>
  characters.some((character) => splitAtUnescaped(text, character).length > 1)

/** The text of an assertion as written, without its escapes. */
const unescapeAssertionText = (text: string) =>
  text.replace(/\^([\s\S])/gu, "$1")

/**
 * A parameter of an assertion (EPUB CFI 2.2, `parameter`), from its text
 * after the `;`: its name and its values, without their escapes. `undefined`
 * for a parameter that does not parse, which the CFI ignores (EPUB CFI 4).
 */
const parseParameter = (
  text: string,
): [name: string, values: [string, ...string[]]] | undefined => {
  const [nameText = "", valuesText, ...moreValuesTexts] = splitAtUnescaped(
    text,
    "=",
  )

  if (valuesText === undefined || moreValuesTexts.length > 0) return undefined

  const [firstValueText = "", ...moreValueTexts] = splitAtUnescaped(
    valuesText,
    ",",
  )
  const valueTexts = [firstValueText, ...moreValueTexts]

  // The assertion is split at each "]" and ";", and the parameter at each "="
  // and "," that is not escaped. The grammar has the other special characters
  // escaped (EPUB CFI 2.2, `special-chars`).
  if (
    hasUnescaped(nameText, [",", "[", "(", ")"]) ||
    valueTexts.some((valueText) => hasUnescaped(valueText, ["[", "(", ")"]))
  ) {
    return undefined
  }

  const name = unescapeAssertionText(nameText)
  const values: [string, ...string[]] = [
    unescapeAssertionText(firstValueText),
    ...moreValueTexts.map(unescapeAssertionText),
  ]

  return isParameterTheGrammarAllows(name, values) ? [name, values] : undefined
}

/**
 * An assertion, from the text between its brackets: its values, then its
 * parameters. A parameter that does not parse is ignored (EPUB CFI 4), as is
 * a side bias other than `a` or `b`.
 */
const parseAssertion = (text: string): CfiAssertion => {
  const [valuesText = "", ...parameterTexts] = splitAtUnescaped(text, ";")
  const assertion: CfiAssertion = {
    values: splitAtUnescaped(valuesText, ",").map(unescapeAssertionText),
  }

  for (const parameter of parameterTexts.map(parseParameter)) {
    if (!parameter) continue

    const [name, values] = parameter
    const [side, ...moreSides] = values

    if (name !== "s") {
      assertion.extensions = { ...assertion.extensions, [name]: values }
    } else if (isCfiSideBias(side) && moreSides.length === 0) {
      assertion.side = side
    }
  }

  return assertion
}

class CfiPathReader {
  private position = 0

  constructor(
    private readonly tokens: CfiToken[],
    private readonly cfi: string,
  ) {}

  private peekTokenType() {
    return this.tokens[this.position]?.[0]
  }

  private takeNumber(type: string): number | undefined {
    const token = this.tokens[this.position]

    if (token?.[0] !== type || typeof token[1] !== "number") return undefined

    this.position++

    return token[1]
  }

  isDone() {
    return this.position >= this.tokens.length
  }

  takeIndirection() {
    const isIndirection = this.peekTokenType() === "!"
    if (isIndirection) this.position++
    return isIndirection
  }

  isAtOffset() {
    return OFFSET_TOKEN_TYPES.includes(this.peekTokenType() ?? "")
  }

  /** The assertion after a step or an offset. */
  takeAssertion(): CfiAssertion | undefined {
    const token = this.tokens[this.position]

    if (token?.[0] !== "[" || typeof token[1] !== "string") return undefined

    this.position++

    if (this.peekTokenType() === "[") {
      throw new Error(`Expected one assertion at a time in CFI "${this.cfi}"`)
    }

    return parseAssertion(token[1])
  }

  takeStep(): CfiStep | undefined {
    const index = this.takeNumber("/")

    if (index === undefined) return undefined

    const assertion = this.takeAssertion()
    // An ID has one value, so a comma that is not escaped is part of it.
    const id = assertion?.values.join(",")

    return {
      index,
      ...(id && { id }),
      ...(assertion?.side !== undefined && { side: assertion.side }),
      ...(assertion?.extensions && { extensions: assertion.extensions }),
    }
  }

  /**
   * The offset (EPUB CFI 2.2): a character offset, or a temporal offset, a
   * spatial offset or both, in that order. Then its text assertion.
   */
  takeOffset(): CfiOffset {
    const position = this.takeOffsetPosition()
    const assertion = this.takeAssertion()
    const [before = "", after, ...more] = assertion?.values ?? []

    if (more.length > 0) {
      throw new Error(
        `Expected a text assertion to have the text before the point and the text after it, at most, in CFI "${this.cfi}"`,
      )
    }

    return {
      ...position,
      // An assertion that starts with its parameters holds no text.
      ...((before || after !== undefined) && {
        text: after === undefined ? [before] : [before, after],
      }),
      ...(assertion?.side !== undefined && { side: assertion.side }),
      ...(assertion?.extensions && { extensions: assertion.extensions }),
    }
  }

  private takeOffsetPosition(): CfiOffsetPosition {
    const character = this.takeNumber(":")

    if (character !== undefined) return { character }

    const temporal = this.takeNumber("~")
    const spatial = this.takeSpatialOffset()

    if (temporal !== undefined) {
      return spatial ? { temporal, spatial } : { temporal }
    }

    if (spatial) return { spatial }

    throw new Error(`Expected an offset in CFI "${this.cfi}"`)
  }

  private takeSpatialOffset(): [x: number, y: number] | undefined {
    const x = this.takeNumber("@")

    if (x === undefined) return undefined

    const y = this.takeNumber("@")

    if (y === undefined) {
      throw new Error(
        `Expected the spatial offset to have two coordinates in CFI "${this.cfi}"`,
      )
    }

    assertSpatialOffset(x, y)
    return [x, y]
  }
}

/**
 * Parse the tokens of a path (EPUB CFI 2.2). A path starts at a step. The
 * start or the end path of a range continues its parent path instead: its
 * first steps can be empty, and it can be only an offset.
 */
function parsePath(
  tokens: CfiToken[],
  cfi: string,
  { continuedSteps }: { continuedSteps?: CfiStep[] } = {},
): CfiPath {
  const reader = new CfiPathReader(tokens, cfi)
  const steps: CfiStep[][] = [[]]
  let offset: CfiOffset | undefined

  if (!continuedSteps && tokens[0]?.[0] !== "/") {
    throw new Error(`Expected the path to start with a step in CFI "${cfi}"`)
  }

  while (!reader.isDone()) {
    const stepsAfterLastIndirection = steps.at(-1) ?? []

    if (offset) {
      throw new Error(`Expected the offset to end the path in CFI "${cfi}"`)
    }

    const step = reader.takeStep()

    if (step) {
      stepsAfterLastIndirection.push(step)
    } else if (reader.takeIndirection()) {
      const stepsBeforeIndirection =
        steps.length === 1
          ? [...(continuedSteps ?? []), ...stepsAfterLastIndirection]
          : stepsAfterLastIndirection

      if (stepsBeforeIndirection.length === 0) {
        throw new Error(`Expected a step before "!" in CFI "${cfi}"`)
      }

      steps.push([])
    } else if (reader.isAtOffset()) {
      offset = reader.takeOffset()
    } else {
      throw new Error(
        `Expected a step or an offset before an assertion in CFI "${cfi}"`,
      )
    }
  }

  return offset ? { steps, offset } : { steps }
}

/**
 * Parse a CFI string into a structured representation
 *
 * A string that is only partly a CFI is not one, so every character has to be
 * read as part of it, in the order of the grammar (EPUB CFI 2.2). In an ID or
 * a text assertion, it also reads a `[`, `(`, `)` or `=` that is not escaped,
 * which the grammar does not allow. A path can also end at an indirection,
 * such as `epubcfi(/6/4!)`, which points at the resource the indirection leads
 * to. Whitespace around the CFI is ignored, inside or outside its `epubcfi()`.
 * It throws for:
 * - an empty CFI, or a character that cannot be part of one, such as text after
 *   the closing parenthesis or a `^` outside an assertion
 * - an `epubcfi(` or an assertion that is not closed
 * - a step or an offset without its number, or a spatial offset without its two
 *   coordinates
 * - a path that does not start with a step, or an indirection without a step
 *   before it
 * - a step, an offset or an indirection after the offset that ends a path
 * - two assertions in a row, or an assertion without a step or an offset before
 *   it
 * - a parameter outside the brackets of an assertion
 * - a text assertion with more than two values
 * - a range without one start and one end, or whose parent path has an offset
 *
 * It ignores a parameter inside an assertion that does not parse, and reads
 * the rest of the CFI (EPUB CFI 4):
 * - a parameter without a name or an `=`, or with a space in its name
 * - a parameter with an empty value
 * - a parameter with a special character that is not escaped: a second `=`, a
 *   `,` in its name, or a `[`, `(` or `)`
 * - a side bias other than `a` or `b`
 *
 * An assertion after a step is its ID assertion, and one after an offset its
 * text assertion.
 * @param cfi The CFI string to parse
 * @returns A parsed CFI
 */
export function parse(cfi: string): ParsedCfi {
  if (!cfi) {
    throw new Error("CFI string cannot be empty")
  }

  const tokens = tokenize(cfi)
  if (tokens.length === 0) {
    throw new Error("Failed to tokenize CFI string")
  }

  const commaIndices = findTokenIndices(tokens, ",")

  if (commaIndices.length === 0) {
    return parsePath(tokens, cfi)
  }

  if (commaIndices.length !== 2) {
    throw new Error(
      `Expected the range CFI "${cfi}" to have one start and one end`,
    )
  }

  // The tokens of the start and of the end begin with the comma before them.
  const [parentTokens = [], startTokens = [], endTokens = []] = splitAt(
    tokens,
    commaIndices,
  )
  const parent = parsePath(parentTokens, cfi)

  if (parent.offset) {
    throw new Error(
      `Expected the parent path of the range CFI "${cfi}" to have no offset`,
    )
  }

  const continuedSteps = parent.steps.at(-1) ?? []
  return {
    parent: parent.steps,
    start: parsePath(startTokens.slice(1), cfi, { continuedSteps }),
    end: parsePath(endTokens.slice(1), cfi, { continuedSteps }),
  }
}
