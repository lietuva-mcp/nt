import { UnreadableError } from '#errors/unreadable-error'
import { isRecord } from '#mcp/server'

/** One row's fields, as the API answered them. */
export type Fields = Record<string, unknown>

/** A text field, null where it is null or left out. */
export function text(value: unknown): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') throw new UnreadableError()
  return value
}

/** A text field the row must hold. */
export function required(value: unknown): string {
  const read = text(value)
  if (read === null || read === '') throw new UnreadableError()
  return read
}

/** The row id a reference to another model's row holds, null where it refers to none. */
export function refOf(value: unknown): string | null {
  if (value === undefined || value === null) return null
  if (!isRecord(value)) throw new UnreadableError()
  return required(value._id)
}

/** A number field, null where it is null or left out. */
export function numberOf(value: unknown): number | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new UnreadableError()
  return value
}

/** A year, null where none is given: the register writes 0 for some 75 buildings' (2026-11-28). */
export function yearOf(value: unknown): number | null {
  const year = numberOf(value)
  return year === 0 ? null : year
}

/** A code field, a whole number in the API, or a numeral where it is text (a structure's category). */
export function codeOf(value: unknown): number | null {
  if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value)
  const code = numberOf(value)
  if (code !== null && !Number.isSafeInteger(code)) throw new UnreadableError()
  return code
}

/** What a name reads as once the register's doubled spaces are one. */
export function tidy(name: string): string {
  return name.replace(/\s+/g, ' ').trim()
}

/** parts as one name, the empty ones left out; null where all are. */
export function joined(...parts: (string | null)[]): string | null {
  const kept = parts.filter((part) => part !== null && part !== '')
  return kept.length === 0 ? null : kept.join(' ')
}

/** group, or null where it holds nothing: a heading over no values says nothing. */
export function unlessEmpty<T extends Record<string, unknown>>(group: T): T | null {
  return Object.values(group).some((value) => value !== null) ? group : null
}

/** A reference by its classifier's name; null where the row names none, or one the classifier does not hold. */
export function nameOf(id: string | null, names: Map<string, { name: string }>): string | null {
  return id === null ? null : (names.get(id)?.name ?? null)
}

/** spec's every entry read by read, under its own name. */
export function each<K extends string, S, T>(spec: Record<K, S>, read: (s: S) => T): Record<K, T> {
  const entries = Object.entries(spec) as [K, S][]
  return Object.fromEntries(entries.map(([name, s]) => [name, read(s)])) as Record<K, T>
}
