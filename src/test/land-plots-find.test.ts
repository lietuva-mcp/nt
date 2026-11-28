import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { assertNotJson, sourceIn, tableHeader, tableRows } from '#test/markdown'
import { closeWorlds, world } from '#test/world'

afterEach(closeWorlds)

const PLOTS = 'ntr/ntr_zemes_sklypai/NtrZemesSklypas?'

function heading(text: string): string {
  return text.split('\n')[0] ?? ''
}

// The register keeps "Žemės ūkio" under two codes (610, and 612 for gardens): both are asked for.
test('a find answers the exact count, then a table of the first plots, a shared purpose name asked as each', async () => {
  const { client, register } = await world()
  const answer = await client.call('nt_land_plots_find', {
    municipality: 'Kaišiadorių r.',
    purpose: 'žemės ūkio',
    area_from_ha: 2,
    area_to_ha: 5,
  })
  assert.equal(answer.isError, false, answer.text)
  assertNotJson(answer.text)
  assert.equal(
    heading(answer.text),
    '## Land plots in Kaišiadorių rajono sav., purpose Žemės ūkio, area 2 to 5 ha: 10 of 5787',
  )
  assert.deepEqual(tableHeader(answer.text), [
    'ID',
    'Purpose',
    'Area ha',
    'Farming land ha',
    'Forest ha',
    'Built-up ha',
    'Productivity score',
  ])
  const rows = tableRows(answer.text)
  assert.equal(rows.length, 10)
  assert.deepEqual(rows[0], ['34840309324', 'Žemės ūkio', '2.14', '2.12', '0', '0', '49'])
  assert.deepEqual(rows[2], ['6474367633981', 'Žemės ūkio', '2.727', '2.493', '0', '0.032', '39'])
  assert.match(sourceIn(answer.text), /datasets\/gov\/rc\/ntr\/ntr_zemes_sklypai.*CC BY 4\.0/)
  assert.equal(register.asked(PLOTS), 2, register.seen.join(' '))
  assert.equal(register.asked('&(pask_tipas._id="'), 2)
})

test('"Kita" is every land purpose the register names so, 25 codes in one filter', async () => {
  const { client, register } = await world()
  const answer = await client.call('nt_land_plots_find', {
    municipality: 'Biržų rajono sav.',
    purpose: 'Kita',
    limit: 5,
  })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(heading(answer.text), '## Land plots in Biržų rajono sav., purpose Kita: 5 of 8432')
  assert.deepEqual(tableRows(answer.text)[0], [
    '35184302059',
    'Kita',
    '0.071',
    '0.026',
    '0',
    '0.015',
    '40',
  ])
  const asked = register.seen.find((q) => q.startsWith(PLOTS)) ?? ''
  assert.equal(asked.split('|').length, 25, asked)
})

test('a building purpose is no plot purpose: answered with the land purposes there are', async () => {
  const { client, register } = await world()
  const answer = await client.call('nt_land_plots_find', {
    municipality: 'Birštono',
    purpose: 'Vienbučių',
  })
  assert.equal(answer.isError, true, answer.text)
  assert.match(
    answer.text,
    /^no land plot purpose is named "Vienbučių"; the register's are: .*Miškų ūkio/,
  )
  assert.doesNotMatch(answer.text, /Vienbučių,|Daugiabučių/)
  assert.equal(register.asked(PLOTS), 0)
})

test('bad plot arguments are refused before the register is asked', async () => {
  const { client, register } = await world()
  for (const args of [
    {},
    { municipality: 'Birštono', area_from_ha: -1 },
    { municipality: 'Birštono', area_from_ha: '2' },
    { municipality: 'Birštono', area_from_ha: 5, area_to_ha: 2 },
    { municipality: 'Birštono', limit: 51 },
    { municipality: 'Birštono', type: 'Gyvenamas pastatas' },
  ]) {
    const answer = await client.call('nt_land_plots_find', args)
    assert.equal(answer.isError, true, `${JSON.stringify(args)} answered ${answer.text}`)
  }
  assert.equal(register.seen.length, 0, register.seen.join(' '))
})
