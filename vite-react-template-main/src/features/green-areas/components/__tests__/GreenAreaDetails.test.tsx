import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithRouter, screen } from '@/test/test-utils';

const treeFormSpy = vi.fn();
const greenAreaMapSpy = vi.fn();

vi.mock('@/features/trees/forms/TreeForm', () => ({
  default: (props: any) => {
    treeFormSpy(props);
    return <div data-testid="tree-form-mock">TreeForm</div>;
  },
}));

vi.mock('@/features/green-areas/maps/GreenAreaMap', () => ({
  default: (props: any) => {
    greenAreaMapSpy(props);
    return <div data-testid="green-area-map-mock">GreenAreaMap</div>;
  },
}));

import GreenAreaDetails from '../GreenAreaDetails';

const fetchMock = vi.spyOn(global, 'fetch');

describe('GreenAreaDetails', () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  it('renders trees for the selected green area', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([{ id: 1, number: 5, greenAreaId: 1, species: 'Eiche' }]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ id: 1, name: 'Park', latitude: 1, longitude: 2 }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    renderWithRouter(<GreenAreaDetails />, {
      route: '/green-areas/1/Park',
      path: '/green-areas/:greenAreaId/:greenAreaName',
    });

    expect(await screen.findByText(/eiche/i)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/Trees/GetByGreenAreaId/1'),
      expect.any(Object)
    );
  });

  it('toggles tree form and map visibility', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify([]), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ id: 1, name: 'Park', latitude: 1, longitude: 2 }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    renderWithRouter(<GreenAreaDetails />, {
      route: '/green-areas/1/Park',
      path: '/green-areas/:greenAreaId/:greenAreaName',
    });

    const addTreeButton = await screen.findByRole('button', { name: /^baum anlegen$/i });
    await userEvent.click(addTreeButton);
    expect(await screen.findByTestId('tree-form-mock')).toBeInTheDocument();

    // Die Karte ist immer eingebunden (auf großen Bildschirmen neben der Liste); am Handy schaltet der Umschalter.
    const mapToggle = screen.getByRole('tab', { name: /^karte$/i });
    await userEvent.click(mapToggle);
    expect(mapToggle).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByTestId('green-area-map-mock')).toBeInTheDocument();
  });

  it('shows the contact and prepares a reminder email with due trees', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { id: 1, number: 5, greenAreaId: 1, species: 'Eiche', nextInspection: null },
            { id: 2, number: 6, greenAreaId: 1, species: 'Linde', nextInspection: '2999-01-01T00:00:00Z' },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { id: 1, name: 'Park', latitude: 1, longitude: 2, contactName: 'Erika Muster', contactEmail: 'erika@example.org' },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    renderWithRouter(<GreenAreaDetails />, {
      route: '/green-areas/1/Park',
      path: '/green-areas/:greenAreaId/:greenAreaName',
    });

    expect(await screen.findByTestId('green-area-contact')).toHaveTextContent('Erika Muster');
    await screen.findByText(/eiche/i);

    await userEvent.click(screen.getByRole('button', { name: /weitere aktionen/i }));
    await userEvent.click(await screen.findByRole('button', { name: /erinnerungsmail senden/i }));

    const body = (await screen.findByLabelText(/^text$/i)) as HTMLTextAreaElement;
    expect(body.value).toContain('Guten Tag Erika Muster,');
    expect(body.value).toContain('- Baum Nr. 5 (Eiche): Erstkontrolle offen');
    expect(body.value).not.toContain('Linde');

    const link = screen.getByRole('link', { name: /im mailprogramm öffnen/i });
    expect(link.getAttribute('href')).toMatch(/^mailto:erika@example\.org\?subject=/);
  });

});
