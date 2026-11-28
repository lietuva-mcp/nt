import { group, heading, labelled, labelledAll } from '#mcp/markdown'
import type { FarmingLand, LandPlot, OtherLand } from '#ntr/land-plot'

const FARMING_LAND: Record<Exclude<FarmingLand, 'total'>, string> = {
  arable: 'Arable',
  gardens: 'Gardens',
  meadows_and_pastures: 'Meadows and pastures',
}

const OTHER_LAND: Record<Exclude<OtherLand, 'total'>, string> = {
  trees_and_shrubs: 'Trees and shrubs',
  swamps: 'Swamps',
  damaged: 'Damaged',
  unused: 'Unused',
}

/** A land plot as Markdown: its own values, its land use, then farming and other land each broken down. */
export function landPlotMarkdown(plot: LandPlot): string[] {
  const use = plot.land_use_ha
  return [
    heading(`Land plot ${plot.id}`),
    [
      labelled('Purpose', plot.purpose),
      labelled('Municipality', plot.municipality),
      labelled('Eldership', plot.eldership),
      labelled('Area (ha)', plot.area_ha),
      labelled('Drained (ha)', plot.drained_ha),
      labelled('Irrigated (ha)', plot.irrigated_ha),
      labelled('Productivity score', plot.productivity_score),
    ].join('\n'),
    group('Land use (ha)', [
      labelled('Farming land', use.farming_land.total),
      labelled('Forest', use.forest),
      labelled('Roads', use.roads),
      labelled('Built-up', use.built_up),
      labelled('Water', use.water),
      labelled('Other land', use.other_land.total),
    ]),
    group('Farming land (ha)', labelledAll(FARMING_LAND, use.farming_land)),
    group('Other land (ha)', labelledAll(OTHER_LAND, use.other_land)),
  ]
}
