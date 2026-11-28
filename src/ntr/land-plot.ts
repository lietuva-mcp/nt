import { UnreadableError } from '#errors/unreadable-error'
import { each, type Fields, numberOf, placeOf, refOf, required } from '#ntr/fields'
import type { Names } from '#ntr/names'

/** A land plot as its row in the register's open data describes it, its areas in hectares. */
export type LandPlot = {
  id: string
  purpose: string | null
  municipality: string | null
  eldership: string | null
  area_ha: number
  land_use_ha: {
    farming_land: Record<FarmingLand, number | null>
    forest: number | null
    roads: number | null
    built_up: number | null
    water: number | null
    other_land: Record<OtherLand, number | null>
  }
  drained_ha: number | null
  irrigated_ha: number | null
  productivity_score: number | null
}

export type FarmingLand = keyof typeof FARMING_LAND
export type OtherLand = keyof typeof OTHER_LAND

/** Farming land and, of it, each kind, as the register breaks it down. */
const FARMING_LAND = {
  total: 'naudmenu_pl',
  arable: 'ariamas_pl',
  gardens: 'sodu_pl',
  meadows_and_pastures: 'pievu_pl',
} satisfies Record<string, string>

/** Other land and, of it, each kind. */
const OTHER_LAND = {
  total: 'kitos_z_pl',
  trees_and_shrubs: 'zeldiniu_pl',
  swamps: 'pelkiu_pl',
  damaged: 'pazeistos_z_pl',
  unused: 'nenaudojamos_z_pl',
} satisfies Record<string, string>

/** The score the register writes where it gives a plot none: 78,281 plots on 2026-11-28, and none below it. */
const NO_SCORE = -1

/** The plot row describes; a row without its purpose, municipality or area is not one the register writes. */
export function landPlotFrom(row: Fields, names: Names): LandPlot {
  const purpose = required(refOf(row.pask_tipas))
  const area = numberOf(row.sklypo_pl)
  if (area === null) throw new UnreadableError()
  const score = numberOf(row.nasumo_balas)
  return {
    id: required(row.id),
    purpose: names.purposes.get(purpose) ?? null,
    municipality: placeOf(required(refOf(row.savivaldybe)), names.municipalities),
    eldership: placeOf(refOf(row.seniunija), names.elderships),
    area_ha: area,
    land_use_ha: {
      farming_land: each(FARMING_LAND, (field) => numberOf(row[field])),
      forest: numberOf(row.misko_pl),
      roads: numberOf(row.keliu_pl),
      built_up: numberOf(row.uzstatytas_pl),
      water: numberOf(row.vandens_pl),
      other_land: each(OTHER_LAND, (field) => numberOf(row[field])),
    },
    drained_ha: numberOf(row.nusausintos_z_pl),
    irrigated_ha: numberOf(row.drekinamos_z_pl),
    productivity_score: score === NO_SCORE ? null : score,
  }
}
