import { describe, expect, it } from "vitest"
import { readingDirectionOfLanguage } from "./readingDirectionOfLanguage.ts"

const LETTERS = Array.from(`abcdefghijklmnopqrstuvwxyz`)
const TWO_LETTER_TAGS = LETTERS.flatMap((first) =>
  LETTERS.map((second) => `${first}${second}`),
)
const THREE_LETTER_TAGS = TWO_LETTER_TAGS.flatMap((firstLetters) =>
  LETTERS.map((third) => `${firstLetters}${third}`),
)

const isWrittenRightToLeft = (tag: string) =>
  new Intl.Locale(tag).getTextInfo().direction === `rtl`

describe(`readingDirectionOfLanguage`, () => {
  it(`should agree with Unicode on every two-letter language in use`, () => {
    const avestan = `ae`

    expect(TWO_LETTER_TAGS.filter(readingDirectionOfLanguage)).toEqual(
      TWO_LETTER_TAGS.filter(
        (tag) => tag !== avestan && isWrittenRightToLeft(tag),
      ),
    )
  })

  it(`should give no direction that Unicode does not to a three-letter language`, () => {
    expect(
      THREE_LETTER_TAGS.filter(readingDirectionOfLanguage).filter(
        (tag) => !isWrittenRightToLeft(tag),
      ),
    ).toEqual([])
  })

  it.each([
    [`ar`, `rtl`],
    [`ar-EG`, `rtl`],
    [`AR_eg`, `rtl`],
    [`heb`, `rtl`],
    [`az-Arab-IR`, `rtl`],
    [`ar-Latn`, undefined],
    [`yi-Latn-US`, undefined],
    [`zh-yue-Hebr`, `rtl`],
    [`ar-u-nu-latn`, `rtl`],
    [`ar-x-latn`, `rtl`],
    [`en-x-arab`, undefined],
    [`en`, undefined],
    [`ja`, undefined],
    [``, undefined],
    [`Arabic`, undefined],
  ])(`should give the direction of %s: %s`, (tag, direction) => {
    expect(readingDirectionOfLanguage(tag)).toBe(direction)
  })
})
