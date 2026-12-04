import type { CfiOffset, CfiPart, CfiSubpath, ParsedCfi } from "./parse.ts"
import { cfiEscape } from "./utils.ts"

function serializeExtensionParameters(
  extensions: Record<string, string>,
): string {
  return Object.entries(extensions)
    .map(([key, value]) => `;${key}=${cfiEscape(value)}`)
    .join("")
}

/**
 * Serialize an offset and the assertion written after it
 * @param extensions The extensions for the assertion after the offset: none
 * when the step wrote them in its ID assertion.
 */
function serializeOffset(
  offset: CfiOffset,
  extensions: Record<string, string> | undefined,
): string {
  let result = ""

  // Handle character offset
  if (offset.offset !== undefined) {
    result += `:${offset.offset}`
  }

  // Handle temporal offset
  if (offset.temporal !== undefined) {
    result += `~${offset.temporal}`
  }

  // Handle spatial offset
  if (offset.spatial && offset.spatial.length > 0) {
    result += `@${offset.spatial.join(":")}`
  }

  // Handle text assertions, side bias and extensions in brackets
  const inBrackets: string[] = []

  if (offset.text && offset.text.length > 0) {
    inBrackets.push(offset.text.map(cfiEscape).join(","))
  }

  if (offset.side) {
    inBrackets.push(`;s=${offset.side}`)
  }

  if (extensions && Object.keys(extensions).length > 0) {
    inBrackets.push(serializeExtensionParameters(extensions))
  }

  // Add bracketed attributes if any
  if (inBrackets.length > 0) {
    result += `[${inBrackets.join("")}]`
  }

  return result
}

/**
 * Serialize a single CFI part into a string
 * @param part The CFI part to serialize
 * @returns The serialized string representation
 */
function serializePart(part: CfiPart): string {
  let result = `/${part.index}`

  if (part.id) {
    result += `[${cfiEscape(part.id)}${serializeExtensionParameters(part.extensions ?? {})}]`
  }

  return result + serializeOffset(part, part.id ? undefined : part.extensions)
}

/**
 * Serialize a single CFI path into a string
 * @param path The CFI path to serialize
 * @returns The serialized string representation
 */
function serializePath(path: CfiPart[]): string {
  return path.map((part) => serializePart(part)).join("")
}

/**
 * Serialize CFI paths split at each indirection
 */
function serializePaths(paths: CfiPart[][]): string {
  return paths.map(serializePath).join("!")
}

/**
 * Serialize the start or the end subpath of a range as it was written: its
 * paths, or its offset.
 */
function serializeSubpath(subpath: CfiSubpath): string {
  return Array.isArray(subpath)
    ? serializePaths(subpath)
    : serializeOffset(subpath, subpath.extensions)
}

/**
 * Serialize a parsed CFI into a string
 * @param parsed The parsed CFI to serialize
 * @returns The serialized CFI string
 */
export function serialize(parsed: ParsedCfi): string {
  if (Array.isArray(parsed)) {
    // Handle simple CFI or CFI with indirections
    return `epubcfi(${serializePaths(parsed)})`
  }

  // Handle CFI range
  return `epubcfi(${serializePaths(parsed.parent)},${serializeSubpath(parsed.start)},${serializeSubpath(parsed.end)})`
}
