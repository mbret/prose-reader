export { collapse } from "./collapse.ts"
export { compare } from "./compare.ts"
export * from "./constants.ts"
export { type DomPosition, generate } from "./generate.ts"
export {
  type CfiExtensions,
  type CfiOffset,
  type CfiPath,
  type CfiRange,
  type CfiSideBias,
  type CfiStep,
  type ParsedCfi,
  parse,
} from "./parse.ts"
export { resolve } from "./resolve.ts"
export { serialize } from "./serialize.ts"
export {
  type EpubCfiSpineItemref,
  type EpubCfiSpineItemrefUpdate,
  epubCfiItemrefStepIndexToSpineIndex,
  getEpubCfiSpineItemref,
  spineIndexToEpubCfiItemrefStepIndex,
  updateEpubCfiSpineItemref,
} from "./spineItemref.ts"
export { isIndirectionOnly, isParsedCfiRange } from "./utils.ts"
