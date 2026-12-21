import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync } from "node:fs"
import { readdir, readFile } from "node:fs/promises"
import { relative, resolve, sep } from "node:path"
// CommonJS in Node, where a named import of it fails
import JSZip from "jszip"

const W3C_REPOSITORY = "https://github.com/w3c/epub-tests"

/**
 * The commit of the W3C test books that `results.ts` is about. The W3C adds
 * and changes tests, so a newer commit can change the results.
 */
const W3C_REVISION = "eb2a2eb0ba49c3dc9885c825739bd6315b49587f"

const W3C_REPOSITORY_DIRECTORY = resolve(
  import.meta.dirname,
  "../node_modules/.cache/w3c-epub-tests",
)
const W3C_BOOKS_DIRECTORY = resolve(W3C_REPOSITORY_DIRECTORY, "tests")

/** A detached checkout writes its commit there, once every file is out. */
const readCheckedOutRevision = () => {
  const headFile = resolve(W3C_REPOSITORY_DIRECTORY, ".git/HEAD")

  return existsSync(headFile)
    ? readFileSync(headFile, "utf8").trim()
    : undefined
}

/**
 * Downloads the W3C test books, about 370 MB once checked out, unless they are
 * there already.
 */
export const fetchW3cBooks = () => {
  if (readCheckedOutRevision() === W3C_REVISION) return

  mkdirSync(W3C_REPOSITORY_DIRECTORY, { recursive: true })

  const git = (...gitArguments: string[]) =>
    execFileSync("git", gitArguments, {
      cwd: W3C_REPOSITORY_DIRECTORY,
      stdio: "inherit",
    })

  git("init", "--quiet")
  git("fetch", "--quiet", "--depth=1", W3C_REPOSITORY, W3C_REVISION)
  git("checkout", "--quiet", "--force", "--detach", "FETCH_HEAD")
}

const isW3cTestDeprecated = async (testId: string) => {
  const bookDirectory = resolve(W3C_BOOKS_DIRECTORY, testId)
  const packageDocuments = (
    await readdir(bookDirectory, { recursive: true })
  ).filter((file) => file.endsWith(".opf"))
  const contents = await Promise.all(
    packageDocuments.map((file) =>
      readFile(resolve(bookDirectory, file), "utf8"),
    ),
  )

  return contents.some((content) =>
    /"belongs-to-collection">\s*deprecated\s*</.test(content),
  )
}

/** The W3C tests. The directories in `xx-` are their templates. */
export const readW3cTests = async () => {
  const testIds = (await readdir(W3C_BOOKS_DIRECTORY, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("xx-"))
    .map((entry) => entry.name)
    .sort()

  return Promise.all(
    testIds.map(async (id) => ({
      id,
      isDeprecated: await isW3cTestDeprecated(id),
    })),
  )
}

/** A text file of the book of a W3C test, as the W3C wrote it. */
export const readW3cBookTextFile = (testId: string, containerUri: string) =>
  readFile(resolve(W3C_BOOKS_DIRECTORY, testId, containerUri), "utf8")

const zipW3cBook = async (testId: string) => {
  const bookDirectory = resolve(W3C_BOOKS_DIRECTORY, testId)
  const bookZip = new JSZip()

  for (const entry of await readdir(bookDirectory, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile()) continue

    const file = resolve(entry.parentPath, entry.name)

    bookZip.file(
      relative(bookDirectory, file).split(sep).join("/"),
      await readFile(file),
    )
  }

  return bookZip.generateAsync({ type: "nodebuffer" })
}

const END_OF_CENTRAL_DIRECTORY_SIZE = 22
const COMPRESSION_METHOD_BZIP2 = 12

/** Marks each file of a zip as compressed with bzip2, which an EPUB cannot use. */
const declareBzip2 = (zip: Buffer) => {
  const zipWithBzip2 = Buffer.from(zip)

  for (const { signature, compressionMethodOffset } of [
    { signature: "PK\x03\x04", compressionMethodOffset: 8 },
    { signature: "PK\x01\x02", compressionMethodOffset: 10 },
  ]) {
    for (
      let header = zip.indexOf(signature, 0, "latin1");
      header !== -1;
      header = zip.indexOf(signature, header + 1, "latin1")
    ) {
      zipWithBzip2.writeUInt16LE(
        COMPRESSION_METHOD_BZIP2,
        header + compressionMethodOffset,
      )
    }
  }

  return zipWithBzip2
}

const ZIP_SEGMENT_SIZE = 300 * 1024

/** The last segment of a zip split in two, the one a person opens. */
const keepLastSegment = (zip: Buffer) => {
  const lastSegment = Buffer.from(zip.subarray(ZIP_SEGMENT_SIZE))
  const endOfCentralDirectory =
    lastSegment.length - END_OF_CENTRAL_DIRECTORY_SIZE

  // This segment is the second one, and the central directory starts in it.
  lastSegment.writeUInt16LE(1, endOfCentralDirectory + 4)
  lastSegment.writeUInt16LE(1, endOfCentralDirectory + 6)
  lastSegment.writeUInt32LE(
    lastSegment.readUInt32LE(endOfCentralDirectory + 16) - ZIP_SEGMENT_SIZE,
    endOfCentralDirectory + 16,
  )

  return lastSegment
}

/**
 * The tests whose container is what they test. The W3C publishes their files
 * as plain zips, so their container is made here.
 */
const CONTAINER_BY_TEST_ID = new Map<string, (zip: Buffer) => Buffer>([
  ["ocf-zip-comp", declareBzip2],
  ["ocf-zip-mult", keepLastSegment],
])

const W3C_BOOK_PATTERN = /^w3c-(.+)\.epub$/

/** The name the test app serves the book of a W3C test under. */
export const getW3cBookName = (testId: string) => `w3c-${testId}.epub`

export const isW3cBookName = (bookName: string) =>
  W3C_BOOK_PATTERN.test(bookName)

/** The `.epub` file of the W3C test that `getW3cBookName` named. */
export const readW3cBookFile = async (bookName: string) => {
  const testId = W3C_BOOK_PATTERN.exec(bookName)?.[1]

  if (!testId) throw new Error(`${bookName} is not a book of the W3C tests`)

  const zip = await zipW3cBook(testId)

  return CONTAINER_BY_TEST_ID.get(testId)?.(zip) ?? zip
}
