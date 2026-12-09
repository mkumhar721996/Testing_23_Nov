summary: |
  Add an item detail page where a customer sees an item, picks one choice in each required group (e.g. Size) and any optional extras, and watches the item total update. Continue is blocked, with a message naming the missing group, until every required group has a choice. The data is real: a new migration adds option groups and choices (each with an optional price add-on in cents) under menu_item, a new public read endpoint GET /restaurants/:restaurantId/items/:itemId returns the item with its groups, and the web app fetches it through the Operations API. The total is calculated in the browser by a pure function in cents. Adding to the cart is out of scope (Cart & checkout), so Continue, once valid, only shows the existing coming-soon toast. Quantity limits are out of scope.
scope:
  - description: |
      Migration 0003 adds the option tables (additive only).
      ```sql
      CREATE TABLE menu_option_group (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        item_id uuid NOT NULL REFERENCES menu_item(id) ON DELETE CASCADE,
        name text NOT NULL,
        is_required boolean NOT NULL DEFAULT false,
        allow_multiple boolean NOT NULL DEFAULT false,
        position integer NOT NULL DEFAULT 0
      );
      CREATE TABLE menu_option_choice (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        group_id uuid NOT NULL REFERENCES menu_option_group(id) ON DELETE CASCADE,
        name text NOT NULL,
        detail text NOT NULL DEFAULT '',
        price_add_cents integer NOT NULL DEFAULT 0 CHECK (price_add_cents >= 0),
        position integer NOT NULL DEFAULT 0
      );
      ```
    files:
      - services/operations-api/migrations/0003_menu_item_options.sql
    rationale: Required/optional marking and add-ons (AC2, AC3, AC5-AC7) must come from stored catalogue data, not from the prototype's sample JSON. ADR-0003 keeps it in the Relational Database.
  - description: |
      Dev seed: add option groups to an existing seeded item (Shoyu ramen, b1111111-1111-4111-8111-111111111111): required single-choice "Size" (Small +0, Medium +100, Large +200) and optional multi-choice "Extras" (Extra cheese +150, Olives +100, Fresh basil +0). Use fixed ids and ON CONFLICT DO NOTHING, like the existing seed.
    files:
      - services/operations-api/seeds/dev-restaurants.sql
    rationale: Gives a real item with the shapes the ACs describe for local use and the database spec.
  - description: |
      API types, repository, service and controller.
      ```ts
      export interface OptionChoice { id: string; name: string; detail: string; priceAddCents: number }
      export interface OptionGroup { id: string; name: string; isRequired: boolean; allowMultiple: boolean; choices: OptionChoice[] }
      export interface MenuItemDetail extends MenuItem { restaurantId: string; restaurantName: string; optionGroups: OptionGroup[] }
      // RestaurantRepository
      findItem(restaurantId: string, itemId: string): Promise<MenuItemDetail | null>;
      // RestaurantsService
      item(restaurantId: string, itemId: string): Promise<MenuItemDetail>; // NotFoundException('Item not found')
      // RestaurantsController
      @Get(':id/items/:itemId') @Header('Cache-Control', NO_STORE)
      item(@Param('id', ParseUUIDPipe) id: string, @Param('itemId', ParseUUIDPipe) itemId: string)
      ```
      PgRestaurantsRepository.findItem joins menu_item to menu_category (restaurant_id must equal the path id) and loads groups and choices ordered by position, name, id. FakeRestaurantsRepository gets the same method; extend sampleMenus() with one item that has a required Size group and an optional Extras group, and give the existing `MenuItem` fixtures an optional `optionGroups` field (or a separate fake map), keeping the current tests green. The endpoint is public like the menu endpoints, and unavailable items are still returned (the page shows them as read-only? see open question).
    files:
      - services/operations-api/src/restaurants/restaurants.types.ts
      - services/operations-api/src/restaurants/restaurants.repository.ts
      - services/operations-api/src/restaurants/pg-restaurants.repository.ts
      - services/operations-api/src/restaurants/fake-restaurants.repository.ts
      - services/operations-api/src/restaurants/restaurants.service.ts
      - services/operations-api/src/restaurants/restaurants.controller.ts
    rationale: |
      ADR-0001 and ADR-0002, the web app reads only through the REST API. Mirrors the existing menu endpoint's layering and no-store caching. All changes are additive (new method, new route), so existing callers behave as before. restaurants.module.ts is unchanged: it already provides RestaurantsController, RestaurantsService and binds RESTAURANT_REPOSITORY to PgRestaurantsRepository, which now simply has one more method.
  - description: |
      Web API client and money helper. Add `OptionChoice`, `OptionGroup`, `MenuItemDetail` types and `getItem(restaurantId, itemId)` to the existing client (reuses getJson, so 404 throws NotFoundError). Add a pure total function in a new module.
      ```ts
      // apps/web/src/lib/itemTotal.ts
      export function itemTotalCents(basePriceCents: number, groups: OptionGroup[], selected: Record<string, string[]>): number
      export function missingRequiredGroups(groups: OptionGroup[], selected: Record<string, string[]>): OptionGroup[]
      ```
      Totals stay in integer cents and are formatted with the existing `formatCents` (apps/web/src/lib/money.ts), so 1000 + 150 renders "$11.50" and there is no float drift.
    files:
      - apps/web/src/api/restaurants.ts
      - apps/web/src/lib/itemTotal.ts
    rationale: The client change only adds exports, so RestaurantListPage.tsx (which uses listRestaurants) is unchanged and unaffected. Keeps the price rule (AC4-AC7) and the required-choice rule (AC8, AC9) unit-testable apart from the UI.
  - description: |
      ItemPage (page template split, inside AppShell), route `/restaurants/:id/items/:itemId` added to the nested Routes in App.tsx. Built from the approved prototype "Item details" screen:
      - Header: `.page-header` with title "Item details" and a `.btn.btn-ghost.btn-sm` "Back to {restaurant} menu" button that navigates to `/restaurants/:id` (the prototype shows a toast because the menu was another story; the menu exists now, so it navigates).
      - Layout: `.item-layout` grid, one column, two columns from 820px (1fr / 1.4fr). Left: a 4:3 `.item-photo` placeholder (`--color-surface-subtle`, `--radius-card`, `store` icon at `--icon-size-lg`, `role="img"`, alt "Photo of {name} not added yet") and a `.card.item-summary` reusing MenuItemRow's name / description / price slots, plus a `badge badge-success` "Available" (or `badge-warning` "Unavailable"). The prototype's prep-time line ("Ready in 20-25 min") has no data source and is left out (see open questions).
      - Right: a `<form noValidate>` with one `OptionGroup` fieldset per group, then the `ItemTotal` card.
      - OptionGroup (new, see decisions): `<fieldset class="opt-group" data-invalid>` with `<legend>`, a `badge badge-warning` "Required" or `badge badge-info` "Optional" plus the hint "Choose one" or "Choose any", and a list of `.opt-row` labels holding a radio (single) or checkbox (multiple), the name with its detail in parentheses, and the add-on text "+$2.00" or "No extra charge". When invalid, a `.field-error role="alert"` sits in the fieldset reading "{Name} is required. Choose a {name lowercased} to continue." and the fieldset is described by it; focus moves to the first input of the first invalid group.
      - ItemTotal (new): base line, one line per picked choice, and "Item total" in an `aria-live="polite" aria-atomic` element, then a `btn btn-primary btn-lg` "Continue" submit button. Submitting with a missing required group sets attempted=true, shows the errors and does nothing else; once attempted, errors clear and reappear live as choices change. A valid submit shows the existing ComingSoonToast with "Adding to the cart".
      - States from the prototype: loading (`role="status"` skeleton layout: 4:3 skeleton, skeleton blocks of `--space-10` and `--space-7`), error (`alert alert-danger` "We couldn't load this item." with "Try again"), plus not-found as an `empty-state` ("We couldn't find that item", button "Back to menu") mirroring MenuPage.
      Tokens used: --density-gap, --density-padding, --radius-card, --radius-md, --color-surface-subtle, --color-border, --color-danger, --color-fg-muted, --color-fg-faint, --font-size-xl, --font-size-2xl, --font-weight-heading, --font-weight-medium, --font-family-heading, --line-height-tight, --control-height-lg, --space-1, --space-2, --border-width, --icon-size-lg. Fetched on every mount and retry, never cached, like MenuPage.
      Choices start unselected (radio groups have no default) so AC8 can be reached.
    files:
      - apps/web/src/pages/ItemPage.tsx
      - apps/web/src/components/OptionGroup.tsx
      - apps/web/src/components/ItemTotal.tsx
      - apps/web/src/App.tsx
      - apps/web/src/index.css
    rationale: AC1-AC9. The prototype's `.item-layout`, `.item-photo`, `.item-summary`, `.opt-group`, `.opt-head`, `.opt-list`, `.opt-row`, `.total-card`, `.total-line` classes exist only in its inline style, so they are defined in apps/web/src/index.css on the same tokens, next to the existing menu styles (line 35 onwards). `.badge`, `.card`, `.alert`, `.skeleton`, `.field-error`, `.radio`, `.checkbox`, `.btn*`, `.empty-state` already come from design/prototype-utils.css, imported at index.css line 3 (tokens at line 2).
  - description: |
      Make a menu row open its item. MenuItemRow gets an optional `to?: string` prop; when set the name renders as a react-router `Link` (item remains visible, unavailable items stay linkable so the customer can read them). MenuPage passes `to={`/restaurants/${menu.id}/items/${item.id}`}`. The prototype says the page "opens from a menu row (story 016)".
    files:
      - apps/web/src/components/MenuItemRow.tsx
      - apps/web/src/pages/MenuPage.tsx
    rationale: AC1 says "a customer has opened an item", so there has to be a way to open one. Reuses MenuItemRow rather than adding a row component.
