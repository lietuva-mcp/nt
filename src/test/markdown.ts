import assert from 'node:assert/strict'

/** A label line: `**Label:** value`. */
const LABELLED = /^\*\*(.+?):\*\* (.*)$/

/**
 * A record answer's label lines by label: those under its `### group` heading, or where group is null, the record's
 * own lines above every group.
 */
export function labelsIn(text: string, group: string | null): Map<string, string> {
  const lines = text.split('\n')
  const start =
    group === null
      ? lines.findIndex((line) => line.startsWith('## '))
      : lines.indexOf(`### ${group}`)
  assert.ok(start >= 0, `no ${group ?? 'heading'} in ${text}`)
  const labels = new Map<string, string>()
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('#')) break
    const [, label, value] = LABELLED.exec(line) ?? []
    if (label !== undefined && value !== undefined) labels.set(label, value)
  }
  return labels
}

/** The `###` groups an answer holds, in order. */
export function groupsIn(text: string): string[] {
  return text
    .split('\n')
    .filter((line) => line.startsWith('### '))
    .map((line) => line.slice(4))
}

/** An answer's last line, where it names its source. */
export function sourceIn(text: string): string {
  return text.split('\n').at(-1) ?? ''
}

/** An answer is Markdown for a model to read: text that does not parse as JSON. */
export function assertNotJson(text: string): void {
  assert.throws(() => JSON.parse(text), SyntaxError, `answered JSON: ${text}`)
}

/** A Markdown answer's table rows, each as its cells, without the header and its rule. */
export function tableRows(text: string): string[][] {
  return text
    .split('\n')
    .filter((line) => line.startsWith('| '))
    .slice(2)
    .map((line) =>
      line
        .slice(2, -2)
        .split(/(?<!\\) \| /)
        .map((cell) => cell.trim()),
    )
}

/** A Markdown answer's table header, its cells. */
export function tableHeader(text: string): string[] {
  const line = text.split('\n').find((row) => row.startsWith('| ')) ?? ''
  return line
    .slice(2, -2)
    .split(' | ')
    .map((cell) => cell.trim())
}
