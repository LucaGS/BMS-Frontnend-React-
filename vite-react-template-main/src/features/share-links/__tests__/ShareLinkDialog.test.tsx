import { afterEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '@testing-library/react';
import ShareLinkDialog from '../components/ShareLinkDialog';

const existing = {
  id: 7,
  greenAreaId: 3,
  token: 'existingToken',
  createdAt: '2026-12-01T10:00:00Z',
  expiresAt: null,
  lastAccessedAt: '2026-12-10T10:00:00Z',
  accessCount: 4,
  isExpired: false,
};

const json = (status: number, body?: unknown) => ({ ok: status < 300, status, json: async () => body });

describe('ShareLinkDialog', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('lists, creates and withdraws customer links', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(200, [existing]))
      .mockResolvedValueOnce(json(200, { ...existing, id: 8, token: 'newToken', accessCount: 0, lastAccessedAt: null, expiresAt: '2027-12-17T00:00:00Z' }))
      .mockResolvedValueOnce(json(204));
    vi.stubGlobal('fetch', fetchMock);

    render(<ShareLinkDialog greenAreaId={3} greenAreaName="Kita" onClose={() => undefined} />);

    expect(await screen.findByDisplayValue(/\/freigabe\/existingToken$/)).toBeInTheDocument();
    expect(screen.getByText(/4-mal geöffnet/)).toBeInTheDocument();
    expect(fetchMock.mock.calls[0][0]).toContain('/api/ShareLinks/ByGreenArea/3');

    await userEvent.click(screen.getByRole('button', { name: 'Link erstellen' }));
    expect(await screen.findByDisplayValue(/\/freigabe\/newToken$/)).toBeInTheDocument();
    const [createUrl, createInit] = fetchMock.mock.calls[1];
    expect(createUrl).toContain('/api/ShareLinks/Create');
    expect(JSON.parse(createInit.body)).toEqual({ greenAreaId: 3, expiresInDays: 365 });

    const withdrawButtons = screen.getAllByRole('button', { name: 'Zurückziehen' });
    await userEvent.click(withdrawButtons[1]);
    await userEvent.click(screen.getByRole('button', { name: 'Ja, zurückziehen' }));
    expect(fetchMock.mock.calls[2][0]).toContain('/api/ShareLinks/7');
    expect(fetchMock.mock.calls[2][1]).toMatchObject({ method: 'DELETE' });
    expect(screen.queryByDisplayValue(/existingToken/)).not.toBeInTheDocument();
  });
});
