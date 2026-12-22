/**
 * EPUB Canonical Fragment Identifier (CFI) utilities
 * Based on the EPUB CFI 1.1 specification: https://idpf.org/epub/linking/cfi/epub-cfi.html
 */

import { isCFI, isCfiSideBias, isParameterTheGrammarAllows } from "./utils.ts"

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
      /**
       * The text assertion, which only follows a character offset (EPUB CFI
       * 3.1.8): the text before the point, and the text after it. Each is as
       * written, without its escapes and not trimmed.
       */
      text?: [before: string, after?: string]
      temporal?: never
      spatial?: never
    }
  | {
      character?: never
      text?: never
      /** The temporal offset in seconds (`~`). */
      temporal: number
      spatial?: [x: number, y: number]
    }
  | {
      character?: never
      text?: never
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

/** The number of a step or of a character offset (EPUB CFI 2.2, `integer`). */
const INTEGER = /^(?:0|[1-9]\d*)(?![\d.])/

/**
 * The number of a temporal or of a spatial offset (EPUB CFI 2.2, `number`).
 * Its fraction does not end with a zero.
 */
const NUMBER = /^(?:0|[1-9]\d*)(?:\.\d*[1-9])?(?![\d.])/

/** The name or a value of a parameter (EPUB CFI 2.2, `value`). */
const PARAMETER_VALUE = /^(?:\^[\s\S]|[^[\]^,();=])*/

/**
 * An ID or a text in an assertion. It also reads a `[`, `(`, `)` or `=` that
 * is not escaped, which the grammar does not allow.
 */
const ID_OR_TEXT = /^(?:\^[\s\S]|[^\]^,;])*/

/** The characters up to the `;` or `]` that ends a parameter. */
const REST_OF_PARAMETER = /^(?:\^[\s\S]|[^\]^;])*/

type CfiParameters = {
  side?: CfiSideBias
  extensions?: CfiExtensions
}

type CfiAssertion = CfiParameters & {
  /** Empty without an assertion, or when nothing is before its parameters. */
  values: string[]
}

/** Reads the characters of a CFI in order, by the grammar (EPUB CFI 2.2). */
class CfiReader {
  private readonly unwrappedCfi: string
  private unread: string

  constructor(private readonly cfi: string) {
    this.unwrappedCfi = unwrapCfi(cfi.trim()).trim()
    this.unread = this.unwrappedCfi
  }

  /** `fragment`: a path, or the parent path of a range and the range. */
  takeCfi(): ParsedCfi {
    if (!this.unread.startsWith("/")) {
      throw new Error(
        `Expected the path to start with a step in CFI "${this.cfi}"`,
      )
    }

    const path = this.takeLocalPath()
    const parsedCfi = this.takeCharacter(",") ? this.takeRange(path) : path

    this.expectNoUnreadCharacter()

    return parsedCfi
  }

  private expectNoUnreadCharacter() {
    const [unexpectedCharacter] = this.unread

    if (unexpectedCharacter === undefined) return

    const charactersBefore = this.unwrappedCfi.slice(0, -this.unread.length)

    throw new Error(
      `Unexpected character "${unexpectedCharacter}" after "${charactersBefore}" in CFI "${this.cfi}"`,
    )
  }

  /** `range`, after its first comma. */
  private takeRange({ steps: parent, offset }: CfiPath): CfiRange {
    if (offset) {
      throw new Error(
        `Expected the parent path of the range CFI "${this.cfi}" to have no offset`,
      )
    }

    const continuedSteps = parent.at(-1)
    const start = this.takeLocalPath(continuedSteps)

    if (!this.takeCharacter(",")) {
      this.expectNoUnreadCharacter()

      throw new Error(
        `Expected the range CFI "${this.cfi}" to have one start and one end`,
      )
    }

    const end = this.takeLocalPath(continuedSteps)
    const lastStepOrOffset = end.offset ?? end.steps.at(-1)?.at(-1)

    if (lastStepOrOffset?.side !== undefined) {
      throw new Error(
        `Expected the range CFI "${this.cfi}" to have no side bias`,
      )
    }

    return { parent, start, end }
  }

