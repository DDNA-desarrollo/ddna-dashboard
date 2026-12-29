import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SourceCatalogPanel } from './source-catalog-panel';
import { FuentesClient } from '@/app/fuentes/fuentes-client';
import type { CatalogResource } from '@/lib/source-catalog';

const resources: CatalogResource[] = [
  {
    id: 'indec-test',
    nombre: 'INDEC Series',
    organizacion: 'INDEC',
    categorias: ['canastas', 'empleo'],
    acceso: 'api',
    url: 'https://apis.datos.gob.ar/series/api/series/',
    cadencia: 'Mensual y trimestral',
    estado: 'activa',
    requiereScraping: false,
    loader: 'scripts/update-indec-indicators.mjs',
    descripcion: 'Series económicas abiertas',
  },
  {
    id: 'dge-test',
    nombre: 'Hechos Vitales DGE',
    organizacion: 'DGE Córdoba',
    categorias: ['salud', 'demografia'],
    acceso: 'web_scraping',
    url: 'https://datosestadistica.cba.gov.ar/',
    cadencia: 'Anual',
    estado: 'pendiente',
    requiereScraping: true,
    descripcion: 'Portal web sin API disponible',
  },
  {
    id: 'censo-test',
    nombre: 'Censo 2022',
    organizacion: 'INDEC',
    categorias: ['demografia'],
    acceso: 'descarga_directa',
    url: 'https://example.test/censo.zip',
    cadencia: 'Decenal',
    estado: 'activa',
    requiereScraping: false,
  },
  {
    id: 'pisa-test',
    nombre: 'PISA 2025',
    organizacion: 'OCDE',
    categorias: ['educacion'],
    acceso: 'archivo_local',
    url: 'scripts/data/pisa-2025-argentina.json',
    cadencia: 'Edición 2025',
    estado: 'activa',
    requiereScraping: false,
  },
  {
    id: 'fecundidad-test',
    nombre: 'Fecundidad por edad',
    organizacion: 'DDNA',
    categorias: ['salud'],
    acceso: 'derivado',
    url: 'scripts/load-fecundidad.mjs',
    cadencia: 'Anual',
    estado: 'activa',
    requiereScraping: false,
  },
  {
    id: 'aprender-test',
    nombre: 'Evaluaciones Aprender',
    organizacion: 'Ministerio de Educación',
    categorias: ['aprender'],
    acceso: 'manual',
    url: 'https://example.test/aprender',
    cadencia: 'Periódica',
    estado: 'activa',
    requiereScraping: false,
  },
  {
    id: 'senaf-test',
    nombre: 'Etiqueta heredada de infancia',
    organizacion: 'DDNA',
    categorias: ['senaf'],
    acceso: 'archivo_local',
    url: 'scripts/load-senaf-data.mjs',
    cadencia: 'Histórica',
    estado: 'heredada',
    requiereScraping: false,
    descripcion: 'Etiqueta histórica; no es una fuente activa',
  },
];

describe('SourceCatalogPanel', () => {
  it('renders the explanation and summary counts for every requested group', () => {
    render(<SourceCatalogPanel resources={resources} />);

    expect(screen.getByRole('heading', { name: 'Listado de recursos de datos' })).toBeInTheDocument();
    expect(screen.getByText('senaf', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText(/es heredada: los datos que se muestran provienen de otras fuentes/i)).toBeInTheDocument();

    const summary = screen.getByLabelText('Resumen del catálogo');
    const expectedChips: Array<[string, string]> = [
      ['API abierta', '1'],
      ['Requiere scraping', '1'],
      ['Descarga directa', '1'],
      ['Derivado / archivo / local', '3'],
      ['Manual', '1'],
      ['Heredada / pendiente', '1 / 1'],
    ];
    for (const [label, count] of expectedChips) {
      const chip = within(summary).getByText(label).parentElement;
      expect(chip).toHaveTextContent(count);
    }
  });

  it('searches resource metadata and clears an empty result set', () => {
    render(<SourceCatalogPanel resources={resources} />);
    const search = screen.getByRole('searchbox', { name: 'Buscar recursos' });

    fireEvent.change(search, { target: { value: 'series económicas' } });
    expect(screen.getByText('INDEC Series')).toBeInTheDocument();
    expect(screen.queryByText('Censo 2022')).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'sin coincidencias' } });
    expect(screen.getByText('No se encontraron recursos con los filtros seleccionados.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(search).toHaveValue('');
    expect(screen.getByText('Censo 2022')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Limpiar filtros' })).not.toBeInTheDocument();
  });

  it('filters by access, category and state', () => {
    render(<SourceCatalogPanel resources={resources} />);

    fireEvent.change(screen.getByLabelText('Filtrar por acceso'), { target: { value: 'web_scraping' } });
    expect(screen.getByText('Hechos Vitales DGE')).toBeInTheDocument();
    expect(screen.queryByText('INDEC Series')).not.toBeInTheDocument();
    const scrapingRow = screen.getByText('Hechos Vitales DGE').closest('tr');
    expect(scrapingRow).not.toBeNull();
    expect(within(scrapingRow as HTMLTableRowElement).getByText('Web / scraping')).toHaveClass('bg-amber-100');

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    fireEvent.change(screen.getByLabelText('Filtrar por categoría'), { target: { value: 'educacion' } });
    expect(screen.getByText('PISA 2025')).toBeInTheDocument();
    expect(screen.queryByText('Censo 2022')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    fireEvent.change(screen.getByLabelText('Filtrar por estado'), { target: { value: 'heredada' } });
    expect(screen.getByText('Etiqueta heredada de infancia')).toBeInTheDocument();
    expect(screen.queryByText('PISA 2025')).not.toBeInTheDocument();
  });

  it('uses safe external links and keeps repository paths as plain text', () => {
    render(<SourceCatalogPanel resources={resources} />);

    const apiLink = screen.getByRole('link', { name: 'Abrir INDEC Series en una pestaña nueva' });
    expect(apiLink).toHaveAttribute('href', 'https://apis.datos.gob.ar/series/api/series/');
    expect(apiLink).toHaveAttribute('target', '_blank');
    expect(apiLink).toHaveAttribute('rel', 'noopener noreferrer');

    expect(screen.getByText('scripts/data/pisa-2025-argentina.json')).not.toHaveAttribute('href');
    const apiRow = screen.getByText('INDEC Series').closest('tr');
    expect(apiRow).not.toBeNull();
    expect(within(apiRow as HTMLTableRowElement).getByText('API abierta')).toHaveClass('bg-green-100');
  });
});

describe('FuentesClient resource catalog integration', () => {
  it('adds Recursos without replacing the existing tabs', () => {
    render(
      <FuentesClient
        initialFuentes={[]}
        initialError={null}
        initialLastFetch="2026-11-11T00:00:00.000Z"
      />,
    );

    expect(screen.getByRole('button', { name: 'Fuentes de Datos' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'APIs Externas' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Recursos' }));

    expect(screen.getByRole('heading', { name: 'Listado de recursos de datos' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Datos Argentina (Nacional)' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Fuentes de Datos' }));
    expect(screen.getByText('Fuentes Integradas')).toBeInTheDocument();
  });
});
