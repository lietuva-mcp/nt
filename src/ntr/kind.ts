import type { Source } from '#mcp/markdown'
import { type Building, buildingFrom } from '#ntr/building'
import { buildingMarkdown } from '#ntr/building-markdown'
import type { Fields } from '#ntr/fields'
import { type LandPlot, landPlotFrom } from '#ntr/land-plot'
import { landPlotMarkdown } from '#ntr/land-plot-markdown'
import type { Names } from '#ntr/names'

/** One kind of object the register's open data lists by id: where its rows are, how one is read and written. */
export type Kind<T> = {
  /** What an answer or an error calls one. */
  noun: string
  /** Its model under datasets/gov/rc/. */
  model: string
  /** The attribution CC BY 4.0 asks of every answer built from it. */
  source: Source
  read: (row: Fields, names: Names) => T
  /** Its answer's heading and blocks, the source line left for the tool to add. */
  markdown: (object: T) => string[]
}

const NAMED_BY = 'named by its classifiers and the Adresų registras'

/** The register's datasets on get.data.gov.lt, credited as CC BY 4.0 asks. */
function register(dataset: string): Source {
  return {
    from: `Registrų centras, Nekilnojamojo turto registras (get.data.gov.lt datasets/gov/rc/ntr/${dataset}, ${NAMED_BY})`,
    licence: 'CC BY 4.0',
  }
}

export const BUILDING: Kind<Building> = {
  noun: 'building',
  model: 'ntr/ntr_pastatai/NtrPastatas',
  source: register('ntr_pastatai'),
  read: buildingFrom,
  markdown: buildingMarkdown,
}

export const LAND_PLOT: Kind<LandPlot> = {
  noun: 'land plot',
  model: 'ntr/ntr_zemes_sklypai/NtrZemesSklypas',
  source: register('ntr_zemes_sklypai'),
  read: landPlotFrom,
  markdown: landPlotMarkdown,
}
