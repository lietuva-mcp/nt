import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { assertNotJson, sourceIn, tableHeader, tableRows } from '#test/markdown'
import { closeWorlds, READ_ON, world } from '#test/world'

afterEach(closeWorlds)

const BUILDINGS = 'ntr/ntr_pastatai/NtrPastatas?'

const COLUMNS = [
  'ID',
  'Type',
  'Purpose',
  'Completed',
  'Energy class',
  'Floors',
  'Built-up m²',
  'Total m²',
  'Useful m²',
]

function heading(text: string): string {
  return text.split('\n')[0] ?? ''
}

test('a find answers the exact count, then a table of the first buildings, each code named', async () => {
  const { client, register } = await world()
  const answer = await client.call('nt_buildings_find', {
    municipality: 'Kauno rajono sav.',
    purpose: 'Vienbučių',
    completed_from: 2024,
    completed_to: 2024,
    energy_class: 'A++',
  })
  assert.equal(answer.isError, false, answer.text)
  assertNotJson(answer.text)
  assert.equal(
    heading(answer.text),
    '## Buildings in Kauno rajono sav., purpose Vienbučių, completed in 2024, energy class A++: 10 of 439',
  )
  assert.deepEqual(tableHeader(answer.text), COLUMNS)
  const rows = tableRows(answer.text)
  assert.equal(rows.length, 10)
  assert.deepEqual(rows[0], [
    '64734229290313',
    'Gyvenamas pastatas',
    'Vienbučių',
    '2024',
    'A++',
    '1',
    '120',
    '95.24',
    '95.24',
  ])
  assert.equal(rows[2]?.[0], '647396381930017')
  assert.match(sourceIn(answer.text), /datasets\/gov\/rc\/ntr\/ntr_pastatai.*CC BY 4\.0, read /)
  assert.ok(sourceIn(answer.text).endsWith(`read ${READ_ON}._`))
  // One count and one page of rows: never a walk through the table.
  assert.equal(register.asked(BUILDINGS), 2, register.seen.join(' '))
  assert.equal(register.asked('&count()'), 1)
  assert.equal(register.asked('&limit(10)'), 1)
})

test('a municipality alone answers its count and its first 10, a value the register leaves out as —', async () => {
  const { client } = await world()
  const answer = await client.call('nt_buildings_find', { municipality: 'Birštono' })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(heading(answer.text), '## Buildings in Birštono sav.: 10 of 6021')
  const rows = tableRows(answer.text)
  assert.equal(rows.length, 10)
  assert.deepEqual(rows[1], [
    '74127100153976',
    'Pagalbinis pastatas',
    'Pagalbinio ūkio',
    '1954',
    '—',
    '1',
    '49',
    '0',
    '—',
  ])
})

test('an eldership, a type and floors narrow it, names matched as people write them', async () => {
  const { client } = await world()
  const answer = await client.call('nt_buildings_find', {
    municipality: 'kauno r.',
    eldership: 'Ringaudų',
    type: 'gyvenamas pastatas',
    floors: 2,
    limit: 3,
  })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(
    heading(answer.text),
    '## Buildings in Kauno rajono sav., Ringaudų sen., type Gyvenamas pastatas, 2 floors: 3 of 1243',
  )
  assert.deepEqual(
    tableRows(answer.text).map((row) => [row[0], row[3], row[4]]),
    [
      ['6507624925088', '2015', '—'],
      ['6512322040995', '2013', '—'],
      ['64815895591205', '2022', 'A+'],
    ],
  )
})

// Marijampolės sav. keeps two elderships named Mokolų, one of them abolished: a building may name either.
test('an eldership name the register keeps twice is asked as either', async () => {
  const { client, register } = await world()
  const answer = await client.call('nt_buildings_find', {
    municipality: 'Marijampolės sav.',
    eldership: 'Mokolų sen.',
    limit: 2,
  })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(heading(answer.text), '## Buildings in Marijampolės sav., Mokolų sen.: 2 of 6713')
  assert.equal(register.asked('&(seniunija._id="'), 2, register.seen.join(' '))
})

