import type { CategoriaIndicador } from '@/lib/supabase';

export type CatalogAcceso =
  | 'api'
  | 'descarga_directa'
  | 'archivo_local'
  | 'derivado'
  | 'manual'
  | 'web_scraping';

export type CatalogEstado = 'activa' | 'heredada' | 'pendiente';

export interface CatalogResource {
  id: string;
  nombre: string;
  organizacion: string;
  categorias: CategoriaIndicador[];
  acceso: CatalogAcceso;
  url: string;
  cadencia: string;
  estado: CatalogEstado;
  requiereScraping: boolean;
  loader?: string;
  descripcion?: string;
}

export interface CatalogFilters {
  q?: string;
  acceso?: CatalogAcceso;
  categoria?: CategoriaIndicador;
  estado?: CatalogEstado;
}

export type CatalogSummary = Record<CatalogAcceso, number>;

export const SOURCE_CATALOG: CatalogResource[] = [
  {
    id: 'indec-series',
    nombre: 'INDEC — API Series de Tiempo',
    organizacion: 'INDEC / datos.gob.ar',
    categorias: ['canastas', 'empleo', 'pobreza', 'salud'],
    acceso: 'api',
    url: 'https://apis.datos.gob.ar/series/api/series/',
    cadencia: 'Mensual, trimestral o semestral según la serie',
    estado: 'activa',
    requiereScraping: false,
    loader: 'scripts/update-indec-indicators.mjs',
    descripcion:
      'API abierta con 22 series conectadas: 5 de canastas, 8 de empleo, 2 de pobreza y 7 de salud.',
  },
  {
    id: 'ckan-nacional',
    nombre: 'Catálogo CKAN Nacional',
    organizacion: 'datos.gob.ar',
    categorias: [
      'educacion',
      'anuario_educacion',
      'aprender',
      'salud',
      'pobreza',
      'empleo',
      'canastas',
    ],
    acceso: 'api',
    url: 'https://datos.gob.ar/api/3/action/',
    cadencia: 'Según cada dataset',
    estado: 'activa',
    requiereScraping: false,
    descripcion:
      'API JSON para descubrir datasets y consultar metadatos; la descarga de cada recurso depende de su formato y destino.',
  },
  {
    id: 'ckan-cba',
    nombre: 'Catálogo CKAN Gestión Abierta Córdoba',
    organizacion: 'Provincia de Córdoba',
    categorias: ['salud', 'educacion', 'seguridad', 'inversion', 'demografia'],
    acceso: 'api',
    url: 'https://datosgestionabierta.cba.gov.ar/api/3/action/',
    cadencia: 'Según cada dataset',
    estado: 'activa',
    requiereScraping: false,
    descripcion:
      'API JSON operativa para listar datasets provinciales y obtener los enlaces de sus recursos.',
  },
  {
    id: 'georef',
    nombre: 'Georef — departamentos y nombres geográficos',
    organizacion: 'APIs Argentina / datos.gob.ar',
    categorias: ['demografia', 'salud'],
    acceso: 'api',
    url: 'https://apis.datos.gob.ar/georef/api/departamentos',
    cadencia: 'Según actualización del servicio',
    estado: 'activa',
    requiereScraping: false,
    loader: 'scripts/load-vulnerabilidad-sanitaria.mjs',
    descripcion:
      'API abierta usada para resolver los nombres oficiales de los departamentos de Córdoba en el join geoespacial.',
  },
  {
    id: 'conicet-tiles',
    nombre: 'Poblaciones — mapas interactivos y descarga de recursos',
    organizacion: 'CONICET / IGEHCS-UNCPBA / ODSA-UCA',
    categorias: ['salud'],
    acceso: 'web_scraping',
    url: 'https://poblaciones.org/guias-de-uso/',
    cadencia: 'Edición 2022-2025',
    estado: 'activa',
    requiereScraping: true,
    loader: 'scripts/load-vulnerabilidad-sanitaria.mjs',
    descripcion:
      'Plataforma de mapas interactivos (Poblaciones) con guías PDF y recursos descargables; no expone una API pública documentada. El loader actual consulta un endpoint interno de tiles por radio censal, camino frágil que requiere seguimiento o descarga asistida.',
  },
  {
    id: 'censo-2022',
    nombre: 'Censo 2022 — base REDATAM de Córdoba',
    organizacion: 'INDEC',
    categorias: ['demografia', 'educacion', 'pobreza'],
    acceso: 'descarga_directa',
    url: 'https://infra.datos.gob.ar/catalog/indec/dataset/48/distribution/48.4/download/14-cordoba-2022.zip',
    cadencia: 'Decenal',
    estado: 'activa',
    requiereScraping: false,
    loader: 'scripts/load-censo-2022.mjs',
    descripcion:
      'ZIP público con el CSV de personas por radio censal; el loader procesa edad, sexo y agregados departamentales.',
  },
  {
    id: 'deis-nacimientos',
    nombre: 'DEIS — nacidos vivos por jurisdicción',
    organizacion: 'Ministerio de Salud de la Nación',
    categorias: ['salud'],
    acceso: 'descarga_directa',
    url: 'https://www.argentina.gob.ar/sites/default/files/2021/03/datos_sobre_nacidos_vivos_2024.csv',
    cadencia: 'Anual',
    estado: 'activa',
    requiereScraping: false,
    loader: 'scripts/load-nacimientos.mjs',
    descripcion:
      'CSV públicos de 2005-2022, 2023 y 2024, agregados por jurisdicción, sexo y edad de la madre.',
  },
  {
    id: 'deis-defunciones-2024',
    nombre: 'DEIS — microdatos de defunciones 2024',
    organizacion: 'Ministerio de Salud de la Nación',
    categorias: ['salud'],
    acceso: 'descarga_directa',
    url: 'https://datos.salud.gob.ar/dataset/27c588e8-43d0-411a-a40c-7ecc563c2c9f/resource/28e2aef4-c536-43bc-a098-0bdfb9d7933c/download/defuncion2024.csv',
    cadencia: 'Anual',
    estado: 'activa',
    requiereScraping: false,
    loader: 'scripts/load-salud-2024.mjs',
    descripcion:
      'CSV de defunciones por jurisdicción usado para totales, sexo, grupos de edad y causas CIE-10.',
  },
  {
    id: 'cnv-vacunacion',
    nombre: 'Calendario Nacional de Vacunación — coberturas',
    organizacion: 'Ministerio de Salud de la Nación',
    categorias: ['salud'],
    acceso: 'descarga_directa',
    url: 'https://www.argentina.gob.ar/sites/default/files/2019/05/nacion_-_cnv_2025_-_publicacion_final_02_09_2026.pdf',
    cadencia: 'Anual',
    estado: 'activa',
    requiereScraping: false,
    loader: 'scripts/load-cnv-vacunacion.mjs',
    descripcion:
      'PDFs públicos de 2024 y 2025 con población objetivo, dosis y cobertura por vacuna y jurisdicción; no hay API.',
  },
  {
    id: 'anuario-educacion-2025',
    nombre: 'Anuario Estadístico Educativo 2025',
    organizacion: 'Ministerio de Educación de Córdoba',
    categorias: ['anuario_educacion'],
    acceso: 'descarga_directa',
    url: 'https://www.cba.gov.ar/wp-content/uploads/2026/04/Estadisticas-educativas-Anuario-2025.pdf',
    cadencia: 'Anual',
    estado: 'activa',
    requiereScraping: false,
    loader: 'scripts/load-anuario-educacion-2025.mjs',
    descripcion:
      'PDF oficial con cuadros por departamento sobre unidades educativas, alumnos, docentes, repitencia y sobreedad.',
  },
  {
    id: 'presupuesto-2025',
    nombre: 'Ejecución presupuestaria — Gastos Administración Central 2025',
    organizacion: 'Provincia de Córdoba',
    categorias: ['inversion'],
    acceso: 'descarga_directa',
    url: 'https://datosgestionabierta.cba.gov.ar/dataset/presupuesto',
    cadencia: 'Anual con cortes de ejecución',
    estado: 'activa',
    requiereScraping: false,
    loader: 'scripts/load-budget-2025.mjs',
    descripcion:
      'XLSX de ejecución presupuestaria descargado del catálogo provincial; el loader consume la copia en scripts/data y aplica ponderadores NNyA.',
  },
  {
    id: 'pisa-2025',
    nombre: 'PISA 2025 — Argentina y Córdoba',
    organizacion: 'OCDE',
    categorias: ['educacion'],
    acceso: 'archivo_local',
    url: 'scripts/data/pisa-2025-argentina.json',
    cadencia: 'Edición 2025',
    estado: 'activa',
    requiereScraping: false,
    loader: 'scripts/load-pisa-2025.mjs',
    descripcion:
      'Dataset JSON local, curado desde los informes PISA, con resultados nacionales, Córdoba y promedio OCDE.',
  },
  {
    id: 'deis',
    nombre: 'Categoría DEIS histórica y valores manuales',
    organizacion: 'DEIS / Ministerio de Salud de la Nación',
    categorias: ['deis'],
    acceso: 'archivo_local',
    url: 'scripts/load-deis-2024.mjs',
    cadencia: 'Histórica; valores manuales 2024 en salud',
    estado: 'heredada',
    requiereScraping: false,
    loader: 'scripts/load-deis-2024.mjs',
    descripcion:
      'La etiqueta deis conserva datos raw hasta 2022. TMNEO, TMPOS y RMM 2024 están escritos como datos locales en el loader, pero las cargas actuales se clasifican en salud.',
  },
  {
    id: 'vacunacion-historica',
    nombre: 'Cobertura vacunal histórica compilada',
    organizacion: 'Ministerio de Salud / compilación DDNA',
    categorias: ['salud'],
    acceso: 'archivo_local',
    url: 'scripts/load-vaccination-data.mjs',
    cadencia: 'Serie histórica',
    estado: 'activa',
    requiereScraping: false,
    loader: 'scripts/load-vaccination-data.mjs',
    descripcion:
      'Serie histórica escrita en el loader a partir de informes del SAP y del Ministerio de Salud; no es una conexión automática.',
  },
  {
    id: 'encuestas_2024',
    nombre: 'Encuestas propias DDNA 2024',
    organizacion: 'Defensoría del Pueblo de Córdoba',
    categorias: ['encuestas_2024'],
    acceso: 'archivo_local',
    url: '/repositorio',
    cadencia: 'Carga única (2024)',
    estado: 'heredada',
    requiereScraping: false,
    descripcion:
      'Archivos XLSX y DOCX de encuestas a adultos y jóvenes; categoría ad-hoc de una sola edición, sin loader recurrente.',
  },
  {
    id: 'consumo',
    nombre: 'Encuesta de consumos 2022',
    organizacion: 'DDNA — repositorio documental',
    categorias: ['consumo'],
    acceso: 'archivo_local',
    url: '/repositorio',
    cadencia: 'Carga única (2022)',
    estado: 'heredada',
    requiereScraping: false,
    descripcion:
      'Etiqueta histórica con tres indicadores del estudio de consumos 2022; no representa un feed de actualización activo.',
  },
  {
    id: 'fecundidad-edad',
    nombre: 'Tasa de fecundidad por edad de la madre',
    organizacion: 'DDNA a partir de DEIS e INDEC',
    categorias: ['salud', 'salud_adolescente'],
    acceso: 'derivado',
    url: 'scripts/load-fecundidad.mjs',
    cadencia: 'Anual',
    estado: 'activa',
    requiereScraping: false,
    loader: 'scripts/load-fecundidad.mjs',
    descripcion:
      'Indicador calculado como nacimientos por grupo de edad sobre población censal del grupo, multiplicado por 1.000.',
  },
  {
    id: 'vulnerabilidad-sanitaria',
    nombre: 'Vulnerabilidad sanitaria agregada por departamento',
    organizacion: 'DDNA a partir de CONICET, INDEC y Georef',
    categorias: ['salud'],
    acceso: 'derivado',
    url: 'https://poblaciones.org/@319801',
    cadencia: 'Edición 2022-2025',
    estado: 'activa',
    requiereScraping: false,
    loader: 'scripts/load-vulnerabilidad-sanitaria.mjs',
    descripcion:
      'Join geoespacial de tiles por radio, polígonos censales y departamentos; produce promedio, mediana y cantidad de radios.',
  },
  {
    id: 'presupuesto-2026-estimado',
    nombre: 'Presupuesto 2026 estimado',
    organizacion: 'DDNA a partir de la Provincia de Córdoba',
    categorias: ['inversion'],
    acceso: 'derivado',
    url: 'scripts/load-budget-2026-estimate.mjs',
    cadencia: 'Estimación anual',
    estado: 'activa',
    requiereScraping: false,
    loader: 'scripts/load-budget-2026-estimate.mjs',
    descripcion:
      'Estimación basada en la Ley 11.088 y proporciones históricas 2024-2025; debe reemplazarse por ejecución real cuando esté disponible.',
  },
  {
    id: 'defunciones-nacional',
    nombre: 'Defunciones — agregado nacional construido',
    organizacion: 'DDNA a partir de DEIS',
    categorias: ['salud'],
    acceso: 'derivado',
    url: 'scripts/load-salud-2024.mjs',
    cadencia: 'Anual',
    estado: 'activa',
    requiereScraping: false,
    loader: 'scripts/load-salud-2024.mjs',
    descripcion:
      'El CSV no incluye una fila Nacional: el total se construye sumando sus jurisdicciones y se valida contra el histórico oficial.',
  },
  {
    id: 'aprender',
    nombre: 'Evaluaciones Aprender',
    organizacion: 'Ministerio de Educación de la Nación',
    categorias: ['aprender', 'educacion'],
    acceso: 'manual',
    url: 'https://datos.gob.ar/dataset/educacion-aprender-2023',
    cadencia: 'Periódica',
    estado: 'activa',
    requiereScraping: false,
    descripcion:
      'CKAN expone los metadatos, pero los CSV se alojan en SharePoint con autenticación; la obtención y carga requieren gestión manual.',
  },
  {
    id: 'ministerio-publico-cba',
    nombre: 'Denuncias y delitos — series históricas',
    organizacion: 'Ministerio Público Fiscal de Córdoba',
    categorias: ['seguridad'],
    acceso: 'manual',
    url: 'https://mpcba.gob.ar/',
    cadencia: 'Anual',
    estado: 'activa',
    requiereScraping: false,
    descripcion:
      'Series de denuncias y delitos obtenidas mediante descarga o gestión manual; no hay un loader automático documentado.',
  },
  {
    id: 'uca-odsa',
    nombre: 'EDSA y Barómetro de la Deuda Social de la Infancia',
    organizacion: 'UCA — Observatorio de la Deuda Social Argentina',
    categorias: ['pobreza'],
    acceso: 'manual',
    url: 'https://repositorio.uca.edu.ar/bitstream/123456789/21190/4/infancia-argentina-avances.pdf',
    cadencia: 'Anual',
    estado: 'activa',
    requiereScraping: false,
    descripcion:
      'Informes y microdatos de pobreza multidimensional incorporados mediante cargas puntuales; no hay API conectada.',
  },
  {
    id: 'repositorio-ddna',
    nombre: 'Repositorio documental DDNA',
    organizacion: 'Defensoría del Pueblo de Córdoba',
    categorias: [],
    acceso: 'manual',
    url: '/repositorio',
    cadencia: 'Según carga documental',
    estado: 'activa',
    requiereScraping: false,
    descripcion:
      'Documentos propios de encuestas, inversión, consumos, protección, medios e informes, administrados desde el repositorio interno.',
  },
  {
    id: 'encuestas-propias',
    nombre: 'Encuestas propias — instrumentos y resultados',
    organizacion: 'Defensoría del Pueblo de Córdoba',
    categorias: [],
    acceso: 'manual',
    url: '/repositorio',
    cadencia: 'Según cada proyecto',
    estado: 'activa',
    requiereScraping: false,
    descripcion:
      'Instrumentos, archivos de respuestas y resultados producidos por la Defensoría; su disponibilidad depende de cada relevamiento.',
  },
  {
    id: 'dge-cordoba',
    nombre: 'DGE Córdoba — Hechos Vitales y fichas departamentales',
    organizacion: 'Dirección General de Estadística y Censos de Córdoba',
    categorias: ['salud', 'demografia'],
    acceso: 'web_scraping',
    url: 'https://datosestadistica.cba.gov.ar/dataset/?organization=poblacion-datos-para-cordoba',
    cadencia: 'Anual',
    estado: 'pendiente',
    requiereScraping: true,
    descripcion:
      'La API CKAN está deshabilitada y el acceso es por portal web o ArcGIS. No existe un scraper implementado ni una API disponible.',
  },
  {
    id: 'registro-civil-idecor',
    nombre: 'Nacimientos, defunciones y matrimonios por localidad',
    organizacion: 'Registro Civil de Córdoba + IDECOR',
    categorias: ['demografia', 'salud'],
    acceso: 'web_scraping',
    url: 'https://www.idecor.gob.ar/registro-civil-suma-datos-en-los-mapas-de-nacimientos-defunciones-y-matrimonios/',
    cadencia: 'Publicaciones 2020-2023',
    estado: 'pendiente',
    requiereScraping: true,
    descripcion:
      'Visores y mapas web con desagregación local; requieren extracción web o un tabulado institucional, no una API inventada.',
  },
  {
    id: 'portales-municipales-salud',
    nombre: 'Portales municipales y de servicios hospitalarios',
    organizacion: 'Municipios y Ministerio de Salud de Córdoba',
    categorias: ['salud', 'demografia', 'educacion', 'inversion'],
    acceso: 'web_scraping',
    url: 'https://gobiernoabierto.cordoba.gob.ar/',
    cadencia: 'Variable según cada portal',
    estado: 'pendiente',
    requiereScraping: true,
    descripcion:
      'Portales municipales, Gobierno Abierto de Córdoba y páginas de hospitales o secretarías de salud publican datos web sin una API usable; incluye los portales documentados para Deán Funes.',
  },
  {
    id: 'redatam',
    nombre: 'REDATAM Censo 2022 — consulta por localidad',
    organizacion: 'INDEC',
    categorias: ['demografia', 'pobreza'],
    acceso: 'web_scraping',
    url: 'https://redatam.indec.gob.ar/',
    cadencia: 'Censo 2022',
    estado: 'pendiente',
    requiereScraping: true,
    descripcion:
      'La consulta interactiva permite seleccionar localidad; la descarga REDATAM por radio no trae esa equivalencia y no hay un scraper implementado.',
  },
  {
    id: 'senaf',
    nombre: 'Etiqueta heredada senaf',
    organizacion: 'DDNA — categoría histórica',
    categorias: ['senaf'],
    acceso: 'archivo_local',
    url: 'scripts/load-senaf-data.mjs',
    cadencia: 'Histórica (snapshots 2023)',
    estado: 'heredada',
    requiereScraping: false,
    loader: 'scripts/load-senaf-data.mjs',
    descripcion:
      'Etiqueta heredada de snapshots de Wayback Machine de diciembre de 2023; no es una fuente activa de SENAF ni un feed vigente. Los datos asociados a esta categoría provienen de otras fuentes y no implican uso estricto de SENAF.',
  },
];

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .trim();
}

export function filterCatalog(
  resources: CatalogResource[],
  { q, acceso, categoria, estado }: CatalogFilters,
): CatalogResource[] {
  const query = q ? normalizeSearchText(q) : '';

  return resources.filter((resource) => {
    if (acceso && resource.acceso !== acceso) return false;
    if (categoria && !resource.categorias.includes(categoria)) return false;
    if (estado && resource.estado !== estado) return false;
    if (!query) return true;

    const searchable = normalizeSearchText(
      [
        resource.nombre,
        resource.organizacion,
        resource.categorias.join(' '),
        resource.acceso,
        resource.url,
        resource.cadencia,
        resource.estado,
        resource.loader ?? '',
        resource.descripcion ?? '',
      ].join(' '),
    );
    return searchable.includes(query);
  });
}

export function catalogSummary(resources: CatalogResource[]): CatalogSummary {
  const summary: CatalogSummary = {
    api: 0,
    descarga_directa: 0,
    archivo_local: 0,
    derivado: 0,
    manual: 0,
    web_scraping: 0,
  };

  for (const resource of resources) {
    summary[resource.acceso] += 1;
  }
  return summary;
}
