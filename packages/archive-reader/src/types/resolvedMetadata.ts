/**
 * The cross-format metadata vocabulary produced by the per-source
 * `resolve*` functions and their merge (`resolveMetadata`).
 *
 * Design rules (see the per-format mapping tables next to each resolver):
 *
 * - **Union schema, not intersection** — the shape is rich enough to express
 *   what any supported format (OPF, ComicInfo, Apple/Kobo sidecars) can say;
 *   each source populates the subset it knows. Sparse results are expected:
 *   absent keys mean the source(s) had nothing to say. Empty arrays/strings
 *   collapse to absent so `field !== undefined` is a reliable presence check.
 * - **Vocabulary anchored on prior art** — field names and semantics follow
 *   the Readium Web Publication Manifest metadata
 *   (https://readium.org/webpub-manifest/) where a term exists
 *   (`contributors` roles, `belongsTo` series/collection, `numberOfPages`,
 *   `imprint`…) rather than inventing new ones.
 * - **Normalization ≠ convergence** — every field is typed/parsed/validated
 *   (booleans are booleans, positions are numbers), but concepts with no
 *   cross-format twin stay in clearly format-scoped corners ({@link
 *   ResolvedComicInfoMetadata}, {@link ResolvedAppleMetadata},
 *   {@link ResolvedKoboMetadata}) instead of faking generic names.
 * - **Losslessness** — everything a parser captures lands either here or on
 *   a sibling part of the resolved archive entity (reading order, toc…).
 *   Each resolver names every field it was handed, so a parser gaining one
 *   fails the build until someone decides what becomes of it. The
 *   open-ended OPF `meta` vocabulary is structurally copied into
 *   {@link ResolvedMetadata.properties} so unknown properties survive
 *   normalization; known ones get promoted into real fields over time.
 */

/** Identifier namespaces understood by prose-reader out of the box. */
export type KnownMetadataIdentifierScheme =
  | "ISBN"
  | "GTIN"
  | "DOI"
  | "GoogleBooks"
  | "OpenLibrary"
  | "ProjectGutenberg"
  | "UUID"
  | "URN"
  | "URL"
  | "Unknown"

/**
 * A known identifier namespace, or a catalog/application-specific namespace.
 * The open string keeps custom providers extensible while the known literals
 * remain visible to TypeScript tooling.
 */
export type MetadataIdentifierScheme =
  KnownMetadataIdentifierScheme | (string & {})

/** A scheme-scoped identifier for a publication, work, or catalog record. */
export type MetadataIdentifier = {
  /** Identifier exactly as announced by the source. */
  readonly value: string
  readonly scheme: MetadataIdentifierScheme
}

/** An archive identifier, including EPUB's selected-package marker. */
export type ResolvedMetadataIdentifier = MetadataIdentifier & {
  readonly unique?: true
}

/**
 * EPUB 3 `title-type` vocabulary. Unknown source tokens pass through
 * verbatim, like contributor roles.
 */
export type ResolvedTitleType =
  "main" | "subtitle" | "short" | "collection" | "edition" | "expanded"

/**
 * One title as the source states it. EPUB expresses a multipart title as
 * several `dc:title` elements, each optionally refined with `title-type`,
 * `display-seq` and `file-as`, so a publication can state a main title, a
 * subtitle, a short form and more.
 */
export type ResolvedTitle = {
  readonly value: string
  /** EPUB `title-type` refinement, lowercased; absent when untyped. */
  readonly type?: ResolvedTitleType | (string & {})
  /** EPUB `display-seq` refinement: the order the source wants them shown. */
  readonly displaySeq?: number
  /** Sorting form of the title (OPF `file-as`). */
  readonly sortAs?: string
  /**
   * The direction the source gives the title (OPF `dir`). When it is absent,
   * the text decides, as with `dir="auto"` in HTML.
   */
  readonly direction?: "ltr" | "rtl"
}

/**
 * Contributor role vocabulary: the Readium WPM role terms our sources can
 * express, plus the prose-reader extension `coverArtist` (ComicInfo
 * `CoverArtist` — Readium has no cover-art term). Resolvers normalize
 * well-known source tokens (ComicInfo role fields, common MARC relator
 * codes) into these; unknown source tokens pass through verbatim.
 */
export type ResolvedContributorRole =
  | "author"
  | "translator"
  | "editor"
  | "artist"
  | "illustrator"
  | "letterer"
  | "penciler"
  | "colorist"
  | "inker"
  | "narrator"
  | "contributor"
  | "coverArtist"

