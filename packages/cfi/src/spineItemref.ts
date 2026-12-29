import { collapse } from "./collapse.ts"
import { EPUB_CFI_PACKAGE_SPINE_STEP_INDEX } from "./constants.ts"
import type { CfiExtensions, CfiStep, ParsedCfi } from "./parse.ts"
import { parse } from "./parse.ts"
import { serialize } from "./serialize.ts"
import { isParsedCfiRange } from "./utils.ts"

export type EpubCfiSpineItemref = {
  spineIndex: number
  spineId?: string
  extensions?: CfiExtensions
}

export type EpubCfiSpineItemrefUpdate = {
  spineIndex?: number
  spineId?: string
  extensions?: Record<string, CfiExtensions[string] | undefined>
}

/** An itemref is an element, so its step is 2, 4, 6, ... (EPUB CFI 3.1.1). */
const isItemrefStepIndex = (stepIndex: number) =>
  Number.isSafeInteger(stepIndex) && stepIndex >= 2 && stepIndex % 2 === 0

export const spineIndexToEpubCfiItemrefStepIndex = (spineIndex: number) => {
  const stepIndex = (spineIndex + 1) * 2
  if (!Number.isInteger(spineIndex) || !isItemrefStepIndex(stepIndex)) {
    throw new RangeError(
      `Expected a non-negative integer spine index with an exact itemref step, got ${spineIndex}`,
    )
  }
  return stepIndex
}

export const epubCfiItemrefStepIndexToSpineIndex = (stepIndex: number) => {
  if (!isItemrefStepIndex(stepIndex)) {
    throw new RangeError(
      `Expected an even itemref step of at least 2, got ${stepIndex}`,
    )
  }
  return stepIndex / 2 - 1
}

/**
 * The steps to the itemref of a spine item, in the spine of the package
 * document, as the first steps of a path that an indirection then continues
 * (EPUB CFI 3.1.1). None without a spine index.
 */
export const getStepsToSpineItemref = ({
  spineIndex,
  spineId,
}: Pick<EpubCfiSpineItemrefUpdate, "spineIndex" | "spineId">): CfiStep[][] =>
  spineIndex === undefined
    ? []
    : [
        [
          { index: EPUB_CFI_PACKAGE_SPINE_STEP_INDEX },
          {
            index: spineIndexToEpubCfiItemrefStepIndex(spineIndex),
            ...(spineId && { id: spineId }),
          },
        ],
      ]

const findSpineItemrefStep = (
  packageDocumentSteps: CfiStep[] = [],
): CfiStep | undefined => {
  if (packageDocumentSteps[0]?.index !== EPUB_CFI_PACKAGE_SPINE_STEP_INDEX) {
    return undefined
  }

  const itemrefStep = packageDocumentSteps[1]
  return itemrefStep && isItemrefStepIndex(itemrefStep.index)
    ? itemrefStep
    : undefined
}

const mergeExtensions = (
  currentExtensions: CfiExtensions | undefined,
  extensionUpdates: NonNullable<EpubCfiSpineItemrefUpdate["extensions"]>,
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

/**
 * The CFI with its spine itemref step updated. `undefined` for a CFI without
 * one, and for a range whose parent path ends before that step, such as
 * `epubcfi(/6,/4!/4/1:0,/6!/4/1:0)`: its start and its end each have one, and
 * they can differ.
 */
export const updateEpubCfiSpineItemref = (
  cfi: string,
  update: EpubCfiSpineItemrefUpdate,
) => {
  try {
    const parsed = parse(cfi)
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
