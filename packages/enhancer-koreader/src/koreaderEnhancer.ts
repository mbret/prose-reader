import {
  type Book,
  type EnhancerOutput,
  extendReader,
  type NavigationTarget,
  type ReaderBook,
  type RootEnhancer,
  type UserNavigationEntry,
} from "@prose-reader/core"
import {
  cfiToXPointer,
  getKoreaderProgressKind,
  parseXPointer,
  resolveXPointer,
} from "@prose-reader/koreader"
import { type Manifest, Report } from "@prose-reader/shared"
import { getKoreaderPages } from "./koreaderPages.ts"

const report = Report.namespace(`@prose-reader/enhancer-koreader`)

/**
 * A KOReader `progress`, the reading position a KOReader sync server stores:
 * a crengine xpointer for an EPUB, such as
 * `/body/DocFragment[14]/body/div/p[3]/text().42`, a 1-based page number for a
 * PDF or a comic archive, such as `"12"`.
 */
export type KoreaderProgressNavigationTarget = {
  type: "koreaderProgress"
  value: string
}

/**
 * What the koreader enhancer adds to a reader whose `load()` takes a book of
 * type `InheritBook` and options of type `InheritLoadOptions`, and whose
 * targets are of type `InheritTarget`.
 */
export type KoreaderEnhancerOutput<
  InheritTarget,
  InheritBook = Book,
  InheritLoadOptions extends { target?: InheritTarget } = {
    target?: InheritTarget
  },
> = {
  /**
   * Shows a book as the reader it enhances does, and opens it at a KOReader
   * `progress` too. A progress naming nothing in the book opens it at its
   * start, as any such target does.
   */
  load: (
    book: InheritBook,
    options?: LoadOptionsWithKoreaderProgress<
      InheritTarget,
      InheritLoadOptions
    >,
  ) => void
  navigation: {
    navigate: (
      to: UserNavigationEntry<InheritTarget | KoreaderProgressNavigationTarget>,
    ) => void
    /**
     * Goes to the place a KOReader `progress` names: an xpointer for an EPUB,
     * a page number for a PDF or a comic archive. A value of the other form,
     * or one naming nothing in the book, is ignored. Never animates.
     */
    goToKoreaderProgress: (progress: string) => void
  }
  koreader: {
    /**
     * The KOReader `progress` of a cfi, such as the reading position's, for a
     * KOReader sync client to push: an xpointer for an EPUB, a page number
     * for a PDF or a comic archive, the form KOReader's sync plugin pushes for
     * the same file.
     *
     * A page converts at once. An xpointer naming a chapter converts at once;
     * one naming a place in its text needs the chapter's document loaded.
     * `undefined` otherwise, as before a book is loaded, for a cfi that names
     * nothing in the book, and for any cfi of a book prose has no KOReader
     * progress for, such as a text file.
     */
    cfiToProgress: (cfi: string) => string | undefined
  }
}

const isKoreaderProgressTarget = (target: {
  type: string
}): target is KoreaderProgressNavigationTarget =>
  target.type === "koreaderProgress"

/**
 * The options of the `load()` of the reader the enhancer enhances, with a
 * KOReader `progress` as a target too.
 */
type LoadOptionsWithKoreaderProgress<InheritTarget, InheritLoadOptions> = Omit<
  InheritLoadOptions,
  "target"
> & { target?: InheritTarget | KoreaderProgressNavigationTarget }

/** A page number as KOReader writes one, `"12"`. */
const PAGE_PROGRESS_PATTERN = /^\s*\d+\s*$/

/**
 * The pointer names its spine item, which is known at once, and a place in its
 * document, found once the document is loaded.
 */
const xpointerToNavigationTarget = (
  manifest: Manifest,
  xpointer: string,
): NavigationTarget<"selector"> | undefined => {
  const parsed = parseXPointer(xpointer)

  if (!parsed || !manifest.spineItems[parsed.spineItemIndex]) return undefined

  return {
    type: "selector",
    value: {
      spineItem: parsed.spineItemIndex,
      find: (document) => resolveXPointer(parsed, document),
    },
  }
}

const pageProgressToNavigationTarget = (
  manifest: Manifest,
  progress: string,
): NavigationTarget<"spineItem"> | undefined => {
  if (!PAGE_PROGRESS_PATTERN.test(progress)) return undefined

  const spineItemIndex = getKoreaderPages(manifest).getSpineItemIndexOfPage(
    Number(progress),
  )

  return spineItemIndex === undefined
    ? undefined
    : { type: "spineItem", value: spineItemIndex }
}

/**
 * The target core goes to for a KOReader `progress`, `undefined` for one that
 * names nothing in the book. It reads the manifest alone, so the target a
 * reader opens a book at converts before the book is loaded.
 */