  /**
   * `local_path`: steps, then an offset, or an indirection and the path after
   * it. The start and the end of a range continue the last steps of its parent
   * path, so each can start with an offset or an indirection.
   */
  private takeLocalPath(continuedSteps: CfiStep[] = []): CfiPath {
    const steps = this.takeSteps()

    if (!this.takeCharacter("!")) {
      const offset = this.takeOffset()

      return { steps: [steps], ...(offset && { offset }) }
    }

    if (continuedSteps.length === 0 && steps.length === 0) {
      throw new Error(`Expected a step before "!" in CFI "${this.cfi}"`)
    }

    const pathAfterIndirection = this.takeLocalPath()

    return {
      ...pathAfterIndirection,
      steps: [steps, ...pathAfterIndirection.steps],
    }
  }

  private takeSteps(): CfiStep[] {
    const steps: CfiStep[] = []
    let index = this.takeNumber("/", INTEGER)

    while (index !== undefined) {
      const { values, ...parameters } = this.takeAssertion()
      // An ID has one value, so a comma that is not escaped is part of it.
      const id = values.join(",")

      steps.push({ index, ...(id && { id }), ...parameters })
      index = this.takeNumber("/", INTEGER)
    }

    return steps
  }

  private takeOffset(): CfiOffset | undefined {
    return this.takeCharacterOffset() ?? this.takeTemporalOrSpatialOffset()
  }

  private takeCharacterOffset(): CfiOffset | undefined {
    const character = this.takeNumber(":", INTEGER)

    if (character === undefined) return undefined

    const { values, ...parameters } = this.takeAssertion()
    const [before, after, ...moreValues] = values

    if (moreValues.length > 0) {
      throw new Error(
        `Expected a text assertion to have the text before the point and the text after it, at most, in CFI "${this.cfi}"`,
      )
    }

    return {
      character,
      ...(before !== undefined && {
        text: after === undefined ? [before] : [before, after],
      }),
      ...parameters,
    }
  }

  private takeTemporalOrSpatialOffset(): CfiOffset | undefined {
    const temporal = this.takeNumber("~", NUMBER)
    const spatial = this.takeSpatialPosition()

    if (temporal !== undefined) {
      return {
        temporal,
        ...(spatial && { spatial }),
        ...this.takeAssertionWithoutText(),
      }
    }

    return spatial && { spatial, ...this.takeAssertionWithoutText() }
  }

  private takeSpatialPosition(): [x: number, y: number] | undefined {
    const x = this.takeNumber("@", NUMBER)

    if (x === undefined) return undefined

    const y = this.takeNumber(":", NUMBER)

    if (y === undefined) {
      throw new Error(
        `Expected the spatial offset to have two coordinates in CFI "${this.cfi}"`,
      )
    }

    return [x, y]
  }

  /** The `assertion` after a step or an offset, with its brackets. */
  private takeAssertion(): CfiAssertion {
    if (!this.takeCharacter("[")) return { values: [] }

    const values = this.takeValues(ID_OR_TEXT)
    const isWithoutValue = values.length === 1 && values[0] === ""
    const parameters = this.takeParameters()

    if (!this.takeCharacter("]")) {
      throw new Error(`Expected "]" to close an assertion in CFI "${this.cfi}"`)
    }

    if (parameters.side !== undefined && this.unread !== "") {
      throw new Error(
        `Expected the side bias to be at the end of the CFI "${this.cfi}"`,
      )
    }

    return { values: isWithoutValue ? [] : values, ...parameters }
  }

  private takeAssertionWithoutText(): CfiParameters {
    const { values, ...parameters } = this.takeAssertion()

    if (values.length > 0) {
      throw new Error(
        `Expected a text assertion to follow a character offset in CFI "${this.cfi}"`,
      )
    }

    return parameters
  }

