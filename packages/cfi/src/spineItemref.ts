import { EPUB_CFI_PACKAGE_SPINE_STEP_INDEX } from "./constants.ts"
import type { CfiPart, ParsedCfi } from "./parse.ts"
import { parse } from "./parse.ts"
import { serialize } from "./serialize.ts"
import { isParsedCfiRange } from "./utils.ts"

export type EpubCfiSpineItemref = {
  spineIndex: number
  spineId?: string
  extensions?: Record<string, string>
}

export type EpubCfiSpineItemrefUpdate = {
  spineIndex?: number
  spineId?: string
  extensions?: Record<string, string | undefined>
}

export const spineIndexToEpubCfiItemrefStepIndex = (spineIndex: number) =>
  (spineIndex + 1) * 2

export const epubCfiItemrefStepIndexToSpineIndex = (stepIndex: number) =>
  stepIndex / 2 - 1

const getFirstPackageDocumentPath = (parsed: ParsedCfi) => {
  return isParsedCfiRange(parsed) ? parsed.parent[0] : parsed[0]
}

const getSpineItemrefPart = (parsed: ParsedCfi): CfiPart | undefined => {
  const path = getFirstPackageDocumentPath(parsed)

  if (path?.[0]?.index !== EPUB_CFI_PACKAGE_SPINE_STEP_INDEX) return undefined

  return path[1]
}

const mergeExtensions = (
  currentExtensions: Record<string, string> | undefined,
  extensionUpdates: Record<string, string | undefined>,
) => {
  const nextExtensions = { ...currentExtensions }

  for (const [name, value] of Object.entries(extensionUpdates)) {
    if (value === undefined) {
      delete nextExtensions[name]
    } else {
      nextExtensions[name] = value
    }
  }

  return Object.keys(nextExtensions).length > 0 ? nextExtensions : undefined
}

/**
 * Per the EPUB CFI 1.1 spec, the assertion after the spine itemref step is an
 * `id_assertion`: the IDREF of the `<itemref>` element. `parse` guesses an ID
 * from the characters of an assertion. So a spine ID with a space, with a
 * comma that is not escaped, or of 50 characters or more, comes back as the
 * values of a text assertion. The join puts those values back together.
 */
const readSpineIdFromPart = (part: CfiPart): string | undefined => {
  if (part.id !== undefined) return part.id

  if (!part.text || part.text.length === 0) return undefined

  return part.text.join(",")
}

export const getEpubCfiSpineItemref = (
  cfi: string | ParsedCfi,
): EpubCfiSpineItemref | undefined => {
  try {
    const spineItemPart = getSpineItemrefPart(
      typeof cfi === "string" ? parse(cfi) : cfi,
    )

    if (!spineItemPart) return undefined

    return {
      spineIndex: epubCfiItemrefStepIndexToSpineIndex(spineItemPart.index),
      spineId: readSpineIdFromPart(spineItemPart),
      extensions: spineItemPart.extensions,
    }
  } catch {
    return undefined
  }
}

export const updateEpubCfiSpineItemref = (
  cfi: string,
  update: EpubCfiSpineItemrefUpdate,
) => {
  try {
    const parsed = parse(cfi)
    const spineItemPart = getSpineItemrefPart(parsed)

    if (!spineItemPart) return undefined

    if (update.spineIndex !== undefined) {
      spineItemPart.index = spineIndexToEpubCfiItemrefStepIndex(
        update.spineIndex,
      )
    }

    if (update.spineId !== undefined) {
      spineItemPart.id = update.spineId
      spineItemPart.text = undefined
      spineItemPart.side = undefined
    }

    if (update.extensions !== undefined) {
      spineItemPart.extensions = mergeExtensions(
        spineItemPart.extensions,
        update.extensions,
      )
    }

    return serialize(parsed)
  } catch {
    return undefined
  }
}
