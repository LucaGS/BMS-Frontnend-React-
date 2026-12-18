import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithRouter, screen } from '@/test/test-utils';
import DashboardPage from '../DashboardPage';

const fetchMock = vi.spyOn(global, 'fetch');
const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

const respond = (trees: unknown[], areas: unknown[] = [{ id: 1, name: 'Park' }]) =>
  fetchMock.mockImplementation(async (input) => {
    const url = String(input);
    if (url.includes('GreenAreas')) {
      return new Response(JSON.stringify(areas), { status: 200 });
    }
    if (url.includes('Inspections')) {
      return new Response(JSON.stringify([]), { status: 200 });
    }
    return new Response(JSON.stringify(trees), { status: 200 });
  });

describe('DashboardPage', () => {
  beforeEach(() => fetchMock.mockReset());

  it('shows what is due today', async () => {
    respond([
      { id: 1, number: 1, species: 'Linde', greenAreaId: 1, nextInspection: daysFromNow(200) },
      { id: 2, number: 2, species: 'Buche', greenAreaId: 1, nextInspection: daysFromNow(10) },
      { id: 3, number: 3, species: 'Eiche', greenAreaId: 1, nextInspection: daysFromNow(-5) },
    ]);
    renderWithRouter(<DashboardPage />);

    expect(screen.getByRole('heading', { name: /heute/i })).toBeInTheDocument();
    expect(await screen.findByText('Eiche')).toBeInTheDocument();
    expect(screen.getByText('Buche')).toBeInTheDocument();
    expect(screen.queryByText('Linde')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /1\s*jetzt fällig/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /1\s*jetzt fällig/i })).toHaveAttribute('href', '/trees?filter=now');
    expect(screen.getByRole('button', { name: /nächsten fälligen baum kontrollieren/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /baum in meiner nähe/i })).toHaveAttribute('href', '/trees?sort=distance');
  });

  it('guides new users when there are no trees yet', async () => {
    respond([], []);
    renderWithRouter(<DashboardPage />);
    expect(await screen.findByText(/so legen sie los/i)).toBeInTheDocument();
  });
});
