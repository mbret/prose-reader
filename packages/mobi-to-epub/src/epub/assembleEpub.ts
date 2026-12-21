import {
  containerXml,
  EPUB_MIMETYPE,
  type EpubManifestItem,
  type EpubMetadata,
  type EpubSpineItem,
  type NavEntry,
  navigationDocument,
  packageDocument,
} from "./epubFiles.ts"
import { createMobiEpub, type MobiEpub } from "./MobiEpub.ts"

/** The folder of the package document and of every file that it lists. */
const PACKAGE_FOLDER = "OEBPS/"
const PACKAGE_DOCUMENT_PATH = `${PACKAGE_FOLDER}content.opf`
const NAVIGATION_DOCUMENT_HREF = "nav.xhtml"

/** A file that the package document lists, converted or read when asked for. */
export type EpubFileSource = {
  /** Relative to the package document: how links to the file are written. */
  href: string
  mediaType: string
  /** Manifest properties, such as `cover-image`. */
  properties?: string
  /** Converts or reads the file. `path` is its path in the EPUB. */
  read: (path: string) => Promise<Uint8Array>
}

/** A document of the reading order. */
export type EpubDocumentSource = EpubFileSource & {
  /** `pre-paginated` for a document with a fixed layout, such as a comic page. */
  renditionLayout?: "pre-paginated"
  /** The length of the document's text in the book, in bytes, as `MobiEpubFile.estimatedSize`. */
  estimatedSize: number
}

/** The href of document `index` among `documentCount`: `part0000.html` and on. */
export const epubDocumentHref = (
  index: number,
  documentCount: number,
  extension: string,
) =>
  `part${String(index).padStart(Math.max(4, String(documentCount - 1).length), "0")}.${extension}`

/** The href of the image of a resource record, by its `recindex`. */
export const epubImageHref = (resourceIndex: number, extension: string) =>
  `images/${String(resourceIndex).padStart(5, "0")}.${extension}`

/** The href of the font of a resource record, by its resource index. */
export const epubFontHref = (resourceIndex: number, extension: string) =>
  `fonts/${String(resourceIndex).padStart(5, "0")}.${extension}`

/** The href of a KF8 flow, such as a stylesheet, by its flow index. */
export const epubFlowHref = (flowIndex: number, extension: string) =>
  `flows/${String(flowIndex).padStart(4, "0")}.${extension}`

/** Drops the entries without a label, which a navigation document cannot hold, and keeps their children. */
const keepLabeledNavEntries = (entries: readonly NavEntry[]): NavEntry[] =>
  entries.flatMap((entry) =>
    entry.label.trim()
      ? [{ ...entry, children: keepLabeledNavEntries(entry.children) }]
      : keepLabeledNavEntries(entry.children),
  )

const textEncoder = new TextEncoder()

const toConvertibleFile = ({ href, read }: EpubFileSource) => {
  const path = `${PACKAGE_FOLDER}${href}`

  return { path, convert: () => read(path) }
}

/**
 * Lays out the files of an EPUB: `mimetype`, `META-INF/container.xml`, the
 * package document, the navigation document, then the documents in reading
 * order and the resources. A book without a table of contents gets one entry,
 * its title, on its first document.
 */
export const assembleEpub = ({
  metadata,
  documents,
  resources,
  navEntrySources,
}: {
  metadata: EpubMetadata
  /** In reading order. */
  documents: readonly [EpubDocumentSource, ...EpubDocumentSource[]]
  /** Files that are not in the reading order, such as images and stylesheets. */
  resources: readonly EpubFileSource[]
  /**
   * The sources of the table of contents, the preferred one first, with hrefs
   * relative to the package document. The first one that gives an entry with
   * a label is used.
   */
  navEntrySources: readonly (() => Promise<NavEntry[]>)[]
}): MobiEpub => {
  const toManifestItem =
    (idPrefix: string) =>
    ({ href, mediaType, properties }: EpubFileSource, index: number) => ({
      id: `${idPrefix}${index}`,
      href,
      mediaType,
      properties,
    })
  const resourceItems: EpubManifestItem[] = resources.map(
    toManifestItem("resource"),
  )
  // When every document has a fixed layout, the book declares it once.
  // Otherwise each fixed-layout document declares it in the spine.
  const isEveryDocumentPrePaginated = documents.every(
    ({ renditionLayout }) => renditionLayout === "pre-paginated",
  )
  const documentItems = documents.map((document, index) => {
    const manifestItem: EpubManifestItem = toManifestItem("document")(
      document,
      index,
    )
    const spineItem: EpubSpineItem = {
      idref: manifestItem.id,
      properties:
        !isEveryDocumentPrePaginated &&
        document.renditionLayout === "pre-paginated"
          ? "rendition:layout-pre-paginated"
          : undefined,
    }

    return { manifestItem, spineItem }
  })

  const convertPackageDocument = async () =>
    textEncoder.encode(
      packageDocument({
        metadata,
        renditionLayout: isEveryDocumentPrePaginated
          ? "pre-paginated"
          : undefined,
        manifest: [
          {
            id: "nav",
            href: NAVIGATION_DOCUMENT_HREF,
            mediaType: "application/xhtml+xml",
            properties: "nav",
          },
          ...documentItems.map(({ manifestItem }) => manifestItem),
          ...resourceItems,
        ],
        spine: documentItems.map(({ spineItem }) => spineItem),
      }),
    )

  const readNavEntries = async () => {
    for (const readSourceEntries of navEntrySources) {
      const entries = keepLabeledNavEntries(await readSourceEntries())

      if (entries.length > 0) return entries
    }

    return [{ label: metadata.title, href: documents[0].href, children: [] }]
  }

  const convertNavigationDocument = async () =>
    textEncoder.encode(
      navigationDocument({
        title: metadata.title,
        language: metadata.language,
        entries: await readNavEntries(),
      }),
    )

  return createMobiEpub([
    {
      path: "mimetype",
      convert: async () => textEncoder.encode(EPUB_MIMETYPE),
    },
    {
      path: "META-INF/container.xml",
      convert: async () =>
        textEncoder.encode(containerXml(PACKAGE_DOCUMENT_PATH)),
    },
    { path: PACKAGE_DOCUMENT_PATH, convert: convertPackageDocument },
    {
      path: `${PACKAGE_FOLDER}${NAVIGATION_DOCUMENT_HREF}`,
      convert: convertNavigationDocument,
    },
    ...documents.map((document) => ({
      ...toConvertibleFile(document),
      estimatedSize: document.estimatedSize,
    })),
    ...resources.map(toConvertibleFile),
  ])
}
