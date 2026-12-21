/**
 * The reader of an enhancer: the properties of `reader`, and those of
 * `extension`, which replace the ones of `reader` that it names.
 *
 * Build the reader an enhancer returns with it, rather than with
 * `{ ...reader, ...extension }`. A spread reads each getter once and copies
 * its value, so a property that follows the reader, such as `reader.book`,
 * would keep the value it had when the enhancer ran. `extendReader` copies the
 * getters themselves.
 *
 * The reader's `mount()` throws when an enhancer built the reader with a
 * spread: a spread drops a mark of the reader that `extendReader` keeps.
 */
export const extendReader = <Reader extends object, Extension extends object>(
  reader: Reader,
  extension: Extension,
): Reader & Extension =>
  // Cast: defineProperties types its result as the object it was given, and
  // the descriptors it defines are those of reader, then of extension.
  Object.defineProperties(
    {},
    {
      ...Object.getOwnPropertyDescriptors(reader),
      ...Object.getOwnPropertyDescriptors(extension),
    },
  ) as Reader & Extension
