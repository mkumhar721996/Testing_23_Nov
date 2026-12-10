import { describe, expect, it } from 'vitest';
import type { OptionGroup } from '../api/restaurants';
import { itemTotalCents, missingRequiredGroups } from './itemTotal';

const groups: OptionGroup[] = [
  {
    id: 'size',
    name: 'Size',
    isRequired: true,
    allowMultiple: false,
    choices: [
      { id: 'small', name: 'Small', detail: '', priceAddCents: 0 },
      { id: 'large', name: 'Large', detail: '', priceAddCents: 200 },
    ],
  },
  {
    id: 'extras',
    name: 'Extras',
    isRequired: false,
    allowMultiple: true,
    choices: [{ id: 'cheese', name: 'Extra cheese', detail: '', priceAddCents: 150 }],
  },
];

describe('itemTotalCents', () => {
  it('is the base price when nothing is picked (AC4)', () => {
    expect(itemTotalCents(1000, groups, { extras: [] })).toBe(1000);
  });
  it('adds a required choice add-on (AC5)', () => {
    expect(itemTotalCents(1000, groups, { size: ['large'] })).toBe(1200);
  });
  it('adds an optional extra add-on (AC6)', () => {
    expect(itemTotalCents(1000, groups, { extras: ['cheese'] })).toBe(1150);
  });
  it('adds nothing for a choice with no add-on (AC7)', () => {
    expect(itemTotalCents(1000, groups, { size: ['small'] })).toBe(1000);
  });
  it('ignores unknown choice ids', () => {
    expect(itemTotalCents(1000, groups, { size: ['gone'] })).toBe(1000);
  });
});

describe('missingRequiredGroups', () => {
  it('names the required group with no choice (AC8, AC9)', () => {
    expect(missingRequiredGroups(groups, {}).map((g) => g.name)).toEqual(['Size']);
  });
  it('is empty once every required group has a choice', () => {
    expect(missingRequiredGroups(groups, { size: ['small'] })).toEqual([]);
  });
});
