import { Dialog } from './Dialog';

export function ReplaceCartDialog({
  currentRestaurant,
  requestedRestaurant,
  itemName,
  onConfirm,
  onClose,
}: {
  currentRestaurant: string;
  requestedRestaurant: string;
  itemName: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog title="Start a new cart?" onClose={onClose}>
      <p>
        {`Your cart has items from ${currentRestaurant}. To add ${itemName} from ${requestedRestaurant}, clear the cart and start a new one.`}
      </p>
      <div className="actions">
        <button className="btn btn-secondary" type="button" onClick={onClose}>
          Keep current cart
        </button>
        <button className="btn btn-danger" type="button" onClick={onConfirm}>
          Clear cart and add item
        </button>
      </div>
    </Dialog>
  );
}
