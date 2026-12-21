import {
  type Archive,
  type ArchiveOpfParsed,
  getArchiveFileRecordByUri,
  toContainerUri,
} from "@prose-reader/archive-reader"
import type { HookResource } from "./types.ts"

/** The media type that the package document gives the file. */
const getMediaTypeFromManifest = (
  { opf, basePath }: ArchiveOpfParsed,
  resourcePath: string,
) =>
  opf.manifestItems.find(
    (item) => toContainerUri(item.href, basePath) === resourcePath,
  )?.mediaType

const getContentTypeFromExtension = (uri: string) => {
  if (uri.endsWith(`.css`)) {
    return `text/css; charset=UTF-8`
  }
  if (uri.endsWith(`.jpg`)) {
    return `image/jpg`
  }
  if (uri.endsWith(`.xhtml`)) {
    return `application/xhtml+xml`
  }
  if (uri.endsWith(`.mp4`)) {
    return `video/mp4`
  }
  if (uri.endsWith(`.svg`)) {
    return `image/svg+xml`
  }
}

export const defaultHook =
  ({
    archive,
    archiveOpf,
    resourcePath,
  }: {
    archive: Archive
    archiveOpf: ArchiveOpfParsed | undefined
    resourcePath: string
  }) =>
  async (resource: HookResource): Promise<HookResource> => {
    const file = getArchiveFileRecordByUri(archive, resourcePath)

    if (!file) return resource

    const contentType =
      (archiveOpf && getMediaTypeFromManifest(archiveOpf, resourcePath)) ||
      getContentTypeFromExtension(resourcePath) ||
      file.encodingFormat

    return {
      ...resource,
      params: {
        ...resource.params,
        ...(contentType && { contentType }),
      },
    }
  }
