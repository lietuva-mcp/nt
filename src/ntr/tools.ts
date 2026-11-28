import { answer, sourceLine } from '#mcp/markdown'
import type { ToolAnnotations } from '#mcp/protocol'
import type { Tool } from '#mcp/server'
import { EXAMPLE_ID, idFrom } from '#ntr/args'
import { BUILDING, type Kind, LAND_PLOT } from '#ntr/kind'
import type { Register } from '#ntr/register'

/** What neither tool can be asked by, said in both descriptions so an agent does not ask a person for them. */
export const NOT_IN_THE_DATA =
  'The open data does not publish unique numbers (unikalus Nr., such as 4400-1234-5678), addresses or owners, so ' +
  'none can be looked up by any of them.'

export function readOnly(title: string): ToolAnnotations {
  return {
    title,
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true,
  }
}

/** How each answer is written, said in both descriptions. */
const MARKDOWN =
  'The answer is Markdown: a heading naming the id, then **Label:** value lines under a heading per group, ' +
  "every code in the register's own Lithuanian name for it, and the source on the last line."

type Spec<T> = { name: string; title: string; description: string; kind: Kind<T> }

/** What every tool reads with: the register, and the clock whose day an answer says it was read on. */
export type Reading = { register: Register; clock: () => Date }

function objectTool<T>(spec: Spec<T>, { register, clock }: Reading): Tool {
  return {
    name: spec.name,
    description: `${spec.description} ${MARKDOWN} ${NOT_IN_THE_DATA}`,
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description:
            `The id the open data lists the ${spec.kind.noun} under, as a string, such as ${EXAMPLE_ID}: ids run ` +
            'to 17 digits, past what a JSON number holds exactly.',
        },
      },
      required: ['id'],
    },
    annotations: readOnly(spec.title),
    async handle(args, signal) {
      const object = await register.get(spec.kind, idFrom(args), signal)
      const text = answer([...spec.kind.markdown(object), sourceLine(spec.kind.source, clock())])
      return [{ type: 'text', text }]
    },
  }
}

export function buildingTool(reading: Reading): Tool {
  return objectTool(
    {
      name: 'nt_building',
      title: "Read a building in Lithuania's Real Estate Register",
      description:
        "One building in Lithuania's Real Estate Register (Nekilnojamojo turto registras), from Registrų centras' " +
        'open data, by the id the open data lists it under: its type and purpose, structure category, municipality ' +
        'and eldership, floors, the years its construction started and was completed and of any modernisation, ' +
        'energy performance class, areas in m² (built-up, total, useful, living and more), premises formed in it, ' +
        'utilities (heating, water supply, sewage, gas, hot water, electricity, stove, bathroom, ventilation) and ' +
        'the materials of its foundation, walls, partitions, roof, ceiling, floor, finishes, windows and doors. ' +
        'A part the register does not describe is —, and a group it describes no part of (premises, utilities, ' +
        'materials) is left out.',
      kind: BUILDING,
    },
    reading,
  )
}

export function landPlotTool(reading: Reading): Tool {
  return objectTool(
    {
      name: 'nt_land_plot',
      title: "Read a land plot in Lithuania's Real Estate Register",
      description:
        "One land plot in Lithuania's Real Estate Register (Nekilnojamojo turto registras), from Registrų centras' " +
        'open data, by the id the open data lists it under: its purpose, municipality and eldership, area, and its ' +
        'land use in hectares (farming land and of it arable land, gardens, meadows and pastures; forest, roads, ' +
        'built-up land, water; other land and of it trees and shrubs, swamps, damaged and unused land), drained and ' +
        'irrigated land, and the productivity score of its farming land. A part the register does not describe is ' +
        '—; its way of use (naudojimo būdas), which the open data leaves empty, is not answered.',
      kind: LAND_PLOT,
    },
    reading,
  )
}
