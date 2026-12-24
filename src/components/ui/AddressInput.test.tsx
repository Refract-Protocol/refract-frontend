import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AddressInput } from './AddressInput';

const VALID_ADDRESS = 'GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H';
const WRONG_CHECKSUM_ADDRESS = 'GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2A';

describe('AddressInput', () => {
  it('accepts a valid Stellar address', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<AddressInput value="" onChange={onChange} />);

    const input = screen.getByRole('textbox');
    await user.type(input, VALID_ADDRESS);

    expect(onChange).toHaveBeenLastCalledWith(VALID_ADDRESS);
    expect(input).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows an inline error and sets aria-invalid for a wrong-checksum address', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(<AddressInput value="" onChange={onChange} />);

    const input = screen.getByRole('textbox');
    await user.type(input, WRONG_CHECKSUM_ADDRESS);

    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('treats an empty value as valid with no error', () => {
    const onChange = vi.fn();

    render(<AddressInput value="" onChange={onChange} />);

    const input = screen.getByRole('textbox');
    expect(input).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});