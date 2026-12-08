import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError, getMenu, type RestaurantMenu } from '../api/restaurants';
import { addItem, getCart } from '../api/cart';
import { signIn, useSignedIn } from '../auth/session';
import type { CartView } from '../cart/types';
import MenuPage from './MenuPage';

vi.mock('../api/restaurants', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/restaurants')>()),
  getMenu: vi.fn(),
}));
const mocked = vi.mocked(getMenu);

vi.mock('../api/cart');
vi.mock('../auth/session', () => ({ useSignedIn: vi.fn(), signIn: vi.fn() }));

const emptyCart: CartView = { restaurant: null, lines: [], itemCount: 0, subtotalCents: 0 };
const withRamen: CartView = {
  restaurant: { id: 'r1', name: 'Harbour Street Noodles' },
  itemCount: 1,
  subtotalCents: 1450,
  lines: [{ itemId: 'i1', name: 'Shoyu ramen', unitPriceCents: 1450, quantity: 1, lineTotalCents: 1450 }],
};

const menu: RestaurantMenu = {
  id: 'r1',
  name: 'Harbour Street Noodles',
  cuisine: 'Japanese',
  isOpen: true,
  hoursLabel: 'Open 11:00 to 22:00',
  deliveryFeeCents: 350,
  etaLabel: '25–35 min',
  serviceLocations: ['2000', '2010'],
  menuUpdatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  categories: [
    {
      name: 'Ramen',
      items: [
        { id: 'i1', name: 'Shoyu ramen', description: 'Soy broth', priceCents: 1450, isAvailable: true },
        { id: 'i2', name: 'Spicy tonkotsu ramen', description: '', priceCents: 1650, isAvailable: false },
      ],
    },
  ],
};

