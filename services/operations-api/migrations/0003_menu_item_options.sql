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

CREATE INDEX menu_option_group_item_idx ON menu_option_group (item_id);
CREATE INDEX menu_option_choice_group_idx ON menu_option_choice (group_id);
