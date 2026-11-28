import { configFrom } from '#config'
import { serverFor } from '#serve'
import { Client } from '#test/client'
import { FakeRegister } from '#test/fake-register'

export type World = { client: Client; register: FakeRegister }

/** The pace a test's server keeps: short, so a suite of seven-request calls stays quick. */
export const TEST_PACE_MS = 1

/** The day a test's answers say they were read: noon, so it is that day in every time zone a test runs in. */
export const READ_ON = '2026-11-28'

const READ_AT = new Date(2026, 10, 28, 12)

const worlds: World[] = []

/** The server under test, initialized, over a fake of the register's API; env is the whole environment it starts with. */
export async function world(pace = TEST_PACE_MS, env: Record<string, string> = {}): Promise<World> {
  const register = await FakeRegister.start()
  const client = new Client(
    serverFor({ ...configFrom(env), api: register.origin, pace, clock: () => READ_AT }),
  )
  await client.request('initialize', { protocolVersion: '2025-06-18', capabilities: {} })
  const made = { client, register }
  worlds.push(made)
  return made
}

/** Closes every world a test made; each test file runs it after each test. */
export async function closeWorlds(): Promise<void> {
  for (const made of worlds.splice(0)) {
    await made.client.close()
    await made.register.close()
  }
}