function renderMenu() {
  return render(
    <MemoryRouter initialEntries={['/restaurants/r1']}>
      <Routes>
        <Route path="/restaurants/:id" element={<MenuPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mocked.mockReset();
  vi.mocked(addItem).mockReset();
  vi.mocked(getCart).mockReset().mockResolvedValue(emptyCart);
  vi.mocked(signIn).mockReset();
  vi.mocked(useSignedIn).mockReturnValue(false);
});

describe('MenuPage cart', () => {
  const clickAdd = async (name = 'Shoyu ramen') =>
    fireEvent.click(await screen.findByRole('button', { name: `Add ${name} to cart` }));

  it('adds the item for a signed-in customer (AC 2)', async () => {
    vi.mocked(useSignedIn).mockReturnValue(true);
    mocked.mockResolvedValue(menu);
    vi.mocked(addItem).mockResolvedValue({ status: 'added', cart: withRamen });
    renderMenu();
    await clickAdd();
    expect(addItem).toHaveBeenCalledWith('i1');
    expect(await screen.findByText('Shoyu ramen added to your cart')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View cart (1)' })).toHaveAttribute('href', '/cart');
  });

  it('adds nothing and shows the sign-in prompt for a signed-out visitor (AC 3, 10)', async () => {
    mocked.mockResolvedValue(menu);
    renderMenu();
    expect(await screen.findByText(/You're browsing without an account/)).toBeInTheDocument();
    await clickAdd();
    expect(addItem).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Sign in to add items' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(signIn).toHaveBeenCalledOnce();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('asks before replacing the cart and clears it on confirm (AC 9)', async () => {
    vi.mocked(useSignedIn).mockReturnValue(true);
    mocked.mockResolvedValue(menu);
    vi.mocked(addItem).mockResolvedValueOnce({
      status: 'conflict',
      currentRestaurant: 'Trattoria Verde',
      requestedRestaurant: 'Harbour Street Noodles',
    });
    renderMenu();
    await clickAdd();
    expect(await screen.findByRole('dialog', { name: 'Start a new cart?' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Your cart has items from Trattoria Verde. To add Shoyu ramen from Harbour Street Noodles, clear the cart and start a new one.',
      ),
    ).toBeInTheDocument();
    vi.mocked(addItem).mockResolvedValueOnce({ status: 'added', cart: withRamen });
    fireEvent.click(screen.getByRole('button', { name: 'Clear cart and add item' }));
    expect(addItem).toHaveBeenLastCalledWith('i1', { replaceCart: true });
    expect(await screen.findByText('Shoyu ramen added to your cart')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the current cart without another call', async () => {
    vi.mocked(useSignedIn).mockReturnValue(true);
    mocked.mockResolvedValue(menu);
    vi.mocked(addItem).mockResolvedValue({
      status: 'conflict',
      currentRestaurant: 'Trattoria Verde',
      requestedRestaurant: 'Harbour Street Noodles',
    });
    renderMenu();
    await clickAdd();
    fireEvent.click(await screen.findByRole('button', { name: 'Keep current cart' }));
    expect(addItem).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('disables Add for an unavailable item', async () => {
    mocked.mockResolvedValue(menu);
    renderMenu();
    expect(await screen.findByRole('button', { name: 'Add Spicy tonkotsu ramen to cart' })).toBeDisabled();
  });

  it('says so when no category has items', async () => {
    mocked.mockResolvedValue({ ...menu, categories: [{ name: 'Ramen', items: [] }] });
    renderMenu();
    expect(await screen.findByText('Nothing to order right now')).toBeInTheDocument();
  });
});

describe('MenuPage', () => {
  it('shows the menu with no sign-in (AC2, AC4)', async () => {
    mocked.mockResolvedValue(menu);
    renderMenu();
    expect(await screen.findByRole('heading', { name: 'Harbour Street Noodles' })).toBeInTheDocument();
    expect(mocked).toHaveBeenCalledWith('r1');
    expect(screen.getByRole('heading', { name: 'Ramen' })).toBeInTheDocument();
    expect(screen.getByText('$14.50')).toBeInTheDocument();
    expect(screen.queryByText(/sign in$/i)).not.toBeInTheDocument();
    expect(screen.getByText('Serves 2000, 2010')).toBeInTheDocument();
    expect(screen.getByText('Menu updated 2 hours ago.')).toBeInTheDocument();
  });

  it('marks an unavailable item and keeps it listed (AC8)', async () => {
    mocked.mockResolvedValue(menu);
    renderMenu();
    const row = (await screen.findByText('Spicy tonkotsu ramen')).closest('li')!;
    expect(within(row).getByText('Unavailable')).toBeInTheDocument();
    expect(row).toHaveAttribute('data-unavailable', 'true');
    const available = screen.getByText('Shoyu ramen').closest('li')!;
    expect(within(available).queryByText('Unavailable')).not.toBeInTheDocument();
  });

  it('fetches on every mount (AC3)', async () => {
    mocked.mockResolvedValue(menu);
    const first = renderMenu();
    await screen.findByRole('heading', { name: 'Harbour Street Noodles' });
    first.unmount();
    renderMenu();
    await screen.findByRole('heading', { name: 'Harbour Street Noodles' });
    expect(mocked).toHaveBeenCalledTimes(2);
  });

  it('warns when the restaurant is closed but still shows the menu', async () => {
    mocked.mockResolvedValue({ ...menu, isOpen: false });
    renderMenu();
    expect(await screen.findByText(/This restaurant is closed right now\./)).toBeInTheDocument();
    expect(screen.getByText('Shoyu ramen')).toBeInTheDocument();
  });

  it('shows a loading state', () => {
    mocked.mockReturnValue(new Promise(() => undefined));
    renderMenu();
    expect(screen.getByRole('status', { name: 'Loading menu' })).toBeInTheDocument();
  });

  it('shows an error and retries', async () => {
    mocked.mockRejectedValueOnce(new Error('boom'));
    renderMenu();
    expect(await screen.findByText("We couldn't load this menu.")).toBeInTheDocument();
    mocked.mockResolvedValue(menu);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Harbour Street Noodles' })).toBeInTheDocument();
  });

  it('shows not found for an unknown restaurant', async () => {
    mocked.mockRejectedValue(new NotFoundError('missing'));
    renderMenu();
    expect(await screen.findByRole('heading', { name: "We couldn't find that restaurant" })).toBeInTheDocument();
  });
});
