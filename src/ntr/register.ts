import { UnknownIdError } from '#errors/unknown-id-error'
import { UnreadableError } from '#errors/unreadable-error'
import type { Fields } from '#ntr/fields'
import type { Kind } from '#ntr/kind'
import { Classifiers, type Names } from '#ntr/names'
import type { Spinta } from '#site/spinta'

/** A find: the model, the filter in Spinta's syntax, the fields its rows answer with, and how many rows to show. */
export type Find = { model: string; filter: string; select: string; limit: number }

/** What a find answers: how many rows match, counted by the API, and the first of them in its order. */
export type Found = { count: number; rows: Fields[] }

/** Every tool's answers from the API, the classifiers' names read once. */
export class Register {
  private readonly api: Spinta
  private readonly classifiers = new Classifiers()

  constructor(api: Spinta) {
    this.api = api
  }

  /**
   * The object of kind the open data lists under id. Its row is asked first, so an id the register does not hold is
   * answered without reading the classifiers.
   */
  async get<T>(kind: Kind<T>, id: string, signal: AbortSignal): Promise<T> {
    const query = { model: kind.model, filter: `id=${id}&limit(1)` }
    const [row] = await this.api.rows(query, (fields) => fields, signal)
    if (row === undefined) throw new UnknownIdError(kind.noun, id)
    // The API answers the row it was asked for; another would be answered as this one.
    if (row.id !== id) throw new UnreadableError()
    return kind.read(row, await this.names(signal))
  }

  /** The register's names for its codes and references, read once per server. */
  names(signal: AbortSignal): Promise<Names> {
    return this.classifiers.read(this.api, signal)
  }

  /**
   * How many rows match find, counted by the API with its filter, and the first find.limit of them in the API's
   * order: one request each, never a walk through the table, and no rows asked for where none match.
   */
  async find(find: Find, signal: AbortSignal): Promise<Found> {
    const counted = await this.api.rows(
      { model: find.model, filter: `${find.filter}&count()` },
      countOf,
      signal,
    )
    const [count] = counted
    if (count === undefined || counted.length > 1) throw new UnreadableError()
    if (count === 0) return { count, rows: [] }
    const filter = `${find.filter}&${find.select}&limit(${find.limit})`
    const rows = await this.api.rows({ model: find.model, filter }, (fields) => fields, signal)
    return { count, rows }
  }
}

/** A count()'s one row: the number of rows matching, a whole number. */
function countOf(row: Fields): number {
  const count = row['count()']
  if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) {
    throw new UnreadableError()
  }
  return count
}
