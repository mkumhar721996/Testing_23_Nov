import { describe, expect, it } from 'vitest';
import { greetingFor } from './greeting';

describe('greetingFor', () => {
  it('greets by time of day with the first name', () => {
    expect(greetingFor(9, 'Manoj')).toBe('Good morning, Manoj');
    expect(greetingFor(14, 'Manoj')).toBe('Good afternoon, Manoj');
    expect(greetingFor(20, 'Manoj')).toBe('Good evening, Manoj');
  });

  it('greets without a name when none is on record', () => {
    expect(greetingFor(9, null)).toBe('Good morning');
    expect(greetingFor(9, '   ')).toBe('Good morning');
  });
});
