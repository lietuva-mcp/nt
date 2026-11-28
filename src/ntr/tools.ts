import type { ToolAnnotations } from '#mcp/protocol'
import type { Tool } from '#mcp/server'
import { EXAMPLE_ID, idFrom } from '#ntr/args'
import { BUILDING, type Kind, LAND_PLOT } from '#ntr/kind'
import type { Register } from '#ntr/register'

/** What neither tool can be asked by, said in both descriptions so an agent does not ask a person for them. */
const NOT_IN_THE_DATA =
  'The open data does not publish unique numbers (unikalus Nr., such as 4400-1234-5678), addresses or owners, so ' +
  'none can be looked up by any of them.'

function readOnly(title: string): ToolAnnotations {
  return {
    title,
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true,
  }
}

/** An answer as JSON, a part the register leaves empty left out rather than written as null. */
function withoutNulls(_key: string, value: unknown): unknown {
  return value === null ? undefined : value
}

type Spec<T> = { name: string; title: string; description: string; kind: Kind<T> }

function objectTool<T>(spec: Spec<T>, register: Register): Tool {
  return {
    name: spec.name,
    description: `${spec.description} ${NOT_IN_THE_DATA}`,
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
      const answer = await register.get(spec.kind, idFrom(args), signal)
      return [{ type: 'text', text: JSON.stringify(answer, withoutNulls) }]
    },
  }
}

export function buildingTool(register: Register): Tool {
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
        "Values are the register's own Lithuanian names; a part the register does not describe is left out.",
      kind: BUILDING,
    },
    register,
  )
}

export function landPlotTool(register: Register): Tool {
  return objectTool(
    {
      name: 'nt_land_plot',
      title: "Read a land plot in Lithuania's Real Estate Register",
      description:
        "One land plot in Lithuania's Real Estate Register (Nekilnojamojo turto registras), from Registrų centras' " +
        'open data, by the id the open data lists it under: its purpose, municipality and eldership, area, and its ' +
        'land use in hectares (farming land and of it arable land, gardens, meadows and pastures; forest, roads, ' +
        'built-up land, water; other land and of it trees and shrubs, swamps, damaged and unused land), drained and ' +
        "irrigated land, and the productivity score of its farming land. Values are the register's own Lithuanian " +
        'names; a part the register does not describe is left out, as is its way of use (naudojimo būdas), which ' +
        'the open data leaves empty.',
      kind: LAND_PLOT,
    },
    register,
  )
}
