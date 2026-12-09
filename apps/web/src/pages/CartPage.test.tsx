import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCart, removeItem, setQuantity } from '../api/cart';
import { useSignedIn } from '../auth/session';
import type { CartView } from '../cart/types';
import CartPage from './CartPage';

vi.mock('../api/cart');
vi.mock('../auth/session', () => ({ useSignedIn: vi.fn(), signIn: vi.fn() }));

const restaurant = { id: 'r1', name: 'Trattoria Verde' };
const empty: CartView = { restaurant: null, lines: [], itemCount: 0, subtotalCents: 0 };
const two: CartView = {
  restaurant,
  itemCount: 3,
  subtotalCents: 3050,
  lines: [
    { itemId: 'a1', name: 'Margherita pizza', unitPriceCents: 1250, quantity: 1, lineTotalCents: 1250 },
    { itemId: 'a2', name: 'Tiramisu', unitPriceCents: 900, quantity: 2, lineTotalCents: 1800 },
  ],
};
const one = (quantity: number): CartView => ({
  restaurant,
  itemCount: quantity,
  subtotalCents: 1250 * quantity,
  lines: [
    { itemId: 'a1', name: 'Margherita pizza', unitPriceCents: 1250, quantity, lineTotalCents: 1250 * quantity },
  ],
});

const renderCart = () =>
  render(
    <MemoryRouter>
      <CartPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(useSignedIn).mockReturnValue(true);
});

describe('CartPage', () => {
  it('lists every item with name and quantity from one restaurant (AC 1, 8)', async () => {
    vi.mocked(getCart).mockResolvedValue(two);
    renderCart();
    expect(await screen.findByRole('heading', { name: 'From Trattoria Verde' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Margherita pizza' })).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'Quantity of Margherita pizza' })).toHaveValue(1);
    expect(screen.getByRole('heading', { name: 'Tiramisu' })).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'Quantity of Tiramisu' })).toHaveValue(2);
  });

  it('shows the items subtotal (AC 4)', async () => {
    vi.mocked(getCart).mockResolvedValue(two);
    renderCart();
    expect(await screen.findByText('Items subtotal')).toBeInTheDocument();
    expect(screen.getByText('$30.50')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue to checkout' })).toBeDisabled();
  });

  it('sets the quantity to 3 and shows the new subtotal (AC 5, 6)', async () => {
    vi.mocked(getCart).mockResolvedValue(one(1));
    vi.mocked(setQuantity).mockResolvedValue(one(3));
    renderCart();
    const input = await screen.findByRole('spinbutton', { name: 'Quantity of Margherita pizza' });
    fireEvent.change(input, { target: { value: '3' } });
    expect(setQuantity).toHaveBeenCalledWith('a1', 3);
    expect(await screen.findByDisplayValue('3')).toBeInTheDocument();
    expect(screen.getByText('$37.50', { selector: '.summary-total' })).toBeInTheDocument();
  });

  it('clamps a typed quantity to 99 before the call', async () => {
    vi.mocked(getCart).mockResolvedValue(one(1));
    vi.mocked(setQuantity).mockResolvedValue(one(99));
    renderCart();
    const input = await screen.findByRole('spinbutton', { name: 'Quantity of Margherita pizza' });
    fireEvent.change(input, { target: { value: '150' } });
    expect(setQuantity).toHaveBeenCalledWith('a1', 99);
  });

  it('steps the quantity with plus', async () => {
    vi.mocked(getCart).mockResolvedValue(one(1));
    vi.mocked(setQuantity).mockResolvedValue(one(2));
    renderCart();
    fireEvent.click(await screen.findByRole('button', { name: 'Increase quantity of Margherita pizza' }));
    expect(setQuantity).toHaveBeenCalledWith('a1', 2);
  });

  it('removes the item when quantity is set to 0 or minus is pressed at 1 (AC 11)', async () => {
    vi.mocked(getCart).mockResolvedValue(one(1));
    vi.mocked(setQuantity).mockResolvedValue(empty);
    renderCart();
    fireEvent.change(await screen.findByRole('spinbutton', { name: 'Quantity of Margherita pizza' }), {
      target: { value: '0' },
    });
    expect(setQuantity).toHaveBeenCalledWith('a1', 0);
    expect(await screen.findByText('Your cart is empty')).toBeInTheDocument();
    expect(screen.queryByText('Margherita pizza')).toBeNull();
  });

  it('decreases to 0 with minus at quantity 1', async () => {
    vi.mocked(getCart).mockResolvedValue(one(1));
    vi.mocked(setQuantity).mockResolvedValue(empty);
    renderCart();
    fireEvent.click(await screen.findByRole('button', { name: 'Decrease quantity of Margherita pizza' }));
    expect(setQuantity).toHaveBeenCalledWith('a1', 0);
    expect(await screen.findByText('Your cart is empty')).toBeInTheDocument();
  });

  it('removes an item and says so (AC 7)', async () => {
    vi.mocked(getCart).mockResolvedValue(one(1));
    vi.mocked(removeItem).mockResolvedValue(empty);
    renderCart();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Margherita pizza' }));
    expect(removeItem).toHaveBeenCalledWith('a1');
    expect(await screen.findByText('Your cart is empty')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Margherita pizza' })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Margherita pizza removed from your cart');
  });

  it('shows skeleton blocks while loading', () => {
    vi.mocked(getCart).mockReturnValue(new Promise(() => undefined));
    const { container } = renderCart();
    expect(container.querySelector('.cart-layout')).toHaveAttribute('aria-busy', 'true');
    expect(container.querySelectorAll('.skeleton').length).toBeGreaterThan(0);
  });

  it('shows an error with Try again that refetches', async () => {
    vi.mocked(getCart).mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(two);
    renderCart();
    expect(await screen.findByText("We couldn't load your cart")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'From Trattoria Verde' })).toBeInTheDocument();
    expect(getCart).toHaveBeenCalledTimes(2);
  });

  it('links an empty cart to the restaurants', async () => {
    vi.mocked(getCart).mockResolvedValue(empty);
    renderCart();
    const link = await screen.findByRole('link', { name: 'Browse the menu' });
    expect(link).toHaveAttribute('href', '/restaurants');
  });

  it('asks a signed-out visitor to sign in and makes no request', () => {
    vi.mocked(useSignedIn).mockReturnValue(false);
    renderCart();
    expect(screen.getByText('Sign in to see your cart')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(getCart).not.toHaveBeenCalled();
  });
});