tests:
  - |
    AC1, API unit (restaurants.service.spec.ts, new case): the service returns the item and throws for an unknown one.
    ```ts
    await expect(service.item(NOODLES_ID, 'i3')).resolves.toMatchObject({ name: 'Margherita', priceCents: 1000, restaurantName: 'Harbour Street Noodles' });
    await expect(service.item(NOODLES_ID, UNKNOWN_ID)).rejects.toBeInstanceOf(NotFoundException);
    ```
  - |
    AC1-AC3, API e2e (test/restaurants.e2e-spec.ts, new cases, no Authorization header, supertest) for GET /restaurants/:id/items/:itemId. Also assert 400 for a non-UUID item id and 404 when the item belongs to another restaurant, and the no-store header.
    ```ts
    const res = await request(app.getHttpServer()).get(`/restaurants/${NOODLES_ID}/items/${PIZZA_ID}`).expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.optionGroups.find((g: any) => g.name === 'Size')).toMatchObject({ isRequired: true, allowMultiple: false });
    expect(res.body.optionGroups.find((g: any) => g.name === 'Extras').isRequired).toBe(false);
    ```
  - |
    AC2, AC3, AC5-AC7 data, Pg repository (pg-restaurants.repository.spec.ts, runs only with TEST_DATABASE_URL, after the seed): findItem returns the groups, choices and add-ons stored in cents, and an item with no groups returns an empty list. A second test asserts migration 0003 applies on top of existing rows (existing menu rows still read through findMenu).
    ```ts
    const item = await repo.findItem(NOODLES, SHOYU);
    expect(item?.optionGroups[0]).toMatchObject({ name: 'Size', isRequired: true });
    expect(item?.optionGroups[0].choices.map((c) => c.priceAddCents)).toEqual([0, 100, 200]);
    expect(await repo.findItem(GREEN, SHOYU)).toBeNull();
    ```
  - |
    AC4-AC7 pure logic (apps/web/src/lib/itemTotal.test.ts, written first and failing). Fixture: base 1000, Size Small 0 / Large 200, Extras Extra cheese 150.
    ```ts
    expect(itemTotalCents(1000, groups, { extras: [] })).toBe(1000);                       // AC4
    expect(itemTotalCents(1000, groups, { size: ['large'] })).toBe(1200);                  // AC5
    expect(itemTotalCents(1000, groups, { extras: ['cheese'] })).toBe(1150);               // AC6
    expect(itemTotalCents(1000, groups, { size: ['small'] })).toBe(1000);                  // AC7
    expect(missingRequiredGroups(groups, {}).map((g) => g.name)).toEqual(['Size']);        // AC8, AC9
    expect(missingRequiredGroups(groups, { size: ['small'] })).toEqual([]);
    ```
  - |
    AC1 page (apps/web/src/pages/ItemPage.test.tsx, getItem mocked like MenuPage.test.tsx): the item's name, description, price and restaurant are shown, and the loading, error (with Try again re-fetch) and not-found states render.
    ```ts
    expect(await screen.findByRole('heading', { name: 'Margherita' })).toBeInTheDocument();
    expect(screen.getByText('$10.00')).toBeInTheDocument();
    ```
  - |
    AC2, AC3 page: Size is marked required and Extra cheese's group optional.
    ```ts
    const size = screen.getByRole('group', { name: /Size/ });
    expect(within(size).getByText('Required')).toBeInTheDocument();
    const extras = screen.getByRole('group', { name: /Extras/ });
    expect(within(extras).getByText('Optional')).toBeInTheDocument();
    expect(within(extras).getByLabelText(/Extra cheese/)).toBeInTheDocument();
    ```
  - |
    AC4-AC7 page: the Item total element shows the live amount as choices change (the item total is the element inside the live region).
    ```ts
    const total = () => screen.getByText('Item total').nextElementSibling;
    expect(total()).toHaveTextContent('$10.00');                 // AC4, nothing picked
    await user.click(screen.getByLabelText(/Large/));            expect(total()).toHaveTextContent('$12.00');   // AC5
    await user.click(screen.getByLabelText(/Small/));            expect(total()).toHaveTextContent('$10.00');   // AC7
    await user.click(screen.getByLabelText(/Extra cheese/));     expect(total()).toHaveTextContent('$11.50');   // AC6
    ```
  - |
    AC8 page: Continue with Size unpicked does not continue (no toast, and the form stays); once Size is picked it does.
    ```ts
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.queryByText(/Adding to the cart is coming soon/)).not.toBeInTheDocument();
    await user.click(screen.getByLabelText(/Small/));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText(/Adding to the cart is coming soon/)).toBeInTheDocument();
    ```
  - |
    AC9 page: the message names Size, sits in the Size group, and focus goes to the first Size input; choosing Size clears it.
    ```ts
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    const alert = within(screen.getByRole('group', { name: /Size/ })).getByRole('alert');
    expect(alert).toHaveTextContent('Size is required. Choose a size to continue.');
    expect(screen.getByLabelText(/Small/)).toHaveFocus();
    await user.click(screen.getByLabelText(/Small/));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    ```
  - |
    Navigation (MenuPage.test.tsx, existing file, new case): a menu row links to its item page.
    ```ts
    expect(screen.getByRole('link', { name: 'Shoyu ramen' })).toHaveAttribute('href', '/restaurants/r1/items/i1');
    ```
