import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@/test/test-utils';
import InspectionForm from '../InspectionForm';
import { VITALITY_OPTIONS } from '@/entities/inspection';

const fetchMock = vi.spyOn(global, 'fetch');

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Liefert leere Listen für Verlauf und Maßnahmen; Speichern antwortet mit `saveResponse`. */
const mockApi = (saveResponse: () => Response = () => jsonResponse({ id: 1 }), history: unknown[] = []) =>
  fetchMock.mockImplementation(async (input, init) => {
    const url = String(input);
    if (init?.method === 'POST' || init?.method === 'PUT') {
      return saveResponse();
    }
    if (url.includes('/ByTreeId/')) {
      return jsonResponse(history);
    }
    const detail = history.find((entry) => url.endsWith(`/api/Inspections/${(entry as { id: number }).id}`));
    if (detail) {
      return jsonResponse(detail);
    }
    return jsonResponse([]);
  });

const saveCalls = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST' || init?.method === 'PUT');

const clickSave = async () => {
  const saveButton = screen.getByRole('button', { name: /kontrolle speichern/i });
  await waitFor(() => expect(saveButton).toBeEnabled());
  await userEvent.click(saveButton);
};

const goToStepThree = async () => {
  await userEvent.click(screen.getByRole('button', { name: /^weiter$/i }));
  await userEvent.click(screen.getByRole('button', { name: /^weiter$/i }));
};

