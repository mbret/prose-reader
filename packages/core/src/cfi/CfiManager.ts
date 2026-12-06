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

  /**
   * Reads a cfi, as the `cfi.beforeResolve` hooks transform it: its parsed
   * form, the index of the spine item it names, whether it is a range, and
   * whether it names only its item. It returns `undefined` for a cfi that
   * cannot be read, such as a stored string that is not a cfi.
   *
   * It is the only method that takes a cfi as a string. The others take what
   * it returns, so each read shows where it is made, and a caller that holds
   * a read passes it along instead of reading the cfi again.
   */
  public parseCfi = (cfi: string): ProseParsedCfi | undefined => {
    const { finalParams } = this.hookManager.executeSequential(
      "cfi.beforeResolve",
      { cfi },
      (params, transformedCfi) => ({
        cfi: transformedCfi ?? params.cfi,
      }),
    )

    return parseBaseCfi(finalParams.cfi)
  }

  /**
   * The spine item a cfi that `parseCfi` read names. It is `undefined` when
   * the book does not have that item, and for `undefined`, which `parseCfi`
   * returns for a cfi it cannot read.
   */
  public getSpineItemFromCfi = (parsedCfi: ProseParsedCfi | undefined) =>
    parsedCfi && this.spineItemsManager.get(parsedCfi.itemIndex)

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
   * The node, offset and range a cfi that `parseCfi` read points to, in the
   * document of its spine item, and that spine item. It finds no node while
   * the item has no loaded document. It finds no node and no spine item for
   * `undefined`, which `parseCfi` returns for a cfi it cannot read.
   */
  public resolveCfi = (parsedCfi: ProseParsedCfi | undefined) =>
    parsedCfi
      ? resolveBaseCfi({
          cfi: parsedCfi,
          spineItemsManager: this.spineItemsManager,
        })
      : { node: null }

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
