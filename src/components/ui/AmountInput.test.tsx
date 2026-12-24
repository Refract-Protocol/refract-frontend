import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import { AmountInput } from './AmountInput';
import { truncateStellarAmount } from '../../lib/format';

describe('truncateStellarAmount', () => {
  it('truncates values beyond 7 decimal places', () => {
    expect(truncateStellarAmount('1.12345678')).toBe('1.1234567');
  });

  it('preserves the smallest representable stroop', () => {
    expect(truncateStellarAmount('0.00000001')).toBe('0.0000000');
  });

  it('preserves a trailing decimal point while typing', () => {
    expect(truncateStellarAmount('1.')).toBe('1.');
  });

  it('leaves integer values untouched', () => {
    expect(truncateStellarAmount('42')).toBe('42');
  });
});

describe('AmountInput', () => {
  it('clamps values with 8+ decimals to 7 decimal places', () => {
    const onChange = vi.fn();
    render(<AmountInput value="" onChange={onChange} />);
    const input = screen.getByRole('textbox');

    fireEvent.change(input, { target: { value: '1.123456789' } });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('1.1234567');
    expect(onChange).not.toHaveBeenCalledWith('1.123456789');
    expect(input).toHaveAttribute('aria-invalid', 'false');
  });

  it('accepts a pasted valid value unchanged', () => {
    const onChange = vi.fn();
    render(<AmountInput value="" onChange={onChange} />);
    const input = screen.getByRole('textbox');

    fireEvent.paste(input, {
      clipboardData: { getData: () => '12.3456789' },
    });

    expect(onChange).toHaveBeenCalledWith('12.3456789');
    expect(input).toHaveAttribute('aria-invalid', 'false');
  });

  it('handles empty input without emitting an invalid string', () => {
    const onChange = vi.fn();
    render(<AmountInput value="1.5" onChange={onChange} />);
    const input = screen.getByRole('textbox');

    fireEvent.change(input, { target: { value: '' } });

    expect(onChange).toHaveBeenCalledWith('');
    expect(onChange).not.toHaveBeenCalledWith(expect.stringMatching(/[^\d.]/));
    expect(input).toHaveAttribute('aria-invalid', 'false');
  });

  it('keeps aria-invalid when the value is rejected', () => {
    const onChange = vi.fn();
    render(<AmountInput value="" onChange={onChange} />);
    const input = screen.getByRole('textbox');

    fireEvent.change(input, { target: { value: 'abc' } });

    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });
});