test('nothing found is one sentence saying what was searched, and no rows are asked for', async () => {
  const { client, register } = await world()
  const answer = await client.call('nt_buildings_find', {
    municipality: 'Birštono sav.',
    type: 'Mišrus pastatas',
    energy_class: 'a++',
  })
  assert.equal(answer.isError, false, answer.text)
  const [sentence, , source] = answer.text.split('\n')
  assert.equal(sentence, 'No buildings in Birštono sav., type Mišrus pastatas, energy class A++.')
  assert.match(source ?? '', /^_Source: /)
  assert.equal(register.asked(BUILDINGS), 1, register.seen.join(' '))
})

test('a name the register does not know is answered with the names it does, no building asked for', async () => {
  const { client, register } = await world()
  const said = async (args: Record<string, unknown>) => {
    const answer = await client.call('nt_buildings_find', args)
    assert.equal(answer.isError, true, answer.text)
    return answer.text
  }
  assert.match(
    await said({ municipality: 'Atlantis' }),
    /^no municipality is named "Atlantis"; the register's are: Akmenės rajono sav., Alytaus miesto sav., .*Šakių rajono sav., .*Zarasų rajono sav\.$/,
  )
  assert.equal(
    await said({ municipality: 'Kauno' }),
    '"Kauno" could be Kauno miesto sav. or Kauno rajono sav.; say which',
  )
  assert.match(
    await said({ municipality: 'Kauno rajono sav.', eldership: 'Antakalnio' }),
    /^Kauno rajono sav\. has no eldership named "Antakalnio"; its elderships are: Akademijos sen\., Alšėnų sen\., .*Zapyškio sen\.$/,
  )
  const purposes = await said({ municipality: 'Birštono', purpose: 'Miškų ūkio' })
  assert.match(
    purposes,
    /^no building purpose is named "Miškų ūkio"; the register's are: .*Vienbučių/,
  )
  assert.doesNotMatch(purposes, /Miškų ūkio,|Kelių/, 'a plot or road purpose listed for buildings')
  assert.equal(
    await said({ municipality: 'Birštono', type: 'Namas' }),
    'no building type is named "Namas"; the register\'s are: Gyvenamas pastatas, Mišrus pastatas, ' +
      'Negyvenamas pastatas, Pagalbinis pastatas, Pastato dalis, Sodo pastatas',
  )
  assert.equal(
    await said({ municipality: 'Birštono', energy_class: 'Z' }),
    'no energy class is named "Z"; the register\'s are: A++, A+, A, B, C, D, E, F, G',
  )
  assert.equal(register.asked(BUILDINGS), 0, register.seen.join(' '))
})

test('bad arguments are refused before the register is asked', async () => {
  const { client, register } = await world()
  for (const args of [
    {},
    { municipality: '' },
    { municipality: 7 },
    { municipality: 'Birštono', eldership: 5 },
    { municipality: 'Birštono', limit: 0 },
    { municipality: 'Birštono', limit: 51 },
    { municipality: 'Birštono', limit: 2.5 },
    { municipality: 'Birštono', completed_from: '2000' },
    { municipality: 'Birštono', completed_from: 2010, completed_to: 2000 },
    { municipality: 'Birštono', floors: 0 },
    { municipality: 'Birštono', floors: 1.5 },
  ]) {
    const answer = await client.call('nt_buildings_find', args)
    assert.equal(answer.isError, true, `${JSON.stringify(args)} answered ${answer.text}`)
  }
  assert.equal(register.seen.length, 0, register.seen.join(' '))
})

test('a count that is not a count is an error, never a number made up', async () => {
  const { client, register } = await world()
  const query =
    'ntr/ntr_pastatai/NtrPastatas?savivaldybe._id="af80b172-67ea-4158-a947-1c43e20a13ab"&count()'
  for (const body of [
    '{"_data":[]}',
    '{"_data":[{"count()":"6021"}]}',
    '{"_data":[{"count()":-1}]}',
  ]) {
    register.plantedFinds.set(query, body)
    const answer = await client.call('nt_buildings_find', { municipality: 'Birštono' })
    assert.equal(answer.isError, true, `${body} answered ${answer.text}`)
    assert.match(answer.text, /not its rows/)
  }
})
