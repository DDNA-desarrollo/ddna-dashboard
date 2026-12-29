# Feature: source-catalog-and-freshness

## Objective

Replace the misleading "SENAF sin fuente viva" framing with a searchable,
classified catalog of all data resources: which have an open API, which need
scraping, which are direct downloads/manual/derived, and which are legacy
categories whose data comes from other sources.

## Specs

- **S1**: "Que otras mejoras para los usuarios podriamos listar? En terminos de datos estamos actualizados? yo creo que falta"
- **S2**: "Igualmente hay datos conectados a una api o me equivoco?"
- **S3**: "los datos de pobreza creo que deberian estar dinamicos."
- **S4**: "Podriamos actualizar todo no?" — confirmed scope: "Las 15, sin excepción" (`odd/tasks/data-freshness-live-sources.md:12`).
- **S5**: "Si arranquemos por un frente nuevo"
- **S6**: "lo de senaf quedo como una herencia vieja pero no usamos datos de SENAF estrictamente. Son de otras fuentes. Estan todas las fuentes solo hay que clasificarlas y organizarlas mejor para consultarlas mas rapido si queres armamos un listado de recursos y tambien vemos a cuales es necesario scrapear o cuales tienen sus api de datos."
- **S7**: QA and production share the same Supabase; the CI/CD pipeline does not run migrations or data writes (`docs/deployment.md:132-139`). This feature is code + UI only: no SQL applied, no ETL run against production data, no execution of the legacy `load-senaf-data.mjs`.

## Tasks

- **T1** (S1-S3, S6): build `src/lib/source-catalog.ts` as a typed manifest of resources (one entry per resource, not per organization), with `categorias[]`, `acceso` (`api` | `descarga_directa` | `archivo_local` | `derivado` | `manual` | `web_scraping`), concrete URL/path, cadence, `estado` (`activa` | `heredada` | `pendiente`), `requiereScraping`, `loader` and `descripcion`. Mark `senaf`, `deis`, `consumo` and `encuestas_2024` as legacy/ad-hoc as documented, never as active SENAF sources.
- **T2** (S2, S6): add a searchable/filterable `SourceCatalogPanel` in `/fuentes` (third tab "Recursos"), with chips for API abierta, requiere scraping, descarga directa, derivado y manual; search by text, filter by acceso/categoría/estado, and direct links.
- **T3** (S1-S3): show which categories are API-connected (INDEC 22 series, CKAN, Georef, CONICET tiles), which need scraping (DGE Córdoba, Registro Civil+IDECOR, portales municipales, REDATAM), and which are manual/derived. Do not invent an API for a web portal.
- **T4** (S5-S7): gates (lint, test:run, tsc, build), PR to `main`, validate the catalog in QA; leave production promotion to the separate login-fix promote.

## Log

- **L1** (2026-12-22): Parent selected frescura de datos and opened `feature/data-freshness-senaf-consumo` from `origin/main` (`a598a96`).
- **L2** (2026-12-22, read-only audit): `/api/health` uses `max(ultima_actualizacion)` from `vw_category_freshness`, not `max(periodo)`. `senaf=NULL`, `consumo=1825`, `demografia=NULL`, `encuestas_2024=NULL`. `odd/tasks/data-freshness-live-sources.md` and `docs/FUENTES.md` document 22 live INDEC series, direct CSV/XLSX/ZIP/PDF downloads, CKAN APIs, derived indicators, and web portals without API.
- **L3** (2026-12-22, user correction, verbatim): "lo de senaf quedo como una herencia vieja pero no usamos datos de SENAF estrictamente. Son de otras fuentes. Estan todas las fuentes solo hay que clasificarlas y organizarlas mejor para consultarlas mas rapido si queres armamos un listado de recursos y tambien vemos a cuales es necesario scrapear o cuales tienen sus api de datos." Prior S1-S6 and tasks were rewritten; the WIP `src/lib/freshness.ts`, `src/lib/freshness.test.ts`, `src/components/freshness-panel.tsx` and `src/components/freshness-panel.test.tsx` (which framed SENAF as "sin fuente viva") were discarded before any commit.
- **L4** (2026-12-22, source inventory, read-only): `CategoriaIndicador` has 17 values; `fuentes_datos` has only 8 organization seeds. Live APIs in code: `apis.datos.gob.ar/series/api/series/`, CKAN nacional/CBA via `/api/external`, Georef. No HTML scrapers exist. Web portals needing scraping/manual retrieval: DGE Córdoba, Registro Civil+IDECOR, municipal portals, REDATAM. Legacy categories: `senaf` (label inherited, no active SENAF pipeline), `deis` (raw until 2022, current loaders write `salud`), `consumo` (Encuesta Consumo 2022, 3 rows), `encuestas_2024` (one-off).
- **L5** (2026-12-22, user correction, verbatim): "Lo de CONICET era el proyecto poblaciones que es basicmanete mapas interactivos donde se pueden descargar recursos https://poblaciones.org/guias-de-uso/ Aca esta la guia". Verified the guide: Poblaciones (IGEHCS-UNCPBA/CONICET + ODSA-UCA) publishes PDF guides and downloadable resources from interactive maps, not a documented public REST API. Repclassified `conicet-tiles` from `api` to `web_scraping` (`requiereScraping: true`, `url: https://poblaciones.org/guias-de-uso/`, `estado: activa` because a fragile internal tile endpoint exists in `scripts/load-vulnerabilidad-sanitaria.mjs`). API count dropped from 5 to 4; web/scraping count rose from 4 to 5. Tests updated with RED/GREEN.
- **L6** (2026-12-22): work-unit commit on `feature/data-freshness-senaf-consumo` (1339 authored changed lines across manifest, panel, tests and docs) exceeds the ~400-line review slice; choose the delivery shape (single PR with explicit notice vs chained PRs) before publishing. No PR opened yet.
- **L7** (2026-12-22, pre-PR polish): checked all 19 distinct external URLs with HEAD requests. Fixed dead/wrong links: `aprender` → `https://datos.gob.ar/dataset/aprender-2023` (200), `dge-cordoba` → `https://estadistica.cba.gov.ar/` (200), `ckan-nacional` → `.../api/3/action/package_list` (200). `ckan-cba` remains documented as `pendiente` because its host currently returns 404. Renamed the `web_scraping` badge to `Web / scraping` and made the intro explicit that `senaf` is a legacy label whose displayed data comes from other sources. RED/GREEN 15/15 on the three affected suites.
- **L8** (2026-12-22, live freshness check via MCP): after `/mcp reconnect supabase-selfhosted`, live DB is `postgres` with 40.097 rows in `public.indicadores` (flat model with `periodo integer`; there is no `datos_indicadores` table). `max(periodo)` by category: canastas/empleo/pobreza/salud 2026; anuario_educacion/educacion/inversion 2025; aprender/salud_adolescente/seguridad/encuestas_2024 2024; senaf 2023 (legacy, includes periodo 0), consumo 2022, deis 2022, demografia 2022 (Censo). Dry-run of `update-indec-indicators.mjs`: 1316 validados · 1316 ya existentes · 0 a insertar · 0 errores. No data write performed. Full suite green: 76 files / 663 tests. Single PR chosen by user but not yet opened.