  private takeParameters(): CfiParameters {
    const parameters: CfiParameters = {}

    while (this.takeCharacter(";")) {
      const parameter = this.takeParameter()

      if (!parameter) continue

      const [name, values] = parameter
      const [side, ...moreSides] = values

      if (name !== "s") {
        parameters.extensions = { ...parameters.extensions, [name]: values }
      } else if (isCfiSideBias(side) && moreSides.length === 0) {
        parameters.side = side
      }
    }

    return parameters
  }

  /**
   * `parameter`, after its `;`. `undefined` for a parameter that does not
   * parse, which the CFI ignores (EPUB CFI 4).
   */
  private takeParameter():
    | [name: string, values: CfiExtensions[string]]
    | undefined {
    const name = this.takeValue(PARAMETER_VALUE)
    const values = this.takeCharacter("=")
      ? this.takeValues(PARAMETER_VALUE)
      : undefined
    const unreadableCharacters = this.takeMatch(REST_OF_PARAMETER)

    return values &&
      unreadableCharacters === "" &&
      isParameterTheGrammarAllows(name, values)
      ? [name, values]
      : undefined
  }

  /** Values, split at each comma that is not escaped. */
  private takeValues(format: RegExp): [string, ...string[]] {
    const values: [string, ...string[]] = [this.takeValue(format)]

    while (this.takeCharacter(",")) values.push(this.takeValue(format))

    return values
  }

  /** A value, without its escapes. */
  private takeValue(format: RegExp): string {
    return this.takeMatch(format).replace(/\^([\s\S])/gu, "$1")
  }

  /** The number after `character`, or `undefined` without that character. */
  private takeNumber(character: string, format: RegExp): number | undefined {
    if (!this.takeCharacter(character)) return undefined

    const digits = this.takeMatch(format)

    if (digits === "") {
      throw new Error(
        `Expected a number after "${character}", without extra zeros, in CFI "${this.cfi}"`,
      )
    }

    return Number(digits)
  }

  private takeCharacter(character: string): boolean {
    const isNext = this.unread.startsWith(character)

    if (isNext) this.unread = this.unread.slice(character.length)

    return isNext
  }

  private takeMatch(format: RegExp): string {
    const [match = ""] = this.unread.match(format) ?? []

    this.unread = this.unread.slice(match.length)

    return match
  }
}

/**
 * Parse a CFI string into a structured representation
 *
 * A string that is only partly a CFI is not one, so every character has to be
 * read as part of it, in the order of the grammar (EPUB CFI 2.2). It also reads
 * some forms that the grammar does not allow:
 * - an ID or a text assertion with an empty value, with an escape that its
 *   character does not need, or with a `[`, `(`, `)` or `=` that is not escaped
 * - an ID with commas that are not escaped, such as `/4[a,b,c]`: they are part
 *   of the ID
 * - a path that ends at an indirection, such as `epubcfi(/6/4!)`, which points
 *   at the resource the indirection leads to
 * - a CFI without its `epubcfi()`, or with whitespace around it, inside or
 *   outside its `epubcfi()`
 *
 * It throws for:
 * - an empty CFI, or a character that cannot be part of one, such as text after
 *   the closing parenthesis or a `^` outside an assertion
 * - an `epubcfi(` or an assertion that is not closed
 * - a step or an offset without its number, or a spatial offset without its two
 *   coordinates
 * - a number with a leading zero, or with a zero at the end of its fraction
 * - a path that does not start with a step, or an indirection without a step
 *   before it
 * - a step, an offset or an indirection after the offset that ends a path
 * - two assertions in a row, or an assertion without a step or an offset before
 *   it
 * - a parameter outside the brackets of an assertion
 * - a text assertion with more than two values, or after a temporal or a
 *   spatial offset (EPUB CFI 3.1.8)
 * - a side bias before the end of the CFI (EPUB CFI 3.1.9), or in a range (EPUB
 *   CFI 3.4)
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
 * An assertion after a step is its ID assertion, and one after a character
 * offset its text assertion.
 * @param cfi The CFI string to parse
 * @returns A parsed CFI
 */
export function parse(cfi: string): ParsedCfi {
  return new CfiReader(cfi).takeCfi()
}
