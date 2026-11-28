import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { changed } from '#test/fake-register'
import { closeWorlds, world } from '#test/world'

afterEach(closeWorlds)

const BUILDINGS = 'ntr/ntr_pastatai/NtrPastatas'

/** A house finished in 2024 (saved 2026-11-28): every part the register describes, each code named. */
const HOUSE = {
  id: '64734229290313',
  type: 'Gyvenamas pastatas',
  purpose: 'Vienbučių',
  structure_category: 'Neypatingasis',
  municipality: 'Kauno rajono sav.',
  eldership: 'Ringaudų sen.',
  floors: 1,
  construction_started: 2023,
  construction_completed: 2024,
  energy_class: 'A++',
  area_m2: { built_up: 120, total: 95.24, useful: 95.24, living: 79.93, auxiliary_useful: 15.31 },
  utilities: {
    heating: 'Individuali centrinio šildymo sistema',
    water_supply: 'Komunalinis vandentiekis',
    sewage: 'Komunalinis nuotekų šalinimas',
    gas: 'Nėra',
    hot_water: 'Yra',
    electricity: 'Yra',
    stove: 'Elektrinė',
    bathroom: 'Yra',
    ventilation_and_conditioning: 'Vėdinimas',
  },
  materials: {
    foundation: 'Betonas',
    walls: 'Blokeliai',
    partitions: 'Gipso kartonas',
    roof_frame: 'Šlaitinis',
    roofing: 'Metalas',
    ceiling: 'Medis',
    floor: 'Parketas',
    exterior_finish: 'Dekoratyvinis tinkas',
    interior_finish: 'Dažai',
    windows: 'Plastikiniai',
    doors: 'Faneruotos',
  },
}

/** A log outbuilding of 1955: the register holds its frame and little else, and an area of 0 is its 0. */
const OUTBUILDING = {
  id: '69022488622',
  type: 'Pagalbinis pastatas',
  purpose: 'Pagalbinio ūkio',
  municipality: 'Alytaus rajono sav.',
  eldership: 'Raitininkų sen.',
  floors: 1,
  construction_completed: 1955,
  area_m2: { built_up: 36, total: 0, living: 0 },
  utilities: { electricity: 'Yra' },
  materials: {
    foundation: 'Akmuo',
    walls: 'Rąstai',
    partitions: 'Nėra',
    roof_frame: 'Šlaitinis',
    roofing: 'Skiedros',
    ceiling: 'Medis',
    floor: 'Nėra',
    exterior_finish: 'Nėra',
    windows: 'Nėra',
    doors: 'Medinės',
  },
}

test('a building is answered with every code named as the register names it', async () => {
  const { client, register } = await world()
  const answer = await client.call('nt_building', { id: '64734229290313' })
  assert.equal(answer.isError, false, answer.text)
  const { source, ...building } = answer.json
  assert.deepEqual(building, HOUSE)
  assert.equal(register.asked(`${BUILDINGS}?id=64734229290313&`), 1, register.seen.join(' '))
})

test('a building the register holds little about is answered with only what it holds', async () => {
  const { client } = await world()
  const answer = await client.call('nt_building', { id: '69022488622' })
  assert.equal(answer.isError, false, answer.text)
  const { source, ...building } = answer.json
  assert.deepEqual(building, OUTBUILDING)
})

test('a block of flats has its premises counted and its category named', async () => {
  const { client } = await world()
  const answer = await client.call('nt_building', { id: '78915369717233272' })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(answer.json.type, 'Mišrus pastatas')
  assert.equal(answer.json.purpose, 'Daugiabučių')
  assert.equal(answer.json.structure_category, 'Ypatingasis')
  assert.equal(answer.json.municipality, 'Vilniaus miesto sav.')
  assert.equal(answer.json.floors, 12)
  assert.deepEqual(answer.json.premises, { separate_properties: 64, residential: 60 })
  assert.equal(
    (answer.json.utilities as Record<string, string>).heating,
    'Bendroji centrinio šildymo sistema',
  )
  assert.equal((answer.json.materials as Record<string, string>).roofing, 'Tolis')
})

// The open data's ids run to 17 digits, past the 2^53 a JSON number holds exactly.
test('an id longer than a JSON number holds keeps every digit, asked and answered', async () => {
  const { client, register } = await world()
  const answer = await client.call('nt_building', { id: '78915369717233272' })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(answer.json.id, '78915369717233272')
  assert.equal(register.asked('id=78915369717233272&'), 1, register.seen.join(' '))
})

test('an id sent as a number is taken while a JSON number holds it exactly, and refused past that', async () => {
  const { client, register } = await world()
  const taken = await client.call('nt_building', { id: 69022488622 })
  assert.equal(taken.isError, false, taken.text)
  assert.equal(taken.json.id, '69022488622')
  register.seen.length = 0
  // As an agent's JSON number arrives: rounded to the nearest double, 78915369717233280.
  const refused = await client.call('nt_building', { id: Number('78915369717233272') })
  assert.equal(refused.isError, true, refused.text)
  assert.match(refused.text, /send it as a string/)
  assert.equal(register.seen.length, 0)
})

test('every answer credits the dataset and its licence', async () => {
  const { client } = await world()
  const answer = await client.call('nt_building', { id: '69022488622' })
  assert.match(String(answer.json.source), /^Registrų centras/)
  assert.match(String(answer.json.source), /datasets\/gov\/rc\/ntr\/ntr_pastatai/)
  assert.match(String(answer.json.source), /CC BY 4\.0/)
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
  assert.equal((answer.json.materials as Record<string, string>).walls, 'kodas 99')
})

test('a year 0 is no year, and is left out', async () => {
  const { client, register } = await world()
  const path = `${BUILDINGS}/69022488622.json`
  register.planted.set(`${BUILDINGS}/1002`, changed(path, { id: 1002, stat_pabaigos_metai: 0 }))
  const answer = await client.call('nt_building', { id: '1002' })
  assert.equal(answer.isError, false, answer.text)
  assert.equal('construction_completed' in answer.json, false, answer.text)
})

test('a row that is not the one asked for is an error, never another building answered', async () => {
  const { client, register } = await world()
  register.planted.set(`${BUILDINGS}/1003`, changed(`${BUILDINGS}/69022488622.json`, {}))
  const answer = await client.call('nt_building', { id: '1003' })
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /not its rows/)
})
