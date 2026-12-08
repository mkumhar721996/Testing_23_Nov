import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

vi.mock('./api/restaurants', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api/restaurants')>()),
  listRestaurants: vi.fn().mockResolvedValue({ restaurants: [] }),
}));

vi.mock('./home/me-api', () => ({
  fetchMe: async () => ({ firstName: 'Manoj', displayName: 'Manoj Kumhar' }),
}));

vi.mock('./my-work/my-work-api', () => ({
  fetchMyWork: async () => ({
    openDefects: { items: [], total: 0 },
    recentlyUpdated: [],
    hasAnyDefects: false,
    projects: [{ id: 'p1', name: 'Payments portal' }],
  }),
}));

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <App />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  window.location.hash = '#/';
});

describe('App', () => {
  it('lands on Home with the greeting and Recent apps, without the old dashboard', async () => {
    renderAt('/');
    expect(
      await screen.findByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening), Manoj$/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Recent apps' })).toBeInTheDocument();
    for (const name of [/accounts/i, /credit cards/i, /loans/i, /deposits/i, /recent transactions/i]) {
      expect(screen.queryByRole('heading', { name })).toBeNull();
    }
    expect(await screen.findByRole('img', { name: 'Manoj Kumhar, signed in' })).toHaveTextContent('MK');
  });

  it('shows My work at its own hash', async () => {
    window.location.hash = '#/my-work';
    renderAt('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'My work' })).toBeInTheDocument();
  });

  it('opens the create-defect form from the call-to-action', async () => {
    window.location.hash = '#/my-work';
    renderAt('/');
    const [cta] = await screen.findAllByRole('link', { name: 'Create defect' });
    fireEvent.click(cta);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create defect' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toBeInTheDocument();
  });

  it('shows the defect page for a defect route', async () => {
    window.location.hash = '#/defects/d1';
    renderAt('/');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('d1');
  });

  it('shows the Restaurants page with the main nav items', async () => {
    renderAt('/restaurants');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'PProduct',
      'Home',
      'Profile',
      'Leave',
      'Restaurants',
    ]);
    expect(within(nav).queryByRole('link', { name: 'Payslips' })).toBeNull();
    expect(within(nav).queryByRole('link', { name: 'HR documents' })).toBeNull();
    expect(within(nav).getByRole('link', { name: 'Restaurants' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('button', { name: /search|alerts/i })).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Restaurants', level: 1 })).toBeInTheDocument();
  });

  it('has the store glyph in the sprite', () => {
    expect(readFileSync('design/icons.svg', 'utf8')).toContain('id="i-store"');
  });

  it('uses no colour literals in app CSS', () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => {
        const p = join(dir, f);
        return statSync(p).isDirectory() ? walk(p) : p.endsWith('.css') ? [p] : [];
      });
    for (const file of walk('src')) {
      expect(readFileSync(file, 'utf8')).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i);
    }
  });
});
