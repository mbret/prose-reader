import type { Archive } from "@prose-reader/archive-reader"
import {
  BehaviorSubject,
  catchError,
  defer,
  distinctUntilChanged,
  EMPTY,
  filter,
  finalize,
  first,
  from,
  map,
  mergeMap,
  mergeWith,
  NEVER,
  type ObservedValueOf,
  Subject,
  switchMap,
  tap,
  timer,
} from "rxjs"
import { Report } from "./report.ts"

class ArchiveEntry {
  state$ = new BehaviorSubject<{
    status: "idle" | "loading" | "success" | "error"
    error?: unknown | undefined
    archive?: undefined | Archive
    locks: number
  }>({
    status: `idle`,
    locks: 0,
  })

  constructor(private cleanArchiveAfter: number) {}

  update(update: Partial<ObservedValueOf<typeof this.state$>>) {
    this.state$.next({ ...this.state$.getValue(), ...update })
  }

  get locks$() {
    return this.state$.pipe(map(({ locks }) => locks))
  }

  get state() {
    return this.state$.getValue()
  }

  get isUnlocked$() {
    return this.locks$.pipe(
      map((locks) => locks <= 0),
      distinctUntilChanged(),
    )
  }

  get overTTL$() {
    return this.isUnlocked$.pipe(
      switchMap((isUnlocked) =>
        !isUnlocked
          ? NEVER
          : this.cleanArchiveAfter === Infinity
            ? NEVER
            : timer(this.cleanArchiveAfter),
      ),
    )
  }
}

export const createArchiveLoader = ({
  getArchive,
  cleanArchiveAfter = 5 * 60 * 1000, // 5mn
}: {
  getArchive: (key: string) => Promise<Archive>
  cleanArchiveAfter?: number
}) => {
  const loadSubject = new Subject<string>()
  /**
   * The key whose archive stays open for `cleanArchiveAfter` once nothing holds
   * it: the last one accessed, or none after a purge. Any other archive closes
   * as soon as it has loaded and nothing holds it.
   */
  const keyKeptAfterRelease$ = new BehaviorSubject<string | undefined>(
    undefined,
  )
  const archives: Record<string, ArchiveEntry> = {}

  const loadArchive$ = loadSubject.pipe(
    mergeMap((key) => {
      const archiveEntry = archives[key]

      if (archiveEntry?.state.status !== "idle") return EMPTY

      let isClosed = false

      const cleanupArchive = (key: string) => {
        Report.debug(`Cleaning up archive with key: ${key}`)

        const entry = archives[key]

        delete archives[key]

        if (!isClosed) {
          entry?.state.archive?.close()
          isClosed = true
        }
      }

      archiveEntry.update({
        status: "loading",
      })

      const archive$ = from(getArchive(key))

      return archive$.pipe(
        tap((archive) => {
          archiveEntry.update({
            archive,
            status: "success",
          })
        }),
        catchError((error) => {
          cleanupArchive(key)

          archiveEntry.update({
            status: "error",
            error,
          })

          return EMPTY
        }),
        switchMap(() =>
          keyKeptAfterRelease$.pipe(
            map((keyKeptAfterRelease) => keyKeptAfterRelease === key),
            distinctUntilChanged(),
            switchMap((isKeptAfterRelease) =>
              isKeptAfterRelease
                ? archiveEntry.overTTL$
                : archiveEntry.isUnlocked$.pipe(filter(Boolean)),
            ),
            first(),
            tap(() => {
              cleanupArchive(key)
            }),
          ),
        ),
      )
    }),
  )

  /**
   * Emits the archive of `key`, loading it on the first access, and holds it
   * until the subscription ends. Once nothing holds it, the archive closes:
   * `cleanArchiveAfter` later if `key` is still the last one accessed, at once
   * if it is not or after a `purge`. Errors when the archive fails to load.
   */
  const access = (key: string) =>
    defer(() => {
      keyKeptAfterRelease$.next(key)

      const archiveEntry = archives[key] ?? new ArchiveEntry(cleanArchiveAfter)

      archives[key] = archiveEntry

      archiveEntry.update({
        locks: archiveEntry.state.locks + 1,
      })

      loadSubject.next(key)

      return archiveEntry.state$.pipe(
        map(({ status, error, archive }) => {
          if (status === "error") throw error

          return archive
        }),
        filter((archive): archive is Archive => archive !== undefined),
        first(),
        mergeWith(NEVER),
        finalize(function releaseArchive() {
          archiveEntry.update({
            locks: archiveEntry.state.locks - 1,
          })
        }),
      )
    })

  /**
   * Closes every archive as soon as it has loaded and nothing holds it, unless
   * its key is accessed again before.
   */
  const purge = () => {
    keyKeptAfterRelease$.next(undefined)
  }

  loadArchive$.subscribe()

  return {
    access,
    purge,
    _archives: archives,
  }
}
