import type { JSHandle, Page } from "@playwright/test"
import type { Reader, ReaderBook } from "@prose-reader/core"

/**
 * The reader a scenario's `index.tsx` exposes as `window.reader`, once it
 * does, as a handle to evaluate against: a page function given to its
 * `evaluate` receives the reader, typed, as its first argument. A scenario
 * whose reader carries enhancers names its type, such as
 * `getReader<AudioEnhancedReader>(page)`. The handle lives as long as the
 * page's document: get it again after a navigation or a reload.
 *
 * ```ts
 * const reader = await getReader(page)
 *
 * await reader.evaluate((reader, indexOrId) => {
 *   reader.navigation.goToSpineItem({ indexOrId })
 * }, 2)
 * ```
 */
/**
 * The settings a spec can update from outside the page: all but the one that
 * holds a function, which cannot be sent into the page.
 */
export type SettingsSentIntoPage = Omit<
  Parameters<Reader["settings"]["update"]>[0],
  "getRenderer"
>

/** A reader with its book loaded, as every scenario exposes it. */
export type LoadedReader<ScenarioReader extends Reader> = ScenarioReader & {
  readonly book: ReaderBook
}

export const getReader = <ScenarioReader extends Reader = Reader>(
  page: Page,
): Promise<JSHandle<LoadedReader<ScenarioReader>>> =>
  page.waitForFunction(
    // The page's window is untyped: the scenario's index.tsx sets its reader,
    // once it has loaded its book, which this waits for.
    () =>
      (window as unknown as { reader: LoadedReader<ScenarioReader> }).reader,
  )
