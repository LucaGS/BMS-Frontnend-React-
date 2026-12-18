import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const navigateMock = vi.fn();

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...actual,
    useNavigate: () => navigateMock,
  };
});

import { renderWithRouter, screen } from '@/test/test-utils';
import TreeList from '../TreeList';

const fetchMock = vi.spyOn(global, 'fetch');

const apiTrees = [
  { id: 1, number: 10, species: 'Eiche', greenAreaId: 1 },
  { id: 2, number: 11, species: 'Buche', greenAreaId: 2 },
] as const;

const apiGreenAreas = [
  { id: 1, name: 'Park' },
  { id: 2, name: 'Allee' },
] as const;

describe('TreeList', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify(apiTrees), { status: 200, headers: { 'Content-Type': 'application/json' } })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(apiGreenAreas), { status: 200, headers: { 'Content-Type': 'application/json' } })
      );
    navigateMock.mockReset();
  });

  it('loads and renders trees from the API', async () => {
    renderWithRouter(<TreeList />, { route: '/trees', path: '/trees' });

    expect(await screen.findByText('Eiche')).toBeInTheDocument();
    expect(screen.getByText('Buche')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/api/Trees/GetAll'),
      expect.objectContaining({ headers: expect.any(Object) })
    );
  });

  it('navigates to tree details when clicking an item', async () => {
    renderWithRouter(<TreeList />, { route: '/trees', path: '/trees' });

    const listItem = await screen.findByText('Eiche');
    await userEvent.click(listItem);

    expect(navigateMock).toHaveBeenCalledWith('/trees/1', expect.any(Object));
  });
});

describe('TreeList filters', () => {
  const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (input) =>
      String(input).includes('GreenAreas')
        ? new Response(JSON.stringify(apiGreenAreas), { status: 200 })
        : new Response(
            JSON.stringify([
              { id: 1, number: 1, species: 'Linde', greenAreaId: 1, nextInspection: daysFromNow(200) },
              { id: 2, number: 2, species: 'Ulme', greenAreaId: 2, nextInspection: daysFromNow(-5) },
            ]),
            { status: 200 },
          ),
    );
  });

  it('sorts overdue trees first and filters by due state', async () => {
    renderWithRouter(<TreeList />, { route: '/trees', path: '/trees' });

    await screen.findByText('Ulme');
    const species = screen.getAllByText(/^(Linde|Ulme)$/).map((node) => node.textContent);
    expect(species).toEqual(['Ulme', 'Linde']);
    expect(screen.getByText(/Allee/, { selector: '.tree-row__meta' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /jetzt fällig/i }));
    expect(screen.queryByText('Linde')).not.toBeInTheDocument();
    expect(screen.getByText('Ulme')).toBeInTheDocument();
  });
});
