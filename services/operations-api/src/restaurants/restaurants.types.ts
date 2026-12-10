export interface RestaurantSummary {
  id: string;
  name: string;
  cuisine: string;
  isOpen: boolean;
  hoursLabel: string;
  deliveryFeeCents: number;
  etaLabel: string;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  isAvailable: boolean;
}

export interface MenuCategory {
  name: string;
  items: MenuItem[];
}

export interface RestaurantMenu extends RestaurantSummary {
  serviceLocations: string[];
  menuUpdatedAt: string;
  categories: MenuCategory[];
}

export interface OptionChoice {
  id: string;
  name: string;
  detail: string;
  priceAddCents: number;
}

export interface OptionGroup {
  id: string;
  name: string;
  isRequired: boolean;
  allowMultiple: boolean;
  choices: OptionChoice[];
}

export interface MenuItemDetail extends MenuItem {
  restaurantId: string;
  restaurantName: string;
  optionGroups: OptionGroup[];
}
