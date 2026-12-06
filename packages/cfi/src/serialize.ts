import type {
  CfiExtensions,
  CfiOffset,
  CfiPath,
  CfiSideBias,
  CfiStep,
  ParsedCfi,
} from "./parse.ts"
import {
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

function serializeStep(step: CfiStep): string {
  return `/${step.index}${serializeAssertion(cfiEscape(step.id ?? ""), step.side, step.extensions)}`
}

function serializeOffset(offset: CfiOffset): string {
  let result = ""

  if (offset.character !== undefined) {
    result += `:${offset.character}`
  }

  if (offset.temporal !== undefined) {
    result += `~${offset.temporal}`
  }

  if (offset.spatial) {
    result += `@${offset.spatial.join(":")}`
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
