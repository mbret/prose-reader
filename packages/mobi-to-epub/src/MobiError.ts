/**
 * Why a file cannot be read:
 * - `not-mobi`: the file is not a MOBI book.
 * - `drm`: the book is encrypted. It is never decrypted.
 * - `unsupported-compression`: the text uses a compression this package does
 *   not know.
 * - `unsupported-format`: the file holds only a KF8 (AZW3) book, which this
 *   package does not convert yet.
 * - `corrupt`: a structure of the file is not valid.
 */
export type MobiErrorReason =
  | "not-mobi"
  | "drm"
  | "unsupported-compression"
  | "unsupported-format"
  | "corrupt"

/** The error that `openMobi` rejects with. `reason` says why the file cannot be read. */
export class MobiError extends Error {
  readonly reason: MobiErrorReason

  constructor(reason: MobiErrorReason, message: string) {
    super(message)
    this.name = "MobiError"
    this.reason = reason
  }
}
