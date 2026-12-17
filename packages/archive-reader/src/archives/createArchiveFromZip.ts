import { detectMimeTypeFromName } from "@prose-reader/shared"
import { createArchiveFromEntries } from "./createArchiveFromEntries.ts"
import type { Archive } from "./types.ts"

/**
 * The zip format, as far as reading a book needs it.
 * @see https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT
 */
const END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50
const END_OF_CENTRAL_DIRECTORY_SIZE = 22
const MAXIMUM_ZIP_COMMENT_SIZE = 0xffff
const ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIGNATURE = 0x07064b50
const ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIZE = 20
const ZIP64_END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06064b50
const ZIP64_END_OF_CENTRAL_DIRECTORY_SIZE = 56
const ZIP64_EXTENDED_INFORMATION_FIELD_ID = 0x0001
const CENTRAL_DIRECTORY_HEADER_SIGNATURE = 0x02014b50
const CENTRAL_DIRECTORY_HEADER_SIZE = 46
const LOCAL_FILE_HEADER_SIGNATURE = 0x04034b50
const LOCAL_FILE_HEADER_SIZE = 30
const ENCRYPTED_FLAG = 0x0001
const MS_DOS_DIRECTORY_ATTRIBUTE = 0x10
const STORED_COMPRESSION_METHOD = 0
const DEFLATE_COMPRESSION_METHOD = 8
/** A 16 or 32 bit field holding this value moved to the zip64 records. */
const ZIP64_SHORT_PLACEHOLDER = 0xffff
const ZIP64_LONG_PLACEHOLDER = 0xffffffff

type ZipEntryLocation = {
  uri: string
  isDirectory: boolean
  isEncrypted: boolean
  compressionMethod: number
  compressedSize: number
  uncompressedSize: number
  localFileHeaderOffset: number
}

type CentralDirectoryLocation = {
  numberOfEntries: number
  size: number
  offset: number
}

/**
 * `Blob.slice` clamps a range past the end of the zip, which would read
 * fewer bytes than the zip claims to hold there.
 */
const assertWithinZip = (
  zip: Blob,
  start: number,
  end: number,
  description: string,
) => {
  if (start < 0 || end > zip.size) {
    throw new Error(`The zip is corrupt: ${description} is outside the file.`)
  }
}

const readZipBytes = async (
  zip: Blob,
  start: number,
  end: number,
  description: string,
) => {
  assertWithinZip(zip, start, end, description)

  return new DataView(await zip.slice(start, end).arrayBuffer())
}

const readUint64 = (view: DataView, offset: number) =>
  Number(view.getBigUint64(offset, true))

/**
 * Zip64 replaces each field that does not fit its 32 bits by a placeholder,
 * and gives the value in the zip64 end of central directory record.
 */
const readZip64CentralDirectoryLocation = async (
  zip: Blob,
  endOfCentralDirectoryOffset: number,
): Promise<CentralDirectoryLocation> => {
  const locatorOffset =
    endOfCentralDirectoryOffset - ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIZE
  const locator =
    locatorOffset < 0
      ? undefined
      : await readZipBytes(
          zip,
          locatorOffset,
          endOfCentralDirectoryOffset,
          `the zip64 end of central directory locator`,
        )

  if (
    locator?.getUint32(0, true) !==
    ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR_SIGNATURE
  ) {
    throw new Error(
      `The zip is corrupt: it declares a zip64 central directory, but has no zip64 end of central directory locator.`,
    )
  }

  const recordOffset = readUint64(locator, 8)
  const record = await readZipBytes(
    zip,
    recordOffset,
    recordOffset + ZIP64_END_OF_CENTRAL_DIRECTORY_SIZE,
    `the zip64 end of central directory record`,
  )

  if (record.getUint32(0, true) !== ZIP64_END_OF_CENTRAL_DIRECTORY_SIGNATURE) {
    throw new Error(
      `The zip is corrupt: its zip64 end of central directory record is missing.`,
    )
  }

  return {
    numberOfEntries: readUint64(record, 32),
    size: readUint64(record, 40),
    offset: readUint64(record, 48),
  }
}

/**
 * The end of central directory record closes the file, followed only by a
 * comment of up to 64 KiB. It says where the central directory, the list of
 * the entries, is.
 */
