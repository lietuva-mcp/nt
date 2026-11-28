import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { closeWorlds, world } from '#test/world'

afterEach(closeWorlds)

const PLOTS = 'ntr/ntr_zemes_sklypai/NtrZemesSklypas'

/** A farm plot (saved 2026-11-28): mostly meadow, drained, its soil scored 49. */
const FARM = {
  id: '34840309324',
  purpose: 'Žemės ūkio',
  municipality: 'Kaišiadorių rajono sav.',
  eldership: 'Rumšiškių sen.',
  area_ha: 2.14,
  land_use_ha: {
    farming_land: { total: 2.12, arable: 0.5, gardens: 0, meadows_and_pastures: 1.62 },
    forest: 0,
    roads: 0,
    built_up: 0,
    water: 0,
    other_land: { total: 0.02, trees_and_shrubs: 0, swamps: 0, damaged: 0, unused: 0.02 },
  },
  drained_ha: 2.14,
  irrigated_ha: 0,
  productivity_score: 49,
}

test("a land plot is answered with its purpose named and its land use broken down as the register's", async () => {
  const { client, register } = await world()
  const answer = await client.call('nt_land_plot', { id: '34840309324' })
  assert.equal(answer.isError, false, answer.text)
  const { source, ...plot } = answer.json
  assert.deepEqual(plot, FARM)
  assert.equal(register.asked(`${PLOTS}?id=34840309324&`), 1, register.seen.join(' '))
})

test('a garden plot in town has its built-up part and other land', async () => {
  const { client } = await world()
  const answer = await client.call('nt_land_plot', { id: '35184302059' })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(answer.json.purpose, 'Kita')
  assert.equal(answer.json.eldership, 'Biržų miesto sen.')
  assert.equal(answer.json.area_ha, 0.071)
  const use = answer.json.land_use_ha as Record<string, unknown>
  assert.deepEqual(use.farming_land, {
    total: 0.026,
    arable: 0,
    gardens: 0.026,
    meadows_and_pastures: 0,
  })
  assert.equal(use.built_up, 0.015)
  assert.equal(answer.json.productivity_score, 40)
})

// The register writes -1 where it gives a plot no score: 78,281 plots on 2026-11-28, no score below it.
test('a forest plot the register gives no productivity score has none, not -1', async () => {
  const { client } = await world()
  const answer = await client.call('nt_land_plot', { id: '650784351549' })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(answer.json.purpose, 'Miškų ūkio')
  assert.equal(answer.json.municipality, 'Šiaulių rajono sav.')
  assert.equal((answer.json.land_use_ha as Record<string, unknown>).forest, 74.905)
  assert.equal('productivity_score' in answer.json, false, answer.text)
})

test('every land plot answer credits the dataset and its licence', async () => {
  const { client } = await world()
  const answer = await client.call('nt_land_plot', { id: '34840309324' })
  assert.match(String(answer.json.source), /^Registrų centras/)
  assert.match(String(answer.json.source), /datasets\/gov\/rc\/ntr\/ntr_zemes_sklypai/)
  assert.match(String(answer.json.source), /CC BY 4\.0/)
})

test('an id the open data has no land plot under is an error saying so', async () => {
  const { client } = await world()
  for (const id of ['12345', '69022488622']) {
    const answer = await client.call('nt_land_plot', { id })
    assert.equal(answer.isError, true, answer.text)
    assert.equal(answer.text, `the register's open data has no land plot with id ${id}`)
  }
})

test('a land plot by its unique number, or a bad id, is refused before the register is asked', async () => {
  const { client, register } = await world()
  const unique = await client.call('nt_land_plot', { id: '4400-1234-5678' })
  assert.match(unique.text, /does not publish unique numbers/)
  for (const args of [{}, { id: 'x' }, { id: 2.5 }]) {
    const answer = await client.call('nt_land_plot', args)
    assert.equal(answer.isError, true, `${JSON.stringify(args)} answered ${answer.text}`)
  }
  assert.equal(register.seen.length, 0)
})