export type ResolvedContributor = {
  readonly name: string
  /**
   * Normalized role terms (see {@link ResolvedContributorRole}), in source
   * order; unknown tokens (e.g. unmapped MARC relator codes) are kept
   * verbatim. A `dc:creator` without any role defaults to `author`; a
   * `dc:contributor` without any role defaults to `contributor`.
   */
  readonly roles: ReadonlyArray<ResolvedContributorRole | (string & {})>
  /** Sorting form of the name (OPF `file-as`). */
  readonly sortAs?: string
}

/**
 * Membership in a series or collection (Readium `belongsTo` shape).
 *
 * Identity is whatever the source states: EPUB names the collection in the
 * `belongs-to-collection` value and may add a `dcterms:identifier`
 * refinement, while a catalog can know it the other way around — Google
 * Books identifies a series by `seriesId` alone and never states its name.
 * Both halves are therefore optional, and an entry stating only a position
 * ("issue 1 of something") is still the source's own fact.
 *
 * `positionLabel`, `bookType` and `total` are prose-reader extensions:
 * Readium states a position as a number only, and nothing about what kind
 * of entry the publication is or how many entries the collection has.
 */
export type ResolvedCollection = {
  /** EPUB `belongs-to-collection` value, ComicInfo `Series`. */
  readonly name?: string
  /** EPUB `dcterms:identifier` refinement, catalog series ids. */
  readonly identifiers?: ReadonlyArray<MetadataIdentifier>
  /**
   * Position of this publication in the collection, to sort by; floats
   * allowed ("1.5"). Absent when the source's text is not a non-negative
   * decimal, such as `II`: {@link ResolvedCollection.positionLabel} keeps it.
   */
  readonly position?: number
  /**
   * The position as the source writes it, trimmed, to show: EPUB
   * `group-position`, calibre `series_index`, ComicInfo `Number`, Google
   * Books `bookDisplayNumber`. Kept whether or not it reads as a `position`,
   * so `II`, `1.MU` or `2.2.1` survive.
   */
  readonly positionLabel?: string
  /**
   * What kind of entry the publication is. An `omnibus` gathers several
   * entries and has a `position` among the other omnibuses, not among the
   * entries it holds.
   */
  readonly bookType?: ResolvedCollectionBookType | (string & {})
  /** Announced total number of entries in the collection. */
  readonly total?: number
}

/**
 * The kinds of collection entry a source can state, from Google Books
 * `seriesBookType`: a single `issue`, a `collectedEdition` of issues (a
 * comic's trade volume), or an `omnibus` of several volumes. Unknown source
 * tokens pass through verbatim.
 */
export type ResolvedCollectionBookType =
  "issue" | "collectedEdition" | "omnibus"

/**
 * Calendar components of a date. Each component is independently optional
 * so partial dates (year only, year+month) round-trip faithfully.
 */
export type ResolvedDate = {
  readonly year?: number
  readonly month?: number
  readonly day?: number
}

/** Bibliographic details tied to one publication event. */
export type ResolvedPublication = {
  readonly date?: ResolvedDate
  readonly publisher?: string
  readonly imprint?: string
}

/**
 * Separates the work's first publication from the concrete edition being
 * described. An EPUB package and a ComicInfo sidecar describe `edition`;
 * catalogs can additionally provide `original` when they explicitly know it.
 */
export type ResolvedPublicationInfo = {
  readonly original?: ResolvedPublication
  readonly edition?: ResolvedPublication
}

/**
 * One entry of the open-world property channel — structurally the OPF
 * `<meta>` shape (EPUB 3 `property`/`refines`/`value`, EPUB 2
 * `name`/`content`), copied verbatim so open vocabularies (calibre columns,
 * vendor namespaces…) survive normalization losslessly.
 */
export type ResolvedProperty = {
  readonly property?: string
  readonly refines?: string
  readonly scheme?: string
  readonly id?: string
  readonly name?: string
  readonly content?: string
  readonly value?: string
}

/**
 * An aggregate community score for the publication (schema.org
 * `aggregateRating`), on a **0–5 star scale** — the scale every source we read
 * one from states it on. A source using another scale is rescaled by its
 * resolver, like MARC languages and W3C-DTF dates; which source stated it is
 * already structural (`sources.*` on a resolved archive, `providerId` on a
 * fetched match), so nothing is lost by not carrying the original scale.
 *
 * Deliberately *aggregate* only: one owner's personal score — calibre's
 * `calibre:rating`, on its own 0–10 scale — is a different fact about a
 * different subject, and stays in {@link ResolvedMetadata.properties}.
 *
 * A score outside 0–5, or one announced over zero ratings, is dropped rather
 * than passed on: it would render as a real star count.
 */
export type ResolvedAggregateRating = {
  /** Mean score, `0` to `5`. */
  readonly value: number
  /** How many ratings the mean is over; absent when the source doesn't say. */
  readonly count?: number
}

