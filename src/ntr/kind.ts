import { type Building, buildingFrom } from '#ntr/building'
import type { Fields } from '#ntr/fields'
import { type LandPlot, landPlotFrom } from '#ntr/land-plot'
import type { Names } from '#ntr/names'

/** One kind of object the register's open data lists by id: where its rows are, and how one is read. */
export type Kind<T> = {
  /** What an answer or an error calls one. */
  noun: string
  /** Its model under datasets/gov/rc/. */
  model: string
  /** The attribution CC BY 4.0 asks of every answer built from it. */
  source: string
  read: (row: Fields, names: Names) => T
}

const NAMED_BY = 'named by its classifiers and the Adresų registras'

const LICENCE = 'open data, get.data.gov.lt, CC BY 4.0'

export const BUILDING: Kind<Building> = {
  noun: 'building',
  model: 'ntr/ntr_pastatai/NtrPastatas',
  source: `Registrų centras, Nekilnojamojo turto registras: datasets/gov/rc/ntr/ntr_pastatai, ${NAMED_BY} (${LICENCE})`,
  read: buildingFrom,
}

export const LAND_PLOT: Kind<LandPlot> = {
  noun: 'land plot',
  model: 'ntr/ntr_zemes_sklypai/NtrZemesSklypas',
  source: `Registrų centras, Nekilnojamojo turto registras: datasets/gov/rc/ntr/ntr_zemes_sklypai, ${NAMED_BY} (${LICENCE})`,
  read: landPlotFrom,
}
