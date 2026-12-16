import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@/test/test-utils';
import InspectionForm from '../InspectionForm';
import { VITALITY_OPTIONS } from '@/entities/inspection';

const fetchMock = vi.spyOn(global, 'fetch');

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const goToStepThreeAndSave = async () => {
  await userEvent.click(screen.getByRole('button', { name: /^weiter$/i }));
  await userEvent.click(screen.getByRole('button', { name: /^weiter$/i }));
  const saveButton = await screen.findByRole('button', { name: /kontrolle speichern/i });
  await waitFor(() => expect(saveButton).toBeEnabled());
  await userEvent.click(saveButton);
};

describe('InspectionForm', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    localStorage.clear();
  });

  it('creates an inspection across the three steps and notifies the parent', async () => {
    const onCreated = vi.fn();
    fetchMock.mockResolvedValueOnce(jsonResponse([])).mockResolvedValueOnce(jsonResponse({ id: 1 }));

    render(<InspectionForm treeId={5} onInspectionCreated={onCreated} />);

    // Schritt 1: Basisdaten
    fireEvent.change(screen.getByLabelText(/kontrolldatum/i), { target: { value: '2024-05-01T12:00' } });
    await userEvent.clear(screen.getByLabelText(/kontrollintervall/i));
    await userEvent.type(screen.getByLabelText(/kontrollintervall/i), '18');
    expect(screen.getByText(/nächste kontrolle am/i)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(/entwicklungsstadium/i), 'Reifungsphase');
    fireEvent.change(screen.getByLabelText(/vitalität/i), { target: { value: VITALITY_OPTIONS[3] } });
    await userEvent.click(screen.getByLabelText(/verkehrssicherheit/i));
    await userEvent.click(screen.getByRole('button', { name: /^weiter$/i }));

    // Schritt 2: Befunde
    for (const toggle of await screen.findAllByRole('button', { name: /ausklappen/i })) {
      await userEvent.click(toggle);
    }
    await userEvent.type(screen.getByLabelText(/notizen krone/i), 'Krone ok');
    await userEvent.click(document.getElementById('crown-abioticDisturbance') as HTMLElement);
    await userEvent.click(screen.getByLabelText(/^würgewurzel$/i));
    expect(screen.getAllByText(/1 markiert/i).length).toBe(2);
    await userEvent.click(screen.getByRole('button', { name: /^weiter$/i }));

    // Schritt 3: Abschluss
    await userEvent.type(screen.getByLabelText(/beschreibung \/ maßnahmen/i), 'Keine Mängel');
    const saveButton = screen.getByRole('button', { name: /kontrolle speichern/i });
    await waitFor(() => expect(saveButton).toBeEnabled());
    await userEvent.click(saveButton);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const [requestUrl, requestInit] = fetchMock.mock.calls[1];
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
    expect(onCreated).toHaveBeenCalledWith({ performedAt: '2024-05-01T12:00', newInspectionIntervall: 18 });
    expect(window.alert).not.toHaveBeenCalled();
    expect(localStorage.getItem('bms-inspection-draft-5')).toBeNull();
  });

  it('defaults to no prefill', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]));
    render(<InspectionForm treeId={3} />);
    expect(screen.getByRole('button', { name: /keine vorbefüllung/i, pressed: true })).toBeInTheDocument();
  });

  it('saves a draft and restores it when the form is opened again', async () => {
    fetchMock.mockImplementation(async () => jsonResponse([]));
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
    fetchMock.mockResolvedValueOnce(jsonResponse([])).mockResolvedValueOnce(new Response('error', { status: 500 }));

    render(<InspectionForm treeId={8} />);
    await goToStepThreeAndSave();

    expect(await screen.findByText(/fehler beim hinzufügen/i)).toBeInTheDocument();
  });
});
