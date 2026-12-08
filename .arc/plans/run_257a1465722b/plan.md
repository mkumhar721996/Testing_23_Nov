summary: |
  Let a signed-in customer build and review a single-restaurant cart on top of the restaurant catalogue that
  STORY-016 has now landed. The Operations API gets a `cart` module (GET /cart, POST /cart/items,
  PUT /cart/items/:itemId, DELETE /cart/items/:itemId) behind the existing `AuthGuard`, with every rule (one
  restaurant per cart, quantity changes, 0 removes, subtotal = sum of price x quantity) in a pure
  `CartService` over a `CartRepository` (PostgreSQL, migration `0003_cart.sql`) and a `CartCatalog` that reads
  names, prices and availability from the existing `restaurant` and `menu_item` tables. The Web App adds
  "Add" buttons to the existing menu page, a new cart page, the sign-in prompt and the "Start a new cart?"
  dialog, all calling the API only (ADR-0001, ADR-0002) and living inside the existing `AppShell`. Work is
  TDD: each acceptance criterion gets a failing test first at the lowest layer that can prove it, plus
  supertest and Playwright coverage of the flows that cross layers.

review_focus: |
  IN: cart add/set-quantity/remove/subtotal rules, API-side signed-in enforcement, Postgres persistence of
  carts, and the web changes (Add on the menu, cart page, sign-in and replace-cart dialogs). OUT: checkout,
  delivery/pickup, payment, a real Entra sign-in client in the web app, item options, and any change to the
  catalogue endpoints or tables from STORY-016. Riskiest areas: AC 3 must hold with the UI bypassed (the
  guard refuses, nothing is stored), and the 409 replace-cart flow (the old cart must stay intact until the
  customer confirms with `replaceCart: true`). Deliberate: the cart screens use the existing sidebar
  `AppShell`, not the prototype's top-bar frame; the prototype's restaurant chips, avatar and removal Undo
  toast are not built; the web "Sign in" action is a seam that does nothing until the identity story fills it.

