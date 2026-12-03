/**
 * EPUB Canonical Fragment Identifier (CFI) utilities
 * Based on the EPUB CFI 1.1 specification: https://idpf.org/epub/linking/cfi/epub-cfi.html
 */

import { isCFI } from "./utils.ts"

/**
 * What can end a path after its last step (EPUB CFI 2.2, `offset`): a
 * character, temporal or spatial offset, and the assertion after it.
 */
export interface CfiOffset {
  /** The character offset (`:`). */
  offset?: number
  temporal?: number
  spatial?: number[]
  /**
   * The values of the text assertion, split at each comma that is not
   * escaped. Each value is as written, without its escapes and not trimmed.
   */
  text?: string[]
  side?: string
  /**
   * Extension parameters, from the assertion after the offset, or after the
   * step of a `CfiPart`
   *
   * The EPUB CFI spec allows for extension parameters to be attached to any step in the path.
   * These are key-value pairs that provide additional information or metadata.
   * For example, in /6/4[chap01ref]!/4[body01]/10[para05]/2/1:3[;vnd.example.param=value],
   * the extension parameter is "vnd.example.param" with value "value".
   */
  extensions?: Record<string, string>
}

/**
 * A step of a CFI path (`/`), with its ID assertion, and the offset that ends
 * the path at this step, if it does.
 */
export interface CfiPart extends CfiOffset {
  index: number
  id?: string
}

/**
 * The start or the end subpath of a range (EPUB CFI 3.4). It continues the
 * parent path: the point the range starts or ends at is the parent path
 * followed by the subpath, which `collapse` gives.
 *
 * - A subpath with steps is written as a path: `,/2/1:3` is
 *   `[[{ index: 2 }, { index: 1, offset: 3 }]]`. Its first path continues
 *   the last path of the parent, so one that starts with an indirection,
 *   `,!/4/1:0`, starts with an empty path. An empty subpath is `[[]]`.
 * - A subpath that is only an offset, `,:3`, is that offset: `{ offset: 3 }`.
 *   It ends the last step of the parent path.
 */
export type CfiSubpath = CfiPart[][] | CfiOffset

/**
 * A parsed CFI range: its parent path, and the start and end subpaths that
 * follow it (EPUB CFI 3.4).
 */
export interface CfiRange {
  parent: CfiPart[][]
  start: CfiSubpath
  end: CfiSubpath
}

/**
 * A parsed CFI: a point, as its paths split at each indirection (`!`), or a
 * range.
 */
export type ParsedCfi = CfiPart[][] | CfiRange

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
 * Token type for CFI parsing. The value of an assertion is its values, split
 * at each comma that is not escaped.
 */
type CfiToken = [string, string | number | string[]]

