import {
  codeOf,
  each,
  type Fields,
  numberOf,
  placeOf,
  refOf,
  required,
  unlessEmpty,
  yearOf,
} from '#ntr/fields'
import type { Names } from '#ntr/names'

/** A building as its row in the register's open data describes it, each code by the register's name for it. */
export type Building = {
  id: string
  type: string | null
  purpose: string | null
  structure_category: string | null
  municipality: string | null
  eldership: string | null
  floors: number | null
  construction_started: number | null
  construction_completed: number | null
  modernisation_started: number | null
  modernisation_completed: number | null
  energy_class: string | null
  area_m2: Record<Area, number | null> | null
  premises: Record<Premises, number | null> | null
  utilities: Record<Utility, string | null> | null
  materials: Record<Material, string | null> | null
}

export type Area = keyof typeof AREAS
export type Premises = keyof typeof PREMISES
export type Utility = keyof typeof UTILITIES
export type Material = keyof typeof MATERIALS

/** A field of the row, and the attribute whose values its codes are (NtrAtributas.atri_kodas). */
type Coded = readonly [field: string, attribute: number]

/** Each part by the register's own English name for its attribute, and the field holding its code. */
const UTILITIES = {
  heating: ['sildymas', 7],
  water_supply: ['vandentiekis', 8],
  sewage: ['nuoteku_salinimas', 9],
  gas: ['dujos', 10],
  hot_water: ['karstas_vanduo', 17],
  electricity: ['elektra', 18],
  stove: ['virykle', 19],
  bathroom: ['vonios_kambarys', 20],
  ventilation_and_conditioning: ['vedin_kondicionav', 34],
} satisfies Record<string, Coded>

const MATERIALS = {
  foundation: ['pamatai', 1],
  walls: ['sienos', 2],
  partitions: ['pertvaros', 3],
  roof_frame: ['stogo_konstrukcija', 5],
  roofing: ['stogo_danga', 4],
  ceiling: ['perdanga', 6],
  floor: ['grindys', 13],
  exterior_finish: ['isores_apdaila', 15],
  interior_finish: ['vidaus_apdaila', 16],
  windows: ['langai', 12],
  doors: ['durys', 11],
} satisfies Record<string, Coded>

const CATEGORY: Coded = ['statinio_kategorija', 322]
const ENERGY_CLASS: Coded = ['pastato_energ_naud_klase', 323]

/** Each area, in square metres, and the field holding it. */
const AREAS = {
  built_up: 'atr_uzstatytas_plotas',
  total: 'bendras_plotas',
  useful: 'naudingas_plotas',
  living: 'gyv_plotas',
  business: 'verslo_plotas',
  auxiliary_useful: 'pagalb_naud_plotas',
  auxiliary_non_useful: 'pagalb_nenaud_plotas',
  cellars: 'rusiu_plotas',
  garages: 'garazu_plotas',
} satisfies Record<string, string>

const PREMISES = {
  separate_properties: 'patalpu_kaip_atsir_nt_skaicius',
  residential: 'gyv_pask_patalpu_sk',
} satisfies Record<string, string>

/** The building row describes; a row without its type or purpose is not one the register writes. */
export function buildingFrom(row: Fields, names: Names): Building {
  const type = required(refOf(row.obje_tipas))
  const purpose = required(refOf(row.pask_tipas))
  return {
    id: required(row.id),
    type: names.types.get(type) ?? null,
    purpose: names.purposes.get(purpose) ?? null,
    structure_category: decoded(row, CATEGORY, names),
    municipality: placeOf(refOf(row.savivaldybe), names.municipalities),
    eldership: placeOf(refOf(row.seniunija), names.elderships),
    floors: numberOf(row.aukstu_skaicius),
    construction_started: yearOf(row.stat_pradzios_metai),
    construction_completed: yearOf(row.stat_pabaigos_metai),
    modernisation_started: yearOf(row.modern_pradzios_metai),
    modernisation_completed: yearOf(row.modern_pabaigos_metai),
    energy_class: decoded(row, ENERGY_CLASS, names),
    area_m2: unlessEmpty(each(AREAS, (field) => numberOf(row[field]))),
    premises: unlessEmpty(each(PREMISES, (field) => numberOf(row[field]))),
    utilities: unlessEmpty(each(UTILITIES, (coded) => decoded(row, coded, names))),
    materials: unlessEmpty(each(MATERIALS, (coded) => decoded(row, coded, names))),
  }
}

/** A code by its attribute's name for it, or "kodas N" for one the register names nowhere: never dropped. */
function decoded(row: Fields, [field, attribute]: Coded, names: Names): string | null {
  const code = codeOf(row[field])
  if (code === null) return null
  return names.values.get(attribute)?.get(code) ?? `kodas ${code}`
}
