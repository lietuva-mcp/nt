import { answer, heading, sourceLine, table, type Value } from '#mcp/markdown'
import type { JsonSchema } from '#mcp/protocol'
import type { Tool } from '#mcp/server'
import type { Building } from '#ntr/building'
import {
  energyClassFilter,
  type Filter,
  floorsFilter,
  placeFilters,
  purposeFilter,
  rangeFilter,
  typeFilter,
} from '#ntr/filters'
import {
  buildingsFindFrom,
  DEFAULT_ROWS,
  landPlotsFindFrom,
  MAX_ROWS,
  type Where,
} from '#ntr/find-args'
import { BUILDING, type Kind, LAND_PLOT } from '#ntr/kind'
import type { LandPlot } from '#ntr/land-plot'
import type { Names } from '#ntr/names'
import { NOT_IN_THE_DATA, type Reading, readOnly } from '#ntr/tools'

/** One find tool: what it takes, how its filters are made, and how its rows are shown. */
type FindSpec<A extends Where, T> = {
  name: string
  title: string
  description: string
  properties: Record<string, JsonSchema>
  kind: Kind<T>
  /** What the answer calls what it finds: "buildings", "land plots". */
  plural: string
  parse: (args: Record<string, unknown>) => A
  filters: (asked: A, names: Names) => Filter[]
  /** The fields a row is asked with, in Spinta's syntax: only those the table shows. */
  select: string
  columns: string[]
  cells: (object: T) => Value[]
}

/** How every find answers, said in both descriptions. */
const ANSWER =
  "The count is exact, counted by the API with the same filters; the rows are a sample in the API's own order, " +
  `the first ${DEFAULT_ROWS} unless asked (at most ${MAX_ROWS}), not the newest, largest or most relevant. The ` +
  'answer is Markdown: a heading saying how many match and how many are shown, a table of them, and the source ' +
  "on the last line; nothing found is one sentence. Names are the register's Lithuanian, matched in any case and " +
  'by their start: a municipality such as "Kauno rajono sav." or "Kauno r.", an eldership such as "Ringaudų sen."; ' +
  'a name the register does not hold is answered with the names it does.'

const WHERE: Record<string, JsonSchema> = {
  municipality: {
    type: 'string',
    description:
      'The municipality, as the register names it, such as "Vilniaus miesto sav.", "Kauno r." or "Birštono".',
  },
  eldership: {
    type: 'string',
    description: 'One eldership (seniūnija) in it, such as "Ringaudų sen.".',
  },
}

const LIMIT: Record<string, JsonSchema> = {
  limit: {
    type: 'integer',
    minimum: 1,
    maximum: MAX_ROWS,
    description: `Rows to show, 1 to ${MAX_ROWS}; ${DEFAULT_ROWS} when left out. The count is of all that match.`,
  },
}

function findTool<A extends Where, T>(spec: FindSpec<A, T>, { register, clock }: Reading): Tool {
  return {
    name: spec.name,
    description: `${spec.description} ${ANSWER} ${NOT_IN_THE_DATA}`,
    inputSchema: { type: 'object', properties: spec.properties, required: ['municipality'] },
    annotations: readOnly(spec.title),
    async handle(args, signal) {
      const asked = spec.parse(args)
      const names = await register.names(signal)
      const filters = spec.filters(asked, names)
      const filter = filters.map((each) => each.query).join('&')
      const said = filters.map((each) => each.said).join(', ')
      const { model } = spec.kind
      const found = await register.find(
        { model, filter, select: spec.select, limit: asked.limit },
        signal,
      )
      const source = sourceLine(spec.kind.source, clock())
      if (found.count === 0)
        return [{ type: 'text', text: answer([`No ${spec.plural} in ${said}.`, source]) }]
      const objects = found.rows.map((row) => spec.kind.read(row, names))
      const title = `${capitalised(spec.plural)} in ${said}: ${objects.length} of ${found.count}`
      const shown = table(spec.columns, objects.map(spec.cells))
      return [{ type: 'text', text: answer([heading(title), shown, source]) }]
    },
  }
}

