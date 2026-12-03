import { collapse } from "./collapse.ts"
import { EPUB_CFI_PACKAGE_SPINE_STEP_INDEX } from "./constants.ts"
import type { CfiStep, ParsedCfi } from "./parse.ts"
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

/**
 * The spine itemref step among the steps in the package document, the steps
 * before the first indirection
 */
const findSpineItemrefStep = (
  packageDocumentSteps: CfiStep[] | undefined,
): CfiStep | undefined => {
  if (packageDocumentSteps?.[0]?.index !== EPUB_CFI_PACKAGE_SPINE_STEP_INDEX) {
    return undefined
  }

  return packageDocumentSteps[1]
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
 * The spine item a CFI is in, from its spine itemref step. A range is read
 * from the point it starts at, as its parent path can end before that step,
 * such as `epubcfi(/6,/4!/4/1:0,/6!/4/1:0)`.
 */
export const getEpubCfiSpineItemref = (
  cfi: string | ParsedCfi,
): EpubCfiSpineItemref | undefined => {
  try {
    const parsed = typeof cfi === "string" ? parse(cfi) : cfi
    const spineItemrefStep = findSpineItemrefStep(collapse(parsed).steps[0])

    if (!spineItemrefStep) return undefined

    return {
      spineIndex: epubCfiItemrefStepIndexToSpineIndex(spineItemrefStep.index),
      spineId: spineItemrefStep.id,
      extensions: spineItemrefStep.extensions,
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
    // A range whose parent path ends before the spine itemref step has one in
    // its start and one in its end, which can differ. It is not updated.
    const spineItemrefStep = findSpineItemrefStep(
      isParsedCfiRange(parsed) ? parsed.parent[0] : parsed.steps[0],
    )

    if (!spineItemrefStep) return undefined

    if (update.spineIndex !== undefined) {
      spineItemrefStep.index = spineIndexToEpubCfiItemrefStepIndex(
        update.spineIndex,
      )
    }

    if (update.spineId !== undefined) {
      spineItemrefStep.id = update.spineId
    }

    if (update.extensions !== undefined) {
      spineItemrefStep.extensions = mergeExtensions(
        spineItemrefStep.extensions,
        update.extensions,
      )
    }

    return serialize(parsed)
  } catch {
    return undefined
  }
}
