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
