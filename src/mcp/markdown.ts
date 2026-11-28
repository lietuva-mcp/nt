/**
 * How a tool's answer is written: Markdown for a model to read, never JSON. A `##` heading naming what was asked,
 * the record as `**Label:** value` lines under `###` group headings, and the source on the last line.
 */

/** What an answer writes where the source gives no value. */
export const NONE = '—'

/** A value as the source gives it, numbers unrounded and unseparated, or — where it gives none. */
export type Value = string | number | null

/** Who published what an answer is read from, and under what licence ("public pages" for a site's own). */
export type Source = { from: string; licence: string }

/** The answer's blocks, a blank line between each. */
export function answer(blocks: readonly string[]): string {
  return blocks.join('\n\n')
}

/** The heading naming what was asked. */
export function heading(title: string): string {
  return `## ${oneLine(title)}`
}

/** One group of a record's label lines under its heading. */
export function group(title: string, lines: readonly string[]): string {
  return `### ${oneLine(title)}\n\n${lines.join('\n')}`
}

/** One label line: `**Label:** value`. */
export function labelled(label: string, value: Value): string {
  return `**${label}:** ${oneLine(written(value))}`
}

/** Label lines, one per entry of labels in its order, each read from values under the same key. */
export function labelledAll<K extends string>(
  labels: Readonly<Record<K, string>>,
  values: Readonly<Record<NoInfer<K>, Value>>,
): string[] {
  return (Object.keys(labels) as K[]).map((key) => labelled(labels[key], values[key]))
}

/** Several results that share fields: the header, its rule, then a row per result. */
export function table(header: readonly string[], rows: readonly (readonly Value[])[]): string {
  const line = (cells: readonly string[]) => `| ${cells.map(cell).join(' | ')} |`
  return [
    line(header),
    line(header.map(() => '---')),
    ...rows.map((row) => line(row.map(written))),
  ].join('\n')
}

/** The last line: who published it, its licence, and the day it was read. */
export function sourceLine(source: Source, read: Date): string {
  return `_Source: ${oneLine(source.from)}, ${source.licence}, read ${dayOf(read)}._`
}

/** A date as YYYY-MM-DD, the calendar day where the server runs. */
function dayOf(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function written(value: Value): string {
  if (value === null || value === '') return NONE
  return String(value)
}

/** A table cell: a pipe or a line break in it would end its row early. */
function cell(text: string): string {
  return oneLine(text).replaceAll('|', '\\|')
}

/** text on one line: a newline would end its line early. */
function oneLine(text: string): string {
  return text.replace(/\s*[\r\n]+\s*/g, ' ')
}
