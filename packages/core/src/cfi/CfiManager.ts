import type { Manifest } from "@prose-reader/shared"
import type { HookManager } from "../hooks/HookManager.ts"
import type { NodePosition } from "../navigation/types.ts"
import type { PageEntry } from "../spine/Pages.ts"
import type { SpineItemsManager } from "../spine/SpineItemsManager.ts"
import {
  generateCfiForSpineItemPage as generateBaseCfiForSpineItemPage,
  generateCfiFromRange as generateBaseCfiFromRange,
  generateRootCfi as generateBaseRootCfi,
} from "./generate.ts"
import {
  isRootCfi,
  type ProseParsedCfi,
  parseCfi as parseBaseCfi,
} from "./parse.ts"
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
   * Reads the index of the spine item a cfi names, and whether the cfi is a
   * range. It returns `undefined` for a cfi that cannot be read, such as a
   * stored string that is not a cfi.
   */
  public parseCfi = (cfi: string): ProseParsedCfi | undefined => {
    return parseBaseCfi(this.transformForResolve(cfi))
  }

  /**
   * The spine item a cfi names, `undefined` when it names none: an item the
   * book does not have, or a cfi that can't be read, which names nothing.
   */
  public getSpineItemFromCfi = (cfi: string) => {
    const parsedCfi = this.parseCfi(cfi)

    return parsedCfi && this.spineItemsManager.get(parsedCfi.itemIndex)
  }

  /**
   * Whether a cfi names only its spine item. A cfi that cannot be read does
   * not.
   */
  public isRootCfi = (cfi: string) => {
    return isRootCfi(cfi)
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

  public resolveCfi = (
    params: Omit<Parameters<typeof resolveBaseCfi>[0], "spineItemsManager">,
  ) => {
    return resolveBaseCfi({
      ...params,
      cfi: this.transformForResolve(params.cfi),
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
