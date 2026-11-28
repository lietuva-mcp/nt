import { group, heading, labelledAll, type Value } from '#mcp/markdown'
import type { Area, Building, Material, Premises, Utility } from '#ntr/building'

type Own = Exclude<keyof Building, 'id' | 'area_m2' | 'premises' | 'utilities' | 'materials'>

const OWN: Record<Own, string> = {
  type: 'Type',
  purpose: 'Purpose',
  structure_category: 'Structure category',
  municipality: 'Municipality',
  eldership: 'Eldership',
  floors: 'Floors',
  construction_started: 'Construction started',
  construction_completed: 'Construction completed',
  modernisation_started: 'Modernisation started',
  modernisation_completed: 'Modernisation completed',
  energy_class: 'Energy class',
}

const AREAS: Record<Area, string> = {
  built_up: 'Built-up',
  total: 'Total',
  useful: 'Useful',
  living: 'Living',
  business: 'Business',
  auxiliary_useful: 'Auxiliary useful',
  auxiliary_non_useful: 'Auxiliary non-useful',
  cellars: 'Cellars',
  garages: 'Garages',
}

const PREMISES: Record<Premises, string> = {
  separate_properties: 'Separate properties',
  residential: 'Residential',
}

const UTILITIES: Record<Utility, string> = {
  heating: 'Heating',
  water_supply: 'Water supply',
  sewage: 'Sewage',
  gas: 'Gas',
  hot_water: 'Hot water',
  electricity: 'Electricity',
  stove: 'Stove',
  bathroom: 'Bathroom',
  ventilation_and_conditioning: 'Ventilation and conditioning',
}

const MATERIALS: Record<Material, string> = {
  foundation: 'Foundation',
  walls: 'Walls',
  partitions: 'Partitions',
  roof_frame: 'Roof frame',
  roofing: 'Roofing',
  ceiling: 'Ceiling',
  floor: 'Floor',
  exterior_finish: 'Exterior finish',
  interior_finish: 'Interior finish',
  windows: 'Windows',
  doors: 'Doors',
}

/** A building as Markdown: its own values, then each group the register describes any part of. */
export function buildingMarkdown(building: Building): string[] {
  return [
    heading(`Building ${building.id}`),
    labelledAll(OWN, building).join('\n'),
    ...grouped('Areas (m²)', AREAS, building.area_m2),
    ...grouped('Premises', PREMISES, building.premises),
    ...grouped('Utilities', UTILITIES, building.utilities),
    ...grouped('Materials', MATERIALS, building.materials),
  ]
}

/** A group under its heading, or nothing where the register describes no part of it. */
function grouped<K extends string>(
  title: string,
  labels: Record<K, string>,
  values: Record<K, Value> | null,
): string[] {
  return values === null ? [] : [group(title, labelledAll(labels, values))]
}
