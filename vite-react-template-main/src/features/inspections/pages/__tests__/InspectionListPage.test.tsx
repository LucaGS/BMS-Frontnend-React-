import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const navigateMock = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return { ...actual, useNavigate: () => navigateMock };
});

import { renderWithRouter, screen, within } from '@/test/test-utils';
import InspectionListPage from '../InspectionListPage';

const fetchMock = vi.spyOn(global, 'fetch');
const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

describe('InspectionListPage', () => {
  beforeEach(() => {
    navigateMock.mockReset();
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (input) =>
      String(input).includes('GreenAreas')
        ? new Response(JSON.stringify([{ id: 1, name: 'Park' }]), { status: 200 })
        : new Response(
            JSON.stringify([
              { id: 1, number: 1, species: 'Linde', greenAreaId: 1, nextInspection: daysFromNow(200) },
              { id: 2, number: 2, species: 'Buche', greenAreaId: 1, nextInspection: daysFromNow(10) },
              { id: 3, number: 3, species: 'Eiche', greenAreaId: 1, nextInspection: daysFromNow(-5) },
            ]),
            { status: 200 },
          ),
    );
  });

  it('lists due trees most urgent first and starts an inspection directly', async () => {
    renderWithRouter(<InspectionListPage />, { route: '/inspections', path: '/inspections' });

    await screen.findByText('Eiche');
    const rows = screen.getAllByRole('listitem');
    expect(rows.map((row) => within(row).getByText(/linde|buche|eiche/i).textContent)).toEqual(['Eiche', 'Buche']);
    expect(screen.queryByText('Linde')).not.toBeInTheDocument();

    await userEvent.click(within(rows[0]).getByRole('button', { name: /kontrollieren/i }));
    expect(navigateMock).toHaveBeenCalledWith('/trees/3', expect.objectContaining({ state: expect.objectContaining({ openInspectionForm: true }) }));
  });

  it('shows all trees with the "Alle Bäume" filter', async () => {
    renderWithRouter(<InspectionListPage />, { route: '/inspections?filter=all', path: '/inspections' });
    expect(await screen.findByText('Linde')).toBeInTheDocument();
  });
});
