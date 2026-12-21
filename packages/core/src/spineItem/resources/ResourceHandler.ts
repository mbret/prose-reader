import type { Manifest } from "@prose-reader/shared"
import { from, lastValueFrom, of } from "rxjs"
import type { GetResource } from "../../book/BookContext.ts"

const defaultGetResource = (item: Manifest["items"][0]) => new URL(item.href)

export class ResourceHandler {
  constructor(
    protected item: Manifest["items"][number],
    private readonly getBookResource: GetResource | undefined,
  ) {}

  public async getResource() {
    const resource = await lastValueFrom(
      from(this.getBookResource?.(this.item) ?? of(undefined)),
    )

    return resource ?? defaultGetResource(this.item)
  }

  public async fetchResource() {
    const resource = await this.getResource()

    if (resource instanceof Response) return resource

    return fetch(resource)
  }
}
