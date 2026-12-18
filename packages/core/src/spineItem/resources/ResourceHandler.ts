import type { Manifest } from "@prose-reader/shared"
import { from, lastValueFrom, of } from "rxjs"
import type { ReaderSettingsManager } from "../../settings/ReaderSettingsManager.ts"

const defaultGetResource = (item: Manifest["items"][0]) => new URL(item.href)

export class ResourceHandler {
  constructor(
    protected item: Manifest["items"][number],
    protected settings: ReaderSettingsManager,
  ) {}

  public async getResource() {
    const resource = await lastValueFrom(
      from(this.settings.values.getResource?.(this.item) ?? of(undefined)),
    )

    return resource ?? defaultGetResource(this.item)
  }

  public async fetchResource() {
    const resource = await this.getResource()

    if (resource instanceof Response) return resource

    return fetch(resource)
  }
}
