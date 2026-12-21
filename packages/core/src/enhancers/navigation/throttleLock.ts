import { finalize, type Observable, tap, throttleTime } from "rxjs"
import type { Reader } from "../../reader.ts"

export const throttleLock =
  ({ reader, duration }: { reader: Reader; duration: number }) =>
  <T>(stream: Observable<T>) => {
    let unlockFn: (() => void) | undefined
    const unlock = () => {
      unlockFn?.()
      unlockFn = undefined
    }

    return stream.pipe(
      tap(() => {
        // Without a book, there is no navigation to hold.
        if (!unlockFn && reader.book) {
          unlockFn = reader.navigation.lock()
        }
      }),
      throttleTime(duration, undefined, {
        trailing: true,
        leading: true,
      }),
      tap(unlock),
      finalize(unlock),
    )
  }
