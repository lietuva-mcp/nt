import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { assertNotJson, labelsIn, sourceIn } from '#test/markdown'
import { closeWorlds, READ_ON, world } from '#test/world'

afterEach(closeWorlds)

const PLOTS = 'ntr/ntr_zemes_sklypai/NtrZemesSklypas'

/** A farm plot (saved 2026-11-28): mostly meadow, drained, its soil scored 49. */
const FARM = `## Land plot 34840309324

**Purpose:** Žemės ūkio
**Municipality:** Kaišiadorių rajono sav.
**Eldership:** Rumšiškių sen.
**Area (ha):** 2.14
**Drained (ha):** 2.14
**Irrigated (ha):** 0
**Productivity score:** 49

### Land use (ha)

**Farming land:** 2.12
**Forest:** 0
**Roads:** 0
**Built-up:** 0
**Water:** 0
**Other land:** 0.02

### Farming land (ha)

**Arable:** 0.5
**Gardens:** 0
**Meadows and pastures:** 1.62

### Other land (ha)

**Trees and shrubs:** 0
**Swamps:** 0
**Damaged:** 0
**Unused:** 0.02

_Source: Registrų centras, Nekilnojamojo turto registras (get.data.gov.lt datasets/gov/rc/ntr/ntr_zemes_sklypai, named by its classifiers and the Adresų registras), CC BY 4.0, read ${READ_ON}._`

test("a land plot is answered with its purpose named and its land use broken down as the register's", async () => {
  const { client, register } = await world()
  const answer = await client.call('nt_land_plot', { id: '34840309324' })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(answer.text, FARM)
  assert.equal(register.asked(`${PLOTS}?id=34840309324&`), 1, register.seen.join(' '))
})

test('a garden plot in town has its built-up part and other land', async () => {
  const { client } = await world()
  const answer = await client.call('nt_land_plot', { id: '35184302059' })
  assert.equal(answer.isError, false, answer.text)
  const plot = labelsIn(answer.text, null)
  assert.equal(plot.get('Purpose'), 'Kita')
  assert.equal(plot.get('Eldership'), 'Biržų miesto sen.')
  assert.equal(plot.get('Area (ha)'), '0.071')
  assert.equal(plot.get('Productivity score'), '40')
  const use = labelsIn(answer.text, 'Land use (ha)')
  assert.equal(use.get('Farming land'), '0.026')
  assert.equal(use.get('Built-up'), '0.015')
  assert.deepEqual(
    labelsIn(answer.text, 'Farming land (ha)'),
    new Map([
      ['Arable', '0'],
      ['Gardens', '0.026'],
      ['Meadows and pastures', '0'],
    ]),
  )
})

// The register writes -1 where it gives a plot no score: 78,281 plots on 2026-11-28, no score below it.
test('a forest plot the register gives no productivity score has none, not -1', async () => {
  const { client } = await world()
  const answer = await client.call('nt_land_plot', { id: '650784351549' })
  assert.equal(answer.isError, false, answer.text)
  const plot = labelsIn(answer.text, null)
  assert.equal(plot.get('Purpose'), 'Miškų ūkio')
  assert.equal(plot.get('Municipality'), 'Šiaulių rajono sav.')
  assert.equal(labelsIn(answer.text, 'Land use (ha)').get('Forest'), '74.905')
  assert.equal(plot.get('Productivity score'), '—', answer.text)
})

test('every land plot answer credits the dataset and its licence on its last line', async () => {
  const { client } = await world()
  const answer = await client.call('nt_land_plot', { id: '34840309324' })
  const source = sourceIn(answer.text)
  assert.match(source, /^_Source: Registrų centras/)
  assert.match(source, /datasets\/gov\/rc\/ntr\/ntr_zemes_sklypai/)
  assert.match(source, /, CC BY 4\.0, read 2026-11-28\._$/)
})

test('no land plot answer is JSON', async () => {
  const { client } = await world()
  for (const id of ['34840309324', '35184302059', '650784351549', '12345', 'x']) {
    assertNotJson((await client.call('nt_land_plot', { id })).text)
  }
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
