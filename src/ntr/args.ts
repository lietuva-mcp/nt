import { ArgumentError } from '#errors/argument-error'
import { UniqueNumberError } from '#errors/unique-number-error'

/** An id the open data lists a building or plot under: 11 to 17 digits on 2026-11-28, no leading zero. */
const ID = /^[1-9]\d{0,17}$/

/** A unique number as documents write it, 4400-1234-5678, a premises' with its :0001. */
const UNIQUE_NUMBER = /^\d{4}[-\s]\d{4}[-\s]\d{4}(?::\d{1,4})?$/

/** An example id for the tools to show: a house finished in 2024. */
export const EXAMPLE_ID = '64734229290313'

/**
 * A call's id, as the string the tools list or as a number an agent may send while a JSON number holds it exactly.
 * A unique number is refused saying why: the open data has none.
 */
export function idFrom(args: Record<string, unknown>): string {
  const { id } = args
  if (typeof id === 'number' && Number.isInteger(id) && !Number.isSafeInteger(id)) {
    throw new ArgumentError(
      `id ${id} is longer than a JSON number holds exactly, so its last digits are lost; send it as a string`,
    )
  }
  const written = typeof id === 'number' && Number.isSafeInteger(id) ? String(id) : id
  const trimmed = typeof written === 'string' ? written.trim() : ''
  if (UNIQUE_NUMBER.test(trimmed)) throw new UniqueNumberError(trimmed)
  if (!ID.test(trimmed)) {
    throw new ArgumentError(
      `id must be the open data's id of 1 to 18 digits, as a string, such as ${EXAMPLE_ID}`,
    )
  }
  return trimmed
}
