import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'
import { FakeSite, html, json, redirect } from '#test/fake-site'

/** Answers saved from get.data.gov.lt on 2026-11-28, trimmed to the rows these objects name. */
const FIXTURES = new URL('../../fixtures/', import.meta.url)

/** The models whose rows are asked for one at a time, by their id. */
const BY_ID = ['ntr/ntr_pastatai/NtrPastatas', 'ntr/ntr_zemes_sklypai/NtrZemesSklypas']

const NONE = '{"_data":[]}'

/** The finds saved from the API, by the query each answers (model?filter, decoded), to the file holding its answer. */
const FINDS: Record<string, string> = JSON.parse(fixture('finds/index.json') ?? '{}')

/** A fixture's text as saved, so an id past what a double holds keeps every digit. */
function fixture(path: string): string | null {
  try {
    return readFileSync(new URL(path, FIXTURES), 'utf8')
  } catch {
    return null
  }
}

/**
 * data.gov.lt's API on 127.0.0.1: the saved rows of each model for the filter asked, every query recorded, and
 * knobs for the ways the real one fails.
 */
export class FakeRegister {
  /** Each query as model?filter, its escapes decoded. */
  readonly seen: string[] = []
  /** When each request arrived, by performance.now(). */
  readonly arrived: number[] = []
  /** Rows planted in place of the saved ones, by model/id. */
  readonly planted = new Map<string, string>()
  /** Finds' answers planted in place of the saved ones, by model?filter. */
  readonly plantedFinds = new Map<string, string>()
  /** The status every request is answered with instead of rows, when not 0. */
  refusing = 0
  /** How many requests in a row are answered fault before rows are, as the real API does now and then. */
  failing = 0
  fault = 500
  /** The status answered once failing runs out, instead of rows, when not 0. */
  thenRefusing = 0
  /** The status every classifier read is answered with, when not 0, the objects' rows answered still. */
  refusingClassifiers = 0
  /** A body answered to every request in place of rows: an outage page, or an API that changed its shape. */
  answering: string | null = null
  /** A bot check answered to every request. */
  challenging = false
  /** Where requests are redirected to, when set, while redirects lasts. */
  redirecting: string | null = null
  redirects = Number.POSITIVE_INFINITY
  /** While set, every request is held until it settles: an API that hangs. */
  holding: Promise<void> | null = null
  /** While set, every classifier read is held until it settles, the objects' rows answered still. */
  holdingClassifiers: Promise<void> | null = null
  /** Once a held request is dropped by the server. */
  dropped: Promise<void>
  private drop: () => void = () => undefined
  private site: FakeSite | null = null

  private constructor() {
    this.dropped = new Promise((resolve) => {
      this.drop = resolve
    })
  }

  static async start(): Promise<FakeRegister> {
    const register = new FakeRegister()
    register.site = await FakeSite.start((request, response) => register.serve(request, response))
    return register
  }

  get origin(): string {
    return this.site?.origin ?? ''
  }

  get agents(): string[] {
    return this.site?.agents ?? []
  }

  /** How many queries held fragment, decoded. */
  asked(fragment: string): number {
    return this.seen.filter((q) => q.includes(fragment)).length
  }

  /** Once a request has arrived; past two seconds without one, the test fails rather than hangs. */
  firstRequest(): Promise<void> {
    return this.reached('')
  }

  /** Once a query holding fragment has arrived; past two seconds without one, the test fails rather than hangs. */
  async reached(fragment: string): Promise<void> {
    const until = performance.now() + 2_000
    while (this.asked(fragment) === 0) {
      if (performance.now() > until) assert.fail(`the register was never asked ${fragment}`)
      await sleep(5)
    }
  }

  close(): Promise<void> {
    return this.site?.close() ?? Promise.resolve()
  }

  private serve(request: IncomingMessage, response: ServerResponse): void {
    const target = request.url ?? '/'
    const at = target.indexOf('?')
    const raw = at < 0 ? '' : target.slice(at + 1)
    const model = (at < 0 ? target : target.slice(0, at)).replace(/^\/datasets\/gov\/rc\//, '')
    const query = decodeURIComponent(raw)
    this.seen.push(`${model}?${query}`)
    this.arrived.push(performance.now())
    const holding = BY_ID.includes(model) ? this.holding : (this.holding ?? this.holdingClassifiers)
    if (holding === null) {
      this.answer(response, model, query)
      return
    }
    response.on('close', () => {
      if (!response.writableEnded) this.drop()
    })
    void holding.then(() => {
      if (!response.destroyed) this.answer(response, model, query)
    })
  }

  private answer(response: ServerResponse, model: string, query: string): void {
    if (this.redirecting !== null && this.redirects-- > 0) redirect(response, this.redirecting)
    else if (this.challenging) {
      response.writeHead(403, { 'content-type': 'text/html', 'cf-mitigated': 'challenge' })
      response.end('<html><head><title>Just a moment...</title></head></html>')
    } else if (this.refusing !== 0) html(response, '', this.refusing)
    // Counted down only once past a refusal, so a fault's count is the faults answered.
    else if (this.failing-- > 0) html(response, '', this.fault)
    else if (this.thenRefusing !== 0) html(response, '', this.thenRefusing)
    else if (this.refusingClassifiers !== 0 && !BY_ID.includes(model)) {
      html(response, '', this.refusingClassifiers)
    } else if (this.answering !== null) json(response, this.answering)
    else this.rows(response, model, query)
  }

  private rows(response: ServerResponse, model: string, query: string): void {
    if (!BY_ID.includes(model)) {
      const saved = fixture(`${model}.json`)
      if (saved === null) html(response, '', 404)
      else json(response, saved)
      return
    }
    const id = /^id=(\d+)&/.exec(query)?.[1]
    if (id === undefined) {
      this.find(response, `${model}?${query}`)
      return
    }
    const key = `${model}/${id}`
    json(response, this.planted.get(key) ?? fixture(`${key}.json`) ?? NONE)
  }

  /** A find's saved answer; one never saved is a 404, so a test sending other filters than were saved fails. */
  private find(response: ServerResponse, query: string): void {
    const saved = FINDS[query]
    const body =
      this.plantedFinds.get(query) ?? (saved === undefined ? null : fixture(`finds/${saved}.json`))
    if (body === null) html(response, '', 404)
    else json(response, body)
  }
}

/** A saved object's answer with its fields changed, to plant under another id. */
export function changed(path: string, fields: Record<string, unknown>): string {
  let text = fixture(path) ?? assert.fail(`no fixture ${path}`)
  for (const [name, value] of Object.entries(fields)) {
    text = text.replace(new RegExp(`"${name}": [^,\\n]*`), `"${name}": ${JSON.stringify(value)}`)
  }
  return text
}
