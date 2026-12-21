import { useEffect } from "react"
import { useLiveRef } from "reactjrx"
import { distinctUntilChanged, filter, map } from "rxjs"
import {
  useReaderContext,
  useReaderContextValue,
} from "../context/useReaderContext.ts"
import type {
  ManagedSettingName,
  ReactReaderSettings,
} from "./managedSettings.ts"
import {
  changeManagedSettingValue,
  getManagedSettingInEffect,
  MANAGED_SETTING_SOURCE_KEYS,
} from "./settingValues.ts"
import { useScreenSettingsScopeReference } from "./useScreenSettingsScopeReference.ts"

/**
 * Keeps one of the reader's settings on the value in effect for this book.
 *
 * The value the reader holds when react-reader meets it, such as the one it
 * was created with, is replaced, not reported. A value the reader takes after
 * that and that is not the value in effect, such as one set with
 * `reader.settings.update()`, is reported to the app as `"internal"`. While the
 * app gives a value with the scope in effect, the reader keeps it until the
 * value in effect changes.
 *
 * The value in effect is read from the context as it is when the reader
 * takes a value, which can be ahead of the last render: when the reader loads
 * the next book, react-reader drops the book values from the context and gives
 * the reader its new values in one go, before React renders again.
 */
export const useSyncReaderSettingWithManagedValue = <
  Name extends ManagedSettingName,
>(
  name: Name,
) => {
  const context = useReaderContext()
  const settingSources = useReaderContextValue([...MANAGED_SETTING_SOURCE_KEYS])
  const { reader } = settingSources
  const screen = useScreenSettingsScopeReference()
  const screenRef = useLiveRef(screen)
  const { value: valueInEffect } = getManagedSettingInEffect(
    settingSources,
    name,
    screen,
  )

  // Declared before the subscription below: the reader holds the value in
  // effect by the time it subscribes, so the value it meets is not reported.
  useEffect(
    function writeValueInEffectIntoReader() {
      const isStillInEffect =
        valueInEffect ===
        getManagedSettingInEffect(context.value, name, screenRef.current).value

      // A value in effect newer than this render's is written by the render
      // it starts.
      if (
        !reader ||
        valueInEffect === undefined ||
        !isStillInEffect ||
        reader.settings.values[name] === valueInEffect
      ) {
        return
      }

      const readerSettings: ReactReaderSettings = {}

      readerSettings[name] = valueInEffect
      reader.settings.update(readerSettings)
    },
    [reader, name, valueInEffect, context, screenRef],
  )

  useEffect(
    function reportReaderValuesOtherThanValueInEffect() {
      const subscription = reader?.settings.values$
        .pipe(
          map((settings) => settings[name]),
          distinctUntilChanged(),
          map((readerValue) => ({
            readerValue,
            inEffect: getManagedSettingInEffect(
              context.value,
              name,
              screenRef.current,
            ),
          })),
          filter(function isOtherThanValueInEffect({ readerValue, inEffect }) {
            return readerValue !== inEffect.value
          }),
        )
        .subscribe(function reportInternalChange({ readerValue, inEffect }) {
          changeManagedSettingValue(
            context,
            name,
            inEffect.scope,
            readerValue,
            "internal",
          )
        })

      return function stopReportingReaderValues() {
        subscription?.unsubscribe()
      }
    },
    [reader, name, context, screenRef],
  )
}