function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function buildingsFindTool(reading: Reading): Tool {
  return findTool(
    {
      name: 'nt_buildings_find',
      title: "Find buildings in Lithuania's Real Estate Register",
      description:
        "Buildings in one municipality of Lithuania's Real Estate Register (Nekilnojamojo turto registras), from " +
        "Registrų centras' open data, found by what the register holds about them: optionally in one eldership, of " +
        'one type and purpose, completed within a range of years, of one energy performance class, of a number of ' +
        'floors. Answers how many match, and a table of them with their id, type, purpose, year completed, energy ' +
        'class, floors and built-up, total and useful area in m²; read one in full with nt_building.',
      properties: {
        ...WHERE,
        type: {
          type: 'string',
          description:
            'The building type: Gyvenamas pastatas, Negyvenamas pastatas, Mišrus pastatas, Sodo pastatas or ' +
            'Pagalbinis pastatas.',
        },
        purpose: {
          type: 'string',
          description:
            'The purpose as the register names it, such as "Vienbučių", "Daugiabučių", "Pagalbinio ūkio" or ' +
            '"Prekybos".',
        },
        completed_from: {
          type: 'integer',
          description: 'The earliest year its construction was completed.',
        },
        completed_to: {
          type: 'integer',
          description: 'The latest year its construction was completed.',
        },
        energy_class: {
          type: 'string',
          description: 'The energy performance class: A++, A+, A, B, C, D, E, F or G.',
        },
        floors: { type: 'integer', minimum: 1, description: 'The number of floors, exactly.' },
        ...LIMIT,
      },
      kind: BUILDING,
      plural: 'buildings',
      parse: buildingsFindFrom,
      filters: (asked, names) => [
        ...placeFilters(asked, names),
        ...typeFilter(asked.type, names),
        ...purposeFilter(asked.purpose, names, { from: 100, to: 299, noun: 'building' }),
        ...rangeFilter('stat_pabaigos_metai', asked.completed, {
          what: 'completed',
          unit: '',
          single: 'in',
        }),
        ...energyClassFilter(asked.energyClass, names),
        ...floorsFilter(asked.floors),
      ],
      select:
        'select(id,obje_tipas,pask_tipas,stat_pabaigos_metai,pastato_energ_naud_klase,aukstu_skaicius,' +
        'atr_uzstatytas_plotas,bendras_plotas,naudingas_plotas)',
      columns: [
        'ID',
        'Type',
        'Purpose',
        'Completed',
        'Energy class',
        'Floors',
        'Built-up m²',
        'Total m²',
        'Useful m²',
      ],
      cells: (building: Building) => [
        building.id,
        building.type,
        building.purpose,
        building.construction_completed,
        building.energy_class,
        building.floors,
        building.area_m2?.built_up ?? null,
        building.area_m2?.total ?? null,
        building.area_m2?.useful ?? null,
      ],
    },
    reading,
  )
}

export function landPlotsFindTool(reading: Reading): Tool {
  return findTool(
    {
      name: 'nt_land_plots_find',
      title: "Find land plots in Lithuania's Real Estate Register",
      description:
        "Land plots in one municipality of Lithuania's Real Estate Register (Nekilnojamojo turto registras), from " +
        "Registrų centras' open data, found by what the register holds about them: optionally in one eldership, of " +
        'one purpose, within a range of area. Answers how many match, and a table of them with their id, purpose, ' +
        'area, farming land, forest and built-up land in hectares, and the productivity score of their farming ' +
        'land; read one in full with nt_land_plot.',
      properties: {
        ...WHERE,
        purpose: {
          type: 'string',
          description:
            'The purpose as the register names it: "Žemės ūkio", "Miškų ūkio", "Kita", "Konservacinė", ' +
            '"Vandens ūkio" or "Laisvos valstybinės žemės fondo".',
        },
        area_from_ha: { type: 'number', minimum: 0, description: 'The least area, in hectares.' },
        area_to_ha: { type: 'number', minimum: 0, description: 'The most area, in hectares.' },
        ...LIMIT,
      },
      kind: LAND_PLOT,
      plural: 'land plots',
      parse: landPlotsFindFrom,
      filters: (asked, names) => [
        ...placeFilters(asked, names),
        ...purposeFilter(asked.purpose, names, { from: 600, to: 998, noun: 'land plot' }),
        ...rangeFilter('sklypo_pl', asked.area, { what: 'area', unit: 'ha', single: '' }),
      ],
      select:
        'select(id,savivaldybe,pask_tipas,sklypo_pl,naudmenu_pl,misko_pl,uzstatytas_pl,nasumo_balas)',
      columns: [
        'ID',
        'Purpose',
        'Area ha',
        'Farming land ha',
        'Forest ha',
        'Built-up ha',
        'Productivity score',
      ],
      cells: (plot: LandPlot) => [
        plot.id,
        plot.purpose,
        plot.area_ha,
        plot.land_use_ha.farming_land.total,
        plot.land_use_ha.forest,
        plot.land_use_ha.built_up,
        plot.productivity_score,
      ],
    },
    reading,
  )
}
