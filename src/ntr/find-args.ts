import { ArgumentError } from '#errors/argument-error'

export const DEFAULT_ROWS = 10
export const MAX_ROWS = 50

const MAX_NAME = 100

/** What both finds are asked: where, of what purpose, and how many rows to show. */
export type Where = {
  municipality: string
  eldership: string | null
  purpose: string | null
  limit: number
}

/** A range a find narrows a number to, either end open. */
export type Range = { from: number | null; to: number | null }

export type BuildingsFind = Where & {
  type: string | null
  completed: Range
  energyClass: string | null
  floors: number | null
}

export type LandPlotsFind = Where & { area: Range }

const WHERE = ['municipality', 'eldership', 'purpose', 'limit']
const BUILDINGS = [...WHERE, 'type', 'completed_from', 'completed_to', 'energy_class', 'floors']
const LAND_PLOTS = [...WHERE, 'area_from_ha', 'area_to_ha']

/** An nt_buildings_find call's arguments, checked against what the tool lists: a client does not hold it to them. */
export function buildingsFindFrom(args: Record<string, unknown>): BuildingsFind {
  only(args, 'nt_buildings_find', BUILDINGS)
  return {
    ...whereFrom(args),
    type: name(args, 'type'),
    completed: range(
      whole(args, 'completed_from', { min: 0, max: 9999 }),
      whole(args, 'completed_to', { min: 0, max: 9999 }),
      'completed_from',
    ),
    energyClass: name(args, 'energy_class'),
    floors: whole(args, 'floors', { min: 1, max: 999 }),
  }
}

/** An nt_land_plots_find call's arguments, checked against what the tool lists. */
export function landPlotsFindFrom(args: Record<string, unknown>): LandPlotsFind {
  only(args, 'nt_land_plots_find', LAND_PLOTS)
  return {
    ...whereFrom(args),
    area: range(hectares(args, 'area_from_ha'), hectares(args, 'area_to_ha'), 'area_from_ha'),
  }
}

/**
 * An argument the tool does not take is refused rather than let be: a filter left out without a word would answer
 * a count of something else.
 */
function only(args: Record<string, unknown>, tool: string, takes: string[]): void {
  const unknown = Object.keys(args).filter((key) => !takes.includes(key))
  if (unknown.length > 0) {
    throw new ArgumentError(`${tool} takes ${takes.join(', ')}, not ${unknown.join(', ')}`)
  }
}

function whereFrom(args: Record<string, unknown>): Where {
  const municipality = name(args, 'municipality')
  if (municipality === null) {
    throw new ArgumentError('municipality is needed: the name of one, such as "Kauno rajono sav."')
  }
  return {
    municipality,
    eldership: name(args, 'eldership'),
    purpose: name(args, 'purpose'),
    limit: whole(args, 'limit', { min: 1, max: MAX_ROWS }) ?? DEFAULT_ROWS,
  }
}

/** A name argument, null where it is left out. */
function name(args: Record<string, unknown>, key: string): string | null {
  const value = args[key] ?? null
  if (value === null) return null
  const trimmed = typeof value === 'string' ? value.trim() : ''
  if (trimmed === '' || [...trimmed].length > MAX_NAME) {
    throw new ArgumentError(`${key} must be a name of 1 to ${MAX_NAME} characters`)
  }
  return trimmed
}

type Bounds = { min: number; max: number }

/** A whole-number argument within bounds, null where it is left out. */
function whole(args: Record<string, unknown>, key: string, { min, max }: Bounds): number | null {
  const value = args[key] ?? null
  if (value === null) return null
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new ArgumentError(`${key} must be a whole number from ${min} to ${max}`)
  }
  return value
}

/** An area argument in hectares, null where it is left out. */
function hectares(args: Record<string, unknown>, key: string): number | null {
  const value = args[key] ?? null
  if (value === null) return null
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new ArgumentError(`${key} must be a number of hectares, 0 or more`)
  }
  return value
}

function range(from: number | null, to: number | null, key: string): Range {
  if (from !== null && to !== null && from > to) {
    throw new ArgumentError(`${key} must not be past ${key.replace('_from', '_to')}`)
  }
  return { from, to }
}
