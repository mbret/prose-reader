import type { OpenedBook } from "../openedBook"

/**
 * Judges an opened book the way the W3C test says to, on what a person sees:
 * whether the test passes. It throws only when it cannot judge.
 */
export type Check = (book: OpenedBook) => Promise<boolean>

/** The checks of some W3C tests, by test id. */
export type Checks = Record<string, Check>
