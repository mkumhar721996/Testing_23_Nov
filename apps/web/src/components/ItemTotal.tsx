import type { OptionGroup } from '../api/restaurants';
import { formatCents } from '../lib/money';
import type { Selection } from '../lib/itemTotal';

interface Props {
  itemName: string;
  basePriceCents: number;
  groups: OptionGroup[];
  selected: Selection;
  totalCents: number;
}

/** Base price, one line per picked choice, the live item total and the Continue button. */
export function ItemTotal({ itemName, basePriceCents, groups, selected, totalCents }: Props) {
  return (
    <div className="card total-card">
      <div className="total-line text-muted">
        <span>{itemName}</span>
        <span>{formatCents(basePriceCents)}</span>
      </div>
      {groups.flatMap((group) =>
        group.choices
          .filter((choice) => selected[group.id]?.includes(choice.id))
          .map((choice) => (
            <div className="total-line text-muted" key={choice.id}>
              <span>{`${group.name}: ${choice.name}`}</span>
              <span>
                {choice.priceAddCents > 0 ? `+${formatCents(choice.priceAddCents)}` : formatCents(0)}
              </span>
            </div>
          )),
      )}
      <div className="total-line big">
        <span>Item total</span>
        <span aria-live="polite" aria-atomic="true">
          {formatCents(totalCents)}
        </span>
      </div>
      <button className="btn btn-primary btn-lg" type="submit">
        Continue
      </button>
    </div>
  );
}
