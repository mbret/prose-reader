/** In lower case, as ISO 15924 names them: the ones in use today. */
const SCRIPTS_WRITTEN_RIGHT_TO_LEFT: ReadonlySet<string> = new Set([
  `adlm`,
  `arab`,
  `aran`,
  `hebr`,
  `mand`,
  `nkoo`,
  `rohg`,
  `samr`,
  `syrc`,
  `thaa`,
])

/**
 * The languages whose usual script goes from right to left, by the code that a
 * language tag gives them, and by the three-letter code that some books give.
 * `Intl.Locale` knows them too, but React Native does not have it.
 */
const LANGUAGES_WRITTEN_RIGHT_TO_LEFT: ReadonlySet<string> = new Set([
  `ar`,
  `ara`,
  `arz`,
  `azb`,
  `ckb`,
  `div`,
  `dv`,
  `fa`,
  `fas`,
  `he`,
  `heb`,
  `iw`,
  `ji`,
  `kas`,
  `ks`,
  `lrc`,
  `mzn`,
  `nqo`,
  `per`,
  `pnb`,
  `prs`,
  `ps`,
  `pus`,
  `sd`,
  `sdh`,
  `skr`,
  `snd`,
  `syr`,
  `ug`,
  `uig`,
  `ur`,
  `urd`,
  `yi`,
  `yid`,
])

/**
 * `rtl` for the tag of a language that is written from right to left, in the
 * script that the tag names or else in its usual one. `undefined` for any other
 * tag: the direction of its books is not known from it, as a Japanese book can
 * go either way.
 */
export const readingDirectionOfLanguage = (
  languageTag: string,
): `rtl` | undefined => {
  const [language = ``, ...subtags] = languageTag
    .trim()
    .toLowerCase()
    .split(/[-_]/)
  // a script comes before anything but the extended languages, of three letters
  const subtagInPlaceOfScript = subtags.find(
    (subtag) => !/^[a-z]{3}$/.test(subtag),
  )
  const script = subtagInPlaceOfScript?.match(/^[a-z]{4}$/)?.[0]
  const isWrittenRightToLeft =
    script === undefined
      ? LANGUAGES_WRITTEN_RIGHT_TO_LEFT.has(language)
      : SCRIPTS_WRITTEN_RIGHT_TO_LEFT.has(script)

  return isWrittenRightToLeft ? `rtl` : undefined
}