scope:
  - description: |
      API domain. Cart types and `CartService`, pure logic over two ports (no Nest decorators needed to test
      the rules). Signatures:

      ```ts
      // cart.types.ts
      export interface CatalogItem { id: string; name: string; priceCents: number; isAvailable: boolean; restaurantId: string; restaurantName: string }
      export interface CartLineView { itemId: string; name: string; unitPriceCents: number; quantity: number; lineTotalCents: number }
      export interface CartView {
        restaurant: { id: string; name: string } | null;
        lines: CartLineView[];
        itemCount: number;
        subtotalCents: number;
      }
      export class RestaurantConflictError extends Error {
        constructor(readonly currentRestaurant: string, readonly requestedRestaurant: string) { super('cart holds another restaurant'); }
      }
      export class InvalidQuantityError extends Error {}
      export class ItemNotFoundError extends Error {}
      export class ItemUnavailableError extends Error {}

      // cart.repository.ts
      export const CART_REPOSITORY = Symbol('CART_REPOSITORY');
      export interface StoredCart { restaurantId: string | null; lines: { itemId: string; quantity: number }[] }
      export interface CartRepository {
        load(customerId: string): Promise<StoredCart>;
        save(customerId: string, cart: StoredCart): Promise<void>; // replaces the whole cart in one transaction
      }

      // cart-catalog.ts
      export const CART_CATALOG = Symbol('CART_CATALOG');
      export interface CartCatalog { findItems(itemIds: string[]): Promise<CatalogItem[]> }

      // cart.service.ts
      class CartService {
        getCart(customerId: string): Promise<CartView>;
        addItem(customerId: string, itemId: string, opts?: { replaceCart?: boolean }): Promise<CartView>;
        setQuantity(customerId: string, itemId: string, quantity: number): Promise<CartView>; // 0 removes
        removeItem(customerId: string, itemId: string): Promise<CartView>;
      }
      ```

      Rules: adding an item already in the cart raises its quantity by 1, capped at 99; quantity is an integer
      0..99 (anything else throws `InvalidQuantityError`); an unknown itemId throws `ItemNotFoundError`; an
      item with `isAvailable` false throws `ItemUnavailableError` on add; an item from a different restaurant
      than a non-empty cart throws `RestaurantConflictError` and changes nothing unless `replaceCart` is true,
      in which case the cart is cleared first; `setQuantity` on an item not in the cart throws
      `ItemNotFoundError` (except 0, a no-op); `removeItem` of an absent line is a no-op; the view's
      `restaurant` is derived from the lines, so removing the last line leaves `restaurant: null`. Names and
      prices are read from the catalogue at view time, never from the client. Providers use explicit
      `@Inject(Token)` because esbuild under vitest emits no decorator metadata (as `MyWorkController` and
      `RestaurantsService` do).
    files:
      - services/operations-api/src/cart/cart.types.ts
      - services/operations-api/src/cart/cart.repository.ts
      - services/operations-api/src/cart/cart-catalog.ts
      - services/operations-api/src/cart/cart.service.ts
      - services/operations-api/src/cart/cart.service.spec.ts
      - services/operations-api/src/cart/in-memory-cart.repository.ts
      - services/operations-api/src/cart/in-memory-cart-catalog.ts
    rationale: |
      Covers AC 1, 2, 4-9 and 11 at the rule level. Mirrors `my-work` and `restaurants` (service over an
      injected repository, in-memory adapters for unit and e2e tests). `CartCatalog` is its own narrow port
      so the cart does not depend on the shape of `RestaurantMenu`.

  - description: |
      Persistence (ADR-0003). New migration `0003_cart.sql`, applied by the existing `runMigrations`. It only
      adds tables and references the STORY-016 tables (`restaurant`, `menu_item`, both `uuid` keys):

      ```sql
      CREATE TABLE cart (
        customer_id text PRIMARY KEY, -- Entra ID subject, as AuthGuard puts on the request
        restaurant_id uuid NOT NULL REFERENCES restaurant (id) ON DELETE CASCADE,
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE cart_line (
        customer_id text NOT NULL REFERENCES cart (customer_id) ON DELETE CASCADE,
        item_id uuid NOT NULL REFERENCES menu_item (id) ON DELETE CASCADE,
        quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
        added_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (customer_id, item_id)
      );
      ```

      Singular table names follow `0002_restaurant_catalogue.sql`. `PgCartRepository` (`save` runs
      DELETE/INSERT in one transaction; an empty cart deletes the `cart` row; `load` orders lines by
      `added_at, item_id`) and `PgCartCatalog` (one query joining `menu_item`, `menu_category`, `restaurant`
      for the requested ids) use `PG_POOL`. A shared contract spec runs against the in-memory and PostgreSQL
      repositories, following `defect.repository.contract.ts` and `pg-restaurants.repository.spec.ts`
      (skipped unless `TEST_DATABASE_URL` is set); its PostgreSQL rows come from
      `services/operations-api/seeds/dev-restaurants.sql`, so no new seed file or `seed.ts` change.
    files:
      - services/operations-api/migrations/0003_cart.sql
      - services/operations-api/src/cart/pg-cart.repository.ts
      - services/operations-api/src/cart/pg-cart-catalog.ts
      - services/operations-api/src/cart/cart.repository.contract.ts
      - services/operations-api/src/cart/pg-cart.repository.spec.ts
      - services/operations-api/src/cart/in-memory-cart.repository.spec.ts
    rationale: |
      The catalogue now exists, so prices and names come from stored data with real foreign keys. Cascading
      deletes mean a withdrawn menu item or restaurant cannot leave a dangling line.

  - description: |
      API HTTP layer. `CartController` (`@Controller('cart')`, `@UseGuards(AuthGuard)`) takes the customer
      only from `@CurrentCustomerId()`, never from path, query or body (as `MyWorkController`). Routes:
      `GET /cart`, `POST /cart/items` body `{ itemId: string, replaceCart?: boolean }` (201),
      `PUT /cart/items/:itemId` body `{ quantity: number }` (200), `DELETE /cart/items/:itemId` (200); each
      returns the `CartView`. `:itemId` uses `ParseUUIDPipe` as `RestaurantsController` does; a body `itemId`
      that is not a UUID, or a malformed body, gives 400. Error mapping: `RestaurantConflictError` -> 409 with
      `{ code: 'CART_RESTAURANT_CONFLICT', currentRestaurant, requestedRestaurant }`,
      `ItemUnavailableError` -> 409 `{ code: 'ITEM_UNAVAILABLE' }`, `InvalidQuantityError` -> 400,
      `ItemNotFoundError` -> 404. A missing or invalid token is already 401 from `AuthGuard`, and nothing is
      stored (AC 3). Responses carry `Cache-Control: no-store` like the menu endpoints. `CartModule` imports
      `AuthModule` and `DatabaseModule`, binds `CART_REPOSITORY` to `PgCartRepository` and `CART_CATALOG` to
      `PgCartCatalog`, and is added to `AppModule.imports`. `main.ts` already enables CORS for `WEB_ORIGIN`
      (default `http://localhost:5173`), so it is unchanged. The public menu endpoints are unchanged.
    files:
      - services/operations-api/src/cart/cart.controller.ts
      - services/operations-api/src/cart/cart.controller.spec.ts
      - services/operations-api/src/cart/cart.module.ts
      - services/operations-api/src/app.module.ts
      - services/operations-api/test/cart.e2e-spec.ts
    rationale: |
      ADR-0005 and ADR-0010: sign-in is Entra ID only and access is enforced in the API, so the signed-in
      check is the existing `AuthGuard`. The e2e spec follows `test/my-work.e2e-spec.ts`: import `AppModule`,
      override `PG_POOL`, `CART_REPOSITORY`, `CART_CATALOG` and `TOKEN_VERIFIER`.

  - description: |
      Web data layer and session seam. `api/cart.ts` is the only code that calls the cart endpoints (ADR-0001);
      it follows `api/restaurants.ts` (`API_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000'`,
      `cache: 'no-store'`) and adds `Authorization: Bearer <token>` from `getAccessToken()`. A 409 body with
      `CART_RESTAURANT_CONFLICT` maps to a typed result.

      ```ts
      export type AddResult =
        | { status: 'added'; cart: CartView }
        | { status: 'conflict'; currentRestaurant: string; requestedRestaurant: string }
        | { status: 'unavailable' };
      export function getCart(signal?: AbortSignal): Promise<CartView>;
      export function addItem(itemId: string, opts?: { replaceCart?: boolean }): Promise<AddResult>;
      export function setQuantity(itemId: string, quantity: number): Promise<CartView>;
      export function removeItem(itemId: string): Promise<CartView>;
      ```

      `auth/session.ts` keeps `getAccessToken` and `setAccessTokenSource` and gains
      `useSignedIn(): boolean` (resolves `getAccessToken()` in an effect; true when the token is non-empty,
      initially false, so the default empty-string source means signed out) plus `signIn()` and
      `setSignInAction(fn)`, a seam the identity story fills. `lib/money.ts` (`formatCents`) is reused as is.
      `cart/useCart.ts` mirrors `useMyWork` (loading, error, ready, `retry`) and exposes the mutations; it does
      not fetch while signed out.
    files:
      - apps/web/src/api/cart.ts
      - apps/web/src/api/cart.test.ts
      - apps/web/src/auth/session.ts
      - apps/web/src/auth/session.test.ts
      - apps/web/src/cart/types.ts
      - apps/web/src/cart/useCart.ts
    rationale: |
      Reuses the existing token seam and API-client conventions instead of adding a second session concept.

  - description: |
      Web screens, from the approved prototype (`TESTING-23-NOV-STORY-019-design.html`). Both screens use the
      `split` page template (`.page` / `.page-header` / `.page-body`) inside the existing `AppShell`
      (sidebar app shell, per the UI guidelines); the prototype's own `.top`, `.top-bar` and avatar frame is
      NOT ported, because `AppShell` is the project's frame and its sidebar already carries the brand.
      Design tokens are already loaded: `apps/web/src/index.css` lines 2-3 import `../design/tokens.css` and
      `../design/prototype-utils.css`, which define `.card-flush`, `.breadcrumb`, `.divider`, `.modal`,
      `.backdrop`, `.toast`, `.alert-info`, `.alert-danger`, `.empty-state`, `.skeleton`, `.btn-danger`,
      `.btn-lg`, `.input`, `.stack`. Feature CSS is appended to `index.css` as a "Cart screens" section (the
      file's existing pattern), tokens only: `.cart-layout`, `.cart-row`, `.cart-row h3`, `.qty` (with its
      `.btn` and `.input` sizes), `.cart-price`, `.line-total`, `.summary-row`, `.summary-total`,
      `.cart-from`, `.modal h2`, `.modal .actions`, plus the prototype's `max-width: 819px` rules (same
      breakpoint as `.app-shell`), copied token-for-token from the prototype's stylesheet (`--space-1`,
      `--space-2`, `--space-3`, `--space-7`, `--density-padding`, `--density-gap`, `--control-height-lg`,
      `--font-size-sm`, `--font-size-lg`, `--font-size-xl`, `--font-size-2xl`, `--font-weight-medium`,
      `--font-weight-heading`, `--font-family-heading`, `--color-fg-muted`, `--color-border`,
      `--border-width`). The prototype's inline styles become these classes. The prototype's `.skeleton-row`
      and `.menu-row` are NOT redefined: `index.css` already defines `.skeleton-row` (a fixed-height block)
      and `MenuItemRow` already provides `.menu-item`; the cart reuses them.

      Restaurant menu (`pages/MenuPage.tsx`, extended): `MenuItemRow` gains an optional
      `onAdd?: (item: MenuItem) => void` and renders an "Add" `btn-secondary` after the price with
      `aria-label="Add <name> to cart"` (disabled with the existing "Unavailable" badge when
      `isAvailable` is false). The page header gets "View cart (n)" (`btn-secondary`, link to `/cart`, n shown
      only when signed in). Signed in: Add calls `addItem`; a conflict result opens `ReplaceCartDialog`, whose
      "Clear cart and add item" (`btn-danger`) calls `addItem(itemId, { replaceCart: true })` and "Keep current
      cart" closes without a call. Signed out: an `alert alert-info` ("You're browsing without an account.
      Sign in to add items to a cart.") and Add opens `SignInPrompt` with NO API call (AC 3, 10). Existing
      loading, error, not-found and closed-restaurant states stay; the prototype's "Nothing to order right
      now" `.empty-state` shows when every category has no items.

      Cart (`pages/CartPage.tsx`, route `/cart` inside `AppShell`): `h1` "Your cart", breadcrumb "Restaurants /
      Cart" (same `nav.breadcrumb` + `Link` as `MenuPage`), "Add more items" link back to the restaurant of the
      cart (or `/restaurants` when empty). `.cart-layout` with a `section.card.card-flush`
      "From <restaurant>" (note "A cart holds items from one restaurant.") of `.cart-row`s: name `h3`,
      "<price> each", `.qty` group with a minus `btn-secondary` ("Decrease quantity of <name>"),
      `input.input type=number min=0 max=99` labelled "Quantity of <name>", a plus ("Increase quantity of
      <name>"), `.cart-price.line-total`, and a `btn-ghost btn-sm` "Remove <name>" with the `trash` `Icon`;
      and an `aside.card.stack` "Order summary" with "<n> items", `.divider`, "Items subtotal" in
      `.summary-total` with `aria-live="polite"`, and "Continue to checkout" (`btn-primary btn-lg`, disabled,
      with the visible note "Delivery or pickup details and payment come next", since checkout is the next
      story). Typing 0 or pressing minus at 1 removes the line; typed values are clamped to 0..99 before the
      call. States: loading (`.skeleton skeleton-row` blocks inside an `aria-busy` `.cart-layout`), empty
      (`.empty-state` "Your cart is empty" + "Browse the menu" link to `/restaurants`), error (`.alert-danger`
      "We couldn't load your cart" + "Try again"), signed out (`.empty-state` "Sign in to see your cart" with a
      "Sign in" button).

      Dialogs (`SignInPrompt`: "Sign in to add items", buttons "Keep browsing" and "Sign in" calling
      `signIn()`; `ReplaceCartDialog`: "Start a new cart?", body "Your cart has items from <A>. To add <item>
      from <B>, clear the cart and start a new one.") sit on one new small `Dialog` component (nothing in the
      catalogue is a modal): `.modal` + `.backdrop`, `role="dialog"`, `aria-modal`, `aria-labelledby`, Escape
      and backdrop close, focus moved in on open and returned on close. Toasts "<name> added to your cart" and
      "<name> removed from your cart" reuse the existing `ComingSoonToast` (it takes any message and
      auto-dismisses). Icons: only `trash` via the existing `Icon`; minus and plus are text glyphs as in the
      prototype. Copy is sentence case, no exclamation marks. `AppShell`'s header gets a "Cart" text link to
      `/cart` (a header link, not a sidebar item, because `App.test.tsx` fixes the sidebar at brand plus
      Restaurants). `App.tsx` adds `<Route path="/cart" element={<AppShell><CartPage /></AppShell>} />` before
      the catch-all.
    files:
      - apps/web/src/index.css
      - apps/web/src/components/MenuItemRow.tsx
      - apps/web/src/components/AppShell.tsx
      - apps/web/src/pages/MenuPage.tsx
      - apps/web/src/pages/MenuPage.test.tsx
      - apps/web/src/pages/CartPage.tsx
      - apps/web/src/pages/CartPage.test.tsx
      - apps/web/src/cart/Dialog.tsx
      - apps/web/src/cart/SignInPrompt.tsx
      - apps/web/src/cart/ReplaceCartDialog.tsx
      - apps/web/src/App.tsx
      - apps/web/src/App.test.tsx
      - apps/web/e2e/cart.spec.ts
    rationale: |
      Builds the approved screens on the frame and components the app already has. Existing `MenuPage` tests
      keep passing because the default session is signed out and adds nothing unless `onAdd` is wired.

tests:
  - |
    AC 1 (single restaurant). `cart.service.spec.ts`, failing first: an item from restaurant B added to a
    cart holding restaurant A throws and leaves the cart unchanged.
    ```ts
    await service.addItem('c1', 'a1');
    await expect(service.addItem('c1', 'b1')).rejects.toBeInstanceOf(RestaurantConflictError);
    const cart = await service.getCart('c1');
    expect(cart.restaurant).toEqual({ id: 'a', name: 'Trattoria Verde' });
    expect(cart.lines.map((l) => l.itemId)).toEqual(['a1']);
    ```
    `CartPage.test.tsx`: `expect(screen.getByRole('heading', { name: 'From Trattoria Verde' })).toBeInTheDocument()`.
  - |
    AC 2 (signed-in add). `cart.service.spec.ts`:
    ```ts
    await service.addItem('c1', 'a1');
    expect((await service.getCart('c1')).lines).toEqual([expect.objectContaining({ itemId: 'a1', quantity: 1 })]);
    ```
    `test/cart.e2e-spec.ts` (fake verifier accepts `token-me`):
    `await request(app.getHttpServer()).post('/cart/items').set('Authorization', 'Bearer token-me').send({ itemId: ITEM_A1 }).expect(201)`,
    then `GET /cart` returns that line (ITEM_A1 is a fixed UUID constant). `pages/MenuPage.test.tsx`
    (signed in, `vi.mock('../auth/session')` and `vi.mock('../api/cart')`):
    `fireEvent.click(await screen.findByRole('button', { name: 'Add Shoyu ramen to cart' }))` then
    `expect(addItem).toHaveBeenCalledWith('i1')` and the toast reads "Shoyu ramen added to your cart".
  - |
    AC 3 (signed out adds nothing). `test/cart.e2e-spec.ts`:
    `await request(app.getHttpServer()).post('/cart/items').send({ itemId: ITEM_A1 }).expect(401)` and the same
    with `Bearer bogus`; then a signed-in `GET /cart` has `lines: []` and the repository `save` spy was never
    called. `pages/MenuPage.test.tsx` (signed out, the default): after clicking Add,
    `expect(addItem).not.toHaveBeenCalled()`.
  - |
    AC 4 (subtotal shown on review). `CartPage.test.tsx` with lines 12.50 x 1 and 9.00 x 2:
    `expect(screen.getByText('Items subtotal')).toBeInTheDocument(); expect(screen.getByText('$30.50')).toBeInTheDocument();`
    `cart.service.spec.ts`: `expect(cart.subtotalCents).toBe(3050)`.
  - |
    AC 5 (set quantity to 3). `cart.service.spec.ts`:
    `await service.setQuantity('c1', 'a1', 3); expect((await service.getCart('c1')).lines[0].quantity).toBe(3)`.
    `CartPage.test.tsx`:
    `fireEvent.change(screen.getByRole('spinbutton', { name: 'Quantity of Margherita pizza' }), { target: { value: '3' } })`
    then `expect(setQuantity).toHaveBeenCalledWith('a1', 3)` and the input has value 3.
  - |
    AC 6 (subtotal follows quantity). `cart.service.spec.ts`, one item priced 1250:
    `await service.setQuantity('c1', 'a1', 4); expect((await service.getCart('c1')).subtotalCents).toBe(1250 * 4)`.
    Also `await expect(service.setQuantity('c1', 'a1', 100)).rejects.toBeInstanceOf(InvalidQuantityError)`
    for 100, -1 and 1.5, with the cart unchanged; `PUT /cart/items/<uuid>` with `{ quantity: 100 }` returns
    400. `CartPage.test.tsx`: after the change the subtotal region reads `$50.00`.
  - |
    AC 7 (remove). `cart.service.spec.ts`:
    `await service.removeItem('c1', 'a1'); const cart = await service.getCart('c1'); expect(cart.lines).toEqual([]); expect(cart.restaurant).toBeNull()`.
    `test/cart.e2e-spec.ts`: `DELETE /cart/items/<uuid>` returns a cart without that line.
    `CartPage.test.tsx`: click `getByRole('button', { name: 'Remove Margherita pizza' })`, then
    `expect(screen.queryByText('Margherita pizza')).toBeNull()` and "Your cart is empty" is shown.
  - |
    AC 8 (name and quantity listed). `CartPage.test.tsx`, for each line:
    `expect(screen.getByRole('heading', { name: 'Margherita pizza' })).toBeInTheDocument()` and
    `expect(screen.getByRole('spinbutton', { name: 'Quantity of Margherita pizza' })).toHaveValue(2)`.
    `cart.service.spec.ts`: `getCart` lines carry `name` from the catalogue and `quantity` from the repository.
  - |
    AC 9 (different restaurant asks first). `test/cart.e2e-spec.ts`: with item A1 in the cart,
    `POST /cart/items { itemId: ITEM_B1 }` returns 409 with
    `{ code: 'CART_RESTAURANT_CONFLICT', currentRestaurant: 'Trattoria Verde', requestedRestaurant: 'Sakura Ramen' }`
    and `GET /cart` still holds only A1; repeating with `replaceCart: true` returns 201 and a cart holding
    only B1. `pages/MenuPage.test.tsx`: when `addItem` resolves `{ status: 'conflict', ... }`,
    `expect(await screen.findByRole('dialog', { name: 'Start a new cart?' })).toBeInTheDocument()`; clicking
    "Clear cart and add item" calls `addItem('i1', { replaceCart: true })`; clicking "Keep current cart"
    makes no further call and closes the dialog.
  - |
    AC 10 (sign-in prompt). `pages/MenuPage.test.tsx` (signed out): after clicking Add,
    `expect(screen.getByRole('dialog', { name: 'Sign in to add items' })).toBeInTheDocument()`; clicking
    "Sign in" calls `signIn` once; Escape closes the dialog. `e2e/cart.spec.ts` (Playwright, menu endpoints
    mocked with `page.route` as in `e2e/browse.spec.ts`, no token): open `/restaurants/r1`, click
    "Add Shoyu ramen to cart", expect the dialog visible and no request to `**/cart/items`.
  - |
    AC 11 (quantity 0 removes). `cart.service.spec.ts`:
    `await service.setQuantity('c1', 'a1', 0); expect((await service.getCart('c1')).lines).toEqual([])`.
    `CartPage.test.tsx`: `fireEvent.change(quantityInput, { target: { value: '0' } })` then
    `expect(screen.queryByText('Margherita pizza')).toBeNull()`; the minus button at quantity 1 does the same.
  - |
    Repository contract and migration. `cart.repository.contract.ts`, run against the in-memory and the
    PostgreSQL repository: `save` then `load` round-trips lines in added order; saving an empty cart gives
    `restaurantId: null` on the next load; one customer's cart is never returned for another.
    `pg-cart.repository.spec.ts` (skipped without `TEST_DATABASE_URL`) also asserts that
    `expect(await runMigrations(pool)).toEqual([])` on a second run, that `cart_line` rejects quantity 0 and
    100, that `restaurant` and `menu_item` rows seeded by `seeds/dev-restaurants.sql` are still readable
    through `PgRestaurantsRepository` after `0003_cart.sql` runs, and that deleting a `menu_item` removes its
    `cart_line`.
  - |
    Non-AC behaviour the design requires (tested, not new rules): adding an `isAvailable: false` item returns
    409 `ITEM_UNAVAILABLE` and the Add button is disabled; Cart loading renders skeleton blocks inside
    `aria-busy="true"`; Cart error shows "We couldn't load your cart" and "Try again" refetches; signed-out
    Cart shows "Sign in to see your cart" and makes no request; menu with no items shows "Nothing to order
    right now"; `GET /cart` with a non-UUID `:itemId` on PUT returns 400; `App.test.tsx`
    `renderAt('/cart')` shows the "Your cart" heading and the Restaurants page still has exactly two sidebar
    links; the existing "no colour literals in app CSS" test still passes.
  - |
    Verification order for the implementer: before any code, run the baseline
    `cd apps/web && pnpm exec vitest run src/App.test.tsx src/pages/MenuPage.test.tsx` and
    `cd services/operations-api && pnpm exec vitest run src/restaurants`, then `pnpm typecheck` in both
    packages. After each task run only that task's spec, e.g.
    `cd services/operations-api && pnpm exec vitest run --config vitest.config.ts src/cart/cart.service.spec.ts`,
    `cd services/operations-api && pnpm exec vitest run --config vitest.config.e2e.ts test/cart.e2e-spec.ts`,
    `cd apps/web && pnpm exec vitest run src/pages/CartPage.test.tsx`. With a database available, set
    `TEST_DATABASE_URL` and run `src/cart/pg-cart.repository.spec.ts`. Finish with the full project test
    command, then `cd apps/web && pnpm e2e` once.

assumptions_or_open_questions:
  - |
    SIGN-IN CLIENT. The API verifies Entra ID tokens already (`EntraTokenVerifier`, env `ENTRA_TENANT_ID` and
    `ENTRA_API_AUDIENCE`), but `apps/web/src/auth/session.ts` has only a token-source seam whose default
    returns an empty string. The plan treats an empty token as signed out and adds a `signIn` seam that does
    nothing until the identity story supplies one, so the signed-in path is exercised in component and
    supertest tests, not yet in a browser, and the prompt's "Sign in" button has no visible effect in
    production until then.
  - |
    CURRENCY AND MONEY. The prototype formats USD from integer cents; the existing `lib/money.ts` already
    formats USD (`en-US`), which this plan reuses. No other currency is stated anywhere.
  - |
    QUANTITY LIMIT. The prototype caps quantity at 99; the acceptance criteria set no maximum. Assumed 99 in
    the API (validation and the `cart_line` check) and in the web input.
  - |
    DESIGN DEVIATIONS. The prototype's `.top` frame and avatar are replaced by the existing `AppShell` (the
    session exposes no display name for the avatar). The prototype's restaurant chips ("stand-in for
    discovery") are dropped because the real restaurant list and menu pages now exist. The Undo on the
    removal toast is not an acceptance criterion and is not built. The prototype has no cart entry point in
    its frame, so a header "Cart" link is added to `AppShell`; the icon set has no cart glyph, so the link is
    text only (a design-system change if an icon is wanted).
  - |
    ITEM OPTIONS. The item scope mentions item options from the discovery epic; the STORY-016 catalogue has
    no option tables and no acceptance criterion needs them, so options are not modelled.
  - |
    CONCURRENCY. `CartRepository.save` replaces the whole cart in one transaction, so two simultaneous edits
    by the same customer are last-write-wins. Acceptable at the ADR-0006 scale of 200 concurrent users.
  - |
    STALE LINES. A line whose item later becomes unavailable stays in the cart and is shown; availability is
    re-checked on add only. Re-checking before payment belongs to the checkout stories.
  - |
    RETENTION AND SCALE (deferred project-wide questions: how long order, payment and customer data are kept;
    what scale of restaurants, customers and concurrent orders). A cart holds no payment data and is deleted
    when emptied; this story changes neither answer. No cart-expiry job is planned (ADR-0004 would put one in
    the Background Worker); left for the checkout and order stories.

