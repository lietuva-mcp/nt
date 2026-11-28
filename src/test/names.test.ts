import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { labelsIn } from '#test/markdown'
import { closeWorlds, world } from '#test/world'

afterEach(closeWorlds)

/** The classifiers every answer names its codes by: the register's attributes and places. */
const CLASSIFIERS = [
  'ntr/ntr_atributai/NtrAtributas?',
  'ntr/ntr_atributai/NtrAtributoReiksme?',
  'ntr/ntr_objektai/NtrObjektoTipas?',
  'ntr/ntr_paskirtys/NtrPaskirtiesTipas?',
  'ar/savivaldybe/Savivaldybe?',
  'ar/seniunija/Seniunija?',
]

function readsOfEach(register: { asked: (fragment: string) => number }): number[] {
  return CLASSIFIERS.map((model) => register.asked(model))
}

// A building's material and utility codes are values of the register's attributes: walls are attribute 2, its
// value 19 "Blokeliai". The same value names something else under each attribute.
test('each code is named by its own attribute: the same 2 is concrete, a pitched roof, metal, parquet', async () => {
  const { client } = await world()
  const answer = await client.call('nt_building', { id: '64734229290313' })
  assert.equal(answer.isError, false, answer.text)
  const materials = labelsIn(answer.text, 'Materials')
  assert.equal(materials.get('Foundation'), 'Betonas')
  assert.equal(materials.get('Roof frame'), 'Šlaitinis')
  assert.equal(materials.get('Roofing'), 'Metalas')
  assert.equal(materials.get('Floor'), 'Parketas')
  assert.equal(materials.get('Interior finish'), 'Dažai')
  assert.equal(labelsIn(answer.text, 'Utilities').get('Stove'), 'Elektrinė')
  // Attribute 202 (Medžiaga, an engineering structure's material) names 2 too, and is no building's.
  assert.doesNotMatch(answer.text, /Gelžbetonis su|Plienas/)
})

test('the classifiers are read once per server', async () => {
  const { client, register } = await world()
  await client.call('nt_building', { id: '64734229290313' })
  await client.call('nt_land_plot', { id: '34840309324' })
  await client.call('nt_building', { id: '69022488622' })
  assert.deepEqual(readsOfEach(register), [1, 1, 1, 1, 1, 1], register.seen.join(' '))
  assert.equal(register.seen.length, 3 + CLASSIFIERS.length)
})

test('an id the open data does not hold is answered without reading the classifiers', async () => {
  const { client, register } = await world()
  const answer = await client.call('nt_building', { id: '12345' })
  assert.equal(answer.isError, true, answer.text)
  assert.equal(register.seen.length, 1, register.seen.join(' '))
})

test('calls on a cold server share one read of the classifiers', async () => {
  const { client, register } = await world()
  const answers = await Promise.all([
    client.call('nt_building', { id: '64734229290313' }),
    client.call('nt_land_plot', { id: '34840309324' }),
  ])
  for (const answer of answers) assert.equal(answer.isError, false, answer.text)
  assert.deepEqual(readsOfEach(register), [1, 1, 1, 1, 1, 1], register.seen.join(' '))
})

test('a failed read of the classifiers is not kept, so the next call reads them again', async () => {
  const { client, register } = await world()
  register.refusingClassifiers = 503
  const failed = await client.call('nt_building', { id: '64734229290313' })
  assert.equal(failed.isError, true, failed.text)
  assert.match(failed.text, /HTTP 503, asked once/)
  register.refusingClassifiers = 0
  const answer = await client.call('nt_building', { id: '64734229290313' })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(register.asked('ntr/ntr_atributai/NtrAtributas?'), 2)
})

test('a caller who gives up does not stop the shared read for the next', async () => {
  const { client, register } = await world()
  let release = () => {}
  register.holdingClassifiers = new Promise((resolve) => {
    release = resolve
  })
  const gaveUp = client.call('nt_building', { id: '64734229290313' })
  await register.reached('ar/seniunija/Seniunija?')
  client.notify('notifications/cancelled', { requestId: client.lastId })
  const answered = await Promise.race([gaveUp.then(() => true), sleep(100).then(() => false)])
  assert.equal(answered, false, 'the cancelled call was answered')
  register.holdingClassifiers = null
  release()
  const answer = await client.call('nt_land_plot', { id: '34840309324' })
  assert.equal(answer.isError, false, answer.text)
  assert.deepEqual(readsOfEach(register), [1, 1, 1, 1, 1, 1], register.seen.join(' '))
})
