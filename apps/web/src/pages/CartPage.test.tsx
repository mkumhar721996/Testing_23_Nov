import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  RestaurantClosedError,
  checkoutCart,
  getCart,
  saveCartNote,
  setItemQuantity,
  type Cart,
} from '../api/cart';
import CartPage from './CartPage';

vi.mock('../api/cart', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/cart')>()),
  getCart: vi.fn(),
  setItemQuantity: vi.fn(),
  saveCartNote: vi.fn(),
  checkoutCart: vi.fn(),
  removeFromCart: vi.fn(),
  addToCart: vi.fn(),
}));

const restaurant = {
  id: 'r1',
  name: 'Napoli Corner',
  cuisine: 'Italian',
  isOpen: true,
  hoursLabel: 'Open until 22:00',
  deliveryFeeCents: 350,
};

function cart(overrides: Partial<Cart> = {}): Cart {
  return {
    id: 'c1',
    restaurant,
    items: [
      {
        menuItemId: 'i1',
        name: 'Shoyu ramen',
        description: 'Soy broth',
        priceCents: 1450,
        addedPriceCents: 1450,
        quantity: 2,
        lineTotalCents: 2900,
      },
      {
        menuItemId: 'i2',
        name: 'Pork gyoza',
        description: '',
        priceCents: 600,
        addedPriceCents: 600,
        quantity: 1,
        lineTotalCents: 600,
      },
    ],
    removed: [],
    note: '',
    itemCount: 3,
    subtotalCents: 3500,
    deliveryFeeCents: 350,
    totalCents: 3850,
    ...overrides,
  };
}

function renderCart(state?: unknown) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/cart', state }]}>
      <Routes>
        <Route path="/cart" element={<CartPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.mocked(getCart).mockReset();
  vi.mocked(setItemQuantity).mockReset();
  vi.mocked(saveCartNote).mockReset();
  vi.mocked(checkoutCart).mockReset();
});

