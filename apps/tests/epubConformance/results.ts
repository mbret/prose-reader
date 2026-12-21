export const ENGINES = ["chromium", "firefox", "webkit"] as const

export type Engine = (typeof ENGINES)[number]

type W3cResult =
  | "pass"
  | { failsIn: readonly Engine[]; reason: string }
  | { isNotApplicable: true; reason: string }

/** The results of some W3C tests, by test id. */
type W3cResults = Record<string, W3cResult>

const failsIn = (engines: readonly Engine[], reason: string): W3cResult => ({
  failsIn: engines,
  reason,
})

const fails = (reason: string) => failsIn(ENGINES, reason)

/**
 * What the W3C calls "n/a": the test is about a feature that the reader does
 * not have and that it may leave out, or it is no test of a reader.
 */
const notApplicable = (reason: string): W3cResult => ({
  isNotApplicable: true,
  reason,
})

const AUTHOR = "react-reader shows no author"
const CONSENT =
  "A book runs its scripts and loads files from other hosts before anyone agrees to it"
const CONTAINER_ROOT =
  "A link that starts with `/`, or that has too many `../`, leaves the book instead of starting at its root"
const EPUBCHECK = "The test is for EPUBCheck, not for a reader"
const FOOTNOTE_POPUPS = "react-reader shows no footnote popups"
const FRAME_SCRIPT =
  "A script in a frame can change the document around the frame"
const IMAGE_LINK =
  "A link of the table of contents that is an image does not get the text of its `alt`"
const MANIFEST_FALLBACK =
  "The manifest fallback of a file that a browser cannot show is not used"
const MEDIA_OVERLAYS = "prose does not play Media Overlays"
const ORIGIN = "Every book runs on the origin of the app"
const PREFIXED_CSS =
  "The browser ignores a property with the `-epub-` prefix, and prose does not translate it"
const READING_SYSTEM_OBJECT = "A document gets no `navigator.epubReadingSystem`"
const REFLOWABLE_WITH_VIEWPORT =
  "A reflowable document that declares a viewport is shown as a fixed page"
const ROLL_LAYOUT = "prose does not support `roll`, a layout of EPUB 3.4"
const SCROLLED_DOC =
  "`scrolled-doc` shows pages, not one scroll for each chapter"
const SVG_IN_SPINE = "An SVG document in the spine shows an error"
const TITLE_DIRECTION =
  "The title does not get the direction that the package gives it"

/**
 * The result of each W3C test in react-reader, by test id, at the commit of
 * `w3cBooks.ts`. The reasons are on the page of the docs about EPUB
 * conformance.
 */
