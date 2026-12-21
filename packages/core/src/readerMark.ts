/**
 * The mark of a reader that core built. It is not enumerable: `extendReader`
 * copies it, and a spread of the reader (`{ ...reader }`) drops it.
 */
const builtReader = Symbol(`prose-reader reader`)

/** Marks the reader that core builds, before any enhancer extends it. */
export const markReader = <Reader extends object>(reader: Reader): Reader =>
  Object.defineProperty(reader, builtReader, { value: true })

/**
 * Throws when `reader` lost the mark of core: an enhancer built it, or a
 * reader below it, with a spread, which copies the value of each getter once
 * instead of the getter.
 */
export const assertReaderNotSpread = (reader: object) => {
  if (builtReader in reader) return

  throw new Error(
    `An enhancer built this reader with a spread ({ ...reader }), which copies the value of each getter of the reader once. Build the reader an enhancer returns with extendReader(reader, extension).`,
  )
}
