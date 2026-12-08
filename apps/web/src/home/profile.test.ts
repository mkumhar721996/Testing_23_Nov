import { describe, expect, it } from 'vitest';
import { initialsFor } from './profile';

describe('initialsFor', () => {
  it('uses the first and last words', () => {
    expect(initialsFor('Manoj Kumhar')).toBe('MK');
    expect(initialsFor('anna maria lopez')).toBe('AL');
  });

  it('uses one letter for a single word', () => {
    expect(initialsFor('Manoj')).toBe('M');
  });
});
