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
  it('lands on My work without the old dashboard content', async () => {
    renderAt('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'My work' })).toBeInTheDocument();
    expect(screen.queryByText(/Good (morning|afternoon|evening)/)).toBeNull();
    expect(screen.queryByRole('region', { name: 'Credit cards' })).toBeNull();
    expect(screen.queryByRole('list', { name: /Recent transactions/ })).toBeNull();
  });

  it('opens the create-defect form from the call-to-action', async () => {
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

  it('shows the Restaurants page with a single nav item', async () => {
    renderAt('/restaurants');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getAllByRole('link')).toHaveLength(2); // brand + Restaurants
    expect(within(nav).getByRole('link', { name: 'Restaurants' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('button', { name: /search|alerts/i })).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Restaurants', level: 1 })).toBeInTheDocument();
  });

  it('shows the cart page at /cart inside the shell with a header Cart link', async () => {
    renderAt('/cart');
    expect(await screen.findByRole('heading', { name: 'Your cart', level: 1 })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getAllByRole('link')).toHaveLength(2);
    const cartLink = screen.getByRole('link', { name: 'Cart' });
    expect(cartLink).toHaveAttribute('href', '/cart');
    expect(cartLink.closest('.app-header')).not.toBeNull();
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
