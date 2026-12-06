import type { Manifest } from "@prose-reader/shared"
import type { HookManager } from "../hooks/HookManager.ts"
import type { NodePosition } from "../navigation/types.ts"
import { Report } from "../report.ts"
import type { PageEntry } from "../spine/Pages.ts"
import type { SpineItemsManager } from "../spine/SpineItemsManager.ts"
import {
  generateCfiForSpineItemPage as generateBaseCfiForSpineItemPage,
  generateCfiFromRange as generateBaseCfiFromRange,
  generateRootCfi as generateBaseRootCfi,
} from "./generate.ts"
import { type ProseParsedCfi, parseCfi as parseBaseCfi } from "./parse.ts"
import { resolveCfi as resolveBaseCfi } from "./resolve.ts"

export type CfiGenerateHookParams = {
  cfi: string
  spineItem: Manifest["spineItems"][number]
}

export type CfiResolveHookParams = {
  cfi: string
}

export type CfiTransformHook<Params extends { cfi: string }> = (
  params: Params,
) => string | undefined

export class CfiManager {
  public constructor(
    private hookManager: HookManager,
    private spineItemsManager: SpineItemsManager,
  ) {}

  public transformForResolve = (cfi: string) => {
    const { finalParams } = this.hookManager.executeSequential(
      "cfi.beforeResolve",
      { cfi },
      (params, transformedCfi) => ({
        cfi: transformedCfi ?? params.cfi,
      }),
    )

    return finalParams.cfi
  }

  /**
   * Reads a cfi, as the `cfi.beforeResolve` hooks transform it: its parsed
   * form, the index of the spine item it names, whether it is a range, and
   * whether it names only its item. It returns `undefined` for a cfi that
   * cannot be read, such as a stored string that is not a cfi.
   *
   * `resolveCfi` takes what it returns, so a cfi read once is not read again.
   */
  public parseCfi = (cfi: string): ProseParsedCfi | undefined => {
    return parseBaseCfi(this.transformForResolve(cfi))
  }

  /** A cfi as `parseCfi` reads it, given as a string or already read. */
  private readCfi = (cfi: string | ProseParsedCfi) =>
    typeof cfi === "string" ? this.parseCfi(cfi) : cfi

  /**
   * The spine item a cfi names, `undefined` when it names none: an item the
   * book does not have, or a cfi that can't be read, which names nothing. It
   * takes the cfi as a string, or as `parseCfi` reads it.
   */
  public getSpineItemFromCfi = (cfi: string | ProseParsedCfi) => {
    const parsedCfi = this.readCfi(cfi)

    return parsedCfi && this.spineItemsManager.get(parsedCfi.itemIndex)
  }

  /**
   * Whether a cfi names only its spine item. A cfi that cannot be read does
   * not.
   */
  public isRootCfi = (cfi: string) => {
    return this.parseCfi(cfi)?.isRootCfi ?? false
  }

  public generateRootCfi = (item: Manifest["spineItems"][number]) => {
    return this.transformGeneratedCfi({
      cfi: generateBaseRootCfi(item),
      spineItem: item,
    })
  }

  public generateCfiForSpineItemPage = ({
    spineItem,
    pageNode,
  }: {
    spineItem: Manifest["spineItems"][number]
    pageNode: NodePosition
  }) => {
    return this.transformGeneratedCfi({
      cfi: generateBaseCfiForSpineItemPage({ spineItem, pageNode }),
      spineItem,
    })
  }

  /**
   * The cfi of a page's first visible character, or of its item when the page
   * has no resolvable first visible node.
   */
  public generateCfiForPage = (
    spineItem: Manifest["spineItems"][number],
    page: PageEntry,
  ) => {
    return page.firstVisibleNode
      ? this.generateCfiForSpineItemPage({
          spineItem,
          pageNode: page.firstVisibleNode,
        })
      : this.generateRootCfi(spineItem)
  }

  public generateCfiFromRange = (
    range: Range,
    item: Manifest[`spineItems`][number],
  ) => {
    return this.transformGeneratedCfi({
      cfi: generateBaseCfiFromRange(range, item),
      spineItem: item,
    })
  }

  /**
   * The node, offset and range a cfi points to, in the document of its spine
   * item, and that spine item. It takes the cfi as a string, or as
   * `parseCfi` reads it. A cfi resolves to no node while its item has no
   * loaded document, and a cfi that cannot be read resolves to no node in no
   * spine item, with a warning.
   */
  public resolveCfi = ({ cfi }: { cfi: string | ProseParsedCfi }) => {
    const parsedCfi = this.readCfi(cfi)

    if (!parsedCfi) {
      Report.warn(`Cannot read cfi: ${cfi}.`)

      return { node: null }
    }

    return resolveBaseCfi({
      cfi: parsedCfi,
      spineItemsManager: this.spineItemsManager,
    })
  }

  private transformGeneratedCfi(params: CfiGenerateHookParams) {
    const { finalParams } = this.hookManager.executeSequential(
      "cfi.afterGenerate",
      params,
      (currentParams, transformedCfi) => ({
        ...currentParams,
        cfi: transformedCfi ?? currentParams.cfi,
      }),
    )

    return finalParams.cfi
  }
}
