summary: |
  Build the customer cart end to end: a guest-usable cart for one restaurant stored in PostgreSQL behind new Operations API endpoints, and a Cart page in the web app (route /cart) that follows the approved "Your cart" prototype (split layout: item list + note beside an order summary; states default, closed, refused, empty, loading, error). The API owns every rule: single-restaurant cart (409 on a different restaurant), quantity clamped to 1-99, one note up to 200 characters, repricing at the current menu price and removal of unavailable items every time the cart is opened (with a removed-items notice in the response), total = items + one delivery fee, and a checkout check that blocks with a "restaurant is closed" error. The Menu page gains an "Add to cart" control so AC1 can be exercised for real. Sign-in, address, payment and order creation stay out of scope; "Place order" runs the checkout check and, when open, shows the existing coming-soon toast.
scope:
  - description: |
      Migration adding the cart tables. `cart` (id uuid pk default gen_random_uuid(), restaurant_id uuid null references restaurant(id), note text not null default '', created_at, updated_at timestamptz default now()). `cart_item` (cart_id uuid references cart(id) on delete cascade, menu_item_id uuid references menu_item(id) on delete cascade, quantity integer not null check (quantity between 1 and 99), added_price_cents integer not null check (>= 0), primary key (cart_id, menu_item_id)). `cart.restaurant_id` is set by the first add and cleared when the last item is removed, so the one-restaurant rule is a property of the row, not of the client.
    files:
      - services/operations-api/migrations/0003_cart.sql
    rationale: |
      ADR-0003 (data only in the Relational Database) and the existing migration runner in src/db/migrate.ts, which applies migrations/*.sql in name order.
  - description: |
      Cart domain types and repository port, mirroring the restaurants module (RESTAURANT_REPOSITORY symbol, interface, Pg implementation, in-memory fake).

      ```ts
      export const CART_REPOSITORY = Symbol('CART_REPOSITORY');
      export interface CartRepository {
        create(): Promise<string>;
        find(cartId: string): Promise<StoredCart | null>;             // restaurant_id, note, rows with added_price_cents
        findMenuItem(menuItemId: string): Promise<CatalogueItem | null>; // incl. restaurantId, restaurant name, isAvailable, priceCents
        findRestaurant(id: string): Promise<RestaurantInfo | null>;    // name, cuisine, isOpen, hoursLabel, deliveryFeeCents
        upsertItem(cartId: string, restaurantId: string, menuItemId: string, quantity: number, addedPriceCents: number): Promise<void>;
        setQuantity(cartId: string, menuItemId: string, quantity: number): Promise<boolean>;
        removeItems(cartId: string, menuItemIds: string[]): Promise<void>; // clears cart.restaurant_id when it empties the cart
        setNote(cartId: string, note: string): Promise<void>;
      }
      export interface CartView {
        id: string;
        restaurant: { id: string; name: string; cuisine: string; isOpen: boolean; hoursLabel: string; deliveryFeeCents: number } | null;
        items: { menuItemId: string; name: string; description: string; priceCents: number; addedPriceCents: number; quantity: number; lineTotalCents: number }[];
        removed: { menuItemId: string; name: string }[];   // items dropped by this open as unavailable
        note: string;
        itemCount: number;
        subtotalCents: number;
        deliveryFeeCents: number;   // 0 when the cart is empty; exactly one fee otherwise
        totalCents: number;         // subtotalCents + deliveryFeeCents; no tax, service fee, tip or minimum
      }
      ```
    files:
      - services/operations-api/src/cart/cart.types.ts
      - services/operations-api/src/cart/cart.repository.ts
      - services/operations-api/src/cart/pg-cart.repository.ts
      - services/operations-api/src/cart/fake-cart.repository.ts
    rationale: |
      Same port/adapter split as services/operations-api/src/restaurants so unit and e2e tests run on a fake and the Pg adapter has a skipIf(!TEST_DATABASE_URL) integration spec.
  - description: |
      CartService with the rules. `view(cartId)` reprices every row at the current menu price, deletes rows whose menu item is unavailable (or deleted) and returns them in `removed`, leaves items in place when the restaurant is closed (AC13), and computes totals. `addItem(cartId, menuItemId, quantity)` throws ConflictException `{code:'different_restaurant'}` when the cart already holds another restaurant (cart unchanged), UnprocessableEntity `{code:'item_unavailable'}` for an unavailable item, merges with an existing row, and clamps quantity to 99. `setQuantity` clamps to 1..99. `removeItem`, `setNote` (trim, max 200 chars, empty clears). `checkout(cartId)` runs `view` and throws ConflictException `{code:'restaurant_closed', message:'<name> is closed, so the order can't be placed yet.'}` when the restaurant is closed, or returns `{ ready: true }` when open; it creates no order.

      ```ts
      view(cartId: string): Promise<CartView>;
      addItem(cartId: string, menuItemId: string, quantity: number): Promise<CartView>;
      setQuantity(cartId: string, menuItemId: string, quantity: number): Promise<CartView>;
      removeItem(cartId: string, menuItemId: string): Promise<CartView>;
      setNote(cartId: string, note: string): Promise<CartView>;
      checkout(cartId: string): Promise<{ ready: true }>;
      ```
    files:
      - services/operations-api/src/cart/cart.service.ts
    rationale: |
      ADR-0001 and ADR-0002: business logic lives in the Operations API and the Web App only calls its REST interface. Repricing and availability are decided server-side so a stale client can never show an old price.
  - description: |
      REST controller, public like the restaurants controller (sign-in is another story); the unguessable cart id (uuid, ParseUUIDPipe) is the capability. All responses carry `Cache-Control: no-store`. Request bodies are validated (quantity integer, note string).

      - POST /carts -> 201 `{ id }`
      - GET /carts/:id -> CartView (reprice, remove unavailable)
      - POST /carts/:id/items body `{ menuItemId, quantity }` -> CartView; 409 different_restaurant; 422 item_unavailable
      - PATCH /carts/:id/items/:menuItemId body `{ quantity }` -> CartView
      - DELETE /carts/:id/items/:menuItemId -> CartView
      - PUT /carts/:id/note body `{ note }` -> CartView; 400 when longer than 200 characters
      - POST /carts/:id/checkout -> 200 `{ ready: true }` or 409 restaurant_closed
      - Unknown cart id -> 404
    files:
      - services/operations-api/src/cart/cart.controller.ts
      - services/operations-api/src/cart/cart.module.ts
      - services/operations-api/src/app.module.ts
    rationale: |
      services/operations-api/src/main.ts is read and stays unchanged: it only does NestFactory.create(AppModule) and enableCors with the web origin, and the default CORS methods already include PUT, PATCH and DELETE that the cart endpoints use. Registers CartModule next to RestaurantsModule in app.module.ts; mirrors restaurants.controller.ts and restaurants.module.ts (DatabaseModule import, repository bound by symbol).
  - description: |
      Web API client and cart hook. `src/api/cart.ts` wraps the endpoints above using the same `API_URL` / `cache: 'no-store'` pattern as src/api/restaurants.ts and throws typed errors (`DifferentRestaurantError`, `ItemUnavailableError`, `RestaurantClosedError`) from the 409/422 `code`. `getOrCreateCartId()` keeps only the cart id (not cart data) in localStorage under key `cartId`, and `useCart()` exposes `state` (loading | error | ready with `cart` and `removed`), plus `add`, `setQuantity`, `remove`, `saveNote`, `placeOrder`, `retry`, each re-rendering from the CartView the API returns.
    files:
      - apps/web/src/api/cart.ts
      - apps/web/src/cart/useCart.ts
    rationale: |
      ADR-0001: the Web App reaches data only through the Operations API; the browser stores only an opaque id so no cart data is persisted outside the Relational Database (ADR-0003).
  - description: |
      New UI components named by the prototype and not in the catalogue: `QuantityStepper` (group role with aria-label "Quantity of <name>", decrease and increase `btn btn-secondary` buttons, an `<output>`; at 1 or 99 the button is `aria-disabled` with title "Minimum is 1. Remove the item instead." / "Maximum is 99 per item." and a live-region message, never a changed value), `CartItemRow` (name, description, "<price> each", `badge badge-warning` "Price updated from <old>" when priceCents differs from addedPriceCents, `badge badge-info` "Maximum 99" at 99, stepper, line total, `btn btn-ghost btn-icon` remove with `Icon name="trash"` and aria-label "Remove <name> from cart"), and `OrderSummary` (`aside.card.stack` "Order summary": "Items (n)" line, exactly one "Delivery fee" line, `.divider`, "Total" line in `--font-size-xl`, hint "Your note is sent with the order." when a note exists, `btn btn-primary btn-lg` "Place order" with `aria-disabled` + `aria-describedby` pointing at a `.field-error` "<name> is closed, so the order can't be placed yet." when closed, and a `btn btn-ghost` "Add more items" link back to /restaurants/:id). No tax, service fee, tip or minimum line is rendered anywhere. `formatCents` from src/lib/money.ts formats all money.
    files:
      - apps/web/src/components/QuantityStepper.tsx
      - apps/web/src/components/CartItemRow.tsx
      - apps/web/src/components/OrderSummary.tsx
    rationale: |
      Prototype elements CartItemRow, QuantityStepper, OrderSummary (no catalogue component covers them). Buttons, badges, alerts, fields and Icon are reused from the design system classes and the existing Icon component.
  - description: |
      CartPage at /cart, built on the design's "split" template inside the existing AppShell: `.page` > `.page-header` (h1 "Your cart" at `--font-size-3xl`, subtitle "Review your items before you place the order.") > `.page-body` with `.cart-layout` (two columns, stacks below 820px). Left column: restaurant `.card` with `h2` name, `badge-success` "Open" / `badge-danger` "Closed" (text + colour), cuisine and hours, `ul.cart-list` of CartItemRow; second `.card` with the note field. The note is a `textarea` labelled "Note to the restaurant (optional)", `maxLength=200`, hint "One note per order, up to 200 characters.", "Save note" (`btn-secondary btn-sm`); once saved it is shown in `.note-saved` with an "Edit note" ghost button. Right column: OrderSummary. States, all from the prototype: default; price-changed badges; a `alert alert-warning` listing removed items ("<name> was removed" - "is no longer available and was removed from your cart", role=alert, AC12); closed (`alert alert-danger` with `Icon name="clock"`, items kept, Place order blocked, AC13 and AC14); refused (`alert alert-warning` with `Icon name="flag"`: "<item> wasn't added ... Your cart is unchanged", read from router location state set by the menu page); empty (`.card > .empty-state` with `Icon name="store"`, "Your cart is empty", "Browse restaurants" link to /restaurants); loading (`.skeleton` rows, `aria-busy`, `role=status` "Checking prices and availability"); error (`alert alert-danger` "We couldn't check your cart" with "Try again"). Remove shows a toast with Undo (re-adds the item) as in the prototype. Place order calls `placeOrder`; on `restaurant_closed` it re-renders the closed state, otherwise it shows the existing `ComingSoonToast` via `useComingSoon().show('Checkout')`. Tokens used: `--space-1`..`--space-3`, `--density-gap`, `--density-padding`, `--color-fg`, `--color-fg-muted`, `--color-border`, `--color-surface-subtle`, `--color-primary`, `--radius-md`, `--border-width`, `--font-size-sm`, `--font-size-xl`, `--font-size-3xl`, `--font-weight-medium`, `--font-weight-heading`, `--line-height-tight`, `--control-height-lg`, `--icon-size-lg`.
    files:
      - apps/web/src/pages/CartPage.tsx
      - apps/web/src/App.tsx
      - apps/web/src/index.css
    rationale: |
      Route added beside /restaurants/* in App.tsx under AppShell. Cart layout rules (.cart-layout, .cart-list, .cart-row, .cart-row-total, .stepper, .sum-line, .sum-total, .note-saved, .rest-head, .sr-only if not already defined) are ported into index.css next to the existing menu styles, on tokens only; the few raw sizes the prototype uses (16rem summary column minimum, 5rem total column, 2.5ch count width, 820px/640px breakpoints) have no token and are marked TEMPORARY EXCEPTION exactly as the existing `.loc-form` and `.rest-grid` rules do. index.css already imports tokens.css and prototype-utils.css (lines 2-3), which define .btn, .btn-lg, .btn-icon, .badge, .alert, .field-hint, .field-error, .textarea, .empty-state, .skeleton, .toast, .divider, .card, .card-header.
  - description: |
      Add to cart from the menu (needed for AC1, AC8; the prototype only draws the Cart screen). `MenuItemRow` gains an optional `onAdd(item, quantity)` prop and renders, for available items only, a compact QuantityStepper (default 1) and an "Add to cart" `btn btn-secondary btn-sm`; unavailable items keep the existing "Unavailable" badge and have no control. `MenuPage` passes `onAdd`, which calls `useCart().add(item.id, quantity)`: on success it shows a status message "<name> added to cart" with a "View cart" link; on `DifferentRestaurantError` it navigates to /cart with location state `{ refused: { name, restaurant: menu.name } }` so the Cart page shows the refused state; a header link "View cart" is added to the page actions.
    files:
      - apps/web/src/components/MenuItemRow.tsx
      - apps/web/src/pages/MenuPage.tsx
    rationale: |
      Reuses the catalogue's MenuItemRow rather than adding a new row component.
tests:
  - |
    API service, AC1 (services/operations-api/src/cart/cart.service.spec.ts, written first, fails because CartService does not exist):
    ```ts
    const cart = await service.addItem(id, SHOYU, 2);
    expect(cart.items).toEqual([expect.objectContaining({ menuItemId: SHOYU, quantity: 2 })]);
    ```
  - |
    AC2 and AC8, one restaurant only and a refused add leaves the cart as it was:
    ```ts
    await service.addItem(id, SHOYU, 1);
    await expect(service.addItem(id, PIZZA_FROM_OTHER_RESTAURANT, 1)).rejects.toMatchObject({ response: { code: 'different_restaurant' } });
    const cart = await service.view(id);
    expect(cart.items.map((i) => i.menuItemId)).toEqual([SHOYU]);
    expect(new Set([cart.restaurant?.id]).size).toBe(1);
    ```
    Plus: after the last item is removed the cart accepts the other restaurant.
  - |
    AC3, note saved and shown (service and PUT /carts/:id/note e2e):
    ```ts
    const cart = await service.setNote(id, '  No onions, ring the bell ');
    expect(cart.note).toBe('No onions, ring the bell');
    expect((await service.view(id)).note).toBe('No onions, ring the bell');
    await request(app.getHttpServer()).put(`/carts/${id}/note`).send({ note: 'x'.repeat(201) }).expect(400);
    ```
  - |
    AC4 and AC6, total is items plus exactly one delivery fee, nothing else:
    ```ts
    await service.addItem(id, SHOYU, 2);          // 1450 each
    const cart = await service.addItem(id, GYOZA, 1); // 600
    expect(cart.subtotalCents).toBe(3500);
    expect(cart.deliveryFeeCents).toBe(350);
    expect(cart.totalCents).toBe(3850);
    expect(Object.keys(cart)).not.toEqual(expect.arrayContaining(['taxCents', 'serviceFeeCents', 'tipCents', 'minimumOrderCents']));
    ```
    Web: `expect(screen.getAllByText('Delivery fee')).toHaveLength(1)` for a two-item cart, and `expect(screen.queryByText(/tax|service fee|tip|minimum/i)).toBeNull()`.
  - |
    AC5, each item listed with quantity and price. e2e GET /carts/:id returns per-item `quantity`, `priceCents`, `lineTotalCents`. Web CartPage test:
    ```tsx
    const row = screen.getByRole('listitem', { name: /Shoyu ramen/ });
    expect(within(row).getByLabelText('Quantity')).toHaveTextContent('2');
    expect(within(row).getByText('$29.00')).toBeInTheDocument();
    ```
  - |
    AC7, current price shown. Service: after `repo.setPrice(SHOYU, 1550)` following an add at 1450, `view` returns `priceCents: 1550, addedPriceCents: 1450` and `subtotalCents` uses 1550. Web:
    ```tsx
    expect(screen.getByText('Price updated from $14.50')).toBeInTheDocument();
    expect(screen.getByText('$15.50 each')).toBeInTheDocument();
    ```
  - |
    AC9, quantity stays at 99 (service clamp, Pg clamp, and stepper):
    ```ts
    await service.addItem(id, SHOYU, 99);
    expect((await service.setQuantity(id, SHOYU, 100)).items[0].quantity).toBe(99);
    expect((await service.addItem(id, SHOYU, 1)).items[0].quantity).toBe(99);
    ```
    Web QuantityStepper: with value 99 click "Increase quantity of Shoyu ramen" and `expect(onChange).not.toHaveBeenCalled()`, the button has `aria-disabled="true"`, and the output still reads 99.
  - |
    AC10, quantity stays at 1:
    ```ts
    expect((await service.setQuantity(id, SHOYU, 0)).items[0].quantity).toBe(1);
    ```
    Web: with value 1 click "Decrease quantity of Shoyu ramen"; `expect(onChange).not.toHaveBeenCalled()` and the output reads 1.
  - |
    AC11, unavailable item removed on open:
    ```ts
    await service.addItem(id, SHOYU, 1);
    repo.setAvailable(SHOYU, false);
    const cart = await service.view(id);
    expect(cart.items.find((i) => i.menuItemId === SHOYU)).toBeUndefined();
    expect((await service.view(id)).items).toEqual([]);   // removal persisted
    ```
  - |
    AC12, customer told the item was removed. Service: the same `view` returns `removed: [{ menuItemId: SHOYU, name: 'Shoyu ramen' }]`. Web CartPage with `removed` in the response:
    ```tsx
    expect(await screen.findByRole('alert')).toHaveTextContent('Shoyu ramen was removed');
    ```
  - |
    AC13, closed restaurant keeps the items:
    ```ts
    await service.addItem(id, SHOYU, 1);
    repo.setOpen(RESTAURANT, false);
    const cart = await service.view(id);
    expect(cart.items).toHaveLength(1);
    expect(cart.restaurant?.isOpen).toBe(false);
    ```
    Web: the closed alert "<name> is closed" is shown and the item row is still rendered.
  - |
    AC14, placing the order is blocked when closed. Service and e2e:
    ```ts
    await expect(service.checkout(id)).rejects.toMatchObject({ response: { code: 'restaurant_closed' } });
    await request(app.getHttpServer()).post(`/carts/${id}/checkout`).expect(409);
    ```
    Web: clicking "Place order" while closed leaves `aria-disabled="true"` and shows "Napoli Corner is closed, so the order can't be placed yet." next to the button; the coming-soon toast does not appear. When open, `POST /carts/:id/checkout` returns 200 `{ ready: true }` and the toast shows.
  - |
    Pg adapter (services/operations-api/src/cart/pg-cart.repository.spec.ts, `describe.skipIf(!process.env.TEST_DATABASE_URL)`, same shape as pg-restaurants.repository.spec.ts): runMigrations applies 0003_cart.sql once, the check constraint rejects quantity 0 and 100, deleting the last item clears restaurant_id, and the restaurant and menu rows seeded by seeds/dev-restaurants.sql are untouched. e2e (services/operations-api/test/cart.e2e-spec.ts, supertest, CART_REPOSITORY overridden with the fake): create, add, patch, delete, note, 400 on a malformed uuid, 404 on an unknown cart, `Cache-Control: no-store`.
  - |
    Web states and flows: CartPage renders loading skeleton with `role=status` "Checking prices and availability", the empty state "Your cart is empty" with a "Browse restaurants" link, the error alert "We couldn't check your cart" whose "Try again" refetches, and the refused alert from router state ("Pad thai wasn't added" ... "Your cart is unchanged"). MenuPage: available item shows "Add to cart", unavailable item does not; a `DifferentRestaurantError` navigates to /cart with the refused state; the add call receives the chosen quantity. Narrow command per file, for example `(cd services/operations-api && pnpm test src/cart/cart.service.spec.ts)` and `(cd apps/web && pnpm test src/pages/CartPage.test.tsx)`.
assumptions_or_open_questions:
  - |
    Sign-in is a separate story, so the cart is a guest cart addressed by an unguessable uuid kept in the browser's localStorage (id only). How a guest cart is attached to a customer after sign-in, and whether a cart id alone is acceptable access control until then, is left to the checkout/sign-in stories.
  - |
    The removed-item notice (AC12) is returned once, in the response of the open that removed the item; it is not stored, so a second open does not repeat it. If the notice must survive a page reload, a notice table or column is needed.
  - |
    `added_price_cents` stays the price at add time, so the "Price updated from" badge keeps showing while the menu price differs from it. Resetting it after the customer has seen the new price is not asked for by the item.
  - |
    Abandoned carts are never deleted in this story. A scheduled clean-up would belong in the Background Worker (ADR-0004) and needs a retention period nobody has set.
  - |
    The deferred project-wide question on how long order and payment records are kept and how payment failures are monitored does not apply here: this story creates no order and takes no payment.
  - |
    The prototype toasts "Restaurant list opens from the browse story" and "Menu opens from the restaurant story" are not carried over: the restaurant list and menu pages already exist, so "Browse restaurants" and "Add more items" are real links. The prototype's "Overview" nav marking is not used; the real AppShell has a single Restaurants entry, and no Cart nav item is added because the icon set has no cart glyph. The Cart page is reached from the menu page's "View cart" link.
  - |
    The prototype draws only the Cart screen, so the "Add to cart" control on the menu page (QuantityStepper plus button) has no approved drawing; it reuses the stepper and button styles of the Cart screen. A reviewer may want a design pass on it.
  - |
    The prototype assumes USD and a delivery fee that comes from the restaurant; both match the existing `formatCents` (USD) and `restaurant.delivery_fee_cents`.
decisions:
  - decision: Keep the cart in PostgreSQL behind the Operations API, addressed by an opaque cart id held by the browser
    rationale: The Web App has no database and must go through the API, data persists only in the Relational Database, and sign-in is another story so no customer id exists yet.
    alternatives:
      - Cart held only in browser localStorage and priced client-side
      - Cart keyed by customer id (needs the sign-in story first)
    durable: true
    evidence:
      - services/operations-api/migrations/0003_cart.sql
      - services/operations-api/src/cart/cart.controller.ts
    scope: project-wide
    status: follows
    follows_adr:
      - ADR-0001
      - ADR-0002
      - ADR-0003
  - decision: Reprice and drop unavailable items inside GET /carts/:id, returning removed items in the same response
    rationale: The acceptance criteria say repricing and removal happen when the customer opens the cart; doing it in the read keeps one source of truth and works for any client.
    alternatives:
      - Client compares cart with a menu fetch
      - Separate refresh endpoint called before the read
    durable: false
    evidence: []
    scope: api
    status: proposed
  - decision: Clamp quantity to 1-99 on the server instead of rejecting out-of-range values
    rationale: AC9 and AC10 say the quantity stays; clamping makes the rule idempotent for any client and the UI additionally disables the buttons.
    alternatives:
      - Return 400 for out-of-range quantities
    durable: false
    evidence: []
    scope: api
    status: proposed
  - decision: Return 409 with a machine-readable code for a different-restaurant add and for a closed-restaurant checkout, and 422 for an unavailable item
    rationale: The web client maps the code to the refused and closed states without parsing messages.
    alternatives:
      - 400 with free-text messages
    durable: true
    evidence:
      - services/operations-api/src/cart/cart.service.ts
    scope: api
    status: proposed
  - decision: POST /carts/:id/checkout only validates (restaurant open) and creates no order
    rationale: Order creation needs sign-in, address and payment, which are separate stories; the blocking rule for AC14 still has to be enforced server-side.
    alternatives:
      - Block only in the UI
      - Create an order now
    durable: false
    evidence: []
    scope: api
    status: proposed
open_questions:
  - question: Is a guest cart addressed only by an unguessable id acceptable until the sign-in story lands?
    options:
      - Yes, guest cart keyed by cart id
      - No, build the cart after sign-in
    recommendation: Yes, guest cart keyed by cart id
    rationale: The item scopes sign-in out, and the menu already works without sign-in; the id is a random uuid and the cart holds no personal data besides an optional note.
    durable: true
estimated_points: 8
package_dependencies: []
notes: |
  ### Data & rollout
  - **Existing data**: migration 0003_cart.sql only adds the tables `cart` and `cart_item`; it alters nothing in restaurant, menu_category or menu_item, so existing rows are untouched. The new foreign keys point at existing tables and start empty.
  - **Backfill / seed**: none needed. The existing seeds/dev-restaurants.sql already provides restaurants and menu items for local use.
  - **Settings**: none new. The web client reuses `VITE_API_BASE_URL`; the browser stores one localStorage key, `cartId`.
  - **Provisioning**: nothing beyond running migrations (`pnpm` migrate script that calls runMigrations in src/db/migrate.ts).
  - **Order and rollback**: migrate first, then deploy the API, then the web app. The change is additive, so rollback is to deploy the previous code; `DROP TABLE cart_item; DROP TABLE cart;` removes the tables if wanted.

  The Pg adapter spec also asserts that rows that existed before the migration (seeded restaurants and menu items) are still readable through PgRestaurantsRepository.

  ```mermaid
  flowchart TD
    MenuPage[MenuPage.tsx: add to cart] --> useCart[useCart + api/cart.ts]
    CartPage[CartPage.tsx: new route /cart] --> useCart
    CartPage --> Parts[CartItemRow, QuantityStepper, OrderSummary]
    MenuPage --> Row[MenuItemRow.tsx: Add to cart control]
    useCart -->|REST| Ctrl[cart.controller.ts]
    Ctrl --> Svc[cart.service.ts: rules]
    Svc --> Repo[CartRepository port]
    Repo --> Pg[pg-cart.repository.ts]
    Pg --> DB[(0003_cart.sql + restaurant, menu_item)]
    AppModule[app.module.ts] --> CartModule[cart.module.ts]
    classDef touched fill:#f96,color:#000
    class MenuPage,CartPage,useCart,Parts,Row,Ctrl,Svc,Repo,Pg,DB,AppModule,CartModule touched
  ```

  The structure copies the restaurants module (controller, service, repository symbol, Pg adapter, fake, e2e with an overridden provider). The design pack's `elements` and component map are empty (only the screen list, states and AC mapping are populated), so the component breakdown comes from reading the prototype HTML directly.
review_focus: |
  IN scope: cart API and tables, Cart page with all six prototype states, add-to-cart control on the menu page. OUT of scope: sign-in, address, payment, order creation, abandoned-cart clean-up, tax/fees/tip/minimum. Riskiest areas are the repricing and unavailable-item removal inside GET /carts/:id (a read that deletes rows) and the one-restaurant rule when the last item is removed. Deliberate: the cart is a guest cart keyed by an opaque id, checkout only validates, and the menu-page add control has no approved drawing.
