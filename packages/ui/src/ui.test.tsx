import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button, StatusBadge } from './index';

describe('design system', () => {
  it('renders a button with its accessible name', () => {
    render(<Button>Submit</Button>);
    expect(screen.getByRole('button', { name: 'Submit' })).toBeTruthy();
  });

  it('renders a manifest status badge', () => {
    render(<StatusBadge status="CLOSED" />);
    expect(screen.getByText('CLOSED')).toBeTruthy();
  });
});
