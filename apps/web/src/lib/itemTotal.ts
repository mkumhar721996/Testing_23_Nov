import type { OptionGroup } from '../api/restaurants';

/** Picked choice ids per option group id. */
export type Selection = Record<string, string[]>;

/** Integer cents throughout, so a total never drifts like a float would. */
export function itemTotalCents(basePriceCents: number, groups: OptionGroup[], selected: Selection): number {
  return groups.reduce((total, group) => {
    const picked = selected[group.id] ?? [];
    return (
      total +
      group.choices.filter((c) => picked.includes(c.id)).reduce((sum, c) => sum + c.priceAddCents, 0)
    );
  }, basePriceCents);
}

/** Required groups with no choice yet; a required multi-choice group needs at least one. */
export function missingRequiredGroups(groups: OptionGroup[], selected: Selection): OptionGroup[] {
  return groups.filter((g) => g.isRequired && !(selected[g.id]?.length > 0));
}
