import { useState } from 'react';

export const MIN_QUANTITY = 1;
export const MAX_QUANTITY = 99;

/** Quantity control that never leaves 1..99: at a limit the button is aria-disabled and nothing changes. */
export function QuantityStepper({
  name,
  value,
  onChange,
}: {
  name: string;
  value: number;
  onChange: (next: number) => void;
}) {
  const [message, setMessage] = useState('');
  const atMin = value <= MIN_QUANTITY;
  const atMax = value >= MAX_QUANTITY;

  const step = (delta: 1 | -1) => {
    if (delta === 1 && atMax) return setMessage(`${name} is at the maximum of ${MAX_QUANTITY}`);
    if (delta === -1 && atMin) return setMessage(`${name} is at the minimum of ${MIN_QUANTITY}`);
    setMessage('');
    onChange(value + delta);
  };

  return (
    <div className="stepper" role="group" aria-label={`Quantity of ${name}`}>
      <button
        className="btn btn-secondary"
        type="button"
        aria-label={`Decrease quantity of ${name}`}
        aria-disabled={atMin || undefined}
        title={atMin ? 'Minimum is 1. Remove the item instead.' : undefined}
        onClick={() => step(-1)}
      >
        &minus;
      </button>
      <output aria-label="Quantity">{value}</output>
      <button
        className="btn btn-secondary"
        type="button"
        aria-label={`Increase quantity of ${name}`}
        aria-disabled={atMax || undefined}
        title={atMax ? 'Maximum is 99 per item.' : undefined}
        onClick={() => step(1)}
      >
        +
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {message}
      </span>
    </div>
  );
}
