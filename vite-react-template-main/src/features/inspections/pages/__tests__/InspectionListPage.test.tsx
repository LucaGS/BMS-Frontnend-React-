import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithRouter, screen, within } from '@/test/test-utils';
import InspectionListPage from '../InspectionListPage';

const fetchMock = vi.spyOn(global, 'fetch');
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

describe('InspectionListPage', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('GreenAreas')) {
        return new Response(JSON.stringify([{ id: 1, name: 'Park' }]), { status: 200 });
      }
      if (url.includes('Inspections')) {
        return new Response(
          JSON.stringify([
            { id: 10, treeId: 1, performedAt: daysAgo(400), isSafeForTraffic: true, newInspectionIntervall: 12 },
            { id: 11, treeId: 2, performedAt: daysAgo(3), isSafeForTraffic: false, newInspectionIntervall: 6 },
            { id: 12, treeId: 3, performedAt: daysAgo(10), isSafeForTraffic: true, newInspectionIntervall: 12 },
          ]),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify([
          { id: 1, number: 1, species: 'Linde', greenAreaId: 1 },
          { id: 2, number: 2, species: 'Buche', greenAreaId: 1 },
          { id: 3, number: 3, species: 'Eiche', greenAreaId: 1 },
        ]),
        { status: 200 },
      );
    });
  });

  it('lists completed inspections newest first and links to their details', async () => {
    renderWithRouter(<InspectionListPage />, { route: '/inspections', path: '/inspections' });

    await screen.findByText(/Buche/);
    const history = document.querySelector('[data-tour="inspection-history"]');
    const links = within(history as HTMLElement).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/inspections/11', '/inspections/12', '/inspections/10']);
  });

  it('filters by period and by result', async () => {
    renderWithRouter(<InspectionListPage />, { route: '/inspections', path: '/inspections' });
    await screen.findByText(/Linde/);

    await userEvent.click(screen.getByRole('button', { name: /letzte 30 tage/i }));
    expect(screen.queryByText(/Linde/)).not.toBeInTheDocument();
    expect(screen.getByText(/Eiche/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /nicht verkehrssicher/i }));
    expect(screen.queryByText(/Eiche/)).not.toBeInTheDocument();
    expect(screen.getByText(/Buche/)).toBeInTheDocument();
  });
});
