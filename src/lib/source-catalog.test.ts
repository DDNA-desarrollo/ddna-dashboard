import { describe, expect, it } from 'vitest';
import {
  SOURCE_CATALOG,
  catalogSummary,
  filterCatalog,
  type CatalogResource,
} from './source-catalog';

function makeResource(overrides: Partial<CatalogResource> = {}): CatalogResource {
  return {
    id: 'resource-one',
    nombre: 'Recurso de salud',
    organizacion: 'Organismo Nacional',
    categorias: ['salud'],
    acceso: 'api',
    url: 'https://example.test/api',
    cadencia: 'Anual',
    estado: 'activa',
    requiereScraping: false,
    descripcion: 'Datos abiertos por jurisdicción',
    ...overrides,
  };
}

describe('SOURCE_CATALOG', () => {
  it('contains a complete, unique manifest with concrete locations', () => {
    expect(SOURCE_CATALOG.length).toBeGreaterThanOrEqual(20);
    expect(new Set(SOURCE_CATALOG.map((resource) => resource.id)).size).toBe(SOURCE_CATALOG.length);

    for (const resource of SOURCE_CATALOG) {
      expect(resource.id.trim()).not.toBe('');
      expect(resource.nombre.trim()).not.toBe('');
      expect(resource.organizacion.trim()).not.toBe('');
      expect(resource.url.trim()).not.toBe('');
      expect(resource.cadencia.trim()).not.toBe('');
      expect(resource.requiereScraping).toBe(resource.acceso === 'web_scraping');
      if (resource.acceso === 'web_scraping' && !resource.loader) {
        expect(resource.estado).toBe('pendiente');
      }
    }

    expect(new Set(SOURCE_CATALOG.map((resource) => resource.acceso))).toEqual(
      new Set(['api', 'descarga_directa', 'archivo_local', 'derivado', 'manual', 'web_scraping']),
    );
  });

  it('documents the live API connections, including all 22 INDEC series', () => {
    const indec = SOURCE_CATALOG.find((resource) => resource.id === 'indec-series');
    expect(indec).toMatchObject({
      acceso: 'api',
      estado: 'activa',
      url: 'https://apis.datos.gob.ar/series/api/series/',
      requiereScraping: false,
    });
    expect(indec?.categorias).toEqual(expect.arrayContaining(['canastas', 'empleo', 'pobreza', 'salud']));
    expect(indec?.descripcion).toContain('22');

    expect(SOURCE_CATALOG.filter((resource) => resource.acceso === 'api').map((resource) => resource.id)).toEqual(
      expect.arrayContaining(['indec-series', 'ckan-nacional', 'georef']),
    );
    expect(SOURCE_CATALOG.find((resource) => resource.id === 'ckan-cba')?.estado).toBe('pendiente');
    expect(SOURCE_CATALOG.find((resource) => resource.id === 'aprender')?.url).toBe(
      'https://datos.gob.ar/dataset/aprender-2023',
    );
    expect(SOURCE_CATALOG.find((resource) => resource.id === 'dge-cordoba')?.url).toBe(
      'https://estadistica.cba.gov.ar/',
    );
    const poblaciones = SOURCE_CATALOG.find((resource) => resource.id === 'conicet-tiles');
    expect(poblaciones?.acceso).toBe('web_scraping');
    expect(poblaciones?.requiereScraping).toBe(true);
    expect(poblaciones?.url).toBe('https://poblaciones.org/guias-de-uso/');
    expect(poblaciones?.descripcion).toMatch(/mapas interactivos|guias de uso|poblaciones/i);
  });

  it('marks every web-only resource as pending scraping work', () => {
    const webResources = SOURCE_CATALOG.filter((resource) => resource.acceso === 'web_scraping');
    expect(webResources.map((resource) => resource.id)).toEqual(
      expect.arrayContaining([
        'dge-cordoba',
        'registro-civil-idecor',
        'portales-municipales-salud',
        'redatam',
      ]),
    );
    for (const resource of webResources) {
      expect(resource.requiereScraping).toBe(true);
      if (!resource.loader) expect(resource.estado).toBe('pendiente');
    }
    for (const id of ['dge-cordoba', 'registro-civil-idecor', 'portales-municipales-salud', 'redatam']) {
      expect(webResources.find((resource) => resource.id === id)?.estado).toBe('pendiente');
    }
  });

  it('keeps SENAF and other legacy labels out of active sources', () => {
    const senafEntries = SOURCE_CATALOG.filter((resource) => resource.id === 'senaf');
    expect(senafEntries).toHaveLength(1);
    expect(senafEntries[0]).toMatchObject({
      acceso: 'archivo_local',
      estado: 'heredada',
      loader: 'scripts/load-senaf-data.mjs',
      categorias: ['senaf'],
      requiereScraping: false,
    });
    expect(senafEntries[0]?.descripcion).toMatch(/Wayback/i);
    expect(senafEntries[0]?.descripcion).toMatch(/no es una fuente activa/i);

    for (const resource of SOURCE_CATALOG.filter((entry) => entry.estado === 'activa')) {
      const searchable = `${resource.nombre} ${resource.organizacion} ${resource.descripcion ?? ''}`;
      expect(searchable).not.toMatch(/SENAF/i);
    }

    for (const id of ['deis', 'consumo', 'encuestas_2024']) {
      expect(SOURCE_CATALOG.find((resource) => resource.id === id)?.estado).toBe('heredada');
    }
  });
});

