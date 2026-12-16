import { describe, expect, it } from 'vitest';
import { render, renderWithRouter, screen } from '@/test/test-utils';
import HomePage from '../HomePage';
import AboutPage from '../AboutPage';

describe('HomePage', () => {
  it('renders welcome content', () => {
    renderWithRouter(<HomePage />);
    expect(
      screen.getByRole('heading', { name: /willkommen im bms-portal/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/verwalten sie bäume und grünflächen/i)).toBeInTheDocument();
  });
});

describe('AboutPage', () => {
  it('shows information text', () => {
    render(<AboutPage />);
    expect(screen.getByRole('heading', { name: /ueber diese anwendung/i })).toBeInTheDocument();
    expect(screen.getByText(/pflege und verwaltung/i)).toBeInTheDocument();
  });
});
