import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { configFrom } from '#config'
import { BusyError } from '#errors/busy-error'
import { PACE_MS, Pacer } from '#site/pacer'
import { closeWorlds, world } from '#test/world'

afterEach(closeWorlds)

test('the API is asked at most once per pace, a fault asked again in its turn, the first at once', async () => {
  const { client, register } = await world(PACE_MS)
  // A first request warms the client's connection, so the gaps measured are the pace's alone.
  await client.call('nt_building', { id: '12345' })
  await sleep(PACE_MS)
  register.arrived.length = 0
  register.seen.length = 0
  register.failing = 1
  const started = performance.now()
  const answer = await client.call('nt_building', { id: '64734229290313' })
  assert.equal(answer.isError, false, answer.text)
  // The row asked twice, then the six classifiers.
  assert.equal(register.arrived.length, 8, register.seen.join(' '))
  assert.ok(
    (register.arrived[0] ?? Number.POSITIVE_INFINITY) - started < PACE_MS,
    'the first request waited',
  )
  register.arrived.slice(1).forEach((at, i) => {
    // Held to the first call, not to the request before: one that arrives late shortens the gap after it, never this.
    const since = at - started
    assert.ok(
      since >= PACE_MS * (i + 1) - 1,
      `request ${i + 2} came ${since.toFixed(0)} ms after the first call`,
    )
  })
})

test('the API is paced at 250 ms, as lietuva-mcp/jar found it needs', () => {
  assert.equal(PACE_MS, 250)
  assert.equal(configFrom({}).pace, PACE_MS)
  assert.equal(configFrom({}).api, 'https://get.data.gov.lt')
})

test('a turn further off than the queue is refused at once and books nothing', async () => {
  // Two turns 2.51 s apart put a third 5.02 s off, past the 5 s queue. 50 ms later a fourth is 4.97 s off and
  // booked, unless the refused third booked a turn after the second's and pushed it past the queue too.
  const pacer = new Pacer(2_510)
  const held = new AbortController()
  const booked = [pacer.wait(held.signal), pacer.wait(held.signal)]
  const started = performance.now()
  await assert.rejects(pacer.wait(held.signal), BusyError)
  assert.ok(performance.now() - started < PACE_MS, 'refusing the turn waited')
  await sleep(50)
  const fourth = pacer.wait(held.signal)
  held.abort()
  await assert.rejects(fourth, { name: 'AbortError' })
  await Promise.allSettled(booked)
})

test('a call the client cancels is dropped mid-request and not answered', {
  timeout: 5_000,
}, async () => {
  const { client, register } = await world()
  register.holding = new Promise(() => undefined)
  const pending = client.call('nt_building', { id: '64734229290313' })
  await register.firstRequest()
  client.notify('notifications/cancelled', { requestId: client.lastId })
  await register.dropped
  const answered = await Promise.race([pending.then(() => true), sleep(100).then(() => false)])
  assert.equal(answered, false, 'the cancelled call was answered')
  register.holding = null
  const ping = await client.request('ping', {})
  assert.deepEqual(ping.result, {})
})