const readCentralDirectoryLocation = async (
  zip: Blob,
): Promise<CentralDirectoryLocation> => {
  const tailOffset = Math.max(
    0,
    zip.size - END_OF_CENTRAL_DIRECTORY_SIZE - MAXIMUM_ZIP_COMMENT_SIZE,
  )
  const tail = await readZipBytes(
    zip,
    tailOffset,
    zip.size,
    `the end of central directory record`,
  )

  for (
    let offset = tail.byteLength - END_OF_CENTRAL_DIRECTORY_SIZE;
    offset >= 0;
    offset--
  ) {
    if (tail.getUint32(offset, true) !== END_OF_CENTRAL_DIRECTORY_SIGNATURE) {
      continue
    }

    const numberOfEntries = tail.getUint16(offset + 10, true)
    const size = tail.getUint32(offset + 12, true)
    const centralDirectoryOffset = tail.getUint32(offset + 16, true)
    const isZip64 =
      numberOfEntries === ZIP64_SHORT_PLACEHOLDER ||
      size === ZIP64_LONG_PLACEHOLDER ||
      centralDirectoryOffset === ZIP64_LONG_PLACEHOLDER

    if (isZip64) {
      return readZip64CentralDirectoryLocation(zip, tailOffset + offset)
    }

    return { numberOfEntries, size, offset: centralDirectoryOffset }
  }

  throw new Error(
    `The file is not a zip: it has no end of central directory record.`,
  )
}

/**
 * Reads the 64 bit values of the zip64 extended information extra field. It
 * holds, in this order, only the values whose header field is a placeholder.
 */
const readZip64ExtendedInformation = (
  centralDirectory: DataView,
  extraFieldOffset: number,
  extraFieldLength: number,
  placeholders: {
    uncompressedSize: number
    compressedSize: number
    localFileHeaderOffset: number
  },
) => {
  const values = { ...placeholders }
  const extraFieldEnd = extraFieldOffset + extraFieldLength
  let offset = extraFieldOffset

  while (offset + 4 <= extraFieldEnd) {
    const fieldId = centralDirectory.getUint16(offset, true)
    const fieldSize = centralDirectory.getUint16(offset + 2, true)

    if (fieldId === ZIP64_EXTENDED_INFORMATION_FIELD_ID) {
      let valueOffset = offset + 4

      for (const key of [
        `uncompressedSize`,
        `compressedSize`,
        `localFileHeaderOffset`,
      ] as const) {
        if (placeholders[key] !== ZIP64_LONG_PLACEHOLDER) continue

        if (valueOffset + 8 > offset + 4 + fieldSize) {
          throw new Error(
            `The zip is corrupt: an entry's zip64 extended information has no ${key}.`,
          )
        }

        values[key] = readUint64(centralDirectory, valueOffset)
        valueOffset += 8
      }

      return values
    }

    offset += 4 + fieldSize
  }

  return values
}

const readZipEntryLocations = async (
  zip: Blob,
): Promise<ZipEntryLocation[]> => {
  const location = await readCentralDirectoryLocation(zip)
  const centralDirectory = await readZipBytes(
    zip,
    location.offset,
    location.offset + location.size,
    `the central directory`,
  )
  // A name is UTF-8 when its entry says so. Most zips whose entries do not say
  // hold UTF-8 names too, so every name is read as UTF-8, as jszip does by
  // default. Unlike jszip, the Info-ZIP Unicode Path extra field (0x7075) is
  // not read.
  const nameDecoder = new TextDecoder()
  const entries: ZipEntryLocation[] = []
  let offset = 0

  for (let index = 0; index < location.numberOfEntries; index++) {
    if (
      offset + CENTRAL_DIRECTORY_HEADER_SIZE > centralDirectory.byteLength ||
      centralDirectory.getUint32(offset, true) !==
        CENTRAL_DIRECTORY_HEADER_SIGNATURE
    ) {
      throw new Error(
        `The zip is corrupt: its central directory ends before its entry ${index + 1} of ${location.numberOfEntries}.`,
      )
    }

    const flags = centralDirectory.getUint16(offset + 8, true)
    const compressionMethod = centralDirectory.getUint16(offset + 10, true)
    const nameLength = centralDirectory.getUint16(offset + 28, true)
    const extraFieldLength = centralDirectory.getUint16(offset + 30, true)
    const commentLength = centralDirectory.getUint16(offset + 32, true)
    const externalAttributes = centralDirectory.getUint32(offset + 38, true)
    const nameOffset = offset + CENTRAL_DIRECTORY_HEADER_SIZE
    const nextEntryOffset =
      nameOffset + nameLength + extraFieldLength + commentLength

    if (nextEntryOffset > centralDirectory.byteLength) {
      throw new Error(
        `The zip is corrupt: its central directory ends inside its entry ${index + 1} of ${location.numberOfEntries}.`,
      )
    }

    const name = nameDecoder.decode(
      new Uint8Array(
        centralDirectory.buffer,
        centralDirectory.byteOffset + nameOffset,
        nameLength,
      ),
    )
    const isDirectory =
      name.endsWith(`/`) ||
      (externalAttributes & MS_DOS_DIRECTORY_ATTRIBUTE) !== 0
    const sizesAndOffset = readZip64ExtendedInformation(
      centralDirectory,
      nameOffset + nameLength,
      extraFieldLength,
      {
        compressedSize: centralDirectory.getUint32(offset + 20, true),
        uncompressedSize: centralDirectory.getUint32(offset + 24, true),
        localFileHeaderOffset: centralDirectory.getUint32(offset + 42, true),
      },
    )

    entries.push({
      uri: isDirectory && !name.endsWith(`/`) ? `${name}/` : name,
      isDirectory,
      isEncrypted: (flags & ENCRYPTED_FLAG) !== 0,
      compressionMethod,
      ...sizesAndOffset,
    })

    offset = nextEntryOffset
  }

  return entries
}

