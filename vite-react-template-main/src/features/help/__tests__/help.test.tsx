import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { act, renderWithRouter, screen, within } from '@/test/test-utils';
import { en } from '@/shared/i18n/en';
import HelpWidget from '../components/HelpWidget';
import { closeHelpChat, openHelpChat } from '../helpStore';
import { HELP_TOPICS, searchHelpTopics, suggestHelpTopics, SUPPORT_EMAIL } from '../helpTopics';
import { getTutorialState, resetTutorial } from '@/features/tutorial/tutorialStore';
import { getStepsFor, getWorkflow, WORKFLOW_IDS } from '@/features/tutorial/workflows';

describe('help topics', () => {
  it('has English texts for every question, answer and workflow step', () => {
    const keys = [
      ...HELP_TOPICS.flatMap((topic) => [topic.question, topic.answer, topic.link?.label].filter(Boolean) as string[]),
      ...WORKFLOW_IDS.flatMap((id) => [
        getWorkflow(id).title,
        ...getStepsFor(id).flatMap((step) => [step.title, step.body, step.working].filter(Boolean) as string[]),
      ]),
    ];
    expect(keys.filter((key) => !(key in en))).toEqual([]);
  });

  it('finds topics from free text in German and English', () => {
    expect(searchHelpTopics('Wie mache ich eine Kontrolle?')[0].id).toBe('inspection');
    expect(searchHelpTopics('foto hochladen')[0].id).toBe('photo');
    expect(searchHelpTopics('export pdf')[0].id).toBe('report');
    expect(searchHelpTopics('Rechnung bezahlen')).toEqual([]);
  });

  it('suggests topics for the current page first', () => {
    expect(suggestHelpTopics('/green-areas/3/Park')[0].routes).toContain('/green-areas');
    expect(suggestHelpTopics('/inspections').map((topic) => topic.id)).toContain('due');
  });

  it('builds every workflow from existing tour steps', () => {
    for (const id of WORKFLOW_IDS) {
      const steps = getStepsFor(id);
      expect(steps.length).toBeGreaterThan(0);
      expect(new Set(steps.map((step) => step.id)).size).toBe(steps.length);
    }
    expect(getStepsFor('inspection')[0].id).toBe('prepare-tree');
    expect(getStepsFor('green-area')[0].id).toBe('area-intro');
  });
});

describe('HelpWidget', () => {
  beforeEach(() => {
    closeHelpChat();
    resetTutorial();
  });
  afterEach(() => {
    closeHelpChat();
    resetTutorial();
  });

  it('opens the chat, answers a suggested question and starts the guided workflow', async () => {
    const user = userEvent.setup();
    renderWithRouter(<HelpWidget />, { route: '/trees', path: '/trees' });

    await user.click(screen.getByRole('button', { name: 'Hilfe' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Wie führe ich eine Kontrolle durch?' }));
    expect(within(dialog).getByText(/Kontrolle starten/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Schritt für Schritt zeigen' }));
    expect(getTutorialState()).toMatchObject({ phase: 'running', workflow: 'inspection', stepIndex: 0 });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('offers an email to support when the answer did not help', async () => {
    const user = userEvent.setup();
    const hrefSetter = vi.fn();
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, pathname: '/', set href(value: string) { hrefSetter(value); } },
    });

    try {
      renderWithRouter(<HelpWidget />, { route: '/settings', path: '/settings' });
      act(() => openHelpChat());
      const dialog = screen.getByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: 'Wie stelle ich Sprache oder Dunkelmodus um?' }));
      await user.click(within(dialog).getByRole('button', { name: 'Nein' }));
      await user.type(within(dialog).getByPlaceholderText(/Was möchten Sie tun/), 'Ich finde den Export nicht');
      await user.click(within(dialog).getByRole('button', { name: 'E-Mail schreiben' }));

      expect(hrefSetter).toHaveBeenCalledTimes(1);
      const url = hrefSetter.mock.calls[0][0] as string;
      expect(url.startsWith(`mailto:${SUPPORT_EMAIL}?subject=`)).toBe(true);
      expect(decodeURIComponent(url)).toContain('Ich finde den Export nicht');
      expect(decodeURIComponent(url)).toContain('Wie stelle ich Sprache oder Dunkelmodus um?');
      expect(decodeURIComponent(url)).toContain('/settings');
    } finally {
      Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
    }
  });

  it('falls back to email when a typed question matches nothing', async () => {
    const user = userEvent.setup();
    renderWithRouter(<HelpWidget />);
    act(() => openHelpChat());
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Eigene Frage eingeben …'), 'Rechnung bezahlen{enter}');
    expect(within(dialog).getByText(/keine passende Anleitung/)).toBeInTheDocument();
    expect(within(dialog).getByDisplayValue('Rechnung bezahlen')).toBeInTheDocument();
  });
});
