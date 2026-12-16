import { afterEach, describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen } from '@/test/test-utils';
import SettingsPage from '../SettingsPage';
import { getSettings, resetSettings } from '@/shared/settings/settingsStore';

describe('SettingsPage', () => {
  afterEach(() => resetSettings());

  it('switches appearance and language', async () => {
    const user = userEvent.setup();
    renderWithRouter(<SettingsPage />);

    expect(screen.getByRole('heading', { name: 'Einstellungen' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Automatisch' })).toHaveAttribute('aria-checked', 'true');

    await user.click(screen.getByRole('radio', { name: 'Dunkel' }));
    expect(getSettings().theme).toBe('dark');
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('dark');

    await user.click(screen.getByRole('radio', { name: 'English' }));
    expect(getSettings().language).toBe('en');
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true');

    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(getSettings()).toEqual({ theme: 'system', language: 'de' });
  });
});