describe('CartPage', () => {
  it('lists each item with quantity and price (AC5)', async () => {
    vi.mocked(getCart).mockResolvedValue(cart());
    renderCart();
    const row = await screen.findByRole('listitem', { name: /Shoyu ramen/ });
    expect(within(row).getByLabelText('Quantity')).toHaveTextContent('2');
    expect(within(row).getByText('$29.00')).toBeInTheDocument();
    expect(within(row).getByText('$14.50 each')).toBeInTheDocument();
  });

  it('shows one delivery fee and no tax, service fee, tip or minimum (AC4, AC6)', async () => {
    vi.mocked(getCart).mockResolvedValue(cart());
    renderCart();
    await screen.findByText('Order summary');
    expect(screen.getAllByText('Delivery fee')).toHaveLength(1);
    expect(screen.getByText('$38.50')).toBeInTheDocument();
    expect(screen.queryByText(/tax|service fee|tip|minimum order/i)).toBeNull();
  });

  it('shows the current price with a badge when it changed (AC7)', async () => {
    const base = cart();
    vi.mocked(getCart).mockResolvedValue(
      cart({ items: [{ ...base.items[0], priceCents: 1550, addedPriceCents: 1450 }] }),
    );
    renderCart();
    expect(await screen.findByText('Price updated from $14.50')).toBeInTheDocument();
    expect(screen.getByText('$15.50 each')).toBeInTheDocument();
  });

  it('tells the customer an unavailable item was removed (AC12)', async () => {
    vi.mocked(getCart).mockResolvedValue(cart({ removed: [{ menuItemId: 'i9', name: 'Tiramisu' }] }));
    renderCart();
    expect(await screen.findByRole('alert')).toHaveTextContent('Tiramisu was removed');
  });

  it('keeps items and blocks Place order when closed (AC13, AC14)', async () => {
    vi.mocked(getCart).mockResolvedValue(cart({ restaurant: { ...restaurant, isOpen: false } }));
    renderCart();
    expect(await screen.findByText('Napoli Corner is closed')).toBeInTheDocument();
    expect(screen.getByRole('listitem', { name: /Shoyu ramen/ })).toBeInTheDocument();
    const place = screen.getByRole('button', { name: 'Place order' });
    expect(place).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(place);
    expect(checkoutCart).not.toHaveBeenCalled();
    expect(screen.getByText("Napoli Corner is closed, so the order can't be placed yet.")).toBeInTheDocument();
  });

  it('re-renders the closed state when checkout reports a closed restaurant (AC14)', async () => {
    vi.mocked(getCart)
      .mockResolvedValueOnce(cart())
      .mockResolvedValueOnce(cart({ restaurant: { ...restaurant, isOpen: false } }));
    vi.mocked(checkoutCart).mockRejectedValue(new RestaurantClosedError('closed'));
    renderCart();
    fireEvent.click(await screen.findByRole('button', { name: 'Place order' }));
    expect(await screen.findByText("Napoli Corner is closed, so the order can't be placed yet.")).toBeInTheDocument();
    expect(screen.queryByText('Checkout is coming soon.')).toBeNull();
  });

  it('shows the coming-soon toast when the order can be placed', async () => {
    vi.mocked(getCart).mockResolvedValue(cart());
    vi.mocked(checkoutCart).mockResolvedValue({ ready: true });
    renderCart();
    fireEvent.click(await screen.findByRole('button', { name: 'Place order' }));
    expect(await screen.findByText('Checkout is coming soon.')).toBeInTheDocument();
  });

  it('changes a quantity through the API', async () => {
    vi.mocked(getCart).mockResolvedValue(cart());
    const updated = cart();
    updated.items[0] = { ...updated.items[0], quantity: 3, lineTotalCents: 4350 };
    vi.mocked(setItemQuantity).mockResolvedValue(updated);
    renderCart();
    fireEvent.click(await screen.findByRole('button', { name: 'Increase quantity of Shoyu ramen' }));
    await waitFor(() => expect(setItemQuantity).toHaveBeenCalledWith('i1', 3));
    expect(await screen.findByText('$43.50')).toBeInTheDocument();
  });

  it('saves one note and shows it with the cart (AC3)', async () => {
    vi.mocked(getCart).mockResolvedValue(cart());
    vi.mocked(saveCartNote).mockResolvedValue(cart({ note: 'No onions' }));
    renderCart();
    fireEvent.change(await screen.findByLabelText('Note to the restaurant (optional)'), {
      target: { value: 'No onions' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
    expect(await screen.findByText('No onions', { selector: 'p' })).toBeInTheDocument();
    expect(saveCartNote).toHaveBeenCalledWith('No onions');
    expect(screen.getByText('Your note is sent with the order.')).toBeInTheDocument();
  });

  it('shows the empty state with a link to browse restaurants', async () => {
    vi.mocked(getCart).mockResolvedValue(cart({ restaurant: null, items: [], itemCount: 0 }));
    renderCart();
    expect(await screen.findByText('Your cart is empty')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse restaurants' })).toHaveAttribute('href', '/restaurants');
  });

  it('shows a loading state', () => {
    vi.mocked(getCart).mockReturnValue(new Promise(() => undefined));
    renderCart();
    expect(screen.getByRole('status')).toHaveTextContent('Checking prices and availability');
  });

  it('shows an error and retries', async () => {
    vi.mocked(getCart).mockRejectedValueOnce(new Error('boom'));
    renderCart();
    expect(await screen.findByText("We couldn't check your cart")).toBeInTheDocument();
    vi.mocked(getCart).mockResolvedValue(cart());
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Order summary')).toBeInTheDocument();
  });

  it('shows the refused state from router state (AC8)', async () => {
    vi.mocked(getCart).mockResolvedValue(cart());
    renderCart({ refused: { name: 'Pad thai', restaurant: 'Harbour Noodle Bar' } });
    const alert = await screen.findByText("Pad thai wasn't added");
    expect(alert.closest('.alert')).toHaveTextContent('Your cart is unchanged');
  });
});
