'use client';

import { useMemo, useState } from 'react';
import clsx from 'clsx';
import {
  SOURCE_CATALOG,
  catalogSummary,
  filterCatalog,
  type CatalogAcceso,
  type CatalogEstado,
  type CatalogResource,
} from '@/lib/source-catalog';
import type { CategoriaIndicador } from '@/lib/supabase';

const accessLabels: Record<CatalogAcceso, string> = {
  api: 'API abierta',
  descarga_directa: 'Descarga directa',
  archivo_local: 'Archivo local',
  derivado: 'Derivado',
  manual: 'Manual',
  web_scraping: 'Web / scraping',
};

const accessBadgeClasses: Record<CatalogAcceso, string> = {
  api: 'bg-green-100 text-green-800 border-green-200',
  descarga_directa: 'bg-blue-100 text-blue-800 border-blue-200',
  archivo_local: 'bg-blue-100 text-blue-800 border-blue-200',
  derivado: 'bg-purple-100 text-purple-800 border-purple-200',
  manual: 'bg-gray-100 text-gray-700 border-gray-200',
  web_scraping: 'bg-amber-100 text-amber-900 border-amber-200',
};

const stateLabels: Record<CatalogEstado, string> = {
  activa: 'Activa',
  heredada: 'Heredada',
  pendiente: 'Pendiente',
};

const stateBadgeClasses: Record<CatalogEstado, string> = {
  activa: 'bg-green-50 text-green-700 border-green-200',
  heredada: 'bg-slate-100 text-slate-700 border-slate-200',
  pendiente: 'bg-amber-50 text-amber-800 border-amber-200',
};

const categoryLabels: Record<CategoriaIndicador, string> = {
  salud: 'Salud',
  educacion: 'Educación',
  pobreza: 'Pobreza',
  seguridad: 'Seguridad',
  inversion: 'Inversión social',
  demografia: 'Demografía',
  anuario_educacion: 'Anuario educativo',
  aprender: 'Aprender',
  consumo: 'Consumo (heredada)',
  deis: 'DEIS (heredada)',
  justicia: 'Justicia',
  salud_adolescente: 'Salud adolescente',
  encuestas_2024: 'Encuestas 2024 (heredada)',
  canastas: 'Canastas básicas',
  empleo: 'Empleo',
  precios: 'Precios',
  senaf: 'SENAF (etiqueta heredada)',
};

const categoryOptions = Object.entries(categoryLabels) as Array<
  [CategoriaIndicador, string]
>;

interface SourceCatalogPanelProps {
  resources?: CatalogResource[];
}

interface SummaryChipProps {
  label: string;
  value: string | number;
  className: string;
}

function SummaryChip({ label, value, className }: SummaryChipProps) {
  return (
    <div
      className={clsx(
        'flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium',
        className,
      )}
    >
      <span>{label}</span>
      <strong className="tabular-nums">{value}</strong>
    </div>
  );
}

