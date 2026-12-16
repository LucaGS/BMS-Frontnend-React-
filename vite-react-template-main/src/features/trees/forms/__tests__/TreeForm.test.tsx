import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@/test/test-utils';
import TreeForm from '../TreeForm';
import type { Tree } from '@/entities/tree';

vi.mock('@/features/trees/components/TreeLocationPicker', () => ({
  default: () => <div data-testid="tree-location-picker">LocationPicker</div>,
}));

const fetchMock = vi.spyOn(global, 'fetch');

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const fillStepOne = async (number: string) => {
  await userEvent.type(screen.getByLabelText(/^art$/i), 'Ahorn');
  fireEvent.change(screen.getByLabelText(/^nummer$/i), { target: { value: number } });
  fireEvent.change(screen.getByLabelText(/breitengrad/i), { target: { value: '49.1' } });
  fireEvent.change(screen.getByLabelText(/längengrad/i), { target: { value: '8.4' } });
  await userEvent.click(screen.getByRole('button', { name: /^weiter$/i }));
};

const fillStepTwo = async () => {
  fireEvent.change(screen.getByLabelText(/baumhöhe/i), { target: { value: '5' } });
  fireEvent.change(screen.getByLabelText(/kronendurchmesser/i), { target: { value: '3' } });
  fireEvent.change(screen.getByLabelText(/anzahl stämme/i), { target: { value: '1' } });
  await userEvent.selectOptions(screen.getByLabelText(/sicherheitserwartung/i), 'Höher');
  await userEvent.click(screen.getByRole('button', { name: /^weiter$/i }));
};

const submit = async () => {
  const submitButton = await screen.findByRole('button', { name: /baum hinzufügen/i });
  await new Promise((resolve) => setTimeout(resolve, 300));
  await userEvent.click(submitButton);
};

describe('TreeForm', () => {
  const originalGeolocation = navigator.geolocation;

  beforeEach(() => {
    fetchMock.mockReset();
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'geolocation', { value: originalGeolocation, configurable: true });
  });

  it('suggests the next tree number and does not copy the coordinates of the last tree', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ id: 3, greenAreaId: 1, number: 41, species: 'Linde', latitude: 50, longitude: 9 }));

    render(<TreeForm greenAreaId={1} onTreeCreated={vi.fn()} />);

    await waitFor(() => expect(screen.getByLabelText(/^nummer$/i)).toHaveValue(42));
    expect(screen.getByLabelText(/^art$/i)).toHaveValue('Linde');
    expect(screen.getByLabelText(/breitengrad/i)).toHaveValue(null);
  });

  it('takes the current GPS position', async () => {
    fetchMock.mockResolvedValueOnce(new Response('null', { status: 404 }));
    const getCurrentPosition = vi.fn((success: PositionCallback) =>
      success({ coords: { latitude: 49.123456789, longitude: 8.987654321, accuracy: 6.4 } } as GeolocationPosition),
    );
    Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });

    render(<TreeForm greenAreaId={1} onTreeCreated={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: /aktuellen standort übernehmen/i }));

    expect(screen.getByLabelText(/breitengrad/i)).toHaveValue(49.123457);
    expect(screen.getByLabelText(/längengrad/i)).toHaveValue(8.987654);
    expect(screen.getByText(/genauigkeit ca\. 6 m/i)).toBeInTheDocument();
  });

  it('submits tree data and notifies parent on success', async () => {
    const createdTree: Tree = {
      id: 99,
      greenAreaId: 1,
      number: 15,
      species: 'Ahorn',
      latitude: 1,
      longitude: 2,
      treeSizeMeters: 3,
      crownDiameterMeters: 1,
      numberOfTrunks: 1,
      trunkDiameter1: 12.5,
      trunkDiameter2: 0,
      trunkDiameter3: 0,
      trafficSafetyExpectation: 'Höher',
    };
    fetchMock.mockResolvedValueOnce(new Response('null', { status: 404 })).mockResolvedValueOnce(jsonResponse(createdTree));

    const onTreeCreated = vi.fn();
    render(<TreeForm greenAreaId={1} onTreeCreated={onTreeCreated} defaultCenter={[0, 0]} />);

    await fillStepOne('15');
    await fillStepTwo();
    fireEvent.change(screen.getByLabelText(/stammdurchmesser 1/i), { target: { value: '12.5' } });
    await submit();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const [url, requestInit] = fetchMock.mock.calls[1];
    expect(String(url)).toContain('/api/Trees/Create');
    const body = JSON.parse((requestInit as RequestInit).body as string);
    expect(body).toEqual(
      expect.objectContaining({ number: 15, trunkDiameter1: 12.5, trunkDiameter2: 0, trafficSafetyExpectation: 'Höher' }),
    );
    expect(onTreeCreated).toHaveBeenCalledWith(expect.objectContaining({ id: createdTree.id }));
  });

  it('requires at least one trunk diameter greater than zero', async () => {
    fetchMock.mockResolvedValueOnce(new Response('null', { status: 404 }));

    render(<TreeForm greenAreaId={1} onTreeCreated={vi.fn()} />);

    await fillStepOne('1');
    await fillStepTwo();
    await submit();

    expect((await screen.findAllByRole('alert'))[0]).toHaveTextContent(/mindestens einen stammdurchmesser/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
