import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { changed } from '#test/fake-register'
import { assertNotJson, groupsIn, labelsIn, sourceIn } from '#test/markdown'
import { closeWorlds, READ_ON, world } from '#test/world'

afterEach(closeWorlds)

const BUILDINGS = 'ntr/ntr_pastatai/NtrPastatas'

/** A house finished in 2024 (saved 2026-11-28): every part the register describes, each code named. */
const HOUSE = `## Building 64734229290313

**Type:** Gyvenamas pastatas
**Purpose:** Vienbučių
**Structure category:** Neypatingasis
**Municipality:** Kauno rajono sav.
**Eldership:** Ringaudų sen.
**Floors:** 1
**Construction started:** 2023
**Construction completed:** 2024
**Modernisation started:** —
**Modernisation completed:** —
**Energy class:** A++

### Areas (m²)

**Built-up:** 120
**Total:** 95.24
**Useful:** 95.24
**Living:** 79.93
**Business:** —
**Auxiliary useful:** 15.31
**Auxiliary non-useful:** —
**Cellars:** —
**Garages:** —

### Utilities

**Heating:** Individuali centrinio šildymo sistema
**Water supply:** Komunalinis vandentiekis
**Sewage:** Komunalinis nuotekų šalinimas
**Gas:** Nėra
**Hot water:** Yra
**Electricity:** Yra
**Stove:** Elektrinė
**Bathroom:** Yra
**Ventilation and conditioning:** Vėdinimas

### Materials

**Foundation:** Betonas
**Walls:** Blokeliai
**Partitions:** Gipso kartonas
**Roof frame:** Šlaitinis
**Roofing:** Metalas
**Ceiling:** Medis
**Floor:** Parketas
**Exterior finish:** Dekoratyvinis tinkas
**Interior finish:** Dažai
**Windows:** Plastikiniai
**Doors:** Faneruotos

_Source: Registrų centras, Nekilnojamojo turto registras (get.data.gov.lt datasets/gov/rc/ntr/ntr_pastatai, named by its classifiers and the Adresų registras), CC BY 4.0, read ${READ_ON}._`

/** A log outbuilding of 1955: the register holds its frame and little else, and an area of 0 is its 0. */
const OUTBUILDING = {
  record: {
    Type: 'Pagalbinis pastatas',
    Purpose: 'Pagalbinio ūkio',
    'Structure category': '—',
    Municipality: 'Alytaus rajono sav.',
    Eldership: 'Raitininkų sen.',
    Floors: '1',
    'Construction started': '—',
    'Construction completed': '1955',
    'Modernisation started': '—',
    'Modernisation completed': '—',
    'Energy class': '—',
  },
  areas: { 'Built-up': '36', Total: '0', Living: '0' },
  utilities: { Electricity: 'Yra', Heating: '—' },
  materials: {
    Foundation: 'Akmuo',
    Walls: 'Rąstai',
    Partitions: 'Nėra',
    'Roof frame': 'Šlaitinis',
    Roofing: 'Skiedros',
    Ceiling: 'Medis',
    Floor: 'Nėra',
    'Exterior finish': 'Nėra',
    'Interior finish': '—',
    Windows: 'Nėra',
    Doors: 'Medinės',
  },
}

/** labels holds each of expected's, as expected says. */
function assertHolds(labels: Map<string, string>, expected: Record<string, string>): void {
  for (const [label, value] of Object.entries(expected))
    assert.equal(labels.get(label), value, label)
}

test('a building is answered with every code named as the register names it', async () => {
  const { client, register } = await world()
  const answer = await client.call('nt_building', { id: '64734229290313' })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(answer.text, HOUSE)
  assert.equal(register.asked(`${BUILDINGS}?id=64734229290313&`), 1, register.seen.join(' '))
})