const koreaderProgressToNavigationTarget = (
  manifest: Manifest,
  progress: string,
) => {
  switch (getKoreaderProgressKind(manifest.mediaType)) {
    case "xpointer":
      return xpointerToNavigationTarget(manifest, progress)
    case "page":
      return pageProgressToNavigationTarget(manifest, progress)
    case undefined:
      return undefined
  }
}

/**
 * Converted before the book is loaded, rather than navigated to once it is:
 * core goes to the target it opens at once the book is laid out and every
 * enhancer has registered its hooks, such as the cbz enhancer's cfi hooks. A
 * progress naming nothing in the book opens it at its start.
 */
const koreaderProgressToOpeningTarget = (
  manifest: Manifest,
  progress: string,
) => {
  const navigationTarget = koreaderProgressToNavigationTarget(
    manifest,
    progress,
  )

  if (!navigationTarget) {
    report.warn(`Open at the start of the book, ${progress} is not in it`)
  }

  return navigationTarget
}

/**
 * Lets a reader navigate to a KOReader `progress`, open a book at one, and
 * convert a cfi, such as its reading position, to one.
 */
export const koreaderEnhancer =
  <
    InheritOptions,
    InheritTarget extends { type: string },
    InheritBook extends Book,
    InheritLoadOptions extends { target?: InheritTarget },
    InheritOutput extends EnhancerOutput<RootEnhancer>,
  >(
    next: (options: InheritOptions) => InheritOutput & {
      load: (book: InheritBook, options?: InheritLoadOptions) => void
      navigation: {
        navigate: (to: UserNavigationEntry<InheritTarget>) => void
      }
    },
  ) =>
  (
    options: InheritOptions,
  ): InheritOutput &
    KoreaderEnhancerOutput<InheritTarget, InheritBook, InheritLoadOptions> => {
    const reader = next(options)

    const load: KoreaderEnhancerOutput<
      InheritTarget,
      InheritBook,
      InheritLoadOptions
    >["load"] = (book, options) => {
      const target = options?.target

      if (target && isKoreaderProgressTarget(target)) {
        // Passes on the options it does not read.
        return reader.load(book, {
          ...options,
          target: koreaderProgressToOpeningTarget(book.manifest, target.value),
        })
      }

      // Cast: with a target that is not a KOReader progress, the options are
      // those of the reader the enhancer enhances. TypeScript cannot rebuild
      // `InheritLoadOptions` from its `Omit` and a target of its own type.
      reader.load(book, options as InheritLoadOptions | undefined)
    }

    const navigate = (
      to: UserNavigationEntry<InheritTarget | KoreaderProgressNavigationTarget>,
    ) => {
      const { target } = to

      if (!isKoreaderProgressTarget(target))
        return reader.navigation.navigate({ ...to, target })

      const { book } = reader

      if (!book) return

      const navigationTarget = koreaderProgressToNavigationTarget(
        book.manifest,
        target.value,
      )

      if (!navigationTarget) {
        report.warn(`Ignore navigation to ${target.value}, not in the book`)

        return
      }

      reader.navigation.navigate({ ...to, target: navigationTarget })
    }

    const getLoadedSpineItemDocument = (spineItemIndex: number) => {
      const spineItem = reader.book?.spineItemsManager.get(spineItemIndex)
      const document = spineItem?.loadedDocument

      return spineItem && document
        ? { document, id: spineItem.item.id }
        : undefined
    }

    const cfiToPageProgress = (book: ReaderBook, cfi: string) => {
      // Through the reader, so the cfi hooks apply: the cbz enhancer's cfis
      // name a panorama's record rather than the half shown.
      const spineItem = book.spineItemsManager.get(
        book.cfi.parseCfi(cfi)?.itemIndex,
      )

      if (!spineItem) return undefined

      const page = getKoreaderPages(book.manifest).getPageOfSpineItem(
        spineItem.item,
      )

      return page === undefined ? undefined : String(page)
    }

    const cfiToProgress = (cfi: string) => {
      const { book } = reader

      if (!book) return undefined

      switch (getKoreaderProgressKind(book.manifest.mediaType)) {
        case "xpointer":
          return cfiToXPointer(cfi, getLoadedSpineItemDocument)
        case "page":
          return cfiToPageProgress(book, cfi)
        case undefined:
          return undefined
      }
    }

    return extendReader(reader, {
      load,
      navigation: {
        ...reader.navigation,
        navigate,
        goToKoreaderProgress: (progress: string) =>
          navigate({
            target: { type: "koreaderProgress", value: progress },
            animation: false,
          }),
      },
      koreader: {
        cfiToProgress,
      },
    })
  }
