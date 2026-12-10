import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError, getItem, type MenuItemDetail } from '../api/restaurants';
import ItemPage from './ItemPage';

vi.mock('../api/restaurants', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/restaurants')>()),
  getItem: vi.fn(),
}));
const mocked = vi.mocked(getItem);

const item: MenuItemDetail = {
  id: 'i3',
  name: 'Margherita',
  description: 'Tomato and mozzarella',
  priceCents: 1000,
  isAvailable: true,
  restaurantId: 'r1',
  restaurantName: "Luigi's Pizza",
  optionGroups: [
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
  ],
};

function renderItem() {
  return render(
    <MemoryRouter initialEntries={['/restaurants/r1/items/i3']}>
      <Routes>
        <Route path="/restaurants/:id/items/:itemId" element={<ItemPage />} />
        <Route path="/restaurants/:id" element={<p>Menu page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

const total = () => screen.getByText('Item total').nextElementSibling;

beforeEach(() => {
  mocked.mockReset();
  mocked.mockResolvedValue(item);
});

describe('ItemPage', () => {
  it('shows the item details (AC1)', async () => {
    renderItem();
    expect(await screen.findByRole('heading', { name: 'Margherita' })).toBeInTheDocument();
    expect(mocked).toHaveBeenCalledWith('r1', 'i3');
    expect(screen.getByText('Tomato and mozzarella')).toBeInTheDocument();
    expect(screen.getByText("Luigi's Pizza")).toBeInTheDocument();
    expect(screen.getByText('$10.00', { selector: '.menu-item-price' })).toBeInTheDocument();
  });

  it('goes back to the menu', async () => {
    renderItem();
    fireEvent.click(await screen.findByRole('button', { name: "Back to Luigi's Pizza menu" }));
    expect(screen.getByText('Menu page')).toBeInTheDocument();
  });

  it('marks Size required (AC2) and Extras optional (AC3)', async () => {
    renderItem();
    const size = await screen.findByRole('group', { name: /Size/ });
    expect(within(size).getByText('Required')).toBeInTheDocument();
    const extras = screen.getByRole('group', { name: /Extras/ });
    expect(within(extras).getByText('Optional')).toBeInTheDocument();
    expect(within(extras).getByLabelText(/Extra cheese/)).toBeInTheDocument();
  });

  it('updates the item total as choices change (AC4-AC7)', async () => {
    renderItem();
    await screen.findByRole('heading', { name: 'Margherita' });
    expect(total()).toHaveTextContent('$10.00');
    fireEvent.click(screen.getByLabelText(/Large/));
    expect(total()).toHaveTextContent('$12.00');
    fireEvent.click(screen.getByLabelText(/Small/));
    expect(total()).toHaveTextContent('$10.00');
    fireEvent.click(screen.getByLabelText(/Extra cheese/));
    expect(total()).toHaveTextContent('$11.50');
    fireEvent.click(screen.getByLabelText(/Extra cheese/));
    expect(total()).toHaveTextContent('$10.00');
  });

  it('does not continue without the required choice (AC8)', async () => {
    renderItem();
    await screen.findByRole('heading', { name: 'Margherita' });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.queryByText(/Adding to the cart is coming soon/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Small/));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText(/Adding to the cart is coming soon/)).toBeInTheDocument();
  });

  it('names Size as the missing choice, focuses it and clears on pick (AC9)', async () => {
    renderItem();
    await screen.findByRole('heading', { name: 'Margherita' });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    const alert = within(screen.getByRole('group', { name: /Size/ })).getByRole('alert');
    expect(alert).toHaveTextContent('Size is required. Choose a size to continue.');
    expect(screen.getByLabelText(/Small/)).toHaveFocus();
    fireEvent.click(screen.getByLabelText(/Small/));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a loading state', () => {
    mocked.mockReturnValue(new Promise(() => undefined));
    renderItem();
    expect(screen.getByRole('status', { name: 'Loading item details' })).toBeInTheDocument();
  });

  it('shows an error and retries', async () => {
    mocked.mockReset();
    mocked.mockRejectedValueOnce(new Error('boom'));
    mocked.mockResolvedValue(item);
    renderItem();
    expect(await screen.findByText("We couldn't load this item.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Margherita' })).toBeInTheDocument();
  });

  it('shows not found for an unknown item', async () => {
    mocked.mockReset();
    mocked.mockRejectedValue(new NotFoundError('missing'));
    renderItem();
    expect(await screen.findByRole('heading', { name: "We couldn't find that item" })).toBeInTheDocument();
  });
});
