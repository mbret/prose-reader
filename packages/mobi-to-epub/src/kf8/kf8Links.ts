import type { Kf8Position } from "../container/ncx.ts"
import {
  findKf8AnchorIdAtOrBefore,
  findKf8Anchors,
  type Kf8Anchor,
} from "./kf8Anchors.ts"
import {
  assembleKf8Part,
  findKf8FragmentBytesAtPosition,
  findKf8PartAtPosition,
  type Kf8Fragment,
  type Kf8Layout,
  type Kf8Part,
} from "./kf8Layout.ts"

/**
 * Keeps the promise of each key, so that a value is loaded once. A promise
 * that rejects is dropped, so that a later call tries again.
 */
const createPromiseCache = <Key, Value>() => {
  const promiseByKey = new Map<Key, Promise<Value>>()

  return (key: Key, load: () => Promise<Value>) => {
    const cached = promiseByKey.get(key)

    if (cached) return cached

    const loading = load()

    promiseByKey.set(key, loading)
    loading.catch(() => promiseByKey.delete(key))

    return loading
  }
}

/**
 * Finds where KF8 links land in the EPUB: a document and the id of an element
 * in it. An href is a binary string, like the markup it comes from. A
 * position is looked for in the bytes of its fragment first, so that a link
 * rarely puts a whole document together. The anchors of each fragment and of
 * each document are found once.
 */
export const createKf8LinkResolver = ({
  layout,
  readBinaryText,
  partHref,
}: {
  layout: Kf8Layout
  /** Reads a range of the decompressed text as a binary string. */
  readBinaryText: (start: number, end: number) => Promise<string>
  partHref: (partIndex: number) => string
}) => {
  const loadAnchorsOfFragment = createPromiseCache<Kf8Fragment, Kf8Anchor[]>()
  const loadAnchorsOfPart = createPromiseCache<Kf8Part, Kf8Anchor[]>()

  const anchorsOfFragment = (part: Kf8Part, fragment: Kf8Fragment) =>
    loadAnchorsOfFragment(fragment, async () => {
      const fragmentStart =
        part.start + part.skeletonLength + fragment.offsetAfterSkeleton

      return findKf8Anchors(
        await readBinaryText(fragmentStart, fragmentStart + fragment.length),
      )
    })

  const anchorsOfPart = (part: Kf8Part) =>
    loadAnchorsOfPart(part, async () =>
      findKf8Anchors(
        assembleKf8Part(
          part,
          await readBinaryText(part.start, part.start + part.length),
        ),
      ),
    )

  /**
   * The href of the element that a position in the text lands on, the text
   * with each document put together. A position that no document holds
   * lands at the start of the document `fallbackPartIndex`.
   */
  const hrefOfTextOffset = async (
    position: number,
    fallbackPartIndex: number,
  ) => {
    const partAtPosition = findKf8PartAtPosition(layout, position)

    if (!partAtPosition) return partHref(fallbackPartIndex)

    const { part, partIndex } = partAtPosition
    const inFragmentBytes = findKf8FragmentBytesAtPosition(part, position)
    const anchorId =
      (inFragmentBytes &&
        findKf8AnchorIdAtOrBefore(
          await anchorsOfFragment(part, inFragmentBytes.fragment),
          inFragmentBytes.offset,
        )) ??
      findKf8AnchorIdAtOrBefore(
        await anchorsOfPart(part),
        position - part.start,
      )

    return anchorId === undefined
      ? partHref(partIndex)
      : `${partHref(partIndex)}#${anchorId}`
  }

  /** The href of a `kindle:pos` position. One that names no fragment lands on the first document. */
  const hrefOfKf8Position = async ({ fragmentIndex, offset }: Kf8Position) => {
    const fragment = layout.fragments[fragmentIndex]

    return fragment
      ? hrefOfTextOffset(fragment.insertPosition + offset, fragment.partIndex)
      : partHref(0)
  }

  return { hrefOfKf8Position, hrefOfTextOffset }
}
