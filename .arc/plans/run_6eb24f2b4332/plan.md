summary: |
  Let a signed-in customer build and review a single-restaurant cart. The Operations API gets a `cart`
  module (GET /cart, POST /cart/items, PUT /cart/items/:itemId, DELETE /cart/items/:itemId) behind the
  existing `AuthGuard`, with every business rule (one restaurant per cart, quantity changes, 0 removes,
  subtotal = sum of price x quantity) in a pure `CartService` over two ports, `CartRepository` (PostgreSQL,
  per ADR-0003) and `CatalogPort` (restaurants and priced menu items). The discovery epic has not landed
  (no restaurant or menu code or tables exist), so this plan adds the minimal `restaurants` and `menu_items`
  tables, a public read-only menu endpoint, and seed rows from the approved design, to be replaced when
  discovery arrives. The Web App gets the design's two screens (Restaurant menu, Cart), the sign-in prompt
  and the "Start a new cart?" dialog, calling the API only (ADR-0001, ADR-0002). Work is TDD: each
  acceptance criterion gets a failing test first at the lowest layer that can prove it, plus supertest and
  Playwright coverage of the cross-layer flows.

review_focus: |
  IN: cart add/set-quantity/remove/subtotal rules, API-side signed-in enforcement, Postgres persistence of
  carts, minimal catalog tables and public menu endpoint, and the design's menu, cart, sign-in and
  replace-cart screens. OUT: checkout, delivery/pickup, payment, a real Entra sign-in client in the web app,
  item options, and the full discovery catalog. Riskiest areas: AC 3 must hold with the UI bypassed (the
  guard, not the UI, refuses), and the 409 replace-cart flow (the old cart must stay intact until the
  customer confirms with `replaceCart: true`). Deliberate: the `restaurants`/`menu_items` tables are a
  stand-in for discovery; the design's avatar and removal Undo toast are not built; the web sign-in action
  is a seam that does nothing until the identity story supplies one.