export const results: W3cResults = {
  "cnt-css-fonts_ot": "pass",
  "cnt-css-fonts_tt": "pass",
  "cnt-css-fonts_woff": "pass",
  "cnt-css-fonts_woff2": "pass",
  "cnt-mathml-support": "pass",
  "cnt-svg-css": fails(SVG_IN_SPINE),
  "cnt-svg-css-inclusion": "pass",
  "cnt-svg-css-reference": "pass",
  "cnt-svg-embedded": "pass",
  "cnt-svg-support": fails(SVG_IN_SPINE),
  "cnt-xhtml-support": "pass",
  "lay-page-layout-both": fails(REFLOWABLE_WITH_VIEWPORT),
  "lay-page-layout-both-spread": fails(REFLOWABLE_WITH_VIEWPORT),
  "lay-pp-embedded-images": "pass",
  "lay-pp-embedded-images-svg": fails(SVG_IN_SPINE),
  "lay-pp-images-in-spine": "pass",
  "lay-pp-images-mixed": "pass",
  "lay-pp-layout-default": "pass",
  "lay-pp-layout-duplication": notApplicable(EPUBCHECK),
  "lay-pp-layout-pre-paginated": "pass",
  "lay-pp-layout-pre-paginated-spreads": "pass",
  "lay-pp-page-spread-combined": "pass",
  "lay-pp-page-spread-left": "pass",
  "lay-pp-page-spread-right": "pass",
  "lay-pp-spine-overrides_behave-as-global": "pass",
  "lay-pp-spine-overrides_behave-as-global-bis": "pass",
  "lay-pp-spine-overrides_image-only-pp": "pass",
  "lay-pp-spine-overrides_image-only-reflow": "pass",
  "lay-pp-spine-overrides_image-spine-pp": "pass",
  "lay-pp-spine-overrides_image-spine-reflow": "pass",
  "lay-pp-svg-icb_multi": fails(SVG_IN_SPINE),
  "lay-pp-xhtml-icb": "pass",
  "lay-pp-xhtml-icb_invalid_meta": "pass",
  "lay-pp-xhtml-icb_multi": "pass",
  "lay-pp-xhtml-icb_multi_declarations": "pass",
  "lay-pp-xhtml-icb_repeated-in-meta": "pass",
  "lay-pp-xhtml-icb_units": "pass",
  "lay-reflow-align-x-center": notApplicable(
    "prose does not support `rendition:align-x-center`",
  ),
  "lay-roll-embedded-images": notApplicable(ROLL_LAYOUT),
  "lay-roll-embedded-images-svg": notApplicable(ROLL_LAYOUT),
  "lay-roll-images-in-spine": notApplicable(ROLL_LAYOUT),
  "lay-roll-images-mixed": notApplicable(ROLL_LAYOUT),
  "lay-viewport-meta-prop": "pass",
  "mol-audio": notApplicable(MEDIA_OVERLAYS),
  "mol-audio-exceeding-clipend": notApplicable(MEDIA_OVERLAYS),
  "mol-audio-no-clipbegin": notApplicable(MEDIA_OVERLAYS),
  "mol-audio-no-clipend": notApplicable(MEDIA_OVERLAYS),
  "mol-css": notApplicable(MEDIA_OVERLAYS),
  "mol-ignore": "pass",
  "mol-navigation": notApplicable(MEDIA_OVERLAYS),
  "mol-support_xhtml": notApplicable(MEDIA_OVERLAYS),
  "mol-support_xhtml-fxl": notApplicable(MEDIA_OVERLAYS),
  "mol-support_xhtml-load": notApplicable(MEDIA_OVERLAYS),
  "mol-support_xhtml-load-fxl": notApplicable(MEDIA_OVERLAYS),
  "mol-support_xhtml-load-next": notApplicable(MEDIA_OVERLAYS),
  "mol-support_xhtml-load-next-fxl": notApplicable(MEDIA_OVERLAYS),
  "mol-timing-synchronization": notApplicable(MEDIA_OVERLAYS),
  "mol-timing-synchronization_fxl": notApplicable(MEDIA_OVERLAYS),
  "mol-timing-synchronization_multiple_audio": notApplicable(MEDIA_OVERLAYS),
  "mol-timing-synchronization_multiple_audio-fxl":
    notApplicable(MEDIA_OVERLAYS),
  "mol-timing-synchronization_svg": notApplicable(MEDIA_OVERLAYS),
  "mol-timing-synchronization_svg-fxl": notApplicable(MEDIA_OVERLAYS),
  "mol-tts_multi": notApplicable(MEDIA_OVERLAYS),
  "mol-tts_single": notApplicable(MEDIA_OVERLAYS),
  "nav-access": "pass",
  "nav-activation": "pass",
  "nav-non-text_img": fails(IMAGE_LINK),
  "nav-non-text_img_title": fails(IMAGE_LINK),
  "nav-spine_in-spine": "pass",
  "nav-spine_in-spine-hidden-toc-css": "pass",
  "nav-spine_in-spine-hidden-toc-html": "pass",
  "nav-spine_in-spine-no-list-style": "pass",
  "nav-spine_not-in-spine": "pass",
  "ocf-metainf-inc": "pass",
  "ocf-metainf-manifest": "pass",
  "ocf-package_arbitrary": "pass",
  "ocf-package_multiple": "pass",
  "ocf-url_link-leaking-relative": fails(CONTAINER_ROOT),
  "ocf-url_link-path-absolute": fails(CONTAINER_ROOT),
  "ocf-url_link-relative": "pass",
  "ocf-url_manifest": "pass",
  "ocf-url_origin": fails(ORIGIN),
  "ocf-url_parse-leaking-relative": fails(CONTAINER_ROOT),
  "ocf-url_parse-path-absolute": fails(CONTAINER_ROOT),
  "ocf-url_relative": "pass",
  "ocf-zip-comp": "pass",
  "ocf-zip-mult": "pass",
  "pkg-creator-order": notApplicable(AUTHOR),
  "pkg-dir-auto_root-rtl": "pass",
  "pkg-dir-auto_root-unset": "pass",
  "pkg-dir_but_not_content": "pass",
  "pkg-dir_creator-rtl": notApplicable(AUTHOR),
  "pkg-dir_rtl-root-ltr": fails(TITLE_DIRECTION),
  "pkg-dir_rtl-root-unset": fails(TITLE_DIRECTION),
  "pkg-dir_unset-root-rtl": fails(TITLE_DIRECTION),
  "pkg-dir_unset-root-unset": "pass",
  "pkg-lang_but_not_content": "pass",
  "pkg-linked-records": notApplicable(
    "prose does not read linked metadata records",
  ),
  "pkg-manifest-unknown": "pass",
  "pkg-manifest-unlisted-resource": fails(
    "A file that the manifest does not list is shown",
  ),
  "pkg-meta-unknown": "pass",
  "pkg-meta-whitespace": "pass",
  "pkg-spine-duplicate-item-hyperlink": "pass",
  "pkg-spine-duplicate-item-rendering": "pass",
  "pkg-spine-duplicate-item-ui": "pass",
  "pkg-spine-nonlinear-activation": "pass",
  "pkg-spine-order": "pass",
  "pkg-spine-order-svg": fails(SVG_IN_SPINE),
  "pkg-spine-progression-default": fails(
    "A book in a right-to-left language that gives no page progression turns its pages left to right",
  ),
  "pkg-spine-progression-pre-paginated": "pass",
  "pkg-spine-progression_ltr": "pass",
  "pkg-spine-progression_rtl": "pass",
  "pkg-spine-unknown": "pass",
  "pkg-title-order": "pass",
  "pkg-unique-id": "pass",
  "pkg-unique-id_duplicate": notApplicable(
    "The book is the second one of `pkg-unique-id`, not a test",
  ),
  "pkg-version-backward": "pass",
  "pss-support": notApplicable(FOOTNOTE_POPUPS),
  "pss-support_ignore-title": notApplicable(FOOTNOTE_POPUPS),
  "pub-cmt-avif": "pass",
  "pub-cmt-gif": "pass",
  "pub-cmt-jpeg": "pass",
  "pub-cmt-jxl": "pass",
  "pub-cmt-mp3": "pass",
  "pub-cmt-mp4": "pass",
  "pub-cmt-opus": "pass",
  "pub-cmt-png": "pass",
  "pub-cmt-svg": "pass",
  "pub-cmt-webp": "pass",
  "pub-data-urls_browsing-context": "pass",
  "pub-data-urls_top-level-content": "pass",
  "pub-external-links": "pass",
  "pub-external-links_consent": "pass",
  "pub-file-urls": "pass",
  "pub-foreign_bad-fallback": fails(
    "A file that no browser can show, with no fallback that one can, never finishes to load",
  ),
  "pub-foreign_image": fails(MANIFEST_FALLBACK),
  "pub-foreign_json-spine": fails(MANIFEST_FALLBACK),
  "pub-foreign_xml-spine": fails(MANIFEST_FALLBACK),
  "pub-foreign_xml-suffix-spine": fails(MANIFEST_FALLBACK),
  "pub-xml-external-id": "pass",
  "pub-xml-names": fails(
    "The browser accepts an XML name with two colons, and shows the page",
  ),
  "pub-xml-non-validating_comment": "pass",
  "pub-xml-non-validating_unclosed": "pass",
  "scr-not-support_ccscript-modify-host": fails(FRAME_SCRIPT),
  "scr-not-support_ccscript-modify-size": fails(FRAME_SCRIPT),
  "scr-readingsystem-features": fails(READING_SYSTEM_OBJECT),
  "scr-readingsystem-support": fails(READING_SYSTEM_OBJECT),
  "scr-readingsystem-support_iframe": fails(READING_SYSTEM_OBJECT),
  "scr-readingsystem-support_iframe_svg": fails(READING_SYSTEM_OBJECT),
  "scr-readingsystem-support_svg": fails(SVG_IN_SPINE),
  "scr-storage-delete": fails(
    "A book writes to the storage of the app, and react-reader has no way to delete it",
  ),
  "scr-support": "pass",
  "scr-support-fallback": notApplicable(
    "The test is for a reader that runs no scripts",
  ),
  "scr-support_iframe": "pass",
  "scr-support_origin": "pass",
  "scr-support_origin_unique": fails(ORIGIN),
  "scr-support_svg": fails(SVG_IN_SPINE),
  "sec-untrusted-consent_network": fails(CONSENT),
  "sec-untrusted-consent_scripting": fails(CONSENT),
}

