import type { Manifest } from "@prose-reader/shared"
import {
  catchError,
  defaultIfEmpty,
  defer,
  EMPTY,
  endWith,
  first,
  forkJoin,
  from,
  fromEvent,
  ignoreElements,
  map,
  merge,
  mergeMap,
  type Observable,
  of,
  switchMap,
  throwError,
  timeout,
} from "rxjs"
import type { Context } from "../../../context/Context.ts"
import { Report } from "../../../report.ts"
import type { ReaderSettingsManager } from "../../../settings/ReaderSettingsManager.ts"
import { ResourceHandler } from "../../../spineItem/resources/ResourceHandler.ts"

/** Bounds a browser that never reports on an asset. */
const ASSET_LOAD_TIMEOUT_MS = 5_000

const CSS_URL = /url\(\s*(['"]?)(.*?)\1\s*\)/g

const SVG_NAMESPACE = `http://www.w3.org/2000/svg`
const XLINK_NAMESPACE = `http://www.w3.org/1999/xlink`

const ELEMENTS_WITH_ASSET_SELECTOR = [
  `img`,
  `video`,
  `audio`,
  // within video and audio
  `source`,
  // stylesheets and other linked resources
  `link`,
  `script`,
  // SVG pictures
  `image`,
].join(`,`)

type DocumentView = Window & typeof globalThis

/**
 * The attribute an element references its asset with. `loadAssets` writes the
 * asset's url to it, and `unloadAssets` revokes that url if it is a blob url.
 * An SVG `<image>` uses `href`, or the XLink `href` of SVG 1.1, which an `href`
 * overrides.
 * @see https://www.w3.org/TR/SVG2/linking.html#XLinkRefAttrs
 */
const getAssetReferenceAttribute = (element: Element) => {
  const attribute =
    element.namespaceURI === SVG_NAMESPACE
      ? (element.getAttributeNodeNS(null, `href`) ??
        element.getAttributeNodeNS(XLINK_NAMESPACE, `href`))
      : (element.getAttributeNode(`src`) ?? element.getAttributeNode(`href`))

  return attribute?.value ? attribute : undefined
}

/**
 * A manifest href is a url, but a manifest may also list an item by its bare
 * path in the archive, which resolves no relative reference. A bare path
 * resolves under this root instead.
 */
const BARE_PATH_ROOT = `http://archive.invalid/`

const toResourceUrl = (href: string) => {
  try {
    return new URL(href, BARE_PATH_ROOT)
  } catch {
    return undefined
  }
}

/** An asset's content, or the url the browser fetches it from by itself. */
type Asset = Blob | URL

const toAsset = async (resource: Response | URL): Promise<Asset> => {
  if (!(resource instanceof URL)) return resource.blob()

  // The app owns this blob url, and `unloadAssets` revokes each one it finds.
  if (resource.protocol === `blob:`) return (await fetch(resource)).blob()

  return resource
}

const createAssetGetter = (
  manifest: Manifest,
  settings: ReaderSettingsManager,
) => {
  const itemsByUrl = new Map<string, Manifest["items"][number]>()
  const itemsByLowerCaseUrl = new Map<string, Manifest["items"][number]>()

  for (const item of manifest.items) {
    const url = toResourceUrl(item.href)?.href

    if (!url) continue

    const lowerCaseUrl = url.toLowerCase()

    if (!itemsByUrl.has(url)) itemsByUrl.set(url, item)
    if (!itemsByLowerCaseUrl.has(lowerCaseUrl)) {
      itemsByLowerCaseUrl.set(lowerCaseUrl, item)
    }
  }

  return (url: URL): Observable<Asset> => {
    const item =
      itemsByUrl.get(url.href) ??
      itemsByLowerCaseUrl.get(url.href.toLowerCase())

    if (!item) return EMPTY

    return from(new ResourceHandler(item, settings).getResource()).pipe(
      mergeMap(toAsset),
    )
  }
}

type GetAsset = ReturnType<typeof createAssetGetter>

const createAssetReference = (asset: Asset, view: DocumentView) =>
  asset instanceof URL ? asset.href : view.URL.createObjectURL(asset)

/**
 * The url the browser fetches an element's reference from. A relative reference
 * has none in a document loaded from a blob.
 */
const resolveAgainstBaseUrl = (element: Element, reference: string) => {
  try {
    return new URL(reference, element.baseURI)
  } catch {
    return undefined
  }
}

/**
 * The browser only fetches, and reports `load` or `error` for, the links it
 * processes and whose reference resolves. Waiting on any other (eg:
 * `rel="pronunciation"`, or a relative reference in a document loaded from a
 * blob) never ends.
 * @see https://html.spec.whatwg.org/multipage/links.html#link-type-stylesheet
 */
const isFetchedStylesheet = (
  element: Element,
  view: DocumentView,
): element is HTMLLinkElement => {
  if (!(element instanceof view.HTMLLinkElement)) return false

  const mimeType = element.type.split(";")[0]?.trim().toLowerCase()
  // link types are case-insensitive, the token list is not
  const relations = Array.from(element.relList, (token) => token.toLowerCase())
  const reference = element.getAttribute("href")

  return (
    relations.includes("stylesheet") &&
    !!reference &&
    !!resolveAgainstBaseUrl(element, reference) &&
    !element.hasAttribute("disabled") &&
    (!mimeType || mimeType === "text/css")
  )
}

const isImageElement = (
  element: Element,
  view: DocumentView,
): element is HTMLImageElement | SVGImageElement =>
  element instanceof view.HTMLImageElement ||
  element instanceof view.SVGImageElement

/**
 * `load` and `error` are dispatched from a task, so a wait subscribed right
 * after the reference is swapped cannot miss them.
 */
const waitForAssetLoad = (element: Element) =>
  merge(
    fromEvent(element, "load"),
    fromEvent(element, "error").pipe(
      mergeMap(() => throwError(() => new Error(`the asset failed`))),
    ),
  ).pipe(timeout({ first: ASSET_LOAD_TIMEOUT_MS }), first())

/**
 * Rules are replaced rather than edited, which Firefox does not allow. Object
 * urls are only created once all of a rule's fonts are in, so none leak when
 * unsubscribed midway.
 */
const rewriteFontFaces = ({
  sheet,
  sheetUrl,
  view,
  getAsset,
}: {
  sheet: CSSStyleSheet
  sheetUrl: URL
  view: DocumentView
  getAsset: GetAsset
}): Observable<never> =>
  defer(() => {
    const fontFaces = Array.from(sheet.cssRules).filter(
      (rule) => rule instanceof view.CSSFontFaceRule,
    )

    const rewrites = fontFaces.map((rule) => {
      const references = Array.from(
        rule.cssText.matchAll(CSS_URL),
        ([, , reference = ``]) => reference,
      )

      const fonts = references.map((reference) =>
        defer(() => getAsset(new URL(reference, sheetUrl))).pipe(
          catchError((error) => {
            Report.warn(`Could not load font ${reference}`, error)

            return EMPTY
          }),
          defaultIfEmpty(undefined),
        ),
      )

      return forkJoin(fonts).pipe(
        map((assets) => {
          const index = Array.from(sheet.cssRules).indexOf(rule)

          if (index === -1 || assets.every((asset) => !asset)) return

          let tokenIndex = 0
          const cssText = rule.cssText.replace(CSS_URL, (token) => {
            const asset = assets[tokenIndex++]

            return asset ? `url("${createAssetReference(asset, view)}")` : token
          })

          sheet.deleteRule(index)
          sheet.insertRule(cssText, index)
        }),
      )
    })

    return merge(...rewrites).pipe(ignoreElements())
  })

/**
 * What the document's load waits for once an element's reference is swapped:
 * a stylesheet and the fonts it declares, or an image, which the chapter is
 * measured and drawn with.
 */
const waitForSwappedAsset = ({
  element,
  asset,
  url,
  view,
  getAsset,
}: {
  element: Element
  asset: Asset
  url: URL
  view: DocumentView
  getAsset: GetAsset
}): Observable<never> => {
  if (isFetchedStylesheet(element, view)) {
    return waitForAssetLoad(element).pipe(
      switchMap(() =>
        // One fetched from its url resolves its own font references.
        element.sheet && !(asset instanceof URL)
          ? rewriteFontFaces({
              sheet: element.sheet,
              sheetUrl: url,
              view,
              getAsset,
            })
          : EMPTY,
      ),
    )
  }

  if (isImageElement(element, view)) {
    return waitForAssetLoad(element).pipe(ignoreElements())
  }

  return EMPTY
}

/**
 * A lazy image away from the viewport would hold the load until the timeout,
 * so it turns eager, before its reference is swapped if it is.
 */
const loadImageEagerly = ({
  element,
  view,
}: {
  element: Element
  view: DocumentView
}) => {
  if (element instanceof view.HTMLImageElement && element.loading === "lazy") {
    element.loading = "eager"
  }
}

/**
 * A stylesheet the document has no sheet of: it failed, or it is still
 * loading. WebKit fires the frame's `load`, and settles `document.fonts.ready`,
 * before a stylesheet another frame is already fetching has arrived. Nothing
 * tells the two apart, so its load starts again, from a copy of the element put
 * in its place: a request in flight is joined, one that failed fails again,
 * and either way the copy reports it.
 */
const waitForRestartedStylesheet = ({
  element,
  view,
}: {
  element: HTMLLinkElement
  view: DocumentView
}): Observable<never> => {
  const copy = element.cloneNode()

  if (!(copy instanceof view.HTMLLinkElement)) return EMPTY

  // In place, as cfis count the element's index.
  element.after(copy)
  element.remove()

  return waitForAssetLoad(copy).pipe(ignoreElements())
}

/**
 * What the document's load waits for when an element keeps its reference, or
 * has none the reader swaps, such as an image with a `srcset` and no `src`:
 * - a stylesheet the document has no sheet of yet;
 * - an image still loading, such as a lazy one, which the frame's `load` does
 *   not wait for.
 */
const waitForUnswappedAsset = ({
  element,
  view,
}: {
  element: Element
  view: DocumentView
}): Observable<never> => {
  if (isFetchedStylesheet(element, view) && !element.sheet) {
    return waitForRestartedStylesheet({ element, view })
  }

  if (element instanceof view.HTMLImageElement && !element.complete) {
    return waitForAssetLoad(element).pipe(ignoreElements())
  }

  return EMPTY
}

/** Never errors: a failed asset is reported and the document loads without it. */
const loadElementAsset = ({
  element,
  documentUrl,
  view,
  getAsset,
}: {
  element: Element
  documentUrl: URL
  view: DocumentView
  getAsset: GetAsset
}): Observable<never> => {
  const referenceAttribute = getAssetReferenceAttribute(element)
  const reference =
    referenceAttribute?.value ?? element.getAttribute(`srcset`) ?? ``

  return defer(() => {
    if (!referenceAttribute) {
      loadImageEagerly({ element, view })

      return waitForUnswappedAsset({ element, view })
    }

    const url = new URL(referenceAttribute.value, documentUrl)

    return getAsset(url).pipe(
      defaultIfEmpty(undefined),
      switchMap((asset) => {
        loadImageEagerly({ element, view })

        const isAlreadyReferenced =
          asset instanceof URL &&
          resolveAgainstBaseUrl(element, referenceAttribute.value)?.href ===
            asset.href

        if (!asset || isAlreadyReferenced) {
          return waitForUnswappedAsset({ element, view })
        }

        element.setAttributeNS(
          referenceAttribute.namespaceURI,
          referenceAttribute.name,
          createAssetReference(asset, view),
        )

        return waitForSwappedAsset({ element, asset, url, view, getAsset })
      }),
    )
  }).pipe(
    catchError((error) => {
      Report.warn(`Could not load asset ${reference}`, error)

      return EMPTY
    }),
  )
}

export const loadAssets =
  ({
    settings,
    item,
    context,
  }: {
    settings: ReaderSettingsManager
    item: Manifest["items"][number]
    context: Context
  }) =>
  (stream: Observable<HTMLIFrameElement>) =>
    stream.pipe(
      switchMap((frameElement) => {
        const document = frameElement.contentDocument
        const view = document?.defaultView
        const documentUrl = toResourceUrl(item.href)

        if (!document || !view || !documentUrl) return of(frameElement)

        const getAsset = createAssetGetter(context.manifest, settings)

        const assetLoads = Array.from(
          document.querySelectorAll(ELEMENTS_WITH_ASSET_SELECTOR),
          (element) =>
            loadElementAsset({
              element,
              documentUrl,
              view,
              getAsset,
            }),
        )

        return merge(...assetLoads).pipe(endWith(frameElement))
      }),
    )

const revokeFontUrls = (sheet: CSSStyleSheet, view: DocumentView) => {
  for (const rule of sheet.cssRules) {
    if (!(rule instanceof view.CSSFontFaceRule)) continue

    // eg: `url("font.woff2") format("woff2"), url(blob:http://example.com/1234) format("opentype")`
    const fontUrls = rule.style
      .getPropertyValue(`src`)
      .match(/blob:[^,\s'")]+/g)

    for (const url of fontUrls ?? []) view.URL.revokeObjectURL(url)
  }
}

/**
 * Revokes every blob url the frame's document references an asset or a font
 * with: those `loadAssets` swapped in, and the picture a generated image page
 * is written with. `loadAssets` rewrites the fonts of a stylesheet only when it
 * swaps in its blob url, and the rules of one from another origin cannot be
 * read.
 */
export const unloadAssets = (frameElement?: HTMLIFrameElement) => {
  const document = frameElement?.contentDocument
  const view = document?.defaultView

  if (!document || !view) return

  for (const element of document.querySelectorAll(
    ELEMENTS_WITH_ASSET_SELECTOR,
  )) {
    const url = getAssetReferenceAttribute(element)?.value

    if (!url?.startsWith(`blob:`)) continue

    view.URL.revokeObjectURL(url)

    if (element instanceof view.HTMLLinkElement && element.sheet) {
      revokeFontUrls(element.sheet, view)
    }
  }
}
