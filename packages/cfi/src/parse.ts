/**
 * EPUB Canonical Fragment Identifier (CFI) utilities
 * Based on the EPUB CFI 1.1 specification: https://idpf.org/epub/linking/cfi/epub-cfi.html
 */

import { isCFI } from "./utils.ts"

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
 * Token type for CFI parsing. The value of an assertion or of a parameter is
 * a list of strings, split at each comma that is not escaped.
 */
type CfiToken = [string, string | number | [string, ...string[]]]

/** The characters starting a token, outside an assertion. */
const TOKEN_START_CHARACTERS = ["/", ":", "~", "@", "[", "!", ","]

/**
 * The state of the tokenizer while it skips a parameter that does not parse,
 * up to the next `;` or `]`
 */
const DROPPED_PARAMETER_STATE = "dropped-parameter"

/** The number of a step or of a character offset. */
const INTEGER_TOKEN_VALUE = /^\d+$/

/** The number of a temporal or of a spatial offset. */
const DECIMAL_TOKEN_VALUE = /^\d+(\.\d+)?$/

/**
 * Tokenize a CFI string into an array of tokens. Every character is read as
 * part of a token, or it throws: see `parse`.
 * @param cfi The CFI string to tokenize
 * @returns An array of tokens
 */
function tokenize(cfi: string): CfiToken[] {
  const tokens: CfiToken[] = []
  let state: string | null = null
  let isEscaped = false
  let isInAssertion = false
  let value = ""
  let valuesBeforeComma: string[] = []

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

  const closeAssertion = (token: CfiToken | undefined) => {
    if (token) push(token)
    state = null
    value = ""
    valuesBeforeComma = []
    isInAssertion = false
  }

  /**
   * Drops the parameter being read, which does not parse (EPUB CFI 4): with
   * `;` the next one starts, with `]` the assertion ends, and any other
   * character is skipped until one of them.
   */
  const dropParameter = (char: string) => {
    value = ""
    valuesBeforeComma = []
    isEscaped = false

    if (char === ";") {
      state = ";"
    } else if (char === "]") {
      closeAssertion(undefined)
    } else {
      state = DROPPED_PARAMETER_STATE
    }
  }

  const takeValues = (): [string, ...string[]] => {
    const [firstValue, ...moreValues] = valuesBeforeComma
    valuesBeforeComma = []
    return firstValue === undefined
      ? [value]
      : [firstValue, ...moreValues, value]
  }

  const cat = (c: string) => {
    value += c
    isEscaped = false
  }

  const unwrappedCfi = unwrapCfi(cfi.trim()).trim()
  const chars = Array.from(unwrappedCfi).concat("")

  for (let i = 0; i < chars.length; i++) {
    const char = chars[i]

    if (!char) {
      if (isInAssertion) {
        throw new Error(`Expected "]" to close an assertion in CFI "${cfi}"`)
      }

      // End of string, push any pending token
      if (state === "/" || state === ":" || state === "~" || state === "@") {
        pushNumberToken(state)
      } else if (state === "!" || state === ",") {
        push([state, 0])
      }
      break
    }

    // A value of an assertion is the one place a character can be escaped
    if (char === "^" && !isEscaped && isInAssertion) {
      isEscaped = true
      continue
    }

    if (state === "!") {
      push(["!", 0])
    } else if (state === ",") {
      push([",", 0])
    } else if (state === "/" || state === ":") {
      if (/^\d$/.test(char)) {
        cat(char)
        continue
      }
      pushNumberToken(state)
    } else if (state === "~") {
      if (/^\d$/.test(char) || char === ".") {
        cat(char)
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
        cat(char)
        continue
      }
      pushNumberToken("@")
    } else if (state === DROPPED_PARAMETER_STATE) {
      if ((char === ";" || char === "]") && !isEscaped) {
        dropParameter(char)
      } else {
        isEscaped = false
      }
      continue
    } else if (state === ";") {
      // The name of a parameter: not empty and without a space, then "="
      if (char === "=" && !isEscaped && value && !value.includes(" ")) {
        state = `;${value}`
        value = ""
      } else if ((char === "=" || char === ";" || char === "]") && !isEscaped) {
        dropParameter(char)
      } else {
        cat(char)
      }
      continue
    } else if (state === "[" || state?.startsWith(";")) {
      // The values of an assertion, or of a parameter, which has no empty one
      if (
        state !== "[" &&
        (char === "," || char === ";" || char === "]") &&
        !isEscaped &&
        !value
      ) {
        dropParameter(char)
        continue
      }
      if (char === "," && !isEscaped) {
        valuesBeforeComma.push(value)
        value = ""
      } else if (char === ";" && !isEscaped) {
        push([state, takeValues()])
        state = ";"
      } else if (char === "]" && !isEscaped) {
        closeAssertion([state, takeValues()])
      } else {
        cat(char)
      }
      continue
    }

    if (TOKEN_START_CHARACTERS.includes(char)) {
      state = char
      isInAssertion = char === "["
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
  values?: string[]
  side?: CfiSideBias
  extensions?: CfiExtensions
}

const isCfiSideBias = (value: string): value is CfiSideBias =>
  value === "a" || value === "b"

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

  /**
   * The assertion after a step or an offset: the token of its values, then
   * its parameters
   */
  takeAssertion(): CfiAssertion | undefined {
    const assertion: CfiAssertion = {}
    const token = this.tokens[this.position]

    if (token?.[0] === "[" && Array.isArray(token[1])) {
      assertion.values = token[1]
      this.position++
    }

    let parameter = this.tokens[this.position]

    while (parameter?.[0].startsWith(";") && Array.isArray(parameter[1])) {
      const name = parameter[0].substring(1)

      if (name === "s") {
        const [side, ...moreSides] = parameter[1]

        // A side bias other than "a" or "b" does not parse, and is ignored
        // as any other parameter that does not parse (EPUB CFI 4).
        if (isCfiSideBias(side) && moreSides.length === 0) {
          assertion.side = side
        }
      } else {
        assertion.extensions = { ...assertion.extensions, [name]: parameter[1] }
      }

      parameter = this.tokens[++this.position]
    }

    if (this.peekTokenType() === "[") {
      throw new Error(`Expected one assertion at a time in CFI "${this.cfi}"`)
    }

    return assertion.values || assertion.side || assertion.extensions
      ? assertion
      : undefined
  }

  takeStep(): CfiStep | undefined {
    const index = this.takeNumber("/")

    if (index === undefined) return undefined

    const assertion = this.takeAssertion()
    // An ID has one value, so a comma that is not escaped is part of it.
    const id = assertion?.values?.join(",")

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
 * read as part of it, in the order of the grammar (EPUB CFI 2.2). A path can
 * also end at an indirection, such as `epubcfi(/6/4!)`, which points at the
 * resource the indirection leads to. Whitespace around the CFI is ignored, inside
 * or outside its `epubcfi()`. It throws for:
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
 * A parameter inside an assertion that does not parse is ignored, and the
 * rest of the CFI kept (EPUB CFI 4): one without a name, an `=` or a value,
 * one with a space in its name or an empty value, and a side bias other than
 * `a` or `b`.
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