export function SourceCatalogPanel({ resources = SOURCE_CATALOG }: SourceCatalogPanelProps) {
  const [query, setQuery] = useState('');
  const [acceso, setAcceso] = useState<CatalogAcceso | ''>('');
  const [categoria, setCategoria] = useState<CategoriaIndicador | ''>('');
  const [estado, setEstado] = useState<CatalogEstado | ''>('');

  const summary = useMemo(() => catalogSummary(resources), [resources]);
  const filteredResources = useMemo(
    () =>
      filterCatalog(resources, {
        q: query,
        acceso: acceso || undefined,
        categoria: categoria || undefined,
        estado: estado || undefined,
      }),
    [resources, query, acceso, categoria, estado],
  );

  const hasActiveFilters = Boolean(query || acceso || categoria || estado);
  const inheritedCount = resources.filter((resource) => resource.estado === 'heredada').length;
  const pendingCount = resources.filter((resource) => resource.estado === 'pendiente').length;

  const clearFilters = () => {
    setQuery('');
    setAcceso('');
    setCategoria('');
    setEstado('');
  };

  return (
    <section className="space-y-5" aria-labelledby="source-catalog-title">
      <div>
        <h2 id="source-catalog-title" className="font-accent text-xl font-semibold text-navy">
          Listado de recursos de datos
        </h2>
        <p className="mt-2 max-w-5xl text-sm leading-6 text-text-primary">
          Buscá y clasificá APIs abiertas, descargas, archivos locales, indicadores derivados,
          cargas manuales y portales que requieren scraping. La etiqueta <strong>senaf</strong> es
          heredada: los datos que se muestran provienen de otras fuentes.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" aria-label="Resumen del catálogo">
        <SummaryChip
          label="API abierta"
          value={summary.api}
          className="border-green-200 bg-green-50 text-green-800"
        />
        <SummaryChip
          label="Requiere scraping"
          value={summary.web_scraping}
          className="border-amber-200 bg-amber-50 text-amber-900"
        />
        <SummaryChip
          label="Descarga directa"
          value={summary.descarga_directa}
          className="border-blue-200 bg-blue-50 text-blue-800"
        />
        <SummaryChip
          label="Derivado / archivo / local"
          value={summary.derivado + summary.archivo_local}
          className="border-purple-200 bg-purple-50 text-purple-800"
        />
        <SummaryChip
          label="Manual"
          value={summary.manual}
          className="border-gray-200 bg-gray-50 text-gray-700"
        />
        <SummaryChip
          label="Heredada / pendiente"
          value={`${inheritedCount} / ${pendingCount}`}
          className="border-slate-200 bg-slate-50 text-slate-700"
        />
      </div>

      <div className="rounded-lg border border-border bg-white p-4">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div>
            <label htmlFor="catalog-search" className="mb-1.5 block text-sm font-medium text-navy">
              Buscar recursos
            </label>
            <input
              id="catalog-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nombre, organismo, categoría o detalle"
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-navy focus:outline-none focus:ring-2 focus:ring-navy/20"
            />
          </div>

          <div>
            <label htmlFor="catalog-access" className="mb-1.5 block text-sm font-medium text-navy">
              Filtrar por acceso
            </label>
            <select
              id="catalog-access"
              value={acceso}
              onChange={(event) => setAcceso(event.target.value as CatalogAcceso | '')}
              className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:border-navy focus:outline-none focus:ring-2 focus:ring-navy/20"
            >
              <option value="">Todos los accesos</option>
              {Object.entries(accessLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="catalog-category" className="mb-1.5 block text-sm font-medium text-navy">
              Filtrar por categoría
            </label>
            <select
              id="catalog-category"
              value={categoria}
              onChange={(event) => setCategoria(event.target.value as CategoriaIndicador | '')}
              className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:border-navy focus:outline-none focus:ring-2 focus:ring-navy/20"
            >
              <option value="">Todas las categorías</option>
              {categoryOptions.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="catalog-state" className="mb-1.5 block text-sm font-medium text-navy">
              Filtrar por estado
            </label>
            <select
              id="catalog-state"
              value={estado}
              onChange={(event) => setEstado(event.target.value as CatalogEstado | '')}
              className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:border-navy focus:outline-none focus:ring-2 focus:ring-navy/20"
            >
              <option value="">Todos los estados</option>
              {Object.entries(stateLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-text-primary" role="status">
            Mostrando {filteredResources.length} de {resources.length} recursos.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-navy transition-colors hover:bg-gray-50"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border bg-white">
        <table className="w-full min-w-[1200px] text-left">
          <caption className="sr-only">Recursos de datos clasificados por acceso y estado</caption>
          <thead className="bg-secondary-bg/60">
            <tr className="border-b border-border">
              {[
                'Recurso',
                'Organización',
                'Categorías',
                'Acceso',
                'Estado',
                'Cadencia',
                'Enlace',
                'Detalle',
              ].map((heading) => (
                <th
                  key={heading}
                  scope="col"
                  className="px-4 py-3 font-body text-xs font-semibold uppercase tracking-wide text-text-primary"
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredResources.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-sm text-text-primary">
                  No se encontraron recursos con los filtros seleccionados.
                </td>
              </tr>
            ) : (
              filteredResources.map((resource) => {
                const isExternalLink = /^https?:\/\//.test(resource.url);
                return (
                  <tr
                    key={resource.id}
                    className="border-b border-border/50 align-top last:border-b-0 hover:bg-secondary-bg/30"
                  >
                    <td className="min-w-48 px-4 py-4 text-sm font-medium text-navy">
                      {resource.nombre}
                    </td>
                    <td className="min-w-48 px-4 py-4 text-sm text-text-primary">
                      {resource.organizacion}
                    </td>
                    <td className="min-w-52 px-4 py-4">
                      {resource.categorias.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {resource.categorias.map((category) => (
                            <span
                              key={category}
                              className="rounded-full bg-secondary-bg px-2 py-0.5 text-xs text-text-primary"
                            >
                              {categoryLabels[category]}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-text-primary/70">Sin categoría específica</span>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={clsx(
                          'inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium',
                          accessBadgeClasses[resource.acceso],
                        )}
                      >
                        {accessLabels[resource.acceso]}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={clsx(
                          'inline-flex rounded-full border px-2.5 py-1 text-xs font-medium',
                          stateBadgeClasses[resource.estado],
                        )}
                      >
                        {stateLabels[resource.estado]}
                      </span>
                    </td>
                    <td className="min-w-40 px-4 py-4 text-sm text-text-primary">
                      {resource.cadencia}
                    </td>
                    <td className="min-w-56 px-4 py-4 text-sm">
                      {isExternalLink ? (
                        <a
                          href={resource.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Abrir ${resource.nombre} en una pestaña nueva`}
                          className="font-medium text-blue hover:underline"
                        >
                          Abrir recurso
                        </a>
                      ) : (
                        <code className="break-all rounded bg-gray-100 px-1.5 py-1 text-xs text-gray-700">
                          {resource.url}
                        </code>
                      )}
                    </td>
                    <td className="min-w-80 max-w-md px-4 py-4 text-sm leading-5 text-text-primary">
                      {resource.descripcion && <p>{resource.descripcion}</p>}
                      {resource.loader && (
                        <p className="mt-2 text-xs">
                          <span className="font-medium">Carga: </span>
                          <code className="break-all">{resource.loader}</code>
                        </p>
                      )}
                      {!resource.descripcion && !resource.loader && '—'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
