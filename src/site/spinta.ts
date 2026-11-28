import { ChallengedError } from '#errors/challenged-error'
import { FaultError } from '#errors/fault-error'
import { RedirectedError } from '#errors/redirected-error'
import { RefusedError } from '#errors/refused-error'
import { TooLargeError } from '#errors/too-large-error'
import { TooManyRedirectsError } from '#errors/too-many-redirects-error'
import type { ToolError } from '#errors/tool-error'
import { UnreachableError } from '#errors/unreachable-error'
import { UnreadableError } from '#errors/unreadable-error'
import { isRecord, messageOf } from '#mcp/server'
import { Pacer } from '#site/pacer'

/** Well past any answer these queries ask for (the largest, a classifier, is about 120 KB). */
const ANSWER_LIMIT = 12 * 1024 * 1024
const MAX_REDIRECTS = 3
const TIMEOUT_MS = 20_000

/**
 * The statuses the API answers about one request in thirty by itself, the same request answering a moment later
 * (lietuva-mcp/jar, 2026-11-26): asked once more. A 429 or 503 is the API refusing, and is not.
 */
const FAULTS: readonly number[] = [500, 502, 504]

/** The statuses that send a client to their Location. */
const REDIRECTS: readonly number[] = [301, 302, 303, 307, 308]

/** One model under datasets/gov/rc/ and a filter over it in Spinta's syntax. */
export type Query = { model: string; filter: string }

/** One row of an answer as its reader takes it, or an UnreadableError for a row of another shape. */
export type RowReader<T> = (row: Record<string, unknown>) => T

/** The open-data API (Spinta), asked for a model's rows one paced request at a time. */
export class Spinta {
  private readonly api: URL
  private readonly pacer: Pacer
  private readonly userAgent: string

  constructor(api: URL, pace: number, userAgent: string) {
    this.api = api
    this.pacer = new Pacer(pace)
    this.userAgent = userAgent
  }

  /** The rows query answers, each read by row. A fault is asked once more, in its turn; a refusal never is. */
  async rows<T>(query: Query, row: RowReader<T>, signal: AbortSignal): Promise<T[]> {
    try {
      return (await this.once(query, signal)).map(row)
    } catch (error) {
      if (!(error instanceof RefusedError) || !FAULTS.includes(error.status)) throw error
    }
    try {
      return (await this.once(query, signal)).map(row)
    } catch (error) {
      if (!(error instanceof RefusedError)) throw error
      if (FAULTS.includes(error.status)) throw new FaultError(error.status)
      throw new RefusedError(error.status, 2)
    }
  }

  /** One request's rows, a redirect on the API's own origin followed in its own turn, at most 3 times. */
  private async once(query: Query, signal: AbortSignal): Promise<Record<string, unknown>[]> {
    const target = new URL(this.api)
    target.pathname = `${this.api.pathname.replace(/\/$/, '')}/datasets/gov/rc/${query.model}`
    target.search = query.filter
    let at = target
    for (let redirects = 0; ; redirects++) {
      await this.pacer.wait(signal)
      const response = await this.fetch(at, signal)
      if (REDIRECTS.includes(response.status)) {
        await response.body?.cancel()
        const next = redirected(response.headers.get('location'), at)
        if (next === null || next.origin !== target.origin) throw new RedirectedError()
        if (redirects === MAX_REDIRECTS) throw new TooManyRedirectsError(MAX_REDIRECTS)
        at = next
        continue
      }
      if (response.status !== 200) {
        await response.body?.cancel()
        throw refusal(response)
      }
      return rowsOf(await limited(response, signal))
    }
  }

  private async fetch(target: URL, signal: AbortSignal): Promise<Response> {
    try {
      return await fetch(target, {
        headers: { 'user-agent': this.userAgent, accept: 'application/json' },
        redirect: 'manual',
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      })
    } catch (error) {
      throw unreachable(error, signal)
    }
  }
}

function redirected(location: string | null, from: URL): URL | null {
  if (location === null) return null
  try {
    return new URL(location, from)
  } catch {
    return null
  }
}

/** Why the API did not answer with rows: a bot check, or a plain refusal. */
function refusal(response: Response): ToolError {
  if (response.headers.get('cf-mitigated') === 'challenge') {
    return new ChallengedError(response.status)
  }
  return new RefusedError(response.status, 1)
}

async function limited(response: Response, signal: AbortSignal): Promise<string> {
  const chunks: Uint8Array[] = []
  let size = 0
  if (response.body === null) return ''
  try {
    for await (const chunk of response.body) {
      size += chunk.byteLength
      // Leaving the loop cancels the stream: the iterator holds its lock, so cancel() itself would throw.
      if (size > ANSWER_LIMIT) throw new TooLargeError(ANSWER_LIMIT)
      chunks.push(chunk)
    }
  } catch (error) {
    throw error instanceof TooLargeError ? error : unreachable(error, signal)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/** The caller giving up is theirs to see as it is; anything else failing the request is the API out of reach. */
function unreachable(error: unknown, signal: AbortSignal): unknown {
  if (signal.aborted) return error
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error
  return new UnreachableError(messageOf(cause))
}

/** What a JSON.parse reviver is told of the text a value was written as, on Node 22 and newer. */
type Written = { source: string }

/**
 * An id as the digits the API wrote it: the register's run to 17 digits, past the 2^53 a double holds exactly, so
 * JSON.parse's number would be another object's.
 */
function exactIds(key: string, value: unknown, written?: Written): unknown {
  if (key !== 'id' || typeof value !== 'number') return value
  return written === undefined ? String(value) : written.source
}

/** The _data an answer holds, its rows: anything else is not Spinta's answer, and no rows in its place would be. */
function rowsOf(body: string): Record<string, unknown>[] {
  let page: unknown
  try {
    page = JSON.parse(body, exactIds)
  } catch {
    throw new UnreadableError()
  }
  if (!isRecord(page) || !Array.isArray(page._data)) throw new UnreadableError()
  return page._data.map((row: unknown) => {
    if (!isRecord(row)) throw new UnreadableError()
    return row
  })
}
