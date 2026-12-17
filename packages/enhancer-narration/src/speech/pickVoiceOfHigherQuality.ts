const parseLanguageTag = (languageTag: string) => {
  try {
    // Some books, and some browsers on Android, write a tag with an
    // underscore: "en_US".
    const { language, region } = new Intl.Locale(
      languageTag.replaceAll("_", "-"),
    )

    return { language, region }
  } catch {
    // Not a language tag, such as the "eng-US-f000" of Firefox on Android.
    return undefined
  }
}

/**
 * How much better a voice sounds than the plain voices of its device, from
 * the marks its browser gives it. A voice with no mark is 0.
 *
 * - macOS and iOS have up to three variants of a voice. On a system in
 *   English, Chrome and Firefox give the variant in the name of the voice:
 *   "Ava (Premium)". Safari gives it in the URI:
 *   "com.apple.voice.premium.en-US.Ava".
 * - Windows and Edge name "(Natural)" a voice that a neural network makes.
 *
 * The "Google" voices of Chrome have no mark here: Chrome stops one that
 * speaks a text for more than about 15 seconds.
 */
const getQualityOfVoice = ({ name, voiceURI }: SpeechSynthesisVoice) => {
  if (
    /\((Premium|Natural)\)/.test(name) ||
    /(^|[._-])premium([._-]|$)/.test(voiceURI)
  ) {
    return 2
  }

  if (
    /\(Enhanced\)/.test(name) ||
    /(^|[._-])enhanced([._-]|$)/.test(voiceURI)
  ) {
    return 1
  }

  return 0
}

/**
 * Picks a voice that sounds better than the plain voices of the device, for
 * the language of a text. It gives `undefined` when it knows none: the
 * browser then picks the voice.
 *
 * It picks the voice of the best quality. Between two of them, it picks a
 * voice of the device before a remote one, then a voice of the most common
 * region of the language, then the first one the browser lists.
 */
export const pickVoiceOfHigherQuality = ({
  language,
  voices,
  includeRemoteVoices,
}: {
  language: string | undefined
  voices: SpeechSynthesisVoice[]
  includeRemoteVoices: boolean
}): SpeechSynthesisVoice | undefined => {
  const languageOfText =
    language === undefined ? undefined : parseLanguageTag(language)

  if (!languageOfText) return undefined

  const mostCommonRegionOfLanguage = new Intl.Locale(
    languageOfText.language,
  ).maximize().region
  let pickedVoice: SpeechSynthesisVoice | undefined
  let preferenceForPickedVoice = 0

  for (const voice of voices) {
    const quality = getQualityOfVoice(voice)

    if (quality === 0 || (!voice.localService && !includeRemoteVoices)) {
      continue
    }

    const languageOfVoice = parseLanguageTag(voice.lang)

    if (
      languageOfVoice?.language !== languageOfText.language ||
      // A text that names its region is read with the accent of that region.
      (languageOfText.region !== undefined &&
        languageOfVoice.region !== languageOfText.region)
    ) {
      continue
    }

    const preferenceForVoice =
      quality * 4 +
      (voice.localService ? 2 : 0) +
      (languageOfVoice.region === mostCommonRegionOfLanguage ? 1 : 0)

    if (preferenceForVoice > preferenceForPickedVoice) {
      pickedVoice = voice
      preferenceForPickedVoice = preferenceForVoice
    }
  }

  return pickedVoice
}
