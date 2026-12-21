export type TocItem = {
  title: string
  path: string
  contents: TocItem[]
  href: string
}

export type Manifest = {
  filename: string
  /**
   * The media type of the file the book was opened from:
   * `application/epub+zip`, `application/pdf`,
   * `application/vnd.comicbook+zip`… `application/octet-stream`, the type of
   * data of an unknown type, when nothing tells it.
   */
  mediaType: string
  /**
   * @see https://www.w3.org/publishing/epub3/epub-packages.html#sec-nav-toc
   */
  nav?: {
    toc: TocItem[]
  }
  title: string
  /**
   * The direction that the book gives its title. When it is absent, show the
   * title with `dir="auto"`, so the text decides.
   */
  titleDirection?: "ltr" | "rtl"
  renditionLayout: `reflowable` | `pre-paginated` | undefined
  renditionFlow?: `scrolled-continuous` | `scrolled-doc` | `paginated` | `auto`
  renditionSpread:
    | `none`
    | `landscape`
    | `portrait`
    | `both`
    | `auto`
    | undefined
  readingDirection: "ltr" | "rtl" | undefined
  /**
   * legacy
   * @see https://www.w3.org/publishing/epub3/epub-packages.html#sec-opf2-guide
   */
  guide?: {
    type: `cover` | `title-page` | `copyright-page` | `text`
    title: string
    href: string
  }[]
  spineItems: {
    id: string
    index: number
    /**
     * IRI https://www.rfc-editor.org/rfc/rfc3987
     *
     * This IRI may contain a baseUrl to satisfy whatever hosting scheme.
     *
     * @example
     * http://localhost:9000/streamer/ZmlsZTovL2VwdWJzL3BhdGhmaW5kZXJfdm9sMS5lcHVi/OEBPS/p002.xhtml
     *
     * Although not mandatory it is recommended to match what is used within the documents such as <a href="...">. so that
     * navigation can be handled correctly.
     *
     * So let's say your href target a streaming server, you can use whatever base url but this would be recommended to use the same
     * relative path as the one used within the document.
     *
     * In the perfect scenario where you are on the web you can have:
     * - href that targets a resource directly (which can be used as source by the reader iframes)
     * - href pathname that reflect the same path as the book documents.
     *
     * In the case you cannot follow this, there are several tools you can use to intercept resources fetching, navigation, etc.
     *
     * Ultimately, href have to make sense for either the reader or you since they are the primary means of mapping.
     */
    href: string
    /**
     * The archive record the item shows, by its path in the book's container,
     * with no serving base (`OEBPS/ch01.xhtml`, `chapter 1/001.jpg`), or a
     * remote resource's absolute URL. An item made from a record, such as
     * half of a split panorama, names that record.
     */
    containerUri: string
    /**
     * @see https://www.w3.org/TR/epub-33/#property-layout-global
     */
    renditionLayout?: `reflowable` | `pre-paginated`
    /**
     * @see https://www.w3.org/TR/epub-33/#property-flow-global
     */
    renditionFlow?:
      | `scrolled-continuous`
      | `scrolled-doc`
      | `paginated`
      | `auto`
    progressionWeight?: number
    pageSpreadLeft?: true | undefined
    pageSpreadRight?: true | undefined
    // encodingFormat?: string,
    mediaType?: string
  }[]
  items: {
    id: string
    href: string
    mediaType?: string
  }[]
}
