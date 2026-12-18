import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QuantityStepper } from './QuantityStepper';

describe('QuantityStepper', () => {
  it('stays at 99 when increased (AC9)', () => {
    const onChange = vi.fn();
    render(<QuantityStepper name="Shoyu ramen" value={99} onChange={onChange} />);
    const increase = screen.getByRole('button', { name: 'Increase quantity of Shoyu ramen' });
    fireEvent.click(increase);
    expect(onChange).not.toHaveBeenCalled();
    expect(increase).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByLabelText('Quantity')).toHaveTextContent('99');
    expect(screen.getByText('Shoyu ramen is at the maximum of 99')).toHaveAttribute('aria-live', 'polite');
  });

  it('stays at 1 when decreased (AC10)', () => {
    const onChange = vi.fn();
    render(<QuantityStepper name="Shoyu ramen" value={1} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Decrease quantity of Shoyu ramen' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Quantity')).toHaveTextContent('1');
  });

  it('reports the next quantity in range', () => {
    const onChange = vi.fn();
    render(<QuantityStepper name="Shoyu ramen" value={5} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity of Shoyu ramen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Decrease quantity of Shoyu ramen' }));
    expect(onChange.mock.calls).toEqual([[6], [4]]);
  });
});
