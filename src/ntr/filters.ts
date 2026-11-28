import { UnreadableError } from '#errors/unreadable-error'
import type { Range, Where } from '#ntr/find-args'
import { alphabetical, type Choice, matched } from '#ntr/match'
import type { Named, Names } from '#ntr/names'

/** One filter of a find: in Spinta's syntax, and as the answer's heading says it. */
export type Filter = { query: string; said: string }

/** The codes whose purposes are an object kind's: a building's 100 to 299, a land plot's 600 to 998. */
export type Codes = { from: number; to: number }

/** The attribute whose values are the energy performance classes (NtrAtributas.atri_kodas). */
const ENERGY_CLASS = 323

/** A row id as Spinta's filter quotes it: a classifier's own, which is a UUID; anything else is no row id of its. */
const ROW_ID = /^[0-9A-Za-z-]+$/

/** field matching any of ids: one, or several (a name the register keeps under several codes) as either. */
function anyOf(field: string, ids: string[]): string {
  if (!ids.every((id) => ROW_ID.test(id))) throw new UnreadableError()
  const each = [...ids].sort().map((id) => `${field}._id="${id}"`)
  return each.length === 1 ? (each[0] ?? '') : `(${each.join('|')})`
}

function choicesOf(named: Map<string, Named>, keep: (name: Named) => boolean): Choice[] {
  const choices: Choice[] = []
  for (const [id, name] of named) if (keep(name)) choices.push({ id, name: name.name })
  return alphabetical(choices)
}

function within(code: number | null, codes: Codes): boolean {
  return code !== null && code >= codes.from && code <= codes.to
}

/** The municipality, and the eldership in it where one is asked: every find's first filters. */
export function placeFilters(where: Where, names: Names): Filter[] {
  const municipality = matched(where.municipality, {
    choices: choicesOf(names.municipalities, () => true),
    none: (asked, all) => `no municipality is named "${asked}"; the register's are: ${all}`,
  })
  const filters = [{ query: anyOf('savivaldybe', municipality.ids), said: municipality.name }]
  if (where.eldership === null) return filters
  const eldership = matched(where.eldership, {
    choices: choicesOf(names.elderships, (named) => municipality.ids.includes(named.within ?? '')),
    none: (asked, all) =>
      `${municipality.name} has no eldership named "${asked}"; its elderships are: ${all}`,
  })
  return [...filters, { query: anyOf('seniunija', eldership.ids), said: eldership.name }]
}

/** The purpose asked, among those whose codes are the kind's; noun names the kind in its error. */
export function purposeFilter(
  asked: string | null,
  names: Names,
  kind: Codes & { noun: string },
): Filter[] {
  if (asked === null) return []
  const purpose = matched(asked, {
    choices: choicesOf(names.purposes, (named) => within(named.code, kind)),
    none: (wanted, all) =>
      `no ${kind.noun} purpose is named "${wanted}"; the register's are: ${all}`,
  })
  return [{ query: anyOf('pask_tipas', purpose.ids), said: `purpose ${purpose.name}` }]
}

/** A building's type: the register's object types coded 20 to 29. */
export function typeFilter(asked: string | null, names: Names): Filter[] {
  if (asked === null) return []
  const type = matched(asked, {
    choices: choicesOf(names.types, (named) => within(named.code, { from: 20, to: 29 })),
    none: (wanted, all) => `no building type is named "${wanted}"; the register's are: ${all}`,
  })
  return [{ query: anyOf('obje_tipas', type.ids), said: `type ${type.name}` }]
}

/** An energy performance class, A++ to G; the register's 0 ("Nėra", none) is no class. */
export function energyClassFilter(asked: string | null, names: Names): Filter[] {
  if (asked === null) return []
  const classes = [...(names.values.get(ENERGY_CLASS) ?? new Map<number, string>())]
    .filter(([code]) => code > 0)
    .sort(([a], [b]) => a - b)
    .map(([code, name]) => ({ id: String(code), name }))
  const energyClass = matched(asked, {
    choices: classes,
    none: (wanted, all) => `no energy class is named "${wanted}"; the register's are: ${all}`,
  })
  return [
    {
      query: `pastato_energ_naud_klase=${energyClass.ids[0] ?? ''}`,
      said: `energy class ${energyClass.name}`,
    },
  ]
}

/** How a range is said: what it is of, its unit, and the word before a single value ("in" 2024, or none). */
export type Said = { what: string; unit: string; single: string }

/** field within range, either end open; said as "completed in 2024", "area 2 to 5 ha", "completed from 1990". */
export function rangeFilter(field: string, range: Range, said: Said): Filter[] {
  const { from, to } = range
  const unit = said.unit === '' ? '' : ` ${said.unit}`
  if (from !== null && to !== null) {
    const single = said.single === '' ? `${from}` : `${said.single} ${from}`
    const span = from === to ? single : `${from} to ${to}`
    return [{ query: `${field}>=${from}&${field}<=${to}`, said: `${said.what} ${span}${unit}` }]
  }
  if (from !== null)
    return [{ query: `${field}>=${from}`, said: `${said.what} from ${from}${unit}` }]
  if (to !== null) return [{ query: `${field}<=${to}`, said: `${said.what} to ${to}${unit}` }]
  return []
}

/** A number of floors, exactly. */
export function floorsFilter(floors: number | null): Filter[] {
  if (floors === null) return []
  return [
    { query: `aukstu_skaicius=${floors}`, said: `${floors} ${floors === 1 ? 'floor' : 'floors'}` },
  ]
}
