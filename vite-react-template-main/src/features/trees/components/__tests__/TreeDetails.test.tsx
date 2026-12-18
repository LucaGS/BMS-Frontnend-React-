import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithRouter, screen } from '@/test/test-utils';
import type { Tree } from '@/features/trees/types';

const imageUploaderSpy = vi.fn();
const navigateMock = vi.fn();

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return { ...actual, useNavigate: () => navigateMock };
});

vi.mock('@/features/trees/components/TreeImageUploader', () => ({
  default: (props: any) => {
    imageUploaderSpy(props);
    return <div data-testid="tree-image-uploader-mock">ImageUploader</div>;
  },
}));

import TreeDetails from '../TreeDetails';

const fetchMock = vi.spyOn(global, 'fetch');

const tree: Tree = {
  id: 1,
  number: 42,
  species: 'Eiche',
  greenAreaId: 7,
  latitude: 49.1,
  longitude: 8.6,
  crownDiameterMeters: 3,
  treeSizeMeters: 5,
  numberOfTrunks: 1,
  trunkDiameter1: 10,
  trunkDiameter2: 0,
  trunkDiameter3: 0,
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const mockApi = (inspectionsResponse: () => Response) =>
  fetchMock.mockImplementation(async (input) => {
    const url = String(input);
    if (url.includes('/api/GreenAreas/GetAll')) {
      return jsonResponse([{ id: 7, name: 'Stadtpark', latitude: 0, longitude: 0 }]);
    }
    return inspectionsResponse();
  });

describe('TreeDetails', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    navigateMock.mockReset();
  });

  it('renders placeholder when no tree is selected', () => {
    renderWithRouter(<TreeDetails tree={null} />);
    expect(screen.getByText(/kein baum ausgewählt/i)).toBeInTheDocument();
  });

  it('shows species, number, area and the last inspection in the header area', async () => {
    const inspections = [
      {
        id: 1,
        treeId: 1,
        performedAt: '2024-01-01T12:00:00Z',
        isSafeForTraffic: true,
        newInspectionIntervall: 12,
        developmentalStage: 'Jungbaum',
        vitality: 4,
        description: 'Keine Mängel sichtbar.',
      },
      {
        id: 2,
        treeId: 1,
        performedAt: '2024-02-01T12:00:00Z',
        isSafeForTraffic: false,
        newInspectionIntervall: 24,
        developmentalStage: 'Altbaum',
        vitality: 2,
        description: 'Rückschnitt empfohlen.',
      },
    ];
    mockApi(() => jsonResponse(inspections));

    renderWithRouter(<TreeDetails tree={tree} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Eiche' })).toBeInTheDocument();
    expect(await screen.findByText(/baum nr\. 42 · stadtpark/i)).toBeInTheDocument();
    expect(screen.getByText(/erstkontrolle offen/i)).toBeInTheDocument();
    // Letzte Kontrolle zeigt Datum statt interner ID, und zwar die neueste.
    expect(await screen.findByText(/01\.02\.2024 · nicht verkehrssicher/i)).toBeInTheDocument();
    expect(screen.getByText('Stammdurchmesser')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /kontrollen \(2\)/i })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /kontrollen/i }));
    const rows = screen.getAllByRole('link', { name: /\d{2}\.\d{2}\.\d{4}/ });
    expect(rows[0]).toHaveTextContent('01.02.2024');
    expect(rows[0]).toHaveTextContent(/entwicklungsstadium: altbaum/i);
    expect(rows[0]).toHaveAttribute('href', '/inspections/2');

    await userEvent.click(screen.getByRole('tab', { name: /bilder/i }));
    expect(imageUploaderSpy).toHaveBeenCalledWith(expect.objectContaining({ treeId: tree.id }));
  });

  it('shows an error alert when inspections fail to load', async () => {
    mockApi(() => new Response('error', { status: 500 }));

    renderWithRouter(<TreeDetails tree={tree} initialView="inspections" />);

    expect(await screen.findByRole('alert')).toHaveTextContent(/kontrollen konnten nicht geladen werden/i);
  });

  it('opens the inspection page from the primary action', async () => {
    mockApi(() => jsonResponse([]));

    renderWithRouter(<TreeDetails tree={tree} />);

    await userEvent.click(screen.getByRole('button', { name: /^kontrolle starten$/i }));
    expect(navigateMock).toHaveBeenCalledWith('/trees/1/inspection', expect.objectContaining({ state: { tree } }));
  });

  it('deletes the tree after confirmation', async () => {
    const onClose = vi.fn();
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (init?.method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
      if (url.includes('/api/GreenAreas/GetAll')) {
        return jsonResponse([{ id: 7, name: 'Stadtpark', latitude: 0, longitude: 0 }]);
      }
      return jsonResponse([]);
    });

    renderWithRouter(<TreeDetails tree={tree} onClose={onClose} />);

    await userEvent.click(screen.getByRole('button', { name: /weitere aktionen/i }));
    await userEvent.click(await screen.findByRole('button', { name: /baum löschen/i }));
    const confirm = await screen.findAllByRole('button', { name: /^baum löschen$/i });
    await userEvent.click(confirm[confirm.length - 1]);

    await vi.waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/api/Trees/1'), expect.objectContaining({ method: 'DELETE' })),
    );
  });
});