/**
 * ComicInfo-scoped concepts with no cross-format twin. Normalized (typed,
 * parsed), but deliberately not renamed into pseudo-generic fields.
 */
export type ResolvedComicInfoMetadata = {
  /** `Manga` is `Yes`/`YesAndRightToLeft` → true, `No` → false. */
  readonly manga?: boolean
  /** `BlackAndWhite` `Yes` → true, `No` → false. */
  readonly blackAndWhite?: boolean
  /** `Volume`, when numeric. */
  readonly volume?: number
  /** `Format` verbatim (trimmed), e.g. `TPB`, `One-Shot`. */
  readonly format?: string
  /** `AgeRating` verbatim (trimmed); the schema enum is loose in the wild. */
  readonly ageRating?: string
  readonly notes?: string
  readonly review?: string
  /** `Web`, split on whitespace; valid HTTP(S) values also become URL identifiers. */
  readonly web?: ReadonlyArray<string>
  readonly scanInformation?: string
  readonly mainCharacterOrTeam?: string
  /** `Characters`, split on commas. */
  readonly characters?: ReadonlyArray<string>
  /** `Teams`, split on commas. */
  readonly teams?: ReadonlyArray<string>
  /** `Locations`, split on commas. */
  readonly locations?: ReadonlyArray<string>
  /**
   * `StoryArc` (+ `StoryArcNumber`), both comma-split and zipped
   * positionally per the de-facto convention: `StoryArc="A,B"` with
   * `StoryArcNumber="1,3"` → A at 1, B at 3.
   */
  readonly storyArcs?: ReadonlyArray<ResolvedCollection>
  /** `AlternateSeries` (+ `AlternateNumber`/`AlternateCount`). */
  readonly alternateSeries?: ResolvedCollection
}

/**
 * Apple display-options corner. `options` is the lossless copy of every
 * option; `fixedLayout` is the normalized view of the `fixed-layout` one.
 */
export type ResolvedAppleMetadata = {
  readonly fixedLayout?: boolean
  readonly options?: ReadonlyArray<{
    readonly name?: string
    readonly value: string
  }>
}

/** Kobo display-options corner. */
export type ResolvedKoboMetadata = {
  readonly fixedLayout?: boolean
}

/**
 * How sure the resolver is about a value it produced:
 *
 * - `derived` — the container states it outright *or* it is computed from the
 *   container's actual content (e.g. an OPF-declared cover, a page count read
 *   from ComicInfo or counted from the pages). A value we know.
 * - `assumed` — the container does not state it and it cannot be computed, so
 *   the resolver applies a sensible convention. A best-effort opinion the
 *   consumer may want to flag, or let the user confirm.
 *
 * Only carried on fields that actually have an `assumed` path; fields that are
 * always `derived` (or always absent when unknown) do not carry it.
 */
export type ResolvedConfidence = "derived" | "assumed"

/**
 * The publication's cover image. Determining it from a container needs the
 * container itself, not just its descriptive sidecars, so within this package
 * only `resolveArchive` populates it.
 */
export type ResolvedCover = {
  /**
   * Addressed in the coordinate space of whoever resolved it: a container
   * record `uri` when it comes from an archive — rebase into your own serving
   * space, like reading order uris — or an absolute url when it comes from a
   * remote catalog (`@prose-reader/metadata-fetcher`), which addresses its
   * covers in its own space and has nothing to be rebased onto.
   */
  readonly uri: string
  /**
   * Best-effort media type of the cover resource, from the archive record's
   * encoding format when known, else detected from the filename. Absent when
   * neither yields one.
   */
  readonly mediaType?: string
  /**
   * `derived` when the OPF references this image as the cover; `assumed` when
   * the archive declares none and this is the package-less first-page
   * convention. See {@link ResolvedConfidence}.
   */
  readonly confidence: ResolvedConfidence
}

/**
 * @see module doc above for design rules.
 */