assumptions_or_open_questions:
  - |
    Prices are in integer cents (the existing menu uses priceCents and formatCents), so the prototype's decimal prices (10, 1.5) become 1000 and 150. Currency is USD, as the existing formatCents.
  - |
    The prototype shows an "Available" badge and a "Ready in 20-25 min" line. Item availability exists (isAvailable), but there is no prep-time field, and no AC asks for one, so the line is omitted rather than invented. Say if you want a prep_time column added.
  - |
    Behaviour for an unavailable item is not specified by the story. This plan shows it with an "Unavailable" badge and still lets the customer read it and pick options. Should Continue also be blocked for an unavailable item? That would be a new rule beyond AC8, so it is left out.
  - |
    No item photo exists in the data. The prototype's labelled placeholder is used. Real images are not in this story.
  - |
    The prototype's shell nav (Overview, Boards, ...) has no restaurant section, the same gap noted for stories 016 and 017. The page lives in the existing AppShell under /restaurants and does not change the nav.
  - |
    The project-wide scale, speed and retention questions (catalogue size, browsing speed, order and customer data retention) are not answered by the story or code. This change adds a single-item read by primary key and holds no customer data, so nothing here depends on them.
  - |
    Required means exactly one choice for a single-choice group. A required multi-choice group is treated as "at least one". Minimum and maximum counts for extras are quantity limits and are out of scope.
