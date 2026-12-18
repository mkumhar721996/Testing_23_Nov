CREATE TABLE cart (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid REFERENCES restaurant(id),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE cart_item (
  cart_id uuid NOT NULL REFERENCES cart(id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL REFERENCES menu_item(id) ON DELETE CASCADE,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 99),
  added_price_cents integer NOT NULL CHECK (added_price_cents >= 0),
  PRIMARY KEY (cart_id, menu_item_id)
);
