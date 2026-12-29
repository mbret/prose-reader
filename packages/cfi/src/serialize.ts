import type {
  CfiExtensions,
  CfiOffset,
  CfiPath,
  CfiSideBias,
  CfiStep,
  ParsedCfi,
} from "./parse.ts"
import {
  assertSpatialOffset,
  cfiEscape,
  isCfiSideBias,
  isParameterTheGrammarAllows,
  isParsedCfiRange,
} from "./utils.ts"

/**
 * Serialize an extension parameter. It throws for one that `parse` would not
 * read as the same parameter, or that the grammar does not allow (EPUB CFI
 * 2.2, `parameter`): a name that is empty, is `s` (the side bias) or has a
 * space, or no value, or an empty value.
 */
function serializeParameter([name, values]: [
  string,
  CfiExtensions[string],
]): string {
  if (name === "s" || !isParameterTheGrammarAllows(name, values)) {
    throw new Error(
      `Expected the extension parameter "${name}" to have a name without a space other than "s", and values that are not empty`,
    )
  }

  return `;${cfiEscape(name)}=${values.map(cfiEscape).join(",")}`
}

/**
 * Serialize an assertion: its values, then its side bias and its extension
 * parameters. Nothing when it has none of them. It throws for a side bias
 * other than `a` or `b`.
 */
function serializeAssertion(
  values: string,
  side: CfiSideBias | undefined,
  extensions: CfiExtensions | undefined,
): string {
  if (side !== undefined && !isCfiSideBias(side)) {
    throw new Error(`Expected the side bias "${side}" to be "a" or "b"`)
  }

  const parameters = Object.entries(extensions ?? {})
    .map(serializeParameter)
    .join("")
  const sideBias = side === undefined ? "" : `;s=${side}`

  return values || sideBias || parameters
    ? `[${values}${sideBias}${parameters}]`
    : ""
}

/** EPUB CFI 2.2 allows neither signs nor exponents in a number. */
function serializeNumber(value: number): string {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(
      `Expected a finite non-negative CFI number, got ${value}`,
    )
  }

  const decimal = String(value)
  const exponentStart = decimal.indexOf("e")
  if (exponentStart === -1) return decimal

  // Keep the shortest round-tripping digits. JavaScript uses an exponent
  // only below 1e-6 or from 1e21, so the point falls outside those digits.
  const digits = decimal.slice(0, exponentStart).replace(".", "")
  const exponent = Number(decimal.slice(exponentStart + 1))
  return exponent < 0
    ? `0.${"0".repeat(-exponent - 1)}${digits}`
    : digits.padEnd(exponent + 1, "0")
}

function serializeInteger(value: number): string {
  if (!Number.isInteger(value)) {
    throw new RangeError(
      `Expected an integer for a step or character offset, got ${value}`,
    )
  }
  return serializeNumber(value)
}

function serializeStep(step: CfiStep): string {
  return `/${serializeInteger(step.index)}${serializeAssertion(cfiEscape(step.id ?? ""), step.side, step.extensions)}`
}

function serializeOffset(offset: CfiOffset): string {
  let result = ""

  if (offset.character !== undefined) {
    result += `:${serializeInteger(offset.character)}`
  }

  if (offset.temporal !== undefined) {
    result += `~${serializeNumber(offset.temporal)}`
  }

  if (offset.spatial) {
    const [x, y] = offset.spatial
    assertSpatialOffset(x, y)
    result += `@${serializeNumber(x)}:${serializeNumber(y)}`
  }

  const text =
    offset.text?.map((value = "") => cfiEscape(value)).join(",") ?? ""

  return result + serializeAssertion(text, offset.side, offset.extensions)
}

/**
 * Serialize steps split at each indirection
 */
function serializeSteps(steps: CfiStep[][]): string {
  return steps
    .map((stepsBetweenIndirections) =>
      stepsBetweenIndirections.map(serializeStep).join(""),
    )
    .join("!")
}

function serializePath(path: CfiPath): string {
  return (
    serializeSteps(path.steps) +
    (path.offset ? serializeOffset(path.offset) : "")
  )
}

/**
 * Serialize a parsed CFI into a string
 * @param parsed The parsed CFI to serialize
 * @returns The serialized CFI string
 */
export function serialize(parsed: ParsedCfi): string {
  if (isParsedCfiRange(parsed)) {
    return `epubcfi(${serializeSteps(parsed.parent)},${serializePath(parsed.start)},${serializePath(parsed.end)})`
  }

  return `epubcfi(${serializePath(parsed)})`
}
