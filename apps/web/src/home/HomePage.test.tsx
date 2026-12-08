import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HomePage from './HomePage';
import type { MeState } from './useMe';

const LABELS = [
  'Leave',
  'Compensation',
  'HR documents',
  'Profile',
  'Policies',
  'Payslips',
  'Directory',
  'Org view',
];

function Probe() {
  return <span data-testid="location">{useLocation().pathname}</span>;
}

function renderHome(me: MeState) {
  return render(
    <MemoryRouter>
      <HomePage me={me} />
      <Probe />
    </MemoryRouter>,
  );
}

const named: MeState = { status: 'ready', firstName: 'Manoj', displayName: 'Manoj Kumhar' };
const nameless: MeState = { status: 'ready', firstName: null, displayName: null };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 0, 5, 9, 0, 0));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('HomePage', () => {
  it('greets the employee by first name', () => {
    renderHome(named);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Good morning, Manoj');
  });

  it('greets with no name when none is on record', () => {
    renderHome(nameless);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Good morning$/);
  });

  it('shows no banking content', () => {
    renderHome(named);
    for (const name of [/accounts/i, /cards/i, /loans/i, /deposits/i, /recent transactions/i]) {
      expect(screen.queryByRole('heading', { name })).toBeNull();
    }
  });

  it.each([named, nameless])('shows exactly the eight shortcuts', (me) => {
    renderHome(me);
    const row = within(screen.getByRole('region', { name: 'Recent apps' }));
    expect(row.getAllByRole('link').map((a) => a.textContent)).toEqual(LABELS);
  });

  it.each([
    ['Leave', '/leave'],
    ['Compensation', '/payslips'],
    ['HR documents', '/hr-documents'],
    ['Profile', '/profile'],
    ['Policies', '/hr-documents'],
    ['Payslips', '/payslips'],
    ['Directory', '/profile/directory'],
    ['Org view', '/profile/org'],
  ])('opens the %s destination', (label, path) => {
    renderHome(named);
    fireEvent.click(screen.getByRole('link', { name: label }));
    expect(screen.getByTestId('location')).toHaveTextContent(path);
  });

  it('shows a loading state without shortcuts', () => {
    const { container } = renderHome({ status: 'loading' });
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(container.querySelectorAll('.skeleton').length).toBeGreaterThanOrEqual(9);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });
});
