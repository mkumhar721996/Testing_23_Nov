import { expect, test } from '@playwright/test';

const restaurant = {
  id: 'r1',
  name: 'Harbour Street Noodles',
  cuisine: 'Japanese',
  isOpen: true,
  hoursLabel: 'Open 11:00 to 22:00',
  deliveryFeeCents: 350,
  etaLabel: '25–35 min',
};

test('a signed-out visitor who tries to add an item is asked to sign in and nothing is sent', async ({ page }) => {
  const cartRequests: string[] = [];
  await page.route('**/cart/**', (route) => {
    cartRequests.push(route.request().url());
    return route.abort();
  });
  await page.route('**/restaurants/r1/menu', (route) =>
    route.fulfill({
      json: {
        ...restaurant,
        serviceLocations: ['2000'],
        menuUpdatedAt: new Date().toISOString(),
        categories: [
          { name: 'Ramen', items: [{ id: 'i1', name: 'Shoyu ramen', description: '', priceCents: 1450, isAvailable: true }] },
        ],
      },
    }),
  );

  await page.goto('/restaurants/r1');
  await page.getByRole('button', { name: 'Add Shoyu ramen to cart' }).click();
  await expect(page.getByRole('dialog', { name: 'Sign in to add items' })).toBeVisible();
  expect(cartRequests).toEqual([]);
});