export type ResolvedMetadata = {
  /**
   * Every title the source states, in document order, with the typing it
   * gives them (see {@link ResolvedTitle}). OPF `dc:title`, ComicInfo
   * `Title`.
   *
   * **The first entry is the main title**: EPUB 3 requires reading systems to
   * take the first `dc:title` in document order as the publication's title,
   * and a later `title-type` of `main` does not displace it. Use
   * {@link mainTitle} rather than re-deriving that rule.
   *
   * A subtitle is an entry of type `subtitle`, never appended to the main
   * one: composing the two for display is the consumer's decision, not ours.
   */
  readonly titles?: ReadonlyArray<ResolvedTitle>
  /**
   * The publication's cover image: the OPF-declared cover (EPUB 3
   * `cover-image` property, the EPUB 2 `<meta name="cover">` convention, or a
   * `cover`-ish image id), else the first page of a package-less container
   * (CBZ, folder of images). Resolved against the container, so it is
   * populated by `resolveArchive` and left absent by the source-level
   * resolvers, which never see the file listing — a remote catalog is the
   * other way to obtain one. See {@link ResolvedCover}.
   */
  readonly cover?: ResolvedCover
  /** OPF `dc:description`, ComicInfo `Summary`. */
  readonly description?: string
  /** Original-versus-edition publication details. */
  readonly publication?: ResolvedPublicationInfo
  /** Rights/copyright statement. OPF `dc:rights`; ComicInfo has none. */
  readonly rights?: string
  /**
   * Language tags. OPF every `dc:language` (BCP 47); ComicInfo
   * `LanguageISO` lifted into a single-entry array.
   */
  readonly languages?: ReadonlyArray<string>
  /**
   * Subject keywords. OPF every `dc:subject`; ComicInfo `Genre` then
   * `Tags`, both comma-split.
   */
  readonly subjects?: ReadonlyArray<string>
  /**
   * People and organizations, with normalized role attribution. OPF
   * `dc:creator`/`dc:contributor` (roles from `opf:role` and EPUB 3
   * `refines`); ComicInfo `Writer`/`Penciller`/`Inker`/`Colorist`/
   * `Letterer`/`CoverArtist`/`Editor`/`Translator` (one entry per person,
   * roles merged when the same name appears in several fields).
   */
  readonly contributors?: ReadonlyArray<ResolvedContributor>
  /**
   * OPF spine `page-progression-direction`, ComicInfo `Manga`
   * (`YesAndRightToLeft` → rtl), else `rtl` when the first language is
   * written from right to left. See `resolveMetadata` for precedence.
   */
  readonly readingDirection?: "ltr" | "rtl"
  /**
   * OPF `rendition:layout` meta, Apple/Kobo `fixed-layout` display options.
   * Validated values only.
   */
  readonly renditionLayout?: "reflowable" | "pre-paginated"
  /** OPF `rendition:flow` meta, validated values only (no defaulting here). */
  readonly renditionFlow?:
    | "scrolled-continuous"
    | "scrolled-doc"
    | "paginated"
    | "auto"
  /** OPF `rendition:spread` meta, validated values only (no defaulting here). */
  readonly renditionSpread?: "none" | "landscape" | "portrait" | "both" | "auto"
  /**
   * Number of pages (schema.org `numberOfPages`). ComicInfo `PageCount` when
   * declared, else the count of page-like reading-order items — images and
   * fixed-layout documents (comics, image archives, fixed layout). Reflowable
   * documents are not pages, and audio/video tracks are not pages either, so
   * both are excluded; a reflowable book or an audiobook has no page count.
   * Counting needs the container, so the counted value is only populated by
   * `resolveArchive`.
   */
  readonly numberOfPages?: number
  /**
   * Aggregate community score on a 0–5 scale (see
   * {@link ResolvedAggregateRating}). ComicInfo `CommunityRating`, which states
   * no count; a catalog's average and count when the metadata comes from
   * `@prose-reader/metadata-fetcher`. The OPF contributes none: EPUB defines no
   * rating property, so an authored one arrives through {@link properties}.
   */
  readonly aggregateRating?: ResolvedAggregateRating
  /**
   * Raw identifier values, trimmed. OPF contributes every `dc:identifier`,
   * retaining its announced EPUB 2 scheme or EPUB 3 `identifier-type`
   * refinement. Otherwise it classifies recognizable ISBN/GTIN and absolute
   * HTTP(S) values, with `Unknown` as the lossless fallback. `unique` marks
   * the package's selected identifier. ComicInfo contributes `GTIN`.
   */
  readonly identifiers?: ReadonlyArray<ResolvedMetadataIdentifier>
  /**
   * Series/collection membership (Readium `belongsTo`). OPF EPUB 3
   * `belongs-to-collection` metas (`collection-type` `series` versus other)
   * with calibre `calibre:series`/`calibre:series_index` as fallback;
   * ComicInfo `Series`/`Number`/`Count` and `SeriesGroup`.
   */
  readonly belongsTo?: {
    readonly series?: ReadonlyArray<ResolvedCollection>
    readonly collection?: ReadonlyArray<ResolvedCollection>
  }
  /**
   * Open-world property channel: every OPF `<meta>` entry, verbatim
   * (see {@link ResolvedProperty}). Lossless by construction.
   */
  readonly properties?: ReadonlyArray<ResolvedProperty>
  readonly comicInfo?: ResolvedComicInfoMetadata
  readonly apple?: ResolvedAppleMetadata
  readonly kobo?: ResolvedKoboMetadata
}
