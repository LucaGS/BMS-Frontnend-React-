import { describe, expect, it } from 'vitest';
import { getMappableTrees } from '../mapPoints';
import { tree } from './fixtures';

describe('getMappableTrees', () => {
  it('drops trees without coordinates or far away from the area', () => {
    const near = tree({ id: 1, latitude: 49.66, longitude: 8.99 });
    const swapped = tree({ id: 2, latitude: 8.99, longitude: 49.66 });
    const none = tree({ id: 3, latitude: 0, longitude: 0 });
    expect(getMappableTrees([near, swapped, none], [49.659, 8.996]).map((t) => t.id)).toEqual([1]);
  });

  it('uses the median tree position when the area has no centre', () => {
    const a = tree({ id: 1, latitude: 49.66, longitude: 8.99 });
    const b = tree({ id: 2, latitude: 49.661, longitude: 8.991 });
    const c = tree({ id: 3, latitude: 49.662, longitude: 8.992 });
    const far = tree({ id: 4, latitude: 8.99, longitude: 49.66 });
    expect(getMappableTrees([a, b, c, far], null).map((t) => t.id)).toEqual([1, 2, 3]);
  });
});