/** The characters starting a token, outside an assertion. */
const TOKEN_START_CHARACTERS = ["/", ":", "~", "@", "[", "!", ","]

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
  let assertionValuesBeforeComma: string[] = []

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

  const closeAssertion = (token: CfiToken) => {
    push(token)
    isInAssertion = false
  }

  const takeAssertionValues = () => {
    const assertionValues = [...assertionValuesBeforeComma, value]
    assertionValuesBeforeComma = []
    return assertionValues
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
      } else if (state === ";" || state?.startsWith(";")) {
        push([state, value])
      } else if (state === "!") {
        // Make sure to push the '!' token at the end of the string
        push(["!", 0])
      }
      break
    }

    // Handle escape characters
    if (char === "^" && !isEscaped) {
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
    } else if (state === "[") {
      if (char === "," && !isEscaped) {
        assertionValuesBeforeComma.push(value)
        value = ""
      } else if (char === ";" && !isEscaped) {
        push(["[", takeAssertionValues()])
        state = ";"
      } else if (char === "]" && !isEscaped) {
        closeAssertion(["[", takeAssertionValues()])
      } else {
        cat(char)
      }
      continue
    } else if (state === ";") {
      // Handle extension parameter key
      if (char === "=" && !isEscaped) {
        state = `;${value}`
        value = ""
      } else if (char === ";" && !isEscaped) {
        push([state, value])
        state = ";"
      } else if (char === "]" && !isEscaped) {
        closeAssertion([state, value])
      } else {
        cat(char)
      }
      continue
    } else if (state?.startsWith(";")) {
      // Handle extension parameter value
      if (char === ";" && !isEscaped) {
        push([state, value])
        state = ";"
      } else if (char === "]" && !isEscaped) {
        closeAssertion([state, value])
      } else {
        cat(char)
      }
      continue
    } else if (state === null && char === ";") {
      // Handle standalone extension parameters (not inside brackets)
      state = ";"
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
function findTokenIndices(
  tokens: CfiToken[] | undefined,
  type: string,
): number[] {
  if (!tokens) {
    return []
  }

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

/**
 * Whether the assertion right after a step is the step's ID assertion. The
 * parser guesses from the characters of the assertion: one value, not empty,
 * with no space, and shorter than 50 characters.
 */
const isIdAssertion = (
  token: CfiToken | undefined,
): token is ["[", [string]] => {
  if (token?.[0] !== "[" || !Array.isArray(token[1])) return false

  const [id, ...valuesAfterComma] = token[1]

  return (
    !!id && valuesAfterComma.length === 0 && !id.includes(" ") && id.length < 50
  )
}

/**
 * Parse the tokens after a step and its ID, or the tokens of a subpath that is
 * only an offset. An assertion here is a text assertion: only a step has an ID.
 */
function parseOffset(tokens: CfiToken[]): CfiOffset {
  const offset: CfiOffset = {}

  for (const [type, value] of tokens) {
    if (typeof value === "number") {
      if (type === ":") {
        offset.offset = value
      } else if (type === "~") {
        offset.temporal = value
      } else if (type === "@") {
        offset.spatial = (offset.spatial ?? []).concat(value)
      }
    } else if (Array.isArray(value)) {
      // An assertion that starts with its parameters holds no text.
      if (value.length > 1 || value[0]) {
        offset.text = value
      }
    } else if (type === ";s") {
      offset.side = value
    } else if (type.startsWith(";")) {
      offset.extensions = { ...offset.extensions, [type.substring(1)]: value }
    }
  }

  return offset
}

/**
 * Parse the steps of a path, up to an indirection, each with the offset that
 * ends the path at it. It drops the tokens before the first step, such as the
 * `!` that starts a path.
 */
function parsePart(tokens: CfiToken[]): CfiPart[] {
  const steps: { index: number; tokensAfterStep: CfiToken[] }[] = []

  for (const token of tokens) {
    const [type, value] = token

    if (type === "/" && typeof value === "number") {
      steps.push({ index: value, tokensAfterStep: [] })
    } else {
      steps.at(-1)?.tokensAfterStep.push(token)
    }
  }

  return steps.map(({ index, tokensAfterStep }) => {
    const [assertionAfterStep] = tokensAfterStep

    if (isIdAssertion(assertionAfterStep)) {
      return {
        index,
        id: assertionAfterStep[1][0],
        ...parseOffset(tokensAfterStep.slice(1)),
      }
    }

    return { index, ...parseOffset(tokensAfterStep) }
  })
}

/**
 * Parse a CFI with indirections
 * @param tokens The tokens to parse
 * @returns An array of arrays of CFI parts
 */
function parseIndirection(tokens: CfiToken[]): CfiPart[][] {
  const indirectionIndices = findTokenIndices(tokens, "!")

  return splitAt(tokens, indirectionIndices).map(parsePart)
}

function parseSubpath(tokens: CfiToken[]): CfiSubpath {
  const [firstToken] = tokens

  return firstToken && OFFSET_TOKEN_TYPES.includes(firstToken[0])
    ? parseOffset(tokens)
    : parseIndirection(tokens)
}

/**
 * Parse a CFI string into a structured representation
 *
 * A string that is only partly a CFI is not one, so every character has to be
 * read as part of it. It throws for a character that cannot be, such as text
 * after the closing parenthesis, for an `epubcfi(` or an assertion never
 * closed, for a step or an offset without its number, and for a range without
 * one start and one end. It does not check that the parts come in an order the
 * specification allows.
 * @param cfi The CFI string to parse
 * @returns A parsed CFI
 */
export function parse(cfi: string): ParsedCfi {
  if (!cfi) {
    throw new Error("CFI string cannot be empty")
  }

  const tokens = tokenize(cfi)
  if (!tokens || tokens.length === 0) {
    throw new Error("Failed to tokenize CFI string")
  }

  const commaIndices = findTokenIndices(tokens, ",")

  if (commaIndices.length === 0) {
    return parseIndirection(tokens)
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

  return {
    parent: parseIndirection(parentTokens),
    start: parseSubpath(startTokens.slice(1)),
    end: parseSubpath(endTokens.slice(1)),
  }
}
