import { UnknownIdError } from '#errors/unknown-id-error'
import { UnreadableError } from '#errors/unreadable-error'
import type { Kind } from '#ntr/kind'
import { Classifiers } from '#ntr/names'
import type { Spinta } from '#site/spinta'

/** Every tool's answers from the API, the classifiers' names read once. */
export class Register {
  private readonly api: Spinta
  private readonly names = new Classifiers()

  constructor(api: Spinta) {
    this.api = api
  }

  /**
   * The object of kind the open data lists under id, and its source. Its row is asked first, so an id the register
   * does not hold is answered without reading the classifiers.
   */
  async get<T>(kind: Kind<T>, id: string, signal: AbortSignal): Promise<T & { source: string }> {
    const query = { model: kind.model, filter: `id=${id}&limit(1)` }
    const [row] = await this.api.rows(query, (fields) => fields, signal)
    if (row === undefined) throw new UnknownIdError(kind.noun, id)
    // The API answers the row it was asked for; another would be answered as this one.
    if (row.id !== id) throw new UnreadableError()
    const names = await this.names.read(this.api, signal)
    return { ...kind.read(row, names), source: kind.source }
  }
}
