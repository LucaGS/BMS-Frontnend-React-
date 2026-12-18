import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithRouter, screen, waitFor } from '@/test/test-utils';
import GreenAreaList from '../GreenAreaList';

const fetchMock = vi.spyOn(global, 'fetch');

describe('GreenAreaList', () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  it('loads and displays green areas', async () => {
    fetchMock.mockImplementation(async (input) =>
      String(input).includes('GreenAreas')
        ? new Response(JSON.stringify([{ id: 1, name: 'Stadtpark', longitude: 1, latitude: 2 }]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        : new Response(JSON.stringify([]), { status: 200 }),
    );

    renderWithRouter(<GreenAreaList />, { route: '/green-areas', path: '/green-areas' });

    expect((await screen.findAllByText(/stadtpark/i)).length).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/GreenAreas/GetAll'),
      expect.any(Object)
    );
  });

  it('opens and closes the green area form', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify([]), { status: 200 }));

    renderWithRouter(<GreenAreaList />, { route: '/green-areas', path: '/green-areas' });

    const [toggleButton] = await screen.findAllByRole('button', { name: /grünfläche anlegen/i });
    await userEvent.click(toggleButton);

    expect(screen.getByText(/name der grünfläche/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^abbrechen$/i }));
    await waitFor(() =>
      expect(screen.queryByText(/name der grünfläche/i)).not.toBeInTheDocument()
    );
  });
});