/**
 * The results of the tests that the W3C marks as deprecated, because EPUB 3.4
 * drops the feature that they are about. Its reports leave them out.
 */
export const resultsOfDeprecatedTests: W3cResults = {
  "css-epub-hyphens": failsIn(["chromium", "firefox"], PREFIXED_CSS),
  "css-epub-line-break": fails(PREFIXED_CSS),
  "css-epub-text-align-last": fails(PREFIXED_CSS),
  "css-epub-text-combine-horizontal": fails(PREFIXED_CSS),
  "css-epub-text-emphasis": fails(PREFIXED_CSS),
  "css-epub-text-orientation": failsIn(["firefox"], PREFIXED_CSS),
  "css-epub-text-transform": fails(PREFIXED_CSS),
  "css-epub-text-underline-position": "pass",
  "css-epub-word-break": failsIn(["firefox"], PREFIXED_CSS),
  "css-epub-writing-mode": failsIn(["firefox"], PREFIXED_CSS),
  "fxl-layout-duplication": notApplicable(EPUBCHECK),
  "fxl-page-spread-break": "pass",
  "fxl-page-spread-center": fails("`rendition:page-spread-center` is ignored"),
  "fxl-spine-overrides_behave-as-global": "pass",
  "fxl-spine-overrides_behave-as-global-bis": "pass",
  "fxl-spine-overrides_duplicate": fails(
    "When a spine item gives two layouts, the last one wins, not the first one",
  ),
  "lay-fxl-layout-default": "pass",
  "lay-fxl-layout-pre-paginated": "pass",
  "lay-fxl-layout-pre-paginated-spreads": "pass",
  "lay-fxl-orientation-default": "pass",
  "lay-fxl-orientation-landscape": fails(
    "A window in portrait shows a book made for landscape with no message",
  ),
  "lay-fxl-page-spread-combined": "pass",
  "lay-fxl-page-spread-left": "pass",
  "lay-fxl-page-spread-right": "pass",
  "lay-fxl-spread-auto": "pass",
  "lay-fxl-spread-both": fails(
    "A window in portrait shows no spread for `rendition:spread-both`",
  ),
  "lay-fxl-spread-default": "pass",
  "lay-fxl-spread-landscape": "pass",
  "lay-fxl-spread-none": "pass",
  "lay-fxl-svg-icb_multi": fails(SVG_IN_SPINE),
  "lay-fxl-xhtml-icb": "pass",
  "lay-fxl-xhtml-icb_device_sizes": fails(
    "A page whose viewport has the size of the device takes half of the window",
  ),
  "lay-fxl-xhtml-icb_invalid_meta": "pass",
  "lay-fxl-xhtml-icb_multi": "pass",
  "lay-fxl-xhtml-icb_multi_declarations": "pass",
  "lay-fxl-xhtml-icb_repeated-in-meta": "pass",
  "lay-fxl-xhtml-icb_units": "pass",
  "lay-pkg-flow-paginated": "pass",
  "lay-pkg-flow-scrolled-continuous": "pass",
  "lay-pkg-flow-scrolled-doc": fails(SCROLLED_DOC),
  "lay-pp-spread-none": "pass",
  "lay-rendition-flow-pre-pag": fails(
    "Fixed layout pages scroll with the rest of a book that scrolls",
  ),
  "ocf-font_obfuscation": fails("Obfuscated fonts are not restored"),
  "ocf-font_obfuscation_bis": "pass",
  "pkg-collections-unknown": "pass",
  "scr-support_scrolled-continuous": "pass",
  "scr-support_scrolled-doc": fails(SCROLLED_DOC),
}

const getResult = (testId: string) => {
  const result = results[testId] ?? resultsOfDeprecatedTests[testId]

  if (!result) throw new Error(`the table has no result for ${testId}`)

  return result
}

export const isTestNotApplicable = (testId: string) => {
  const result = getResult(testId)

  return result !== "pass" && "isNotApplicable" in result
}

export const isTestPassedIn = (testId: string, engine: Engine) => {
  const result = getResult(testId)

  if (result === "pass") return true

  return "failsIn" in result && !result.failsIn.includes(engine)
}

/** Why a test fails or does not apply, or `undefined` when it passes. */
export const getReason = (testId: string) => {
  const result = getResult(testId)

  return result === "pass" ? undefined : result.reason
}
