import type { Config } from '#config'
import { ConfigError } from '#errors/config-error'
import { McpServer } from '#mcp/server'
import { buildingsFindTool, landPlotsFindTool } from '#ntr/find-tools'
import { Register } from '#ntr/register'
import { buildingTool, landPlotTool } from '#ntr/tools'
import { Spinta } from '#site/spinta'
import { VERSION } from '#version'

const INSTRUCTIONS =
  "Lithuania's Real Estate Register (Nekilnojamojo turto registras), from Registrų centras' open data on " +
  'get.data.gov.lt: read one building with nt_building and one land plot with nt_land_plot, each by the id the ' +
  'open data lists it under. The open data holds no unique numbers, addresses or owners, so none can be looked up ' +
  'by them. The data is CC BY 4.0: name Registrų centras as its source, as every answer does.'

/** The server config describes. Both tools share one API client, so they share one pace. */
export function serverFor(config: Config): McpServer {
  const api = new Spinta(originOf(config.api), config.pace, config.userAgent)
  const reading = { register: new Register(api), clock: config.clock }
  return new McpServer({ name: 'nt', version: VERSION, instructions: INSTRUCTIONS }, [
    buildingTool(reading),
    landPlotTool(reading),
    buildingsFindTool(reading),
    landPlotsFindTool(reading),
  ])
}

/** The API as a URL, refused at start where it is no origin, where otherwise every call would be "unreachable". */
function originOf(api: string): URL {
  let url: URL | null = null
  try {
    url = new URL(api)
  } catch {
    // Said below, with the rest.
  }
  if (url === null || url.host === '') {
    throw new ConfigError(`the API must be an origin such as https://get.data.gov.lt, not "${api}"`)
  }
  return url
}
