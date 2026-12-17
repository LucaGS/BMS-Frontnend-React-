import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, within } from '@/test/test-utils';
import { resetSettings } from '@/shared/settings/settingsStore';
import PublicSharePage from '../pages/PublicSharePage';
import { area, inspection, tree } from './fixtures';

const mockFetch = (response: { status: number; body?: unknown }) => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: response.status >= 200 && response.status < 300,
    status: response.status,
    json: async () => response.body,
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const renderPage = () => renderWithRouter(<PublicSharePage />, { route: '/freigabe/tok123', path: '/freigabe/:token' });

describe('PublicSharePage', () => {
  beforeEach(() => resetSettings());
  afterEach(() => {
    vi.unstubAllGlobals();
    resetSettings();
  });

  it('loads the area without login and leads with a plain verdict', async () => {
    const fetchMock = mockFetch({
      status: 200,
      body: area([
        tree({ id: 1, number: 1 }),
        tree({
          id: 2,
          number: 2,
          species: 'Eiche',
          inspections: [
            inspection({
              isSafeForTraffic: false,
              measures: [{ name: 'Totholz entfernen', description: 'über dem Spielplatz' }],
              findings: [{ section: 'crown', key: 'deadwood', description: 'Starkast' }],
            }),
          ],
        }),
      ]),
    });

    renderPage();

    expect(await screen.findByText('1 von 2 Bäumen ist nicht verkehrssicher.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Kita Sonnenschein' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/api/Public/Share/tok123'), expect.anything());
    const [, init] = fetchMock.mock.calls[0];
    expect(init?.headers).toBeUndefined();

    // Dringendster Baum steht oben, aufklappen zeigt Maßnahmen und Befunde.
    const list = screen.getByRole('list', { name: 'Ihre Bäume' });
    const rows = within(list).getAllByRole('button', { name: /^Baum \d/ });
    expect(rows[0]).toHaveAccessibleName(/Baum 2: Eiche/);
    const unsafeButton = rows[0];
    await userEvent.click(unsafeButton);
    const panel = document.getElementById(unsafeButton.getAttribute('aria-controls')!)!;
    expect(within(panel).getByRole('heading', { name: 'Empfohlene Maßnahmen' })).toBeInTheDocument();
    expect(within(panel).getByText('Totholz entfernen')).toBeInTheDocument();
    expect(within(panel).getByText('Totholz')).toBeInTheDocument();
    expect(within(panel).getByText('Starkast')).toBeInTheDocument();
  });

  it('filters to trees that need work', async () => {
    mockFetch({
      status: 200,
      body: area([
        tree({ id: 1, number: 1, species: 'Linde' }),
        tree({ id: 2, number: 2, species: 'Ahorn', inspections: [inspection({ measures: [{ name: 'Kronenpflege', description: '' }] })] }),
      ]),
    });
    renderPage();
    await screen.findByText('Bei 1 von 2 Bäumen gibt es etwas zu tun.');

    await userEvent.click(screen.getByRole('button', { name: /Zu tun/ }));
    const trees = within(screen.getByRole('list', { name: 'Ihre Bäume' })).getAllByRole('button', { name: /^Baum \d/ });
    expect(trees).toHaveLength(1);
    expect(within(trees[0]).getByText('Ahorn')).toBeInTheDocument();
  });

  it('explains an invalid or withdrawn link', async () => {
    mockFetch({ status: 404 });
    renderPage();
    expect(await screen.findByText('Dieser Link ist nicht mehr gültig.')).toBeInTheDocument();
  });

  it('switches to English', async () => {
    mockFetch({ status: 200, body: area([tree()]) });
    renderPage();
    await screen.findByText('Ihr Baum ist in Ordnung.');
    await userEvent.click(screen.getByRole('button', { name: 'EN' }));
    expect(await screen.findByText('Your tree is in good order.')).toBeInTheDocument();
  });
});