scope:
  - description: |
      API domain. Cart types and `CartService`, pure logic over two ports, no Nest decorators needed to test
      it. Signatures:

      ```ts
      // cart.types.ts
      export interface CatalogItem { id: string; name: string; description: string; priceCents: number; restaurantId: string; restaurantName: string }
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

      // cart.repository.ts
      export const CART_REPOSITORY = Symbol('CART_REPOSITORY');
      export interface StoredCart { restaurantId: string | null; lines: { itemId: string; quantity: number }[] }
      export interface CartRepository {
        load(customerId: string): Promise<StoredCart>;
        save(customerId: string, cart: StoredCart): Promise<void>; // replaces the whole cart in one transaction
      }

      // catalog.port.ts
      export const CATALOG = Symbol('CATALOG');
      export interface CatalogPort {
        findItems(itemIds: string[]): Promise<CatalogItem[]>;
        listRestaurants(): Promise<{ id: string; name: string }[]>;
        listMenu(restaurantId: string): Promise<{ restaurant: { id: string; name: string }; items: CatalogItem[] } | null>;
      }

      // cart.service.ts
      class CartService {
        getCart(customerId: string): Promise<CartView>;
        addItem(customerId: string, itemId: string, opts?: { replaceCart?: boolean }): Promise<CartView>;
        setQuantity(customerId: string, itemId: string, quantity: number): Promise<CartView>; // 0 removes
        removeItem(customerId: string, itemId: string): Promise<CartView>;
      }
      ```

      Rules: adding an item already in the cart raises its quantity by 1, capped at 99; quantity is an
      integer 0..99 (anything else throws `InvalidQuantityError`); an unknown or unavailable itemId throws
      `ItemNotFoundError`; an item from a different restaurant than a non-empty cart throws
      `RestaurantConflictError` and changes nothing unless `replaceCart` is true, in which case the cart is
      cleared first; `setQuantity` on an item not in the cart throws `ItemNotFoundError` (except 0, a no-op);
      `removeItem` of an absent line is a no-op; removing the last line leaves `restaurant: null`. Names and
      prices are read from the catalog at view time, never taken from the client. Nest providers use explicit
      `@Inject(Token)` because esbuild under vitest emits no decorator metadata (same as `MyWorkController`).
    files:
      - services/operations-api/src/cart/cart.types.ts
      - services/operations-api/src/cart/cart.repository.ts
      - services/operations-api/src/cart/catalog.port.ts
      - services/operations-api/src/cart/cart.service.ts
      - services/operations-api/src/cart/cart.service.spec.ts
      - services/operations-api/src/cart/in-memory-cart.repository.ts
      - services/operations-api/src/cart/in-memory-catalog.ts
    rationale: |
      Covers AC 1, 2, 4-9, 11 at the rule level. Mirrors `my-work` (service over an injected repository,
      in-memory adapter for unit and e2e tests). The in-memory catalog is a test fixture only.

  - description: |
      Persistence (ADR-0003). New migration `0002_cart.sql`, applied by the existing `runMigrations`:

      ```sql
      CREATE TABLE restaurants (id text PRIMARY KEY, name text NOT NULL);
      CREATE TABLE menu_items (
        id text PRIMARY KEY,
        restaurant_id text NOT NULL REFERENCES restaurants (id),
        name text NOT NULL,
        description text NOT NULL DEFAULT '',
        price_cents integer NOT NULL CHECK (price_cents >= 0),
        available boolean NOT NULL DEFAULT true
      );
      CREATE TABLE carts (
        customer_id text PRIMARY KEY, -- Entra ID subject, as people.id
        restaurant_id text NOT NULL REFERENCES restaurants (id),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE cart_lines (
        customer_id text NOT NULL REFERENCES carts (customer_id) ON DELETE CASCADE,
        item_id text NOT NULL REFERENCES menu_items (id),
        quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
        added_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (customer_id, item_id)
      );
      CREATE INDEX menu_items_restaurant_idx ON menu_items (restaurant_id);
      ```

      `PgCartRepository` (`save` runs DELETE/INSERT in one transaction; an empty cart deletes the `carts`
      row; `load` orders lines by `added_at, item_id`) and `PgCatalog` read these tables through `PG_POOL`.
      A shared contract spec runs against both the in-memory and PostgreSQL repositories, following
      `defect.repository.contract.ts` and `pg-defect.repository.spec.ts` (skipped unless
      `TEST_DATABASE_URL` is set). `seed.ts` also inserts the design's two restaurants and eight items
      idempotently (`ON CONFLICT DO NOTHING`).
    files:
      - services/operations-api/migrations/0002_cart.sql
      - services/operations-api/src/cart/pg-cart.repository.ts
      - services/operations-api/src/cart/pg-catalog.ts
      - services/operations-api/src/cart/cart.repository.contract.ts
      - services/operations-api/src/cart/pg-cart.repository.spec.ts
      - services/operations-api/src/cart/in-memory-cart.repository.spec.ts
      - services/operations-api/src/db/seed.ts
    rationale: |
      The repo now has a PostgreSQL layer (`DatabaseModule`, `migrate.ts`, `PgDefectRepository`), so carts
      are persisted there rather than in memory. Restaurants and menu items do not exist anywhere yet; the
      minimal tables are the smallest thing that lets prices and names come from stored data until the
      discovery epic replaces them (see open questions).

  - description: |
      API HTTP layer. `CartController` (`@Controller('cart')`, `@UseGuards(AuthGuard)`) takes the customer
      only from `@CurrentCustomerId()`, never from path, query or body (as `MyWorkController`). Routes:
      `GET /cart`, `POST /cart/items` body `{ itemId: string, replaceCart?: boolean }` (201),
      `PUT /cart/items/:itemId` body `{ quantity: number }` (200), `DELETE /cart/items/:itemId` (200);
      each returns the `CartView`. Error mapping: `RestaurantConflictError` -> 409 with body
      `{ code: 'CART_RESTAURANT_CONFLICT', currentRestaurant, requestedRestaurant }`,
      `InvalidQuantityError` and a malformed body -> 400, `ItemNotFoundError` -> 404; a missing or invalid
      token is already 401 from `AuthGuard`, and nothing is stored (AC 3). `CatalogController` is public:
      `GET /restaurants` and `GET /restaurants/:id/menu` (`{ restaurant, items: [{ id, name, description,
      priceCents }] }`, 404 for an unknown restaurant). `CartModule` imports `AuthModule` and
      `DatabaseModule`, binds `CART_REPOSITORY` to `PgCartRepository` and `CATALOG` to `PgCatalog`, and is
      added to `AppModule.imports`. `main.ts` already enables CORS for `WEB_ORIGIN`, so it is unchanged.
    files:
      - services/operations-api/src/cart/cart.controller.ts
      - services/operations-api/src/cart/cart.controller.spec.ts
      - services/operations-api/src/cart/catalog.controller.ts
      - services/operations-api/src/cart/cart.module.ts
      - services/operations-api/src/app.module.ts
      - services/operations-api/test/cart.e2e-spec.ts
    rationale: |
      ADR-0005 and ADR-0010: sign-in is Entra ID only and access is enforced in the API, so the signed-in
      check lives in the existing `AuthGuard`. The e2e spec follows `test/my-work.e2e-spec.ts`: import
      `AppModule`, override `PG_POOL`, `CART_REPOSITORY`, `CATALOG` and `TOKEN_VERIFIER`.

  - description: |
      Web data layer and session seam. `cart/cart-api.ts` is the only code that calls the cart and menu
      endpoints (ADR-0001), base URL `import.meta.env.VITE_API_BASE_URL`, bearer token from
      `getAccessToken()` as `my-work-api.ts` does; a 409 body maps to a typed conflict result.

      ```ts
      export type AddResult = { status: 'added'; cart: CartView } | { status: 'conflict'; currentRestaurant: string; requestedRestaurant: string };
      export function fetchCart(signal?: AbortSignal): Promise<CartView>;
      export function addItem(itemId: string, opts?: { replaceCart?: boolean }): Promise<AddResult>;
      export function setQuantity(itemId: string, quantity: number): Promise<CartView>;
      export function removeItem(itemId: string): Promise<CartView>;
      export function fetchRestaurants(signal?: AbortSignal): Promise<RestaurantSummary[]>;
      export function fetchMenu(restaurantId: string, signal?: AbortSignal): Promise<MenuResponse>;
      ```

      `auth/session.ts` keeps `getAccessToken` and `setAccessTokenSource`, and gains
      `useSignedIn(): boolean` (true when the token is non-empty; empty string means signed out, the
      current default) and `signIn()` with `setSignInAction(fn)`, a seam the identity story fills.
      `cart/money.ts` formats integer cents with `Intl.NumberFormat(undefined, { style: 'currency',
      currency: 'USD' })`. `cart/useCart.ts` mirrors `useMyWork` (loading, error, ready, `retry`) and adds
      the mutations. Routes: `routes.ts` gains `{ name: 'restaurants'; id?: string }` for
      `#/restaurants` and `#/restaurants/:id`, and `{ name: 'cart' }` for `#/cart`.
    files:
      - apps/web/src/cart/types.ts
      - apps/web/src/cart/cart-api.ts
      - apps/web/src/cart/cart-api.test.ts
      - apps/web/src/cart/money.ts
      - apps/web/src/cart/money.test.ts
      - apps/web/src/cart/useCart.ts
      - apps/web/src/auth/session.ts
      - apps/web/src/routes.ts
      - apps/web/src/routes.test.ts
      - apps/web/.env.example
    rationale: |
      Follows `my-work/my-work-api.ts`, `useMyWork.ts` and `routes.ts`. The session seam is extended, not
      replaced, so the identity story can plug in Entra without touching the cart code.

  - description: |
      Web screens, from the approved design (`TESTING-23-NOV-STORY-019-design.html`). Both screens use the
      `split` page template (`.page` / `.page-header` / `.page-body`) inside the existing
      `<main className="dashboard-content">` wrapper and existing `TopBar` (as `MyWorkPage`). Design
      tokens are already loaded: `apps/web/src/index.css` lines 2-3 import `../design/tokens.css` and
      `../design/prototype-utils.css`; those define `.card-flush`, `.chip`, `.breadcrumb`, `.divider`,
      `.modal`, `.backdrop`, `.toast`, `.alert-info`, `.alert-danger`, `.empty-state`, `.skeleton`,
      `.btn-danger`, `.input`, so nothing is re-imported. `cart/cart.css` (imported by the two pages,
      as `MyWorkPage` imports `dashboard.css`) holds only the feature classes the design defines in its own
      stylesheet: `.menu-row`, `.menu-row h3`, `.price`, `.cart-layout`, `.cart-row`, `.qty`,
      `.line-total`, `.summary-row`, `.summary-total`, `.skeleton-row`, `.modal h2`, `.modal .actions`,
      and its `max-width: 819px` rules, copied token-for-token (`--space-*`, `--density-*`,
      `--color-*`, `--control-height-lg`, `--font-size-*`, `--border-width`). The design's inline styles
      (`margin:0;font-size:var(--font-size-xl)`, etc.) become classes in `cart.css` on the same tokens. The
      design's `.top*` classes are NOT ported: the existing `TopBar` already provides the header, and
      `dashboard.css` already owns `.top-bar`.

      Restaurant menu (`RestaurantMenuPage`): breadcrumb "Restaurants / <name>", `h1` the restaurant name,
      "View cart (n)" `btn-secondary` link to `#/cart` (signed in only), a `chip` toolbar
      (`role="group"`, `aria-pressed`) built from `fetchRestaurants`, and a `card card-flush` of
      `.menu-row`s: name `h3`, description, `.price`, and an "Add" `btn-secondary` with
      `aria-label="Add <name> to cart"`. Signed in: Add calls `addItem`; on a conflict result it opens
      `ReplaceCartDialog`, whose "Clear cart and add item" (`btn-danger`) calls
      `addItem(itemId, { replaceCart: true })` and "Keep current cart" closes without a call. Signed out:
      an `alert alert-info` ("You're browsing without an account. Sign in to add items to a cart."), and
      Add opens `SignInPrompt` with NO API call. States: loading (`.skeleton` rows, `aria-busy`), empty
      (`.empty-state` "Nothing to order right now", "Back to the menu" becomes a link to pick another
      restaurant), error (`.alert-danger` with "Try again").

      Cart (`CartPage`, route `#/cart`): `h1` "Your cart", "Add more items" link back to the menu;
      `.cart-layout` with a `section.card.card-flush` "From <restaurant>" (note "A cart holds items from one
      restaurant.") of `.cart-row`s (name `h3`, "<price> each", `.qty` group with minus `btn-secondary`
      "Decrease quantity of <name>", `input.input type=number min=0 max=99` labelled "Quantity of <name>",
      plus "Increase quantity of <name>", `.price.line-total`, and `btn-ghost btn-sm` "Remove <name>" with
      the `#i-trash` icon, `aria-hidden`), and an `aside.card.stack` "Order summary" with "<n> items",
      `.divider`, "Items subtotal" in `.summary-total` with `aria-live="polite"`, and "Continue to checkout"
      (`btn-primary btn-lg`, `disabled`, with the visible note "Delivery or pickup details and payment come
      next", since checkout is the next story). Typing 0 or pressing minus at 1 removes the line; typed
      values are clamped to 0..99 before the call. States: loading (`.skeleton-row` inside an
      `aria-busy` `.cart-layout`), empty (`.empty-state` "Your cart is empty" + "Browse the menu"), error
      (`.alert-danger role=alert` "We couldn't load your cart" + "Try again"), signed out (sign-in prompt
      state with the "Sign in" action, since the cart needs an account).

      Dialogs (`SignInPrompt`: "Sign in to add items", buttons "Keep browsing" / "Sign in" calling
      `signIn()`; `ReplaceCartDialog`: "Start a new cart?", body "Your cart has items from <A>. To add
      <item> from <B>, clear the cart and start a new one.") use `.modal` + `.backdrop` with
      `role="dialog"`, `aria-modal`, `aria-labelledby`, Escape and backdrop close, focus moved in on open
      and returned on close. Toasts "<name> added to your cart" / "<name> removed from your cart" reuse the
      existing `ComingSoonToast` component (it takes any `message` and auto-dismisses). Icons: only `trash`
      from the project sprite via the existing `IconSprite`; the minus and plus are text glyphs as in the
      design. Copy is sentence case, no exclamation marks. `TopBar` gains two text links, "Restaurants"
      (`#/restaurants`) and "Cart" (`#/cart`), so the screens are reachable; `App.tsx` renders the new
      routes. Light and dark are checked by using tokens only (no literals).
    files:
      - apps/web/src/cart/cart.css
      - apps/web/src/cart/RestaurantMenuPage.tsx
      - apps/web/src/cart/RestaurantMenuPage.test.tsx
      - apps/web/src/cart/CartPage.tsx
      - apps/web/src/cart/CartPage.test.tsx
      - apps/web/src/cart/SignInPrompt.tsx
      - apps/web/src/cart/ReplaceCartDialog.tsx
      - apps/web/src/cart/Dialog.tsx
      - apps/web/src/components/TopBar.tsx
      - apps/web/src/components/TopBar.test.tsx
      - apps/web/src/App.tsx
      - apps/web/src/App.test.tsx
      - apps/web/e2e/cart.spec.ts
    rationale: |
      Builds the approved design on the existing app frame. `Dialog.tsx` is the one small shared piece
      (focus handling, Escape, backdrop) used by both dialogs; no catalogue component covers a modal.
      `App.test.tsx` gets cases for the two new routes; existing assertions still hold.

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
    `await request(app.getHttpServer()).post('/cart/items').set('Authorization', 'Bearer token-me').send({ itemId: 'a1' }).expect(201)`,
    then `GET /cart` returns that line. `RestaurantMenuPage.test.tsx` (signed in):
    `fireEvent.click(screen.getByRole('button', { name: 'Add Margherita pizza to cart' }))` then
    `expect(addItem).toHaveBeenCalledWith('a1')`, and the toast reads "Margherita pizza added to your cart".
  - |
    AC 3 (signed out adds nothing). `cart.controller.spec.ts` / e2e:
    `await request(app.getHttpServer()).post('/cart/items').send({ itemId: 'a1' }).expect(401)` and the same
    with `Bearer bogus`; then a signed-in `GET /cart` has `lines: []` and the repository's `save` was never
    called. `RestaurantMenuPage.test.tsx` (signed out): after clicking Add,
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
    for 100, -1 and 1.5, with the cart unchanged; `PUT /cart/items/a1` with `{ quantity: 100 }` returns 400.
    `CartPage.test.tsx`: after the change the subtotal region reads `$50.00`.
  - |
    AC 7 (remove). `cart.service.spec.ts`:
    `await service.removeItem('c1', 'a1'); const cart = await service.getCart('c1'); expect(cart.lines).toEqual([]); expect(cart.restaurant).toBeNull()`.
    `test/cart.e2e-spec.ts`: `DELETE /cart/items/a1` returns a cart without that line.
    `CartPage.test.tsx`: click `getByRole('button', { name: 'Remove Margherita pizza' })`, then
    `expect(screen.queryByText('Margherita pizza')).toBeNull()` and "Your cart is empty" is shown.
  - |
    AC 8 (name and quantity listed). `CartPage.test.tsx`, for each line:
    `expect(screen.getByRole('heading', { name: 'Margherita pizza' })).toBeInTheDocument()` and
    `expect(screen.getByRole('spinbutton', { name: 'Quantity of Margherita pizza' })).toHaveValue(2)`.
    `cart.service.spec.ts`: `getCart` lines carry `name` from the catalog and `quantity` from the repository.
  - |
    AC 9 (different restaurant asks first). `test/cart.e2e-spec.ts`: with `a1` in the cart,
    `POST /cart/items { itemId: 'b1' }` returns 409 with
    `{ code: 'CART_RESTAURANT_CONFLICT', currentRestaurant: 'Trattoria Verde', requestedRestaurant: 'Sakura Ramen' }`
    and `GET /cart` still holds only `a1`; repeating with `replaceCart: true` returns 201 and a cart holding
    only `b1`. `RestaurantMenuPage.test.tsx`: when `addItem` resolves `{ status: 'conflict', ... }`,
    `expect(await screen.findByRole('dialog', { name: 'Start a new cart?' })).toBeInTheDocument()`; clicking
    "Clear cart and add item" calls `addItem('b1', { replaceCart: true })`; clicking "Keep current cart"
    makes no further call and closes the dialog.
  - |
    AC 10 (sign-in prompt). `RestaurantMenuPage.test.tsx` (signed out): after clicking Add,
    `expect(screen.getByRole('dialog', { name: 'Sign in to add items' })).toBeInTheDocument()`; clicking
    "Sign in" calls the `signIn` seam once; Escape closes the dialog. `e2e/cart.spec.ts` (Playwright, menu
    endpoints mocked with `page.route`, no token): open `#/restaurants/a`, click Add, expect the dialog
    visible and no request to `**/cart/items`.
  - |
    AC 11 (quantity 0 removes). `cart.service.spec.ts`:
    `await service.setQuantity('c1', 'a1', 0); expect((await service.getCart('c1')).lines).toEqual([])`.
    `CartPage.test.tsx`: `fireEvent.change(quantityInput, { target: { value: '0' } })` then
    `expect(screen.queryByText('Margherita pizza')).toBeNull()`; the minus button at quantity 1 does the same.
  - |
    Repository contract (both implementations). `cart.repository.contract.ts`: `save` then `load` round-trips
    lines in added order; saving an empty cart leaves `restaurantId: null`; one customer's cart is never
    returned for another. `pg-cart.repository.spec.ts` also asserts the `cart_lines` check rejects quantity
    0 and 100 (skipped without `TEST_DATABASE_URL`).
  - |
    Non-AC states the design requires (tested, not new behaviour): Cart loading renders `.skeleton-row` inside
    `aria-busy="true"`; Cart error shows "We couldn't load your cart" and "Try again" refetches; Menu empty
    shows "Nothing to order right now"; `GET /restaurants/unknown/menu` returns 404; money helper
    `formatCents(3050)` returns `$30.50`; `TopBar` renders the "Restaurants" and "Cart" links;
    `parseRoute('#/cart')` is `{ name: 'cart' }`.
  - |
    Verification order for the implementer: before any code, run the baseline
    `cd apps/web && pnpm exec vitest run src/App.test.tsx` and
    `cd services/operations-api && pnpm exec vitest run src/my-work/my-work.service.spec.ts`, then
    `pnpm typecheck` in both packages. After each task run only that task's spec, e.g.
    `cd services/operations-api && pnpm exec vitest run --config vitest.config.ts src/cart/cart.service.spec.ts`,
    `cd services/operations-api && pnpm exec vitest run --config vitest.config.e2e.ts test/cart.e2e-spec.ts`,
    `cd apps/web && pnpm exec vitest run src/cart/CartPage.test.tsx`. With a database available, set
    `TEST_DATABASE_URL` and run `src/cart/pg-cart.repository.spec.ts`. Finish with the full project test
    command, then `cd apps/web && pnpm e2e` once.

assumptions_or_open_questions:
  - |
    DISCOVERY EPIC NOT PRESENT. The item says options and prices come from discovery, but Glob of
    `services/operations-api/src`, its `migrations/` and `apps/web/src` found no restaurant, menu or catalog
    code or table. This plan adds minimal `restaurants` and `menu_items` tables and a public menu endpoint
    (see open_questions). Item options (size, extras) are not modelled: no acceptance criterion needs them.
  - |
    SIGN-IN CLIENT. The API verifies Entra ID tokens already (`EntraTokenVerifier`, env `ENTRA_TENANT_ID`
    and `ENTRA_API_AUDIENCE`), but `apps/web/src/auth/session.ts` has only a token-source seam whose default
    returns an empty string. The plan treats an empty token as signed out and adds a `signIn` seam that does
    nothing until the identity story supplies one, so the signed-in path is exercised in component and
    supertest tests, not yet in a browser. The Sign in button in the prompt therefore has no visible effect
    in production until then.
  - |
    CURRENCY AND MONEY. The design formats USD from integer cents; no currency is given in the item or ADRs.
    Assumed USD, integer cents, formatting in the web layer only.
  - |
    QUANTITY LIMIT. The design caps quantity at 99; the acceptance criteria set no maximum. Assumed 99 in the
    API (validation and the `cart_lines` check constraint) and in the web input.
  - |
    DESIGN DEVIATIONS. The design's header shows an avatar with the person's initials; the existing `TopBar`
    has none and the session seam exposes no display name, so it is not built. The design's "Undo" on the
    removal toast is not an acceptance criterion and is not built. The design's restaurant chips are labelled
    a stand-in for discovery; they are kept, fed by `GET /restaurants`.
  - |
    CONCURRENCY. `CartRepository.save` replaces the whole cart in one transaction, so two simultaneous edits
    by the same customer are last-write-wins. Acceptable at the ADR-0006 scale of 200 concurrent users, since
    one customer rarely edits a cart from two places at once.
  - |
    RETENTION AND SCALE (deferred project-wide questions: how long order, payment and customer data are kept;
    what scale of restaurants, customers and concurrent orders). A cart holds no payment data and is
    deleted when emptied; this story does not change either answer. No cart-expiry job is planned (ADR-0004
    would put one in the Background Worker); left for the checkout and order stories.

open_questions:
  - question: Should this story create the minimal restaurants and menu_items tables, or wait for the discovery epic's catalog?
    options:
      - Create minimal tables and seed rows here
      - Wait for the discovery epic
    recommendation: Create minimal tables and seed rows here
    rationale: |
      The cart cannot show names or prices, or enforce one restaurant, without stored restaurants and items,
      and discovery has not landed. The tables are small and sit behind `CatalogPort`, so discovery can
      replace `PgCatalog` and migrate the tables without touching `CartService`. Waiting would block this
      story entirely.
    durable: true

decisions:
  - decision: Enforce signed-in access for every cart route with the existing AuthGuard and take the customer only from the verified token
    rationale: |
      AC 3 must hold when the UI is bypassed; ADR-0010 puts access control in the API. `MyWorkController`
      already does this, so the cart follows it.
    alternatives:
      - Hide the Add button for signed-out visitors and trust the client
    durable: false
    scope: api
    status: follows
    follows_adr:
      - ADR-0005
      - ADR-0010
    evidence: []
  - decision: Persist carts in PostgreSQL through a CartRepository port, with carts and cart_lines tables
    rationale: |
      ADR-0003 keeps application data only in the Relational Database, and the repo already has the pg layer,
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
      The old cart must stay intact until the customer confirms (AC 9). A distinct 409 with both restaurant
      names lets the web app word the dialog without a second request.
    alternatives:
      - Always replace the cart silently
      - Two endpoints, one to clear and one to add
    durable: true
    scope: api
    status: proposed
    evidence:
      - services/operations-api/src/cart/cart.controller.ts
  - decision: Read names and prices from the catalog at view time and never accept them from the client
    rationale: |
      A client-supplied price would let a customer set their own subtotal; the subtotal is also what checkout
      will charge.
    alternatives:
      - Snapshot the price into cart_lines when the item is added
    durable: true
    scope: api
    status: proposed
    evidence:
      - services/operations-api/src/cart/cart.service.ts
  - decision: Serve the menu from public GET /restaurants and GET /restaurants/:id/menu endpoints
    rationale: |
      Signed-out visitors must be able to see a menu in order to try Add and get the sign-in prompt (AC 3, 10).
    alternatives:
      - Require sign-in to view menus
    durable: false
    scope: api
    status: proposed
    evidence: []
  - decision: Use the existing page frame (TopBar, dashboard-content wrapper, hash routes) and add Restaurants and Cart links to TopBar instead of porting the design's minimal frame
    rationale: |
      The app already ships TopBar and `dashboard.css` owning `.top-bar`; a second header would clash. Without
      a link the new screens would be unreachable.
    alternatives:
      - Port the design's .top, .top-bar and avatar rules
      - Leave the screens reachable by URL only
    durable: false
    scope: web
    status: proposed
    evidence:
      - apps/web/src/components/TopBar.tsx
      - apps/web/src/routes.ts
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

  - **Existing data**: migration `0002_cart.sql` only creates four new tables; it does not alter `people`,
    `projects`, `project_members` or `defects`, so existing rows are untouched. `carts.customer_id` has no
    foreign key to `people` (a customer is an Entra subject, not a project member).
  - **Backfill / seed**: no backfill. The sample restaurants and items are added by the existing
    `pnpm seed` script (`src/db/seed.ts`), idempotent through `ON CONFLICT DO NOTHING`, safe to re-run. A
    deployment without seeding has an empty catalog: the menu shows its empty state and no item can be added.
  - **Settings**: no new setting. The cart relies on existing `DATABASE_URL`, `ENTRA_TENANT_ID`,
    `ENTRA_API_AUDIENCE` and `WEB_ORIGIN` (API), and the web app on `VITE_API_BASE_URL`. If
    `apps/web/.env.example` does not yet list `VITE_API_BASE_URL`, add it there with a placeholder.
  - **Provisioning**: none beyond what `my-work` already needs (the database, an Entra app registration).
    Run `pnpm migrate` before the new API version starts serving.
  - **Order and rollback**: migrate, then deploy the API, then the web app. All changes are additive. Rollback
    is reverting the deploy; the four tables may stay in place unused (drop `cart_lines`, `carts`,
    `menu_items`, `restaurants` in that order to remove them).

  ### Shape of the change

  ```mermaid
  flowchart TD
    Web[web cart screens and cart-api]:::touched -->|REST, bearer token| Ctl[CartController]:::touched
    Web -->|public menu| Cat[CatalogController]:::touched
    TopBar[TopBar links]:::touched --> Web
    Ctl --> Guard[AuthGuard]:::ctx
    Guard --> Ver[EntraTokenVerifier]:::ctx
    Ctl --> Svc[CartService rules]:::touched
    Svc --> Repo[PgCartRepository]:::touched
    Svc --> CatPort[PgCatalog]:::touched
    Repo --> Pool[PG_POOL DatabaseModule]:::ctx
    CatPort --> Pool
    Mig[0002_cart.sql]:::touched --> Pool
    AppMod[app.module.ts]:::touched --> Ctl
    MyWork[MyWorkModule]:::ctx --> AppMod
    classDef touched fill:#f96,color:#000
    classDef ctx fill:#ddd,color:#000
  ```

  The web screens are the new UI; the controller and guard enforce signed-in access; the service holds the
  one-restaurant and subtotal rules; the repository and catalog ports are the seams for Postgres and for
  discovery; `app.module.ts` registers the module; the migration creates the tables. `MyWorkModule`, the
  guard, verifier and pool are existing code the new module reuses.

  ### Design system loading

  `apps/web/src/index.css` lines 2-3 already import `../design/tokens.css` and
  `../design/prototype-utils.css`, and `main.tsx` imports `./index.css`; no new import is needed. Feature CSS
  lives in `cart/cart.css`, imported by the two pages the way `MyWorkPage.tsx` imports `dashboard.css`.
  Tokens used: `--color-fg-muted`, `--color-border`, `--space-1`, `--space-2`, `--space-3`, `--space-7`,
  `--density-padding`, `--density-gap`, `--control-height-lg`, `--font-size-sm`, `--font-size-lg`,
  `--font-size-xl`, `--font-size-2xl`, `--font-weight-medium`, `--font-weight-heading`,
  `--font-family-heading`, `--border-width`. All are used by the approved design's own stylesheet. Check the
  screens in light and dark. Design-pack files (`design-pack.json`, `design-scenarios.md`) were not present in
  the design folder; the approved HTML and its handoff copy were read instead.

  ### Conventions found in the code

  API unit specs are `src/**/*.spec.ts` (`vitest.config.ts`), e2e are `test/*.e2e-spec.ts`
  (`vitest.config.e2e.ts`), database-backed specs are skipped without `TEST_DATABASE_URL`. Web tests are
  `src/**/*.test.{ts,tsx}` (jsdom, `src/test-setup.ts`) and mock the api module with `vi.mock`, as
  `MyWorkPage.test.tsx` does; interaction uses `fireEvent` (`@testing-library/user-event` is not a
  dependency). Playwright specs sit in `apps/web/e2e` and stub the API with `page.route`.