describe('InspectionForm', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    localStorage.clear();
  });

  it('creates an inspection across the three steps and notifies the parent', async () => {
    const onCreated = vi.fn();
    mockApi(() => jsonResponse({ id: 31 }));

    render(<InspectionForm treeId={5} onInspectionCreated={onCreated} />);

    // Schritt 1: Basisdaten
    fireEvent.change(screen.getByLabelText(/kontrolldatum/i), { target: { value: '2024-05-01T12:00' } });
    await userEvent.clear(screen.getByLabelText(/kontrollintervall/i));
    await userEvent.type(screen.getByLabelText(/kontrollintervall/i), '18');
    expect(screen.getByText(/nächste kontrolle am/i)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(/entwicklungsstadium/i), 'Reifungsphase');
    fireEvent.change(screen.getByLabelText(/vitalität/i), { target: { value: VITALITY_OPTIONS[3] } });
    await userEvent.click(screen.getByRole('button', { name: /^weiter$/i }));

    // Schritt 2: Befunde (Bereiche über die Kopfzeile aufklappen)
    for (const header of [/^krone/i, /^stammfuß/i]) {
      await userEvent.click(screen.getByRole('button', { name: header }));
    }
    await userEvent.type(screen.getByLabelText(/notizen krone/i), 'Krone ok');
    await userEvent.click(document.getElementById('crown-abioticDisturbance') as HTMLElement);
    await userEvent.click(screen.getByLabelText(/^würgewurzel$/i));
    expect(screen.getAllByText(/^1 befund$/i).length).toBe(2);
    await userEvent.click(screen.getByRole('button', { name: /^weiter$/i }));

    // Schritt 3: Abschluss. Verkehrssicherheit hat keine Vorauswahl und muss gewählt werden.
    await userEvent.type(screen.getByLabelText(/^bemerkung/i), 'Keine Mängel');
    await clickSave();
    expect(await screen.findByText(/bitte festlegen, ob der baum verkehrssicher ist/i)).toBeInTheDocument();
    expect(saveCalls()).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: /^nicht verkehrssicher$/i }));
    await clickSave();

    await waitFor(() => expect(saveCalls()).toHaveLength(1));
    const [requestUrl, requestInit] = saveCalls()[0];
    expect(requestUrl).toContain('/api/Inspections/Create');
    const body = JSON.parse((requestInit?.body as string) || '{}');
    expect(body).toMatchObject({
      treeId: 5,
      performedAt: '2024-05-01T12:00',
      isSafeForTraffic: false,
      newInspectionIntervall: 18,
      developmentalStage: 'Reifungsphase',
      vitality: VITALITY_OPTIONS[3],
      description: 'Keine Mängel',
      crownInspection: expect.objectContaining({ notes: 'Krone ok', abioticDisturbance: true }),
      stemBaseInspection: expect.objectContaining({ girdlingRoot: true }),
    });
    expect(onCreated).toHaveBeenCalledWith(
      expect.objectContaining({ inspectionId: 31, performedAt: '2024-05-01T12:00', newInspectionIntervall: 18, isSafeForTraffic: false }),
    );
    expect(window.alert).not.toHaveBeenCalled();
    expect(localStorage.getItem('bms-inspection-draft-5')).toBeNull();
  });

  it('starts empty for a first inspection and asks for confirmation when safe despite critical findings', async () => {
    mockApi();
    render(<InspectionForm treeId={3} />);
    expect(screen.getByLabelText(/befunde übernehmen aus/i)).toHaveValue('none');

    await userEvent.click(screen.getByRole('button', { name: /^weiter$/i }));
    await userEvent.type(screen.getByLabelText(/befund suchen/i), 'astbruch');
    await userEvent.click(document.getElementById('crown-branchBreak') as HTMLElement);
    await userEvent.click(screen.getByRole('button', { name: /^weiter$/i }));

    await userEvent.click(screen.getByRole('button', { name: /^verkehrssicher$/i }));
    await clickSave();
    expect(await screen.findByText(/bitte bestätigen, dass der baum trotz/i)).toBeInTheDocument();
    expect(saveCalls()).toHaveLength(0);

    await userEvent.click(screen.getByLabelText(/geprüft: der baum ist trotzdem verkehrssicher/i));
    await clickSave();
    await waitFor(() => expect(saveCalls()).toHaveLength(1));
  });

  it('takes over the findings of the last inspection of this tree', async () => {
    mockApi(undefined, [
      {
        id: 9,
        treeId: 4,
        performedAt: '2024-01-01T10:00:00Z',
        isSafeForTraffic: false,
        newInspectionIntervall: 6,
        developmentalStage: 'Reifungsphase',
        vitality: VITALITY_OPTIONS[2],
        crownInspection: { deadwood: true, notes: 'alt' },
      },
    ]);
    render(<InspectionForm treeId={4} />);

    await waitFor(() => expect(screen.getByLabelText(/befunde übernehmen aus/i)).toHaveValue('tree'));
    expect(screen.getByLabelText(/kontrollintervall/i)).toHaveValue(6);
    await userEvent.click(screen.getByRole('button', { name: /^weiter$/i }));
    expect(screen.getByRole('button', { name: /^krone.*1 befund/i })).toBeInTheDocument();
  });

  it('saves a draft and restores it when the form is opened again', async () => {
    mockApi();
    const { unmount } = render(<InspectionForm treeId={7} />);

    await userEvent.clear(screen.getByLabelText(/kontrollintervall/i));
    await userEvent.type(screen.getByLabelText(/kontrollintervall/i), '24');
    await waitFor(() => expect(localStorage.getItem('bms-inspection-draft-7')).not.toBeNull());
    unmount();

    render(<InspectionForm treeId={7} />);
    expect(screen.getByLabelText(/kontrollintervall/i)).toHaveValue(24);
    expect(screen.getByText(/entwurf vom .* wiederhergestellt/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /verwerfen und neu beginnen/i }));
    expect(screen.getByLabelText(/kontrollintervall/i)).toHaveValue(12);
    await waitFor(() => expect(localStorage.getItem('bms-inspection-draft-7')).toBeNull());
  });

  it('shows an error message when the request fails', async () => {
    mockApi(() => new Response('error', { status: 500 }));

    render(<InspectionForm treeId={8} />);
    await goToStepThree();
    await userEvent.click(screen.getByRole('button', { name: /^verkehrssicher$/i }));
    await clickSave();

    expect(await screen.findByText(/fehler beim hinzufügen/i)).toBeInTheDocument();
  });
});