describe('filterCatalog', () => {
  const resources = [
    makeResource(),
    makeResource({
      id: 'resource-two',
      nombre: 'Censo de población',
      organizacion: 'INDEC',
      categorias: ['demografia', 'educacion'],
      acceso: 'descarga_directa',
      url: 'https://example.test/censo.zip',
      descripcion: 'Descarga censal',
    }),
    makeResource({
      id: 'resource-three',
      nombre: 'Portal provincial',
      organizacion: 'Dirección General de Estadística',
      categorias: ['salud'],
      acceso: 'web_scraping',
      estado: 'pendiente',
      requiereScraping: true,
      descripcion: 'Requiere navegación web',
    }),
  ];

  it('searches case and accent-insensitively across resource metadata', () => {
    expect(filterCatalog(resources, { q: 'DEMOGRAFIA' }).map((resource) => resource.id)).toEqual([
      'resource-two',
    ]);
    expect(filterCatalog(resources, { q: 'direccion general' }).map((resource) => resource.id)).toEqual([
      'resource-three',
    ]);
    expect(filterCatalog(resources, { q: 'jurisdiccion' }).map((resource) => resource.id)).toEqual([
      'resource-one',
    ]);
  });

  it('combines access, category and state filters without mutating the input', () => {
    const snapshot = structuredClone(resources);
    expect(
      filterCatalog(resources, {
        acceso: 'api',
        categoria: 'salud',
        estado: 'activa',
      }).map((resource) => resource.id),
    ).toEqual(['resource-one']);
    expect(filterCatalog(resources, { categoria: 'educacion' }).map((resource) => resource.id)).toEqual([
      'resource-two',
    ]);
    expect(filterCatalog(resources, { estado: 'pendiente' }).map((resource) => resource.id)).toEqual([
      'resource-three',
    ]);
    expect(resources).toEqual(snapshot);
  });

  it('returns no resources when any criterion excludes every entry', () => {
    expect(filterCatalog(resources, { q: 'censo', acceso: 'api' })).toEqual([]);
  });
});

describe('catalogSummary', () => {
  it('counts every access method, including zero-count methods', () => {
    expect(
      catalogSummary([
        makeResource(),
        makeResource({ id: 'api-two' }),
        makeResource({ id: 'manual-one', acceso: 'manual' }),
      ]),
    ).toEqual({
      api: 2,
      descarga_directa: 0,
      archivo_local: 0,
      derivado: 0,
      manual: 1,
      web_scraping: 0,
    });
  });
});