decisions:
  - decision: Expose the item with its option groups at GET /restaurants/:id/items/:itemId, public and no-store.
    rationale: Mirrors the existing public menu endpoint and the web client's getJson. A separate endpoint keeps the large menu response small and the option data off the menu list.
    alternatives:
      - Embed option groups in every item of GET /restaurants/:id/menu
      - Fetch groups from a separate /options endpoint
    durable: true
    evidence:
      - services/operations-api/src/restaurants/restaurants.controller.ts
    scope: api
    status: follows
    follows_adr:
      - ADR-0002
  - decision: Store add-ons as integer cents in menu_option_choice.price_add_cents and calculate the item total in the browser with a pure function.
    rationale: Matches priceCents and avoids float drift. The total is only a display of base plus add-ons while Cart & checkout is not built, so the server does not need to price it yet. That story must re-price on the server before charging.
    alternatives:
      - Return a server-calculated total from a quote endpoint on every click
      - Store decimal prices
    durable: true
    evidence:
      - apps/web/src/lib/money.ts
      - services/operations-api/migrations/0002_restaurant_catalogue.sql
    scope: project-wide
    status: proposed
  - decision: Model options as two tables, menu_option_group (is_required, allow_multiple) and menu_option_choice.
    rationale: One group model covers both required choices (Size) and optional extras (is_required false) as the story describes, with no per-item JSON.
    alternatives:
      - A JSONB column on menu_item
      - Separate required_choice and extra tables
    durable: true
    evidence:
      - services/operations-api/migrations/0003_menu_item_options.sql
    scope: api
    status: proposed
  - decision: Add two components, OptionGroup and ItemTotal, taken from the approved design.
    rationale: The design pack marks both as new, and no catalogue component (AppShell, MenuItemRow, RestaurantCard, Icon and so on) covers a fieldset of choices or a priced summary. MenuItemRow is reused for the summary slots.
    alternatives:
      - Inline the markup in ItemPage
    durable: false
    evidence: []
    scope: web
    status: proposed
  - decision: Choices start unselected, and validation runs on Continue, then live on change.
    rationale: Follows the prototype and is the only way to reach AC8 and AC9 with a required group.
    alternatives:
      - Preselect the first choice of a required group
    durable: false
    evidence: []
    scope: web
    status: proposed