/**
 * The data of an entry follows its local file header, whose name and extra
 * field can differ in length from the ones of the central directory.
 */
const readEntryDataOffset = async (zip: Blob, entry: ZipEntryLocation) => {
  const localFileHeader = await readZipBytes(
    zip,
    entry.localFileHeaderOffset,
    entry.localFileHeaderOffset + LOCAL_FILE_HEADER_SIZE,
    `the local file header of ${entry.uri}`,
  )

  if (localFileHeader.getUint32(0, true) !== LOCAL_FILE_HEADER_SIGNATURE) {
    throw new Error(
      `The zip is corrupt: it has no local file header for ${entry.uri}.`,
    )
  }

  return (
    entry.localFileHeaderOffset +
    LOCAL_FILE_HEADER_SIZE +
    localFileHeader.getUint16(26, true) +
    localFileHeader.getUint16(28, true)
  )
}

const createEntryReader = (zip: Blob, entry: ZipEntryLocation) => {
  const mimeType = detectMimeTypeFromName(entry.uri) ?? ``
  let dataOffset: Promise<number> | undefined

  const readCompressedData = async () => {
    if (entry.isEncrypted) {
      throw new Error(`${entry.uri} is encrypted, which is not supported.`)
    }

    dataOffset ??= readEntryDataOffset(zip, entry)

    const start = await dataOffset
    const end = start + entry.compressedSize

    assertWithinZip(zip, start, end, `the data of ${entry.uri}`)

    return zip.slice(start, end, mimeType)
  }

  /** A stored entry is its slice of the zip, read only when its bytes are. */
  const readDecompressedData = async (): Promise<Blob | Response> => {
    const compressedData = await readCompressedData()

    switch (entry.compressionMethod) {
      case STORED_COMPRESSION_METHOD:
        return compressedData
      case DEFLATE_COMPRESSION_METHOD:
        return new Response(
          compressedData
            .stream()
            .pipeThrough(new DecompressionStream(`deflate-raw`)),
          // `Response.blob()` gives the blob the response's content type
          mimeType ? { headers: { "content-type": mimeType } } : undefined,
        )
      default:
        throw new Error(
          `${entry.uri} uses the zip compression method ${entry.compressionMethod}, which is not supported. Only stored and deflate entries are.`,
        )
    }
  }

  return {
    blob: async () => {
      const data = await readDecompressedData()

      return data instanceof Blob ? data : data.blob()
    },
    arrayBuffer: async () => (await readDecompressedData()).arrayBuffer(),
  }
}

/**
 * Reads a zip file, such as an EPUB or a CBZ, with no library: the platform's
 * `DecompressionStream` inflates the entries. Each entry is read from the
 * blob when its content is asked for, so a `File` the user picked is never
 * read whole.
 *
 * Reads stored and deflated entries, and zip64 files. An encrypted entry, or
 * one compressed with another method, fails when its content is read.
 *
 * `name` defaults to the name of a `File`, and `encodingFormat` to the blob's
 * type.
 */
export const createArchiveFromZip = async (
  zip: Blob,
  {
    orderByAlpha,
    // `File` is missing from some runtimes, such as React Native's
    name = typeof File !== `undefined` && zip instanceof File
      ? zip.name
      : undefined,
    encodingFormat = zip.type || undefined,
  }: {
    orderByAlpha?: boolean
    name?: string
    encodingFormat?: string
  } = {},
): Promise<Archive> => {
  const entries = await readZipEntryLocations(zip)

  return createArchiveFromEntries(
    entries,
    (entry) =>
      entry.isDirectory
        ? { dir: true, uri: entry.uri }
        : {
            dir: false,
            uri: entry.uri,
            size: entry.uncompressedSize,
            ...createEntryReader(zip, entry),
          },
    {
      orderByAlpha,
      name,
      encodingFormat,
      close: () => Promise.resolve(),
    },
  )
}
