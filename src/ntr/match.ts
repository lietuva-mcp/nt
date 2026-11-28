import { ArgumentError } from '#errors/argument-error'

/** One name a find may be asked for, and the row id it stands for. */
export type Choice = { id: string; name: string }

/** The name asked for, as the classifier writes it, and every row id going by it. */
export type Match = { name: string; ids: string[] }

/** What a find's argument is matched against, and what an error says where it matches none. */
export type Choices = {
  /** Each choice, in the order an error lists them. */
  choices: Choice[]
  /** The sentence for a name that matches none, given the names there are. */
  none: (asked: string, names: string) => string
}

/** A place's name as people also write it: "Kauno r." is "Kauno rajono sav.", "Vilniaus m." "Vilniaus miesto". */
const ABBREVIATIONS: readonly (readonly [RegExp, string])[] = [
  [/\s+(sav\.?|savivaldybė|sen\.?|seniūnija)$/, ''],
  [/\s+r\.?$/, ' rajono'],
  [/\s+m\.?$/, ' miesto'],
]

/** A name as compared: in lower case, its spaces single, a place's type left off and its abbreviations read. */
function normal(name: string): string {
  let plain = name.toLocaleLowerCase('lt').replace(/\s+/g, ' ').trim()
  for (const [abbreviation, full] of ABBREVIATIONS) plain = plain.replace(abbreviation, full)
  return plain
}

/**
 * The one name among choices that asked is, or begins, and every row id under it: a register keeps some names
 * under several codes ("Kita" under 25), and a find asks for each. A name matching none, or beginning several, is
 * an ArgumentError naming the ones there are, so the next call can pick one.
 */
export function matched(asked: string, { choices, none }: Choices): Match {
  const wanted = normal(asked)
  const names = distinct(choices.map((choice) => choice.name))
  const exact = names.filter((name) => normal(name) === wanted)
  const starting =
    exact.length > 0 ? exact : names.filter((name) => normal(name).startsWith(wanted))
  const [name] = starting
  if (name !== undefined && starting.length === 1) {
    const ids = choices.filter((choice) => choice.name === name).map((choice) => choice.id)
    return { name, ids }
  }
  if (starting.length > 1)
    throw new ArgumentError(`"${asked}" could be ${either(starting)}; say which`)
  throw new ArgumentError(none(asked, names.join(', ')))
}

function distinct(names: string[]): string[] {
  return [...new Set(names)]
}

function either(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`
}

/** choices in Lithuanian alphabetical order, as an error lists them. */
export function alphabetical(choices: Choice[]): Choice[] {
  return [...choices].sort((a, b) => a.name.localeCompare(b.name, 'lt'))
}