test('a building the register holds little about is answered with only what it holds', async () => {
  const { client } = await world()
  const answer = await client.call('nt_building', { id: '69022488622' })
  assert.equal(answer.isError, false, answer.text)
  assert.match(answer.text, /^## Building 69022488622\n\n/)
  assertHolds(labelsIn(answer.text, null), OUTBUILDING.record)
  assertHolds(labelsIn(answer.text, 'Areas (m²)'), OUTBUILDING.areas)
  assertHolds(labelsIn(answer.text, 'Utilities'), OUTBUILDING.utilities)
  assertHolds(labelsIn(answer.text, 'Materials'), OUTBUILDING.materials)
  // Premises it has none of: a heading over no values says nothing.
  assert.deepEqual(groupsIn(answer.text), ['Areas (m²)', 'Utilities', 'Materials'])
})

test('a block of flats has its premises counted and its category named', async () => {
  const { client } = await world()
  const answer = await client.call('nt_building', { id: '78915369717233272' })
  assert.equal(answer.isError, false, answer.text)
  assertHolds(labelsIn(answer.text, null), {
    Type: 'Mišrus pastatas',
    Purpose: 'Daugiabučių',
    'Structure category': 'Ypatingasis',
    Municipality: 'Vilniaus miesto sav.',
    Floors: '12',
  })
  assert.deepEqual(
    labelsIn(answer.text, 'Premises'),
    new Map([
      ['Separate properties', '64'],
      ['Residential', '60'],
    ]),
  )
  assert.equal(
    labelsIn(answer.text, 'Utilities').get('Heating'),
    'Bendroji centrinio šildymo sistema',
  )
  assert.equal(labelsIn(answer.text, 'Materials').get('Roofing'), 'Tolis')
})

// The open data's ids run to 17 digits, past the 2^53 a JSON number holds exactly.
test('an id longer than a JSON number holds keeps every digit, asked and answered', async () => {
  const { client, register } = await world()
  const answer = await client.call('nt_building', { id: '78915369717233272' })
  assert.equal(answer.isError, false, answer.text)
  assert.match(answer.text, /^## Building 78915369717233272\n/)
  assert.equal(register.asked('id=78915369717233272&'), 1, register.seen.join(' '))
})

test('an id sent as a number is taken while a JSON number holds it exactly, and refused past that', async () => {
  const { client, register } = await world()
  const taken = await client.call('nt_building', { id: 69022488622 })
  assert.equal(taken.isError, false, taken.text)
  assert.match(taken.text, /^## Building 69022488622\n/)
  register.seen.length = 0
  // As an agent's JSON number arrives: rounded to the nearest double, 78915369717233280.
  const refused = await client.call('nt_building', { id: Number('78915369717233272') })
  assert.equal(refused.isError, true, refused.text)
  assert.match(refused.text, /send it as a string/)
  assert.equal(register.seen.length, 0)
})

test('every answer credits the dataset and its licence on its last line, with the day it was read', async () => {
  const { client } = await world()
  const answer = await client.call('nt_building', { id: '69022488622' })
  const source = sourceIn(answer.text)
  assert.match(source, /^_Source: Registrų centras/)
  assert.match(source, /datasets\/gov\/rc\/ntr\/ntr_pastatai/)
  assert.match(source, /, CC BY 4\.0, read 2026-11-28\._$/)
})

test('no building answer is JSON', async () => {
  const { client } = await world()
  for (const id of ['64734229290313', '69022488622', '78915369717233272', '12345', 'abc']) {
    assertNotJson((await client.call('nt_building', { id })).text)
  }
})

test('an id the open data has no building under is an error saying so', async () => {
  const { client } = await world()
  for (const id of ['12345', '34840309324']) {
    const answer = await client.call('nt_building', { id })
    assert.equal(answer.isError, true, answer.text)
    assert.equal(answer.text, `the register's open data has no building with id ${id}`)
  }
})

test('a unique number is refused, saying the open data has none, before the register is asked', async () => {
  const { client, register } = await world()
  for (const id of ['4400-1234-5678', ' 1097-0012-3010:0001 ', '4400 1234 5678']) {
    const answer = await client.call('nt_building', { id })
    assert.equal(answer.isError, true, answer.text)
    assert.match(
      answer.text,
      /is a unique number \(unikalus Nr\.\); the register's open data does not publish/,
    )
  }
  assert.equal(register.seen.length, 0)
})

test('bad arguments are refused before the register is asked', async () => {
  const { client, register } = await world()
  for (const args of [
    {},
    { id: '' },
    { id: 'abc' },
    { id: '0123' },
    { id: '1'.repeat(19) },
    { id: 1.5 },
    { id: -7 },
    { id: true },
    { id: null },
  ]) {
    const answer = await client.call('nt_building', args)
    assert.equal(answer.isError, true, `${JSON.stringify(args)} answered ${answer.text}`)
    assert.match(answer.text, /^id must be the open data's id/, JSON.stringify(args))
  }
  assert.equal(register.seen.length, 0)
})

test('a code the register has no name for is answered as its code, not dropped or guessed', async () => {
  const { client, register } = await world()
  const path = `${BUILDINGS}/69022488622.json`
  register.planted.set(`${BUILDINGS}/1001`, changed(path, { id: 1001, sienos: 99 }))
  const answer = await client.call('nt_building', { id: '1001' })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(labelsIn(answer.text, 'Materials').get('Walls'), 'kodas 99')
})

test('a year 0 is no year, and is answered as none', async () => {
  const { client, register } = await world()
  const path = `${BUILDINGS}/69022488622.json`
  register.planted.set(`${BUILDINGS}/1002`, changed(path, { id: 1002, stat_pabaigos_metai: 0 }))
  const answer = await client.call('nt_building', { id: '1002' })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(labelsIn(answer.text, null).get('Construction completed'), '—', answer.text)
})

test('a row that is not the one asked for is an error, never another building answered', async () => {
  const { client, register } = await world()
  register.planted.set(`${BUILDINGS}/1003`, changed(`${BUILDINGS}/69022488622.json`, {}))
  const answer = await client.call('nt_building', { id: '1003' })
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /not its rows/)
})
