import { describe, expect, it } from 'vitest';
import { RECENT_APPS } from './shortcuts';

describe('RECENT_APPS', () => {
  it('has the eight shortcuts in order', () => {
    expect(RECENT_APPS.map((s) => s.label)).toEqual([
      'Leave',
      'Compensation',
      'HR documents',
      'Profile',
      'Policies',
      'Payslips',
      'Directory',
      'Org view',
    ]);
  });

  it('opens the screens owned by other epics', () => {
    const dest = Object.fromEntries(RECENT_APPS.map((s) => [s.label, s.to]));
    expect(dest['Leave']).toBe('/leave');
    expect(dest['HR documents']).toBe('/hr-documents');
    expect(dest['Profile']).toBe('/profile');
    expect(dest['Payslips']).toBe('/payslips');
    expect(dest['Compensation']).toBe(dest['Payslips']);
    expect(dest['Policies']).toBe(dest['HR documents']);
    expect(dest['Directory']).toMatch(/^\/profile\//);
    expect(dest['Org view']).toMatch(/^\/profile\//);
  });
});