open_questions: []

decisions:
  - decision: Enforce signed-in access for every cart route with the existing AuthGuard and take the customer only from the verified token
    rationale: |
      AC 3 must hold when the UI is bypassed; ADR-0010 puts access control in the API. `MyWorkController`
      already does exactly this.
    alternatives:
      - Hide the Add button for signed-out visitors and trust the client
    durable: false
    scope: api
    status: follows
    follows_adr:
      - ADR-0005
      - ADR-0010
    evidence: []
  - decision: Persist carts in PostgreSQL through a CartRepository port, with cart and cart_line tables keyed to the catalogue tables
    rationale: |
      ADR-0003 keeps application data only in the Relational Database, and the repo has the pg layer,
      migrations and contract-tested repositories to follow.
    alternatives:
      - In-memory repository (lost on restart, wrong with more than one API instance)
    durable: false
    scope: api
    status: follows
    follows_adr:
      - ADR-0003
    evidence: []
  - decision: Reject an add from another restaurant with HTTP 409 and a CART_RESTAURANT_CONFLICT body, and replace the cart only when the request repeats with replaceCart true
    rationale: |
      The old cart must stay intact until the customer confirms (AC 9). A distinct 409 carrying both
      restaurant names lets the web app word the dialog without a second request.
    alternatives:
      - Always replace the cart silently
      - Two endpoints, one to clear and one to add
    durable: true
    scope: api
    status: proposed
    evidence:
      - services/operations-api/src/cart/cart.controller.ts
  - decision: Read names, prices and availability from the catalogue at view time and never accept them from the client
    rationale: |
      A client-supplied price would let a customer set their own subtotal, and the subtotal is what checkout
      will charge.
    alternatives:
      - Snapshot the price into cart_line when the item is added
    durable: true
    scope: api
    status: proposed
    evidence:
      - services/operations-api/src/cart/cart.service.ts
  - decision: Give the cart its own narrow CartCatalog port backed by a join query, instead of reusing RestaurantsService
    rationale: |
      The cart needs prices for a few item ids; `RestaurantRepository.findMenu` loads a whole restaurant menu
      and its shape is owned by STORY-016.
    alternatives:
      - Call RestaurantsService.menu per item
    durable: false
    scope: api
    status: proposed
    evidence: []
  - decision: Build the cart screens inside the existing AppShell and add a header Cart link, not a sidebar item and not the prototype's top-bar frame
    rationale: |
      `AppShell` is the project's frame (UI guidelines: sidebar app shell) and `App.test.tsx` fixes the
      sidebar at brand plus Restaurants. Without a link the cart page would be reachable only from the menu.
    alternatives:
      - Port the prototype's .top frame
      - Add a Cart sidebar item and change App.test.tsx
    durable: false
    scope: web
    status: proposed
    evidence:
      - apps/web/src/components/AppShell.tsx
      - apps/web/src/App.test.tsx
  - decision: Treat an empty access token as signed out in the web app
    rationale: |
      The existing seam in `auth/session.ts` returns an empty string until the identity story lands; reusing
      it avoids a second, competing session concept.
    alternatives:
      - A new auth context with its own client interface
    durable: true
    scope: web
    status: proposed
    evidence:
      - apps/web/src/auth/session.ts

