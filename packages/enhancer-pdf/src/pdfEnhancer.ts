import {
  type Book,
  type CreateReaderOptions,
  extendReader,
  type Reader,
} from "@prose-reader/core"
import { defer, throwError } from "rxjs"
import { PdfRenderer } from "./renderer/PdfRenderer.ts"
import type { EnhancerOptions, PdfEnhancerBook } from "./types.ts"

export type { PdfEnhancerBook }

/**
 * What the pdf enhancer adds to a reader whose `load()` takes a book of type
 * `InheritBook` and options of type `InheritLoadOptions`.
 */
export type PdfEnhancerOutput<InheritBook, InheritLoadOptions> = {
  /**
   * Shows a book as the reader it enhances does. The enhancer reads the pdf
   * of its items from its `getArchiveForItem`.
   */
  load: (
    book: InheritBook & PdfEnhancerBook,
    options?: InheritLoadOptions,
  ) => void
}

const hasArchiveGetter = (
  book: Book & PdfEnhancerBook,
): book is Book & Required<PdfEnhancerBook> =>
  typeof book.getArchiveForItem === "function"

export const pdfEnhancer =
  <
    InheritOptions extends Pick<CreateReaderOptions, "getRenderer">,
    InheritBook extends Book,
    InheritLoadOptions,
    InheritOutput extends Reader,
  >(
    next: (options: InheritOptions) => InheritOutput & {
      load: (book: InheritBook, options?: InheritLoadOptions) => void
    },
  ) =>
  (
    options: InheritOptions & EnhancerOptions,
  ): InheritOutput & PdfEnhancerOutput<InheritBook, InheritLoadOptions> => {
    const reader = next({
      ...options,
      /**
       * We have a special renderer for pdf so we need to inject it
       * for the relevant items. The enhancer could be configurable but for
       * the sake of simplicity we will assume that an item ending with .pdf should
       * be treated as a pdf document.
       *
       * The `getRenderer` hook should be non destructive, if we detect a renderer already
       * setup we should return it.
       */
      getRenderer(item) {
        const maybeFactory = options.getRenderer?.(item)

        if (!maybeFactory && item.containerUri.endsWith(`.pdf`)) {
          return (params) => {
            // The book of the item, as `load()` was given it.
            const { book } = params.bookContext

            return new PdfRenderer(
              options.pdf.pdfjsViewerInlineCss,
              defer(() =>
                hasArchiveGetter(book)
                  ? book.getArchiveForItem(item)
                  : throwError(
                      () =>
                        new Error(
                          `The book has no getArchiveForItem to read the pdf of item ${item.id}`,
                        ),
                    ),
              ),
              params,
            )
          }
        }

        return maybeFactory
      },
    })

    return extendReader(reader, {
      load: (
        book: InheritBook & PdfEnhancerBook,
        loadOptions?: InheritLoadOptions,
      ) =>
        // Core keeps the book it is given, `getArchiveForItem` included.
        reader.load(book, loadOptions),
    })
  }
