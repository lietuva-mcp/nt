import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { configFrom } from '#config'
import { serverFor } from '#serve'
import { PACE_MS } from '#site/pacer'
import { FakeSite } from '#test/fake-site'
import { closeWorlds, world } from '#test/world'

afterEach(closeWorlds)

const HOUSE = { id: '64734229290313' }
const ROW = '/datasets/gov/rc/ntr/ntr_pastatai/NtrPastatas?id=64734229290313&limit(1)'

test('the register refusing is an error, sent once and never retried', async () => {
  for (const status of [403, 404, 429, 503]) {
    const { client, register } = await world()
    register.refusing = status
    const answer = await client.call('nt_building', HOUSE)
    assert.equal(answer.isError, true, answer.text)
    assert.match(answer.text, new RegExp(`HTTP ${status}, asked once; it is not asked again`))
    assert.equal(register.seen.length, 1, `${status} was asked ${register.seen.length} times`)
  }
})

test('a bot check is an error saying so, sent once and never retried', async () => {
  const { client, register } = await world()
  register.challenging = true
  const answer = await client.call('nt_building', HOUSE)
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /HTTP 403 with a bot check/)
  assert.equal(register.seen.length, 1)
})

// The API answers 500 to about one request in thirty, the same request a moment later answering (2026-11-26).
test('a server fault is asked once more and answered when it passes', async () => {
  for (const fault of [500, 502, 504]) {
    const { client, register } = await world()
    register.failing = 1
    register.fault = fault
    const answer = await client.call('nt_building', HOUSE)
    assert.equal(answer.isError, false, `${fault}: ${answer.text}`)
    assert.match(answer.text, /^## Building 64734229290313\n/)
    assert.equal(register.asked('NtrPastatas?'), 2, `${fault} was not asked again once`)
  }
})

test('a server fault twice in a row is an error and not asked a third time', async () => {
  const { client, register } = await world()
  register.failing = 5
  const answer = await client.call('nt_building', HOUSE)
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /failed with HTTP 500 twice in a row/)
  assert.equal(register.seen.length, 2)
})

test('a refusal after a fault says the request was sent twice', async () => {
  const { client, register } = await world()
  register.failing = 1
  register.thenRefusing = 429
  const answer = await client.call('nt_building', HOUSE)
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /HTTP 429, asked twice, the first a server fault/)
  assert.equal(register.seen.length, 2)
})

test('an answer that is not rows is an error, never an empty answer, and not asked again', async () => {
  for (const body of [
    '<html><body>Techniniai darbai</body></html>',
    '{"rows":[]}',
    '{"_data":{}}',
    '{"_data":null}',
    '[]',
    'null',
    '{"_data":[7]}',
    '{"_data":[{"id":"64734229290313"}]}',
  ]) {
    const { client, register } = await world()
    register.answering = body
    const answer = await client.call('nt_building', HOUSE)
    assert.equal(answer.isError, true, `${body} answered ${answer.text}`)
    assert.match(answer.text, /not its rows/, body)
    assert.equal(register.asked('NtrPastatas?'), 1, `${body} was asked again`)
  }
})

test('an answer past the size limit is an error saying so', async () => {
  const { client, register } = await world()
  register.answering = `{"_data":[],"padding":"${'x'.repeat(13 * 1024 * 1024)}"}`
  const answer = await client.call('nt_building', HOUSE)
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /more than the 12 MB this server reads/)
})

test('a redirect on the origin is followed, in its own turn', async () => {
  const { client, register } = await world(PACE_MS)
  // A first request warms the client's connection, so the gap measured is the pace's alone (CI saw 242 ms cold).
  await client.call('nt_building', { id: '12345' })
  await sleep(PACE_MS)
  register.arrived.length = 0
  register.seen.length = 0
  register.redirecting = ROW
  register.redirects = 1
  const answer = await client.call('nt_building', HOUSE)
  assert.equal(answer.isError, false, answer.text)
  assert.match(answer.text, /^## Building 64734229290313\n/)
  assert.equal(register.asked('NtrPastatas?'), 2)
  const [first = 0, second = 0] = register.arrived
  assert.ok(
    second - first >= PACE_MS - 5,
    `the redirect came ${second - first} ms after its request`,
  )
})

test('a redirect off the origin is refused, and the other origin never asked', async () => {
  const elsewhere = await FakeSite.start((_request, response) => response.end('{"_data":[]}'))
  try {
    const { client, register } = await world()
    register.redirecting = `${elsewhere.origin}${ROW}`
    const answer = await client.call('nt_building', HOUSE)
    assert.equal(answer.isError, true, answer.text)
    assert.match(answer.text, /redirected away from its own address/)
    assert.equal(register.seen.length, 1)
    assert.equal(elsewhere.seen.length, 0)
  } finally {
    await elsewhere.close()
  }
})

test('a redirect loop is given up after 3 redirects', async () => {
  const { client, register } = await world()
  register.redirecting = ROW
  const answer = await client.call('nt_building', HOUSE)
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /redirected more than 3 times/)
  assert.equal(register.seen.length, 4)
})

test('an API that cannot be reached says so', async () => {
  const { client, register } = await world()
  await register.close()
  const answer = await client.call('nt_building', HOUSE)
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /could not be reached/)
})

test('an API that is no origin stops the server being built', () => {
  for (const api of ['', 'get.data.gov.lt', 'https://', 'mailto:someone']) {
    assert.throws(() => serverFor({ ...configFrom({}), api }), /origin/, api)
  }
})
