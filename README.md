# nt-mcp

[![ci](https://github.com/lietuva-mcp/nt/actions/workflows/ci.yml/badge.svg)](https://github.com/lietuva-mcp/nt/actions/workflows/ci.yml)

Lithuania's Real Estate Register (Nekilnojamojo turto registras) for Claude and any MCP client. Ask "how many
single-family houses of energy class A++ were finished in Kauno rajono sav. in 2024?", then "what are the walls of
the first one?", and it reads Registrų centras' open data on get.data.gov.lt.

Zero dependencies: Node's own `fetch`, and nothing else.

**Lietuviškai:** Nekilnojamojo turto registro atviri duomenys: pastato paskirtis, aukštai, statybos ir atnaujinimo metai, energinė klasė ir plotai, žemės sklypo paskirtis, plotas ir naudmenos. Galima ir suskaičiuoti, kiek jų yra savivaldybėje ar seniūnijoje. Kaip įsidiegti: [lietuva.dev/lt/mcp/nt](https://lietuva.dev/lt/mcp/nt).

---

## What it can do

| Tool | What it answers |
| --- | --- |
| `nt_building` | One building by its id: type and purpose, structure category, municipality and eldership, floors, the years its construction started and was completed and of any modernisation, energy performance class, areas in m², premises formed in it, utilities (heating, water supply, sewage, gas, hot water, electricity, stove, bathroom, ventilation) and the materials of its foundation, walls, partitions, roof, ceiling, floor, finishes, windows and doors. |
| `nt_land_plot` | One land plot by its id: purpose, municipality and eldership, area, land use in hectares (farming land and of it arable land, gardens, meadows; forest, roads, built-up land, water; other land and of it trees, swamps, damaged and unused land), drained and irrigated land, and the productivity score of its farming land. |
| `nt_buildings_find` | Buildings in one municipality, optionally in one eldership, of one type and purpose, completed within a range of years, of one energy class, of a number of floors: how many match, an exact count, and a table of the first 10 (up to 50) with their id, type, purpose, year completed, energy class, floors and areas. |
| `nt_land_plots_find` | Land plots in one municipality, optionally in one eldership, of one purpose, within a range of area: how many match, an exact count, and a table of the first 10 (up to 50) with their id, purpose, area, farming land, forest, built-up land and productivity score. |

The answer is Markdown. A building or plot: a heading naming the id, `**Label:** value` lines under a heading per
group (areas, premises, utilities, materials; a plot's land use), and the source on the last line. A find: a heading
saying how many match and how many are shown, a table of them, and the source; nothing found is one sentence. A
find's count is exact, counted by the API with the same filters; its rows are a sample in the API's own order, not
the newest, largest or most relevant. Values are the register's own
Lithuanian names, every code decoded by the register's classifiers: walls `19` is `Blokeliai`, energy class `1` is
`A++`. A part the register does not describe is `—`; a building's group it describes no part of is left out.

**The id is the open data's own.** The open data lists each building and plot under an id of its own, 11 to 17
digits, that no document carries. It does not publish unique numbers (unikalus Nr., such as `4400-1234-5678`),
addresses or owners, and the address register's open data does not link an address to a building or plot either
way. So a building cannot be looked up here by the number on its documents or by its address: asked for a unique
number, the tools say so. The finds are the way in: by municipality and what the register holds about a building or
plot, and then its id.

What it does not do: name owners (they are not in the open data), read premises or engineering structures, or log
in to anything. A plot's way of use (naudojimo būdas) is declared in the data but empty in every row, so it is not
answered.

---

## Install it

You need Node.js 22 or newer (`node --version`; get it from [nodejs.org](https://nodejs.org)).

**Claude Code**

```sh
claude mcp add nt -- npx -y @lietuva-mcp/nt
```

**Claude Desktop**: Settings → Developer → Edit Config, and add:

```json
{
  "mcpServers": {
    "nt": { "command": "npx", "args": ["-y", "@lietuva-mcp/nt"] }
  }
}
```

Any other MCP client: run `npx -y @lietuva-mcp/nt` as a stdio server.

---

## How it treats the API

- **It says who it is.** Every request carries `lietuva-mcp-nt/<version> (+https://github.com/lietuva-mcp/nt)` as
  its user agent.
- **It is paced.** At most one request every 250 ms, the first at once, as
  [lietuva-mcp/jar](https://github.com/lietuva-mcp/jar) found the same API needs. A call whose turn is more than
  five seconds off is refused, not queued. A building or plot is one request, a find two (its count, then its first
  rows, the rows not asked for where none match); the first call also reads the classifiers, six more. A find never
  pages through a table.
- **It takes no for an answer.** The API fails a request with 500, 502 or 504 now and then by itself, so that one
  request is sent once more, in its turn, and no more. A refusal (403, 429, 503, a bot check, anything else) is
  reported and never retried. A redirect is followed only on get.data.gov.lt itself, at most 3 times.
- **It keeps almost nothing.** The register's classifiers (attribute values, object types, purposes,
  municipalities, elderships) are read once per process; every building and plot is asked for afresh.

Hosting it for other people? Set `LIETUVA_MCP_OPERATOR` to your name, such as `example.com`, and the user agent says
`operated by example.com`, so the API knows whose many requests come from your address.

---

## The data

The register is Registrų centras' open data, published on [get.data.gov.lt](https://get.data.gov.lt) under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), as its pages on data.gov.lt say: the buildings
([1812](https://data.gov.lt/datasets/1812/)), the land plots ([1811](https://data.gov.lt/datasets/1811/)) and the
classifiers they are named by ([1895](https://data.gov.lt/datasets/1895/), [1896](https://data.gov.lt/datasets/1896/),
[1897](https://data.gov.lt/datasets/1897/)). Every answer carries its attribution on its last line, such as
`_Source: Registrų centras, Nekilnojamojo turto registras (get.data.gov.lt datasets/gov/rc/ntr/ntr_pastatai, named by
its classifiers and the Adresų registras), CC BY 4.0, read 2026-11-28._`. Pass it on with what you use.

---

## Develop

```sh
pnpm install
pnpm test        # node --test, against a fake of the API on 127.0.0.1, serving answers saved from it in fixtures/
pnpm typecheck
pnpm lint
pnpm build       # dist/main.js, the published bundle
```

Contributing needs Node 24, which runs the TypeScript sources directly.

Not affiliated with Registrų centras.

## License

The code is MIT. The data it reads is CC BY 4.0, Registrų centras'.
