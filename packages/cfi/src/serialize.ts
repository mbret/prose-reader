import type {
  CfiExtensions,
  CfiOffset,
  CfiPath,
  CfiStep,
  ParsedCfi,
} from "./parse.ts"
import { cfiEscape, isParsedCfiRange } from "./utils.ts"

/**
 * Serialize an assertion: its values, then its side bias and its extension
 * parameters. Nothing when it has none of them.
 */
function serializeAssertion(
  values: string,
  side: string | undefined,
  extensions: CfiExtensions | undefined,
): string {
  const parameters = Object.entries(extensions ?? {})
    .map(
      ([name, parameterValues]) =>
        `;${cfiEscape(name)}=${parameterValues.map(cfiEscape).join(",")}`,
    )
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
