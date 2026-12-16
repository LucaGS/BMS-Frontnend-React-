import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderWithRouter, screen, waitFor } from '@/test/test-utils';
import type { Tree } from '@/features/trees/types';

const inspectionFormSpy = vi.fn();
const imageUploaderSpy = vi.fn();

vi.mock('@/features/inspections/forms/InspectionForm', () => ({
  default: (props: any) => {
    inspectionFormSpy(props);
    return <div data-testid="inspection-form-mock">InspectionForm</div>;
  },
}));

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
    inspectionFormSpy.mockReset();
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
    expect(screen.getByText(/intervall: 24 monate/i)).toBeInTheDocument();
    expect(screen.getByText(/rückschnitt empfohlen/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /bilder/i }));
    expect(imageUploaderSpy).toHaveBeenCalledWith(expect.objectContaining({ treeId: tree.id }));
  });

  it('shows an error alert when inspections fail to load', async () => {
    mockApi(() => new Response('error', { status: 500 }));

    renderWithRouter(<TreeDetails tree={tree} initialView="inspections" />);

    expect(await screen.findByRole('alert')).toHaveTextContent(/kontrollen konnten nicht geladen werden/i);
  });

  it('opens the inspection form from the primary action and updates the due date after saving', async () => {
    mockApi(() => jsonResponse([]));

    renderWithRouter(<TreeDetails tree={tree} />);

    expect(screen.queryByTestId('inspection-form-mock')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^kontrolle starten$/i }));
    expect(await screen.findByTestId('inspection-form-mock')).toBeInTheDocument();

    const { onInspectionCreated } = inspectionFormSpy.mock.calls[inspectionFormSpy.mock.calls.length - 1][0];
    act(() => onInspectionCreated({ performedAt: '2024-05-01T12:00', newInspectionIntervall: 12 }));

    await waitFor(() => expect(screen.queryByTestId('inspection-form-mock')).not.toBeInTheDocument());
    expect(screen.getByText(/kontrolle gespeichert/i)).toBeInTheDocument();
    expect(screen.getByText(/fällig in 36[45] tagen/i)).toBeInTheDocument();
  });
});