estimated_points: 8

package_dependencies: []

notes: |
  ### Data & rollout

  - **Existing data**: migration `0003_cart.sql` only creates `cart` and `cart_line`; it does not alter
    `restaurant`, `menu_item`, `people`, `defects` or any existing table, so existing rows are untouched. The
    new foreign keys point at existing `uuid` primary keys. `cart.customer_id` has no foreign key (a customer
    is an Entra subject, not a row in `people`).
  - **Backfill / seed**: none. No cart exists before this change. Restaurants and items come from the
    STORY-016 data (`seeds/dev-restaurants.sql` in development); a deployment without them has an empty
    menu and nothing can be added.
  - **Settings**: no new setting. The API uses the existing `DATABASE_URL`, `ENTRA_TENANT_ID`,
    `ENTRA_API_AUDIENCE` and `WEB_ORIGIN`; the web app uses the existing `VITE_API_BASE_URL`.
  - **Provisioning**: nothing beyond what `my-work` already needs (the database and an Entra app
    registration, so a real token can be issued).
  - **Order and rollback**: run `pnpm migrate`, then deploy the API, then the web app. All changes are
    additive; rollback is reverting the deploy, and the two tables may stay in place unused (drop `cart_line`
    then `cart` to remove them).

  ### Shape of the change

  ```mermaid
  flowchart TD
    App[App.tsx routes]:::touched --> CartPage[CartPage]:::touched
    App --> MenuPage[MenuPage and MenuItemRow]:::touched
    Shell[AppShell header link]:::touched --> CartPage
    CartPage -->|REST, bearer token| Ctl[CartController]:::touched
    MenuPage -->|REST, bearer token| Ctl
    MenuPage -->|public menu| Rest[RestaurantsController]:::ctx
    Ctl --> Guard[AuthGuard]:::ctx
    Guard --> Ver[EntraTokenVerifier]:::ctx
    Ctl --> Svc[CartService rules]:::touched
    Svc --> Repo[PgCartRepository]:::touched
    Svc --> Cat[PgCartCatalog]:::touched
    Repo --> Pool[PG_POOL via DatabaseModule]:::ctx
    Cat --> Pool
    Cat -.reads.-> Tables[restaurant and menu_item tables]:::ctx
    Mig[0003_cart.sql]:::touched --> Pool
    AppMod[app.module.ts]:::touched --> Ctl
    classDef touched fill:#f96,color:#000
    classDef ctx fill:#ddd,color:#000
  ```

  The pages and shell link are the new UI; the controller and the existing guard enforce signed-in access;
  the service holds the one-restaurant and subtotal rules; the repository and catalog are the Postgres
  adapters; `app.module.ts` registers the module; the migration adds the tables. The restaurants controller,
  guard, verifier, pool and catalogue tables are existing code the cart reuses.

  ### Design system loading

  `apps/web/src/index.css` lines 2-3 already import `../design/tokens.css` and `../design/prototype-utils.css`,
  and `main.tsx` imports `./index.css`, so no new import is needed. Feature CSS goes in a new "Cart screens"
  section at the end of `index.css`, the file's existing pattern for screen styles, tokens only (listed in
  the screens scope item); `App.test.tsx` already fails any hex or `rgb(` literal in app CSS. The two
  `TEMPORARY EXCEPTION` px values in `index.css` belong to STORY-016 and are not extended. Check the screens
  in light and dark. `design-pack.json` and `design-scenarios.md` are not in the design folder (Glob of
  `runs/run_257a1465722b/designs` found only the HTML and its handoff copy), so the approved HTML was read.

  ### Conventions found in the code

  API unit specs are `src/**/*.spec.ts` (`vitest.config.ts`), e2e are `test/*.e2e-spec.ts`
  (`vitest.config.e2e.ts`), database-backed specs skip without `TEST_DATABASE_URL`. Web tests are
  `src/**/*.test.{ts,tsx}` (jsdom, `src/test-setup.ts`), render pages in `MemoryRouter` and mock the api
  module with `vi.mock`, as `pages/MenuPage.test.tsx` does; interaction uses `fireEvent`
  (`@testing-library/user-event` is not a dependency). Playwright specs sit in `apps/web/e2e` and stub the
  API with `page.route`.