estimated_points: 5
package_dependencies: []
notes: |
  ### Data & rollout
  - **Existing data**: migration 0003 only creates two new tables with foreign keys to menu_item. It does not alter menu_item or any existing row, so every existing item stays readable, and an item with no groups returns `optionGroups: []` and the page shows just the summary and a total equal to the base price.
  - **Backfill / seed**: no backfill. The dev seed (`services/operations-api/seeds/dev-restaurants.sql`) gets option rows with fixed ids and ON CONFLICT DO NOTHING, so it is safe to re-run. It is development-only and never run by deploy. Real catalogue option data is created by whatever manages the menu, which is outside this story.
  - **Settings**: none. No new env var.
  - **Provisioning**: none beyond running migrations (`cd services/operations-api && pnpm exec ts-node src/db/migrate.ts` or the project's existing migrate script, which applies `migrations/*.sql` in order).
  - **Order and rollback**: migrate first, then deploy the API, then the web app (the web app calls the new endpoint). Rollback: the old API and web app ignore the new tables, so they can stay in place. To undo, `DROP TABLE menu_option_choice; DROP TABLE menu_option_group;`.

  The design is the "Item details" screen of the prototype (split template). The design pack's own elements, components and token lists are empty, so the layout and tokens come from the prototype HTML itself. Tokens are loaded by `apps/web/src/index.css` (line 2 imports `../design/tokens.css`, line 3 `../design/prototype-utils.css`). The prototype's "Item details" title is kept.

  The prototype shows a toast on Continue. Since AC8 only requires the block, and the cart belongs to another story, a valid Continue shows the existing `ComingSoonToast` (via `useComingSoon`) rather than a new toast.

  The prototype's advisory review flagged 16px radio/checkbox inputs and a 28px back button as small tap targets. Each `.opt-row` is a full-width label at `--control-height-lg`, so the whole row is the target. The back button keeps `btn-sm` as drawn. The empty-state advisory (no items) does not apply: the page shows one item, and the no-options case just shows the summary.

  ```mermaid
  flowchart TD
    App[App.tsx routes] --> ItemPage[pages/ItemPage.tsx]
    MenuPage[pages/MenuPage.tsx] --> MenuItemRow[components/MenuItemRow.tsx]
    MenuItemRow -->|Link to item| ItemPage
    ItemPage --> OptionGroup[components/OptionGroup.tsx]
    ItemPage --> ItemTotal[components/ItemTotal.tsx]
    ItemPage --> Total[lib/itemTotal.ts]
    ItemPage --> Client[api/restaurants.ts getItem]
    Client -->|GET /restaurants/:id/items/:itemId| Ctrl[restaurants.controller.ts]
    Ctrl --> Svc[restaurants.service.ts]
    Svc --> Repo[pg-restaurants.repository.ts]
    Repo --> DB[(menu_option_group, menu_option_choice)]
    classDef touched fill:#f96,color:#000
    class App,ItemPage,MenuPage,MenuItemRow,OptionGroup,ItemTotal,Total,Client,Ctrl,Svc,Repo,DB touched
  ```
review_focus: |
  IN: item detail page, option groups with required/optional marking and add-ons, live total, blocked Continue with a message naming the group, the read endpoint and the migration behind it, and the link from a menu row. OUT: adding to the cart (a valid Continue only shows the coming-soon toast), quantity limits, item photos, prep time, server-side pricing. Riskiest areas are the money arithmetic (kept in integer cents) and the required-group validation and focus behaviour. Deliberate: the total is client-side only for now, and unavailable items stay viewable.
