import { codeOf, type Fields, joined, refOf, required, text, tidy } from '#ntr/fields'
import type { Query, Spinta } from '#site/spinta'

/**
 * The register's names for what its rows hold as codes and references: each attribute's values (a building's
 * materials and utilities, its category, its energy class), object types, purposes, and the address register's
 * municipalities and elderships.
 */
export type Names = {
  /** An attribute's code, then its value's code, to the value's name: walls (2), 19, "Blokeliai". */
  values: Map<number, Map<number, string>>
  types: Map<string, string>
  purposes: Map<string, string>
  municipalities: Map<string, string>
  elderships: Map<string, string>
}

/** Well past each classifier's rows (880 attribute values, 584 elderships on 2026-11-28). */
const ALL = 'limit(10000)'

const ATTRIBUTES: Query = {
  model: 'ntr/ntr_atributai/NtrAtributas',
  filter: `select(_id,atri_kodas)&${ALL}`,
}
const VALUES: Query = {
  model: 'ntr/ntr_atributai/NtrAtributoReiksme',
  filter: `select(atri_kodas,reik_reiksme,reik_pav_i)&${ALL}`,
}
const TYPES: Query = {
  model: 'ntr/ntr_objektai/NtrObjektoTipas',
  filter: `select(_id,obje_pav)&${ALL}`,
}
const PURPOSES: Query = {
  model: 'ntr/ntr_paskirtys/NtrPaskirtiesTipas',
  filter: `select(_id,pask_pav_i)&${ALL}`,
}
const MUNICIPALITIES: Query = {
  model: 'ar/savivaldybe/Savivaldybe',
  filter: `select(_id,pavadinimas,tipo_santrumpa)&${ALL}`,
}
const ELDERSHIPS: Query = {
  model: 'ar/seniunija/Seniunija',
  filter: `select(_id,pavadinimas,tipo_santrumpa)&${ALL}`,
}

/** A signal nobody aborts: the shared read's, so it outlives any one caller. */
const NEVER = new AbortController().signal

/**
 * The register's names, read once per server: they change with the law, not daily, and every answer names its codes
 * by them. A failed read is not kept, so the next call reads them again.
 */
export class Classifiers {
  private names: Names | null = null
  private reading: Promise<Names> | null = null

  /**
   * The names, read by one shared read on a cold server; each caller waits on it only until its own signal aborts,
   * so a hanging API holds nobody past their cancelling.
   */
  read(api: Spinta, signal: AbortSignal): Promise<Names> {
    if (this.names !== null) return Promise.resolve(this.names)
    this.reading ??= this.readOnce(api)
    return until(this.reading, signal)
  }

  private async readOnce(api: Spinta): Promise<Names> {
    try {
      // The read outlives a caller who gives up: the next one would only start it again.
      const [attributes, values, types, purposes, municipalities, elderships] = await Promise.all([
        api.rows(ATTRIBUTES, (row) => [required(row._id), codeOf(row.atri_kodas)] as const, NEVER),
        api.rows(VALUES, valueRow, NEVER),
        api.rows(TYPES, (row) => named(row, row.obje_pav), NEVER),
        api.rows(PURPOSES, (row) => named(row, row.pask_pav_i), NEVER),
        api.rows(MUNICIPALITIES, place, NEVER),
        api.rows(ELDERSHIPS, place, NEVER),
      ])
      this.names = {
        values: byAttribute(new Map(attributes), values),
        types: new Map(types),
        purposes: new Map(purposes),
        municipalities: new Map(municipalities),
        elderships: new Map(elderships),
      }
      return this.names
    } finally {
      this.reading = null
    }
  }
}

type ValueRow = { attribute: string | null; code: number | null; name: string }

function valueRow(row: Fields): ValueRow {
  return {
    attribute: refOf(row.atri_kodas),
    code: codeOf(row.reik_reiksme),
    name: tidy(text(row.reik_pav_i) ?? ''),
  }
}

/** Each attribute's values by their code, the attribute known by its code rather than its row id. */
function byAttribute(
  attributes: Map<string, number | null>,
  values: ValueRow[],
): Map<number, Map<number, string>> {
  const named = new Map<number, Map<number, string>>()
  for (const value of values) {
    const attribute = value.attribute === null ? null : attributes.get(value.attribute)
    if (attribute === null || attribute === undefined || value.code === null) continue
    if (value.name === '') continue
    if (!named.has(attribute)) named.set(attribute, new Map())
    named.get(attribute)?.set(value.code, value.name)
  }
  return named
}

function named(row: Fields, name: unknown): readonly [string, string] {
  return [required(row._id), tidy(required(name))]
}

/** A municipality or eldership as an address writes it, "Vilniaus miesto sav.", in the genitive it is kept in. */
function place(row: Fields): readonly [string, string] {
  return [required(row._id), joined(required(row.pavadinimas), text(row.tipo_santrumpa)) ?? '']
}

/** What promise settles to, or signal's reason once it aborts first. */
function until<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason)
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
  })
}
